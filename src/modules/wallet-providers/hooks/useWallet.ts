import { useAuth } from './useAuth';
import { useTransactionService } from '../services/transaction/transactionService';
import { Connection, Transaction, VersionedTransaction, PublicKey, TransactionInstruction } from '@solana/web3.js';
import { useMemo, useEffect, useRef } from 'react';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { Platform } from 'react-native';
import { fetchUserProfile } from '@/shared/state/auth/reducer';
import { StandardWallet } from '../types';
import { useEmbeddedSolanaWallet } from '@privy-io/expo';

// Simple helper to get Privy provider directly when needed
const getPrivyProvider = async (solanaWallets: any[]): Promise<any> => {
  if (!solanaWallets || solanaWallets.length === 0) {
    throw new Error('No Privy embedded wallet available');
  }
  
  const wallet = solanaWallets[0];
  return await wallet.getProvider();
};

/**
 * A hook that provides wallet and transaction capabilities
 * across different wallet providers (Privy, Dynamic, etc.)
 */
export function useWallet() {
  // Get Redux auth state and Privy wallet
  const authState = useAppSelector(state => state.auth);
  const dispatch = useAppDispatch();
  const { wallets: solanaWallets } = useEmbeddedSolanaWallet();
  
  // Track mount status
  const isMounted = useRef(true);
  
  useEffect(() => {
    return () => {
      isMounted.current = false;
    };
  }, []);
  
  // Get wallet from useAuth - wrap in try/catch to handle any errors during logout
  let auth;
  try {
    auth = useAuth();
  } catch (error) {
    console.warn('[useWallet] Error getting auth:', error);
    auth = { wallet: null, solanaWallet: null, isReady: false };
  }
  
  const wallet = auth?.wallet || null;
  const solanaWallet = auth?.solanaWallet || null;
  const isPrivyReady = auth?.isReady ?? false;
  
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

  // Simple wallet selection - no complex memoization
  const currentWallet = useMemo(() => {
    // MWA wallet (Android only)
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
        getProvider: async () => ({
          type: 'mwa',
          provider: 'mwa',
          address: authState.address,
          isMWAProvider: true
        })
      } as StandardWallet;
    }
    
    // Privy wallet (default)
    if (wallet) return wallet;
    if (solanaWallet) return solanaWallet;
    return null;
  }, [authState.provider, authState.address, wallet, solanaWallet]);

  /**
   * Signs and sends a transaction using the current wallet
   */
  const sendTransaction = async (
    transaction: Transaction | VersionedTransaction,
    connection: Connection,
    options?: { confirmTransaction?: boolean; statusCallback?: (status: string) => void }
  ): Promise<string> => {
    if (!isMounted.current) {
      throw new Error('Component unmounted');
    }
    
    if (!currentWallet) {
      throw new Error('No wallet connected');
    }

    return signAndSendTransaction(
      { type: 'transaction', transaction },
      currentWallet,
      { connection, ...options }
    );
  };

  /**
   * Signs and sends instructions using the current wallet
   */
  const sendInstructions = async (
    instructions: TransactionInstruction[],
    feePayer: PublicKey,
    connection: Connection,
    options?: { confirmTransaction?: boolean; statusCallback?: (status: string) => void }
  ): Promise<string> => {
    if (!isMounted.current) {
      throw new Error('Component unmounted');
    }
    
    if (!currentWallet) {
      throw new Error('No wallet connected');
    }

    return signAndSendInstructions(
      instructions,
      feePayer,
      currentWallet,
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
    if (!isMounted.current) {
      throw new Error('Component unmounted');
    }
    
    if (!currentWallet) {
      throw new Error('No wallet connected');
    }

    return signAndSendBase64(
      base64Tx,
      currentWallet,
      connection,
      options
    );
  };

  // Helper to check if we're using Privy wallet
  const isPrivy = (): boolean => {
    return authState.provider === 'privy' || (!authState.provider && !!solanaWallets?.length);
  };
  
  // Helper to check if we're using MWA wallet
  const isMWA = (): boolean => {
    return authState.provider === 'mwa' && Platform.OS === 'android';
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

    console.log('[useWallet] Signing transaction with Privy embedded wallet');
    
    try {
      const provider = await getPrivyProvider(solanaWallets);
      
      // Validate provider and transaction
      if (!provider || !provider.request) {
        throw new Error('Invalid provider or missing request method');
      }
      
      if (!transaction) {
        throw new Error('Invalid transaction object');
      }
      
      // Sign the transaction
      const result = await provider.request({
        method: 'signTransaction',
        params: { transaction }
      });

      if (!result?.signedTransaction) {
        throw new Error('Invalid signing result - no signed transaction returned');
      }

      return result.signedTransaction;
      
    } catch (error: any) {
      console.error('[useWallet] Transaction signing error:', error);
      
      // ✅ ENHANCED: Auto-retry for Privy KeyQuorum session errors with fresh provider
      const isKeyQuorumError = error.message && 
                              (error.message.includes('No valid authorization signatures') ||
                               error.message.includes('authorization signatures were provided') ||
                               error.message.includes('KeyQuorum user session key is expired') ||
                               error.message.includes('signing keys may be incorrect or expired'));
      
      if (isKeyQuorumError) {
        console.log('[useWallet] 🔄 Detected KeyQuorum session error, retrying with fresh provider...');
        
        try {
          // Get fresh provider to resolve KeyQuorum session issues
          const freshProvider = await getPrivyProvider(solanaWallets);
          
          // Validate fresh provider
          if (!freshProvider || !freshProvider.request) {
            throw new Error('Fresh provider is invalid or missing request method');
          }
          
          console.log('[useWallet] ✅ Fresh provider obtained, retrying transaction signature...');
          
          // Retry with fresh provider after brief delay
          await new Promise(resolve => setTimeout(resolve, 800));
          
          const retryResult = await freshProvider.request({
            method: 'signTransaction',
            params: { transaction }
          });

          if (!retryResult?.signedTransaction) {
            throw new Error('Invalid retry signing result - no signed transaction returned');
          }

          console.log('[useWallet] ✅ Transaction successfully signed with fresh provider');
          return retryResult.signedTransaction;
          
        } catch (retryError) {
          console.error('[useWallet] Fresh provider retry failed:', retryError);
          // Fall through to throw original error
        }
      }
      
      throw error;
    }
  };

  const signAllTransactions = async (transactions: (Transaction | VersionedTransaction)[]) => {
    if (!currentWallet) {
      throw new Error('Wallet not connected');
    }
    
    // Check if the wallet has the signAllTransactions method
    if ('signAllTransactions' in currentWallet && typeof currentWallet.signAllTransactions === 'function') {
      return currentWallet.signAllTransactions(transactions);
    } else {
      throw new Error('Connected wallet does not support signAllTransactions');
    }
  };

  const signMessage = async (message: Uint8Array) => {
    if (!solanaWallets || solanaWallets.length === 0) {
      throw new Error('No Privy embedded wallet available');
    }

    console.log('[useWallet] Signing message with Privy embedded wallet');
    
    try {
      const provider = await getPrivyProvider(solanaWallets);
      
      const result = await provider.request({
        method: 'signMessage',
        params: {
          message: Buffer.from(message).toString('base64'),
        },
      });

      return result.signature;
    } catch (error: any) {
      console.error('[useWallet] Message signing error:', error);
      
      // ✅ ENHANCED: Auto-retry for Privy KeyQuorum session errors with fresh provider
      const isKeyQuorumError = error.message && 
                              (error.message.includes('No valid authorization signatures') ||
                               error.message.includes('authorization signatures were provided') ||
                               error.message.includes('KeyQuorum user session key is expired') ||
                               error.message.includes('signing keys may be incorrect or expired'));
      
      if (isKeyQuorumError) {
        console.log('[useWallet] 🔄 Detected KeyQuorum session error in message signing, retrying with fresh provider...');
        
        try {
          // Get fresh provider to resolve KeyQuorum session issues
          const freshProvider = await getPrivyProvider(solanaWallets);
          
          console.log('[useWallet] ✅ Fresh provider obtained for message signing, retrying...');
          
          // Retry with fresh provider after brief delay
          await new Promise(resolve => setTimeout(resolve, 800));
          
          const retryResult = await freshProvider.request({
            method: 'signMessage',
            params: {
              message: Buffer.from(message).toString('base64'),
            },
          });

          console.log('[useWallet] ✅ Message successfully signed with fresh provider');
          return retryResult.signature;
          
        } catch (retryError) {
          console.error('[useWallet] Fresh provider retry for message signing failed:', retryError);
          // Fall through to throw original error
        }
      }
      
      throw error;
    }
  };

  return {
    wallet: currentWallet,    // The current wallet (Privy or MWA)
    solanaWallet,             // Legacy wallet (for backward compatibility)
    publicKey,
    address,
    connected,
    sendTransaction,          // Send transaction with current wallet
    sendInstructions,         // Send instructions with current wallet
    sendBase64Transaction,    // Send base64 transaction with current wallet
    provider: currentProvider || authState.provider,
    signTransaction,          // Direct transaction signing
    signAllTransactions,      // Sign multiple transactions
    signMessage,              // Sign arbitrary messages
    isPrivy,                  // Check if using Privy
    isMWA,                    // Check if using MWA
    isPrivyReady,             // Check if Privy is ready
  };
} 