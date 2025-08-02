import { Connection, clusterApiUrl, Cluster, Transaction, VersionedTransaction, PublicKey } from '@solana/web3.js';
import { Buffer } from 'buffer';
import { ENDPOINTS, JUPITER_CONFIG } from '@/shared/config/constants';
import { CLUSTER, HELIUS_STAKED_URL } from '@env';
import { TransactionService } from '@/modules/wallet-providers/services/transaction/transactionService';
import { SwapCallback } from '@/modules/swap/services/tradeService';
import { TokenInfo } from '@/modules/data-module';
import { AnalyticsService } from '@/shared/services/analyticsService';
import referralService from '../../referral/services/referralService';

/**
 * ============================================================================
 * JUPITER ULTRA API IMPLEMENTATION
 * ============================================================================
 * 
 * This service now uses Jupiter's Ultra API for improved swap routing and execution.
 * 
 * Key Features:
 * - 🎯 Ultra API for better routing and pricing
 * - 💰 Automatic 0.5% referral fees
 * - 🔄 Support for both aggregator and RFQ swaps
 * - 🛡️ Enhanced error handling and validation
 * - ✍️ Uses Privy signTransaction with Jupiter Ultra execute endpoint
 * 
 * Configuration:
 * - Referral Account: From JUPITER_ULTRA_REFERRAL_ACCOUNT env variable
 * - Referral Fee: 50 basis points (0.5%)
 * 
 * API Endpoints:
 * - Order: https://lite-api.jup.ag/ultra/v1/order
 * - Execute: https://lite-api.jup.ag/ultra/v1/execute
 * 
 * Testing:
 * - Use JupiterService.testUltraAPIConnection() to verify API connectivity
 * - Use JupiterService.getConfig() to check current configuration
 * 
 * ============================================================================
 */

// Define Jupiter Ultra API interfaces
interface JupiterUltraOrderRequest {
  inputMint: string;
  outputMint: string;
  amount: string;
  taker?: string;
  referralAccount?: string;
  referralFee?: number;
}

interface JupiterUltraOrderResponse {
  swapType: 'aggregator' | 'rfq';
  requestId: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  swapMode: 'ExactIn' | 'ExactOut';
  slippageBps: number;
  priceImpactPct: string;
  routePlan: Array<{
    swapInfo: {
      ammKey: string;
      label: string;
      inputMint: string;
      outputMint: string;
      inAmount: string;
      outAmount: string;
      feeAmount: string;
      feeMint: string;
    };
    percent: number;
  }>;
  inputMint: string;
  outputMint: string;
  feeBps: number;
  taker?: string;
  gasless: boolean;
  transaction?: string; // base64 encoded transaction
  prioritizationType: string;
  prioritizationFeeLamports: number;
  quoteId?: string; // For RFQ swaps
  maker?: string; // For RFQ swaps
  expireAt?: string; // For RFQ swaps
  contextSlot?: number;
  platformFee?: {
    amount: string;
    feeBps: number;
  };
  totalTime: number;
}

interface JupiterUltraExecuteRequest {
  signedTransaction: string;
  requestId: string;
}

interface JupiterUltraExecuteResponse {
  status: 'Success' | 'Failed';
  signature?: string;
  slot?: string;
  code: number;
  inputAmountResult?: string;
  outputAmountResult?: string;
  swapEvents?: Array<{
    inputMint: string;
    inputAmount: string;
    outputMint: string;
    outputAmount: string;
  }>;
  error?: string;
}

// Legacy interface for backward compatibility
interface JupiterToken {
  address: string;
  decimals: number;
  name: string;
  symbol: string;
  logoURI?: string;
  tags?: string[];
}

export interface JupiterSwapResponse {
  success: boolean;
  signature?: string;
  error?: Error | string;
  inputAmount: number;
  outputAmount: number;
}

export interface JupiterQuoteData {
  inAmount: string;
  outAmount: string;
  requestId?: string;
  [key: string]: any;
}

/**
 * JupiterService - Provides methods for interacting with Jupiter Ultra API
 * 
 * This service handles Jupiter Ultra operations like:
 * - Getting swap orders (quotes)
 * - Executing swaps using Privy signTransaction + Jupiter Ultra execute endpoint
 * - Managing fees and referral accounts
 */
export class JupiterService {
  /**
   * Converts technical Jupiter API errors into user-friendly messages
   */
  private static getUserFriendlyError(error: any, statusCode?: number): string {
    const errorStr = typeof error === 'string' ? error : error?.message || error?.error || String(error);
    const lowerError = errorStr.toLowerCase();
    
    // Handle specific Jupiter API errors
    if (lowerError.includes('failed to get quotes')) {
      return 'Unable to get swap quotes at the moment. Please try again in a few seconds.';
    }
    
    if (lowerError.includes('no route found') || lowerError.includes('no routes')) {
      return 'No swap route available for this token pair. Try a different token or amount.';
    }
    
    if (lowerError.includes('insufficient liquidity')) {
      return 'Insufficient liquidity for this swap. Try reducing the amount or choosing different tokens.';
    }
    
    if (lowerError.includes('price impact too high') || lowerError.includes('slippage')) {
      return 'Price impact is too high for this swap. Try reducing the amount or increasing slippage tolerance.';
    }
    
    if (lowerError.includes('minimum amount') || lowerError.includes('amount too small')) {
      return 'Swap amount is too small. Please increase the amount and try again.';
    }
    
    // Handle HTTP status codes
    if (statusCode) {
      if (statusCode === 429) {
        return 'Too many requests. Please wait a moment and try again.';
      }
      
      if (statusCode === 503 || statusCode === 502 || statusCode === 504) {
        return 'Jupiter service is temporarily unavailable. Please try again in a few moments.';
      }
      
      if (statusCode === 400) {
        return 'Invalid swap parameters. Please check your token selection and amount.';
      }
      
      if (statusCode >= 500) {
        return 'Jupiter service error. Please try again later.';
      }
    }
    
    // Handle network errors
    if (lowerError.includes('network') || lowerError.includes('fetch') || lowerError.includes('timeout')) {
      return 'Network connection issue. Please check your internet and try again.';
    }
    
    // Handle rate limiting
    if (lowerError.includes('rate limit') || lowerError.includes('too many requests')) {
      return 'Too many requests. Please wait a moment and try again.';
    }
    
    // Default user-friendly message
    return 'Swap failed. Please try again or contact support if the issue persists.';
  }

  /**
   * Gets a swap order from Jupiter Ultra API
   */
  static async getOrder(
    options: {
      inputMint: string;
      outputMint: string;
      amount: string;
      taker?: string;
      swapMode?: 'ExactIn' | 'ExactOut';
    }
  ): Promise<JupiterUltraOrderResponse> {
    try {
      console.log('[JupiterService] 🔍 Getting Jupiter Ultra order...');
      console.log('[JupiterService] Parameters:', options);
      
      // Validate parameters
      if (!options.inputMint || !options.outputMint || !options.amount) {
        throw new Error('Missing required parameters: inputMint, outputMint, or amount');
      }
      
      // Ensure amount is a valid number and convert to string without decimals
      const numAmount = parseFloat(options.amount);
      if (isNaN(numAmount) || numAmount <= 0) {
        throw new Error(`Invalid amount: ${options.amount}`);
      }
      
      // Convert to integer string (Jupiter expects whole numbers in base units)
      const amountStr = Math.floor(numAmount).toString();
      
      // Build query parameters
      const params = new URLSearchParams({
        inputMint: options.inputMint,
        outputMint: options.outputMint,
        amount: amountStr,
        swapMode: options.swapMode || 'ExactIn',
      });
      
      // Add taker if provided (required for getting the transaction field)
      if (options.taker) {
        params.append('taker', options.taker);
      }
      
      // Add referral account and fee from config if available and valid
      if (JUPITER_CONFIG.referralAccount && JUPITER_CONFIG.referralAccount.trim()) {
        try {
          // Validate referral account is a valid public key
          new PublicKey(JUPITER_CONFIG.referralAccount);
          params.append('referralAccount', JUPITER_CONFIG.referralAccount);
          params.append('referralFee', JUPITER_CONFIG.referralFeeBps.toString());
          console.log('[JupiterService] 💰 Adding referral fee:', JUPITER_CONFIG.referralFeeBps, 'bps for account:', JUPITER_CONFIG.referralAccount);
        } catch (error) {
          console.warn('[JupiterService] ⚠️ Invalid referral account, skipping referral fees:', JUPITER_CONFIG.referralAccount);
        }
      } else {
        console.log('[JupiterService] ℹ️ No referral account configured, proceeding without referral fees');
      }
      
      const orderUrl = `${ENDPOINTS.jupiter.ultra.order}?${params.toString()}`;
      console.log('[JupiterService] 📡 Order URL:', orderUrl);
      
      const response = await fetch(orderUrl, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
      });
      
      // Get response text first for better error handling
      const responseText = await response.text();
      
      if (!response.ok) {
        console.error('[JupiterService] ❌ Ultra API Error Response:', responseText);
        
        // Parse the error response
        let errorData: any = {};
        try {
          errorData = JSON.parse(responseText);
        } catch {
          // If we can't parse, use the raw text
        }
        
        // Generate user-friendly error message
        const rawError = errorData.error || responseText;
        const userFriendlyMessage = this.getUserFriendlyError(rawError, response.status);
        
        throw new Error(userFriendlyMessage);
      }
      
      let orderData: JupiterUltraOrderResponse;
      try {
        orderData = JSON.parse(responseText);
      } catch (parseError) {
        console.error('[JupiterService] ❌ Failed to parse response:', responseText);
        throw new Error('Invalid response format from Jupiter Ultra API');
      }
      
      console.log('[JupiterService] ✅ Order received:', {
        requestId: orderData.requestId,
        swapType: orderData.swapType,
        hasTransaction: !!orderData.transaction,
        outAmount: orderData.outAmount
      });
      
      // Validate the response
      if (!orderData.requestId) {
        throw new Error('Invalid order response: missing requestId');
      }
      
      if (!orderData.outAmount || parseFloat(orderData.outAmount) <= 0) {
        throw new Error('Invalid order response: no valid output amount');
      }
      
      return orderData;
    } catch (error) {
      console.error('[JupiterService] ❌ Error getting Jupiter Ultra order:', error);
      // Re-throw with user-friendly message if it's not already processed
      if (error instanceof Error && error.message.includes('Jupiter Ultra order failed')) {
        throw error; // Already processed
      }
      throw new Error(this.getUserFriendlyError(error));
    }
  }

  /**
   * Executes a Jupiter Ultra swap order
   */
  static async executeOrder(
    signedTransaction: string,
    requestId: string
  ): Promise<JupiterUltraExecuteResponse> {
    try {
      console.log('[JupiterService] 🚀 Executing Jupiter Ultra order...');
      
      const executeRequest: JupiterUltraExecuteRequest = {
        signedTransaction,
        requestId,
      };
      
      const response = await fetch(ENDPOINTS.jupiter.ultra.execute, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': JUPITER_CONFIG.apiKey,
        },
        body: JSON.stringify(executeRequest),
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.log('[JupiterService] ❌ Execute error:', errorText);
        let errorData: any = {};
        try {
          errorData = JSON.parse(errorText);
          console.log('[JupiterService] ❌ Execute error parsed:', errorData);
        } catch {
          // If we can't parse as JSON, use the raw text
        }
        const userFriendlyMessage = this.getUserFriendlyError(errorData.error || errorText, response.status);
        throw new Error(userFriendlyMessage);
      }
      
      const executeData: JupiterUltraExecuteResponse = await response.json();
      console.log('[JupiterService] ✅ Execute response:', executeData.status);
      
      return executeData;
    } catch (error) {
      console.error('[JupiterService] ❌ Error executing Jupiter Ultra order:', error);
      throw new Error(this.getUserFriendlyError(error));
    }
  }

  /**
   * Gets a quote from Jupiter Ultra API (wrapper around getOrder)
   */
  static async getQuote(
    inputMint: string, 
    outputMint: string, 
    inputAmount: number,
    analytics?: AnalyticsService
  ): Promise<JupiterQuoteData> {
    try {
      console.log('[JupiterService] 💰 Getting Jupiter Ultra quote...');
      
      // Track quote request
      analytics?.trackQuoteRequested({
        input_token_address: inputMint,
        output_token_address: outputMint,
        input_amount: inputAmount.toString(),
        swap_provider: 'Jupiter',
      });
      
      const orderData = await this.getOrder({
        inputMint,
        outputMint,
        amount: Math.round(inputAmount).toString()
      });
      
      // Convert to legacy format for backward compatibility
      const quoteData: JupiterQuoteData = {
        outAmount: orderData.outAmount,
        requestId: orderData.requestId,
        inAmount: orderData.inAmount,
        swapType: orderData.swapType,
        routePlan: orderData.routePlan,
        slippageBps: orderData.slippageBps,
        priceImpactPct: orderData.priceImpactPct,
        // Store the full order data for later use
        _ultraOrderData: orderData,
      };
      
      // Track quote received
      analytics?.trackQuoteReceived({
        input_token_address: inputMint,
        output_token_address: outputMint,
        input_amount: inputAmount.toString(),
        output_amount: orderData.outAmount,
        swap_provider: 'Jupiter',
        swap_type: orderData.swapType,
        price_impact: orderData.priceImpactPct,
        slippage_bps: orderData.slippageBps,
        request_id: orderData.requestId,
      });
      
      console.log('[JupiterService] ✅ Quote received');
      return quoteData;
    } catch (error) {
      console.error('[JupiterService] ❌ Error getting Jupiter Ultra quote:', error);
      
      // Track quote failure
      analytics?.trackQuoteFailure({
        input_token_address: inputMint,
        output_token_address: outputMint,
        input_amount: inputAmount.toString(),
        swap_provider: 'Jupiter',
        error_message: error instanceof Error ? error.message : String(error),
      });
      
      throw error; // Let the original error bubble up since it's already user-friendly
    }
  }

  /**
   * Gets a quote for a token pair given token info objects
   */
  static async getQuoteFromTokenInfo(
    inputToken: TokenInfo,
    outputToken: TokenInfo,
    amount: string,
    swapMode: 'ExactIn' | 'ExactOut' = 'ExactIn',
  ): Promise<JupiterQuoteData | null> {
    try {
      // Validate tokens
      if (!inputToken?.address || !outputToken?.address) {
        console.error('[JupiterService] Invalid tokens for quote:', { inputToken, outputToken });
        return null;
      }
      
      // Convert input amount to integer with proper decimal handling
      const inputAmountNum = parseFloat(amount);
      if (isNaN(inputAmountNum) || inputAmountNum <= 0) {
        console.error('[JupiterService] Invalid input amount for quote:', amount);
        return null;
      }
      
      const tokenForDecimals = swapMode === 'ExactIn' ? inputToken : outputToken;

      console.log('tokenForDecimals', tokenForDecimals);

      // Calculate amount in lamports/base units
      const amountInBaseUnits = inputAmountNum * Math.pow(10, tokenForDecimals.decimals);
      
      // Check minimum amount (Jupiter Ultra might have minimum requirements)
      const minAmount = Math.pow(10, inputToken.decimals) * 0.001; // Minimum 0.001 of the token
      if (amountInBaseUnits < minAmount) {
        console.warn(`[JupiterService] Amount ${amountInBaseUnits} might be below Jupiter minimum. Minimum suggested: ${minAmount}`);
      }
      
      console.log(`[JupiterService] Converting ${inputAmountNum} ${inputToken.symbol} to ${amountInBaseUnits} base units (min: ${minAmount})`);

      const orderData = await this.getOrder({
        inputMint: inputToken.address,
        outputMint: outputToken.address,
        amount: Math.round(amountInBaseUnits).toString(),
        swapMode: swapMode,
      });

      console.log('orderData', orderData);

      // Convert to legacy format for backward compatibility
      const quoteData: JupiterQuoteData = {
        outAmount: orderData.outAmount,
        requestId: orderData.requestId,
        inAmount: orderData.inAmount,
        swapType: orderData.swapType,
        routePlan: orderData.routePlan,
        slippageBps: orderData.slippageBps,
        priceImpactPct: orderData.priceImpactPct,
        // Store the full order data for later use
        _ultraOrderData: orderData,
      };

      return quoteData;
    } catch (error) {
      console.error('[JupiterService] Error getting Jupiter Ultra quote:', error);
      return null;
    }
  }

  /**
   * Extracts output amount from a Jupiter quote
   */
  static getOutputAmount(quoteData: JupiterQuoteData): number {
    console.log('[JupiterService] 🔍 Extracting output amount from quote data');
    
    const outLamports = parseFloat(quoteData.outAmount || '0') || 0;
    console.log(`[JupiterService] 💰 Output amount: ${outLamports}`);
    
    return outLamports;
  }

  /**
   * Builds a swap transaction using Jupiter Ultra API
   * This method now returns the order data instead of building a transaction
   */
  static async buildSwapTransaction(
    quoteData: JupiterQuoteData,
    walletPublicKey: string
  ): Promise<{ orderData: JupiterUltraOrderResponse }> {
    try {
      console.log('[JupiterService] 🔨 Building swap from Ultra order data...');
      
      // If we have the full order data stored, use it
      if (quoteData._ultraOrderData) {
        console.log('[JupiterService] ✅ Using cached Ultra order data');
        return { orderData: quoteData._ultraOrderData };
      }
      
      // Otherwise, we need to get a fresh order with the taker address
      console.error('[JupiterService] ❌ No Ultra order data found in quote');
      throw new Error('Invalid quote data: missing Ultra order information');
    } catch (error) {
      console.error('[JupiterService] ❌ Error building swap transaction:', error);
      throw error;
    }
  }

  /**
   * Builds a swap transaction from token info objects using Ultra API
   */
  static async buildTransactionFromTokenInfo(
    inputToken: TokenInfo,
    outputToken: TokenInfo,
    inputAmount: string,
    walletPublicKey: PublicKey,
    connection: Connection
  ): Promise<{ transaction: Transaction | VersionedTransaction; orderData: JupiterUltraOrderResponse } | null> {
    try {
      // Validate tokens
      if (!inputToken?.address || !outputToken?.address) {
        throw new Error('Invalid tokens for swap');
      }
      
      // Convert input amount to integer with proper decimal handling
      const inputAmountNum = parseFloat(inputAmount);
      if (isNaN(inputAmountNum) || inputAmountNum <= 0) {
        throw new Error('Invalid input amount');
      }
      
      // Calculate amount in base units (lamports)
      const amountInBaseUnits = inputAmountNum * Math.pow(10, inputToken.decimals);
      console.log(`[JupiterService] Converting ${inputAmountNum} ${inputToken.symbol} to ${amountInBaseUnits} base units`);
      
      // Get order from Ultra API with taker address
      const orderData = await this.getOrder({
        inputMint: inputToken.address,
        outputMint: outputToken.address,
        amount: Math.round(amountInBaseUnits).toString(),
        taker: walletPublicKey.toString()
      });
      
      if (!orderData.transaction) {
        throw new Error('No transaction in Ultra order response');
      }
      
      // Create a transaction from the base64 response
      const txBuffer = Buffer.from(orderData.transaction, 'base64');
      
      // Try to deserialize as a VersionedTransaction first
      try {
        console.log('[JupiterService] Attempting to deserialize as VersionedTransaction');
        const versionedTx = VersionedTransaction.deserialize(new Uint8Array(txBuffer));
        console.log('[JupiterService] Successfully deserialized as VersionedTransaction');
        return { transaction: versionedTx, orderData };
      } catch (e) {
        // If VersionedTransaction fails, try as regular Transaction
        console.log('[JupiterService] Not a VersionedTransaction, trying as regular Transaction');
        const transaction = Transaction.from(new Uint8Array(txBuffer));
        
        // Ensure the fee payer is set
        transaction.feePayer = walletPublicKey;
        
        // Get a fresh blockhash for the transaction
        const { blockhash } = await connection.getLatestBlockhash('finalized');
        transaction.recentBlockhash = blockhash;
        
        console.log('[JupiterService] Successfully built Transaction with', transaction.instructions.length, 'instructions');
        return { transaction, orderData };
      }
    } catch (error) {
      console.error('[JupiterService] Error building swap transaction:', error);
      return null;
    }
  }

  /**
   * Executes a token swap using Jupiter Ultra API with Privy signTransaction and Jupiter Ultra execute endpoint
   * 
   * NEW FLOW (Updated):
   * 1. Get order from Jupiter Ultra API (includes transaction to sign)
   * 2. Handle RFQ swaps directly (gasless, no signing needed)
   * 3. For aggregator swaps:
   *    a. Deserialize the transaction from Jupiter Ultra
   *    b. Sign transaction using Privy's embedded wallet provider.request method
   *    c. Convert signed transaction to base64
   *    d. Send signed transaction to Jupiter Ultra execute endpoint
   *    e. Return the execution result with signature
   * 
   * This replaces the old flow of signing + sending transactions directly to the network.
   * Now Jupiter Ultra handles the network submission after we provide the signed transaction.
   */
  static async executeSwap(
    inputToken: TokenInfo,
    outputToken: TokenInfo,
    inputAmount: string,
    walletPublicKey: PublicKey,
    signTransaction: (transaction: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>,
    callbacks?: SwapCallback,
    analytics?: AnalyticsService,
    outputUsdValue?: number // Optional USD value from swap screen
  ): Promise<JupiterSwapResponse> {
    try {
      console.log('[JupiterService] 🚀 Starting Jupiter Ultra swap execution with Privy signTransaction');
      console.log(`[JupiterService] Input: ${inputAmount} ${inputToken.symbol} -> Output: ${outputToken.symbol}`);
      
      // ✅ ENHANCED: Log token details for debugging
      console.log('[JupiterService] 🔍 Token details:', {
        inputToken: {
          symbol: inputToken.symbol,
          address: inputToken.address,
          decimals: inputToken.decimals
        },
        outputToken: {
          symbol: outputToken.symbol,
          address: outputToken.address,
          decimals: outputToken.decimals
        },
        inputAmount,
        inputAmountType: typeof inputAmount
      });
      
      // Track swap execution start
      analytics?.trackSwapStarted({
        input_token_symbol: inputToken.symbol,
        input_token_address: inputToken.address,
        output_token_symbol: outputToken.symbol,
        output_token_address: outputToken.address,
        input_amount: inputAmount,
        swap_provider: 'Jupiter',
      });
      
      // Status update helper
      const updateStatus = (status: string) => {
        console.log(`[JupiterService] Status: ${status}`);
        callbacks?.statusCallback?.(status);
      };
      
      // Convert to base units
      const inputLamports = this.toBaseUnits(inputAmount, inputToken.decimals);
      console.log(`[JupiterService] 💼 Input amount: ${inputAmount} ${inputToken.symbol} = ${inputLamports} lamports`);
      
      // Get RPC connection
      const rpcUrl = HELIUS_STAKED_URL || ENDPOINTS.helius || clusterApiUrl(CLUSTER as Cluster);
      console.log('[JupiterService] Using RPC URL:', rpcUrl);
      const connection = new Connection(rpcUrl, 'confirmed');
      
      // Get order from Jupiter Ultra API WITH taker to get the transaction
      updateStatus('Getting swap order...');
      const orderData = await this.getOrder({
        inputMint: inputToken.address,
        outputMint: outputToken.address,
        amount: Math.round(inputLamports).toString(),
        taker: walletPublicKey.toString() // Always include taker for execution
      });
      
      console.log(`[JupiterService] 📊 Order received:`, {
        requestId: orderData.requestId,
        swapType: orderData.swapType,
        outAmount: orderData.outAmount,
        outAmountType: typeof orderData.outAmount,
        hasTransaction: !!orderData.transaction,
        gasless: orderData.gasless
      });

      // Handle RFQ swaps (which have transaction: null)
      if (orderData.swapType === 'rfq' && !orderData.transaction) {
        console.log('[JupiterService] 🤝 Processing RFQ swap (gasless)');
        updateStatus('Processing RFQ swap...');
        
        // For RFQ swaps, we execute directly without signing a transaction
        const executeResponse = await this.executeOrder('', orderData.requestId);
        
        if (executeResponse.status === 'Success' && executeResponse.signature) {
          // ✅ ENHANCED: Process and validate output amount for RFQ swaps
          const rawOutputAmount = parseFloat(orderData.outAmount);
          console.log('[JupiterService] 🔍 RFQ swap output amount processing:', {
            rawOutAmount: orderData.outAmount,
            parsedOutputAmount: rawOutputAmount,
            outputTokenDecimals: outputToken.decimals
          });
          
          // Track successful RFQ swap
          analytics?.trackSwapSuccess({
            input_token_symbol: inputToken.symbol,
            input_token_address: inputToken.address,
            output_token_symbol: outputToken.symbol,
            output_token_address: outputToken.address,
            input_amount: inputAmount,
            output_amount: orderData.outAmount,
            swap_provider: 'Jupiter',
            swap_type: 'rfq',
            transaction_signature: executeResponse.signature,
            request_id: orderData.requestId,
          });
          
          TransactionService.showSuccess(executeResponse.signature, 'swap');
          updateStatus('RFQ swap successful!');

          // ✅ IMPROVED: Process first swap for referral rewards using Jupiter Ultra data (async, non-blocking)
          const processReferralAsync = async () => {
            try {
              // Only process referral if we have a valid signature
              if (executeResponse.signature) {
                this.processFirstSwapReferralWithSwapData(
                  walletPublicKey.toString(),
                  orderData,
                  inputToken,
                  outputToken,
                  inputAmount,
                  executeResponse.signature
                );
              }
            } catch (error) {
              console.error('[JupiterService] Error in async referral processing:', error);
              // Don't throw - this shouldn't block the swap success
            }
          };
          
          // Start async processing but don't await it
          processReferralAsync();
          
          return {
            success: true,
            signature: executeResponse.signature,
            inputAmount: inputLamports,
            outputAmount: rawOutputAmount // Return raw amount for processing by caller
          };
        } else {
          // Track RFQ swap failure
          analytics?.trackSwapFailure({
            input_token_symbol: inputToken.symbol,
            input_token_address: inputToken.address,
            output_token_symbol: outputToken.symbol,
            output_token_address: outputToken.address,
            input_amount: inputAmount,
            swap_provider: 'Jupiter',
            swap_type: 'rfq',
            error_message: executeResponse.error || 'Unknown error',
            request_id: orderData.requestId,
          });
          
          throw new Error(`RFQ swap failed: ${executeResponse.error || 'Unknown error'}`);
        }
      }

      // Handle aggregator swaps (require transaction signing)
      if (!orderData.transaction) {
        throw new Error('No transaction in Ultra order response for aggregator swap');
      }

      console.log('[JupiterService] 🔄 Processing aggregator swap using Privy signTransaction + Jupiter Ultra execute');
      updateStatus('Preparing transaction for signing...');

      // Deserialize the transaction from Ultra API
      const txBuffer = Buffer.from(orderData.transaction, 'base64');
      let transaction: Transaction | VersionedTransaction;
      
      try {
        transaction = VersionedTransaction.deserialize(new Uint8Array(txBuffer));
        console.log('[JupiterService] Deserialized as VersionedTransaction');
      } catch {
        transaction = Transaction.from(new Uint8Array(txBuffer));
        console.log('[JupiterService] Deserialized as legacy Transaction');
        
        // Ensure feePayer is set for legacy transactions
        if (!transaction.feePayer) {
          transaction.feePayer = walletPublicKey;
        }
      }

      // Sign the transaction using Privy's signTransaction
      updateStatus('Please approve the swap transaction...');
      
      try {
        console.log('[JupiterService] ✍️ Signing transaction with Privy signTransaction');
        
        const signedTransaction = await signTransaction(transaction);

        console.log({
          signedTransaction: Buffer.from(signedTransaction.serialize()).toString('base64')
        })
        
        
        console.log('[JupiterService] ✅ Transaction signed successfully');
        
        // Track transaction signed
        analytics?.trackSwapSigned({
          input_token_symbol: inputToken.symbol,
          input_token_address: inputToken.address,
          output_token_symbol: outputToken.symbol,
          output_token_address: outputToken.address,
          input_amount: inputAmount,
          swap_provider: 'Jupiter',
          swap_type: orderData.swapType,
          request_id: orderData.requestId,
        });
        
        // Convert signed transaction to base64 for Jupiter Ultra execute endpoint
        let signedTransactionBase64: string;
        
        if (signedTransaction instanceof VersionedTransaction) {
          signedTransactionBase64 = Buffer.from(signedTransaction.serialize()).toString('base64');
        } else {
          signedTransactionBase64 = Buffer.from(signedTransaction.serialize()).toString('base64');
        }
        
        console.log('[JupiterService] 📡 Sending signed transaction to Jupiter Ultra execute endpoint');
        updateStatus('Executing swap...');
        
        // Execute the swap using Jupiter Ultra execute endpoint
        const executeResponse = await this.executeOrder(signedTransactionBase64, orderData.requestId);
        
        // Handle expired orders by retrying once
        if (executeResponse.code === -1 && executeResponse.error?.includes('expired')) {
          console.log('[JupiterService] ⚠️ Order expired, attempting to get fresh order and retry...');
          updateStatus('Order expired, retrying...');
          
          try {
            // Get a fresh order
            const freshOrderData = await this.getOrder({
              inputMint: inputToken.address,
              outputMint: outputToken.address,
              amount: Math.round(inputLamports).toString(),
              taker: walletPublicKey.toString()
            });
            
            if (freshOrderData.transaction) {
              // Deserialize and sign the fresh transaction
              const freshTxBuffer = Buffer.from(freshOrderData.transaction, 'base64');
              let freshTransaction: Transaction | VersionedTransaction;
              
              try {
                freshTransaction = VersionedTransaction.deserialize(new Uint8Array(freshTxBuffer));
              } catch {
                freshTransaction = Transaction.from(new Uint8Array(freshTxBuffer));
                if (!freshTransaction.feePayer) {
                  freshTransaction.feePayer = walletPublicKey;
                }
              }
              
              updateStatus('Signing fresh transaction...');
              const freshSignedTransaction = await signTransaction(freshTransaction);
              
              const freshSignedTransactionBase64 = Buffer.from(freshSignedTransaction.serialize()).toString('base64');
              
              updateStatus('Executing fresh swap...');
              const freshExecuteResponse = await this.executeOrder(freshSignedTransactionBase64, freshOrderData.requestId);
              
              if (freshExecuteResponse.status === 'Success' && freshExecuteResponse.signature) {
                console.log('[JupiterService] ✅ Fresh order executed successfully!');
                
                // Use fresh order data for success path
                const rawOutputAmount = parseFloat(freshOrderData.outAmount);
                
                                 // Track successful retry
                 analytics?.trackSwapSuccess({
                   input_token_symbol: inputToken.symbol,
                   input_token_address: inputToken.address,
                   output_token_symbol: outputToken.symbol,
                   output_token_address: outputToken.address,
                   input_amount: inputAmount,
                   output_amount: freshOrderData.outAmount,
                   swap_provider: 'Jupiter',
                   swap_type: 'aggregator',
                   transaction_signature: freshExecuteResponse.signature,
                   request_id: freshOrderData.requestId,
                 });
                
                TransactionService.showSuccess(freshExecuteResponse.signature, 'swap');
                updateStatus('Swap successful!');

                // Process referral with fresh order data
                const processReferralAsync = async () => {
                  try {
                    if (freshExecuteResponse.signature) {
                      this.processFirstSwapReferralWithSwapData(
                        walletPublicKey.toString(),
                        freshOrderData,
                        inputToken,
                        outputToken,
                        inputAmount,
                        freshExecuteResponse.signature
                      );
                    }
                  } catch (error) {
                    console.error('[JupiterService] Error in async referral processing:', error);
                  }
                };
                
                processReferralAsync();

                return {
                  success: true,
                  signature: freshExecuteResponse.signature,
                  inputAmount: inputLamports,
                  outputAmount: rawOutputAmount
                };
              }
            }
          } catch (retryError) {
            console.warn('[JupiterService] ⚠️ Retry failed:', retryError);
            // Continue to original error handling
          }
        }
        
        if (executeResponse.status === 'Success' && executeResponse.signature) {
          console.log('[JupiterService] ✅ Swap executed successfully! Signature:', executeResponse.signature);
          
          // ✅ ENHANCED: Process and validate output amount for aggregator swaps
          const rawOutputAmount = parseFloat(orderData.outAmount);
          console.log('[JupiterService] 🔍 Aggregator swap output amount processing:', {
            rawOutAmount: orderData.outAmount,
            parsedOutputAmount: rawOutputAmount,
            outputTokenDecimals: outputToken.decimals
          });
          
          // Track successful aggregator swap
          analytics?.trackSwapSuccess({
            input_token_symbol: inputToken.symbol,
            input_token_address: inputToken.address,
            output_token_symbol: outputToken.symbol,
            output_token_address: outputToken.address,
            input_amount: inputAmount,
            output_amount: orderData.outAmount,
            swap_provider: 'Jupiter',
            swap_type: 'aggregator',
            transaction_signature: executeResponse.signature,
            request_id: orderData.requestId,
            price_impact: orderData.priceImpactPct,
            slippage_bps: orderData.slippageBps,
          });
          
          // Show success notification
          TransactionService.showSuccess(executeResponse.signature, 'swap');
          updateStatus('Swap successful!');

          // ✅ IMPROVED: Process first swap for referral rewards using Jupiter Ultra data (async, non-blocking)
          const processReferralAsync = async () => {
            try {
              // Only process referral if we have a valid signature
              if (executeResponse.signature) {
                this.processFirstSwapReferralWithSwapData(
                  walletPublicKey.toString(),
                  orderData,
                  inputToken,
                  outputToken,
                  inputAmount,
                  executeResponse.signature
                );
              }
            } catch (error) {
              console.error('[JupiterService] Error in async referral processing:', error);
              // Don't throw - this shouldn't block the swap success
            }
          };
          
          // Start async processing but don't await it
          processReferralAsync();

          // Return swap result
          return {
            success: true,
            signature: executeResponse.signature,
            inputAmount: inputLamports,
            outputAmount: rawOutputAmount // Return raw amount for processing by caller
          };
        } else {
          // Track aggregator swap failure
          analytics?.trackSwapFailure({
            input_token_symbol: inputToken.symbol,
            input_token_address: inputToken.address,
            output_token_symbol: outputToken.symbol,
            output_token_address: outputToken.address,
            input_amount: inputAmount,
            swap_provider: 'Jupiter',
            swap_type: 'aggregator',
            error_message: executeResponse.error || 'Unknown error',
            request_id: orderData.requestId,
          });
          
          throw new Error(`Swap execution failed: ${executeResponse.error || 'Unknown error'} (Code: ${executeResponse.code})`);
        }
        
      } catch (executeError) {
        console.error('[JupiterService] Error during transaction signing or execution:', executeError);
        throw new Error(this.getUserFriendlyError(executeError));
      }
      
    } catch (err) {
      console.error('[JupiterService] Jupiter Ultra trade error:', err);
      
      // Show error notification with user-friendly message
      const friendlyError = this.getUserFriendlyError(err);
      
      // Track general swap failure
      analytics?.trackSwapFailure({
        input_token_symbol: inputToken.symbol,
        input_token_address: inputToken.address,
        output_token_symbol: outputToken.symbol,
        output_token_address: outputToken.address,
        input_amount: inputAmount,
        swap_provider: 'Jupiter',
        error_message: friendlyError,
      });
      
      TransactionService.showError(friendlyError);
      
      return {
        success: false,
        error: friendlyError,
        inputAmount: 0,
        outputAmount: 0
      };
    }
  }

  /**
   * Converts a decimal amount to base units (e.g., SOL -> lamports)
   */
  static toBaseUnits(amount: string, decimals: number): number {
    const val = parseFloat(amount);
    if (isNaN(val)) return 0;
    return val * Math.pow(10, decimals);
  }

  /**
   * Calculate USD value from Jupiter Ultra swap data (more reliable than external price APIs)
   */
  private static calculateUsdValueFromSwapData(
    orderData: JupiterUltraOrderResponse,
    inputToken: TokenInfo,
    outputToken: TokenInfo,
    inputAmount: string
  ): number {
    try {
      // Convert amounts to decimals
      const inputAmountDecimal = parseFloat(orderData.inAmount) / Math.pow(10, inputToken.decimals);
      const outputAmountDecimal = parseFloat(orderData.outAmount) / Math.pow(10, outputToken.decimals);
      
      console.log(`[JupiterService] Swap data: ${inputAmountDecimal} ${inputToken.symbol} → ${outputAmountDecimal} ${outputToken.symbol}`);
      
      // Method 1: If output token is USDC/USDT, use 1:1 USD parity
      const stablecoins = ['USDC', 'USDT', 'BUSD', 'FDUSD'];
      if (stablecoins.includes(outputToken.symbol.toUpperCase())) {
        const usdValue = outputAmountDecimal * 1.0;
        console.log(`[JupiterService] Using stablecoin parity: ${outputAmountDecimal} ${outputToken.symbol} = $${usdValue}`);
        return usdValue;
      }
      
      // Method 2: If input token is USDC/USDT, use input USD value
      if (stablecoins.includes(inputToken.symbol.toUpperCase())) {
        const usdValue = inputAmountDecimal * 1.0;
        console.log(`[JupiterService] Using input stablecoin value: ${inputAmountDecimal} ${inputToken.symbol} = $${usdValue}`);
        return usdValue;
      }
      
      // Method 3: For SOL swaps, use conservative estimate
      if (inputToken.symbol.toUpperCase() === 'SOL') {
        // Use a conservative SOL price estimate (can be updated)
        const conservativeSolPrice = 150;
        const usdValue = inputAmountDecimal * conservativeSolPrice;
        console.log(`[JupiterService] Using SOL conservative estimate: ${inputAmountDecimal} SOL × $${conservativeSolPrice} = $${usdValue}`);
        return usdValue;
      }
      
      // Method 4: Fallback - use output amount with minimal USD estimate
      const fallbackUsdValue = Math.max(outputAmountDecimal * 0.1, 1.0);
      console.log(`[JupiterService] Using fallback estimate: $${fallbackUsdValue}`);
      return fallbackUsdValue;
      
    } catch (error) {
      console.error('[JupiterService] Error calculating USD value from swap data:', error);
      return 1.0; // Minimal fallback to allow referral processing
    }
  }

  /**
   * Calculate USD value of output amount for referral tracking (legacy method with external price APIs)
   * @deprecated Use calculateUsdValueFromSwapData instead for better reliability
   */
  private static async calculateOutputUsdValue(outputTokenAmount: number, outputToken: TokenInfo): Promise<number> {
    try {
      const outputTokenPrice = await this.getTokenPrice(outputToken);
      const usdValue = outputTokenAmount * outputTokenPrice;
      console.log(`[JupiterService] Calculated USD value: ${outputTokenAmount} ${outputToken.symbol} × $${outputTokenPrice} = $${usdValue}`);
      
      // If external price fetch fails, provide fallback
      if (usdValue === 0 || outputTokenPrice === 0) {
        console.log(`[JupiterService] External price fetch failed, using fallback`);
        
        // For USDC, assume 1:1 parity
        if (outputToken.symbol.toUpperCase() === 'USDC') {
          return outputTokenAmount * 1.0;
        }
        
        // For other tokens, provide minimal estimate
        return Math.max(outputTokenAmount * 0.1, 1.0);
      }
      
      return usdValue;
    } catch (error) {
      console.error('[JupiterService] Error calculating output USD value:', error);
      
      // Fallback based on token type
      if (outputToken.symbol.toUpperCase() === 'USDC') {
        return outputTokenAmount * 1.0;
      }
      return Math.max(outputTokenAmount * 0.1, 1.0);
    }
  }

  /**
   * Gets the token price in USD from Jupiter API
   */
  static async getTokenPrice(token: TokenInfo): Promise<number> {
    try {
      if (!token || !token.address) return 0;
      
      const url = `${ENDPOINTS.jupiter.price}?ids=${token.address}`;
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch price: ${response.status} ${response.statusText}`);
      }
      
      const data = await response.json();
      return data?.data?.[token.address]?.price || 0;
    } catch (error) {
      console.error('[JupiterService] Error fetching token price:', error);
      return 0;
    }
  }
  
  /**
   * Gets available tokens for swapping via Jupiter
   */
  static async getTokens(): Promise<TokenInfo[]> {
    try {
      const response = await fetch(ENDPOINTS.jupiter.tokens);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch tokens: ${response.status} ${response.statusText}`);
      }
      
      const data: JupiterToken[] = await response.json();
      
      // Map to TokenInfo type, ensuring all required properties are present
      return data.map(token => ({
        address: token.address,
        decimals: token.decimals,
        name: token.name,
        symbol: token.symbol,
        logoURI: token.logoURI || '', // Convert undefined to empty string to satisfy type
        tags: token.tags || []
      }));
    } catch (error) {
      console.error('[JupiterService] Error fetching tokens:', error);
      return [];
    }
  }

  /**
   * Test method to verify Ultra API integration
   * This can be used for debugging and ensuring the API is working correctly
   */
  static async testUltraAPIConnection(): Promise<boolean> {
    try {
      console.log('[JupiterService] 🧪 Testing Ultra API connection...');
      
      // Test with a simple SOL -> USDC quote (no taker = quote only)
      const testOrder = await this.getOrder({
        inputMint: 'So11111111111111111111111111111111111111112', // SOL
        outputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
        amount: '10000000', // 0.01 SOL (larger amount for better testing)
        // No taker for test - just get quote
      });
      
      console.log('[JupiterService] ✅ Ultra API test successful');
      console.log('[JupiterService] 📊 Test result:', {
        requestId: testOrder.requestId,
        swapType: testOrder.swapType,
        outAmount: testOrder.outAmount,
        hasTransaction: !!testOrder.transaction,
        gasless: testOrder.gasless
      });
      
      return true;
    } catch (error) {
      console.error('[JupiterService] ❌ Ultra API test failed:', error);
      return false;
    }
  }


  /**
   * Gets current configuration information
   */
  static getConfig() {
    return {
      referralAccount: JUPITER_CONFIG.referralAccount,
      referralFeeBps: JUPITER_CONFIG.referralFeeBps,
      referralFeePercent: JUPITER_CONFIG.referralFeeBps / 100,
      endpoints: {
        order: ENDPOINTS.jupiter.ultra.order,
        execute: ENDPOINTS.jupiter.ultra.execute,
      }
    };
  }

  /**
   * Process first swap for referral rewards using Jupiter Ultra swap data (async, non-blocking)
   * This runs in the background and doesn't affect the swap flow
   */
  private static async processFirstSwapReferralWithSwapData(
    userId: string,
    orderData: JupiterUltraOrderResponse,
    inputToken: TokenInfo,
    outputToken: TokenInfo,
    inputAmount: string,
    transactionHash: string
  ): Promise<void> {
    try {
      // Calculate USD value using Jupiter Ultra's internal swap data
      const swapUsdValue = this.calculateUsdValueFromSwapData(orderData, inputToken, outputToken, inputAmount);
      
      console.log('[JupiterService] Processing first swap referral for user:', userId, 'USD value:', swapUsdValue);
      
      // Skip if USD value is too small
      if (swapUsdValue < 0.01) {
        console.log('[JupiterService] ⚠️ Skipping referral processing: USD value too small');
        return;
      }
      
      // Call referral service asynchronously (don't await)
      referralService.processFirstSwap(userId, swapUsdValue, transactionHash)
        .then(result => {
          if (result.success) {
            console.log('[JupiterService] ✅ First swap referral processed successfully:', result.message);
          } else {
            console.log('[JupiterService] ℹ️ First swap referral processing:', result.message);
          }
        })
        .catch(error => {
          console.warn('[JupiterService] ⚠️ First swap referral processing failed:', error);
          // Don't throw - this is non-critical and shouldn't affect the swap
        });
    } catch (error) {
      console.warn('[JupiterService] ⚠️ Error initiating first swap referral processing:', error);
      // Don't throw - this is non-critical and shouldn't affect the swap
    }
  }

  /**
   * Process first swap for referral rewards (async, non-blocking)
   * @deprecated Use processFirstSwapReferralWithSwapData for better reliability
   * This runs in the background and doesn't affect the swap flow
   */
  private static async processFirstSwapReferral(
    userId: string,
    swapVolume: number,
    transactionHash: string
  ): Promise<void> {
    try {
      console.log('[JupiterService] Processing first swap referral for user:', userId);
      
      // Skip if USD value is too small
      if (swapVolume < 0.01) {
        console.log('[JupiterService] ⚠️ Skipping referral processing: USD value too small');
        return;
      }
      
      // Call referral service asynchronously (don't await)
      referralService.processFirstSwap(userId, swapVolume, transactionHash)
        .then(result => {
          if (result.success) {
            console.log('[JupiterService] ✅ First swap referral processed successfully:', result.message);
          } else {
            console.log('[JupiterService] ℹ️ First swap referral processing:', result.message);
          }
        })
        .catch(error => {
          console.warn('[JupiterService] ⚠️ First swap referral processing failed:', error);
          // Don't throw - this is non-critical and shouldn't affect the swap
        });
    } catch (error) {
      console.warn('[JupiterService] ⚠️ Error initiating first swap referral processing:', error);
      // Don't throw - this is non-critical and shouldn't affect the swap
    }
  }
} 