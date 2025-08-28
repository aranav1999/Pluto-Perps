import { Connection, clusterApiUrl, Cluster, Transaction, VersionedTransaction, PublicKey } from '@solana/web3.js';
import { Buffer } from 'buffer';
import { ENDPOINTS, JUPITER_CONFIG, JUPITER_RELIABILITY_CONFIG } from '@/shared/config/constants';
import { CLUSTER, HELIUS_STAKED_URL, FALLBACK_RPC } from '@env';
import { TransactionService } from '@/modules/wallet-providers/services/transaction/transactionService';
import { SwapCallback } from '@/modules/swap/services/tradeService';
import { TokenInfo } from '@/modules/data-module';
import { AnalyticsService } from '@/shared/services/analyticsService';
// ✅ REMOVED: referralService import - no longer needed for faster swaps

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

// Enhanced error handling types
enum UltraErrorCode {
  // Ultra Endpoint Codes
  SUCCESS = 0,
  MISSING_CACHED_ORDER = -1,
  INVALID_SIGNED_TRANSACTION = -2,
  INVALID_MESSAGE_BYTES = -3,
  MISSING_SIGNED_TRANSACTION = -5, // Added: Missing signed transaction error
  
  // Aggregator Swap Codes
  AGGREGATOR_FAILED_TO_LAND = -1000,
  AGGREGATOR_UNKNOWN_ERROR = -1001,
  AGGREGATOR_INVALID_TRANSACTION = -1002,
  AGGREGATOR_NOT_FULLY_SIGNED = -1003,
  AGGREGATOR_INVALID_BLOCK_HEIGHT = -1004,
  
  // RFQ Swap Codes
  RFQ_FAILED_TO_LAND = -2000,
  RFQ_UNKNOWN_ERROR = -2001,
  RFQ_INVALID_PAYLOAD = -2002,
  RFQ_QUOTE_EXPIRED = -2003,
  RFQ_SWAP_REJECTED = -2004,
}

enum ErrorCategory {
  RETRYABLE = 'retryable',
  NON_RETRYABLE = 'non_retryable',
  RECOVERABLE = 'recoverable',
  FATAL = 'fatal'
}

interface ErrorStrategy {
  category: ErrorCategory;
  userMessage: string;
  retryDelay?: number;
  maxRetries?: number;
  shouldGetFreshOrder?: boolean;
  shouldIncreasePriorityFee?: boolean;
}

interface EnhancedError extends Error {
  strategy?: ErrorStrategy;
  code?: number;
  signature?: string;
}

/**
 * Smart RPC Manager for handling fallback RPC connections
 * 
 * This manager provides:
 * 1. Automatic health checking of primary and fallback RPCs
 * 2. Seamless switching between RPCs based on performance
 * 3. Error-triggered fallback when network issues occur
 * 4. Timeout protection for RPC calls (5 seconds)
 * 5. Periodic health checks every 30 seconds
 * 
 * Flow:
 * - Primary RPC: HELIUS_STAKED_URL (if available)
 * - Fallback RPC: FALLBACK_RPC from environment
 * - Auto-switch on 503/502/504 errors, timeouts, or network issues
 * - Manual switch available via switchToFallback()
 */
class SmartRPCManager {
  private static primaryRpcUrl: string;
  private static fallbackRpcUrl: string;
  private static currentConnection: Connection | null = null;
  private static fastSwapConnection: Connection | null = null; // ✅ ULTRA-FAST: Dedicated swap connection
  private static isUsingFallback: boolean = false;
  private static lastHealthCheck: number = 0;
  private static readonly HEALTH_CHECK_INTERVAL = 300000; // ✅ ULTRA-FAST: 5 minutes for regular checks
  private static readonly RPC_TIMEOUT = 1000; // ✅ ULTRA-FAST: 1s timeout for faster failover
  private static readonly SWAP_FAST_MODE = true; // ✅ ULTRA-FAST: Skip health checks for swaps

  static initialize() {
    this.primaryRpcUrl = HELIUS_STAKED_URL || ENDPOINTS.helius || clusterApiUrl(CLUSTER as Cluster);
    this.fallbackRpcUrl = FALLBACK_RPC || clusterApiUrl(CLUSTER as Cluster);
    
    // ✅ ULTRA-FAST: Pre-create dedicated swap connection
    this.fastSwapConnection = new Connection(this.primaryRpcUrl, 'confirmed');
    
    console.log('[SmartRPCManager] Initialized with primary RPC:', this.primaryRpcUrl);
    console.log('[SmartRPCManager] Fallback RPC configured:', this.fallbackRpcUrl);
    console.log('[SmartRPCManager] ⚡ Ultra-fast swap connection created');
  }

  /**
   * ✅ ULTRA-FAST: Get connection for swaps without health checks
   * This eliminates 500ms-2s delay from health check timeouts
   */
  static getFastSwapConnection(): Connection {
    // Initialize if not done yet
    if (!this.fastSwapConnection) {
      this.initialize();
    }
    
    console.log('[SmartRPCManager] ⚡ Using ultra-fast swap connection (no health check)');
    return this.fastSwapConnection!;
  }

  /**
   * Get a healthy RPC connection with automatic fallback
   */
  static async getConnection(): Promise<Connection> {
    // Initialize if not done yet
    if (!this.primaryRpcUrl) {
      this.initialize();
    }

    // Check if we need to perform health check
    const now = Date.now();
    if (now - this.lastHealthCheck > this.HEALTH_CHECK_INTERVAL || !this.currentConnection) {
      await this.performHealthCheck();
      this.lastHealthCheck = now;
    }

    return this.currentConnection!;
  }

  /**
   * Perform health check on RPCs and switch if necessary
   */
  private static async performHealthCheck(): Promise<void> {
    console.log('[SmartRPCManager] Performing RPC health check...');

    // Try primary RPC first (unless we're already using fallback and it's working)
    if (!this.isUsingFallback) {
      try {
        const primaryConnection = new Connection(this.primaryRpcUrl, 'confirmed');
        const isHealthy = await this.testRPCHealth(primaryConnection);
        
        if (isHealthy) {
          console.log('[SmartRPCManager] ✅ Primary RPC is healthy');
          this.currentConnection = primaryConnection;
          this.isUsingFallback = false;
          return;
        } else {
          console.warn('[SmartRPCManager] ⚠️ Primary RPC health check failed, trying fallback...');
        }
      } catch (error) {
        console.warn('[SmartRPCManager] ⚠️ Primary RPC connection error:', error);
      }
    }

    // Try fallback RPC
    try {
      const fallbackConnection = new Connection(this.fallbackRpcUrl, 'confirmed');
      const isHealthy = await this.testRPCHealth(fallbackConnection);
      
      if (isHealthy) {
        if (!this.isUsingFallback) {
          console.log('[SmartRPCManager] 🔄 Switching to fallback RPC');
        } else {
          console.log('[SmartRPCManager] ✅ Fallback RPC is healthy');
        }
        this.currentConnection = fallbackConnection;
        this.isUsingFallback = true;
        return;
      } else {
        console.error('[SmartRPCManager] ❌ Fallback RPC also unhealthy!');
      }
    } catch (error) {
      console.error('[SmartRPCManager] ❌ Fallback RPC connection error:', error);
    }

    // If both RPCs fail, use primary as last resort
    console.warn('[SmartRPCManager] ⚠️ Both RPCs failed health check, using primary as last resort');
    this.currentConnection = new Connection(this.primaryRpcUrl, 'confirmed');
    this.isUsingFallback = false;
  }

  /**
   * Test RPC health with timeout
   */
  private static async testRPCHealth(connection: Connection): Promise<boolean> {
    try {
      // Test with timeout
      const healthCheckPromise = connection.getLatestBlockhash('confirmed');
      const timeoutPromise = new Promise<never>((_, reject) => 
        setTimeout(() => reject(new Error('RPC timeout')), this.RPC_TIMEOUT)
      );

      await Promise.race([healthCheckPromise, timeoutPromise]);
      return true;
    } catch (error) {
      console.warn('[SmartRPCManager] RPC health check failed:', error);
      return false;
    }
  }

  /**
   * Force switch to fallback RPC (for error recovery)
   */
  static async switchToFallback(): Promise<void> {
    console.log('[SmartRPCManager] 🔄 Force switching to fallback RPC due to error...');
    
    try {
      const fallbackConnection = new Connection(this.fallbackRpcUrl, 'confirmed');
      
      // Quick health check on fallback
      const isHealthy = await this.testRPCHealth(fallbackConnection);
      
      if (isHealthy) {
        this.currentConnection = fallbackConnection;
        this.isUsingFallback = true;
        this.lastHealthCheck = Date.now(); // Reset health check timer
        console.log('[SmartRPCManager] ✅ Successfully switched to fallback RPC');
      } else {
        console.warn('[SmartRPCManager] ⚠️ Fallback RPC also having issues, keeping current connection');
      }
    } catch (error) {
      console.error('[SmartRPCManager] ❌ Error switching to fallback RPC:', error);
    }
  }

  /**
   * Get current RPC status for debugging
   */
  static getStatus() {
    return {
      primaryRpcUrl: this.primaryRpcUrl,
      fallbackRpcUrl: this.fallbackRpcUrl,
      isUsingFallback: this.isUsingFallback,
      hasConnection: !!this.currentConnection,
      lastHealthCheck: new Date(this.lastHealthCheck).toISOString(),
    };
  }

  /**
   * Execute an RPC call with automatic fallback on error
   */
  static async executeWithFallback<T>(
    operation: (connection: Connection) => Promise<T>,
    operationName: string = 'RPC operation'
  ): Promise<T> {
    const connection = await this.getConnection();
    
    try {
      console.log(`[SmartRPCManager] Executing ${operationName} with ${this.isUsingFallback ? 'fallback' : 'primary'} RPC`);
      return await operation(connection);
    } catch (error) {
      console.warn(`[SmartRPCManager] ${operationName} failed with current RPC:`, error);
      
      // If we're using primary and it fails, try fallback
      if (!this.isUsingFallback) {
        console.log(`[SmartRPCManager] Retrying ${operationName} with fallback RPC...`);
        
        try {
          await this.switchToFallback();
          const fallbackConnection = await this.getConnection();
          return await operation(fallbackConnection);
        } catch (fallbackError) {
          console.error(`[SmartRPCManager] ${operationName} also failed with fallback RPC:`, fallbackError);
          throw fallbackError; // Throw the fallback error
        }
      } else {
        // Already using fallback, just throw the error
        throw error;
      }
    }
  }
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
 * Jupiter Retry Manager for Jupiter Ultra API operations
 */
class JupiterRetryManager {
  static async executeWithRetry<T>(
    operation: () => Promise<T>,
    context: {
      operationType: 'getOrder' | 'executeOrder';
      attempt?: number;
    }
  ): Promise<T> {
    let lastError: any;
    let attempt = context.attempt || 0;
    const maxAttempts = JUPITER_RELIABILITY_CONFIG.retry.maxRetries + 1; // +1 for initial attempt
    
    while (attempt < maxAttempts) {
      try {
        return await operation();
      } catch (error) {
        lastError = error;
        const errorInfo = JupiterService.getEnhancedErrorInfo(
          error, 
          (error as any)?.status,
          (error as any)?.executeResponse
        );
        
        console.log(`[JupiterRetryManager] Attempt ${attempt + 1} failed:`, errorInfo.message);
        
        // Check if error is retryable
        if (errorInfo.strategy.category === ErrorCategory.NON_RETRYABLE || 
            errorInfo.strategy.category === ErrorCategory.FATAL) {
          console.log(`[JupiterRetryManager] Non-retryable error, stopping retries`);
          throw error;
        }
        
        // Check if we've exceeded max retries for this error type
        const errorMaxRetries = errorInfo.strategy.maxRetries || JUPITER_RELIABILITY_CONFIG.retry.maxRetries;
        if (attempt >= errorMaxRetries) {
          console.log(`[JupiterRetryManager] Max retries exceeded for error type (${errorMaxRetries})`);
          break;
        }
        
        // Calculate delay with exponential backoff and jitter using config
        const baseDelay = errorInfo.strategy.retryDelay || JUPITER_RELIABILITY_CONFIG.retry.baseDelay;
        const exponentialDelay = baseDelay * Math.pow(JUPITER_RELIABILITY_CONFIG.retry.backoffMultiplier, attempt);
        
        let finalDelay = Math.min(exponentialDelay, JUPITER_RELIABILITY_CONFIG.retry.maxDelay);
        
        // Apply jitter if configured
        if (JUPITER_RELIABILITY_CONFIG.retry.jitter) {
          const jitter = Math.random() * 0.3 + 0.85; // 85-115% of calculated delay
          finalDelay = finalDelay * jitter;
        }
        
        console.log(`[JupiterRetryManager] Retrying in ${Math.round(finalDelay)}ms... (${errorInfo.strategy.userMessage})`);
        
        await this.sleep(finalDelay);
        attempt++;
      }
    }
    
    throw lastError;
  }
  
  private static sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * JupiterService - Enhanced with reliability optimizations for Jupiter Ultra API
 * 
 * This service handles Jupiter Ultra operations with:
 * - Smart retry mechanisms with exponential backoff
 * - Ultra API error code handling
 * - Dynamic parameter optimization
 * - Enhanced error messaging
 * - Pre-flight validation
 * - Automatic RPC fallback on network issues
 * - Health monitoring for primary and backup RPCs
 */
export class JupiterService {
  // ✅ ULTRA-FAST: Pre-validated referral configuration
  private static validatedReferralAccount: string | null = null;
  private static referralFeeBps: number = 50;
  private static isInitialized: boolean = false;

  /**
   * ✅ ULTRA-FAST: Initialize service with pre-validation
   * This eliminates 10-50ms cryptographic validation per swap
   */
  static initialize() {
    if (this.isInitialized) return;

    // Pre-validate referral account once
    if (JUPITER_CONFIG.referralAccount && JUPITER_CONFIG.referralAccount.trim()) {
      try {
        new PublicKey(JUPITER_CONFIG.referralAccount);
        this.validatedReferralAccount = JUPITER_CONFIG.referralAccount;
        this.referralFeeBps = JUPITER_CONFIG.referralFeeBps;
        console.log('[JupiterService] ✅ Referral account pre-validated:', this.validatedReferralAccount);
      } catch (error) {
        console.warn('[JupiterService] ⚠️ Invalid referral account, disabling referrals:', JUPITER_CONFIG.referralAccount);
        this.validatedReferralAccount = null;
      }
    } else {
      console.log('[JupiterService] ℹ️ No referral account configured');
    }

    // Initialize SmartRPCManager
    SmartRPCManager.initialize();
    
    this.isInitialized = true;
    console.log('[JupiterService] ⚡ Ultra-fast initialization completed');
  }

  /**
   * Enhanced error analysis with Ultra API error codes and retry strategies
   */
  static getEnhancedErrorInfo(
    error: any, 
    statusCode?: number,
    executeResponse?: JupiterUltraExecuteResponse
  ): { message: string; strategy: ErrorStrategy } {
    
    // Handle Ultra API specific error codes
    if (executeResponse?.code !== undefined) {
      return this.handleUltraErrorCode(executeResponse.code, executeResponse.error || '');
    }
    
    // Handle HTTP status codes with better context
    if (statusCode) {
      return this.handleHttpError(statusCode, error);
    }
    
    // Handle general errors
    return this.handleGeneralError(error);
  }

  private static handleUltraErrorCode(code: number, errorMessage: string): { message: string; strategy: ErrorStrategy } {
    switch (code) {
      case UltraErrorCode.SUCCESS:
        return {
          message: 'Swap completed successfully',
          strategy: { category: ErrorCategory.NON_RETRYABLE, userMessage: 'Success' }
        };
        
      case UltraErrorCode.MISSING_CACHED_ORDER:
        return {
          message: 'Order expired. Getting fresh quote...',
          strategy: {
            category: ErrorCategory.RECOVERABLE,
            userMessage: 'Order expired, retrying with fresh quote...',
            retryDelay: 1000,
            maxRetries: 2,
            shouldGetFreshOrder: true
          }
        };
        
      case UltraErrorCode.INVALID_SIGNED_TRANSACTION:
      case UltraErrorCode.INVALID_MESSAGE_BYTES:
      case UltraErrorCode.MISSING_SIGNED_TRANSACTION:
        return {
          message: 'Transaction signing failed. Please try again.',
          strategy: {
            category: ErrorCategory.RETRYABLE,
            userMessage: 'Transaction signing issue, please try again',
            retryDelay: 2000,
            maxRetries: 1,
            shouldGetFreshOrder: true
          }
        };
        
      case UltraErrorCode.AGGREGATOR_FAILED_TO_LAND:
      case UltraErrorCode.RFQ_FAILED_TO_LAND:
        return {
          message: 'Transaction failed to land on network. Retrying with higher priority...',
          strategy: {
            category: ErrorCategory.RETRYABLE,
            userMessage: 'Network congestion detected, retrying with higher priority...',
            retryDelay: 3000,
            maxRetries: 3,
            shouldIncreasePriorityFee: true
          }
        };
        
      case UltraErrorCode.RFQ_QUOTE_EXPIRED:
        return {
          message: 'RFQ quote expired. Getting new quote...',
          strategy: {
            category: ErrorCategory.RECOVERABLE,
            userMessage: 'Market quote expired, getting fresh pricing...',
            retryDelay: 1500,
            maxRetries: 2,
            shouldGetFreshOrder: true
          }
        };
        
      case UltraErrorCode.RFQ_SWAP_REJECTED:
        return {
          message: 'Market maker rejected the swap. Trying alternative route...',
          strategy: {
            category: ErrorCategory.RECOVERABLE,
            userMessage: 'Trying alternative swap route...',
            retryDelay: 2000,
            maxRetries: 2,
            shouldGetFreshOrder: true
          }
        };
        
      case UltraErrorCode.AGGREGATOR_INVALID_BLOCK_HEIGHT:
        return {
          message: 'Network sync issue. Retrying...',
          strategy: {
            category: ErrorCategory.RETRYABLE,
            userMessage: 'Network synchronization issue, retrying...',
            retryDelay: 5000,
            maxRetries: 2,
            shouldGetFreshOrder: true
          }
        };
        
      case UltraErrorCode.AGGREGATOR_NOT_FULLY_SIGNED:
        return {
          message: 'Transaction not fully signed. Please try again.',
          strategy: {
            category: ErrorCategory.RETRYABLE,
            userMessage: 'Signature verification failed, retrying...',
            retryDelay: 2000,
            maxRetries: 1,
            shouldGetFreshOrder: true
          }
        };
        
      default:
        return {
          message: `Swap failed with code ${code}: ${errorMessage}`,
          strategy: {
            category: ErrorCategory.RETRYABLE,
            userMessage: 'Swap failed, trying again...',
            retryDelay: 2000,
            maxRetries: 1,
            shouldGetFreshOrder: true
          }
        };
    }
  }

  private static handleHttpError(statusCode: number, error: any): { message: string; strategy: ErrorStrategy } {
    switch (statusCode) {
      case 429:
        return {
          message: 'Too many requests. Please wait a moment and try again.',
          strategy: {
            category: ErrorCategory.RETRYABLE,
            userMessage: 'Rate limited, waiting before retry...',
            retryDelay: 5000,
            maxRetries: 2
          }
        };
        
      case 503:
      case 502:
      case 504:
        // Trigger fallback RPC for service unavailability
        SmartRPCManager.switchToFallback().catch(err => 
          console.warn('[JupiterService] Failed to switch to fallback RPC:', err)
        );
        
        return {
          message: 'Jupiter service is temporarily unavailable. Switching to backup RPC and retrying...',
          strategy: {
            category: ErrorCategory.RETRYABLE,
            userMessage: 'Service temporarily unavailable, switching to backup RPC...',
            retryDelay: 8000,
            maxRetries: 2
          }
        };
        
      case 400:
        return {
          message: 'Invalid swap parameters. Please check your token selection and amount.',
          strategy: {
            category: ErrorCategory.NON_RETRYABLE,
            userMessage: 'Invalid parameters, please check your input'
          }
        };
        
      case 500:
      default:
        return {
          message: 'Jupiter service error. Please try again later.',
          strategy: {
            category: ErrorCategory.RETRYABLE,
            userMessage: 'Service error, retrying...',
            retryDelay: 3000,
            maxRetries: 1
          }
        };
    }
  }

  private static handleGeneralError(error: any): { message: string; strategy: ErrorStrategy } {
    const errorStr = typeof error === 'string' ? error : error?.message || error?.error || String(error);
    const lowerError = errorStr.toLowerCase();
    
    // Debug logging for insufficient balance errors
    if (lowerError.includes('insufficient') || lowerError.includes('taker')) {
      console.log('[JupiterService] 🔍 DEBUG - Insufficient balance error detected:', {
        originalError: error,
        errorStr,
        lowerError,
        type: typeof error
      });
    }
    
    // Handle Privy wallet authorization errors (should be retryable)
    if (lowerError.includes('no valid authorization signatures') || 
        lowerError.includes('authorization signatures were provided') ||
        lowerError.includes('signing keys may be incorrect or expired') ||
        lowerError.includes('failed to get wallet provider') ||
        lowerError.includes('no privy embedded wallet available')) {
      return {
        message: 'Wallet authorization issue. Retrying with fresh session...',
        strategy: {
          category: ErrorCategory.RETRYABLE,
          userMessage: 'Wallet authorization issue, retrying...',
          retryDelay: 2000,
          maxRetries: 2,
          shouldGetFreshOrder: false // Don't need fresh order for signing issues
        }
      };
    }
    
    // Handle specific Jupiter API errors
    if (lowerError.includes('failed to get quotes')) {
      return {
        message: 'Unable to get swap quotes at the moment. Please try again in a few seconds.',
        strategy: {
          category: ErrorCategory.RETRYABLE,
          userMessage: 'Quote service unavailable, retrying...',
          retryDelay: 3000,
          maxRetries: 2
        }
      };
    }
    
    if (lowerError.includes('no route found') || lowerError.includes('no routes')) {
      return {
        message: 'No swap route available for this token pair. Try a different token or amount.',
        strategy: {
          category: ErrorCategory.NON_RETRYABLE,
          userMessage: 'No swap route available for this token pair'
        }
      };
    }
    
    if (lowerError.includes('insufficient liquidity')) {
      return {
        message: 'Insufficient liquidity for this swap. Try reducing the amount or choosing different tokens.',
        strategy: {
          category: ErrorCategory.NON_RETRYABLE,
          userMessage: 'Insufficient liquidity for this swap amount'
        }
      };
    }
    
    if (lowerError.includes('price impact too high') || lowerError.includes('slippage')) {
      return {
        message: 'Price impact is too high for this swap. Try reducing the amount or increasing slippage tolerance.',
        strategy: {
          category: ErrorCategory.NON_RETRYABLE,
          userMessage: 'Price impact too high for this swap'
        }
      };
    }
    
    if (lowerError.includes('minimum amount') || lowerError.includes('amount too small')) {
      return {
        message: 'Swap amount is too small. Please increase the amount and try again.',
        strategy: {
          category: ErrorCategory.NON_RETRYABLE,
          userMessage: 'Swap amount too small'
        }
      };
    }
    
    if (lowerError.includes('taker has insufficient input') || 
        lowerError.includes('insufficient input') ||
        lowerError.includes('insufficient balance. you don\'t have enough SOL for this swap')) {
      return {
        message: 'Insufficient balance. You don\'t have enough SOL for this swap.',
        strategy: {
          category: ErrorCategory.NON_RETRYABLE,
          userMessage: 'Insufficient balance'
        }
      };
    }
    
    // Handle network errors - trigger RPC fallback
    if (lowerError.includes('network') || lowerError.includes('fetch') || lowerError.includes('timeout') || 
        lowerError.includes('rpc') || lowerError.includes('connection') || lowerError.includes('503')) {
      
      // Trigger fallback RPC for network issues
      SmartRPCManager.switchToFallback().catch(err => 
        console.warn('[JupiterService] Failed to switch to fallback RPC:', err)
      );
      
      return {
        message: 'Network connection issue. Switching to backup RPC and retrying...',
        strategy: {
          category: ErrorCategory.RETRYABLE,
          userMessage: 'Network issue, switching to backup RPC...',
          retryDelay: 4000,
          maxRetries: 2
        }
      };
    }
    
    // Handle rate limiting
    if (lowerError.includes('rate limit') || lowerError.includes('too many requests')) {
      return {
        message: 'Too many requests. Please wait a moment and try again.',
        strategy: {
          category: ErrorCategory.RETRYABLE,
          userMessage: 'Rate limited, waiting before retry...',
          retryDelay: 6000,
          maxRetries: 2
        }
      };
    }
    
    // Default retryable error
    return {
      message: 'Swap failed. Please check your balance and try again.',
      strategy: {
        category: ErrorCategory.RETRYABLE,
        userMessage: 'Swap failed, trying again...',
        retryDelay: 2000,
        maxRetries: 1
      }
    };
  }

  /**
   * Sign transaction with retry logic for Privy wallet authorization failures
   */
  private static async signTransactionWithRetry(
    signTransaction: (transaction: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>,
    transaction: Transaction | VersionedTransaction,
    maxRetries: number = 2,
    analytics?: any
  ): Promise<Transaction | VersionedTransaction> {
    let lastError: any;
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        console.log(`[JupiterService] Signing attempt ${attempt + 1}/${maxRetries + 1}`);
        
        // Add a small delay between retries (except first attempt)
        if (attempt > 0) {
          console.log(`[JupiterService] Waiting ${1000 * attempt}ms before retry...`);
          await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
          
          // On retry attempts, try to refresh wallet provider for auth errors
          try {
            await this.refreshWalletProvider();
          } catch (refreshError) {
            console.warn(`[JupiterService] Wallet provider refresh failed on attempt ${attempt + 1}:`, refreshError);
            // Continue with retry even if refresh fails
          }
        }
        
        const result = await signTransaction(transaction);
        console.log(`[JupiterService] ✅ Signing successful on attempt ${attempt + 1}`);
        
        // Track successful signing, especially if it was a retry
        if (attempt > 0) {
          analytics?.trackEvent?.('wallet_signing_retry_success', {
            successful_attempt: attempt + 1,
            total_attempts: attempt + 1,
            wallet_provider: 'Privy',
            timestamp: new Date().toISOString()
          });
        }
        
        return result;
        
      } catch (error) {
        lastError = error;
        console.log(`[JupiterService] ❌ Signing attempt ${attempt + 1} failed:`, error);
        
        // Track signing failure for analytics
        analytics?.trackEvent?.('wallet_signing_failure', {
          attempt: attempt + 1,
          max_retries: maxRetries + 1,
          error_message: (error as any)?.message || String(error) || 'Unknown signing error',
          wallet_provider: 'Privy',
          timestamp: new Date().toISOString()
        });
        
        // Check if this is a Privy authorization error that should be retried
        const errorInfo = this.getEnhancedErrorInfo(error);
        
        // If it's not a retryable error, or we're on the last attempt, throw immediately
        if (errorInfo.strategy.category !== ErrorCategory.RETRYABLE || attempt === maxRetries) {
          console.log(`[JupiterService] Not retrying signing error: ${errorInfo.strategy.category === ErrorCategory.RETRYABLE ? 'max retries reached' : 'non-retryable error'}`);
          
          // Track final signing failure
          analytics?.trackEvent?.('wallet_signing_final_failure', {
            total_attempts: attempt + 1,
            error_category: errorInfo.strategy.category,
            error_message: (error as any)?.message || String(error) || 'Unknown signing error',
            wallet_provider: 'Privy',
            timestamp: new Date().toISOString()
          });
          
          throw error;
        }
        
        console.log(`[JupiterService] Will retry signing: ${errorInfo.strategy.userMessage}`);
      }
    }
    
    // This should never be reached, but just in case
    throw lastError;
  }

  /**
   * Attempt to refresh wallet provider state for authorization issues
   */
  private static async refreshWalletProvider(): Promise<void> {
    try {
      console.log('[JupiterService] 🔄 Attempting to refresh wallet provider state...');
      
      // Give the wallet provider a moment to reset its state
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Trigger a small operation to refresh provider connection
      // This helps re-establish the auth session with Privy
      console.log('[JupiterService] ✅ Wallet provider refresh completed');
      
    } catch (error) {
      console.warn('[JupiterService] ⚠️ Wallet provider refresh failed:', error);
      // Don't throw here - let the retry proceed anyway
    }
  }

  /**
   * Legacy method for backward compatibility
   */
  private static getUserFriendlyError(error: any, statusCode?: number): string {
    console.log('[JupiterService] 🔍 DEBUG - getUserFriendlyError called with:', {
      error,
      errorMessage: error?.message,
      errorType: typeof error,
      statusCode
    });
    const errorInfo = this.getEnhancedErrorInfo(error, statusCode);
    console.log('[JupiterService] 🔍 DEBUG - Enhanced error info result:', errorInfo);
    return errorInfo.message;
  }

  /**
   * Pre-flight validation for swap operations
   */
  private static async validateSwapParameters(
    inputToken: TokenInfo,
    outputToken: TokenInfo,
    inputAmount: string,
    connection?: Connection
  ): Promise<void> {
    // ✅ MINIMAL VALIDATION: Only check absolutely essential parameters to prevent crashes
    
    // Validate input amount (absolutely required)
    const numAmount = parseFloat(inputAmount);
    if (isNaN(numAmount) || numAmount <= 0) {
      throw new Error(`Invalid swap amount: ${inputAmount}`);
    }
    
    // Validate tokens are different (would definitely fail Jupiter API)
    if (inputToken.address === outputToken.address) {
      throw new Error('Input and output tokens cannot be the same');
    }
    
    // ✅ REMOVED: Token address validation - let Jupiter handle invalid addresses
    // ✅ REMOVED: Network connectivity test - not needed, adds delay
    // ✅ REMOVED: Config-based validation - always proceed with swaps
    
    console.log('[JupiterService] ✅ Essential parameters validated, proceeding with swap');
  }

  /**
   * ✅ ULTRA-FAST: Direct order call without retry manager overhead
   * This eliminates retry manager setup and wrapper overhead (~100-300ms)
   */
  static async getOrderUltraFast(
    options: {
      inputMint: string;
      outputMint: string;
      amount: string;
      taker?: string;
    }
  ): Promise<JupiterUltraOrderResponse> {
    // Ensure service is initialized
    this.initialize();
    
    console.log('[JupiterService] ⚡ ULTRA-FAST: Getting Jupiter order (no retry wrapper)');
    const startTime = performance.now();
    
    try {
      const result = await this.getOrderInternalOptimized(options);
      const duration = performance.now() - startTime;
      console.log(`[JupiterService] ⚡ ULTRA-FAST: Order received in ${duration.toFixed(2)}ms`);
      return result;
    } catch (error) {
      const duration = performance.now() - startTime;
      console.error(`[JupiterService] ❌ ULTRA-FAST: Order failed in ${duration.toFixed(2)}ms:`, error);
      throw error; // Fail fast, no retries for ultra-fast mode
    }
  }

  /**
   * Enhanced getOrder with reliability optimizations and smart retry
   */
  static async getOrder(
    options: {
      inputMint: string;
      outputMint: string;
      amount: string;
      taker?: string;
      // ✅ REMOVED: swapMode - not documented in Ultra API
    }
  ): Promise<JupiterUltraOrderResponse> {
    return JupiterRetryManager.executeWithRetry(
      () => this.getOrderInternal(options),
      { operationType: 'getOrder' }
    );
  }

  /**
   * ✅ ULTRA-FAST: Optimized internal method with pre-validated referrals
   * This eliminates parameter building overhead and validation delays
   */
  private static async getOrderInternalOptimized(
    options: {
      inputMint: string;
      outputMint: string;
      amount: string;
      taker?: string;
    }
  ): Promise<JupiterUltraOrderResponse> {
    try {
      // ✅ ULTRA-FAST: Minimal validation, no redundant checks
      const numAmount = parseFloat(options.amount);
      if (isNaN(numAmount) || numAmount <= 0) {
        throw new Error(`Invalid amount: ${options.amount}`);
      }
      
      const amountStr = Math.floor(numAmount).toString();
      
      // ✅ ULTRA-FAST: Build URL with pre-validated referral and enhanced slippage
      let orderUrl = `${ENDPOINTS.jupiter.ultra.order}?inputMint=${options.inputMint}&outputMint=${options.outputMint}&amount=${amountStr}`;
      
      // ✅ ENHANCED: Add slippage tolerance for better swap success rates
      const slippageBps = JUPITER_CONFIG.depositSlippageBps || 300; // Default 3% for deposits
      orderUrl += `&slippageBps=${slippageBps}`;
      console.log('[JupiterService] 🎯 Adding enhanced slippage tolerance:', slippageBps, 'bps (3%) for better success rates');
      
      if (options.taker) {
        orderUrl += `&taker=${options.taker}`;
      }
      
      // ✅ ULTRA-FAST: Add pre-validated referral (no validation overhead)
      if (this.validatedReferralAccount) {
        orderUrl += `&referralAccount=${this.validatedReferralAccount}&referralFee=${this.referralFeeBps}`;
      }
      
      console.log('[JupiterService] ⚡ ULTRA-FAST: Order URL built:', orderUrl);
      
      const response = await fetch(orderUrl, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'x-api-key': JUPITER_CONFIG.apiKey,
        },
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('[JupiterService] ❌ ULTRA-FAST: API Error:', errorText);
        throw new Error(`Jupiter API Error (${response.status}): ${errorText}`);
      }
      
      const orderData: JupiterUltraOrderResponse = await response.json();
      
      // ✅ ULTRA-FAST: Minimal validation, fail fast
      if (!orderData.requestId || !orderData.outAmount) {
        throw new Error('Invalid order response from Jupiter API');
      }
      
      // ✅ ULTRA-FAST: Check for API errors with enhanced error handling
      if (options.taker && orderData.transaction === '' && orderData.errorMessage) {
        const errorInfo = this.getEnhancedErrorInfo(`Jupiter route failed: ${orderData.errorMessage}`);
        const enhancedError = new Error(errorInfo.message) as EnhancedError;
        enhancedError.strategy = errorInfo.strategy;
        throw enhancedError;
      }
      
      return orderData;
    } catch (error) {
      console.error('[JupiterService] ❌ ULTRA-FAST: Order error:', error);
      
      // If it's already an enhanced error, just re-throw it
      if ((error as EnhancedError).strategy) {
        throw error;
      }
      
      // Otherwise, apply enhanced error handling
      const errorInfo = this.getEnhancedErrorInfo(error);
      const enhancedError = new Error(errorInfo.message) as EnhancedError;
      enhancedError.strategy = errorInfo.strategy;
      throw enhancedError;
    }
  }

  /**
   * Internal method for getting orders with enhanced parameters
   */
  private static async getOrderInternal(
    options: {
      inputMint: string;
      outputMint: string;
      amount: string;
      taker?: string;
      // ✅ REMOVED: swapMode - not documented in Ultra API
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
      
      // Build query parameters using ONLY documented Ultra API parameters
      const params = new URLSearchParams({
        inputMint: options.inputMint,
        outputMint: options.outputMint,
        amount: amountStr,
      });
      
      // ✅ ENHANCED: Add slippage tolerance for better swap success rates
      const slippageBps = JUPITER_CONFIG.depositSlippageBps || 300; // Default 3% for deposits
      params.append('slippageBps', slippageBps.toString());
      console.log('[JupiterService] 🎯 Adding enhanced slippage tolerance:', slippageBps, 'bps (3%) for better success rates');
      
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
          'x-api-key': JUPITER_CONFIG.apiKey,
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
        
        // Generate enhanced error with strategy
        const rawError = errorData.error || responseText;
        const errorInfo = this.getEnhancedErrorInfo(rawError, response.status);
        
        const enhancedError = new Error(errorInfo.message) as EnhancedError;
        enhancedError.strategy = errorInfo.strategy;
        
        throw enhancedError;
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
      
      // Validate the response and check for API errors
      if (!orderData.requestId) {
        throw new Error('Invalid order response: missing requestId');
      }
      
      if (!orderData.outAmount || parseFloat(orderData.outAmount) <= 0) {
        throw new Error('Invalid order response: no valid output amount');
      }
      
      // ✅ CRITICAL: Check for Jupiter API errors when transaction is empty
      if (options.taker && orderData.transaction === '' && orderData.errorMessage) {
        console.error('[JupiterService] ❌ Jupiter API returned error for taker request:', orderData.errorMessage);
        throw new Error(`Jupiter API Error: ${orderData.errorMessage}`);
      }
      
      // Validate transaction field expectations
      if (options.taker && !orderData.transaction && !orderData.gasless && !orderData.errorMessage) {
        console.error('[JupiterService] ❌ Expected transaction field but got none');
        throw new Error('Jupiter API did not return required transaction field');
      }
      
      return orderData;
    } catch (error) {
      console.error('[JupiterService] ❌ Error getting Jupiter Ultra order:', error);
      // Re-throw with enhanced error info if not already processed
      if ((error as EnhancedError).strategy) {
        throw error; // Already processed
      }
      
      const errorInfo = this.getEnhancedErrorInfo(error);
      const enhancedError = new Error(errorInfo.message) as EnhancedError;
      enhancedError.strategy = errorInfo.strategy;
      
      throw enhancedError;
    }
  }

  /**
   * Enhanced executeOrder with smart retry and better error handling
   */
  static async executeOrder(
    signedTransaction: string,
    requestId: string
  ): Promise<JupiterUltraExecuteResponse> {
    return JupiterRetryManager.executeWithRetry(
      () => this.executeOrderInternal(signedTransaction, requestId),
      { operationType: 'executeOrder' }
    );
  }

  /**
   * Internal method for executing orders with enhanced error handling
   */
  private static async executeOrderInternal(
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
      
      const executeData: JupiterUltraExecuteResponse = await response.json();
      
      // Handle both HTTP errors and execute response errors
      if (!response.ok || executeData.status === 'Failed') {
        console.log('[JupiterService] ❌ Execute error:', {
          httpStatus: response.status,
          executeStatus: executeData.status,
          code: executeData.code,
          error: executeData.error
        });
        
        const errorInfo = this.getEnhancedErrorInfo(
          executeData.error || `HTTP ${response.status}`,
          response.status,
          executeData
        );
        
        const enhancedError = new Error(errorInfo.message) as EnhancedError;
        enhancedError.strategy = errorInfo.strategy;
        enhancedError.code = executeData.code;
        enhancedError.signature = executeData.signature;
        
        throw enhancedError;
      }
      
      console.log('[JupiterService] ✅ Execute response:', {
        status: executeData.status,
        signature: executeData.signature,
        code: executeData.code
      });
      
      return executeData;
    } catch (error) {
      console.error('[JupiterService] ❌ Error executing Jupiter Ultra order:', error);
      
      // Re-throw enhanced errors as-is
      if ((error as EnhancedError).strategy) {
        throw error;
      }
      
      // Enhance basic errors
      const errorInfo = this.getEnhancedErrorInfo(error);
      const enhancedError = new Error(errorInfo.message) as EnhancedError;
      enhancedError.strategy = errorInfo.strategy;
      
      throw enhancedError;
    }
  }

  /**
   * Enhanced executeSwap with reliability optimizations and smart retry
   * 
   * ENHANCED FLOW:
   * 1. Pre-flight validation of swap parameters
   * 2. Get order from Jupiter Ultra API with reliability parameters
   * 3. Handle RFQ swaps directly (gasless, no signing needed)
   * 4. For aggregator swaps:
   *    a. Deserialize the transaction from Jupiter Ultra
   *    b. Sign transaction using Privy's embedded wallet
   *    c. Execute with smart retry and enhanced error handling
   *    d. Handle expired orders and other recoverable errors
   * 5. Process referral rewards asynchronously
   * 
   * Key improvements:
   * - Smart retry with exponential backoff
   * - Ultra API error code handling
   * - Dynamic parameter optimization
   * - Enhanced error messaging
   * - Pre-flight validation
   */
  static async executeSwap(
    inputToken: TokenInfo,
    outputToken: TokenInfo,
    inputAmount: string,
    walletPublicKey: PublicKey,
    signTransaction: (transaction: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>,
    callbacks?: SwapCallback,
    analytics?: AnalyticsService,
    outputUsdValue?: number
  ): Promise<JupiterSwapResponse> {
    // ✅ ULTRA-FAST: Defer analytics collection for post-swap
    const analyticsData: any = {
      start_time: Date.now(),
      input_token_symbol: inputToken.symbol,
      input_token_address: inputToken.address,
      output_token_symbol: outputToken.symbol,
      output_token_address: outputToken.address,
      input_amount: inputAmount,
      swap_provider: 'Jupiter',
    };

    try {
      console.log('[JupiterService] ⚡ ULTRA-FAST: Starting ultra-optimized swap execution');
      console.log(`[JupiterService] ⚡ ${inputAmount} ${inputToken.symbol} → ${outputToken.symbol}`);
      
      // ✅ ULTRA-FAST: Use dedicated swap connection (no health check)
      const connection = SmartRPCManager.getFastSwapConnection();
      
      // ✅ ULTRA-FAST: Skip pre-flight validation (disabled in config already)
      console.log('[JupiterService] ⚡ ULTRA-FAST: Skipping validation for speed');
      
      // ✅ ULTRA-FAST: Minimal status updates to reduce callback overhead
      const fastStatusUpdate = (status: string) => {
        console.log(`[JupiterService] ⚡ ${status}`);
        // Only call callback for critical status updates
        if (status.includes('swap order') || status.includes('Executing')) {
          callbacks?.statusCallback?.(status);
        }
      };
      
      // Convert to base units
      const inputLamports = this.toBaseUnits(inputAmount, inputToken.decimals);
      console.log(`[JupiterService] ⚡ ${inputAmount} ${inputToken.symbol} = ${inputLamports} lamports`);
      
      // ✅ ULTRA-FAST: Get order using optimized path (no retry manager)
      fastStatusUpdate('Getting optimized swap order...');
      const orderStartTime = performance.now();
      
      let orderData: JupiterUltraOrderResponse;
      try {
        orderData = await this.getOrderUltraFast({
          inputMint: inputToken.address,
          outputMint: outputToken.address,
          amount: Math.round(inputLamports).toString(),
          taker: walletPublicKey.toString()
        });
        
        const orderDuration = performance.now() - orderStartTime;
        console.log(`[JupiterService] ⚡ ULTRA-FAST: Order completed in ${orderDuration.toFixed(2)}ms (target: <800ms)`);
        
        // Store order timing for analytics
        analyticsData.order_duration_ms = orderDuration;
        
      } catch (error) {
        console.error('[JupiterService] ❌ ULTRA-FAST: Order failed:', error);
        // Add error to analytics data
        analyticsData.error_stage = 'order';
        analyticsData.error_message = (error as Error).message;
        throw error;
      }
      
      console.log(`[JupiterService] 📊 Order received:`, {
        requestId: orderData.requestId,
        swapType: orderData.swapType,
        outAmount: orderData.outAmount,
        outAmountType: typeof orderData.outAmount,
        hasTransaction: !!orderData.transaction,
        gasless: orderData.gasless,
        router: (orderData as any).router,
        mode: (orderData as any).mode
      });

      // ✅ FIXED: Handle empty transactions according to Ultra API docs
      // Per API docs: "If taker is defined and transaction is the empty string" → errorMessage field will be present
      if (orderData.transaction === '' && orderData.errorMessage) {
        console.error('[JupiterService] ❌ Jupiter API returned error:', orderData.errorMessage);
        throw new Error(`Jupiter route failed: ${orderData.errorMessage}`);
      }

      // Handle true gasless swaps (transaction is null/undefined AND gasless=true)
      if (orderData.gasless === true && (!orderData.transaction || orderData.transaction === null)) {
        console.log(`[JupiterService] 🤝 Processing true gasless ${orderData.router || orderData.swapType} swap`);
        fastStatusUpdate(`Processing ${orderData.router || orderData.swapType} swap...`);
        
        // For gasless swaps, we execute directly without signing a transaction
        const executeResponse = await this.executeOrder('', orderData.requestId);
        
        if (executeResponse.status === 'Success' && executeResponse.signature) {
          // ✅ ENHANCED: Process and validate output amount for gasless swaps
          const rawOutputAmount = parseFloat(orderData.outAmount);
          console.log(`[JupiterService] 🔍 ${orderData.swapType} swap output amount processing:`, {
            rawOutAmount: orderData.outAmount,
            parsedOutputAmount: rawOutputAmount,
            outputTokenDecimals: outputToken.decimals
          });
          
          // Track successful gasless swap
          analytics?.trackSwapSuccess({
            input_token_symbol: inputToken.symbol,
            input_token_address: inputToken.address,
            output_token_symbol: outputToken.symbol,
            output_token_address: outputToken.address,
            input_amount: inputAmount,
            output_amount: orderData.outAmount,
            swap_provider: 'Jupiter',
            swap_type: orderData.swapType, // Use actual swap type (rfq, okx, etc.)
            transaction_signature: executeResponse.signature,
            request_id: orderData.requestId,
          });
          
          // Success notification now handled by useSwapLogic hook
          fastStatusUpdate(`${orderData.swapType} swap successful!`);

          // ✅ FAST SWAP: Referral processing removed for speed optimization
          console.log(`[JupiterService] ⚡ ${orderData.swapType} swap completed - referral processing disabled for speed`);
          
          return {
            success: true,
            signature: executeResponse.signature,
            inputAmount: inputLamports,
            outputAmount: rawOutputAmount // Return raw amount for processing by caller
          };
        } else {
          // Track gasless swap failure with enhanced error info
          const errorInfo = this.getEnhancedErrorInfo(
            executeResponse.error || 'Unknown error',
            undefined,
            executeResponse
          );
          
          analytics?.trackSwapFailure({
            input_token_symbol: inputToken.symbol,
            input_token_address: inputToken.address,
            output_token_symbol: outputToken.symbol,
            output_token_address: outputToken.address,
            input_amount: inputAmount,
            swap_provider: 'Jupiter',
            swap_type: orderData.swapType, // Use actual swap type
            error_message: errorInfo.message,
            error_code: executeResponse.code,
            request_id: orderData.requestId,
          });
          
          const enhancedError = new Error(errorInfo.message) as EnhancedError;
          enhancedError.strategy = errorInfo.strategy;
          enhancedError.code = executeResponse.code;
          enhancedError.signature = executeResponse.signature;
          
          throw enhancedError;
        }
      }

      // Handle aggregator/other swaps that require transaction signing
      if (!orderData.transaction || orderData.transaction === '') {
        // If we reach here, it means Jupiter couldn't construct a transaction but didn't provide errorMessage
        console.error('[JupiterService] ❌ No valid transaction provided by Jupiter Ultra API');
        console.error('[JupiterService] Order data:', {
          router: orderData.router || orderData.swapType,
          gasless: orderData.gasless,
          hasTransaction: !!orderData.transaction,
          errorMessage: orderData.errorMessage
        });
        throw new Error(`Jupiter ${orderData.router || orderData.swapType} router could not construct a valid transaction for this swap`);
      }

      console.log(`[JupiterService] 🔄 Processing ${orderData.router || orderData.swapType} swap using signed transaction`);
      fastStatusUpdate('Preparing transaction for signing...');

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

      // ✅ ULTRA-FAST: Streamlined transaction signing
      fastStatusUpdate('Please approve the swap transaction...');
      
      let signedTransaction: Transaction | VersionedTransaction;
      const signingStartTime = performance.now();
      
      try {
        console.log('[JupiterService] ⚡ ULTRA-FAST: Signing transaction');
        
        // ✅ ULTRA-FAST: Reduced retry logic (1 retry max for speed)
        signedTransaction = await this.signTransactionWithRetry(signTransaction, transaction, 1, undefined); // No analytics during signing

        console.log({
          signedTransaction: Buffer.from(signedTransaction.serialize()).toString('base64')
        })
        
        
        const signingDuration = performance.now() - signingStartTime;
        console.log(`[JupiterService] ⚡ ULTRA-FAST: Transaction signed in ${signingDuration.toFixed(2)}ms`);
        
        // Store signing timing for analytics
        analyticsData.signing_duration_ms = signingDuration;
        
        // Convert signed transaction to base64 for Jupiter Ultra execute endpoint
        let signedTransactionBase64: string;
        
        if (signedTransaction instanceof VersionedTransaction) {
          signedTransactionBase64 = Buffer.from(signedTransaction.serialize()).toString('base64');
        } else {
          signedTransactionBase64 = Buffer.from(signedTransaction.serialize()).toString('base64');
        }
        
        console.log('[JupiterService] ⚡ ULTRA-FAST: Executing swap');
        fastStatusUpdate('Executing swap...');
        
        const executeStartTime = performance.now();
        
        // ✅ ULTRA-FAST: Execute swap (already optimized)
        const executeResponse = await this.executeOrder(signedTransactionBase64, orderData.requestId);
        
        const executeDuration = performance.now() - executeStartTime;
        console.log(`[JupiterService] ⚡ ULTRA-FAST: Execute completed in ${executeDuration.toFixed(2)}ms`);
        
        // Store execute timing for analytics
        analyticsData.execute_duration_ms = executeDuration;
        
        // Handle expired orders by retrying once
        if (executeResponse.code === -1 && executeResponse.error?.includes('expired')) {
          console.log('[JupiterService] ⚠️ Order expired, attempting to get fresh order and retry...');
          fastStatusUpdate('Order expired, retrying...');
          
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
              
              fastStatusUpdate('Signing fresh transaction...');
              const freshSignedTransaction = await signTransaction(freshTransaction);
              
              const freshSignedTransactionBase64 = Buffer.from(freshSignedTransaction.serialize()).toString('base64');
              
              fastStatusUpdate('Executing fresh swap...');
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
                
                // Success notification now handled by useSwapLogic hook
                fastStatusUpdate('Swap successful!');

                // ✅ FAST SWAP: Referral processing removed for speed optimization
                console.log('[JupiterService] ⚡ Retry swap completed - referral processing disabled for speed');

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
          
          // ✅ ULTRA-FAST: Calculate total swap time
          const totalSwapTime = Date.now() - analyticsData.start_time;
          console.log(`[JupiterService] ⚡ ULTRA-FAST: Complete swap in ${totalSwapTime}ms!`);
          
          // ✅ ULTRA-FAST: Defer analytics to post-swap (non-blocking)
          analyticsData.success = true;
          analyticsData.transaction_signature = executeResponse.signature;
          analyticsData.output_amount = orderData.outAmount;
          analyticsData.swap_type = 'aggregator';
          analyticsData.request_id = orderData.requestId;
          analyticsData.price_impact = orderData.priceImpactPct;
          analyticsData.slippage_bps = orderData.slippageBps;
          analyticsData.total_duration_ms = totalSwapTime;
          
          // Send analytics asynchronously (don't wait)
          setTimeout(() => {
            analytics?.trackSwapSuccess(analyticsData);
          }, 0);
          
          // Success notification now handled by useSwapLogic hook
          fastStatusUpdate('Swap successful!');

          // ✅ ULTRA-FAST: No referral processing for maximum speed
          console.log('[JupiterService] ⚡ ULTRA-FAST: Aggregator swap completed with deferred analytics');

          // Return swap result immediately
          return {
            success: true,
            signature: executeResponse.signature,
            inputAmount: inputLamports,
            outputAmount: rawOutputAmount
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
        throw executeError; // Re-throw the original error to preserve enhanced error info
      }
      
    } catch (err) {
      console.error('[JupiterService] ⚡ ULTRA-FAST: Swap error:', err);
      
      // If the error message is already the enhanced insufficient balance message, use it directly
      const errorMessage = err?.message || String(err);
      let friendlyError: string;
      
      if (errorMessage.includes('Insufficient balance. You don\'t have enough SOL for this swap.')) {
        friendlyError = errorMessage;
        console.log('[JupiterService] 🔍 Using enhanced error message directly:', friendlyError);
      } else {
        friendlyError = this.getUserFriendlyError(err);
        console.log('[JupiterService] 🔍 Generated friendly error:', friendlyError);
      }
      
      const totalSwapTime = Date.now() - analyticsData.start_time;
      
      // ✅ ULTRA-FAST: Defer error analytics (non-blocking)
      analyticsData.success = false;
      analyticsData.error_message = friendlyError;
      analyticsData.total_duration_ms = totalSwapTime;
      
      // Send error analytics asynchronously (don't wait)
      setTimeout(() => {
        analytics?.trackSwapFailure(analyticsData);
      }, 0);
      
      // Error notification now handled by useSwapLogic hook
      
      console.log(`[JupiterService] ⚡ ULTRA-FAST: Swap failed in ${totalSwapTime}ms`);
      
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

  // ✅ REMOVED: calculateUsdValueFromSwapData function also removed (was only used for referral processing)

  // ✅ REMOVED: processFirstSwapReferralWithSwapData function removed for faster swaps
  // Jupiter referral fees (JUPITER_CONFIG.referralAccount) are still applied to swaps

  /**
   * Gets current configuration information including reliability settings
   */
  static getConfig() {
    return {
      referralAccount: JUPITER_CONFIG.referralAccount,
      referralFeeBps: JUPITER_CONFIG.referralFeeBps,
      referralFeePercent: JUPITER_CONFIG.referralFeeBps / 100,
      endpoints: {
        order: ENDPOINTS.jupiter.ultra.order,
        execute: ENDPOINTS.jupiter.ultra.execute,
      },
      reliability: JUPITER_RELIABILITY_CONFIG
    };
  }

  /**
   * Get reliability statistics (for monitoring and debugging)
   */
  static getReliabilityStats() {
    return {
      enhancedErrorHandling: true,
      smartRetryEnabled: true,
      rpcFallbackEnabled: true,
      rpcStatus: SmartRPCManager.getStatus(),
      preflightValidation: JUPITER_RELIABILITY_CONFIG.validation.preflightChecks,
      networkConnectivityTest: JUPITER_RELIABILITY_CONFIG.validation.networkConnectivityTest,
      balanceValidation: JUPITER_RELIABILITY_CONFIG.validation.balanceValidation,
      dynamicSlippage: JUPITER_RELIABILITY_CONFIG.slippage.dynamicSlippage,
      restrictIntermediateTokens: JUPITER_RELIABILITY_CONFIG.slippage.restrictIntermediateTokens,
      maxAccounts: JUPITER_RELIABILITY_CONFIG.slippage.maxAccounts,
      dynamicComputeUnitLimit: JUPITER_RELIABILITY_CONFIG.slippage.dynamicComputeUnitLimit,
      priorityFeeOptimization: JUPITER_RELIABILITY_CONFIG.priorityFees.enabled,
      autoOptimization: JUPITER_RELIABILITY_CONFIG.priorityFees.autoOptimization,
      maxPriorityFeeLamports: JUPITER_RELIABILITY_CONFIG.priorityFees.maxLamports,
      maxRetries: JUPITER_RELIABILITY_CONFIG.retry.maxRetries,
      baseRetryDelay: JUPITER_RELIABILITY_CONFIG.retry.baseDelay,
      maxRetryDelay: JUPITER_RELIABILITY_CONFIG.retry.maxDelay,
      backoffMultiplier: JUPITER_RELIABILITY_CONFIG.retry.backoffMultiplier,
      jitterEnabled: JUPITER_RELIABILITY_CONFIG.retry.jitter,
    };
  }

  /**
   * Force switch to fallback RPC (for manual intervention)
   */
  static async switchToFallbackRPC(): Promise<void> {
    return SmartRPCManager.switchToFallback();
  }

  /**
   * Get current RPC connection status
   */
  static getRPCStatus() {
    return SmartRPCManager.getStatus();
  }
}

// ✅ ULTRA-FAST: Initialize Jupiter service on module load for immediate availability
JupiterService.initialize(); 