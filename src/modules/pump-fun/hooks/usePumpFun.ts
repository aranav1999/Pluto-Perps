// File: src/modules/pumpFun/hooks/usePumpFun.ts

import {useCallback} from 'react';
import {Alert} from 'react-native';
import {useAuth} from '@/modules/wallet-providers';
import {useWallet} from '@/modules/wallet-providers';
import {
  buyTokenViaPumpfun,
  sellTokenViaPumpfun,
  createAndBuyTokenViaPumpfun,
} from '@/modules/pump-fun/services/pumpfunService';
import {TransactionService} from '@/modules/wallet-providers';
import {
  PumpfunBuyParams,
  PumpfunSellParams,
  PumpfunLaunchParams,
} from '../types';
import {
  verifyToken,
  VerifyTokenParams,
} from '@/shared/services/rugCheckService';
import { useLaunchedTokens } from '@/shared/hooks/useLaunchedTokens';
import { useAnalytics } from '@/shared/services/analyticsService';

/**
 * Hook for interacting with Pump.fun platform
 * @returns Methods for buying, selling, and launching tokens on Pump.fun
 */
export function usePumpFun() {
  const {wallet, solanaWallet} = useAuth();
  // Also use the new useWallet hook which provides standard transaction methods
  const {publicKey, address, connected, signMessage} = useWallet();
  
  // Use the launched tokens hook for database integration
  const { handleTokenLaunched, savingToDb } = useLaunchedTokens();
  
  // Analytics service for tracking events
  const analytics = useAnalytics();

  console.log('[usePumpFun] Wallet:', {
    hasWallet: !!wallet,
    hasLegacyWallet: !!solanaWallet,
    walletType: wallet?.provider || 'none',
    publicKey:
      wallet?.publicKey || solanaWallet?.wallets?.[0]?.publicKey || 'none',
    connected,
  });

  /**
   * Buy a token on Pump.fun
   * @param params Parameters for the token purchase
   */
  const buyToken = useCallback(
    async ({
      tokenAddress,
      solAmount,
      onStatusUpdate,
    }: {
      tokenAddress: string;
      solAmount: number;
      onStatusUpdate?: (status: string) => void;
    }) => {
      const startTime = Date.now();
      
      // Use the best available wallet - prefer StandardWallet
      const availableWallet = wallet || solanaWallet;

      if (!availableWallet) {
        Alert.alert('Error', 'No Solana wallet found. Please connect first.');
        return;
      }
      
      try {
        console.log('[usePumpfun.buyToken] Attempting to buy token:', {
          tokenAddress,
          solAmount,
          walletProvider: wallet?.provider || 'privy', // Default to privy for legacy wallet
        });

        // Track pump.fun buy attempt
        analytics.trackEvent('pumpfun_buy_attempt', {
          token_address: tokenAddress,
          sol_amount: solAmount,
          wallet_provider: wallet?.provider || 'privy',
          user_wallet: address,
        });

        onStatusUpdate?.('Preparing buy transaction...');

        const buyParams: PumpfunBuyParams = {
          buyerPublicKey:
            address || solanaWallet?.wallets?.[0]?.publicKey || '',
          tokenAddress,
          solAmount,
          solanaWallet: availableWallet,
          onStatusUpdate,
        };

        const txSignature = await buyTokenViaPumpfun(buyParams);

        const endTime = Date.now();
        const duration = endTime - startTime;

        // Track successful pump.fun buy
        analytics.trackEvent('pumpfun_buy_success', {
          token_address: tokenAddress,
          sol_amount: solAmount,
          transaction_signature: txSignature,
          duration_ms: duration,
          wallet_provider: wallet?.provider || 'privy',
          user_wallet: address,
        });

        // Show success notification via TransactionService
        TransactionService.showSuccess(txSignature, 'token');
      } catch (error: any) {
        console.error('[usePumpfun.buyToken] Error:', error);
        
        const endTime = Date.now();
        const duration = endTime - startTime;

        // Track pump.fun buy error
        analytics.trackEvent('pumpfun_buy_error', {
          token_address: tokenAddress,
          sol_amount: solAmount,
          error_message: error.message || 'Unknown error',
          error_code: error.code,
          duration_ms: duration,
          wallet_provider: wallet?.provider || 'privy',
          user_wallet: address,
        });

        // Show error notification via TransactionService
        TransactionService.showError(error);
        throw error; // Re-throw for component-level handling
      }
    },
    [wallet, solanaWallet, address],
  );

  /**
   * Sell a token on Pump.fun
   * @param params Parameters for the token sale
   */
  const sellToken = useCallback(
    async ({
      tokenAddress,
      tokenAmount,
      onStatusUpdate,
    }: {
      tokenAddress: string;
      tokenAmount: number;
      onStatusUpdate?: (status: string) => void;
    }) => {
      const startTime = Date.now();
      
      // Use the best available wallet - prefer StandardWallet
      const availableWallet = wallet || solanaWallet;

      if (!availableWallet) {
        Alert.alert('Error', 'No Solana wallet found. Please connect first.');
        return;
      }
      
      try {
        console.log('[usePumpfun.sellToken] Attempting to sell token:', {
          tokenAddress,
          tokenAmount,
          walletProvider: wallet?.provider || 'privy', // Default to privy for legacy wallet
        });

        // Track pump.fun sell attempt
        analytics.trackEvent('pumpfun_sell_attempt', {
          token_address: tokenAddress,
          token_amount: tokenAmount,
          wallet_provider: wallet?.provider || 'privy',
          user_wallet: address,
        });

        onStatusUpdate?.('Preparing sell transaction...');

        const sellParams: PumpfunSellParams = {
          sellerPublicKey:
            address || solanaWallet?.wallets?.[0]?.publicKey || '',
          tokenAddress,
          tokenAmount,
          solanaWallet: availableWallet,
          onStatusUpdate,
        };

        const txSignature = await sellTokenViaPumpfun(sellParams);

        const endTime = Date.now();
        const duration = endTime - startTime;

        // Track successful pump.fun sell
        analytics.trackEvent('pumpfun_sell_success', {
          token_address: tokenAddress,
          token_amount: tokenAmount,
          transaction_signature: txSignature,
          duration_ms: duration,
          wallet_provider: wallet?.provider || 'privy',
          user_wallet: address,
        });

        // Show success notification via TransactionService
        TransactionService.showSuccess(txSignature, 'token');
      } catch (error: any) {
        console.error('[usePumpfun.sellToken] Error:', error);
        
        const endTime = Date.now();
        const duration = endTime - startTime;

        // Track pump.fun sell error
        analytics.trackEvent('pumpfun_sell_error', {
          token_address: tokenAddress,
          token_amount: tokenAmount,
          error_message: error.message || 'Unknown error',
          error_code: error.code,
          duration_ms: duration,
          wallet_provider: wallet?.provider || 'privy',
          user_wallet: address,
        });

        // Show error notification via TransactionService
        TransactionService.showError(error);
        throw error; // Re-throw for component-level handling
      }
    },
    [wallet, solanaWallet, address],
  );

  /**
   * Submit token for verification on RugCheck
   * @param tokenMint The token mint address to verify
   * @param description Token description
   * @param links Social links object
   * @param dataIntegrityAccepted Whether data integrity is accepted
   * @param termsAccepted Whether terms are accepted
   * @returns Success status
   */
  const submitTokenForVerification = useCallback(
    async (
      tokenMint: string,
      description: string,
      links: {[key: string]: string} = {},
      dataIntegrityAccepted: boolean = true,
      termsAccepted: boolean = true,
      onStatusUpdate?: (status: string) => void,
    ) => {
      try {
        onStatusUpdate?.('Preparing token verification...');

        // Current user's wallet info
        const userPublicKey =
          address || solanaWallet?.wallets?.[0]?.publicKey || '';
        if (!userPublicKey) {
          throw new Error('No wallet public key available for verification');
        }

        // We need a signature for verification
        // Create a message that includes the token mint address to sign
        const messageToSign = `Verify token ${tokenMint} on RugCheck`;
        let signature;

        try {
          onStatusUpdate?.('Requesting signature from wallet...');
          // Use the signMessage function from useWallet hook which handles all wallet types
          const signResult = await signMessage(
            new TextEncoder().encode(messageToSign),
          );
          signature = signResult.signature;

          console.log(
            `[usePumpfun.submitTokenForVerification] Signature obtained: ${signature}`,
          );
        } catch (signError) {
          console.error(
            '[usePumpfun.submitTokenForVerification] Signing error:',
            signError,
          );
          onStatusUpdate?.('Failed to obtain signature for verification');
          throw new Error(
            'Failed to sign verification message. Please try again.',
          );
        }

        const verifyParams: VerifyTokenParams = {
          mint: tokenMint,
          payer: userPublicKey,
          signature: signature,
          data: {
            description,
            dataIntegrityAccepted,
            termsAccepted,
            links,
          },
        };

        onStatusUpdate?.('Submitting token verification...');

        const result = await verifyToken(verifyParams);

        if (result && result.ok) {
          onStatusUpdate?.('Token verification submitted successfully!');
          return true;
        } else {
          onStatusUpdate?.('Token verification failed');
          return false;
        }
      } catch (error) {
        console.error('[usePumpfun.submitTokenForVerification] Error:', error);
        onStatusUpdate?.('Token verification failed');
        return false;
      }
    },
    [address, solanaWallet, signMessage],
  );

  /**
   * Launch a new token on Pump.fun
   * @param params Parameters for the token launch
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
      solAmount,
      verifyToken = false,
      dataIntegrityAccepted = false,
      termsAccepted = false,
      onStatusUpdate,
    }: {
      tokenName: string;
      tokenSymbol: string;
      description?: string;
      twitter?: string;
      telegram?: string;
      website?: string;
      imageUri: string;
      solAmount: number;
      verifyToken?: boolean;
      dataIntegrityAccepted?: boolean;
      termsAccepted?: boolean;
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

      const startTime = Date.now();
      
      try {
        console.log('[usePumpfun.launchToken] Creating + Buying token:', {
          tokenName,
          tokenSymbol,
          description,
          twitter,
          telegram,
          website,
          imageUri,
          solAmount,
          verifyToken,
          walletProvider: wallet?.provider || 'privy', // Default to privy for legacy wallet
        });

        // Track pump.fun token launch attempt
        analytics.trackEvent('pumpfun_launch_attempt', {
          token_name: tokenName,
          token_symbol: tokenSymbol,
          description: description,
          has_twitter: !!twitter,
          has_telegram: !!telegram,
          has_website: !!website,
          has_image: !!imageUri,
          initial_sol_amount: solAmount,
          verify_token: verifyToken,
          wallet_provider: wallet?.provider || 'privy',
          user_wallet: address,
        });

        onStatusUpdate?.('Preparing token launch...');

        const launchParams: PumpfunLaunchParams = {
          userPublicKey,
          tokenName,
          tokenSymbol,
          description,
          twitter,
          telegram,
          website,
          imageUri,
          solAmount,
          solanaWallet: availableWallet,
          onStatusUpdate,
          verifyToken,
          dataIntegrityAccepted,
          termsAccepted,
        };

        const result = await createAndBuyTokenViaPumpfun(launchParams);
        console.log(
          '[usePumpfun.launchToken] ///////////////// Result:',
          result,
        );

        const endTime = Date.now();
        const duration = endTime - startTime;

        // Track successful token launch with mint address - THIS IS THE KEY TRACKING!
        if (result && result.mint) {
          analytics.trackEvent('pumpfun_launch_success', {
            token_name: tokenName,
            token_symbol: tokenSymbol,
            description: description,
            mint_address: result.mint, // MINT ADDRESS TRACKED HERE
            transaction_signature: result.txSignature,
            metadata_uri: result.metadataUri,
            twitter: twitter,
            telegram: telegram,
            website: website,
            initial_sol_amount: solAmount,
            duration_ms: duration,
            wallet_provider: wallet?.provider || 'privy',
            user_wallet: address,
          });

          // Track user token creation milestone
          analytics.trackEvent('user_token_created', {
            mint_address: result.mint,
            token_symbol: tokenSymbol,
            creator_wallet: address,
            creation_timestamp: new Date().toISOString(),
          });
        }

        // If token launch was successful, save to database
        if (result && result.mint && result.txSignature && result.metadataUri) {
          try {
            onStatusUpdate?.('Saving token to database...');
            
            await handleTokenLaunched({
              mint: result.mint,
              txSignature: result.txSignature,
              metadataUri: result.metadataUri,
              tokenName,
              tokenSymbol,
              description,
              twitter,
              telegram,
              website,
              imageUri,
              solAmount,
            });

            onStatusUpdate?.('Token successfully launched and saved!');
            console.log('[usePumpfun.launchToken] Token saved to database successfully');
          } catch (dbError) {
            console.error('[usePumpfun.launchToken] Failed to save token to database:', dbError);
            
            // Track database save error
            analytics.trackEvent('pumpfun_launch_db_save_error', {
              mint_address: result.mint,
              token_symbol: tokenSymbol,
              error_message: (dbError as Error)?.message || 'Unknown database error',
              user_wallet: address,
            });
            
            // Don't throw here - the token was launched successfully, we just failed to save to DB
            onStatusUpdate?.('Token launched successfully, but failed to save to database. You can retry saving later.');
          }
        }

        return result;
      } catch (error: any) {
        console.error('[usePumpfun.launchToken] Error:', error);
        
        const endTime = Date.now();
        const duration = endTime - startTime;

        // Track pump.fun launch error
        analytics.trackEvent('pumpfun_launch_error', {
          token_name: tokenName,
          token_symbol: tokenSymbol,
          error_message: error.message || 'Unknown error',
          error_code: error.code,
          duration_ms: duration,
          wallet_provider: wallet?.provider || 'privy',
          user_wallet: address,
        });

        // Show error notification via TransactionService
        TransactionService.showError(error);
        throw error; // Re-throw for component-level handling
      }
    },
    [wallet, solanaWallet, address, handleTokenLaunched],
  );

  return {
    buyToken,
    sellToken,
    launchToken,
    submitTokenForVerification,
    // Expose database saving state
    savingToDb,
  };
}
