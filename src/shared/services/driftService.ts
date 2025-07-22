import {
  BN,
  DriftClient,
  User,
  getMarketOrderParams,
  getLimitOrderParams,
  MarketType,
  OrderParams,
  PositionDirection,
  Wallet,
  generateSignedMsgUuid,
  isVariant,
  Order,
  PerpPosition,
  SpotPosition,
  PerpMarketAccount,
  IWallet,
  TxParams,
  OrderType,
  getTriggerLimitOrderParams,
  OrderTriggerCondition,
  getTriggerMarketOrderParams,
  MarginCategory,
  getUserAccountPublicKey,
  OrderParamsBitFlag,
} from '@drift-labs/sdk';
import {
  getAssociatedTokenAddress,
  NATIVE_MINT,
  createAssociatedTokenAccountInstruction,
  createSyncNativeInstruction,
  createCloseAccountInstruction,
} from '@solana/spl-token';
import {
  Connection,
  Transaction,
  VersionedTransaction,
  TransactionInstruction,
  PublicKey,
  SystemProgram,
  ComputeBudgetProgram,
  LAMPORTS_PER_SOL,
} from '@solana/web3.js';
import axios from 'axios';
import {DriftMarket} from '../types/drift';
import {TransactionService} from '@/modules/wallet-providers/services/transaction/transactionService';
import {StandardWallet} from '@/modules/wallet-providers/types';
import { SUPPORTED_PERP_MARKET_INDICES } from '@/shared/config/markets';
import {TokenInfo} from '@/modules/data-module/types/tokenTypes';
// Add Jito bundle and transaction mode imports
import { 
  sendJitoBundleTransaction
} from './transactions';
import { 
  getCurrentTransactionMode,
  createVersionedTransaction, 
  getLatestBlockhash,
  waitForConfirmation,
  handleTransactionCompletion 
} from './transactions/core';

const SWIFT_API_URL = 'https://swift.drift.trade/orders';
const DATA_API_URL = 'https://data.api.drift.trade';
const AUCTION_PARAMS_API_URL = 'https://dlob.drift.trade/auctionParams';

interface DriftWallet extends IWallet {
  signMessage(message: Uint8Array): Promise<string>;
}

export class DriftService {
  private driftClient: DriftClient;
  private connection: Connection;
  private wallet: DriftWallet;
  private standardWallet: StandardWallet;
  private isInitialized = false;
  // ✅ Add field to track detected subAccountIds
  private detectedSubAccountIds: number[] = [];

  // ✅ Add callback for perp operation completion
  public onPerpOperationCompleted?: (
    operationType: 'deposit' | 'withdraw',
    amount: number,
    txSignature: string,
  ) => void;

  /**
   * Static method to detect which subAccountIds exist for a given wallet address
   * This checks on-chain data to find existing user accounts before initializing DriftClient
   */
  static async detectUserSubAccountIds(
    connection: Connection,
    walletPublicKey: PublicKey,
    maxSubAccountsToCheck: number = 10
  ): Promise<number[]> {
    console.log('🔍 Detecting existing subAccountIds for wallet:', walletPublicKey.toBase58().slice(0, 8) + '...');
    
         try {
       const existingSubAccountIds: number[] = [];
      
      // Check subAccountIds 0 through maxSubAccountsToCheck
      for (let subAccountId = 0; subAccountId < maxSubAccountsToCheck; subAccountId++) {
        try {
          // Generate the expected user account public key for this subAccountId
          const userAccountPublicKey = await getUserAccountPublicKey(
            new PublicKey('dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH'), // Drift Program ID
            walletPublicKey,
            subAccountId
          );
          
          // Check if this account exists on-chain
          const accountInfo = await connection.getAccountInfo(userAccountPublicKey);
          
          if (accountInfo && accountInfo.data.length > 0) {
            existingSubAccountIds.push(subAccountId);
            console.log(`✅ Found existing user account at subAccountId ${subAccountId}`);
          }
        } catch (error) {
          // Continue checking other subAccountIds even if one fails
          console.log(`⏭️ No account found at subAccountId ${subAccountId}`);
        }
      }
      
      console.log(`🔍 Detection complete. Found ${existingSubAccountIds.length} existing subAccountIds:`, existingSubAccountIds);
      
      // If no existing accounts found, return [0] as default for new users
      if (existingSubAccountIds.length === 0) {
        console.log('📝 No existing accounts found, will use subAccountId 0 for new user');
        return [0];
      }
      
      return existingSubAccountIds;
    } catch (error) {
      console.error('❌ Error detecting subAccountIds:', error);
      // Fallback to default [0] if detection fails
      console.log('⚠️ Falling back to default subAccountId 0');
      return [0];
    }
  }

  constructor(
    connection: Connection,
    wallet: DriftWallet,
    standardWallet?: StandardWallet,
    detectedSubAccountIds?: number[]
  ) {
    this.connection = connection;
    this.wallet = wallet;
    this.standardWallet = standardWallet!; // We'll pass this from the hook
    
    // ✅ Use detected subAccountIds or fall back to [0] for backward compatibility
    this.detectedSubAccountIds = detectedSubAccountIds || [0];
    const subAccountIdsToUse = this.detectedSubAccountIds.length > 0 ? this.detectedSubAccountIds : [0];
    
    console.log('🔧 Initializing DriftClient with subAccountIds:', subAccountIdsToUse);
    
    this.driftClient = new DriftClient({
      connection: this.connection,
      wallet: this.wallet,
      env: 'mainnet-beta',
      subAccountIds: subAccountIdsToUse,
      // ✅ Set activeSubAccountId to the first detected subAccountId (or 0 if none detected)
      activeSubAccountId: subAccountIdsToUse[0],
      perpMarketIndexes: SUPPORTED_PERP_MARKET_INDICES, // Use correct market indices: [0, 1, 2, 4, 8, 9, 13, 23, 26, 59]
      spotMarketIndexes: SUPPORTED_PERP_MARKET_INDICES,
    });
  }

  // ✅ Add getter for detected subAccountIds
  public getDetectedSubAccountIds(): number[] {
    return [...this.detectedSubAccountIds];
  }

  // ✅ Add method to get the active subAccountId
  public getActiveSubAccountId(): number {
    return this.driftClient.activeSubAccountId;
  }

  // ✅ Add method to get the next available subAccountId for creating new accounts
  public getNextAvailableSubAccountId(): number {
    if (this.detectedSubAccountIds.length === 0) {
      return 0; // First account
    }
    
    // Find the next available subAccountId
    const maxExisting = Math.max(...this.detectedSubAccountIds);
    return maxExisting + 1;
  }

  // ✅ Add helper method to find the correct subAccountId to use for operations
  public findBestSubAccountIdForOperations(): number {
    // If we have detected subAccountIds, use the first one (most likely to be active)
    if (this.detectedSubAccountIds.length > 0) {
      return this.detectedSubAccountIds[0];
    }
    
    // Fall back to current active subAccountId
    return this.driftClient.activeSubAccountId;
  }

  // ✅ Add method to ensure we're using the correct subAccountId for operations
  public async ensureCorrectActiveSubAccount(): Promise<void> {
    const bestSubAccountId = this.findBestSubAccountIdForOperations();
    
    if (this.driftClient.activeSubAccountId !== bestSubAccountId) {
      console.log(`🔄 Switching from subAccountId ${this.driftClient.activeSubAccountId} to ${bestSubAccountId}`);
      await this.driftClient.switchActiveUser(bestSubAccountId, this.wallet.publicKey);
      console.log(`✅ Now using subAccountId ${bestSubAccountId}`);
    }
  }

  // ✅ Add method to ensure high leverage mode is enabled on the user account
  public async ensureHighLeverageModeEnabled(): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    try {
      const user = this.getUser();
      const userExists = await user.exists();
      
      if (!userExists) {
        console.log('⚠️ User account does not exist, cannot enable high leverage mode');
        return;
      }

      const isHighLevMode = user.isHighLeverageMode();
      
      if (!isHighLevMode) {
        console.log('🚀 Enabling high leverage mode for user account...');
        await this.driftClient.enableUserHighLeverageMode(this.driftClient.activeSubAccountId);
        console.log('✅ High leverage mode enabled successfully');
      } else {
        console.log('✅ High leverage mode already enabled');
      }
    } catch (error) {
      console.warn('⚠️ Could not enable high leverage mode:', error);
      // Don't throw error, just log warning - orders can still be placed without high leverage mode
    }
  }

  // ✅ Helper method to apply high leverage mode bit flag to order parameters
  private applyHighLeverageModeBitFlag(orderParams: Partial<OrderParams>): Partial<OrderParams> {
    // Always enable high leverage mode by setting the appropriate bit flag
    const highLeverageBitFlag = OrderParamsBitFlag.UpdateHighLeverageMode;
    const existingBitFlags = orderParams.bitFlags || 0;
    
    return {
      ...orderParams,
      bitFlags: existingBitFlags | highLeverageBitFlag
    };
  }

  public async init(): Promise<boolean> {
    if (this.isInitialized) {
      console.log('DriftService already initialized.');
      return true;
    }
    console.log('Initializing DriftService...');
    try {
      await this.driftClient.subscribe();
      this.isInitialized = true;
      console.log('DriftService initialized and subscribed.');
      console.log('Active subAccountId:', this.driftClient.activeSubAccountId);
      console.log('Subscribed to subAccountIds:', this.detectedSubAccountIds);
      return this.isInitialized;
    } catch (error) {
      console.error('Failed to initialize DriftService:', error);
      this.isInitialized = false;
      throw error;
    }
  }

  public getDriftClient(): DriftClient {
    return this.driftClient;
  }

  public async cleanup(): Promise<void> {
    if (this.isInitialized) {
      console.log('Cleaning up DriftService...');
      try {
        await this.driftClient.unsubscribe();
        this.isInitialized = false;
        console.log('DriftService cleanup completed.');
      } catch (error) {
        console.error('Error during DriftService cleanup:', error);
      }
    }
  }

  /**
   * Helper method to sign and send transactions using either regular transaction service or Jito bundles
   * Routes based on current transaction mode from Redux state
   */
  private async signAndSendTransaction(
    instructions: TransactionInstruction[],
    onStatusUpdate?: (status: string) => void,
  ): Promise<string> {
    if (!this.standardWallet) {
      throw new Error('StandardWallet not provided to DriftService');
    }

    try {
      // Get current transaction mode from Redux state
      const transactionMode = getCurrentTransactionMode();
      
      if (transactionMode === 'jito') {
        // Use Jito bundle for transaction with tip
        return await this.sendWithJitoBundle(instructions, onStatusUpdate);
      } else {
        // Use regular transaction service (priority fee mode)
        const signature = await TransactionService.signAndSendTransaction(
          {
            type: 'instructions',
            instructions,
            feePayer: this.wallet.publicKey,
          },
          this.standardWallet,
          {
            connection: this.connection,
            confirmTransaction: true,
            statusCallback: onStatusUpdate,
          },
        );

        return signature;
      }
    } catch (error) {
      console.error('Error signing and sending transaction:', error);
      throw error;
    }
  }

  /**
   * Send transaction using Jito bundle with the user's implementation
   */
  private async sendWithJitoBundle(
    instructions: TransactionInstruction[],
    onStatusUpdate?: (status: string) => void,
  ): Promise<string> {
    try {
      onStatusUpdate?.('🚀 Using Jito bundle for MEV protection...');
      
      // Add compute budget instruction for Jito bundles
      const computeUnitLimitIx = ComputeBudgetProgram.setComputeUnitLimit({
        units: 2_000_000,
      });

      // Jito tip accounts from user's implementation
      const TIP_ACCOUNTS = [
        "ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt",
        "ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49", 
        "DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh",
        "DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL",
        "Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY",
        "HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe",
        "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5",
        "3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT"
      ];
      
      // Add Jito tip instruction (0.00005 SOL)
      const JITO_TIP_AMOUNT = Math.floor(0.00005 * LAMPORTS_PER_SOL); // 50,000 lamports (0.00005 SOL)
      const tipAccount = TIP_ACCOUNTS[Math.floor(Math.random() * TIP_ACCOUNTS.length)];
      
      const tipInstruction = SystemProgram.transfer({
        fromPubkey: this.wallet.publicKey,
        toPubkey: new PublicKey(tipAccount),
        lamports: JITO_TIP_AMOUNT,
      });

      // Combine all instructions: compute budget + drift instructions + tip
      const allInstructions = [computeUnitLimitIx, ...instructions, tipInstruction];

      // Create transaction using the existing transaction creation method
      const { blockhash } = await this.connection.getLatestBlockhash();
      const transaction = new Transaction({
        feePayer: this.wallet.publicKey,
        recentBlockhash: blockhash,
      });
      
      transaction.add(...allInstructions);

      // Sign the transaction
      const signedTransaction = await this.wallet.signTransaction(transaction);

      // Send bundle using user's implementation approach
      const bundle = [signedTransaction].map(tx => 
        Buffer.from(tx.serialize({ verifySignatures: false })).toString('base64')
      );

      const data = {
        jsonrpc: "2.0",
        id: 1,
        method: "sendBundle",
        params: [bundle, { encoding: "base64" }]
      };

      const JITO_BUNDLE_URL = process.env.JITO_BUNDLE_URL || "https://frankfurt.mainnet.block-engine.jito.wtf/api/v1/bundles";

      onStatusUpdate?.('📦 Sending Jito bundle...');
      
      const response = await fetch(JITO_BUNDLE_URL, {
        method: 'POST',
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const errorBody = await response.text();
        console.log("⚠️ Jito bundle failed (expected fallback scenario)", {
          status: response.status,
          statusText: response.statusText,
          body: errorBody
        });
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const responseData = await response.json();
      
      // Extract bundle ID from response
      const bundleId = responseData.result || `jito-bundle-${Date.now()}`;
      
      console.log("🎯 Jito bundle sent successfully");
      console.log("📦 Bundle ID:", bundleId);
      console.log("📋 Full response:", responseData);

      onStatusUpdate?.(`✅ Jito bundle sent - ID: ${bundleId}`);
      return bundleId;
    } catch (error) {
      console.log('⚠️ Jito bundle transaction failed (falling back to regular transaction):', error);
      onStatusUpdate?.('⚠️ Jito bundle failed, using fallback method');
      return '';
    }
  }

  public getPerpMarketAccount(
    marketIndex: number,
  ): PerpMarketAccount | undefined {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    return this.driftClient.getPerpMarketAccount(marketIndex);
  }

  public getUser(): User {
    const userId = this.driftClient.getUser().userAccountPublicKey;
    return this.driftClient.getUser();
  }

  public async hasUserAccount(): Promise<boolean> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    try {
      return await this.driftClient.getUser().exists();
    } catch (error) {
      // Check if this is a network-related error vs account not existing
      const errorMessage = error instanceof Error ? error.message : String(error);
      const isNetworkError = errorMessage.includes('Network request failed') ||
                           errorMessage.includes('fetch') ||
                           errorMessage.includes('timeout') ||
                           errorMessage.includes('connection') ||
                           errorMessage.includes('ECONNRESET') ||
                           errorMessage.includes('ENOTFOUND');
      
      if (isNetworkError) {
        console.warn('⚠️ Network error while checking user account:', error);
        // For network errors, throw the original error so caller can handle retry logic
        throw new Error(`Network error while checking account: ${errorMessage}`);
      }
      
      // For non-network errors, assume account doesn't exist
      console.log('User account does not exist:', error);
      return false;
    }
  }

  /**
   * Force refresh DriftClient accounts and wait for cache to be updated
   */
  public async refreshAccounts(): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    
    console.log('🔄 Refreshing DriftClient accounts...');
    await this.driftClient.fetchAccounts();
    console.log('✅ DriftClient accounts refreshed');
  }

  /**
   * Robust account verification with cache refresh and retry logic
   * This ensures the DriftClient cache is properly synchronized after account creation
   */
  public async verifyAccountExistsWithRefresh(maxRetries: number = 5, delayMs: number = 500): Promise<boolean> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    console.log('🔍 Verifying account exists with cache refresh...');
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        // Refresh accounts cache on each attempt
        await this.refreshAccounts();
        
        // Check if account exists
        const exists = await this.driftClient.getUser().exists();
        if (exists) {
          console.log(`✅ Account verified on attempt ${attempt}`);
          return true;
        }
        
        console.log(`❌ Account not found on attempt ${attempt}/${maxRetries}`);
        
        // Wait before next attempt (except on last attempt)
        if (attempt < maxRetries) {
          console.log(`⏳ Waiting ${delayMs}ms before next verification attempt...`);
          await new Promise(resolve => setTimeout(resolve, delayMs));
        }
      } catch (error) {
        console.warn(`⚠️ Account verification attempt ${attempt} failed:`, error);
        
        // If this is the last attempt, check if it's a network error
        if (attempt === maxRetries) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          const isNetworkError = errorMessage.includes('Network request failed') ||
                               errorMessage.includes('fetch') ||
                               errorMessage.includes('timeout') ||
                               errorMessage.includes('connection') ||
                               errorMessage.includes('ECONNRESET') ||
                               errorMessage.includes('ENOTFOUND');
          
          if (isNetworkError) {
            throw new Error(`Network error during account verification: ${errorMessage}`);
          }
        }
        
        // Wait before retry (except on last attempt)
        if (attempt < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, delayMs));
        }
      }
    }
    
    console.log('❌ Account verification failed after all attempts');
    return false;
  }

  /**
   * Robust user account check with retry logic for network failures
   */
  public async hasUserAccountWithRetry(maxRetries = 2): Promise<boolean> {
    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
      try {
        return await this.hasUserAccount();
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        
        // If it's a network error and we have retries left, wait and retry
        if (errorMessage.includes('Network error') && attempt <= maxRetries) {
          console.log(`🔄 Network error on attempt ${attempt}, retrying in ${attempt * 500}ms...`);
          await new Promise(resolve => setTimeout(resolve, attempt * 500));
          continue;
        }
        
        // If we've exhausted retries or it's not a network error, throw
        throw error;
      }
    }
    
    return false; // This should never be reached
  }

  public async hasSwiftAccount(): Promise<boolean> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    try {
      const accountInfo = await this.getSwiftAccountInfo();
      console.log(
        'Swift account public key:',
        accountInfo.publicKey?.toBase58(),
      );
      console.log('Swift account exists:', accountInfo.exists);
      return accountInfo.exists;
    } catch (error) {
      console.log('Error checking Swift account existence:', error);
      return false;
    }
  }

  /**
   * Get the Swift account public key for the current user (derived deterministically)
   * This will always return the public key, regardless of whether the account exists on-chain
   * @returns The Swift account public key or null if there's an error
   */
  public async getSwiftAccountPublicKey(): Promise<PublicKey | null> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    try {
      // Get the Swift account public key (this will always return the key, regardless of whether account exists)
      const [signedMsgUserAccountPublicKey] =
        await this.driftClient.getInitializeSignedMsgUserOrdersAccountIx(
          this.wallet.publicKey,
          32, // Default number of orders
        );
      return signedMsgUserAccountPublicKey;
    } catch (error) {
      console.log('Failed to get Swift account public key:', error);
      return null;
    }
  }

  /**
   * Get the Swift account info if it exists on-chain
   * @returns Object containing the public key and whether the account exists
   */
  public async getSwiftAccountInfo(): Promise<{
    publicKey: PublicKey | null;
    exists: boolean;
    accountInfo?: any;
  }> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    try {
      const publicKey = await this.getSwiftAccountPublicKey();
      if (!publicKey) {
        return {publicKey: null, exists: false};
      }

      const accountInfo = await this.connection.getAccountInfo(publicKey);
      const exists = accountInfo !== null;

      return {
        publicKey,
        exists,
        accountInfo: exists ? accountInfo : undefined,
      };
    } catch (error) {
      console.log('Error getting Swift account info:', error);
      return {publicKey: null, exists: false};
    }
  }

  /**
   * Get optimal auction parameters from Drift's auction params endpoint
   * @param marketIndex - The market index to trade
   * @param direction - Order direction ('long' or 'short')
   * @param amount - The order size in the specified asset type
   * @param assetType - Asset type: 'base' for base asset or 'quote' for quote asset (USDC)
   * @param options - Optional parameters for auction configuration
   * @returns Promise with auction parameters
   */
  public async getAuctionParams(
    marketIndex: number,
    direction: 'long' | 'short',
    amount: number,
    assetType: 'base' | 'quote' = 'quote',
    options?: {
      auctionDuration?: number;
      reduceOnly?: boolean;
      allowInfSlippage?: boolean;
      slippageTolerance?: number;
      isOracleOrder?: boolean;
      auctionStartPriceOffset?: number;
      auctionEndPriceOffset?: number;
      auctionStartPriceOffsetFrom?: string;
      auctionEndPriceOffsetFrom?: string;
      additionalEndPriceBuffer?: string;
      userOrderId?: number;
    },
  ): Promise<any> {
    try {
      // Use SDK precision conversion for proper formatting
      let formattedAmount: string;
      if (assetType === 'base') {
        // For base asset, use perp precision conversion
        const perpPrecisionAmount = this.driftClient.convertToPerpPrecision(amount);
        formattedAmount = perpPrecisionAmount.toString();
      } else {
        // For quote asset (USD), use quote precision conversion (6 decimals for USDC)
        const quotePrecisionAmount = amount * 1e6; // USDC has 6 decimals
        formattedAmount = Math.round(quotePrecisionAmount).toString();
      }
      
      console.log(`📊 Formatted amount for ${assetType} asset: ${amount} -> ${formattedAmount} (using SDK precision)`);
      
      // Build query parameters
      const queryParams = new URLSearchParams({
        marketIndex: marketIndex.toString(),
        marketType: 'perp',
        direction: direction,
        amount: formattedAmount,
        assetType: assetType,
      });

      // Add optional parameters if provided
      if (options?.auctionDuration) {
        queryParams.append('auctionDuration', options.auctionDuration.toString());
      }
      if (options?.reduceOnly !== undefined) {
        queryParams.append('reduceOnly', options.reduceOnly.toString());
      }
      if (options?.allowInfSlippage !== undefined) {
        queryParams.append('allowInfSlippage', options.allowInfSlippage.toString());
      }
      if (options?.slippageTolerance !== undefined) {
        // Slippage tolerance might be a percentage, convert to basis points if needed
        const slippageBasisPoints = Math.round(options.slippageTolerance * 10000);
        queryParams.append('slippageTolerance', slippageBasisPoints.toString());
      }
      if (options?.isOracleOrder !== undefined) {
        queryParams.append('isOracleOrder', options.isOracleOrder.toString());
      }
      if (options?.auctionStartPriceOffset !== undefined) {
        // Use price precision conversion for price offsets
        const priceOffsetPrecision = this.driftClient.convertToPricePrecision(options.auctionStartPriceOffset);
        queryParams.append('auctionStartPriceOffset', priceOffsetPrecision.toString());
      }
      if (options?.auctionEndPriceOffset !== undefined) {
        // Use price precision conversion for price offsets
        const priceOffsetPrecision = this.driftClient.convertToPricePrecision(options.auctionEndPriceOffset);
        queryParams.append('auctionEndPriceOffset', priceOffsetPrecision.toString());
      }
      if (options?.auctionStartPriceOffsetFrom) {
        queryParams.append('auctionStartPriceOffsetFrom', options.auctionStartPriceOffsetFrom);
      }
      if (options?.auctionEndPriceOffsetFrom) {
        queryParams.append('auctionEndPriceOffsetFrom', options.auctionEndPriceOffsetFrom);
      }
      if (options?.additionalEndPriceBuffer) {
        queryParams.append('additionalEndPriceBuffer', options.additionalEndPriceBuffer);
      }
      if (options?.userOrderId !== undefined) {
        queryParams.append('userOrderId', options.userOrderId.toString());
      }

      const url = `${AUCTION_PARAMS_API_URL}?${queryParams.toString()}`;
      console.log(`📊 Fetching auction params from: ${url}`);

      const response = await axios.get(url, {
        timeout: 10000, // 10 second timeout
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'PlutoWallet/1.0',
        }
      });
      console.log('✅ Auction params response:', response.data);

      return response.data;
    } catch (error) {
      console.error('❌ Error fetching auction parameters:', error);
      if (axios.isAxiosError(error)) {
        console.error('❌ Request URL:', error.config?.url);
        console.error('❌ Request params:', error.config?.params);
        if (error.response) {
          console.error('❌ Status:', error.response.status);
          console.error('❌ Response data:', error.response.data);
          console.error('❌ Response headers:', error.response.headers);
        } else if (error.request) {
          console.error('❌ No response received:', error.request);
        }
      }
      throw error;
    }
  }

  /**
   * Initialize Swift account independently for users who already have a Drift account
   * This allows users to set up Swift trading capabilities without placing an order
   * @param numOrders - Number of orders the Swift account can handle (default: 32)
   * @returns Object containing transaction signature and public key
   */
  public async initializeSwiftAccount(numOrders: number = 32): Promise<{
    swiftAccountTxSig: string;
    swiftAccountPublicKey: PublicKey;
  }> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists
    const userExists = await this.hasUserAccount();
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize user account first.',
      );
    }

    // Check if Swift account already exists
    const swiftAccountExists = await this.hasSwiftAccount();
    if (swiftAccountExists) {
      const existingPubKey = await this.getSwiftAccountPublicKey();
      console.log('Swift account already exists:', existingPubKey?.toBase58());
      throw new Error('Swift account already exists for this user.');
    }

    console.log('Initializing Swift account...');

    try {
      const txParams: TxParams = {
        computeUnits: 200_000,
        computeUnitsPrice: 50_000,
      };

      const [publicKey, ix] =
        await this.driftClient.getInitializeSignedMsgUserOrdersAccountIx(
          this.wallet.publicKey,
          numOrders,
        );
      const tx = await this.driftClient.buildTransaction([ix], txParams);
      console.log('Swift account initialization instruction:', ix);

      await this.wallet.signTransaction(tx as Transaction);
      const txSig = await this.connection.sendRawTransaction(tx.serialize());

      console.log(`Swift account initialized successfully.`);
      console.log(`Swift account TxSig: ${txSig}`);
      console.log(`Swift account PublicKey: ${publicKey.toBase58()}`);

      // Wait for confirmation
      await this.connection.confirmTransaction(txSig, 'confirmed');
      console.log('Swift account confirmed and ready for orders');

      return {
        swiftAccountTxSig: txSig,
        swiftAccountPublicKey: publicKey,
      };
    } catch (error) {
      console.error('Failed to initialize Swift account:', error);
      throw new Error('Failed to initialize Swift account. Please try again.');
    }
  }

  public async initializeUserAccount(): Promise<{
    userAccountTxSig: string;
    swiftAccountTxSig?: string;
    swiftAccountPublicKey?: PublicKey;
  }> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // ✅ Use the next available subAccountId instead of forcing 1
    const nextSubAccountId = this.getNextAvailableSubAccountId();
    console.log(`🔄 Creating user account with subAccountId: ${nextSubAccountId}`);

    // Switch to the correct subAccountId if needed
    if (this.driftClient.activeSubAccountId !== nextSubAccountId) {
      console.log(`🔄 Switching to subAccountId ${nextSubAccountId} for user initialization...`);
      await this.driftClient.switchActiveUser(nextSubAccountId, this.wallet.publicKey);
    }

    // Get the instructions for initializing user account with the correct subAccountId
    const [instructions] = await this.driftClient.getInitializeUserAccountIxs(nextSubAccountId);

    // Use TransactionService to sign and send
    const userAccountTxSig = await this.signAndSendTransaction(instructions);

    // Wait for transaction confirmation and refresh user data
    await this.connection.confirmTransaction(userAccountTxSig, 'confirmed');

    // Robustly verify the account is properly recognized by DriftClient
    console.log('🔄 Verifying user account is properly synchronized...');
    const accountVerified = await this.verifyAccountExistsWithRefresh(5, 500);
    
    if (!accountVerified) {
      throw new Error('User account was created but could not be verified. Please try the operation again.');
    }

    console.log('✅ User account initialized and verified successfully');

    // Initialize Swift account for placing long/short trade orders
    let swiftAccountTxSig: string | undefined;
    let swiftAccountPublicKey: PublicKey | undefined;

    try {
      console.log('Initializing Swift account for order placement...');

      // Initialize Swift account with default 32 orders capacity
      const numOrders = 32;
      const txParams: TxParams = {
        computeUnits: 200_000,
        computeUnitsPrice: 50_000,
      };

      const [swiftTxSig, swiftPubKey] =
        await this.driftClient.initializeSignedMsgUserOrders(
          this.wallet.publicKey,
          numOrders,
          txParams,
        );

      swiftAccountTxSig = swiftTxSig;
      swiftAccountPublicKey = swiftPubKey;

      console.log(
        `Swift account initialized successfully. TxSig: ${swiftTxSig}, PublicKey: ${swiftPubKey.toBase58()}`,
      );
    } catch (error) {
      console.error('Failed to initialize Swift account:', error);
      // Continue without Swift account - user can still use regular orders
      console.warn(
        'Continuing without Swift account. Swift orders will not be available.',
      );
    }

    return {
      userAccountTxSig,
      swiftAccountTxSig,
      swiftAccountPublicKey,
    };
  }





  /**
   * Place a Swift market order using Drift's auction params API for optimal execution
   * @param marketIndex - The market index to trade
   * @param direction - Order direction (PositionDirection.LONG or PositionDirection.SHORT)
   * @param notionalValueUsd - The notional value of the order in USD (quote asset)
   * @param stopLossPrice - Optional stop loss trigger price
   * @param takeProfitPrice - Optional take profit trigger price
   * @param isClosePosition - Whether this is a position closing order (uses base asset amount instead of notional)
   * @param baseAssetAmount - For closing positions, the exact base asset amount to close
   * @returns Promise with Swift API response
   */
  public async placeSwiftMarketOrder(
    marketIndex: number,
    direction: PositionDirection,
    notionalValueUsd: number,
    stopLossPrice?: number,
    takeProfitPrice?: number,
    isClosePosition: boolean = false,
    baseAssetAmount?: number,
  ) {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists with robust verification
    console.log('🔍 Verifying user account exists before Swift market order...');
    const userExists = await this.verifyAccountExistsWithRefresh(3, 300);
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize account first.',
      );
    }
    console.log('✅ User account verified for Swift market order');

    // ✅ Ensure high leverage mode is enabled for maximum leverage
    await this.ensureHighLeverageModeEnabled();

    // Check if Swift account exists, if not, initialize it
    const swiftAccountExists = await this.hasSwiftAccount();
    if (!swiftAccountExists) {
      console.log(
        'Swift account not found. Initializing Swift account for order placement...',
      );
      try {
        const numOrders = 32; // Default number of orders
        const txParams: TxParams = {
          computeUnits: 200_000,
          computeUnitsPrice: 50_000,
        };

        const [swiftTxSig, swiftPubKey] =
          await this.driftClient.initializeSignedMsgUserOrders(
            this.wallet.publicKey,
            numOrders,
            txParams,
          );

        console.log(
          `Swift account initialized successfully for order placement.`,
        );
        console.log(`Swift account TxSig: ${swiftTxSig}`);
        console.log(`Swift account PublicKey: ${swiftPubKey.toBase58()}`);

        // Wait for confirmation
        await this.connection.confirmTransaction(swiftTxSig, 'confirmed');
        console.log('Swift account confirmed and ready for orders');
      } catch (error) {
        console.error('Failed to initialize Swift account:', error);
        throw new Error(
          'Failed to initialize Swift account required for order placement. Please try again.',
        );
      }
    } else {
      console.log(
        'Swift account already exists, proceeding with order placement',
      );
    }

    try {
      console.log(
        `Placing swift market order: ${direction} ${isClosePosition ? `${baseAssetAmount} base units (closing)` : `$${notionalValueUsd} (opening)`} on market ${marketIndex}`,
      );

      // 1. Get optimal auction parameters from Drift's auction params endpoint
      const directionString = isVariant(direction, 'long') ? 'long' : 'short';
      let orderParams: Partial<OrderParams>;

      try {
        // Always use quote asset type (USD) for auction params API to avoid small amount issues
        // For closing positions, calculate the notional value from the base asset amount
        let notionalValueForAPI: number;
        
        if (isClosePosition && baseAssetAmount) {
          // For closing positions, convert base asset amount to USD notional value
          const oracleInfo = this.driftClient.getOracleDataForPerpMarket(marketIndex);
          const currentPriceUsd = oracleInfo.price.toNumber() / 1e6; // Convert from price precision
          notionalValueForAPI = baseAssetAmount * currentPriceUsd;
          console.log(`📊 Closing position: Converting ${baseAssetAmount} base units to $${notionalValueForAPI.toFixed(2)} USD for auction params API`);
        } else {
          // For opening positions, use the provided notional value
          notionalValueForAPI = notionalValueUsd;
          console.log(`📊 Opening position: Using $${notionalValueForAPI.toFixed(2)} USD for auction params API`);
        }

        const auctionParamsResponse = await this.getAuctionParams(
          marketIndex,
          directionString,
          notionalValueForAPI, // Always use USD notional value
          'quote', // Always use quote asset type for API
          {
            auctionDuration: 45, // Default auction duration
            reduceOnly: isClosePosition, // Only true for closing positions
          }
        );

        if (!auctionParamsResponse?.data?.params) {
          throw new Error('Invalid auction parameters response from API');
        }

        const auctionParams = auctionParamsResponse.data.params;
        console.log('📊 Using auction parameters from API:', auctionParams);

        // 2. Build order parameters using the API response
        // Parse values from the API response and construct proper OrderParams
        // For closing positions, use exact position amount instead of API amount to avoid small remainders
        let baseAssetAmountBN: BN;
        if (isClosePosition && baseAssetAmount) {
          // Use exact position amount for closing to avoid leaving small remainders
          baseAssetAmountBN = this.driftClient.convertToPerpPrecision(baseAssetAmount);
          console.log(`📊 Using exact position amount for closing: ${baseAssetAmount} -> ${baseAssetAmountBN.toString()}`);
        } else {
          // Use API amount for opening positions
          baseAssetAmountBN = new BN(auctionParams.baseAssetAmount);
          console.log(`📊 Using API amount for opening: ${auctionParams.baseAssetAmount} -> ${baseAssetAmountBN.toString()}`);
        }
        
        // Always convert to BN, don't use undefined - Drift SDK expects BN values
        const auctionStartPriceBN = auctionParams.auctionStartPrice !== null 
          ? new BN(auctionParams.auctionStartPrice) 
          : new BN(0);
        const auctionEndPriceBN = auctionParams.auctionEndPrice !== null
          ? new BN(auctionParams.auctionEndPrice) 
          : new BN(0);

        console.log('📊 Parsed auction params:', {
          baseAssetAmountBN: baseAssetAmountBN.toString(),
          auctionStartPriceBN: auctionStartPriceBN?.toString(),
          auctionEndPriceBN: auctionEndPriceBN?.toString(),
          oraclePriceOffset: auctionParams.oraclePriceOffset,
        });

        // Use the SDK helper functions to create proper order parameters
        if (auctionParams.orderType === 'oracle' && auctionParams.oraclePriceOffset !== undefined) {
          // For oracle orders with price offset - use SDK helper function for consistency
          orderParams = getMarketOrderParams({
            marketIndex,
            marketType: MarketType.PERP,
            direction,
            baseAssetAmount: baseAssetAmountBN,
            auctionStartPrice: auctionStartPriceBN,
            auctionEndPrice: auctionEndPriceBN,
            auctionDuration: auctionParams.auctionDuration,
            reduceOnly: isClosePosition, // True only for closing positions
            userOrderId: auctionParams.userOrderId || 0,
          });
          
          // Override with oracle-specific fields after creation
          orderParams.orderType = OrderType.ORACLE;
          orderParams.oraclePriceOffset = auctionParams.oraclePriceOffset;
        } else {
          // For market orders
          orderParams = getMarketOrderParams({
            marketIndex,
            marketType: MarketType.PERP,
            direction,
            baseAssetAmount: baseAssetAmountBN,
            auctionStartPrice: auctionStartPriceBN,
            auctionEndPrice: auctionEndPriceBN,
            auctionDuration: auctionParams.auctionDuration,
            reduceOnly: isClosePosition, // True only for closing positions
            userOrderId: auctionParams.userOrderId || 0,
          });
        }

        // ✅ Apply high leverage mode bit flag to enable maximum leverage
        orderParams = this.applyHighLeverageModeBitFlag(orderParams) as OrderParams;

        // Validate the constructed order parameters
        console.log('📊 Validating order parameters:', {
          hasOrderType: !!orderParams.orderType,
          hasMarketType: !!orderParams.marketType,
          hasMarketIndex: orderParams.marketIndex !== undefined,
          hasDirection: !!orderParams.direction,
          hasBaseAssetAmount: !!orderParams.baseAssetAmount,
          baseAssetAmountValue: orderParams.baseAssetAmount?.toString(),
          auctionDuration: orderParams.auctionDuration,
          reduceOnly: orderParams.reduceOnly,
        });

        // Ensure required fields are present
        if (!orderParams.orderType || !orderParams.marketType || !orderParams.direction || !orderParams.baseAssetAmount) {
          throw new Error('Missing required order parameters from API response');
        }

        console.log('✅ Using optimized auction parameters from Drift API');
      } catch (auctionError) {
        console.warn('⚠️ Failed to get auction parameters from API, falling back to manual calculation:', auctionError);

        // Fallback to manual auction parameter calculation
        const oracleInfo = this.driftClient.getOracleDataForPerpMarket(marketIndex);
        const highPrice = oracleInfo.price.muln(101).divn(100); // 1% above oracle
        const lowPrice = oracleInfo.price.muln(99).divn(100); // 1% below oracle
        
        let baseAssetAmountFallback: number;
        let fallbackNotionalValue: number;
        
        if (isClosePosition && baseAssetAmount) {
          // For closing positions, use the exact base asset amount
          baseAssetAmountFallback = baseAssetAmount;
          const currentPriceUsd = oracleInfo.price.toNumber() / 1e6; // Convert from price precision
          fallbackNotionalValue = baseAssetAmount * currentPriceUsd;
          console.log(`📊 Fallback: Using exact base asset amount for closing: ${baseAssetAmountFallback} (notional: $${fallbackNotionalValue.toFixed(2)})`);
        } else {
          // For opening positions, convert notional USD value to base asset amount
          const currentPriceUsd = oracleInfo.price.toNumber() / 1e6; // Convert from price precision
          baseAssetAmountFallback = notionalValueUsd / currentPriceUsd;
          fallbackNotionalValue = notionalValueUsd;
          console.log(`📊 Fallback: Converted $${notionalValueUsd} to ${baseAssetAmountFallback} base units`);
        }

        orderParams = getMarketOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction,
          baseAssetAmount: this.driftClient.convertToPerpPrecision(baseAssetAmountFallback),
          auctionStartPrice: isVariant(direction, 'long') ? lowPrice : highPrice,
          auctionEndPrice: isVariant(direction, 'long') ? highPrice : lowPrice,
          auctionDuration: 50, // 50 slots auction
          reduceOnly: isClosePosition, // True only for closing positions
        });

        // ✅ Apply high leverage mode bit flag to fallback order parameters
        orderParams = this.applyHighLeverageModeBitFlag(orderParams) as OrderParams;

        console.log('📊 Using fallback auction parameters');
      }

      // 2. Generate and Sign order manually (bypassing SDK's internal signing)
      const slot = await this.connection.getSlot();
      let stopLossOrderParams = null;
      let takeProfitOrderParams = null;

      // Get base asset amount for trigger orders
      let baseAssetAmountForTriggers: number;
      
      if (isClosePosition && baseAssetAmount) {
        // For closing positions, the baseAssetAmount is already in human readable format
        baseAssetAmountForTriggers = baseAssetAmount;
        console.log(`📊 Triggers: Using exact base asset amount for closing: ${baseAssetAmountForTriggers}`);
      } else {
        // For opening positions, convert notional USD value to base asset amount
        const oracleInfo = this.driftClient.getOracleDataForPerpMarket(marketIndex);
        const currentPriceUsd = oracleInfo.price.toNumber() / 1e6; // Convert from price precision
        baseAssetAmountForTriggers = notionalValueUsd / currentPriceUsd;
        console.log(`📊 Triggers: Converted $${notionalValueUsd} to ${baseAssetAmountForTriggers} base units`);
      }

      if (stopLossPrice !== undefined) {
        const stopLossDirection = isVariant(direction, 'long') ? PositionDirection.SHORT : PositionDirection.LONG;
        const stopLossTriggerCondition = isVariant(direction, 'long')
          ? OrderTriggerCondition.BELOW
          : OrderTriggerCondition.ABOVE;
        
        stopLossOrderParams = getTriggerMarketOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: stopLossDirection,
          baseAssetAmount: this.driftClient.convertToPerpPrecision(baseAssetAmountForTriggers),
          triggerCondition: stopLossTriggerCondition,
          triggerPrice: new BN(stopLossPrice * 1e6),
          reduceOnly: true,
        });
      }

      if (takeProfitPrice !== undefined) {
        const takeProfitDirection = isVariant(direction, 'long') ? PositionDirection.SHORT : PositionDirection.LONG;
        const takeProfitTriggerCondition = isVariant(direction, 'long')
          ? OrderTriggerCondition.ABOVE
          : OrderTriggerCondition.BELOW;
        
        takeProfitOrderParams = getTriggerMarketOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: takeProfitDirection,
          baseAssetAmount: this.driftClient.convertToPerpPrecision(baseAssetAmountForTriggers),
          triggerCondition: takeProfitTriggerCondition,
          triggerPrice: new BN(takeProfitPrice * 1e6),
          reduceOnly: true,
        });
      }

      // For now, focus on the main order without trigger orders to avoid type complications
      // Trigger orders can be placed separately if needed
      const orderMessage = {
        signedMsgOrderParams: orderParams as OrderParams,
        subAccountId: this.driftClient.activeSubAccountId,
        slot: new BN(slot),
        uuid: generateSignedMsgUuid(),
        stopLossOrderParams: null,
        takeProfitOrderParams: null,
      };

      console.log('📊 Order message created:', {
        orderType: orderParams.orderType,
        direction: orderParams.direction,
        baseAssetAmount: orderParams.baseAssetAmount?.toString(),
        marketIndex: orderParams.marketIndex,
        reduceOnly: orderParams.reduceOnly,
        auctionDuration: orderParams.auctionDuration,
      });

      console.log('📊 Encoding order message...');
      console.log('📊 Order message structure:', JSON.stringify({
        signedMsgOrderParams: {
          orderType: orderParams.orderType,
          marketType: orderParams.marketType,
          marketIndex: orderParams.marketIndex,
          direction: orderParams.direction,
          baseAssetAmount: orderParams.baseAssetAmount?.toString(),
          reduceOnly: orderParams.reduceOnly,
          auctionDuration: orderParams.auctionDuration,
          auctionStartPrice: orderParams.auctionStartPrice?.toString(),
          auctionEndPrice: orderParams.auctionEndPrice?.toString(),
          oraclePriceOffset: orderParams.oraclePriceOffset,
        },
        subAccountId: orderMessage.subAccountId,
        slot: orderMessage.slot.toString(),
      }, null, 2));

      let borshBuf: Buffer;
      let msgToSign: Buffer;
      
      try {
        borshBuf = this.driftClient.encodeSignedMsgOrderParamsMessage(orderMessage);
        msgToSign = Buffer.from(borshBuf.toString('hex'));
        console.log('✅ Generated order message buffer, length:', borshBuf.length);
      } catch (error) {
        console.error('❌ Borsh encoding failed:', error);
        console.error('❌ Order parameters that failed to encode:', orderParams);
        const errorMessage = error instanceof Error ? error.message : 'Unknown encoding error';
        throw new Error(`Failed to encode order message: ${errorMessage}`);
      }

      const signature = await this.wallet.signMessage(
        new Uint8Array(msgToSign),
      );

      const requestPayload = {
        market_index: marketIndex,
        market_type: 'perp',
        message: borshBuf.toString('hex'),
        signature: signature,
        taker_authority: this.wallet.publicKey.toBase58(),
      };

      console.log('Swift API request payload prepared');
      console.log('Payload detailsss:', requestPayload);

      try {
        console.log('Sending request to Swift API...');
        const response = await axios.post(SWIFT_API_URL, requestPayload, {
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
        });

        console.log('Swift API request completed successfully');
        console.log('Response status:', response.status);
        console.log('Response headers:', response.headers);
        console.log('Swift order response data:', response.data);

        // Log specific response details if available
        if (response.data) {
          console.log('Response data type:', typeof response.data);
          console.log('Response data keys:', Object.keys(response.data));

          // Log specific fields that might be present in the response
          if (response.data.orderId) {
            console.log('Order ID:', response.data.orderId);
          }
          if (response.data.status) {
            console.log('Order Status:', response.data.status);
          }
          if (response.data.message) {
            console.log('Response Message:', response.data.message);
          }
          if (response.data.error) {
            console.log('Response Error:', response.data.error);
          }
        }

        return response.data;
      } catch (error) {
        console.error('Error placing swift market order:', error);
        if (axios.isAxiosError(error) && error.response) {
          console.error('Swift API Error Response:', error.response.data);
          
          // Enhanced error handling for common issues
          const errorData = error.response.data;
          const errorMessage = errorData?.error || errorData?.message || 'Unknown error';
          
          // Handle insufficient collateral error with helpful message
          if (errorMessage.includes('InsufficientCollateral')) {
            const positionValueUsd = notionalValueUsd;
            const currentFreeCollateral = await this.getFreeCollateral();
            const freeCollateralUsd = currentFreeCollateral.toNumber() / 1e6;
            
            throw new Error(
              `Insufficient collateral for this trade. You need more funds to open a $${positionValueUsd.toFixed(0)} position. Available: $${freeCollateralUsd.toFixed(2)}. Try reducing your leverage or deposit more funds.`
            );
          }
          
          // Handle other common Drift errors with user-friendly messages
          if (errorMessage.includes('MarketPaused')) {
            throw new Error('This market is temporarily paused. Please try again later.');
          }
          
          if (errorMessage.includes('InvalidMarket')) {
            throw new Error('Invalid market selected. Please refresh and try again.');
          }
          
          if (errorMessage.includes('OrderTooSmall')) {
            throw new Error('Order size is too small. Please increase your order amount.');
          }
          
          if (errorMessage.includes('MaxLeverageExceeded')) {
            throw new Error('Leverage too high for this market. Please reduce leverage and try again.');
          }
          
          // For any other Drift errors, provide a cleaner message
          if (errorMessage.includes('Drift(')) {
            const driftErrorMatch = errorMessage.match(/Drift\(([^)]+)\)/);
            const driftErrorType = driftErrorMatch ? driftErrorMatch[1] : 'Unknown';
            throw new Error(`Trading error: ${driftErrorType}. Please try adjusting your order or contact support.`);
          }
          
          // Generic fallback for other API errors
          throw new Error(errorMessage || 'Failed to place order. Please try again.');
        }
        
        // Handle network or other non-API errors
        if (error instanceof Error) {
          throw new Error(`Network error: ${error.message}`);
        }
        
        throw error;
      }
    } catch (error) {
      throw error;
    }
  }

  /**
   * Convenience method to place a stop loss order directly on-chain
   * @param marketIndex - The market index to trade
   * @param amount - The base asset amount to trade
   * @param stopPrice - The stop loss trigger price
   * @param orderType - 'market' for stop market, 'limit' for stop limit
   * @param limitPrice - The limit price (only used for stop limit orders)
   * @returns Transaction signature
   */
  public async placeStopLoss(
    marketIndex: number,
    amount: number,
    stopPrice: number,
    orderType: 'market' | 'limit' = 'market',
    limitPrice?: number,
  ) {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists with robust verification
    console.log('🔍 Verifying user account exists before stop loss order...');
    const userExists = await this.verifyAccountExistsWithRefresh(3, 300);
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize account first.',
      );
    }
    console.log('✅ User account verified for stop loss order');

    // Get current position to determine the correct direction for stop loss
    const position = await this.getPerpPosition(marketIndex);
    if (!position || position.baseAssetAmount.isZero()) {
      throw new Error(
        `No open position found for market index ${marketIndex}. Cannot place stop loss.`,
      );
    }

    const isLong = position.baseAssetAmount.gt(new BN(0));
    const stopDirection = isLong
      ? PositionDirection.SHORT
      : PositionDirection.LONG;
    const triggerCondition = isLong
      ? OrderTriggerCondition.BELOW
      : OrderTriggerCondition.ABOVE;

    console.log(
      `Placing stop loss for ${
        isLong ? 'LONG' : 'SHORT'
      } position at price ${stopPrice}`,
    );

    try {
      // ✅ Ensure high leverage mode is enabled for maximum leverage
      await this.ensureHighLeverageModeEnabled();

      // Create trigger order parameters
      let orderParams: OrderParams;

      if (orderType === 'market') {
        orderParams = getTriggerMarketOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: stopDirection,
          baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
          triggerCondition,
          triggerPrice: new BN(stopPrice * 1e6),
          reduceOnly: true,
        }) as OrderParams;
      } else {
        if (!limitPrice) {
          throw new Error('Limit price is required for stop limit orders');
        }

        orderParams = getTriggerLimitOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: stopDirection,
          baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
          triggerCondition,
          triggerPrice: new BN(stopPrice * 1e6),
          price: new BN(limitPrice * 1e6),
          reduceOnly: true,
        }) as OrderParams;
      }

      // ✅ Apply high leverage mode bit flag to enable maximum leverage
      orderParams = this.applyHighLeverageModeBitFlag(orderParams) as OrderParams;

      // Place the order directly on-chain
      const txSig = await this.driftClient.placePerpOrder(orderParams);
      console.log(`Stop loss order placed successfully. TxSig: ${txSig}`);

      return txSig;
    } catch (error) {
      console.error('Error placing stop loss order:', error);
      throw error;
    }
  }

  /**
   * Convenience method to place a take profit order directly on-chain
   * @param marketIndex - The market index to trade
   * @param amount - The base asset amount to trade
   * @param takeProfitPrice - The take profit trigger price
   * @param orderType - 'market' for take profit market, 'limit' for take profit limit
   * @param limitPrice - The limit price (only used for take profit limit orders)
   * @returns Transaction signature
   */
  public async placeTakeProfit(
    marketIndex: number,
    amount: number,
    takeProfitPrice: number,
    orderType: 'market' | 'limit' = 'market',
    limitPrice?: number,
  ) {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists with robust verification
    console.log('🔍 Verifying user account exists before take profit order...');
    const userExists = await this.verifyAccountExistsWithRefresh(3, 300);
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize account first.',
      );
    }
    console.log('✅ User account verified for take profit order');

    // Get current position to determine the correct direction for take profit
    const position = await this.getPerpPosition(marketIndex);
    if (!position || position.baseAssetAmount.isZero()) {
      throw new Error(
        `No open position found for market index ${marketIndex}. Cannot place take profit.`,
      );
    }

    const isLong = position.baseAssetAmount.gt(new BN(0));
    const takeProfitDirection = isLong
      ? PositionDirection.SHORT
      : PositionDirection.LONG;
    const triggerCondition = isLong
      ? OrderTriggerCondition.ABOVE
      : OrderTriggerCondition.BELOW;

    console.log(
      `Placing take profit for ${
        isLong ? 'LONG' : 'SHORT'
      } position at price ${takeProfitPrice}`,
    );

    try {
      // ✅ Ensure high leverage mode is enabled for maximum leverage
      await this.ensureHighLeverageModeEnabled();

      // Create trigger order parameters
      let orderParams: OrderParams;

      if (orderType === 'market') {
        orderParams = getTriggerMarketOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: takeProfitDirection,
          baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
          triggerCondition,
          triggerPrice: new BN(takeProfitPrice * 1e6),
          reduceOnly: true,
        }) as OrderParams;
      } else {
        if (!limitPrice) {
          throw new Error(
            'Limit price is required for take profit limit orders',
          );
        }

        orderParams = getTriggerLimitOrderParams({
          marketIndex,
          marketType: MarketType.PERP,
          direction: takeProfitDirection,
          baseAssetAmount: this.driftClient.convertToPerpPrecision(amount),
          triggerCondition,
          triggerPrice: new BN(takeProfitPrice * 1e6),
          price: new BN(limitPrice * 1e6),
          reduceOnly: true,
        }) as OrderParams;
      }

      // ✅ Apply high leverage mode bit flag to enable maximum leverage
      orderParams = this.applyHighLeverageModeBitFlag(orderParams) as OrderParams;

      // Place the order directly on-chain
      const txSig = await this.driftClient.placePerpOrder(orderParams);
      console.log(`Take profit order placed successfully. TxSig: ${txSig}`);

      return txSig;
    } catch (error) {
      console.error('Error placing take profit order:', error);
      throw error;
    }
  }

  /**
   * Place both stop loss and take profit orders for a position
   * @param marketIndex - The market index to trade
   * @param amount - The base asset amount to trade
   * @param stopLossPrice - The stop loss trigger price (optional)
   * @param takeProfitPrice - The take profit trigger price (optional)
   * @param orderType - 'market' for trigger market orders, 'limit' for trigger limit orders
   * @returns Object containing transaction signatures for placed orders
   */
  public async placeStopLossAndTakeProfit(
    marketIndex: number,
    amount: number,
    stopLossPrice?: number,
    takeProfitPrice?: number,
    orderType: 'market' | 'limit' = 'market',
  ): Promise<{
    stopLossSignature?: string;
    takeProfitSignature?: string;
  }> {
    const results: {
      stopLossSignature?: string;
      takeProfitSignature?: string;
    } = {};

    try {
      // Place orders concurrently if both prices are provided
      const promises: Promise<any>[] = [];

      if (stopLossPrice) {
        promises.push(
          this.placeStopLoss(marketIndex, amount, stopLossPrice, orderType)
            .then(sig => ({type: 'stopLoss', signature: sig}))
            .catch(error => ({type: 'stopLoss', error})),
        );
      }

      if (takeProfitPrice) {
        promises.push(
          this.placeTakeProfit(marketIndex, amount, takeProfitPrice, orderType)
            .then(sig => ({type: 'takeProfit', signature: sig}))
            .catch(error => ({type: 'takeProfit', error})),
        );
      }

      if (promises.length === 0) {
        throw new Error(
          'Either stop loss price or take profit price must be provided',
        );
      }

      const outcomes = await Promise.all(promises);

      // Process results
      for (const outcome of outcomes) {
        if (outcome.error) {
          console.error(`Error placing ${outcome.type} order:`, outcome.error);
          throw outcome.error;
        } else {
          if (outcome.type === 'stopLoss') {
            results.stopLossSignature = outcome.signature;
          } else if (outcome.type === 'takeProfit') {
            results.takeProfitSignature = outcome.signature;
          }
        }
      }

      console.log('Successfully placed trigger orders:', results);
      return results;
    } catch (error) {
      console.error('Error placing stop loss and take profit orders:', error);
      throw error;
    }
  }

  public async getMarketTrades(
    symbol: string,
    options?: {
      year?: number;
      month?: number;
      day?: number;
      limit?: number;
    },
  ): Promise<any> {
    try {
      let url = `${DATA_API_URL}/market/${symbol}/trades`;

      // Add date path if provided
      if (options?.year && options?.month && options?.day) {
        url += `/${options.year}/${options.month}/${options.day}`;
      }

      // Add query parameters if provided
      const queryParams = new URLSearchParams();
      if (options?.limit) {
        queryParams.append('limit', options.limit.toString());
      }

      if (queryParams.toString()) {
        url += `?${queryParams.toString()}`;
      }

      const response = await axios.get(url);
      return response.data;
    } catch (error) {
      console.error(`Error fetching trades for ${symbol}:`, error);
      if (axios.isAxiosError(error) && error.response) {
        console.error('API Error Response:', error.response.data);
      }
      throw error;
    }
  }

  /**
   * Convenience method to get the last 20 trades for a market
   * @param symbol - The market symbol (e.g., 'SOL-PERP', 'BTC-PERP')
   * @returns Promise with the last 20 trades data
   */
  public async getLastMarketTrades(symbol: string): Promise<any> {
    return this.getMarketTrades(symbol, {limit: 20});
  }

  /**
   * Get market candle data from Drift API
   * @param symbol - The market symbol (e.g., 'SOL-PERP', 'BTC-PERP')
   * @param resolution - The candle resolution in minutes (e.g., 1, 5, 15, 60, 240, 1440)
   * @param options - Optional parameters including limit, start time, end time
   * @returns Promise with candle data
   */

  /**
   * Get market candle data from Drift API
   * @param symbol - The market symbol (e.g., 'SOL-PERP', 'BTC-PERP')
   * @param resolution - The candle resolution in minutes (e.g., 1, 5, 15, 60, 240, 1440)
   * @param options - Optional parameters including limit, start time, end time
   * @returns Promise with candle data
   */
  public async getMarketCandles(
    symbol: string,
    resolution: number,
    options?: {
      limit?: number;
      startTime?: number;
      endTime?: number;
    },
  ): Promise<any> {
    try {
      let url = `${DATA_API_URL}/market/${symbol}/candles/${resolution}`;

      // Add query parameters if provided
      const queryParams = new URLSearchParams();
      if (options?.limit) {
        queryParams.append('limit', options.limit.toString());
      }
      if (options?.startTime) {
        queryParams.append('startTime', options.startTime.toString());
      }
      if (options?.endTime) {
        queryParams.append('endTime', options.endTime.toString());
      }

      if (queryParams.toString()) {
        url += `?${queryParams.toString()}`;
      }

      console.log(`Fetching candles from URL: ${url}`);
      const response = await axios.get(url);

      // Extract the records array from the API response
      if (response.data && response.data.success && response.data.records) {
        console.log(
          `✅ API returned ${response.data.records.length} candle records`,
        );
        return response.data.records;
      } else {
        console.warn('Unexpected API response format:', response.data);
        return [];
      }
    } catch (error) {
      console.error(
        `Error fetching candles for ${symbol} with resolution ${resolution}:`,
        error,
      );
      if (axios.isAxiosError(error) && error.response) {
        console.error('API Error Response:', error.response.data);
      }
      throw error;
    }
  }

  /**
   * Convenience method to get recent candles for a market
   * @param symbol - The market symbol (e.g., 'SOL-PERP', 'BTC-PERP')
   * @param resolution - The candle resolution in minutes (default: 1)
   * @param limit - Number of candles to fetch (default: 15)
   * @returns Promise with candle data
   */
  public async getRecentMarketCandles(
    symbol: string,
    resolution: number = 1,
    limit: number = 15,
  ): Promise<any> {
    return this.getMarketCandles(symbol, resolution, {limit});
  }

  public async getUserOrdersFromApi(
    marketFilter: 'spot' | 'perp' | 'prediction' = 'perp',
    symbol?: string,
  ): Promise<any> {
    try {
      const accountId = this.getUser().userAccountPublicKey;
      let url = `${DATA_API_URL}/user/${accountId}/orders/${marketFilter}`;
      if (symbol) {
        url += `/${symbol}`;
      }
      console.log(`🌐 API URL: ${url}`);
      const response = await axios.get(url);
      return response.data;
    } catch (error) {
      console.error('Error fetching user orders from API:', error);
      if (axios.isAxiosError(error) && error.response) {
        console.error('API Error Response:', error.response.data);
      }
      throw error;
    }
  }

  public async getPerpPosition(
    marketIndex: number,
  ): Promise<PerpPosition | undefined> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getPerpPosition(marketIndex);
  }

  public async getUnrealizedPerpPnl(marketIndex?: number): Promise<BN> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    // false to exclude funding PNL
    const unrealizedPnl = user.getUnrealizedPNL(false, marketIndex);
    
    // 🔍 LOG: Raw unrealized PnL from Drift SDK
    console.log(`🔍 DriftService.getUnrealizedPerpPnl(${marketIndex}):`, {
      rawBN: unrealizedPnl.toString(),
      humanReadableUSD: (unrealizedPnl.toNumber() / 1e6).toFixed(6),
      marketIndex
    });
    
    return unrealizedPnl;
  }

  public async getUnrealizedFundingPnl(marketIndex?: number): Promise<BN> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getUnrealizedFundingPNL(marketIndex);
  }

  public async getTotalCollateral(): Promise<BN> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    try {
      const user = this.getUser();
      if (!(await user.exists())) {
        return new BN(0);
      }
      const totalCollateral = user.getTotalCollateral();
      
      // 🔍 LOG: Raw total collateral from Drift SDK
      console.log(`🔍 DriftService.getTotalCollateral():`, {
        rawBN: totalCollateral.toString(),
        humanReadableUSD: (totalCollateral.toNumber() / 1e6).toFixed(6)
      });
      
      return totalCollateral;
    } catch (error) {
      // If user doesn't exist, return 0
      console.log('User account does not exist, returning 0 balance');
      return new BN(0);
    }
  }

  public async getMarginRequirement(): Promise<BN> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getInitialMarginRequirement();
  }

  public async getFreeCollateral(): Promise<BN> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getFreeCollateral();
  }

  public async getLeverage(): Promise<BN> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }
    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }
    return user.getLeverage();
  }

  /**
   * Calculate liquidation price for a specific perp position
   * This uses Drift's internal margin calculations for accuracy
   * @param marketIndex - The market index of the position
   * @returns Promise with liquidation price in USD, or null if position doesn't exist
   */
  public async getLiquidationPrice(
    marketIndex: number,
  ): Promise<number | null> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }

    try {
      // Get the specific position
      const position = user.getPerpPosition(marketIndex);
      if (!position || position.baseAssetAmount.isZero()) {
        return null; // No position exists
      }

      // Get market account for this position
      const perpMarket = this.getPerpMarketAccount(marketIndex);
      if (!perpMarket) {
        console.warn(`No perp market found for index ${marketIndex}`);
        return null;
      }

      // Get current oracle price
      const oracleInfo =
        this.driftClient.getOracleDataForPerpMarket(marketIndex);
      if (!oracleInfo?.price) {
        console.warn(`No oracle price found for market ${marketIndex}`);
        return null;
      }

      const currentPrice = oracleInfo.price.toNumber() / 1e6;
      const baseAssetAmount = position.baseAssetAmount.toNumber() / 1e9;
      const isLong = baseAssetAmount > 0;

      console.log(
        `�� Calculating liquidation price for market ${marketIndex}:`,
        {
          currentPrice,
          baseAssetAmount,
          isLong,
          quoteAssetAmount: position.quoteAssetAmount.toNumber() / 1e6,
        },
      );
      
      // 🔍 LOG: Raw position data from Drift SDK
      console.log(`🔍 DriftService.getLiquidationPrice(${marketIndex}) - Raw position data:`, {
        baseAssetAmountRaw: position.baseAssetAmount.toString(),
        baseAssetAmountHuman: baseAssetAmount,
        quoteAssetAmountRaw: position.quoteAssetAmount.toString(), 
        quoteAssetAmountHuman: position.quoteAssetAmount.toNumber() / 1e6,
        direction: isLong ? 'LONG' : 'SHORT',
        currentPriceRaw: oracleInfo.price.toString(),
        currentPriceHuman: currentPrice
      });

      // Get user's margin requirements and collateral
      const [
        totalCollateral,
        marginRequirement,
        freeCollateral,
        unrealizedPnl,
      ] = await Promise.all([
        user.getTotalCollateral(),
        user.getMaintenanceMarginRequirement(), // Use maintenance margin for liquidation
        user.getFreeCollateral(),
        user.getUnrealizedPNL(false, marketIndex), // Get PnL for this specific position
      ]);

      const totalCollateralUsd = totalCollateral.toNumber() / 1e6;
      const marginReqUsd = marginRequirement.toNumber() / 1e6;
      const freeCollateralUsd = freeCollateral.toNumber() / 1e6;
      const unrealizedPnlUsd = unrealizedPnl.toNumber() / 1e6;

      console.log(`📊 Margin calculation data:`, {
        totalCollateralUsd,
        marginReqUsd,
        freeCollateralUsd,
        unrealizedPnlUsd,
      });

      // Use Drift's maintenance margin ratio from the market
      // This is typically stored in the market account
      // Handle different possible types for marginRatioMaintenance
      let maintenanceMarginRatio: number;
      try {
        // Try to get the maintenance margin ratio from the market
        const marginRatio = (perpMarket as any).marginRatioMaintenance;
        if (typeof marginRatio === 'number') {
          maintenanceMarginRatio = marginRatio / 10000; // Convert from basis points
        } else if (marginRatio && typeof marginRatio.toNumber === 'function') {
          maintenanceMarginRatio = marginRatio.toNumber() / 10000; // Convert from basis points
        } else {
          // Default to 3% if we can't get the market-specific ratio
          maintenanceMarginRatio = 0.03;
          console.warn(
            `Could not get maintenance margin ratio for market ${marketIndex}, using default 3%`,
          );
        }
      } catch (error) {
        // Default to 3% if we can't get the market-specific ratio
        maintenanceMarginRatio = 0.03;
        console.warn(
          `Error getting maintenance margin ratio for market ${marketIndex}, using default 3%`,
        );
      }

      console.log(
        `📈 Market margin ratio: ${maintenanceMarginRatio} (${
          maintenanceMarginRatio * 100
        }%)`,
      );

      // Calculate liquidation price using the proper margin requirements
      // At liquidation: Total Collateral = Maintenance Margin Requirement
      // We need to find the price where this equation holds

      const positionNotional = Math.abs(baseAssetAmount) * currentPrice;
      const entryPrice =
        Math.abs(position.quoteAssetAmount.toNumber() / 1e6) /
        Math.abs(baseAssetAmount);

      // For liquidation calculation, we need to account for:
      // 1. The position's notional value at liquidation price
      // 2. The unrealized PnL at that price
      // 3. Other positions and collateral

      // Simplified but more accurate calculation:
      // liquidationPrice = entryPrice +/- (availableCollateral / positionSize)
      // where availableCollateral is the buffer above maintenance margin

      let liquidationPrice: number;

      if (isLong) {
        // For long positions, liquidation happens when price drops
        // Loss = (entryPrice - liquidationPrice) * positionSize
        // At liquidation: totalCollateral - loss = maintenanceMargin
        const collateralBuffer = totalCollateralUsd - marginReqUsd;
        const maxLoss = Math.max(0, collateralBuffer);
        liquidationPrice = entryPrice - maxLoss / Math.abs(baseAssetAmount);
      } else {
        // For short positions, liquidation happens when price rises
        // Loss = (liquidationPrice - entryPrice) * positionSize
        const collateralBuffer = totalCollateralUsd - marginReqUsd;
        const maxLoss = Math.max(0, collateralBuffer);
        liquidationPrice = entryPrice + maxLoss / Math.abs(baseAssetAmount);
      }

      console.log(
        `🎯 Calculated liquidation price: $${liquidationPrice.toFixed(4)} for ${
          isLong ? 'LONG' : 'SHORT'
        } position`,
      );
      console.log(
        `📍 Entry price: $${entryPrice.toFixed(
          4,
        )}, Current price: $${currentPrice.toFixed(4)}`,
      );

      // 🔍 LOG: Final liquidation price calculation result
      console.log(`🔍 DriftService.getLiquidationPrice(${marketIndex}) - Final result:`, {
        liquidationPrice: liquidationPrice,
        liquidationPriceFormatted: `$${liquidationPrice.toFixed(4)}`,
        entryPrice: entryPrice,
        currentPrice: currentPrice,
        direction: isLong ? 'LONG' : 'SHORT',
        collateralBuffer: totalCollateralUsd - marginReqUsd,
        totalCollateralUsd: totalCollateralUsd,
        marginReqUsd: marginReqUsd,
        baseAssetAmount: baseAssetAmount
      });

      // Ensure liquidation price is positive and reasonable
      if (liquidationPrice <= 0 || !isFinite(liquidationPrice)) {
        console.warn(
          `Invalid liquidation price calculated: ${liquidationPrice}`,
        );
        return null;
      }

      return liquidationPrice;
    } catch (error) {
      console.error(
        `Error calculating liquidation price for market ${marketIndex}:`,
        error,
      );
      return null;
    }
  }

  /**
   * Close a perpetual position by placing a market order in the opposite direction
   * @param marketIndex - The market index of the position to close
   * @returns Promise with the response from Swift API or transaction signature
   */
  public async closePosition(marketIndex: number): Promise<any> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }

    try {
      // Get the current position
      const position = await this.getPerpPosition(marketIndex);
      if (!position || position.baseAssetAmount.isZero()) {
        throw new Error(
          `No open position found for market index ${marketIndex}`,
        );
      }

      // Determine the opposite direction and position size
      const isLong = position.baseAssetAmount.gt(new BN(0));
      const oppositeDirection = isLong
        ? PositionDirection.SHORT
        : PositionDirection.LONG;

      // Get position size in base precision and convert to human readable amount
      const positionSizeBase = position.baseAssetAmount.abs();

      // Get the market account to determine the correct precision
      const perpMarket = this.getPerpMarketAccount(marketIndex);
      if (!perpMarket) {
        throw new Error(`Perp market account not found for index ${marketIndex}`);
      }

      // Use the actual base asset amount directly from the position
      // For closing positions, we need the exact base asset amount
      const positionSizeNumber = positionSizeBase.toNumber() / 1e9; // Human readable for logging
      
      // For closing positions, let's use the human readable amount and let the auction params API
      // handle the conversion. This avoids sending extremely large numbers that might cause validation issues.
      const exactBaseAssetAmountForAPI = positionSizeNumber; // Human readable amount for API
      const exactBaseAssetAmountRaw = positionSizeBase.toNumber(); // Raw amount for fallback

      console.log(`📊 Position details for closing:`, {
        positionSizeBase: positionSizeBase.toString(),
        exactBaseAssetAmountForAPI,
        exactBaseAssetAmountRaw,
        marketIndex,
        precisionNote: 'Using human readable amount for auction params API'
      });

      // Get current price for logging purposes
      const oracleInfo = this.driftClient.getOracleDataForPerpMarket(marketIndex);
      const currentPriceUsd = oracleInfo.price.toNumber() / 1e6; // Convert from price precision
      const notionalValueUsd = positionSizeNumber * currentPriceUsd;

      console.log(
        `Closing ${
          isLong ? 'LONG' : 'SHORT'
        } position: ${exactBaseAssetAmountForAPI} base units (raw: ${exactBaseAssetAmountRaw}) (notional: $${notionalValueUsd.toFixed(2)}) on market ${marketIndex}`,
      );
      console.log(
        `Placing ${oppositeDirection} market order to close exact position size`,
      );

      // Place a market order in the opposite direction to close the position
      // Use human readable base asset amount for API call
      const result = await this.placeSwiftMarketOrder(
        marketIndex,
        oppositeDirection,
        notionalValueUsd, // Pass notional value for logging/fallback
        undefined, // stopLossPrice
        undefined, // takeProfitPrice
        true, // isClosePosition
        exactBaseAssetAmountForAPI, // exact base asset amount (human readable) for API
      );

      console.log(`Position close order placed successfully`);
      return result;
    } catch (error) {
      console.error(`Error closing position for market ${marketIndex}:`, error);
      throw error;
    }
  }

  /**
   * Get the maximum leverage allowed for a perpetual market
   * @param marketIndex - The market index to get max leverage for
   * @param marginCategory - The margin category ('Initial' or 'Maintenance')
   * @param isLp - Whether calculating for LP position
   * @param enterHighLeverageMode - Whether to consider high leverage mode
   * @returns Promise with the maximum leverage as a number
   */
  public async getMaxLeverageForPerp(
    marketIndex: number,
    marginCategory: MarginCategory = 'Maintenance',
    isLp: boolean = false,
    enterHighLeverageMode: boolean = true,
  ): Promise<number> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    const user = this.getUser();
    if (!(await user.exists())) {
      throw new Error("User account doesn't exist.");
    }

    try {
      const maxLeverageBN = user.getMaxLeverageForPerp(
        marketIndex,
        marginCategory,
        isLp,
        enterHighLeverageMode,
      );

      // Convert from BN precision (TEN_THOUSAND = 10000) to regular number
      const maxLeverage = maxLeverageBN.toNumber() / 10000;

      console.log(
        `📊 Max leverage for market ${marketIndex} (${marginCategory}, highLevMode: ${enterHighLeverageMode}): ${maxLeverage.toFixed(2)}x`,
      );

      // Return at least 1.1x leverage, and cap at reasonable maximum
      return Math.max(1.1, Math.min(maxLeverage, 1000));
    } catch (error) {
      console.error(
        `❌ Error getting max leverage for market ${marketIndex}:`,
        error,
      );
      // Return a reasonable default if there's an error
      return 100;
    }
  }

  /**
   * Original deposit method - maintains backward compatibility
   * Always uses Jito bundles for MEV protection during deposits
   */
  public async deposit(
    amount: number,
    spotMarketIndex: number,
    isSol: boolean = false,
  ): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists before depositing with robust verification
    console.log('🔍 Verifying user account exists before deposit...');
    const userExists = await this.verifyAccountExistsWithRefresh(3, 300);
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize account first.',
      );
    }
    console.log('✅ User account verified for deposit');
    const spotMarket = this.driftClient.getSpotMarketAccount(spotMarketIndex);
    if (!spotMarket) {
      throw new Error(`Spot market with index ${spotMarketIndex} not found.`);
    }

    const amountBN = new BN(amount * 10 ** spotMarket.decimals);

    if (isSol) {
      const instructions: TransactionInstruction[] = [];
      const wsolAta = await getAssociatedTokenAddress(
        NATIVE_MINT,
        this.wallet.publicKey,
      );

      const accountInfo = await this.connection.getAccountInfo(wsolAta);
      if (!accountInfo) {
        instructions.push(
          createAssociatedTokenAccountInstruction(
            this.wallet.publicKey,
            wsolAta,
            this.wallet.publicKey,
            NATIVE_MINT,
          ),
        );
      }

      instructions.push(
        SystemProgram.transfer({
          fromPubkey: this.wallet.publicKey,
          toPubkey: wsolAta,
          lamports: amountBN.toNumber(),
        }),
      );
      instructions.push(createSyncNativeInstruction(wsolAta));

      const depositInstructions = await this.driftClient.getDepositTxnIx(
        amountBN,
        spotMarketIndex,
        wsolAta,
      );

      instructions.push(...depositInstructions);

      // Force Jito bundle for deposits (SOL)
      const bundleId = await this.sendWithJitoBundle(instructions, (status) => {
        console.log(`📦 SOL Deposit: ${status}`);
      });

      console.log(`✅ SOL deposit completed: ${amount}, Bundle ID: ${bundleId}`);
      return bundleId;
    } else {
      const userTokenAccount = await getAssociatedTokenAddress(
        spotMarket.mint,
        this.wallet.publicKey,
      );

      console.log({
        userTokenAccount,
        amountBN: amountBN.toString(),
        spotMarketIndex,
        mint: spotMarket.mint.toBase58(),
      });

      // Get the instructions for deposit
      const instructions = await this.driftClient.getDepositTxnIx(
        amountBN,
        spotMarketIndex,
        userTokenAccount,
      );

      // Force Jito bundle for deposits
      const bundleId = await this.sendWithJitoBundle(instructions, (status) => {
        console.log(`📦 Deposit: ${status}`);
      });

      console.log(`✅ Perp deposit completed: ${amount}, Bundle ID: ${bundleId}`);

      // ✅ Signal that a perp operation completed to trigger balance refresh
      // This will be handled by the application layer to refresh portfolio balances
      this.onPerpOperationCompleted?.('deposit', amount, bundleId);

      return bundleId;
    }
  }

  /**
   * Original withdraw method - maintains backward compatibility  
   * Always uses Jito bundles for MEV protection during withdrawals
   */
  public async withdraw(
    amount: number,
    spotMarketIndex: number,
    isSol: boolean = false,
  ): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    const spotMarket = this.driftClient.getSpotMarketAccount(spotMarketIndex);
    if (!spotMarket) {
      throw new Error(`Spot market with index ${spotMarketIndex} not found.`);
    }

    console.log('spotMarket', spotMarket);

    const amountBN = new BN(amount * 10 ** spotMarket.decimals);

    if (isSol) {
      const instructions: TransactionInstruction[] = [];
      const wsolAta = await getAssociatedTokenAddress(
        NATIVE_MINT,
        this.wallet.publicKey,
      );

      const accountInfo = await this.connection.getAccountInfo(wsolAta);
      if (!accountInfo) {
        instructions.push(
          createAssociatedTokenAccountInstruction(
            this.wallet.publicKey,
            wsolAta,
            this.wallet.publicKey,
            NATIVE_MINT,
          ),
        );
      }

      const withdrawIx = await this.driftClient.getWithdrawIx(
        amountBN,
        spotMarketIndex,
        wsolAta,
      );
      instructions.push(withdrawIx);

      instructions.push(
        createCloseAccountInstruction(
          wsolAta,
          this.wallet.publicKey,
          this.wallet.publicKey,
        ),
      );

      // Force Jito bundle for withdrawals (SOL)
      const bundleId = await this.sendWithJitoBundle(instructions, (status) => {
        console.log(`📦 SOL Withdraw: ${status}`);
      });

      console.log(`✅ SOL withdraw completed: ${amount}, Bundle ID: ${bundleId}`);
      return bundleId;
    } else {
      const userTokenAccount = await getAssociatedTokenAddress(
        spotMarket.mint,
        this.wallet.publicKey,
      );

      // Get the instructions for withdraw
      const instruction = await this.driftClient.getWithdrawIx(
        amountBN,
        spotMarketIndex,
        userTokenAccount,
      );

      // Force Jito bundle for withdrawals
      const bundleId = await this.sendWithJitoBundle([instruction], (status) => {
        console.log(`📦 Withdraw: ${status}`);
      });

      console.log(`✅ Perp withdraw completed: ${amount}, Bundle ID: ${bundleId}`);

      // ✅ Signal that a perp operation completed to trigger balance refresh
      // This will be handled by the application layer to refresh portfolio balances
      this.onPerpOperationCompleted?.('withdraw', amount, bundleId);

      return bundleId;
    }
  }

  /**
   * Check if currently using Jito bundle mode
   */
  public isUsingJitoBundles(): boolean {
    return getCurrentTransactionMode() === 'jito';
  }

  /**
   * Get current transaction mode
   */
  public getTransactionMode(): 'jito' | 'priority' {
    return getCurrentTransactionMode();
  }

  /**
   * Swap and deposit in a single Jito bundle for MEV protection and atomicity
   * This method handles the complete flow of swapping a token to USDC and then depositing to Drift
   * Uses the proper Jito bundle approach with multiple transactions rather than combining instructions
   * @param amount - The amount of input token to swap and deposit
   * @param inputToken - The token to swap from
   * @param spotMarketIndex - The Drift spot market index (0 for USDC)
   * @param userPublicKey - The user's wallet public key  
   * @param signTransaction - Function to sign transactions
   * @returns Promise with the Jito bundle ID
   */
  public async swapAndDeposit(
    amount: number,
    inputToken: TokenInfo,
    spotMarketIndex: number,
    userPublicKey: PublicKey,
    signTransaction: (transaction: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>,
  ): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    // Ensure user account exists before the operation
    console.log('🔍 Verifying user account exists before swap and deposit...');
    const userExists = await this.verifyAccountExistsWithRefresh(3, 300);
    if (!userExists) {
      throw new Error(
        'User account does not exist. Please initialize account first.',
      );
    }
    console.log('✅ User account verified for swap and deposit');

    try {
      console.log(`🔄 Starting Jito bundle: ${amount} ${inputToken.symbol} -> USDC -> Drift`);

      // Step 1: Get Jupiter swap transaction
      console.log('📝 Building Jupiter swap transaction...');
      const JupiterService = require('@/modules/swap/services/jupiterService').JupiterService;
      
      const usdcToken = {
        address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        symbol: 'USDC',
        name: 'USD Coin',
        decimals: 6,
        logoURI: ''
      };

      const swapResult = await JupiterService.buildTransactionFromTokenInfo(
        inputToken,
        usdcToken,
        amount.toString(),
        userPublicKey,
        this.connection
      );

      if (!swapResult || !swapResult.transaction) {
        throw new Error('Failed to build Jupiter swap transaction');
      }

      console.log(`📦 Jupiter transaction type: ${swapResult.transaction.constructor.name}`);

      // Step 2: Calculate expected USDC output amount from swap
      const orderData = swapResult.orderData;
      if (!orderData || !orderData.outAmount) {
        throw new Error('Missing expected output amount from Jupiter swap');
      }

      // Convert Jupiter output amount to decimal USDC amount
      const expectedUsdcAmount = parseFloat(orderData.outAmount) / Math.pow(10, usdcToken.decimals);
      console.log(`💰 Expected USDC output from swap: ${expectedUsdcAmount} USDC`);

      // Step 3: Create Drift deposit transaction
      console.log('📝 Building Drift deposit transaction...');
      const spotMarket = this.driftClient.getSpotMarketAccount(spotMarketIndex);
      if (!spotMarket) {
        throw new Error(`Spot market with index ${spotMarketIndex} not found.`);
      }

      const userTokenAccount = await getAssociatedTokenAddress(
        spotMarket.mint,
        userPublicKey,
      );

      // Use the expected USDC amount for the deposit
      const amountBN = new BN(expectedUsdcAmount * 10 ** spotMarket.decimals);
      const depositInstructions = await this.driftClient.getDepositTxnIx(
        amountBN,
        spotMarketIndex,
        userTokenAccount,
      );

      // Create deposit transaction
      const { blockhash } = await this.connection.getLatestBlockhash();
      const depositTransaction = new Transaction({
        feePayer: userPublicKey,
        recentBlockhash: blockhash,
      });
      depositTransaction.add(...depositInstructions);

      console.log(`📦 Created deposit transaction with ${depositInstructions.length} instructions`);

      // Step 4: Sign both transactions
      console.log('✍️ Signing transactions...');
      const signedSwapTransaction = await signTransaction(swapResult.transaction);
      const signedDepositTransaction = await signTransaction(depositTransaction);

      console.log('✅ Both transactions signed successfully');

      // Step 5: Create Jito bundle with both transactions
      console.log('🚀 Creating Jito bundle with 2 transactions...');
      
             // Add Jito tip to the last transaction (deposit transaction)
       const TIP_ACCOUNTS = [
         "ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt",
         "ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49", 
         "DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh",
         "DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL",
         "Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY",
         "HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe",
         "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5",
         "3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT"
       ];
      
      const JITO_TIP_AMOUNT = Math.floor(0.00005 * LAMPORTS_PER_SOL); // 50,000 lamports (0.00005 SOL)
      const tipAccount = TIP_ACCOUNTS[Math.floor(Math.random() * TIP_ACCOUNTS.length)];
      
      const tipInstruction = SystemProgram.transfer({
        fromPubkey: userPublicKey,
        toPubkey: new PublicKey(tipAccount),
        lamports: JITO_TIP_AMOUNT,
      });

      // Add tip to deposit transaction (should be the last transaction in bundle)
      if (signedDepositTransaction instanceof Transaction) {
        signedDepositTransaction.add(tipInstruction);
        // Re-sign with tip included
        const finalDepositTx = await signTransaction(signedDepositTransaction);
        
        // Create bundle with both transactions
        const bundle = [
          Buffer.from(signedSwapTransaction.serialize({ verifySignatures: false })).toString('base64'),
          Buffer.from(finalDepositTx.serialize({ verifySignatures: false })).toString('base64')
        ];

        const data = {
          jsonrpc: "2.0",
          id: 1,
          method: "sendBundle",
          params: [bundle, { encoding: "base64" }]
        };

        const JITO_BUNDLE_URL = process.env.JITO_BUNDLE_URL || "https://frankfurt.mainnet.block-engine.jito.wtf/api/v1/bundles";

        console.log('📦 Sending Jito bundle with swap + deposit transactions...');
        
        const response = await fetch(JITO_BUNDLE_URL, {
          method: 'POST',
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(data)
        });

        if (!response.ok) {
          const errorBody = await response.text();
          console.log("⚠️ Jito bundle failed (expected fallback scenario)", {
            status: response.status,
            statusText: response.statusText,
            body: errorBody
          });
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const responseData = await response.json();
        const bundleId = responseData.result || `jito-bundle-${Date.now()}`;
        
        console.log("🎯 Jito bundle sent successfully");
        console.log("📦 Bundle ID:", bundleId);
        console.log("📋 Full response:", responseData);

        console.log(`✅ Swap and deposit completed in Jito bundle: ${bundleId}`);

        // Signal that a perp operation completed to trigger balance refresh
        this.onPerpOperationCompleted?.('deposit', expectedUsdcAmount, bundleId);

        return bundleId;
      } else {
        throw new Error('Deposit transaction is not a legacy Transaction - cannot add tip instruction');
      }

    } catch (error) {
      console.error('❌ Error in swap and deposit operation:', error);
      throw error;
    }
  }

  /**
   * Attempts to perform withdraw and swap in a single Jito bundle for MEV protection
   * Uses separate transactions in a bundle (like swapAndDeposit) rather than combining instructions
   * @param amount - The amount of USDC to withdraw and swap (in USD terms)
   * @param spotMarketIndex - The Drift spot market index (0 for USDC)
   * @param outputToken - The token to swap to (final token user wants)
   * @param userPublicKey - The user's wallet public key
   * @param signTransaction - Function to sign transactions
   * @returns Promise with the bundle ID
   */
  public async attemptWithdrawAndSwapBundle(
    amount: number,
    spotMarketIndex: number,
    outputToken: TokenInfo,
    userPublicKey: PublicKey,
    signTransaction: (transaction: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>,
  ): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    console.log(`🔄 Starting Jito bundle: Withdraw ${amount} USDC from Drift -> Swap to ${outputToken.symbol}`);

    try {
      // Step 1: Create Drift withdraw transaction
      console.log('📝 Building Drift withdraw transaction...');
      const spotMarket = this.driftClient.getSpotMarketAccount(spotMarketIndex);
      if (!spotMarket) {
        throw new Error(`Spot market with index ${spotMarketIndex} not found.`);
      }

      const userTokenAccount = await getAssociatedTokenAddress(
        spotMarket.mint,
        userPublicKey,
      );

      const amountBN = new BN(amount * 10 ** spotMarket.decimals);
      const withdrawInstruction = await this.driftClient.getWithdrawIx(
        amountBN,
        spotMarketIndex,
        userTokenAccount,
      );

      // Create withdraw transaction
      const { blockhash } = await this.connection.getLatestBlockhash();
      const withdrawTransaction = new Transaction({
        feePayer: userPublicKey,
        recentBlockhash: blockhash,
      });
      withdrawTransaction.add(withdrawInstruction);

      console.log(`📦 Created withdraw transaction with ${withdrawTransaction.instructions.length} instructions`);

      // Step 2: Get Jupiter swap transaction
      console.log('📝 Building Jupiter swap transaction...');
      const JupiterService = require('@/modules/swap/services/jupiterService').JupiterService;
      
      const usdcToken = {
        address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        symbol: 'USDC',
        name: 'USD Coin',
        decimals: 6,
        logoURI: ''
      };

      const swapResult = await JupiterService.buildTransactionFromTokenInfo(
        usdcToken,
        outputToken,
        amount.toString(),
        userPublicKey,
        this.connection
      );

      if (!swapResult || !swapResult.transaction) {
        throw new Error('Failed to build Jupiter swap transaction for bundle');
      }

      console.log(`📦 Jupiter transaction type: ${swapResult.transaction.constructor.name}`);

      // Step 3: Sign both transactions
      console.log('✍️ Signing transactions...');
      const signedWithdrawTransaction = await signTransaction(withdrawTransaction);
      const signedSwapTransaction = await signTransaction(swapResult.transaction);

      console.log('✅ Both transactions signed successfully');

      // Step 4: Create Jito bundle with both transactions
      console.log('🚀 Creating Jito bundle with 2 transactions...');
      
      // Add Jito tip to the last transaction (swap transaction)
      const TIP_ACCOUNTS = [
        "ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt",
        "ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49", 
        "DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh",
        "DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL",
        "Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY",
        "HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe",
        "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5",
        "3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT"
      ];
      
      const JITO_TIP_AMOUNT = Math.floor(0.00005 * LAMPORTS_PER_SOL); // 50,000 lamports (0.00005 SOL)
      const tipAccount = TIP_ACCOUNTS[Math.floor(Math.random() * TIP_ACCOUNTS.length)];
      
      const tipInstruction = SystemProgram.transfer({
        fromPubkey: userPublicKey,
        toPubkey: new PublicKey(tipAccount),
        lamports: JITO_TIP_AMOUNT,
      });

      // Add tip to swap transaction (should be the last transaction in bundle)
      let finalSwapTx: Transaction | VersionedTransaction;
      
      if (signedSwapTransaction instanceof Transaction) {
        signedSwapTransaction.add(tipInstruction);
        // Re-sign with tip included
        finalSwapTx = await signTransaction(signedSwapTransaction);
      } else {
        // For VersionedTransaction, we can't add instructions, so use it as-is
        // and add a separate tip transaction
        console.log('🔄 Swap is VersionedTransaction, adding separate tip transaction');
        const tipTransaction = new Transaction({
          feePayer: userPublicKey,
          recentBlockhash: blockhash,
        });
        tipTransaction.add(tipInstruction);
        const signedTipTransaction = await signTransaction(tipTransaction);
        
        // Create bundle with 3 transactions: withdraw, swap, tip
        const bundle = [
          Buffer.from(signedWithdrawTransaction.serialize({ verifySignatures: false })).toString('base64'),
          Buffer.from(signedSwapTransaction.serialize()).toString('base64'),
          Buffer.from(signedTipTransaction.serialize({ verifySignatures: false })).toString('base64')
        ];

        const data = {
          jsonrpc: "2.0",
          id: 1,
          method: "sendBundle",
          params: [bundle, { encoding: "base64" }]
        };

        const JITO_BUNDLE_URL = process.env.JITO_BUNDLE_URL || "https://frankfurt.mainnet.block-engine.jito.wtf/api/v1/bundles";

        console.log('📦 Sending Jito bundle with withdraw + swap + tip transactions...');
        
        const response = await fetch(JITO_BUNDLE_URL, {
          method: 'POST',
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(data)
        });

        if (!response.ok) {
          const errorBody = await response.text();
          console.log("⚠️ Jito bundle failed (expected fallback scenario)", {
            status: response.status,
            statusText: response.statusText,
            body: errorBody
          });
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const responseData = await response.json();
        const bundleId = responseData.result || `jito-bundle-${Date.now()}`;
        
        console.log("🎯 Jito bundle sent successfully");
        console.log("📦 Bundle ID:", bundleId);
        console.log("📋 Full response:", responseData);

        console.log(`✅ Withdraw and swap completed in Jito bundle: ${bundleId}`);

        // Signal that a perp operation completed
        this.onPerpOperationCompleted?.('withdraw', amount, bundleId);

        return bundleId;
      }
      
      // Create bundle with 2 transactions: withdraw and swap (with tip)
      const bundle = [
        Buffer.from(signedWithdrawTransaction.serialize({ verifySignatures: false })).toString('base64'),
        Buffer.from(finalSwapTx.serialize({ verifySignatures: false })).toString('base64')
      ];

      const data = {
        jsonrpc: "2.0",
        id: 1,
        method: "sendBundle",
        params: [bundle, { encoding: "base64" }]
      };

      const JITO_BUNDLE_URL = process.env.JITO_BUNDLE_URL || "https://frankfurt.mainnet.block-engine.jito.wtf/api/v1/bundles";

      console.log('📦 Sending Jito bundle with withdraw + swap transactions...');
      
      const response = await fetch(JITO_BUNDLE_URL, {
        method: 'POST',
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const errorBody = await response.text();
        console.log("⚠️ Jito bundle failed (expected fallback scenario)", {
          status: response.status,
          statusText: response.statusText,
          body: errorBody
        });
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const responseData = await response.json();
      const bundleId = responseData.result || `jito-bundle-${Date.now()}`;
      
      console.log("🎯 Jito bundle sent successfully");
      console.log("📦 Bundle ID:", bundleId);
      console.log("📋 Full response:", responseData);

      console.log(`✅ Withdraw and swap completed in Jito bundle: ${bundleId}`);

      // Signal that a perp operation completed
      this.onPerpOperationCompleted?.('withdraw', amount, bundleId);

      return bundleId;

    } catch (error) {
      console.log('⚠️ Jito bundle approach failed (falling back to separate operations):', error);
      // Don't throw here - let the caller handle fallback
      throw error;
    }
  }

  /**
   * Fallback method: Withdraw and swap as separate Jito-protected transactions
   * Used when the atomic bundle approach fails due to Jito restrictions
   * @param amount - The amount of USDC to withdraw and swap (in USD terms)
   * @param spotMarketIndex - The Drift spot market index (0 for USDC)
   * @param outputToken - The token to swap to (final token user wants)
   * @param userPublicKey - The user's wallet public key
   * @param signTransaction - Function to sign transactions
   * @returns Promise with the final transaction signature
   */
  public async withdrawAndSwapSeparately(
    amount: number,
    spotMarketIndex: number,
    outputToken: TokenInfo,
    userPublicKey: PublicKey,
    signTransaction: (transaction: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>,
  ): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('DriftService not initialized. Call init() first.');
    }

    console.log(`🔄 Starting separate operations: Withdraw ${amount} USDC -> Swap to ${outputToken.symbol}`);

    try {
      // Step 1: Withdraw USDC from Drift using existing Jito-protected method
      console.log('💸 Withdrawing USDC from Drift...');
      const withdrawTxSig = await this.withdraw(amount, spotMarketIndex, false);
      console.log('✅ Withdrawal successful:', withdrawTxSig);

      // Step 2: Wait longer for the withdrawal to be processed and confirmed
      console.log('⏳ Waiting for withdrawal to settle on chain...');
      await new Promise(resolve => setTimeout(resolve, 5000)); // 5 second delay for better settlement

      // Step 3: Try multiple swap approaches with better error handling
      console.log(`🔄 Attempting swap: ${amount} USDC -> ${outputToken.symbol}...`);
      
      const usdcToken = {
        address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        symbol: 'USDC',
        name: 'USD Coin',
        decimals: 6,
        logoURI: ''
      };

      // Try swap with retries for better reliability
      let swapResult;
      let swapAttempts = 0;
      const maxSwapAttempts = 3;

      while (swapAttempts < maxSwapAttempts) {
        try {
          swapAttempts++;
          console.log(`🔄 Swap attempt ${swapAttempts}/${maxSwapAttempts}...`);
          
          const JupiterService = require('@/modules/swap/services/jupiterService').JupiterService;
          
          swapResult = await JupiterService.executeSwap(
            usdcToken,
            outputToken,
            amount.toString(),
            userPublicKey,
            signTransaction,
            {
              statusCallback: (status: string) => {
                console.log(`📊 Swap status: ${status}`);
              },
              isComponentMounted: () => true
            }
          );

          if (swapResult.success && swapResult.signature) {
            console.log(`✅ Swap successful on attempt ${swapAttempts}!`);
            break;
          } else {
            throw new Error(swapResult.error?.message || 'Swap returned unsuccessful result');
          }

        } catch (swapError) {
          console.log(`⚠️ Swap attempt ${swapAttempts} failed:`, swapError instanceof Error ? swapError.message : String(swapError));
          
          if (swapAttempts >= maxSwapAttempts) {
            // All attempts failed - provide user-friendly message
            console.error('❌ All swap attempts failed. User has USDC in wallet from successful withdrawal.');
            throw new Error(
              `Withdrawal completed successfully but swap to ${outputToken.symbol} failed. ` +
              `Your USDC is available in your wallet. Please try swapping manually or contact support.`
            );
          }
          
          // Wait before retry
          console.log('⏳ Waiting before retry...');
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }

      if (!swapResult || !swapResult.success || !swapResult.signature) {
        throw new Error(
          `Withdrawal completed but swap failed. Your USDC is in your wallet. Please try swapping manually.`
        );
      }

      // Convert output amount to decimal for logging
      const finalTokenAmount = swapResult.outputAmount / Math.pow(10, outputToken.decimals);
      console.log(`✅ Complete success! Received ${finalTokenAmount} ${outputToken.symbol}`);
      console.log(`📋 Withdraw signature: ${withdrawTxSig}`);
      console.log(`📋 Swap signature: ${swapResult.signature}`);

      // Signal that a perp operation completed (using the swap signature as the final one)
      this.onPerpOperationCompleted?.('withdraw', amount, swapResult.signature);

      // Return the swap signature as the final transaction
      return swapResult.signature;

    } catch (error) {
      console.log('⚠️ Error in separate withdraw and swap operations:', error);
      
      // If the error message indicates withdrawal was successful, don't make it seem like a complete failure
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (errorMessage.includes('Withdrawal completed')) {
        // Re-throw with the user-friendly message that explains their funds are safe
        throw error;
      } else {
        // For other errors, provide a generic message
        throw new Error('Transaction failed. Please try again or contact support if the issue persists.');
      }
    }
  }
}
