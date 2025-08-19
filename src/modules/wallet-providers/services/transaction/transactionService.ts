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
import { CLUSTER } from '@env';
import { store } from '@/shared/state/store';
import { parseTransactionError, getSuccessMessage } from '@/shared/services/transactions';
import { showSuccessNotification, showErrorNotification } from '@/shared/state/notification/reducer';
import {
  StandardWallet,
  UnifiedWallet,
  AnyTransaction,
  TransactionFormat,
  WalletProvider,
  SendTransactionOptions
} from '../../types';

/**
 * Centralized transaction service for handling all transaction types and providers
 */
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
   * Display a transaction success notification
   */
  static showSuccess(signature: string, type?: 'swap' | 'transfer' | 'stake' | 'nft' | 'token'): void {
    const message = getSuccessMessage(signature, type);
    store.dispatch(showSuccessNotification({ message, signature }));
  }

  /**
   * Display a transaction error notification with parsed message
   */
  static showError(error: any): void {
    const message = parseTransactionError(error);
    store.dispatch(showErrorNotification({ message }));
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
   * @param txFormat - The transaction format (transaction object, base64 encoded, or instructions)
   * @param walletProvider - The wallet provider to use for signing
   * @param options - Additional options for sending the transaction
   * @returns A promise that resolves to the transaction signature
   */
  static async signAndSendTransaction(
    txFormat: TransactionFormat,
    walletProvider: WalletProvider | StandardWallet | UnifiedWallet,
    options: SendTransactionOptions
  ): Promise<string> {
    const { connection, confirmTransaction = true, maxRetries = 3, statusCallback } = options;
    let transaction: AnyTransaction;

    // Create a filtered status callback that won't show raw errors
    const filteredStatusCallback = statusCallback 
      ? (status: string) => this.filterStatusUpdate(status, statusCallback)
      : undefined;

    // Normalize the wallet provider to a standard format
    const normalizedProvider = this.normalizeWalletProvider(walletProvider);
    this.log("Normalized provider type:", normalizedProvider.type);

    // 1. Normalize transaction format
    try {
      // 1. Process transaction format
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
      this.showError(error);
      throw error;
    }

    // 2. Sign and send transaction
    let signature: string;
    try {
      // 2. Process wallet provider and sign the transaction
      filteredStatusCallback?.('Sending transaction to wallet for signing...');

      switch (normalizedProvider.type) {
        case 'mwa':
          filteredStatusCallback?.('Opening mobile wallet for transaction approval...');
          this.log("Using MWA transaction flow");
          signature = await this.signAndSendWithMWA(
            transaction,
            connection,
            normalizedProvider.walletAddress
          );
          break;

        case 'standard':
          const wallet = normalizedProvider.wallet;
          if (!wallet) {
            throw new Error('No wallet provided for standard wallet provider');
          }
          
          // Check if this is an MWA StandardWallet
          if (wallet.provider === 'mwa') {
            filteredStatusCallback?.('Opening mobile wallet for transaction approval...');
            this.log("Standard wallet with MWA provider, using MWA flow");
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
            // Privy StandardWallet flow
            const provider = await wallet.getProvider();
            if (!provider) {
              throw new Error(`No provider available for ${wallet.provider} wallet`);
            }
            
            signature = await this.signAndSendWithProvider(
              transaction,
              connection,
              provider,
              wallet.getWalletInfo?.()
            );
          }
          break;

        case 'privy':
          signature = await this.signAndSendWithPrivy(
            transaction,
            connection,
            normalizedProvider.provider
          );
          break;

        case 'autodetect':
          // Auto-detect between Privy and MWA only
          if (normalizedProvider.currentProvider === 'mwa') {
            filteredStatusCallback?.('Opening mobile wallet for transaction approval...');
            this.log("Autodetected MWA provider");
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
            // Default to Privy for all other cases
            this.log("Autodetected Privy provider");
            signature = await this.signAndSendWithPrivy(
              transaction,
              connection,
              normalizedProvider.provider
            );
          }
          break;

        default:
          this.showError(new Error(`Unsupported wallet provider type: ${(normalizedProvider as any).type}`));
          throw new Error(`Unsupported wallet provider type: ${(normalizedProvider as any).type}`);
      }
    } catch (error: any) {
      filteredStatusCallback?.(`Transaction signing failed: ${error.message}`);
      this.showError(error);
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
          this.showSuccess(signature);
          break;
        } catch (error) {
          retries++;
          if (retries >= maxRetries) {
            filteredStatusCallback?.('Transaction failed');
            this.showError(new Error('Transaction confirmation failed after maximum retries.'));
            throw new Error('Transaction confirmation failed after maximum retries.');
          }
          filteredStatusCallback?.(`Retrying confirmation (${retries}/${maxRetries})...`);
          // Wait before retrying
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }
    } else {
      // Show success even if we don't wait for confirmation
      this.showSuccess(signature);
    }

    return signature;
  }

  /**
   * Simplified wallet provider normalization for Privy and MWA only
   */
  private static normalizeWalletProvider(provider: WalletProvider | StandardWallet | UnifiedWallet): WalletProvider {
    this.log("Normalizing provider:", typeof provider, provider ? Object.keys(provider).slice(0, 5) : 'null');
    
    if (!provider || typeof provider !== 'object') {
      throw new Error('Invalid provider: must be an object');
    }

    // Check for MWA wallet patterns
    if (provider.isMWAProvider || provider.provider === 'mwa') {
      const walletAddress = provider.address || provider.publicKey;
      if (!walletAddress) {
        throw new Error('No wallet address found for MWA provider');
      }
      this.log("Detected MWA provider with address:", walletAddress.slice(0, 8) + '...');
      return { type: 'mwa', walletAddress };
    }

    // Check for StandardWallet with MWA
    if (provider.getWalletInfo && typeof provider.getWalletInfo === 'function') {
      try {
        const walletInfo = provider.getWalletInfo();
        if (walletInfo?.walletType === 'MWA') {
          const walletAddress = provider.address || provider.publicKey;
          if (walletAddress) {
            this.log("Detected StandardWallet MWA with address:", walletAddress.slice(0, 8) + '...');
            return { type: 'mwa', walletAddress };
          }
        }
      } catch (e) {
        // Continue to other checks
      }
    }

    // If it's already a typed WalletProvider, return as-is
    if ('type' in provider && typeof provider.type === 'string') {
      this.log("Using existing provider type:", provider.type);
      return provider as WalletProvider;
    }
    
    // Check for StandardWallet pattern
    if (provider.getProvider && typeof provider.getProvider === 'function') {
      this.log("Detected StandardWallet pattern");
      return { type: 'standard', wallet: provider as StandardWallet };
    }
    
    // Check for classic Privy wallet structure
    if (provider.wallets && provider.getProvider && Array.isArray(provider.wallets)) {
      this.log("Detected Privy wallet structure");
      return { type: 'privy', provider };
    }
    
    // Default to autodetect for unknown patterns
    const providerType = provider.provider === 'mwa' ? 'mwa' : 'privy';
    this.log("Using autodetect with provider type:", providerType);
    
    return { 
      type: 'autodetect', 
      provider,
      currentProvider: providerType
    };
  }

  /**
   * Generic method to sign and send a transaction using any provider
   * This simplifies the code since most providers follow the same pattern
   */
  private static async signAndSendWithProvider(
    transaction: AnyTransaction,
    connection: Connection,
    provider: any,
    walletInfo?: { walletType: string, address: string | null }
  ): Promise<string> {
    if (!provider) {
      throw new Error('Provider is null or undefined');
    }
    
    // If the provider is actually a wallet with getProvider method, call it to get the actual provider
    if (typeof provider.getProvider === 'function' && !provider.request) {
      this.log('Provider is a wallet object with getProvider method, calling it to get actual provider');
      try {
        provider = await provider.getProvider();
      } catch (err) {
        this.log('Error getting provider from wallet:', err);
        // Continue with original provider if getting the actual one fails
      }
    }

    // If provider doesn't have a request method but has direct signing methods, create a wrapper
    if (typeof provider.request !== 'function') {
      this.log('Provider missing request method, attempting to enhance provider', 
        walletInfo ? `for ${walletInfo.walletType}` : '');
      
      // Standard provider enhancement logic - check if provider has direct signing capabilities
      if (typeof provider.signAndSendTransaction === 'function' || typeof provider.signTransaction === 'function') {
        // Create an enhanced provider with request method
        const enhancedProvider = {
          ...provider,
          request: async ({ method, params }: any) => {
            this.log(`[enhancedProvider] Method requested: ${method}`);
            
            if (method === 'signAndSendTransaction') {
              const { transaction } = params;
              this.log('[enhancedProvider] Processing signAndSendTransaction request');
              
              // Direct signAndSendTransaction if available
              if (typeof provider.signAndSendTransaction === 'function') {
                this.log('[enhancedProvider] Using provider.signAndSendTransaction');
                const result = await provider.signAndSendTransaction(transaction);
                return { signature: result.signature || result };
              } 
              // Fall back to manual sign+send
              else if (typeof provider.signTransaction === 'function') {
                this.log('[enhancedProvider] Using manual sign+send flow');
                
                // 1. Sign transaction
                const signedTx = await provider.signTransaction(transaction);
                
                // 2. Send raw transaction
                const rawTransaction = signedTx instanceof VersionedTransaction 
                  ? signedTx.serialize()
                  : signedTx.serialize();
                  
                const signature = await connection.sendRawTransaction(rawTransaction, {
                  skipPreflight: false, 
                  preflightCommitment: 'confirmed',
                  maxRetries: 3
                });
                
                this.log('[enhancedProvider] Transaction sent with signature:', signature);
                return { signature };
              }
            }
            
            throw new Error(`Method ${method} not supported by enhanced provider`);
          }
        };
        
        this.log('Successfully enhanced provider with request method');
        provider = enhancedProvider;
      } else {
        // Log more information about the provider to help debug
        this.log('Provider lacking required methods. Available methods:', 
          Object.getOwnPropertyNames(provider).filter(p => typeof provider[p] === 'function'));
        
        if (provider.wallet) {
          this.log('Provider wallet methods:', 
            Object.getOwnPropertyNames(provider.wallet).filter(p => typeof provider.wallet[p] === 'function'));
        }
        
        throw new Error('Invalid provider: missing request method and no alternative signing methods');
      }
    }

    // Now use the enhanced or original provider
    console.log('[TransactionService] Making provider request for signAndSendTransaction...');
    const response = await provider.request({
      method: 'signAndSendTransaction',
      params: {
        transaction,
        connection,
      },
    });

    console.log('[TransactionService] Provider response:', typeof response, response);

    // ✅ CRITICAL FIX: Validate response structure to prevent "Cannot read property" errors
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
        console.error('[TransactionService] Unexpected response structure:', response);
        throw new Error('Invalid response format from provider - no signature found');
      }
    } else {
      throw new Error('Invalid response type from provider');
    }

    if (!signature || typeof signature !== 'string') {
      throw new Error('No valid signature returned from provider');
    }
    
    console.log('[TransactionService] Successfully extracted signature:', signature);
    return signature;
  }

  /**
   * Private method to sign and send a transaction using Privy
   */
  private static async signAndSendWithPrivy(
    transaction: AnyTransaction,
    connection: Connection,
    provider: any
  ): Promise<string> {
    return this.signAndSendWithProvider(transaction, connection, provider);
  }

  /**
   * Helper to check if a transaction has already been signed
   */
  private static isTransactionSigned(transaction: AnyTransaction): boolean {
    if (transaction instanceof VersionedTransaction) {
      // For versioned transactions, check if there are signatures
      return transaction.signatures.length > 0 && 
        transaction.signatures.some(sig => sig.length > 0);
    } else {
      // For legacy transactions, check the signatures array
      return transaction.signatures.length > 0 && 
        transaction.signatures.some(sig => sig.signature !== null);
    }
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
            cluster: CLUSTER || 'mainnet-beta',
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
          
          // Send the signed transaction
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