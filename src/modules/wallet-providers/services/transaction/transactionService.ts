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
  AnyTransaction,
  TransactionFormat,
  SendTransactionOptions
} from '../../types';
import { PrivyEmbeddedSolanaWalletProvider, PrivyClientError, PrivyApiError, PrivyConnectorError, PrivyProviderRpcError, PrivyEmbeddedWalletErrorCode } from '@privy-io/expo'

export type PrivyError = PrivyClientError | PrivyApiError | PrivyConnectorError | PrivyProviderRpcError | PrivyEmbeddedWalletErrorCode;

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
    walletProvider: StandardWallet,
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
      this.log('🎯 Processing wallet provider type:', walletProvider.provider);

      switch (walletProvider.provider) {
        case 'mwa':
          this.log('📱 Using MWA flow');
          filteredStatusCallback?.('Opening mobile wallet for transaction approval...');
          signature = await this.signAndSendWithMWA(
            transaction,
            connection,
            walletProvider.address!
          );
          break;

        case 'privy':
          this.log('🟣 Using direct Privy flow');
          signature = await this.signAndSendWithProvider(
            transaction,
            connection,
            walletProvider,
            undefined,
            false
          );
          break;

        default:
          throw new Error(`Unsupported wallet provider type: ${(walletProvider as any).provider}`);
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
   * Simplified method to sign and send a transaction using Privy's direct signAndSendTransaction
   * Removes Helius complexity and uses Privy's native method
   */
  private static async signAndSendWithProvider(
    transaction: AnyTransaction,
    connection: Connection,
    //TODO: Remove any
    provider: any,
    walletInfo?: { walletType: string, address: string | null },
    isRetry: boolean = false
  ): Promise<string> {

    if (!provider) {
      throw new Error('Provider is null or undefined');
    }

    const privyProvider = await provider.getProvider() as PrivyEmbeddedSolanaWalletProvider;

    this.log('signAndSendWithProvider called with walletInfo:', walletInfo, isRetry ? '(RETRY)' : '');

    try {

      const start = performance.now();

      const { signedTransaction } = await privyProvider.request({
        method: 'signTransaction',
        params: {
          transaction,
        }
      });

      if (!signedTransaction) {
        throw new Error('No valid signature returned from provider');
      }

      const signature = await connection.sendRawTransaction(signedTransaction.serialize(), {
        skipPreflight: true,
        preflightCommitment: 'processed',
        maxRetries: 3
      });

      this.log('Transaction completed with signature:', signature);

      const end = performance.now();
      this.log('Transaction completed in', end - start, 'ms');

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
        let freshProvider = await provider.getProvider();

        const retryDelay = 200;
        await new Promise(resolve => setTimeout(resolve, retryDelay));

        this.log('🔄 Retrying transaction with fresh provider...');
        return await this.signAndSendWithProvider(transaction, connection, freshProvider, walletInfo, true);
      }

      // Re-throw other errors
      throw error;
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
    provider: StandardWallet,
    options: SendTransactionOptions
  ): Promise<string> => {
    return TransactionService.signAndSendTransaction(
      txFormat,
      provider,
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