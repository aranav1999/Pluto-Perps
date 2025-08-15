import { useCallback } from 'react';
import { Alert } from 'react-native';
import { PublicKey, Transaction, VersionedTransaction, Connection, clusterApiUrl, Cluster } from '@solana/web3.js';
import { CLUSTER, HELIUS_STAKED_URL } from '@env';
import { ENDPOINTS } from '@/shared/config/constants';
import { useToast } from '@/shared/contexts';

import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { useAnalytics } from '@/shared/services/analyticsService';
import {
  launchTokenViaSendshot,
  launchTokenViaSendshotFrontendSigned,
  submitSignedTransaction,
  claimMintKeypair,
  getPendingFees,
  claimCreatorFees,
  SendshotLaunchParams,
  SendshotFeeParams,
} from '../services/sendshotService';

export function useSendshot() {
  const { solanaWallet } = useAuth();
  const { wallet, address, signTransaction, sendBase64Transaction } = useWallet();
  const analytics = useAnalytics();
  const { showToast } = useToast();

  // Helper to safely get wallet provider
  const getWalletProvider = () => (wallet as any)?.provider || 'privy';

  /**
   * Launch a new token on Sendshot
   */
  const launchToken = useCallback(
    async ({
      tokenName,
      tokenSymbol,
      description = '',
      twitter = '',
      telegram = '',
      website = '',
      imageUri,
      solAmount = 0,
      platform = 'pumpfun',
      onStatusUpdate,
    }: {
      tokenName: string;
      tokenSymbol: string;
      description?: string;
      twitter?: string;
      telegram?: string;
      website?: string;
      imageUri: string;
      solAmount?: number;
      platform?: 'pumpfun' | 'meteora';
      onStatusUpdate?: (status: string) => void;
    }) => {
      // Use the best available wallet - prefer StandardWallet
      const availableWallet = wallet || solanaWallet;

      if (!availableWallet) {
        Alert.alert('Error', 'No Solana wallet found. Please connect first.');
        return;
      }

      // Use the best available address
      const userPublicKey =
        address || solanaWallet?.wallets?.[0]?.publicKey || '';

      if (!userPublicKey) {
        Alert.alert('Error', 'No wallet address found. Please connect your wallet.');
        return;
      }

      const startTime = Date.now();

      try {
        console.log('[useSendshot.launchToken] Creating token:', {
          tokenName,
          tokenSymbol,
          description,
          twitter,
          telegram,
          website,
          imageUri,
          solAmount,
          platform,
          walletProvider: getWalletProvider(), // Default to privy for legacy wallet
        });

                 // Track sendshot token launch attempt
         analytics.trackEvent('sendshot_launch_attempt', {
           token_name: tokenName,
           token_symbol: tokenSymbol,
           description: description,
           has_twitter: !!twitter,
           has_telegram: !!telegram,
           has_website: !!website,
           has_image: !!imageUri,
           initial_sol_amount: solAmount,
           platform: platform,
           wallet_provider: getWalletProvider(),
           user_wallet: address,
         });

        onStatusUpdate?.('Preparing token launch...');

        // Validate user public key
        if (!PublicKey.isOnCurve(new PublicKey(userPublicKey))) {
          throw new Error('Invalid wallet public key');
        }

        const launchParams: SendshotLaunchParams = {
          userPublicKey,
          tokenName,
          tokenSymbol,
          description,
          imageUri,
          amount: solAmount,
          twitter,
          telegram,
          website,
          platform,
          onStatusUpdate,
        };

        const result = await launchTokenViaSendshotFrontendSigned(launchParams);
        console.log('[useSendshot.launchToken] Result:', result);

        // Check if we need to sign the transaction
        console.log('[useSendshot.launchToken] Checking signing need:', {
          success: result.success,
          needsSigning: result.needsSigning,
          hasUnsignedTx: !!result.data?.unsignedTransaction
        });
        
        if (result.success && result.needsSigning && result.data?.unsignedTransaction) {
          onStatusUpdate?.('Signing transaction with wallet...');
          
          try {
            // Get the unsigned transaction
            const unsignedTx = result.data.unsignedTransaction;
            console.log('[useSendshot.launchToken] Signing transaction:', unsignedTx.substring(0, 50) + '...');
            
            // Decode the transaction
            const transactionBuffer = Buffer.from(unsignedTx, 'base64');
            const uint8Array = new Uint8Array(transactionBuffer);
            let transaction: Transaction | VersionedTransaction;
            
            try {
              // Try as VersionedTransaction first
              transaction = VersionedTransaction.deserialize(uint8Array);
            } catch {
              // Fall back to legacy Transaction
              transaction = Transaction.from(uint8Array);
            }
            
            // Sign the transaction using the abstracted hook, which handles Privy correctly.
            let signedTransaction: Transaction | VersionedTransaction;
            
            if (!signTransaction) {
              throw new Error('The wallet signing function is not available. Please ensure your wallet is connected properly.');
            }

            signedTransaction = await signTransaction(transaction);
            
            // Serialize the signed transaction
            const signedTxBase64 = Buffer.from(signedTransaction.serialize()).toString('base64');
            
            onStatusUpdate?.('Submitting signed transaction...');
            
            // Submit the signed transaction with original parameters
            const submitResult = await submitSignedTransaction(signedTxBase64, result.data.mintAddress);
            console.log("Signed transaction", signedTxBase64);
            console.log("Signature", signedTransaction.signatures[0]);
            
            if (!submitResult.success) {
              throw new Error(submitResult.error || 'Failed to submit signed transaction');
            }
            
            const endTime = Date.now();
            const duration = endTime - startTime;
            
            // Track successful launch
            analytics.trackEvent('sendshot_launch_success', {
              token_name: tokenName,
              token_symbol: tokenSymbol,
              mint_address: submitResult.data?.mintAddress,
              transaction_id: submitResult.data?.transactionId,
              duration_ms: duration,
              platform: platform,
              wallet_provider: getWalletProvider(),
              user_wallet: address,
            });

            onStatusUpdate?.(`Token launched successfully! Mint: ${submitResult.data?.mintAddress}`);
            return {
              success: true,
              mintAddress: submitResult.data?.mintAddress,
              transactionId: submitResult.data?.transactionId,
            };
            
          } catch (signingError: any) {
            console.error('[useSendshot.launchToken] Signing failed:', signingError);
            
            const endTime = Date.now();
            const duration = endTime - startTime;
            
            analytics.trackEvent('sendshot_launch_error', {
              token_name: tokenName,
              token_symbol: tokenSymbol,
              error: `Signing failed: ${signingError.message}`,
              duration_ms: duration,
              platform: platform,
              wallet_provider: getWalletProvider(),
              user_wallet: address,
            });
            
            onStatusUpdate?.(`Signing failed: ${signingError.message}`);
            return {
              success: false,
              error: `Signing failed: ${signingError.message}`,
            };
          }
        }

        const endTime = Date.now();
        const duration = endTime - startTime;

        if (result.success && result.data) {
                     // Track successful launch
           analytics.trackEvent('sendshot_launch_success', {
             token_name: tokenName,
             token_symbol: tokenSymbol,
             mint_address: result.data.mintAddress,
             transaction_id: result.data.transactionId,
             duration_ms: duration,
             platform: platform,
             wallet_provider: getWalletProvider(),
             user_wallet: address,
           });

          onStatusUpdate?.(`Token launched successfully! Mint: ${result.data.mintAddress}`);
          return {
            success: true,
            mintAddress: result.data.mintAddress,
            transactionId: result.data.transactionId,
          };
        } else {
          // Track failed launch
          analytics.trackEvent('sendshot_launch_error', {
            token_name: tokenName,
            token_symbol: tokenSymbol,
            error: result.error || 'Unknown error',
            duration_ms: duration,
            platform: platform,
            wallet_provider: getWalletProvider(),
            user_wallet: address,
          });

          onStatusUpdate?.(`Launch failed: ${result.error}`);
          return {
            success: false,
            error: result.error || 'Unknown error',
          };
        }
      } catch (error: any) {
        const endTime = Date.now();
        const duration = endTime - startTime;

        console.error('[useSendshot.launchToken] Error:', error);

        // Track error
        analytics.trackEvent('sendshot_launch_error', {
          token_name: tokenName,
          token_symbol: tokenSymbol,
          error: error.message,
          duration_ms: duration,
          platform: platform,
          wallet_provider: getWalletProvider(),
          user_wallet: address,
        });

        onStatusUpdate?.(`Launch failed: ${error.message}`);
        return {
          success: false,
          error: error.message || 'Unknown error',
        };
      }
    },
    [address, solanaWallet, wallet, analytics, signTransaction],
  );

  /**
   * Launch a new token on Sendshot (Frontend signed)
   */
  const launchTokenFrontendSigned = useCallback(
    async ({
      tokenName,
      tokenSymbol,
      description = '',
      twitter = '',
      telegram = '',
      website = '',
      imageUri,
      solAmount = 0,
      platform = 'pumpfun',
      onStatusUpdate,
    }: {
      tokenName: string;
      tokenSymbol: string;
      description?: string;
      twitter?: string;
      telegram?: string;
      website?: string;
      imageUri: string;
      solAmount?: number;
      platform?: 'pumpfun' | 'meteora';
      onStatusUpdate?: (status: string) => void;
    }) => {
      // Use the best available wallet - prefer StandardWallet
      const availableWallet = wallet || solanaWallet;

      if (!availableWallet) {
        Alert.alert('Error', 'No Solana wallet found. Please connect first.');
        return;
      }

      // Use the best available address
      const userPublicKey =
        address || solanaWallet?.wallets?.[0]?.publicKey || '';

      if (!userPublicKey) {
        Alert.alert('Error', 'No wallet address found. Please connect your wallet.');
        return;
      }

      const startTime = Date.now();

      try {
        console.log('[useSendshot.launchTokenFrontendSigned] Creating token:', {
          tokenName,
          tokenSymbol,
          description,
          twitter,
          telegram,
          website,
          imageUri,
          solAmount,
          platform,
          walletProvider: getWalletProvider(),
        });

        // Track sendshot token launch attempt (frontend signed)
        analytics.trackEvent('sendshot_launch_frontend_signed_attempt', {
          token_name: tokenName,
          token_symbol: tokenSymbol,
          description: description,
          has_twitter: !!twitter,
          has_telegram: !!telegram,
          has_website: !!website,
          has_image: !!imageUri,
          initial_sol_amount: solAmount,
          platform: platform,
          wallet_provider: getWalletProvider(),
          user_wallet: address,
        });

        onStatusUpdate?.('Preparing token launch (frontend signed)...');

        // Validate user public key
        if (!PublicKey.isOnCurve(new PublicKey(userPublicKey))) {
          throw new Error('Invalid wallet public key');
        }

        const launchParams: SendshotLaunchParams = {
          userPublicKey,
          tokenName,
          tokenSymbol,
          description,
          imageUri,
          amount: solAmount,
          twitter,
          telegram,
          website,
          platform,
          onStatusUpdate,
        };

        const result = await launchTokenViaSendshotFrontendSigned(launchParams);
        console.log('[useSendshot.launchTokenFrontendSigned] Result:', result);
        


        const endTime = Date.now();
        const duration = endTime - startTime;

        if (result.success && result.data) {

          const tx = VersionedTransaction.deserialize(Buffer.from(result.data.unsignedTransaction || '', 'base64'));
          const signedTransaction = await signTransaction(tx);

          const signedBase64 = Buffer.from(signedTransaction.serialize()).toString('base64');
          const submit = await submitSignedTransaction(signedBase64, result.data.mintAddress);

          if (submit.success) {

            // Track successful launch
            analytics.trackEvent('sendshot_launch_frontend_signed_success', {
              token_name: tokenName,
              token_symbol: tokenSymbol,
              mint_address: result.data.mintAddress,
              transaction_id: result.data.transactionId,
              duration_ms: duration,
              platform: platform,
              wallet_provider: getWalletProvider(),
              user_wallet: address,
            });

            onStatusUpdate?.(`Token launched successfully! Mint: ${result.data.mintAddress}`);
            return {
              success: true,
              mintAddress: result.data.mintAddress,
              transactionId: result.data.transactionId,
            };
          } else {
            // Track failed launch
          analytics.trackEvent('sendshot_launch_frontend_signed_error', {
            token_name: tokenName,
            token_symbol: tokenSymbol,
            mint_address: result.data.mintAddress,
            transaction_id: result.data.transactionId,
            duration_ms: duration,
            platform: platform,
            wallet_provider: getWalletProvider(),
            user_wallet: address,
          });

          onStatusUpdate?.(`Launch failed: ${result.error}`);
          return {
            success: true,
              mintAddress: result.data.mintAddress,
              transactionId: result.data.transactionId,
            };
          }
        } else {
          // Track failed launch
          analytics.trackEvent('sendshot_launch_frontend_signed_error', {
            token_name: tokenName,
            token_symbol: tokenSymbol,
            error: result.error || 'Unknown error',
            duration_ms: duration,
            platform: platform,
            wallet_provider: getWalletProvider(),
            user_wallet: address,
          });

          onStatusUpdate?.(`Launch failed: ${result.error}`);
          return {
            success: false,
            error: result.error || 'Unknown error',
          };
        }
      } catch (error: any) {
        const endTime = Date.now();
        const duration = endTime - startTime;

        console.error('[useSendshot.launchTokenFrontendSigned] Error:', error);

        // Track error
        analytics.trackEvent('sendshot_launch_frontend_signed_error', {
          token_name: tokenName,
          token_symbol: tokenSymbol,
          error: error.message,
          duration_ms: duration,
          platform: platform,
          wallet_provider: getWalletProvider(),
          user_wallet: address,
        });

        onStatusUpdate?.(`Launch failed: ${error.message}`);
        return {
          success: false,
          error: error.message || 'Unknown error',
        };
      }
    },
    [address, solanaWallet, wallet, analytics, signTransaction],
  );

  /**
   * Claim mint keypair for a previously minted token
   */
  const claimKeypair = useCallback(
    async (mintAddress: string) => {
      try {
        console.log('[useSendshot.claimKeypair] Claiming keypair for:', mintAddress);

        analytics.trackEvent('sendshot_claim_keypair_attempt', {
          mint_address: mintAddress,
          user_wallet: address,
        });

        const result = await claimMintKeypair(mintAddress);

        if (result.success) {
          analytics.trackEvent('sendshot_claim_keypair_success', {
            mint_address: mintAddress,
            user_wallet: address,
          });

          Alert.alert('Success', 'Mint keypair claimed successfully!');
          return { success: true };
        } else {
          analytics.trackEvent('sendshot_claim_keypair_error', {
            mint_address: mintAddress,
            error: result.error || 'Unknown error',
            user_wallet: address,
          });

          Alert.alert('Error', result.error || 'Failed to claim keypair');
          return { success: false, error: result.error };
        }
      } catch (error: any) {
        console.error('[useSendshot.claimKeypair] Error:', error);

        analytics.trackEvent('sendshot_claim_keypair_error', {
          mint_address: mintAddress,
          error: error.message,
          user_wallet: address,
        });

        Alert.alert('Error', error.message || 'Failed to claim keypair');
        return { success: false, error: error.message };
      }
    },
    [address, analytics],
  );

  /**
   * Get pending fees for a token
   */
  const getPendingTokenFees = useCallback(
    async (tokenMint: string, claimer: string) => {
      try {
        console.log('[useSendshot.getPendingTokenFees] Getting fees for:', { tokenMint, claimer });

        const result = await getPendingFees({ tokenMint, claimer });

        if (result.success) {
          console.log('[useSendshot.getPendingTokenFees] Fees retrieved:', result.data);
          return { success: true, data: result.data };
        } else {
          console.error('[useSendshot.getPendingTokenFees] Error:', result.error);
          return { success: false, error: result.error };
        }
      } catch (error: any) {
        console.error('[useSendshot.getPendingTokenFees] Error:', error);
        return { success: false, error: error.message };
      }
    },
    [],
  );

  /**
   * Claim creator fees for a token
   */
  const claimTokenFees = useCallback(
    async (tokenMint: string, claimer: string) => {
      try {
        console.log('[useSendshot.claimTokenFees] Claiming fees for:', { tokenMint, claimer });

        analytics.trackEvent('sendshot_claim_fees_attempt', {
          token_mint: tokenMint,
          claimer: claimer,
          user_wallet: address,
        });

        const result = await claimCreatorFees({ tokenMint, claimer });

        if (result.success && result.data && result.data.transaction) {
          // Normalize tx to base64 string in case API returns various shapes
          let base64Tx: string | null = null as any;
          const txField: any = (result.data as any).transaction;
          if (typeof txField === 'string') {
            base64Tx = txField;
          } else if (txField && typeof txField.tx === 'string') {
            base64Tx = txField.tx;
          } else if (Array.isArray(txField)) {
            // Array of numbers → Uint8Array → base64
            base64Tx = Buffer.from(new Uint8Array(txField)).toString('base64');
          } else if (txField && Array.isArray(txField.data)) {
            base64Tx = Buffer.from(new Uint8Array(txField.data)).toString('base64');
          } else if (txField && typeof txField.data === 'string') {
            base64Tx = txField.data;
          }

          if (!base64Tx || typeof base64Tx !== 'string') {
            throw new Error('Invalid transaction payload received from API');
          }

          // Build a connection for submitting the transaction
          const rpcUrl =
            HELIUS_STAKED_URL || ENDPOINTS.helius || clusterApiUrl(CLUSTER as Cluster);
          const connection = new Connection(rpcUrl, 'confirmed');

          // Send the base64 transaction using the wallet's transaction service
          const signature = await sendBase64Transaction(base64Tx, connection, {
            confirmTransaction: false,
          });

          analytics.trackEvent('sendshot_claim_fees_success', {
            token_mint: tokenMint,
            claimer: claimer,
            user_wallet: address,
            signature,
          });

          // Show success toast
          showToast(`Fees claimed. Tx: ${signature.slice(0, 8)}...`, false, true);
          return {
            success: true,
            signature,
          };
        } else {
          analytics.trackEvent('sendshot_claim_fees_error', {
            token_mint: tokenMint,
            claimer: claimer,
            error: result.error || 'Unknown error',
            user_wallet: address,
          });

          Alert.alert('Error', result.error || 'Failed to claim fees');
          return { success: false, error: result.error };
        }
      } catch (error: any) {
        console.error('[useSendshot.claimTokenFees] Error:', error);

        analytics.trackEvent('sendshot_claim_fees_error', {
          token_mint: tokenMint,
          claimer: claimer,
          error: error.message,
          user_wallet: address,
        });

        Alert.alert('Error', error.message || 'Failed to claim fees');
        return { success: false, error: error.message };
      }
    },
    [address, analytics, sendBase64Transaction, showToast],
  );

  return {
    launchToken,
    launchTokenFrontendSigned,
    claimKeypair,
    getPendingTokenFees,
    claimTokenFees,
  };
} 