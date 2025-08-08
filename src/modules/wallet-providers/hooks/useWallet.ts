import { useAuth } from './useAuth';
import { useTransactionService } from '../services/transaction/transactionService';
import { Connection, Transaction, VersionedTransaction, PublicKey, TransactionInstruction } from '@solana/web3.js';
import { useMemo, useEffect, useRef } from 'react';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { Platform } from 'react-native';
import { fetchUserProfile } from '@/shared/state/auth/reducer';
import { StandardWallet } from '../types';
import { useEmbeddedSolanaWallet } from '@privy-io/expo';

// ✅ ULTRA-FAST: Cached Privy provider to eliminate 1000ms+ getProvider() calls
interface CachedProvider {
  provider: any;
  walletAddress: string;
  timestamp: number;
  isValid: boolean;
}

let cachedPrivyProvider: CachedProvider | null = null;
const PROVIDER_CACHE_DURATION = 10 * 60 * 1000; // 10 minutes

/**
 * ✅ ULTRA-FAST: Get cached Privy provider or fetch and cache it
 * This eliminates 1000ms+ delays from repeated getProvider() calls
 */
const getCachedPrivyProvider = async (solanaWallets: any[], walletAddress: string): Promise<any> => {
  const now = Date.now();
  
  // Check if we have a valid cached provider for the current wallet
  if (cachedPrivyProvider && 
      cachedPrivyProvider.isValid && 
      cachedPrivyProvider.walletAddress === walletAddress &&
      (now - cachedPrivyProvider.timestamp) < PROVIDER_CACHE_DURATION) {
    console.log('[useWallet] ⚡ ULTRA-FAST: Using cached Privy provider (0ms)');
    return cachedPrivyProvider.provider;
  }
  
  console.log('[useWallet] 🔄 Fetching fresh Privy provider (first time or cache expired)');
  const startTime = performance.now();
  
  try {
    if (!solanaWallets || solanaWallets.length === 0) {
      throw new Error('No Privy embedded wallet available');
    }

    const wallet = solanaWallets[0];
    const provider = await wallet.getProvider();

    if (!provider) {
      throw new Error('Failed to get wallet provider');
    }
    
    // Cache the provider
    cachedPrivyProvider = {
      provider,
      walletAddress,
      timestamp: now,
      isValid: true
    };
    
    const duration = performance.now() - startTime;
    console.log(`[useWallet] ✅ Fresh Privy provider cached in ${duration.toFixed(2)}ms`);
    
    return provider;
  } catch (error) {
    console.error('[useWallet] ❌ Failed to get Privy provider:', error);
    // Invalidate cache on error
    if (cachedPrivyProvider) {
      cachedPrivyProvider.isValid = false;
    }
    throw error;
  }
};

/**
 * ✅ ULTRA-FAST: Clear cached provider (on logout, wallet change, etc.)
 */
const clearCachedPrivyProvider = () => {
  console.log('[useWallet] 🧹 Clearing cached Privy provider');
  cachedPrivyProvider = null;
};

/**
 * A hook that provides wallet and transaction capabilities
 * across different wallet providers (Privy, Dynamic, etc.)
 */
export function useWallet() {
  // Get Redux auth state
  const authState = useAppSelector(state => state.auth);
  const dispatch = useAppDispatch();
  const { wallets: solanaWallets } = useEmbeddedSolanaWallet();

  // Use a ref to track mount status
  const isMounted = useRef(true);
  
  // ✅ ULTRA-FAST: Clear cached provider when wallet address changes or on unmount
  useEffect(() => {
    return () => {
      isMounted.current = false;
      clearCachedPrivyProvider(); // Clear cache on unmount
    };
  }, []);
  
  // Clear cache when wallet address changes (logout/switch wallet)
  useEffect(() => {
    // Clear cache if address changed (including logout)
    if (cachedPrivyProvider && cachedPrivyProvider.walletAddress !== authState.address) {
      console.log('[useWallet] 🔄 Wallet address changed, clearing cached provider');
      clearCachedPrivyProvider();
    }
  }, [authState.address]);
  
  // Get wallet from useAuth - wrap in try/catch to handle any errors during logout
  let auth;
  try {
    auth = useAuth();
  } catch (error) {
    console.warn('[useWallet] Error getting auth:', error);
    auth = { wallet: null, solanaWallet: null };
  }
  
  const wallet = auth?.wallet || null;
  const solanaWallet = auth?.solanaWallet || null;
  
  // Get transaction service - must be called in all render paths
  const { 
    signAndSendTransaction,
    signAndSendInstructions,
    signAndSendBase64,
    currentProvider 
  } = useTransactionService();

  // Add an effect to ensure profile data is loaded if we have a wallet address
  // but no profile info (prevents "flashing" anonymous state)
  useEffect(() => {
    // We need a stable flag to track if we should fetch
    let shouldFetch = false;
    
    // Check if we need to fetch profile data
    if (authState.isLoggedIn && authState.address) {
      // Only fetch if we're missing profile data
      if (!authState.username || !authState.profilePicUrl) {
        shouldFetch = true;
      }
    }
    
    // Use a timeout to debounce multiple profile fetch requests
    // and avoid multiple fetches during app initialization
    if (shouldFetch && isMounted.current) {
      const timer = setTimeout(() => {
        // Check if component is still mounted before dispatching
        if (isMounted.current) {
          // Explicitly pass the current user's address to ensure we only fetch their profile
          // This prevents fetching other users' profiles
          const userAddress = authState.address;
          if (userAddress) {
            dispatch(fetchUserProfile(userAddress));
          }
        }
      }, 300); // Small delay to allow for auth state to stabilize
      
      return () => clearTimeout(timer);
    }
  }, [authState.isLoggedIn, authState.address, authState.username, authState.profilePicUrl, dispatch]);

  // Create a standardized wallet object for MWA if needed
  const mwaWallet = useMemo(() => {
    // Only create MWA wallet on Android
    if (authState.provider === 'mwa' && authState.address && Platform.OS === 'android') {
      return {
        provider: 'mwa' as const,
        address: authState.address,
        publicKey: authState.address,
        rawWallet: { address: authState.address },
        getWalletInfo: () => ({
          walletType: 'MWA',
          address: authState.address,
        }),
        // For MWA, we don't have a provider as transactions are handled by the Phantom app
        getProvider: async () => {
          // Now we don't immediately throw, but return a special MWA provider
          return {
            type: 'mwa',
            provider: 'mwa',
            address: authState.address,
            // This will be used by transactionService
            isMWAProvider: true
          };
        }
      } as StandardWallet;
    }
    return null;
  }, [authState.provider, authState.address]);

  // Get the best available wallet - prefer StandardWallet but fall back to mwaWallet if available
  const getWallet = () => {
    if (wallet) return wallet;
    if (mwaWallet) return mwaWallet;
    if (solanaWallet) return solanaWallet;
    return null;
  };

  // Get the wallet that is currently in use
  const currentWallet = useMemo(() => {
    return getWallet();
  }, [wallet, mwaWallet, solanaWallet]);

  /**
   * Signs and sends a transaction using the current wallet
   */
  const sendTransaction = async (
    transaction: Transaction | VersionedTransaction,
    connection: Connection,
    options?: { confirmTransaction?: boolean; statusCallback?: (status: string) => void }
  ): Promise<string> => {
    // Check if component is still mounted
    if (!isMounted.current) {
      console.warn('[useWallet] sendTransaction called after component unmounted');
      throw new Error('Component unmounted');
    }
    
    const availableWallet = getWallet();
    if (!availableWallet) {
      throw new Error('No wallet connected');
    }

    return signAndSendTransaction(
      { type: 'transaction', transaction },
      availableWallet,
      { connection, ...options }
    );
  };

  /**
   * Signs and sends a transaction from instructions using the current wallet
   */
  const sendInstructions = async (
    instructions: TransactionInstruction[],
    feePayer: PublicKey,
    connection: Connection,
    options?: { confirmTransaction?: boolean; statusCallback?: (status: string) => void }
  ): Promise<string> => {
    // Check if component is still mounted
    if (!isMounted.current) {
      console.warn('[useWallet] sendInstructions called after component unmounted');
      throw new Error('Component unmounted');
    }
    
    const availableWallet = getWallet();
    if (!availableWallet) {
      throw new Error('No wallet connected');
    }

    return signAndSendInstructions(
      instructions,
      feePayer,
      availableWallet,
      connection,
      options
    );
  };

  /**
   * Signs and sends a base64-encoded transaction using the current wallet
   */
  const sendBase64Transaction = async (
    base64Tx: string,
    connection: Connection,
    options?: { confirmTransaction?: boolean; statusCallback?: (status: string) => void }
  ): Promise<string> => {
    // Check if component is still mounted
    if (!isMounted.current) {
      console.warn('[useWallet] sendBase64Transaction called after component unmounted');
      throw new Error('Component unmounted');
    }
    
    const availableWallet = getWallet();
    if (!availableWallet) {
      throw new Error('No wallet connected');
    }

    return signAndSendBase64(
      base64Tx,
      availableWallet,
      connection,
      options
    );
  };

  // Helper to check if we're using Dynamic wallet
  const isDynamic = (): boolean => {
    if (wallet) {
      return wallet.provider === 'dynamic';
    }
    return false;
  };

  // Helper to check if we're using Privy wallet
  const isPrivy = (): boolean => {
    if (wallet) {
      return wallet.provider === 'privy';
    }
    if (currentProvider) {
      return currentProvider === 'privy';
    }
    return false;
  };
  
  // Helper to check if we're using MWA wallet
  const isMWA = (): boolean => {
    if (wallet?.provider === 'mwa') {
      return true;
    }
    return authState.provider === 'mwa';
  };

  // Convert string public key to PublicKey object when available
  const publicKey = useMemo(() => {
    // First try to get from StandardWallet
    if (wallet?.publicKey) {
      try {
        return new PublicKey(wallet.publicKey);
      } catch (e) {
        console.error('[useWallet] Invalid publicKey in StandardWallet:', e);
      }
    }
    
    // Then try from legacy wallet
    if (solanaWallet?.wallets?.[0]?.publicKey) {
      try {
        return new PublicKey(solanaWallet.wallets[0].publicKey);
      } catch (e) {
        console.error('[useWallet] Invalid publicKey in legacy wallet:', e);
      }
    }
    
    // Fallback to Redux state address (especially for MWA)
    if (authState.address) {
      try {
        return new PublicKey(authState.address);
      } catch (e) {
        console.error('[useWallet] Invalid publicKey in Redux state:', e);
      }
    }
    
    return null;
  }, [wallet, solanaWallet, authState.address]);
  
  // Get wallet address as string
  const address = useMemo(() => {
    return wallet?.address || 
           wallet?.publicKey || 
           solanaWallet?.wallets?.[0]?.publicKey || 
           solanaWallet?.wallets?.[0]?.address || 
           authState.address ||
           null;
  }, [wallet, solanaWallet, authState.address]);

  // Determine if a wallet is connected
  const connected = useMemo(() => {
    return !!wallet || !!solanaWallet || !!authState.address;
  }, [wallet, solanaWallet, authState.address]);


  const signTransaction = async (transaction: Transaction | VersionedTransaction) => {
    if (!solanaWallets || solanaWallets.length === 0) {
      throw new Error('No Privy embedded wallet available');
    }

    // ✅ ULTRA-FAST: Use cached provider instead of calling getProvider() every time
    const startTime = performance.now();
    const provider = await getCachedPrivyProvider(solanaWallets, address || '');
    const providerTime = performance.now() - startTime;
    
    console.log(`[useWallet] ⚡ ULTRA-FAST: Got provider in ${providerTime.toFixed(2)}ms`);
    console.log('[SwapScreen] Signing transaction with Privy embedded wallet');

    // ✅ DEBUGGING: Add validation to identify the "right operand of 'in' is not an object" error
    try {
      // Validate provider
      if (!provider || typeof provider !== 'object') {
        throw new Error(`Invalid provider: ${typeof provider}`);
      }
      
      if (!provider.request || typeof provider.request !== 'function') {
        throw new Error('Provider missing request method');
      }
      
      // Validate transaction
      if (!transaction || typeof transaction !== 'object') {
        throw new Error(`Invalid transaction: ${typeof transaction}`);
      }
      
      console.log('[useWallet] ✅ Provider and transaction validation passed');
      
      // Use the provider's request method to sign the transaction
      const signingStartTime = performance.now();
      const result = await provider.request({
        method: 'signTransaction',
        params: {
          transaction: transaction,  // Pass raw transaction object (correct format)
        },
      });
      
      const signingTime = performance.now() - signingStartTime;
      console.log(`[useWallet] ⚡ ULTRA-FAST: Actual signing completed in ${signingTime.toFixed(2)}ms`);

      // Validate result
      if (!result || typeof result !== 'object' || !result.signedTransaction) {
        throw new Error('Invalid signing result received from provider');
      }

      // Return the signed transaction from the result
      return result.signedTransaction;
      
    } catch (error) {
      console.error('[useWallet] ❌ Transaction signing error:', error);
      console.error('[useWallet] Provider type:', typeof provider);
      console.error('[useWallet] Transaction type:', typeof transaction);
      console.error('[useWallet] Transaction constructor:', transaction?.constructor?.name);
      
      // Clear cached provider on error to force fresh fetch next time
      if (cachedPrivyProvider) {
        console.log('[useWallet] 🧹 Clearing cached provider due to signing error');
        cachedPrivyProvider.isValid = false;
      }
      
      throw error;
    }
  };

  const signAllTransactions = async (transactions: (Transaction | VersionedTransaction)[]) => {
    const availableWallet = getWallet();
    if (!availableWallet) throw new Error('Wallet not connected');
    // Check if the wallet has the signAllTransactions method before calling it
    if ('signAllTransactions' in availableWallet && typeof availableWallet.signAllTransactions === 'function') {
      return availableWallet.signAllTransactions(transactions);
    } else {
      throw new Error('Connected wallet does not support signAllTransactions');
    }
  };

  const signMessage = async (message: Uint8Array) => {
    if (!solanaWallets || solanaWallets.length === 0) {
      throw new Error('No Privy embedded wallet available');
    }

    // ✅ ULTRA-FAST: Use cached provider instead of calling getProvider() every time
    const startTime = performance.now();
    const provider = await getCachedPrivyProvider(solanaWallets, address || '');
    const providerTime = performance.now() - startTime;
    
    console.log(`[useWallet] ⚡ ULTRA-FAST: Got provider in ${providerTime.toFixed(2)}ms`);
    console.log('[SwapScreen] Signing message with Privy embedded wallet');

    // Use the provider's request method to sign the message
    const signingStartTime = performance.now();
    const result = await provider.request({
      method: 'signMessage',
      params: {
        message: Buffer.from(message).toString('base64'),
      },
    });
    
    const signingTime = performance.now() - signingStartTime;
    console.log(`[useWallet] ⚡ ULTRA-FAST: Message signing completed in ${signingTime.toFixed(2)}ms`);

    // Return the signature from the result
    return result.signature;
  };

  return {
    wallet: currentWallet,    // The best available wallet (from any provider)
    solanaWallet,             // Legacy wallet (for backward compatibility)
    publicKey,
    address,
    connected,
    sendTransaction,          // Send transaction with current wallet
    sendInstructions,         // Send instructions with current wallet
    sendBase64Transaction,    // Send base64 transaction with current wallet
    provider: currentProvider || authState.provider,
    signTransaction,          // Expose signTransaction
    signAllTransactions,      // Expose signAllTransactions
    signMessage,              // Expose signMessage
    isDynamic,                // Check if using Dynamic
    isPrivy,                  // Check if using Privy
    isMWA,                    // Check if using MWA
    // ✅ ULTRA-FAST: Export cache management function
    clearCachedProvider: clearCachedPrivyProvider,
  };
}

// ✅ ULTRA-FAST: Export for external usage (e.g., logout handlers)
export { clearCachedPrivyProvider }; 