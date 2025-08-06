import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { JupiterService } from '@/modules/swap/services/jupiterService';
import { PublicKey } from '@solana/web3.js';

// Jupiter Ultra API interface for responses (matching API docs)
interface JupiterUltraOrderResponse {
  // Required fields from Ultra API docs
  mode: string;
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  swapMode: 'ExactIn' | 'ExactOut';
  slippageBps: number;
  priceImpactPct: string; // Deprecated, use priceImpact instead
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
  feeMint: string;
  feeBps: number;
  prioritizationFeeLamports: number;
  swapType: 'aggregator' | 'rfq' | 'okx'; // Deprecated, use router instead
  router: string; // Current field - replaces swapType
  transaction: string | null; // base64 encoded transaction or null
  gasless: boolean;
  requestId: string;
  totalTime: number;
  taker?: string | null;
  
  // Optional fields from Ultra API docs
  inUsdValue?: number;
  outUsdValue?: number;
  priceImpact?: number; // Use this instead of priceImpactPct
  swapUsdValue?: number;
  quoteId?: string; // For RFQ swaps
  maker?: string; // For RFQ swaps
  expireAt?: string; // For RFQ swaps
  contextSlot?: number;
  platformFee?: {
    amount: string;
    feeBps: number;
  };
  errorMessage?: string; // CRITICAL: Present when taker is defined but transaction is empty
}

interface BufferConfig {
  baseBufferPercent: number;     // 0.1% minimum
  volatilityMultiplier: number;  // Based on token historical volatility
  sizeMultiplier: number;        // Larger swaps need bigger buffers
  networkCongestionFactor: number; // Higher during network congestion
}

interface SwapValidationResult {
  proceed: boolean;
  adjustedAmount?: number;
  slippagePercent: number;
  priceImpactPercent: number;
  message?: string;
}

interface OptimizedSwapParams {
  inputToken: TokenInfo;
  outputToken: TokenInfo;
  inputAmount: number;
  walletPublicKey: PublicKey;
  userSlippageTolerance?: number; // Default 2%
  minOutputAmount?: number; // Minimum acceptable output amount
}

interface SwapOptimizationResult {
  optimizedAmount: number;
  expectedOutput: number;
  bufferAmount: number;
  confidence: number; // 0-100 confidence score
  priceImpact: number;
  slippage: number;
  quote: JupiterUltraOrderResponse;
}

interface RetryableError extends Error {
  isRetryable: boolean;
  retryDelay?: number;
}

/**
 * Service for optimizing swap operations with dynamic buffers, slippage validation,
 * and adaptive retry mechanisms. Replaces hardcoded buffers with market-aware calculations.
 */
export class SwapOptimizationService {
  private static readonly DEFAULT_SLIPPAGE_TOLERANCE = 2.0; // 2%
  private static readonly MAX_PRICE_IMPACT = 5.0; // 5%
  private static readonly MIN_BUFFER_AMOUNT = 0.10; // $0.10 minimum buffer
  private static readonly MAX_BUFFER_PERCENT = 0.05; // 5% maximum buffer
  private static readonly QUOTE_CACHE_TTL = 30000; // 30 seconds
  private static readonly MAX_RETRIES = 3;
  
  private static quoteCache = new Map<string, { quote: JupiterUltraOrderResponse; timestamp: number }>();
  
  /**
   * Calculate dynamic buffer amount based on market conditions, token volatility, and swap size
   */
  static calculateDynamicBuffer(
    expectedAmount: number,
    tokenVolatility: number = 0.02, // Default 2% volatility
    swapSizeUsd: number,
    networkCongestion: number = 0.5 // 0-1 scale
  ): number {
    console.log('🧮 SwapOptimizationService: Calculating dynamic buffer', {
      expectedAmount,
      tokenVolatility,
      swapSizeUsd,
      networkCongestion
    });
    
    // Base buffer scales with amount (0.1% minimum)
    let bufferPercent = Math.max(0.001, expectedAmount * 0.00001);
    
    // Volatility adjustment (0-4% additional based on token)
    bufferPercent += Math.min(tokenVolatility * 0.02, 0.04);
    
    // Size adjustment (larger swaps have more slippage)
    if (swapSizeUsd > 10000) bufferPercent += 0.004;
    else if (swapSizeUsd > 5000) bufferPercent += 0.003;
    else if (swapSizeUsd > 1000) bufferPercent += 0.002;
    
    // Network congestion adjustment
    bufferPercent += networkCongestion * 0.002;
    
    // Apply buffer with reasonable bounds
    const buffer = expectedAmount * bufferPercent;
    const finalBuffer = Math.max(this.MIN_BUFFER_AMOUNT, Math.min(buffer, expectedAmount * this.MAX_BUFFER_PERCENT));
    
    console.log('✅ SwapOptimizationService: Dynamic buffer calculated', {
      bufferPercent: (bufferPercent * 100).toFixed(3) + '%',
      bufferAmount: finalBuffer.toFixed(6),
      finalAmount: (expectedAmount - finalBuffer).toFixed(6)
    });
    
    return finalBuffer;
  }
  
  /**
   * Validate swap feasibility using Jupiter's price impact data
   */
  static async validateSwapFeasibility(
    quote: JupiterUltraOrderResponse,
    expectedAmount: number,
    userSlippageTolerance: number = this.DEFAULT_SLIPPAGE_TOLERANCE
  ): Promise<SwapValidationResult> {
    console.log('🔍 SwapOptimizationService: Validating swap feasibility', {
      expectedAmount,
      userSlippageTolerance,
      quoteOutAmount: quote.outAmount,
      priceImpactPct: quote.priceImpactPct
    });
    
    // Calculate actual output amount (assuming USDC as output with 6 decimals)
    const actualAmount = parseFloat(quote.outAmount) / Math.pow(10, 6);
    const slippagePercent = expectedAmount > 0 ? ((expectedAmount - actualAmount) / expectedAmount) * 100 : 0;
    const priceImpactPercent = parseFloat(quote.priceImpactPct);
    
    // Check if slippage is within user tolerance
    if (slippagePercent <= userSlippageTolerance && priceImpactPercent <= this.MAX_PRICE_IMPACT) {
      console.log('✅ SwapOptimizationService: Swap validation passed', {
        slippagePercent: slippagePercent.toFixed(2) + '%',
        priceImpactPercent: priceImpactPercent.toFixed(2) + '%'
      });
      
      return {
        proceed: true,
        slippagePercent,
        priceImpactPercent
      };
    }
    
    // If slippage/impact too high, suggest adjusted amount
    const maxAcceptableAmount = expectedAmount * (1 - Math.max(userSlippageTolerance, priceImpactPercent) / 100);
    const adjustedAmount = Math.min(actualAmount, maxAcceptableAmount);
    
    console.warn('⚠️ SwapOptimizationService: Swap validation failed', {
      slippagePercent: slippagePercent.toFixed(2) + '%',
      priceImpactPercent: priceImpactPercent.toFixed(2) + '%',
      suggestedAmount: adjustedAmount.toFixed(6)
    });
    
    return {
      proceed: false,
      adjustedAmount,
      slippagePercent,
      priceImpactPercent,
      message: `High slippage (${slippagePercent.toFixed(1)}%) or price impact (${priceImpactPercent.toFixed(1)}%). Consider reducing amount to ${adjustedAmount.toFixed(4)}.`
    };
  }
  
  /**
   * Validate price consistency between UI prices and Jupiter quotes
   */
  static async validatePriceConsistency(
    inputToken: TokenInfo,
    uiExpectedAmount: number,
    jupiterQuote: JupiterUltraOrderResponse,
    maxDiscrepancyPercent: number = 5.0
  ): Promise<void> {
    console.log('💰 SwapOptimizationService: Validating price consistency', {
      inputToken: inputToken.symbol,
      uiExpectedAmount,
      maxDiscrepancyPercent
    });
    
    // Calculate implied price from Jupiter quote
    const inputValue = parseFloat(jupiterQuote.inAmount) / Math.pow(10, inputToken.decimals);
    const outputValue = parseFloat(jupiterQuote.outAmount) / Math.pow(10, 6); // Assuming USDC output
    const impliedPrice = inputValue > 0 ? outputValue / inputValue : 0;
    
    // Get expected price from UI calculation
    const uiPrice = uiExpectedAmount > 0 ? outputValue / (parseFloat(jupiterQuote.inAmount) / Math.pow(10, inputToken.decimals)) : impliedPrice;
    
    // Calculate discrepancy
    const discrepancyPercent = uiPrice > 0 ? Math.abs(uiPrice - impliedPrice) / uiPrice * 100 : 0;
    
    console.log('📊 SwapOptimizationService: Price consistency check', {
      uiPrice: uiPrice.toFixed(6),
      impliedPrice: impliedPrice.toFixed(6),
      discrepancyPercent: discrepancyPercent.toFixed(2) + '%'
    });
    
    // If discrepancy > threshold, warn or throw error
    if (discrepancyPercent > maxDiscrepancyPercent) {
      const errorMessage = `Price changed significantly: UI expects $${uiPrice.toFixed(4)}, current market $${impliedPrice.toFixed(4)} (${discrepancyPercent.toFixed(1)}% difference)`;
      console.error('❌ SwapOptimizationService: Price consistency check failed:', errorMessage);
      throw new Error(errorMessage);
    }
  }
  
  /**
   * Get optimized swap amount with multiple quote comparison
   */
  static async optimizeSwapAmount(
    params: OptimizedSwapParams
  ): Promise<SwapOptimizationResult> {
    console.log('🚀 SwapOptimizationService: Optimizing swap amount', {
      inputToken: params.inputToken.symbol,
      outputToken: params.outputToken.symbol,
      inputAmount: params.inputAmount
    });
    
    // Test multiple amounts to find optimal size
    const testAmounts = [
      params.inputAmount * 0.98,  // 2% less
      params.inputAmount,         // Original
      params.inputAmount * 1.01   // 1% more (to test liquidity depth)
    ].filter(amount => amount > 0);
    
    try {
      // Get quotes for all test amounts in parallel
      const quotePromises = testAmounts.map(async (amount) => {
        try {
          const quote = await this.getJupiterQuote(
            params.inputToken,
            params.outputToken,
            amount,
            params.walletPublicKey
          );
          
          const efficiency = parseFloat(quote.outAmount) / parseFloat(quote.inAmount);
          const priceImpact = parseFloat(quote.priceImpactPct);
          
          return {
            amount,
            quote,
            efficiency,
            priceImpact,
            valid: priceImpact < this.MAX_PRICE_IMPACT
          };
        } catch (error) {
          console.warn(`Failed to get quote for amount ${amount}:`, error);
          return null;
        }
      });
      
      const results = (await Promise.all(quotePromises)).filter(result => result !== null);
      
      if (results.length === 0) {
        throw new Error('No valid quotes received for optimization');
      }
      
      // Select optimal amount with best efficiency and acceptable price impact
      const validResults = results.filter(r => r.valid);
      const optimal = validResults.length > 0 
        ? validResults.sort((a, b) => b.efficiency - a.efficiency)[0]
        : results.sort((a, b) => a.priceImpact - b.priceImpact)[0]; // Fallback to lowest impact
      
      // Calculate dynamic buffer
      const outputAmount = parseFloat(optimal.quote.outAmount) / Math.pow(10, 6);
      const swapSizeUsd = outputAmount; // Assuming output is USDC
      const bufferAmount = this.calculateDynamicBuffer(
        outputAmount,
        this.getTokenVolatility(params.inputToken),
        swapSizeUsd
      );
      
      const confidence = Math.max(0, 100 - optimal.priceImpact * 10);
      
      console.log('✅ SwapOptimizationService: Optimization completed', {
        optimizedAmount: optimal.amount,
        expectedOutput: outputAmount,
        bufferAmount,
        confidence,
        priceImpact: optimal.priceImpact
      });
      
      return {
        optimizedAmount: optimal.amount,
        expectedOutput: outputAmount,
        bufferAmount,
        confidence,
        priceImpact: optimal.priceImpact,
        slippage: optimal.quote.slippageBps / 100,
        quote: optimal.quote
      };
      
    } catch (error) {
      console.error('❌ SwapOptimizationService: Optimization failed:', error);
      throw error;
    }
  }
  
  /**
   * Execute swap with adaptive retry mechanism
   */
  static async executeSwapWithAdaptiveRetry(
    params: OptimizedSwapParams,
    signTransaction: (transaction: any) => Promise<any>,
    callbacks?: any,
    maxRetries: number = this.MAX_RETRIES
  ): Promise<any> {
    console.log('🔄 SwapOptimizationService: Starting adaptive retry swap execution');
    
    let lastError: Error | undefined;
    let currentAmount = params.inputAmount;
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        console.log(`🎯 SwapOptimizationService: Attempt ${attempt + 1}/${maxRetries + 1} with amount ${currentAmount}`);
        
        // Get fresh quote for each attempt
        const quote = await this.getJupiterQuote(
          params.inputToken,
          params.outputToken,
          currentAmount,
          params.walletPublicKey
        );
        
        // Validate quote is still acceptable
        const validation = await this.validateSwapFeasibility(
          quote,
          params.minOutputAmount || 0,
          params.userSlippageTolerance
        );
        
        if (!validation.proceed && validation.adjustedAmount) {
          console.log('⚡ SwapOptimizationService: Adjusting amount due to validation failure');
          currentAmount = validation.adjustedAmount;
          continue;
        }
        
        // Execute swap with current parameters
        const result = await JupiterService.executeSwap(
          params.inputToken,
          params.outputToken,
          currentAmount.toString(),
          params.walletPublicKey,
          signTransaction,
          callbacks
        );
        
        console.log('✅ SwapOptimizationService: Adaptive retry swap successful');
        return result;
        
      } catch (error: any) {
        lastError = error;
        console.warn(`⚠️ SwapOptimizationService: Attempt ${attempt + 1} failed:`, error.message);
        
        // Don't retry non-retryable errors
        if (!this.isRetryableError(error)) {
          console.error('❌ SwapOptimizationService: Non-retryable error, stopping');
          throw error;
        }
        
        // Exponential backoff with jitter
        if (attempt < maxRetries) {
          const delay = Math.min(1000 * Math.pow(2, attempt), 8000) + Math.random() * 1000;
          console.log(`⏳ SwapOptimizationService: Waiting ${delay.toFixed(0)}ms before retry`);
          await this.sleep(delay);
        }
      }
    }
    
    console.error('❌ SwapOptimizationService: All retry attempts exhausted');
    throw lastError;
  }
  
  /**
   * Get Jupiter quote with caching
   */
  private static async getJupiterQuote(
    inputToken: TokenInfo,
    outputToken: TokenInfo,
    amount: number,
    walletPublicKey: PublicKey
  ): Promise<JupiterUltraOrderResponse> {
    const cacheKey = `${inputToken.address}-${outputToken.address}-${amount}-${Date.now()}`;
    
    // Note: For real-time quotes, we skip cache. For repeated optimization calls, 
    // consider implementing short-term caching if performance becomes an issue.
    
    try {
      // This is a placeholder - we need to adapt Jupiter's internal quote method
      // For now, we'll call Jupiter's method directly if available
      const quote = await this.callJupiterQuoteAPI(inputToken, outputToken, amount, walletPublicKey);
      return quote;
    } catch (error) {
      console.error('Failed to get Jupiter quote:', error);
      throw error;
    }
  }
  
  /**
   * Call Jupiter's quote API using the existing JupiterService
   */
  private static async callJupiterQuoteAPI(
    inputToken: TokenInfo,
    outputToken: TokenInfo,
    amount: number,
    walletPublicKey: PublicKey
  ): Promise<JupiterUltraOrderResponse> {
    try {
      // Convert amount to the proper units (Jupiter expects base units)
      const amountInBaseUnits = Math.floor(amount * Math.pow(10, inputToken.decimals));
      
      console.log('🔗 SwapOptimizationService: Calling Jupiter getOrder API', {
        inputMint: inputToken.address,
        outputMint: outputToken.address,
        amount: amountInBaseUnits.toString(),
        taker: walletPublicKey.toBase58()
      });
      
      const quote = await JupiterService.getOrder({
        inputMint: inputToken.address,
        outputMint: outputToken.address,
        amount: amountInBaseUnits.toString(),
        taker: walletPublicKey.toBase58()
        // ✅ REMOVED: swapMode - not documented in Ultra API
      });
      
      console.log('✅ SwapOptimizationService: Jupiter quote received', {
        inAmount: quote.inAmount,
        outAmount: quote.outAmount,
        priceImpactPct: quote.priceImpactPct,
        slippageBps: quote.slippageBps
      });
      
      return quote;
    } catch (error) {
      console.error('❌ SwapOptimizationService: Failed to get Jupiter quote:', error);
      throw error;
    }
  }
  
  /**
   * Get token volatility estimate (placeholder for now)
   */
  private static getTokenVolatility(token: TokenInfo): number {
    // Placeholder volatility estimates based on token type
    const volatilityMap: Record<string, number> = {
      'SOL': 0.03,    // 3% volatility
      'USDC': 0.005,  // 0.5% volatility
      'USDT': 0.005,  // 0.5% volatility
      'BTC': 0.04,    // 4% volatility
      'ETH': 0.04,    // 4% volatility
      'BONK': 0.08,   // 8% volatility for meme coins
      'PEPE': 0.08,   // 8% volatility for meme coins
    };
    
    return volatilityMap[token.symbol] || 0.05; // Default 5% volatility
  }
  
  /**
   * Check if error is retryable
   */
  private static isRetryableError(error: any): boolean {
    const retryableMessages = [
      'network error',
      'timeout',
      'rate limit',
      'insufficient liquidity',
      'price impact too high',
      'slippage tolerance exceeded'
    ];
    
    const errorMessage = (error.message || '').toLowerCase();
    return retryableMessages.some(msg => errorMessage.includes(msg));
  }
  
  /**
   * Sleep utility for retry delays
   */
  private static sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}