import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { DriftService } from '@/shared/services/driftService';
import { JupiterService } from '@/modules/swap/services/jupiterService';
import { SwapOptimizationService } from '@/shared/services/swapOptimizationService';
import { PublicKey } from '@solana/web3.js';
import { Transaction, VersionedTransaction } from '@solana/web3.js';
import { EventEmitter } from 'events';
import { store } from '@/shared/state/store';
import { selectHasUserAccountByWallet } from '@/shared/state/perpsPositions';

// DepositFlowManager Types
export type DepositFlowState = 
  | 'idle'
  | 'validating'
  | 'checking_account'
  | 'creating_account'
  | 'swapping'
  | 'depositing'
  | 'completed'
  | 'failed';

export interface DepositFlowContext {
  // Input parameters
  amount?: number;
  token?: TokenInfo;
  walletAddress?: string;
  
  // Computed values
  finalDepositAmount?: number;
  swapSignature?: string;
  
  // State tracking
  startTime?: number;
  currentStep?: string;
  progress?: number;        // 0-100 for progress bar
  error?: DepositFlowError;
  
  // Timing tracking
  timing?: {
    totalStartTime?: number;
    validationTime?: number;
    accountCheckTime?: number;
    swapStartTime?: number;
    swapEndTime?: number;
    swapTotalTime?: number;
    depositStartTime?: number;
    depositEndTime?: number;
    depositTotalTime?: number;
    totalEndTime?: number;
    totalFlowTime?: number;
  };
}

export interface DepositParams {
  amount: number;
  token: TokenInfo;
  walletAddress: string;
  minUsdValue?: number;
}

export interface DepositResult {
  success: boolean;
  signature?: string;
  newBalance?: number;
  freeCollateral?: number;
  swapSignature?: string;
  error?: string;
  canRetry?: boolean;
}

export interface DepositFlowServices {
  driftService: DriftService;
  signTransaction: (tx: Transaction | VersionedTransaction) => Promise<Transaction | VersionedTransaction>;
  walletAddress: string;
}

export type DepositErrorCode = 
  | 'INVALID_AMOUNT'
  | 'INSUFFICIENT_BALANCE'
  | 'SERVICE_UNAVAILABLE'
  | 'ACCOUNT_CREATION_REQUIRED'
  | 'ACCOUNT_CREATION_FAILED'
  | 'SWAP_FAILED'
  | 'SWAP_OUTPUT_INVALID'
  | 'DEPOSIT_EXECUTION_FAILED'
  | 'TIMEOUT'
  | 'VALIDATION_FAILED';

export class DepositFlowError extends Error {
  constructor(
    public code: DepositErrorCode,
    message: string,
    public context?: any
  ) {
    super(message);
    this.name = 'DepositFlowError';
  }
}

// Account Status Interface
interface AccountStatus {
  exists: boolean;
  isLoaded: boolean;
  needsLoading: boolean;
}

/**
 * DepositFlowManager - Orchestrates the entire deposit flow as a deterministic state machine
 * 
 * This replaces the complex multi-strategy approach in usePerpsBalances with a simple,
 * predictable flow that handles all deposit scenarios consistently.
 * Enhanced with event emission for UI state management.
 */
export class DepositFlowManager extends EventEmitter {
  private state: DepositFlowState = 'idle';
  private context: DepositFlowContext = {};
  private services: DepositFlowServices;
  
  // Constants
  private static readonly USDC_ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  private static readonly DEFAULT_TIMEOUT = 60000; // 60 seconds
  private static readonly ACCOUNT_CREATION_TIMEOUT = 15000; // 15 seconds
  private static readonly SWAP_TIMEOUT = 45000; // 45 seconds
  
  constructor(services: DepositFlowServices) {
    super();
    this.services = services;
  }
  
  /**
   * Execute the complete deposit flow
   */
  async executeDeposit(params: DepositParams): Promise<DepositResult> {
    const totalStartTime = performance.now();
    console.log('🚀 DepositFlowManager: Starting deposit flow with params:', params);
    
    try {
      this.context = {
        amount: params.amount,
        token: params.token,
        walletAddress: params.walletAddress,
        startTime: Date.now(),
        timing: {
          totalStartTime
        }
      };
      
      // Step 1: Validation
      const validationStartTime = performance.now();
      await this.transition('validating', { progress: 10 });
      await this.validateInputs(params);
      const validationTime = performance.now() - validationStartTime;
      this.context.timing!.validationTime = validationTime;
      console.log(`⏱️ [TIMING] Validation completed in ${validationTime.toFixed(0)}ms`);
      
      // Step 2: Account Check
      const accountCheckStartTime = performance.now();
      await this.transition('checking_account', { progress: 20 });
      const accountStatus = await this.checkAccountStatus();
      const accountCheckTime = performance.now() - accountCheckStartTime;
      this.context.timing!.accountCheckTime = accountCheckTime;
      console.log(`⏱️ [TIMING] Account check completed in ${accountCheckTime.toFixed(0)}ms`);
      
      // ✅ FIXED: Use Holdings.tsx validation logic - NEVER auto-create accounts
      if (!accountStatus.exists) {
        throw new DepositFlowError(
          'ACCOUNT_CREATION_REQUIRED', 
          'A trading account is required. Please create one first by tapping "Create Account" in the Open Positions tab.'
        );
      } else if (accountStatus.needsLoading) {
        await this.loadUserIntoClient();
      }
      
      // Step 3: Swap (if needed)
      if (params.token.address !== DepositFlowManager.USDC_ADDRESS) {
        const swapStartTime = performance.now();
        this.context.timing!.swapStartTime = swapStartTime;
        await this.transition('swapping', { progress: 60 });
        await this.executeSwap(params);
        const swapEndTime = performance.now();
        const swapTotalTime = swapEndTime - swapStartTime;
        this.context.timing!.swapEndTime = swapEndTime;
        this.context.timing!.swapTotalTime = swapTotalTime;
        console.log(`⏱️ [TIMING] Swap operation completed in ${swapTotalTime.toFixed(0)}ms`);
      }
      
      // Step 4: Deposit
      const depositStartTime = performance.now();
      this.context.timing!.depositStartTime = depositStartTime;
      await this.transition('depositing', { progress: 80 });
      const result = await this.executeDepositTransaction();
      const depositEndTime = performance.now();
      const depositTotalTime = depositEndTime - depositStartTime;
      this.context.timing!.depositEndTime = depositEndTime;
      this.context.timing!.depositTotalTime = depositTotalTime;
      console.log(`⏱️ [TIMING] Deposit operation completed in ${depositTotalTime.toFixed(0)}ms`);
      
      // Final timing calculation
      const totalEndTime = performance.now();
      const totalFlowTime = totalEndTime - totalStartTime;
      this.context.timing!.totalEndTime = totalEndTime;
      this.context.timing!.totalFlowTime = totalFlowTime;
      
      // Log comprehensive timing summary
      this.logTimingSummary();
      
      await this.transition('completed', { progress: 100 });
      
      return {
        success: true,
        signature: result.signature,
        newBalance: result.newBalance,
        freeCollateral: result.freeCollateral,
        swapSignature: this.context.swapSignature
      };
      
    } catch (error) {
      const totalEndTime = performance.now();
      const totalFlowTime = totalEndTime - totalStartTime;
      this.context.timing!.totalEndTime = totalEndTime;
      this.context.timing!.totalFlowTime = totalFlowTime;
      
      console.log(`⏱️ [TIMING] Flow failed after ${totalFlowTime.toFixed(0)}ms`);
      await this.transition('failed');
      
      if (error instanceof DepositFlowError) {
        console.error(`❌ DepositFlowManager: ${error.code} - ${error.message}`);
        // Emit error event
        this.emit('error', error);
        return {
          success: false,
          error: error.message
        };
      }
      
      console.error('❌ DepositFlowManager: Unexpected error:', error);
      const unexpectedError = new DepositFlowError('SERVICE_UNAVAILABLE', error instanceof Error ? error.message : 'An unexpected error occurred');
      this.emit('error', unexpectedError);
      return {
        success: false,
        error: unexpectedError.message
      };
    }
  }
  
  /**
   * Transition to a new state with logging and events
   */
  private async transition(newState: DepositFlowState, updates: Partial<DepositFlowContext> = {}): Promise<void> {
    const oldState = this.state;
    this.state = newState;
    
    // Update context
    Object.assign(this.context, updates, {
      currentStep: newState
    });
    
    console.log(`🔄 DepositFlowManager: ${oldState} → ${newState}`, updates);
    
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
  private async validateInputs(params: DepositParams): Promise<void> {
    console.log('✅ DepositFlowManager: Validating inputs...');
    
    if (!params.amount || params.amount <= 0) {
      throw new DepositFlowError('INVALID_AMOUNT', 'Invalid amount: must be greater than 0');
    }
    
    if (!params.token?.address) {
      throw new DepositFlowError('VALIDATION_FAILED', 'Invalid token: missing address');
    }
    
    if (!params.walletAddress) {
      throw new DepositFlowError('VALIDATION_FAILED', 'Invalid wallet address');
    }
    
    if (!this.services.driftService) {
      throw new DepositFlowError('SERVICE_UNAVAILABLE', 'Trading service not available. Please try again.');
    }
    
    // Check minimum USD value (default $10)
    const minUsdValue = params.minUsdValue || 10;
    // For now, assume amount meets minimum - price checking can be added later
    
    console.log('✅ DepositFlowManager: Input validation passed');
  }
  
  /**
   * Check account status using Holdings.tsx validation logic
   */
  private async checkAccountStatus(): Promise<AccountStatus> {
    console.log('🔍 DepositFlowManager: Checking account status using Holdings.tsx validation logic...');
    
    try {
      // ✅ FIXED: Use exact same validation logic as Holdings.tsx (line 463)
      const state = store.getState();
      const walletAddress = state.auth.address;
      
      if (!walletAddress) {
        console.log('ℹ️ DepositFlowManager: No wallet address found');
        return { exists: false, isLoaded: false, needsLoading: false };
      }
      
      // Get the same Redux state values that Holdings.tsx uses
      const hasDriftUserAccount = selectHasUserAccountByWallet(state, walletAddress);
      const isDriftLoading = state.portfolio.perpBalanceLoading;
      const driftServiceReady = state.perpsPositions.isDriftServiceReady;
      
      // Use Holdings.tsx logic exactly: (!hasDriftUserAccount && !isDriftLoading && driftServiceReady)
      const shouldShowCreateAccount = !hasDriftUserAccount && !isDriftLoading && driftServiceReady;
      
      const status: AccountStatus = {
        exists: hasDriftUserAccount, // Account exists if Redux state says so
        isLoaded: true, // If Redux has the state, it's considered loaded
        needsLoading: false // No additional loading needed since we use Redux state
      };
      
      console.log('✅ DepositFlowManager: Account status (Holdings.tsx logic):', {
        ...status,
        hasDriftUserAccount,
        isDriftLoading,
        driftServiceReady,
        shouldShowCreateAccount,
        walletAddress: walletAddress.substring(0, 8) + '...'
      });
      
      return status;
      
    } catch (error) {
      console.error('❌ DepositFlowManager: Error checking account status:', error);
      // If we can't get Redux state, assume no account
      return { exists: false, isLoaded: false, needsLoading: false };
    }
  }
  
  /**
   * Load user into DriftClient if account exists but not loaded
   */
  private async loadUserIntoClient(): Promise<void> {
    console.log('🔄 DepositFlowManager: Loading user into DriftClient...');
    
    const subAccountId = this.services.driftService.getActiveSubAccountId();
    const success = await this.services.driftService.getDriftClient().addUser(subAccountId);
    
    if (!success) {
      throw new DepositFlowError('ACCOUNT_CREATION_FAILED', 'Failed to load user account');
    }
    
    console.log('✅ DepositFlowManager: User loaded into DriftClient');
  }
  
  /**
   * ❌ REMOVED: Account creation is no longer allowed in deposit flow
   * Users must explicitly create accounts via the "Create Account" button in Holdings.tsx
   * This method is kept for reference but should never be called.
   */
  private async createAccount(): Promise<void> {
    throw new DepositFlowError(
      'ACCOUNT_CREATION_REQUIRED',
      'Account creation is not allowed during deposit. Please create account first via the "Create Account" button.'
    );
  }
  
  /**
   * Execute token swap with validation using optimized dynamic buffer system
   */
  private async executeSwap(params: DepositParams): Promise<void> {
    const swapOperationStartTime = performance.now();
    console.log(`🔄 DepositFlowManager: Swapping ${params.amount} ${params.token.symbol} to USDC with optimized dynamic buffer...`);
    
    const usdcToken: TokenInfo = {
      address: DepositFlowManager.USDC_ADDRESS,
      symbol: 'USDC',
      name: 'USDC',
      decimals: 6,
      logoURI: ''
    };
    
    try {
      // ✅ NEW: Use SwapOptimizationService for intelligent swap execution
      const walletPublicKey = new PublicKey(params.walletAddress);
      
      // First, get optimized swap parameters
      const optimizationStartTime = performance.now();
      const optimizationResult = await SwapOptimizationService.optimizeSwapAmount({
        inputToken: params.token,
        outputToken: usdcToken,
        inputAmount: params.amount,
        walletPublicKey,
        userSlippageTolerance: 2.0, // 2% slippage tolerance
        minOutputAmount: 15 // Minimum $15 USDC for deposits
      });
      
      const optimizationTime = performance.now() - optimizationStartTime;
      console.log(`⏱️ [TIMING] Swap optimization took ${optimizationTime.toFixed(0)}ms`);
      console.log(`🎯 DepositFlowManager: Optimization completed`, {
        originalAmount: params.amount,
        optimizedAmount: optimizationResult.optimizedAmount,
        expectedOutput: optimizationResult.expectedOutput,
        dynamicBuffer: optimizationResult.bufferAmount,
        confidence: optimizationResult.confidence,
        priceImpact: optimizationResult.priceImpact
      });
      
      // Validate the optimization result
      if (optimizationResult.confidence < 50) {
        console.warn('⚠️ DepositFlowManager: Low confidence swap detected, proceeding with caution');
      }
      
      if (optimizationResult.priceImpact > 3.0) {
        throw new DepositFlowError('SWAP_HIGH_PRICE_IMPACT', 
          `Price impact too high (${optimizationResult.priceImpact.toFixed(1)}%). Consider reducing the amount.`);
      }
      
      // Check if we'll have enough after dynamic buffer
      const finalDepositAmount = optimizationResult.expectedOutput - optimizationResult.bufferAmount;
      if (finalDepositAmount < 0.01) {
        throw new DepositFlowError('SWAP_OUTPUT_INSUFFICIENT', 
          `Swap output ${optimizationResult.expectedOutput.toFixed(2)} USDC minus dynamic buffer ${optimizationResult.bufferAmount.toFixed(2)} USDC leaves insufficient amount for deposit.`);
      }
      
      // Execute the optimized swap with adaptive retry
      const jupiterStartTime = performance.now();
      const swapResult = await this.withTimeout(
        () => SwapOptimizationService.executeSwapWithAdaptiveRetry(
          {
            inputToken: params.token,
            outputToken: usdcToken,
            inputAmount: optimizationResult.optimizedAmount,
            walletPublicKey,
            userSlippageTolerance: 2.0,
            minOutputAmount: finalDepositAmount
          },
          this.services.signTransaction,
          undefined, // callbacks
          3 // max retries
        ),
        DepositFlowManager.SWAP_TIMEOUT,
        'Optimized token swap'
      ) as any;
      
      const jupiterTime = performance.now() - jupiterStartTime;
      console.log(`⏱️ [TIMING] Optimized swap execution took ${jupiterTime.toFixed(0)}ms`);
      
      // Immediate validation - fail fast if swap output unusable
      if (!swapResult.success || !swapResult.signature) {
        const errorMsg = swapResult.error instanceof Error ? swapResult.error.message : (swapResult.error || 'Optimized swap failed');
        throw new DepositFlowError('SWAP_FAILED', errorMsg);
      }
      
      const outputAmount = this.validateSwapOutput(swapResult, usdcToken);
      if (outputAmount <= 0) {
        throw new DepositFlowError('SWAP_OUTPUT_INVALID', 
          `Optimized swap succeeded but output amount ${outputAmount} is invalid`);
      }
      
      // ✅ NEW: Apply dynamic buffer instead of hardcoded 1.5 USDC
      const actualSwapSizeUsd = outputAmount; // USDC output is already in USD
      const dynamicBuffer = SwapOptimizationService.calculateDynamicBuffer(
        outputAmount,
        0.03, // 3% volatility estimate for the input token
        actualSwapSizeUsd,
        0.5 // Medium network congestion
      );
      
      const finalAmount = Math.max(0.01, outputAmount - dynamicBuffer);
      
      // Enhanced validation with better error messages
      if (outputAmount <= dynamicBuffer) {
        throw new DepositFlowError('SWAP_OUTPUT_INSUFFICIENT', 
          `Swap output ${outputAmount.toFixed(2)} USDC is too small after applying dynamic buffer of ${dynamicBuffer.toFixed(2)} USDC. Please increase the input amount.`);
      }
      
      console.log(`📊 DepositFlowManager: Dynamic buffer system applied`, {
        swapOutput: outputAmount.toFixed(6),
        dynamicBuffer: dynamicBuffer.toFixed(6),
        finalDepositAmount: finalAmount.toFixed(6),
        bufferPercentage: ((dynamicBuffer / outputAmount) * 100).toFixed(2) + '%'
      });
      
      // Store buffered amount for deposit
      this.context.finalDepositAmount = finalAmount;
      this.context.swapSignature = swapResult.signature;
      
      const swapOperationTime = performance.now() - swapOperationStartTime;
      console.log(`✅ DepositFlowManager: Optimized swap successful! Output: ${outputAmount.toFixed(6)} USDC, Final (after dynamic buffer): ${finalAmount.toFixed(6)} USDC`);
      console.log(`⏱️ [TIMING] Total optimized swap operation took ${swapOperationTime.toFixed(0)}ms`);
      
    } catch (error) {
      const swapOperationTime = performance.now() - swapOperationStartTime;
      console.log(`⏱️ [TIMING] Optimized swap operation failed after ${swapOperationTime.toFixed(0)}ms`);
      
      if (error instanceof DepositFlowError) {
        throw error;
      }
      
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new DepositFlowError('SWAP_FAILED', `Optimized token swap failed: ${errorMessage}`);
    }
  }
  
  /**
   * Validate swap output amount
   */
  private validateSwapOutput(swapResult: any, targetToken: TokenInfo): number {
    console.log('🔍 DepositFlowManager: Validating swap output...');
    
    if (!swapResult.outputAmount) {
      throw new DepositFlowError('SWAP_OUTPUT_INVALID', 'No output amount in swap result');
    }
    
    // Convert from base units to decimal
    const outputAmount = Number(swapResult.outputAmount) / Math.pow(10, targetToken.decimals);
    
    if (isNaN(outputAmount) || outputAmount <= 0) {
      throw new DepositFlowError('SWAP_OUTPUT_INVALID', 
        `Invalid output amount: ${outputAmount} (raw: ${swapResult.outputAmount})`);
    }
    
    // Check minimum amount
    if (outputAmount < 0.01) {
      throw new DepositFlowError('SWAP_OUTPUT_INVALID', 
        `Output amount too small: ${outputAmount} USDC (minimum: 0.01)`);
    }
    
    console.log('✅ DepositFlowManager: Swap output validated:', outputAmount);
    return outputAmount;
  }
  
  /**
   * Execute the actual deposit transaction
   */
  private async executeDepositTransaction(): Promise<{ signature: string; newBalance?: number; freeCollateral?: number }> {
    const depositOperationStartTime = performance.now();
    console.log('💰 DepositFlowManager: Executing deposit transaction...');
    
    const depositAmount = this.context.finalDepositAmount || this.context.amount!;
    
    // Final validation
    if (depositAmount <= 0) {
      throw new DepositFlowError('INVALID_AMOUNT', 'Invalid deposit amount: must be greater than 0');
    }
    
    if (depositAmount < 0.01) {
      throw new DepositFlowError('INVALID_AMOUNT', 'Deposit amount too small: minimum 0.01 USDC');
    }
    
    try {
      const driftDepositStartTime = performance.now();
      const txSig = await this.withTimeout(
        () => this.services.driftService.deposit(depositAmount, 0, false, { useJitoBundle: true }),
        DepositFlowManager.DEFAULT_TIMEOUT,
        'Deposit transaction'
      ) as string; // Type the result as string since it's a transaction signature
      
      const driftDepositTime = performance.now() - driftDepositStartTime;
      console.log('✅ DepositFlowManager: Deposit transaction successful:', txSig);
      console.log(`⏱️ [TIMING] Drift deposit execution took ${driftDepositTime.toFixed(0)}ms`);
      
      // Try to get updated balance (non-blocking)
      let newBalance: number | undefined;
      let freeCollateral: number | undefined;
      
      try {
        const totalCollateral = await this.services.driftService.getTotalCollateral();
        const freeCollateralBN = await this.services.driftService.getFreeCollateral();
        
        newBalance = totalCollateral.toNumber() / 1e6;
        freeCollateral = freeCollateralBN.toNumber() / 1e6;
        
        console.log('📊 DepositFlowManager: Updated balances:', { newBalance, freeCollateral });
      } catch (balanceError) {
        console.warn('⚠️ DepositFlowManager: Could not get updated balance (non-critical):', balanceError);
      }
      
      const depositOperationTime = performance.now() - depositOperationStartTime;
      console.log(`⏱️ [TIMING] Total deposit operation (including balance fetch) took ${depositOperationTime.toFixed(0)}ms`);
      
      return { signature: txSig, newBalance, freeCollateral };
      
    } catch (error) {
      const depositOperationTime = performance.now() - depositOperationStartTime;
      console.log(`⏱️ [TIMING] Deposit operation failed after ${depositOperationTime.toFixed(0)}ms`);
      
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new DepositFlowError('DEPOSIT_EXECUTION_FAILED', `Deposit failed: ${errorMessage}`);
    }
  }
  
  /**
   * Execute operation with timeout
   */
  private async withTimeout<T>(
    operation: () => Promise<T>,
    timeoutMs: number,
    operationName: string
  ): Promise<T> {
    console.log(`⏱️ DepositFlowManager: Starting ${operationName} with ${timeoutMs}ms timeout`);
    
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(new DepositFlowError('TIMEOUT', `${operationName} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });
    
    try {
      return await Promise.race([operation(), timeoutPromise]);
    } catch (error) {
      console.error(`❌ DepositFlowManager: ${operationName} failed:`, error);
      throw error;
    }
  }
  
  /**
   * Get current state (for debugging)
   */
  public getState(): { state: DepositFlowState; context: DepositFlowContext } {
    return { state: this.state, context: { ...this.context } };
  }
  
  /**
   * Log comprehensive timing summary for the entire deposit flow
   */
  private logTimingSummary(): void {
    const timing = this.context.timing;
    if (!timing) return;
    
    console.log('\n📊 [TIMING SUMMARY] Deposit Flow Performance Analysis');
    console.log('='.repeat(60));
    
    // Individual step timings
    if (timing.validationTime) {
      console.log(`⏱️ Validation: ${timing.validationTime.toFixed(0)}ms`);
    }
    
    if (timing.accountCheckTime) {
      console.log(`⏱️ Account Check: ${timing.accountCheckTime.toFixed(0)}ms`);
    }
    
    if (timing.swapTotalTime) {
      console.log(`⏱️ Swap Operation: ${timing.swapTotalTime.toFixed(0)}ms`);
    }
    
    if (timing.depositTotalTime) {
      console.log(`⏱️ Deposit Operation: ${timing.depositTotalTime.toFixed(0)}ms`);
    }
    
    // Total flow timing
    if (timing.totalFlowTime) {
      console.log(`⏱️ Total Flow Time: ${timing.totalFlowTime.toFixed(0)}ms`);
      
      // Calculate percentages
      const total = timing.totalFlowTime;
      const validationPercent = timing.validationTime ? (timing.validationTime / total * 100).toFixed(1) : '0';
      const accountPercent = timing.accountCheckTime ? (timing.accountCheckTime / total * 100).toFixed(1) : '0';
      const swapPercent = timing.swapTotalTime ? (timing.swapTotalTime / total * 100).toFixed(1) : '0';
      const depositPercent = timing.depositTotalTime ? (timing.depositTotalTime / total * 100).toFixed(1) : '0';
      
      console.log('\n📈 [PERCENTAGE BREAKDOWN]');
      console.log(`Validation: ${validationPercent}%`);
      console.log(`Account Check: ${accountPercent}%`);
      console.log(`Swap Operation: ${swapPercent}%`);
      console.log(`Deposit Operation: ${depositPercent}%`);
      
      // Performance analysis
      console.log('\n🔍 [PERFORMANCE ANALYSIS]');
      if (timing.swapTotalTime && timing.swapTotalTime > 5000) {
        console.log(`⚠️ Swap operation is slow (${timing.swapTotalTime.toFixed(0)}ms) - consider bundling with deposit`);
      }
      
      if (timing.depositTotalTime && timing.depositTotalTime > 3000) {
        console.log(`⚠️ Deposit operation is slow (${timing.depositTotalTime.toFixed(0)}ms) - Jito bundle may need optimization`);
      }
      
      if (timing.totalFlowTime > 15000) {
        console.log(`⚠️ Total flow time is high (${timing.totalFlowTime.toFixed(0)}ms) - consider bundling swap + deposit`);
      } else if (timing.totalFlowTime < 5000) {
        console.log(`✅ Excellent performance! Total flow completed in ${timing.totalFlowTime.toFixed(0)}ms`);
      }
    }
    
    console.log('='.repeat(60));
    console.log('📊 [TIMING SUMMARY] End\n');
  }
  
  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.removeAllListeners();
  }
} 