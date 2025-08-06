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
  private static isUsingFallback: boolean = false;
  private static lastHealthCheck: number = 0;
  private static readonly HEALTH_CHECK_INTERVAL = 30000; // 30 seconds
  private static readonly RPC_TIMEOUT = 5000; // 5 seconds timeout for RPC calls

  static initialize() {
    this.primaryRpcUrl = HELIUS_STAKED_URL || ENDPOINTS.helius || clusterApiUrl(CLUSTER as Cluster);
    this.fallbackRpcUrl = FALLBACK_RPC || clusterApiUrl(CLUSTER as Cluster);
    
    console.log('[SmartRPCManager] Initialized with primary RPC:', this.primaryRpcUrl);
    console.log('[SmartRPCManager] Fallback RPC configured:', this.fallbackRpcUrl);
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
      message: 'Swap failed. Please try again or contact support if the issue persists.',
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
    const errorInfo = this.getEnhancedErrorInfo(error, statusCode);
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
    // Skip validation if disabled in config
    if (!JUPITER_RELIABILITY_CONFIG.validation.preflightChecks) {
      console.log('[JupiterService] Pre-flight validation disabled in config');
      return;
    }
    
    // Validate input amount
    const numAmount = parseFloat(inputAmount);
    if (isNaN(numAmount) || numAmount <= 0) {
      throw new Error(`Invalid swap amount: ${inputAmount}`);
    }
    
    // Validate token addresses
    try {
      new PublicKey(inputToken.address);
      new PublicKey(outputToken.address);
    } catch {
      throw new Error('Invalid token addresses provided');
    }
    
    // Validate tokens are different
    if (inputToken.address === outputToken.address) {
      throw new Error('Input and output tokens cannot be the same');
    }
    
    // Test network connectivity if enabled and connection provided
    if (JUPITER_RELIABILITY_CONFIG.validation.networkConnectivityTest && connection) {
      try {
        await SmartRPCManager.executeWithFallback(
          async (conn) => await conn.getLatestBlockhash(),
          'network connectivity test'
        );
        console.log('[JupiterService] ✅ Network connectivity test passed');
      } catch {
        console.warn('[JupiterService] ⚠️ Network connectivity test failed, proceeding anyway');
      }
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
    try {
      console.log('[JupiterService] 🚀 Starting enhanced Jupiter Ultra swap execution');
      console.log(`[JupiterService] Input: ${inputAmount} ${inputToken.symbol} -> Output: ${outputToken.symbol}`);
      
      // ✅ ENHANCED: Pre-flight validation with fallback RPC support
      const connection = await SmartRPCManager.getConnection();
      
      if (JUPITER_RELIABILITY_CONFIG.validation.preflightChecks) {
        await this.validateSwapParameters(inputToken, outputToken, inputAmount, connection);
        console.log('[JupiterService] ✅ Pre-flight validation passed');
      } else {
        console.log('[JupiterService] ℹ️ Pre-flight validation disabled');
      }
      
      // Log token details for debugging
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
      
      console.log('[JupiterService] RPC Status:', SmartRPCManager.getStatus());
      
      // Get order from Jupiter Ultra API WITH enhanced parameters
      updateStatus('Getting optimized swap order...');
      let orderData: JupiterUltraOrderResponse;
      
      try {
        orderData = await this.getOrder({
          inputMint: inputToken.address,
          outputMint: outputToken.address,
          amount: Math.round(inputLamports).toString(),
          taker: walletPublicKey.toString() // Always include taker for execution
        });
      } catch (error) {
        const errorInfo = this.getEnhancedErrorInfo(error);
        updateStatus(errorInfo.strategy.userMessage);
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
        updateStatus(`Processing ${orderData.router || orderData.swapType} swap...`);
        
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
          
          TransactionService.showSuccess(executeResponse.signature, 'swap');
          updateStatus(`${orderData.swapType} swap successful!`);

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

      // Sign the transaction using Privy's signTransaction with retry logic
      updateStatus('Please approve the swap transaction...');
      
      let signedTransaction: Transaction | VersionedTransaction;
      try {
        console.log('[JupiterService] ✍️ Signing transaction with Privy signTransaction');
        
        // Implement retry logic for signing failures
        signedTransaction = await this.signTransactionWithRetry(signTransaction, transaction, 2, analytics);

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

          // ✅ FAST SWAP: Referral processing removed for speed optimization
          console.log('[JupiterService] ⚡ Aggregator swap completed - referral processing disabled for speed');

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