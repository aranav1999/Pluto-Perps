import {
  Connection,
  Transaction,
  VersionedTransaction,
  PublicKey,
  TransactionInstruction,
  Signer,
} from '@solana/web3.js';
import { Buffer } from 'buffer';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { Platform } from 'react-native';
import { parseTransactionError, getSuccessMessage } from '@/shared/services/transactions';
import {
  StandardWallet,
  UnifiedWallet,
  AnyTransaction,
  TransactionFormat,
  WalletProvider,
  SendTransactionOptions
} from '../../types';

export class TransactionService {
  // Enable this for detailed logging
  static DEBUG = true;
  
  // Helper for debug logging
  private static log(...args: any[]) {
    if (this.DEBUG) {
      console.log('[TransactionService]', ...args);
    }
  }

  /**
   * Helper to filter error messages from status updates
   * This prevents raw error messages from showing in the UI
   */
  static filterStatusUpdate(status: string, callback?: (status: string) => void): void {
    if (!callback) return;
    
    // Don't pass error messages to the UI status
    if (status.startsWith('Error:') || status.includes('failed:') || status.includes('Transaction failed')) {
      callback('Transaction failed');
    } else {
      callback(status);
    }
  }

  /**
   * Signs and sends a transaction using the provided wallet provider
   * Simplified version that uses Privy's direct signAndSendTransaction method
   */
  static async signAndSendTransaction(
    txFormat: TransactionFormat,
    walletProvider: WalletProvider | StandardWallet | UnifiedWallet,
    options: SendTransactionOptions
  ): Promise<string> {
    const startTime = performance.now();
    this.log('🚀 TransactionService.signAndSendTransaction called');
    this.log('Transaction format type:', txFormat.type);
    this.log('Wallet provider type:', typeof walletProvider, walletProvider?.constructor?.name);
    
    const { connection, confirmTransaction = true, maxRetries = 3, statusCallback } = options;
    let transaction: AnyTransaction;

    // Create a filtered status callback that won't show raw errors
    const filteredStatusCallback = statusCallback 
      ? (status: string) => this.filterStatusUpdate(status, statusCallback)
      : undefined;

    // Normalize the wallet provider to a standard format
    this.log('Normalizing wallet provider...');
    const normalizedProvider = this.normalizeWalletProvider(walletProvider);
    this.log('Normalized provider type:', normalizedProvider.type);

    // 1. Normalize transaction format
    try {
      if (txFormat.type === 'base64') {
        const txBuffer = Buffer.from(txFormat.data, 'base64');
        try {
          transaction = VersionedTransaction.deserialize(new Uint8Array(txBuffer));
        } catch {
          transaction = Transaction.from(txBuffer);
        }
      } else if (txFormat.type === 'instructions') {
        // Create a transaction from instructions
        const { instructions, feePayer, signers = [] } = txFormat;
        const tx = new Transaction();
        tx.add(...instructions);
        const { blockhash } = await connection.getLatestBlockhash();
        tx.recentBlockhash = blockhash;
        tx.feePayer = feePayer;
        
        // If there are additional signers, sign with them first
        if (signers.length > 0) {
          tx.sign(...signers);
        }
        
        transaction = tx;
      } else {
        transaction = txFormat.transaction;
      }
    } catch (error: any) {
      throw error;
    }

    // 2. Sign and send transaction
    let signature: string;
    try {
      this.log('🎯 Processing wallet provider type:', normalizedProvider.type);

      switch (normalizedProvider.type) {
        case 'mwa':
          this.log('📱 Using MWA flow');
          filteredStatusCallback?.('Opening mobile wallet for transaction approval...');
          signature = await this.signAndSendWithMWA(
            transaction,
            connection,
            normalizedProvider.walletAddress
          );
          break;

        case 'standard':
          this.log('🔑 Using StandardWallet flow');
          const wallet = normalizedProvider.wallet;
          if (!wallet) {
            throw new Error('No wallet provided for standard wallet provider');
          }
          
          this.log('StandardWallet provider:', wallet.provider);
          
          // Check if this is an MWA StandardWallet
          if (wallet.provider === 'mwa') {
            this.log('📱 StandardWallet is MWA type');
            filteredStatusCallback?.('Opening mobile wallet for transaction approval...');
            const walletAddress = wallet.address || wallet.publicKey;
            if (!walletAddress) {
              throw new Error('No wallet address found for MWA wallet');
            }
            signature = await this.signAndSendWithMWA(
              transaction,
              connection,
              walletAddress
            );
          } else {
            // Privy StandardWallet flow - simplified
            this.log('🟣 StandardWallet is Privy type - getting provider...');
            const provider = await wallet.getProvider();
            if (!provider) {
              throw new Error(`No provider available for ${wallet.provider} wallet`);
            }
            
            this.log('🟣 Using Privy direct signAndSendTransaction');
            signature = await this.signAndSendWithProvider(
              transaction,
              connection,
              provider,
              wallet.getWalletInfo?.(),
              false
            );
          }
          break;

        case 'privy':
          this.log('🟣 Using direct Privy flow');
          signature = await this.signAndSendWithProvider(
            transaction,
            connection,
            normalizedProvider.provider,
            undefined,
            false
          );
          break;

        case 'autodetect':
          this.log('🔍 Using autodetect flow');
          if (normalizedProvider.currentProvider === 'mwa') {
            this.log('🔍 Autodetected MWA provider');
            filteredStatusCallback?.('Opening mobile wallet for transaction approval...');
            const walletAddress = 
              normalizedProvider.provider.address || 
              normalizedProvider.provider.publicKey;
            
            if (!walletAddress) {
              throw new Error('No wallet address found for MWA provider');
            }
            
            signature = await this.signAndSendWithMWA(
              transaction,
              connection,
              walletAddress
            );
          } else {
            this.log('🔍 Autodetected Privy provider');
            signature = await this.signAndSendWithProvider(
              transaction,
              connection,
              normalizedProvider.provider,
              undefined,
              false
            );
          }
          break;

        default:
          throw new Error(`Unsupported wallet provider type: ${(normalizedProvider as any).type}`);
      }
    } catch (error: any) {
      filteredStatusCallback?.(`Transaction signing failed: ${error.message}`);
      throw error;
    }

    // 3. Confirm transaction if needed
    if (confirmTransaction) {
      filteredStatusCallback?.('Confirming transaction...');
      let retries = 0;
      while (retries < maxRetries) {
        try {
          await connection.confirmTransaction(signature, 'confirmed');
          filteredStatusCallback?.('Transaction confirmed!');
          break;
        } catch (error) {
          retries++;
          if (retries >= maxRetries) {
            filteredStatusCallback?.('Transaction failed');
            throw new Error('Transaction confirmation failed after maximum retries.');
          }
          filteredStatusCallback?.(`Retrying confirmation (${retries}/${maxRetries})...`);
          // Wait before retrying
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }
    }

    const totalTime = performance.now() - startTime;
    this.log(`✅ TransactionService.signAndSendTransaction completed in ${totalTime.toFixed(0)}ms with signature:`, signature);
    
    return signature;
  }

  /**
   * Simplified wallet provider normalization
   */
  private static normalizeWalletProvider(provider: WalletProvider | StandardWallet | UnifiedWallet): WalletProvider {
    if (!provider || typeof provider !== 'object') {
      throw new Error('Invalid provider: must be an object');
    }

    // Check for MWA wallet patterns
    if (provider.isMWAProvider || provider.provider === 'mwa') {
      const walletAddress = provider.address || provider.publicKey;
      if (!walletAddress) {
        throw new Error('No wallet address found for MWA provider');
      }
      return { type: 'mwa', walletAddress };
    }

    // Check for StandardWallet with MWA
    if (provider.getWalletInfo && typeof provider.getWalletInfo === 'function') {
      try {
        const walletInfo = provider.getWalletInfo();
        if (walletInfo?.walletType === 'MWA') {
          const walletAddress = provider.address || provider.publicKey;
          if (walletAddress) {
            return { type: 'mwa', walletAddress };
          }
        }
      } catch (e) {
        // Continue to other checks
      }
    }

    // If it's already a typed WalletProvider, return as-is
    if ('type' in provider && typeof provider.type === 'string') {
      return provider as WalletProvider;
    }
    
    // Check for StandardWallet pattern
    if (provider.getProvider && typeof provider.getProvider === 'function') {
      return { type: 'standard', wallet: provider as StandardWallet };
    }
    
    // Check for classic Privy wallet structure
    if (provider.wallets && provider.getProvider && Array.isArray(provider.wallets)) {
      return { type: 'privy', provider };
    }
    
    // Default to autodetect for unknown patterns
    const providerType = provider.provider === 'mwa' ? 'mwa' : 'privy';
    
    return { 
      type: 'autodetect', 
      provider,
      currentProvider: providerType
    };
  }

  /**
   * Simplified method to sign and send a transaction using Privy's direct signAndSendTransaction
   * Removes Helius complexity and uses Privy's native method
   */
  private static async signAndSendWithProvider(
    transaction: AnyTransaction,
    connection: Connection,
    provider: any,
    walletInfo?: { walletType: string, address: string | null },
    isRetry: boolean = false
  ): Promise<string> {
    if (!provider) {
      throw new Error('Provider is null or undefined');
    }
    
    this.log('signAndSendWithProvider called with walletInfo:', walletInfo, isRetry ? '(RETRY)' : '');
    
    // If the provider is actually a wallet with getProvider method, call it to get the actual provider
    if (typeof provider.getProvider === 'function' && !provider.request) {
      try {
        this.log('Getting actual provider from wallet...');
        provider = await provider.getProvider();
        this.log('Successfully retrieved actual provider');
      } catch (err) {
        this.log('Failed to get actual provider:', err);
        // Continue with original provider if getting the actual one fails
      }
    }

    // Check if provider has request method (Privy standard)
    if (typeof provider.request === 'function') {
      this.log('Using Privy provider request method for signAndSendTransaction');
      
      try {
        const response = await provider.request({
          method: 'signAndSendTransaction',
          params: {
            transaction,
            connection,
          },
        });

        // Validate response structure
        if (!response) {
          throw new Error('No response returned from provider');
        }

        let signature: string;
        
        // Handle different response formats
        if (typeof response === 'string') {
          signature = response;
        } else if (response && typeof response === 'object') {
          if (response.signature) {
            signature = response.signature;
          } else if (response.data && response.data.signature) {
            signature = response.data.signature;
          } else if (response.result) {
            signature = response.result;
          } else {
            throw new Error('Invalid response format from provider - no signature found');
          }
        } else {
          throw new Error('Invalid response type from provider');
        }

        if (!signature || typeof signature !== 'string') {
          throw new Error('No valid signature returned from provider');
        }
        
        this.log('Transaction completed with signature:', signature);
        return signature;
        
      } catch (error: any) {
        // Auto-retry for Privy authorization timing issues
        const isPrivyAuthError = !isRetry && 
                                error.message && 
                                (error.message.includes('No valid authorization signatures') ||
                                 error.message.includes('authorization signatures were provided') ||
                                 error.message.includes('KeyQuorum user session key is expired') ||
                                 error.message.includes('signing keys may be incorrect or expired'));
        
        if (isPrivyAuthError) {
          this.log('🔄 Detected Privy authorization/session error, attempting retry...');
          
          // Try to get fresh provider to resolve session issues
          let freshProvider = provider;
          
          if (typeof provider?.getProvider === 'function') {
            try {
              this.log('🔄 Getting fresh Privy provider...');
              freshProvider = await provider.getProvider();
              this.log('✅ Fresh provider obtained');
            } catch (providerError) {
              this.log('⚠️ Failed to get fresh provider, using original:', providerError);
            }
          }
          
          // Reduced retry delay for better performance
          const retryDelay = 200; // Reduced from 800ms to 200ms
          await new Promise(resolve => setTimeout(resolve, retryDelay));
          
          this.log('🔄 Retrying transaction with fresh provider...');
          return await this.signAndSendWithProvider(transaction, connection, freshProvider, walletInfo, true);
        }
        
        // Re-throw other errors
        throw error;
      }
    }
    
    // Fallback: if provider has direct signAndSendTransaction method
    if (typeof provider.signAndSendTransaction === 'function') {
      this.log('Using provider direct signAndSendTransaction method');
      
      const result = await provider.signAndSendTransaction(transaction, connection);
      const signature = result.signature || result;
      
      if (!signature || typeof signature !== 'string') {
        throw new Error('No valid signature returned from direct signAndSendTransaction');
      }
      
      this.log('Transaction completed via direct method with signature:', signature);
      return signature;
    }
    
    throw new Error('Provider does not support signAndSendTransaction');
  }

  /**
   * Signs and sends a transaction using MWA (Mobile Wallet Adapter)
   */
  private static async signAndSendWithMWA(
    transaction: AnyTransaction,
    connection: Connection,
    walletAddress: string
  ): Promise<string> {
    if (Platform.OS !== 'android') {
      throw new Error('MWA is only supported on Android devices');
    }
    
    this.log('Starting MWA transaction flow for address:', walletAddress);
    
    try {
      // Import MWA dynamically to avoid issues on iOS
      let mobileWalletAdapter;
      try {
        mobileWalletAdapter = require('@solana-mobile/mobile-wallet-adapter-protocol-web3js');
      } catch (importError) {
        console.error('Failed to import mobile-wallet-adapter:', importError);
        throw new Error('Mobile Wallet Adapter module not found. Make sure @solana-mobile/mobile-wallet-adapter-protocol-web3js is installed');
      }

      if (!mobileWalletAdapter || !mobileWalletAdapter.transact) {
        throw new Error('Mobile Wallet Adapter module is invalid or missing the transact function');
      }

      const { transact } = mobileWalletAdapter;
      const { Buffer } = require('buffer');

      return await transact(async (wallet: any) => {
        try {
          this.log('Inside MWA transact callback...');
          
          // Authorize with the wallet
          const authResult = await wallet.authorize({
            cluster: 'mainnet-beta',
            identity: {
              name: 'Solana App Kit',
              uri: 'https://solanaappkit.com',
              icon: 'favicon.ico',
            },
          });
          
          this.log('MWA auth result:', authResult ? 'success' : 'failed');
          
          if (!authResult || !authResult.accounts || !authResult.accounts.length) {
            throw new Error('No accounts returned from MWA authorization');
          }
          
          // Get authorized account
          const selectedAccount = authResult.accounts[0];
          const accountAddress = selectedAccount.address;
          
          this.log('MWA selected account address:', accountAddress);
          
          // Convert base64 to PublicKey if needed
          let userPubkey: PublicKey;
          try {
            // First try to interpret as a base58 string
            userPubkey = new PublicKey(accountAddress);
          } catch (e) {
            // If that fails, try to decode from base64
            try {
              const userPubkeyBytes = Buffer.from(accountAddress, 'base64');
              userPubkey = new PublicKey(userPubkeyBytes);
            } catch (decodeError) {
              this.log('Failed to decode pubkey from base64:', decodeError);
              throw new Error(`Invalid account address format: ${accountAddress}`);
            }
          }
          
          this.log('MWA authorized with public key:', userPubkey.toBase58());
          
          // Get latest blockhash if transaction doesn't have one
          if (transaction instanceof Transaction && !transaction.recentBlockhash) {
            this.log('Getting latest blockhash for transaction');
            const { blockhash } = await connection.getLatestBlockhash();
            transaction.recentBlockhash = blockhash;
            
            // Make sure feePayer is set correctly for legacy transactions
            if (!transaction.feePayer) {
              this.log('Setting feePayer to', userPubkey.toBase58());
              transaction.feePayer = userPubkey;
            }
          }
          
          // Log transaction details for debugging
          if (transaction instanceof VersionedTransaction) {
            this.log('Versioned transaction with', transaction.message.compiledInstructions.length, 'instructions');
          } else {
            this.log('Legacy transaction with', transaction.instructions.length, 'instructions');
          }
          
          // Sign the transaction
          this.log('Calling wallet.signTransactions...');
          const signedTransactions = await wallet.signTransactions({
            transactions: [transaction],
          });
          
          if (!signedTransactions?.length) {
            throw new Error('No signed transactions returned from MWA');
          }
          
          // Send the signed transaction directly via connection
          const signedTx = signedTransactions[0];
          this.log('Submitting signed transaction to network...');
          const signature = await connection.sendRawTransaction(signedTx.serialize(), {
            skipPreflight: false,
            preflightCommitment: 'confirmed',
            maxRetries: 3
          });
          this.log('Transaction sent with signature:', signature);
          
          return signature;
        } catch (error: any) {
          this.log('MWA transaction error:', error);
          
          // Provide more detailed error information
          let errorMessage = `MWA transaction failed: ${error.message}`;
          if (error.logs) {
            errorMessage += `\nLogs: ${error.logs.slice(0, 3).join('\n')}`;
          }
          
          throw new Error(errorMessage);
        }
      });
    } catch (error: any) {
      this.log('MWA module error:', error);
      throw new Error(`MWA transaction failed: ${error.message}`);
    }
  }
}

/**
 * React hook for using the transaction service with the current wallet provider
 */
export function useTransactionService() {
  // Get the current provider from Redux state
  const currentProvider = useAppSelector(state => state.auth.provider);
  const walletAddress = useAppSelector(state => state.auth.address) || '';

  /**
   * Signs and sends a transaction using the current wallet provider
   */
  const signAndSendTransaction = async (
    txFormat: TransactionFormat,
    provider: any,
    options: SendTransactionOptions
  ): Promise<string> => {
    // If provider is a StandardWallet, use that directly
    if (provider && provider.provider && provider.getProvider) {
      return TransactionService.signAndSendTransaction(
        txFormat,
        { type: 'standard', wallet: provider },
        options
      );
    }
    
    // Otherwise fall back to autodetect
    return TransactionService.signAndSendTransaction(
      txFormat,
      { type: 'autodetect', provider, currentProvider: currentProvider || 'privy' },
      options
    );
  };

  /**
   * Signs and sends a transaction created from instructions
   */
  const signAndSendInstructions = async (
    instructions: TransactionInstruction[],
    feePayer: PublicKey,
    provider: any,
    connection: Connection,
    options?: Partial<SendTransactionOptions>
  ): Promise<string> => {
    const txOptions: SendTransactionOptions = {
      connection,
      ...options,
    };

    return signAndSendTransaction(
      { type: 'instructions', instructions, feePayer },
      provider,
      txOptions
    );
  };

  /**
   * Signs and sends a base64-encoded transaction
   */
  const signAndSendBase64 = async (
    base64Tx: string,
    provider: any,
    connection: Connection,
    options?: Partial<SendTransactionOptions>
  ): Promise<string> => {
    const txOptions: SendTransactionOptions = {
      connection,
      ...options,
    };

    return signAndSendTransaction(
      { type: 'base64', data: base64Tx },
      provider,
      txOptions
    );
  };

  return {
    signAndSendTransaction,
    signAndSendInstructions,
    signAndSendBase64,
    currentProvider,
    walletAddress,
  };
}