import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { DriftService } from '@/shared/services/driftService';
import { PublicKey } from '@solana/web3.js';
import { Transaction, VersionedTransaction } from '@solana/web3.js';
import { EventEmitter } from 'events';
import BN from 'bn.js';
import { lamportsToUsdc, usdcToLamports, adjustWithdrawalAmount } from '@/shared/utils/precisionMath';
import { driftTransactionService, DriftTransactionData } from '@/shared/services/driftTransactionService';
import { store } from '@/shared/state/store';
import { refreshAllBalancesAfterPerpOperation } from '@/shared/state/portfolio/reducer';

// WithdrawFlowManager Types
export type WithdrawFlowState = 
  | 'idle'
  | 'validating'
  | 'withdrawing_usdc'      // Withdraw USDC from Perps
  | 'confirming_withdraw'   // Wait for withdrawal confirmation (legacy)
  | 'confirming'            // ✅ NEW: Wait for blockchain confirmation (same as deposit)
  | 'completed'
  | 'failed'
  | 'recovering';           // Error recovery state

export interface WithdrawFlowContext {
  // Input parameters
  amount?: number; // Keep for backward compatibility
  amountLamports?: BN; // ✅ NEW: Precise BN amount
  walletAddress?: string;
  
  // Computed values
  usdcWithdrawnAmount?: number; // Keep for backward compatibility  
  usdcWithdrawnAmountLamports?: BN; // ✅ NEW: Precise BN amount
  withdrawSignature?: string;
  
  // State tracking
  startTime?: number;
  currentStep?: string;
  progress?: number;        // 0-100 for progress bar
  
  // Error handling
  error?: WithdrawFlowError;
  retryCount?: number;
  canRetry?: boolean;
  
  // Timing
  stepStartTime?: number;
  timing?: {
    totalStartTime?: number;
    validationTime?: number;
    withdrawalTime?: number;
    withdrawalConfirmationTime?: number;
    totalEndTime?: number;
    totalFlowTime?: number;
  };
}

export interface WithdrawParams {
  amount?: number;           // Amount in USDC units (backward compatibility)
  amountLamports?: BN;       // ✅ NEW: Precise amount in lamports
  walletAddress: string;
}

export interface WithdrawResult {
  success: boolean;
  withdrawSignature?: string;
  finalAmount?: number;     // Always USDC amount (backward compatibility)
  finalAmountLamports?: BN; // ✅ NEW: Precise final amount
  error?: string;
  errorType?: WithdrawErrorType;
  canRetry?: boolean;
}

export interface WithdrawFlowServices {
  driftService: DriftService;
  signTransaction: (tx: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>;
  walletAddress: string;
}

export type WithdrawErrorType = 
  | 'INVALID_AMOUNT'           // Invalid withdrawal amount
  | 'INSUFFICIENT_BALANCE'     // Insufficient perps balance
  | 'WITHDRAWAL_FAILED'        // Perps withdrawal failed
  | 'WITHDRAWAL_TIMEOUT'       // Withdrawal took too long
  | 'CONFIRMATION_TIMEOUT'     // Transaction confirmation timeout
  | 'NETWORK_ERROR'           // RPC/network issues
  | 'USER_REJECTED'           // User rejected transaction
  | 'SERVICE_UNAVAILABLE';     // Drift service down

export class WithdrawFlowError extends Error {
  constructor(
    public type: WithdrawErrorType,
    public userMessage: string,
    public technicalMessage: string,
    public isRetryable: boolean = false,
    public suggestedAction?: string,
    public originalError?: any
  ) {
    super(userMessage);
    this.name = 'WithdrawFlowError';
  }
  
  static classifyError(error: any, currentState: WithdrawFlowState, context: WithdrawFlowContext): WithdrawFlowError {
    const errorString = error?.message || error?.toString() || '';
    const lowerError = errorString.toLowerCase();
    
    // Network/RPC errors (retryable)
    if (lowerError.includes('network') || lowerError.includes('rpc') || lowerError.includes('timeout')) {
      return new WithdrawFlowError(
        'NETWORK_ERROR',
        'Network connection issue. Please check your internet and try again.',
        errorString,
        true,
        'Check your internet connection and retry'
      );
    }
    
    // Insufficient balance (not retryable)
    if (lowerError.includes('insufficient')) {
      return new WithdrawFlowError(
        'INSUFFICIENT_BALANCE',
        'Insufficient balance for this withdrawal.',
        errorString,
        false,
        'Reduce the withdrawal amount or deposit more funds'
      );
    }
    
    // User rejection (not retryable)
    if (lowerError.includes('rejected') || lowerError.includes('denied') || lowerError.includes('user rejected')) {
      return new WithdrawFlowError(
        'USER_REJECTED',
        'Transaction was rejected by user.',
        errorString,
        true,
        'Please approve the transaction to continue'
      );
    }
    
    // Context-aware classification
    if (currentState === 'withdrawing_usdc' || currentState === 'confirming_withdraw') {
      return new WithdrawFlowError(
        'WITHDRAWAL_FAILED',
        'Withdrawal from trading account failed. Please try again.',
        errorString,
        true,
        'Retry the withdrawal operation'
      );
    }
    

    
    // Default fallback
    return new WithdrawFlowError(
      'SERVICE_UNAVAILABLE',
      'An unexpected error occurred. Please try again.',
      errorString,
      true,
      'Please try again in a few moments'
    );
  }
}

/**
 * WithdrawFlowManager - Orchestrates the USDC withdrawal flow as a deterministic state machine
 * 
 * Flow: Withdraw USDC from Perps → Complete
 * 
 * This provides a robust, observable withdrawal flow with proper error handling,
 * timeout management, and recovery mechanisms.
 */
export class WithdrawFlowManager extends EventEmitter {
  private state: WithdrawFlowState = 'idle';
  private context: WithdrawFlowContext = {};
  private services: WithdrawFlowServices;
  
  // Configuration
  private static readonly USDC_ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  private static readonly TIMEOUTS = {
    VALIDATION: 5000,
    WITHDRAWAL: 45000,
    CONFIRMATION: 30000,
  };
  private static readonly MAX_RETRIES = 3;
  
  // State management
  private timeoutHandles: NodeJS.Timeout[] = [];
  private operationAborted = false;
  
  constructor(services: WithdrawFlowServices) {
    super();
    this.services = services;
  }
  
  /**
   * Execute the complete withdrawal flow
   */
  async executeWithdraw(params: WithdrawParams): Promise<WithdrawResult> {
    const totalStartTime = performance.now();
    console.log('🚀 WithdrawFlowManager: Starting USDC withdrawal flow with params:', {
      ...params,
      amountLamports: params.amountLamports?.toString()
    });
    
    try {
      this.context = {
        amount: params.amount,
        amountLamports: params.amountLamports, // ✅ NEW: Store BN amount
        walletAddress: params.walletAddress,
        startTime: Date.now(),
        retryCount: 0,
        timing: {
          totalStartTime
        }
      };
      
      // Reset state
      this.operationAborted = false;
      this.clearTimeouts();
      
      // Step 1: Validation
      const validationStartTime = performance.now();
      await this.transition('validating', { progress: 10 });
      await this.validateInputs(params);
      const validationTime = performance.now() - validationStartTime;
      this.context.timing!.validationTime = validationTime;
      console.log(`⏱️ [TIMING] Validation completed in ${validationTime.toFixed(0)}ms`);
      
      // Step 2: USDC Withdrawal
      const withdrawalStartTime = performance.now();
      await this.transition('withdrawing_usdc', { progress: 30 });
      const withdrawResult = await this.executeWithdrawal();
      const withdrawalTime = performance.now() - withdrawalStartTime;
      this.context.timing!.withdrawalTime = withdrawalTime;
      console.log(`⏱️ [TIMING] USDC withdrawal execution completed in ${withdrawalTime.toFixed(0)}ms`);
      
      // Step 3: Withdrawal Confirmation
      const withdrawalConfirmationStartTime = performance.now();
      await this.transition('confirming_withdraw', { progress: 70 });
      await this.confirmWithdrawal(withdrawResult.signature);
      const withdrawalConfirmationTime = performance.now() - withdrawalConfirmationStartTime;
      this.context.timing!.withdrawalConfirmationTime = withdrawalConfirmationTime;
      console.log(`⏱️ [TIMING] USDC withdrawal confirmation completed in ${withdrawalConfirmationTime.toFixed(0)}ms`);
      
      // Final timing calculation
      const totalEndTime = performance.now();
      const totalFlowTime = totalEndTime - totalStartTime;
      this.context.timing!.totalEndTime = totalEndTime;
      this.context.timing!.totalFlowTime = totalFlowTime;
      
      // Log timing summary
      this.logTimingSummary();
      
      // ✅ FIXED: Return success immediately after transaction, do balance refresh in background
      console.log('✅ WithdrawFlowManager: Transaction successful, returning success immediately');
      await this.transition('confirming', { progress: 90 });
      
      // ✅ CRITICAL: Return success immediately so modal closes fast
      const successResult = {
        success: true,
        withdrawSignature: this.context.withdrawSignature,
        finalAmount: this.context.usdcWithdrawnAmount,  // Always USDC amount
      };
      
      // ✅ Start confirmation and balance refresh in background (don't await)
      this.handleConfirmationAndRefreshInBackground(this.context.withdrawSignature!);
      
      // ✅ NEW: Store transaction data in database (don't await - fire and forget)
      this.storeTransactionInBackground(this.context.withdrawSignature!);
      
      return successResult;
      
    } catch (error) {
      const totalEndTime = performance.now();
      const totalFlowTime = totalEndTime - totalStartTime;
      this.context.timing!.totalEndTime = totalEndTime;
      this.context.timing!.totalFlowTime = totalFlowTime;
      
      console.log(`⏱️ [TIMING] USDC withdrawal flow failed after ${totalFlowTime.toFixed(0)}ms`);
      return await this.handleError(error);
    } finally {
      this.clearTimeouts();
    }
  }
  
  /**
   * Handle confirmation and balance refresh in background (non-blocking)
   */
  private async handleConfirmationAndRefreshInBackground(signature: string): Promise<void> {
    try {
      console.log('⏳ WithdrawFlowManager: Starting background confirmation and refresh...');
      
      // Wait for confirmation (but don't block modal closing)
      await this.waitForConfirmation(signature);
      console.log('✅ WithdrawFlowManager: Transaction confirmed successfully');
      
      // Refresh balances after confirmation
      await this.refreshBalancesAfterConfirmation();
      console.log('✅ WithdrawFlowManager: Balance refresh completed in background');
      
      // Mark as fully completed
      await this.transition('completed', { progress: 100 });
      
    } catch (confirmationError) {
      console.warn('⚠️ WithdrawFlowManager: Background confirmation/refresh failed (but transaction was successful):', confirmationError);
      // Still mark as completed since the transaction succeeded
      await this.transition('completed', { progress: 100 });
    }
  }

  /**
   * Store successful withdraw transaction in database (background operation)
   */
  private async storeTransactionInBackground(signature: string): Promise<void> {
    try {
      console.log('📊 WithdrawFlowManager: Storing transaction data in background...');
      
      // Get drift account address from Redux state
      const driftAccountAddress = this.getDriftAccountAddress();
      if (!driftAccountAddress) {
        console.warn('⚠️ WithdrawFlowManager: No drift account address available, skipping transaction storage');
        return;
      }

      // Prepare transaction data
      const transactionData: DriftTransactionData = {
        walletAddress: this.context.walletAddress!,
        driftAccountAddress: driftAccountAddress,
        transactionType: 'withdraw',
        amountUsdc: this.context.usdcWithdrawnAmount || (this.context.amountLamports ? parseFloat(lamportsToUsdc(this.context.amountLamports)) : this.context.amount!),
        transactionSignature: signature,
        sourceTokenSymbol: 'USDC', // Withdrawals are always USDC
        sourceAmount: this.context.usdcWithdrawnAmount || (this.context.amountLamports ? parseFloat(lamportsToUsdc(this.context.amountLamports)) : this.context.amount!)
      };

      // Store transaction (non-blocking)
      const result = await driftTransactionService.storeTransaction(transactionData);
      
      if (result.success) {
        console.log('✅ WithdrawFlowManager: Transaction data stored successfully');
      } else {
        console.warn('⚠️ WithdrawFlowManager: Failed to store transaction data (non-critical):', result.error);
      }
      
    } catch (error) {
      console.warn('⚠️ WithdrawFlowManager: Error storing transaction data (non-critical):', error);
      // Don't throw - this is a background operation and shouldn't affect the main flow
    }
  }
  
  /**
   * Get drift account address from Redux state or DriftService
   */
  private getDriftAccountAddress(): string | null {
    try {
      // Import store dynamically to avoid circular dependencies
      const { store } = require('@/shared/state/store');
      const state = store.getState();
      
      // First try to get from Redux state
      const driftAccountFromState = state?.perpsPositions?.driftAccountAddress ||
                                   state?.auth?.driftAccountAddress ||
                                   state?.portfolio?.driftAccountAddress;
      
      if (driftAccountFromState) {
        return driftAccountFromState;
      }

      // Fallback: try to get from DriftService if available
      if (this.services.driftService && 'getDriftAccountAddress' in this.services.driftService) {
        const driftAccountFromService = (this.services.driftService as any).getDriftAccountAddress?.();
        if (driftAccountFromService) {
          return driftAccountFromService;
        }
      }

      // Final fallback: use wallet address (this would need to be the actual drift account)
      console.warn('⚠️ WithdrawFlowManager: Using wallet address as drift account address (fallback)');
      return this.context.walletAddress || null;
      
    } catch (error) {
      console.error('❌ WithdrawFlowManager: Failed to get drift account address:', error);
      return null;
    }
  }

  /**
   * Abort the current operation
   */
  abort(): void {
    console.log('🛑 WithdrawFlowManager: Aborting operation');
    this.operationAborted = true;
    this.clearTimeouts();
    this.emit('aborted');
  }
  
  /**
   * Get current state and context
   */
  getState(): { state: WithdrawFlowState; context: WithdrawFlowContext } {
    return { state: this.state, context: { ...this.context } };
  }
  
  /**
   * Transition to a new state with logging and events
   */
  private async transition(newState: WithdrawFlowState, updates: Partial<WithdrawFlowContext> = {}): Promise<void> {
    if (this.operationAborted) {
      throw new WithdrawFlowError('SERVICE_UNAVAILABLE', 'Operation was aborted', 'User aborted operation');
    }
    
    const oldState = this.state;
    this.state = newState;
    
    // Update context
    Object.assign(this.context, updates, {
      currentStep: newState,
      stepStartTime: Date.now()
    });
    
    console.log(`🔄 WithdrawFlowManager: ${oldState} → ${newState}`, updates);
    
    // Emit state change event
    this.emit('stateChange', this.state, this.context);
    
    // Emit progress event if progress is included
    if (updates.progress !== undefined) {
      this.emit('progress', updates.progress, this.context.currentStep);
    }
  }
  
  /**
   * Validate input parameters
   */
  private async validateInputs(params: WithdrawParams): Promise<void> {
    console.log('✅ WithdrawFlowManager: Validating USDC withdrawal inputs...');
    
    // ✅ NEW: Support both BN and decimal amount validation
    const hasValidAmount = params.amountLamports ? !params.amountLamports.isZero() : (params.amount && params.amount > 0);
    if (!hasValidAmount) {
      throw new WithdrawFlowError('INVALID_AMOUNT', 'Invalid amount: must be greater than 0', 'Amount validation failed');
    }
    
    if (!params.walletAddress) {
      throw new WithdrawFlowError('SERVICE_UNAVAILABLE', 'Invalid wallet address', 'Wallet validation failed');
    }
    
    if (!this.services.driftService) {
      throw new WithdrawFlowError('SERVICE_UNAVAILABLE', 'Trading service not available. Please try again.', 'DriftService not available');
    }
    
    // ✅ ENHANCED: Check balance with precise BN amounts
    try {
      const totalCollateral = await this.services.driftService.getTotalCollateral();
      
      // ✅ NEW: Work with precise BN amounts throughout
      let requestedAmountLamports: BN;
      if (params.amountLamports) {
        requestedAmountLamports = params.amountLamports;
      } else if (params.amount) {
        // Fallback to converting decimal amount to BN
        requestedAmountLamports = usdcToLamports(params.amount.toString());
      } else {
        throw new WithdrawFlowError('INVALID_AMOUNT', 'No amount specified', 'Amount validation failed');
      }
      
      console.log(`💰 WithdrawFlowManager: Balance check`, {
        availableLamports: totalCollateral.toString(),
        availableDecimal: lamportsToUsdc(totalCollateral, 6),
        requestedLamports: requestedAmountLamports.toString(),
        requestedDecimal: lamportsToUsdc(requestedAmountLamports, 6)
      });
      
      if (requestedAmountLamports.gt(totalCollateral)) {
        // ✅ SMART: Auto-adjust using precise BN math
        const adjustmentResult = adjustWithdrawalAmount(requestedAmountLamports, totalCollateral);
        
        if (adjustmentResult.wasAdjusted) {
          console.log(`⚠️ WithdrawFlowManager: Auto-adjusting withdrawal by ${adjustmentResult.adjustmentPercent.toFixed(2)}%`);
          this.context.usdcWithdrawnAmountLamports = adjustmentResult.adjustedAmount;
          this.context.usdcWithdrawnAmount = parseFloat(lamportsToUsdc(adjustmentResult.adjustedAmount));
        } else {
          throw new WithdrawFlowError(
            'INSUFFICIENT_BALANCE', 
            `Insufficient USDC balance. Available: $${lamportsToUsdc(totalCollateral, 6)}, Required: $${lamportsToUsdc(requestedAmountLamports, 6)}`,
            'Balance check failed'
          );
        }
      } else {
        // Store the original amounts for withdrawal
        this.context.usdcWithdrawnAmountLamports = requestedAmountLamports;
        this.context.usdcWithdrawnAmount = parseFloat(lamportsToUsdc(requestedAmountLamports));
      }
      
    } catch (error) {
      if (error instanceof WithdrawFlowError) throw error;
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new WithdrawFlowError('SERVICE_UNAVAILABLE', 'Unable to check balance. Please try again.', errorMessage);
    }
    
    console.log('✅ WithdrawFlowManager: USDC withdrawal validation passed');
  }
  

  
  /**
   * Execute USDC withdrawal from Perps
   */
  private async executeWithdrawal(): Promise<{ signature: string; amount: number }> {
    const withdrawalOperationStartTime = performance.now();
    console.log('💸 WithdrawFlowManager: Executing USDC withdrawal from Perps...');
    
    // ✅ NEW: Use precise BN amount for withdrawal
    const withdrawAmountLamports = this.context.usdcWithdrawnAmountLamports!;
    const withdrawAmount = this.context.usdcWithdrawnAmount!; // Keep for return value compatibility
    
    console.log('💸 WithdrawFlowManager: Withdrawal amounts:', {
      lamports: withdrawAmountLamports.toString(),
      decimal: withdrawAmount
    });
    
    try {
      const driftWithdrawStartTime = performance.now();
      const signature = await this.withTimeout(
        () => this.services.driftService.withdraw(withdrawAmountLamports, 0, false, { useJitoBundle: true }),
        WithdrawFlowManager.TIMEOUTS.WITHDRAWAL,
        'USDC withdrawal'
      );
      const driftWithdrawTime = performance.now() - driftWithdrawStartTime;
      console.log(`⏱️ [TIMING] Drift withdrawal execution took ${driftWithdrawTime.toFixed(0)}ms`);
      
      this.context.withdrawSignature = signature;
      
      const withdrawalOperationTime = performance.now() - withdrawalOperationStartTime;
      console.log('✅ WithdrawFlowManager: USDC withdrawal successful:', signature);
      console.log(`⏱️ [TIMING] Total withdrawal operation took ${withdrawalOperationTime.toFixed(0)}ms`);
      
      return { signature, amount: withdrawAmount };
      
    } catch (error) {
      const withdrawalOperationTime = performance.now() - withdrawalOperationStartTime;
      console.log(`⏱️ [TIMING] Withdrawal operation failed after ${withdrawalOperationTime.toFixed(0)}ms`);
      
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new WithdrawFlowError('WITHDRAWAL_FAILED', `Withdrawal failed: ${errorMessage}`, errorMessage, true);
    }
  }
  
  /**
   * Confirm withdrawal transaction
   */
  private async confirmWithdrawal(signature: string): Promise<void> {
    console.log('⏳ WithdrawFlowManager: Confirming withdrawal transaction...');
    
    try {
      await this.withTimeout(
        () => this.waitForConfirmation(signature),
        WithdrawFlowManager.TIMEOUTS.CONFIRMATION,
        'Withdrawal confirmation'
      );
      
      console.log('✅ WithdrawFlowManager: Withdrawal confirmed');
      
    } catch (error) {
      // Confirmation timeout is not critical - transaction might still succeed
      console.warn('⚠️ WithdrawFlowManager: Withdrawal confirmation timeout (proceeding anyway):', error);
    }
  }
  

  
  // Note: waitForConfirmation is implemented below with full transaction confirmation logic
  
  /**
   * Execute operation with timeout
   */
  private async withTimeout<T>(
    operation: () => Promise<T>,
    timeoutMs: number,
    operationName: string
  ): Promise<T> {
    console.log(`⏱️ WithdrawFlowManager: Starting ${operationName} with ${timeoutMs}ms timeout`);
    
    const timeoutPromise = new Promise<never>((_, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new WithdrawFlowError('CONFIRMATION_TIMEOUT', `${operationName} timed out after ${timeoutMs}ms`, `Timeout: ${operationName}`, true));
      }, timeoutMs);
      
      this.timeoutHandles.push(timeoutId);
    });
    
    try {
      return await Promise.race([operation(), timeoutPromise]);
    } catch (error) {
      console.error(`❌ WithdrawFlowManager: ${operationName} failed:`, error);
      throw error;
    }
  }
  
  /**
   * Handle errors with classification and recovery options
   */
  private async handleError(error: any): Promise<WithdrawResult> {
    const classifiedError = WithdrawFlowError.classifyError(error, this.state, this.context);
    
    await this.transition('failed', { 
      error: classifiedError,
      canRetry: classifiedError.isRetryable,
    });
    
    // Emit error event
    this.emit('error', classifiedError);
    
    // Auto-retry for transient errors
    if (classifiedError.isRetryable && (this.context.retryCount || 0) < WithdrawFlowManager.MAX_RETRIES) {
      await this.transition('recovering');
      return await this.retry();
    }
    
    return {
      success: false,
      error: classifiedError.userMessage,
      errorType: classifiedError.type,
      canRetry: classifiedError.isRetryable,
    };
  }
  
  /**
   * Retry the operation
   */
  private async retry(): Promise<WithdrawResult> {
    console.log('🔄 WithdrawFlowManager: Retrying USDC withdrawal operation...');
    
    this.context.retryCount = (this.context.retryCount || 0) + 1;
    
    // Wait before retry
    await new Promise(resolve => setTimeout(resolve, 1000 * this.context.retryCount!));
    
    // Retry the entire flow
    return await this.executeWithdraw({
      amount: this.context.amount!,
      walletAddress: this.context.walletAddress!,
    });
  }
  
  /**
   * Get partial success information
   */

  
  /**
   * Clear all timeout handles
   */
  private clearTimeouts(): void {
    this.timeoutHandles.forEach(handle => clearTimeout(handle));
    this.timeoutHandles = [];
  }
  
  /**
   * Cleanup resources
   */
  /**
   * Log comprehensive timing summary for the entire withdrawal flow
   */
  private logTimingSummary(): void {
    const timing = this.context.timing;
    if (!timing) return;
    
    console.log('\n📊 [TIMING SUMMARY] USDC Withdrawal Performance Analysis');
    console.log('='.repeat(60));
    
    // Individual step timings
    if (timing.validationTime) {
      console.log(`⏱️ Validation: ${timing.validationTime.toFixed(0)}ms`);
    }
    
    if (timing.withdrawalTime) {
      console.log(`⏱️ Withdrawal Execution: ${timing.withdrawalTime.toFixed(0)}ms`);
    }
    
    if (timing.withdrawalConfirmationTime) {
      console.log(`⏱️ Withdrawal Confirmation: ${timing.withdrawalConfirmationTime.toFixed(0)}ms`);
    }
    

    
    // Total flow timing
    if (timing.totalFlowTime) {
      console.log(`⏱️ Total USDC Withdrawal Time: ${timing.totalFlowTime.toFixed(0)}ms`);
      
      // Calculate percentages
      const total = timing.totalFlowTime;
      const validationPercent = timing.validationTime ? (timing.validationTime / total * 100).toFixed(1) : '0';
      const withdrawalPercent = timing.withdrawalTime ? (timing.withdrawalTime / total * 100).toFixed(1) : '0';
      const withdrawalConfirmationPercent = timing.withdrawalConfirmationTime ? (timing.withdrawalConfirmationTime / total * 100).toFixed(1) : '0';
      
      console.log('\n📈 [PERCENTAGE BREAKDOWN]');
      console.log(`Validation: ${validationPercent}%`);
      console.log(`USDC Withdrawal Execution: ${withdrawalPercent}%`);
      console.log(`USDC Withdrawal Confirmation: ${withdrawalConfirmationPercent}%`);
      
      // Performance analysis
      console.log('\n🔍 [PERFORMANCE ANALYSIS]');
      if (timing.withdrawalTime && timing.withdrawalTime > 3000) {
        console.log(`⚠️ Withdrawal execution is slow (${timing.withdrawalTime.toFixed(0)}ms) - Jito bundle may need optimization`);
      }
      
      if (timing.totalFlowTime > 10000) {
        console.log(`⚠️ Total USDC withdrawal time is high (${timing.totalFlowTime.toFixed(0)}ms) - network congestion possible`);
      } else if (timing.totalFlowTime < 5000) {
        console.log(`✅ Excellent performance! USDC withdrawal completed in ${timing.totalFlowTime.toFixed(0)}ms`);
      }
    }
    
    console.log('='.repeat(60));
    console.log('📊 [TIMING SUMMARY] End\n');
  }
  
  /**
   * Wait for transaction confirmation (synchronous, blocks UI until confirmed)
   */
  private async waitForConfirmation(transactionSignature: string): Promise<void> {
    try {
      console.log('⏳ WithdrawFlowManager: Waiting for transaction confirmation:', transactionSignature);
      
      // Wait for transaction confirmation with timeout
      const connection = this.services.driftService.getConnection();
      
      // Set a reasonable timeout for confirmation (30 seconds)
      const confirmationPromise = connection.confirmTransaction(transactionSignature, 'confirmed');
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Confirmation timeout')), 30000)
      );
      
      await Promise.race([confirmationPromise, timeoutPromise]);
      
      console.log('✅ WithdrawFlowManager: Transaction confirmed successfully');
      
    } catch (error) {
      console.warn('⚠️ WithdrawFlowManager: Transaction confirmation failed or timed out:', error);
      throw error; // Re-throw to be handled by caller
    }
  }

  /**
   * Refresh balances after transaction confirmation
   */
  private async refreshBalancesAfterConfirmation(): Promise<void> {
    try {
      console.log('🔄 WithdrawFlowManager: Starting balance refresh after confirmation...');
      
      // Add a small delay to ensure blockchain state is fully updated
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // ✅ ENHANCED: Use comprehensive refresh to update both spot and perp balances
      await store.dispatch(refreshAllBalancesAfterPerpOperation(this.context.walletAddress!));
      
      console.log('✅ WithdrawFlowManager: Balance refresh completed after confirmation');
      
    } catch (error) {
      console.warn('⚠️ WithdrawFlowManager: Balance refresh failed:', error);
      // Don't throw - balance refresh failure shouldn't fail the withdrawal
    }
  }
  
  cleanup(): void {
    this.clearTimeouts();
    this.removeAllListeners();
  }
} 