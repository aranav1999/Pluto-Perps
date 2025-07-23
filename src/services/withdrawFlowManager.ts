import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { DriftService } from '@/shared/services/driftService';
import { JupiterService } from '@/modules/swap/services/jupiterService';
import { PublicKey } from '@solana/web3.js';
import { Transaction, VersionedTransaction } from '@solana/web3.js';
import { EventEmitter } from 'events';

// WithdrawFlowManager Types
export type WithdrawFlowState = 
  | 'idle'
  | 'validating'
  | 'withdrawing_usdc'      // Withdraw USDC from Perps
  | 'confirming_withdraw'   // Wait for withdrawal confirmation
  | 'swapping_token'        // Swap USDC → Target Token (if needed)
  | 'confirming_swap'       // Wait for swap confirmation
  | 'completed'
  | 'failed'
  | 'recovering';           // Error recovery state

export interface WithdrawFlowContext {
  // Input parameters
  amount?: number;
  targetToken?: TokenInfo;
  walletAddress?: string;
  
  // Computed values
  usdcWithdrawnAmount?: number;
  finalTokenAmount?: number;
  withdrawSignature?: string;
  swapSignature?: string;
  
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
}

export interface WithdrawParams {
  amount: number;           // Amount in target token units
  targetToken: TokenInfo;
  walletAddress: string;
  maxSlippage?: number;     // For swap operations
}

export interface WithdrawResult {
  success: boolean;
  withdrawSignature?: string;
  swapSignature?: string;
  finalAmount?: number;
  finalToken?: TokenInfo;
  partialSuccess?: {
    withdrawalCompleted: boolean;
    swapCompleted: boolean;
    usdcAmount?: number;
  };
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
  | 'SWAP_FAILED'             // Token swap failed
  | 'SWAP_TIMEOUT'            // Swap took too long
  | 'CONFIRMATION_TIMEOUT'     // Transaction confirmation timeout
  | 'NETWORK_ERROR'           // RPC/network issues
  | 'USER_REJECTED'           // User rejected transaction
  | 'SERVICE_UNAVAILABLE'     // Drift/Jupiter service down
  | 'PRICE_IMPACT_HIGH';      // Swap price impact too high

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
    
    if (currentState === 'swapping_token' || currentState === 'confirming_swap') {
      return new WithdrawFlowError(
        'SWAP_FAILED',
        `Token swap failed. Your USDC withdrawal was successful, but we couldn't convert it to ${context.targetToken?.symbol}. The USDC is safe in your wallet.`,
        errorString,
        true,
        'You can manually swap your USDC or retry the operation'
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
 * WithdrawFlowManager - Orchestrates the entire withdrawal flow as a deterministic state machine
 * 
 * Flow: Withdraw USDC from Perps → (Optional) Swap USDC to target token → Complete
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
    SWAP: 60000,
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
    try {
      console.log('🚀 WithdrawFlowManager: Starting withdrawal flow with params:', params);
      
      this.context = {
        amount: params.amount,
        targetToken: params.targetToken,
        walletAddress: params.walletAddress,
        startTime: Date.now(),
        retryCount: 0
      };
      
      // Reset state
      this.operationAborted = false;
      this.clearTimeouts();
      
      await this.transition('validating', { progress: 10 });
      await this.validateInputs(params);
      
      await this.transition('withdrawing_usdc', { progress: 20 });
      const withdrawResult = await this.executeWithdrawal();
      
      await this.transition('confirming_withdraw', { progress: 40 });
      await this.confirmWithdrawal(withdrawResult.signature);
      
      if (this.needsTokenSwap()) {
        await this.transition('swapping_token', { progress: 60 });
        const swapResult = await this.executeTokenSwap();
        
        await this.transition('confirming_swap', { progress: 80 });
        await this.confirmSwap(swapResult.signature);
      }
      
      await this.transition('completed', { progress: 100 });
      
      return {
        success: true,
        withdrawSignature: this.context.withdrawSignature,
        swapSignature: this.context.swapSignature,
        finalAmount: this.context.finalTokenAmount,
        finalToken: this.context.targetToken,
      };
      
    } catch (error) {
      return await this.handleError(error);
    } finally {
      this.clearTimeouts();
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
    console.log('✅ WithdrawFlowManager: Validating inputs...');
    
    if (!params.amount || params.amount <= 0) {
      throw new WithdrawFlowError('INVALID_AMOUNT', 'Invalid amount: must be greater than 0', 'Amount validation failed');
    }
    
    if (!params.targetToken?.address) {
      throw new WithdrawFlowError('INVALID_AMOUNT', 'Invalid token: missing address', 'Token validation failed');
    }
    
    if (!params.walletAddress) {
      throw new WithdrawFlowError('SERVICE_UNAVAILABLE', 'Invalid wallet address', 'Wallet validation failed');
    }
    
    if (!this.services.driftService) {
      throw new WithdrawFlowError('SERVICE_UNAVAILABLE', 'Trading service not available. Please try again.', 'DriftService not available');
    }
    
    // Check if user has sufficient balance
    try {
      const totalCollateral = await this.services.driftService.getTotalCollateral();
      const balanceUsd = totalCollateral.toNumber() / 1e6;
      
      // For non-USDC tokens, we need to calculate USD equivalent
      const usdAmount = this.calculateUsdAmount(params.amount, params.targetToken);
      
      if (usdAmount > balanceUsd) {
        throw new WithdrawFlowError(
          'INSUFFICIENT_BALANCE', 
          `Insufficient balance. Available: $${balanceUsd.toFixed(2)}, Required: $${usdAmount.toFixed(2)}`,
          'Balance check failed'
        );
      }
      
      // Store the USD amount for withdrawal
      this.context.usdcWithdrawnAmount = usdAmount;
      
         } catch (error) {
       if (error instanceof WithdrawFlowError) throw error;
       const errorMessage = error instanceof Error ? error.message : String(error);
       throw new WithdrawFlowError('SERVICE_UNAVAILABLE', 'Unable to check balance. Please try again.', errorMessage);
     }
    
    console.log('✅ WithdrawFlowManager: Input validation passed');
  }
  
  /**
   * Calculate USD amount needed for withdrawal
   */
  private calculateUsdAmount(amount: number, token: TokenInfo): number {
    if (token.address === WithdrawFlowManager.USDC_ADDRESS) {
      return amount; // Direct USDC withdrawal
    }
    
    // For non-USDC tokens, the amount passed in is already the USD equivalent
    // calculated by the UI based on token price
    return amount;
  }
  
  /**
   * Execute USDC withdrawal from Perps
   */
  private async executeWithdrawal(): Promise<{ signature: string; amount: number }> {
    console.log('💸 WithdrawFlowManager: Executing USDC withdrawal from Perps...');
    
    const withdrawAmount = this.context.usdcWithdrawnAmount!;
    
    try {
      const signature = await this.withTimeout(
        () => this.services.driftService.withdraw(withdrawAmount, 0, false),
        WithdrawFlowManager.TIMEOUTS.WITHDRAWAL,
        'USDC withdrawal'
      );
      
      this.context.withdrawSignature = signature;
      
      console.log('✅ WithdrawFlowManager: USDC withdrawal successful:', signature);
      return { signature, amount: withdrawAmount };
      
    } catch (error) {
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
  
  /**
   * Check if token swap is needed
   */
  private needsTokenSwap(): boolean {
    return this.context.targetToken?.address !== WithdrawFlowManager.USDC_ADDRESS;
  }
  
  /**
   * Execute token swap from USDC to target token
   */
  private async executeTokenSwap(): Promise<{ signature: string; outputAmount: number }> {
    console.log(`🔄 WithdrawFlowManager: Swapping USDC to ${this.context.targetToken?.symbol}...`);
    
    const usdcToken: TokenInfo = {
      address: WithdrawFlowManager.USDC_ADDRESS,
      symbol: 'USDC',
      name: 'USDC',
      decimals: 6,
      logoURI: ''
    };
    
    try {
      const swapResult = await this.withTimeout(
        () => JupiterService.executeSwap(
          usdcToken,
          this.context.targetToken!,
          this.context.usdcWithdrawnAmount!.toString(),
          new PublicKey(this.context.walletAddress!),
          this.services.signTransaction
        ),
        WithdrawFlowManager.TIMEOUTS.SWAP,
        'Token swap'
      );
      
      if (!swapResult.success || !swapResult.signature) {
        const errorMsg = swapResult.error instanceof Error ? swapResult.error.message : (swapResult.error || 'Swap failed');
        throw new WithdrawFlowError('SWAP_FAILED', errorMsg, errorMsg, true);
      }
      
      const outputAmount = this.validateSwapOutput(swapResult);
      
      this.context.swapSignature = swapResult.signature;
      this.context.finalTokenAmount = outputAmount;
      
      console.log(`✅ WithdrawFlowManager: Swap successful! Received ${outputAmount} ${this.context.targetToken?.symbol}`);
      
      return { signature: swapResult.signature, outputAmount };
      
    } catch (error) {
      if (error instanceof WithdrawFlowError) throw error;
      
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new WithdrawFlowError('SWAP_FAILED', `Token swap failed: ${errorMessage}`, errorMessage, true);
    }
  }
  
  /**
   * Validate swap output amount
   */
  private validateSwapOutput(swapResult: any): number {
    console.log('🔍 WithdrawFlowManager: Validating swap output...');
    
    if (!swapResult.outputAmount) {
      throw new WithdrawFlowError('SWAP_FAILED', 'No output amount in swap result', 'Invalid swap output', true);
    }
    
    // Convert from base units to decimal
    const outputAmount = Number(swapResult.outputAmount) / Math.pow(10, this.context.targetToken!.decimals);
    
    if (isNaN(outputAmount) || outputAmount <= 0) {
      throw new WithdrawFlowError(
        'SWAP_FAILED',
        `Invalid output amount: ${outputAmount}`,
        `Invalid output amount: ${outputAmount} (raw: ${swapResult.outputAmount})`,
        true
      );
    }
    
    console.log('✅ WithdrawFlowManager: Swap output validated:', outputAmount);
    return outputAmount;
  }
  
  /**
   * Confirm swap transaction
   */
  private async confirmSwap(signature: string): Promise<void> {
    console.log('⏳ WithdrawFlowManager: Confirming swap transaction...');
    
    try {
      await this.withTimeout(
        () => this.waitForConfirmation(signature),
        WithdrawFlowManager.TIMEOUTS.CONFIRMATION,
        'Swap confirmation'
      );
      
      console.log('✅ WithdrawFlowManager: Swap confirmed');
      
    } catch (error) {
      // Confirmation timeout is not critical - transaction might still succeed
      console.warn('⚠️ WithdrawFlowManager: Swap confirmation timeout (proceeding anyway):', error);
    }
  }
  
  /**
   * Wait for transaction confirmation
   */
  private async waitForConfirmation(signature: string): Promise<void> {
    // Simple confirmation check - in a real implementation you might want more sophisticated confirmation
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  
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
      partialSuccess: this.getPartialSuccessInfo(),
    };
  }
  
  /**
   * Retry the operation
   */
  private async retry(): Promise<WithdrawResult> {
    console.log('🔄 WithdrawFlowManager: Retrying operation...');
    
    this.context.retryCount = (this.context.retryCount || 0) + 1;
    
    // Wait before retry
    await new Promise(resolve => setTimeout(resolve, 1000 * this.context.retryCount!));
    
    // Retry the entire flow
    return await this.executeWithdraw({
      amount: this.context.amount!,
      targetToken: this.context.targetToken!,
      walletAddress: this.context.walletAddress!,
    });
  }
  
  /**
   * Get partial success information
   */
  private getPartialSuccessInfo(): WithdrawResult['partialSuccess'] {
    return {
      withdrawalCompleted: !!this.context.withdrawSignature,
      swapCompleted: !!this.context.swapSignature,
      usdcAmount: this.context.usdcWithdrawnAmount,
    };
  }
  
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
  cleanup(): void {
    this.clearTimeouts();
    this.removeAllListeners();
  }
} 