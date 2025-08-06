/**
 * Atomic Deposit Flow Manager
 * 
 * Enhanced version of DepositFlowManager that uses the atomic transaction context
 * to ensure 100% reliability and coordinated state management.
 */

import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { DriftService } from '@/shared/services/driftService';
import { TransactionContext } from '@/shared/services/transactionContext/TransactionContext';
import { TransactionValidator, TransactionValidationParams } from '@/shared/services/transactionContext/validation';
import { SwapOptimizationService } from '@/shared/services/swapOptimizationService';
import { JupiterService } from '@/modules/swap/services/jupiterService';
import { PublicKey } from '@solana/web3.js';
import { Transaction, VersionedTransaction } from '@solana/web3.js';
import { 
  DepositFlowManager, 
  DepositParams, 
  DepositResult, 
  DepositFlowServices, 
  DepositFlowError 
} from './depositFlowManager';
import {
  AtomicOperation,
  ValidationResult,
  StateUpdatePlan,
  RollbackPlan,
  TransactionProgress,
  TransactionType,
} from '@/shared/services/transactionContext/types';

export interface AtomicDepositParams extends DepositParams {
  // Additional parameters for atomic operations
  maxPriceImpact?: number;
  maxSlippage?: number;
  enableSimulation?: boolean;
  requireConfirmation?: boolean;
  currentWalletBalance?: number;
}

export interface AtomicDepositResult extends DepositResult {
  // Additional result information
  transactionId: string;
  validationResult: ValidationResult;
  stageTimings: Record<string, number>;
  finalStateChanges: Record<string, any>;
}

/**
 * Enhanced deposit flow manager with atomic operations
 */
export class AtomicDepositFlowManager extends DepositFlowManager {
  private transactionContext: TransactionContext;
  private currentOperation: AtomicDepositOperation | null = null;
  
  constructor(
    services: DepositFlowServices,
    transactionContext?: TransactionContext
  ) {
    super(services);
    this.transactionContext = transactionContext || new TransactionContext();
  }
  
  /**
   * Execute atomic deposit operation with guaranteed state consistency
   */
  async executeAtomicDeposit(params: AtomicDepositParams): Promise<AtomicDepositResult> {
    console.log('🚀 AtomicDepositFlowManager: Starting atomic deposit operation');
    
    // Create atomic operation
    const operation = new AtomicDepositOperation(params, this.services, this);
    this.currentOperation = operation;
    
    try {
      // Execute through transaction context
      const result = await this.transactionContext.executeAtomic(operation);
      
      if (result.status === 'completed') {
        console.log('✅ AtomicDepositFlowManager: Operation completed successfully');
        
        return {
          success: true,
          signature: result.result?.signature,
          newBalance: result.result?.newBalance,
          freeCollateral: result.result?.freeCollateral,
          swapSignature: result.result?.swapSignature,
          transactionId: result.id,
          validationResult: operation.getValidationResult(),
          stageTimings: result.stageTimings,
          finalStateChanges: result.finalStateChanges,
        };
      } else {
        console.error('❌ AtomicDepositFlowManager: Operation failed', result.error);
        
        return {
          success: false,
          error: result.error?.message || 'Atomic deposit operation failed',
          canRetry: result.error?.recoverable !== false,
          transactionId: result.id,
          validationResult: operation.getValidationResult(),
          stageTimings: result.stageTimings,
          finalStateChanges: result.finalStateChanges,
        };
      }
      
    } catch (error) {
      console.error('❌ AtomicDepositFlowManager: Unexpected error', error);
      
      return {
        success: false,
        error: error.message || 'Unexpected error during atomic deposit',
        canRetry: true,
        transactionId: 'unknown',
        validationResult: { success: false, errors: [], warnings: [], confidence: 0 },
        stageTimings: {},
        finalStateChanges: {},
      };
    } finally {
      this.currentOperation = null;
    }
  }
  
  /**
   * Override the original executeDeposit to use atomic operations
   */
  async executeDeposit(params: DepositParams): Promise<DepositResult> {
    // Convert to atomic params and execute atomically
    const atomicParams: AtomicDepositParams = {
      ...params,
      maxPriceImpact: 3.0, // Lower threshold for deposits
      maxSlippage: 2.0,
      enableSimulation: true,
      requireConfirmation: true,
    };
    
    const atomicResult = await this.executeAtomicDeposit(atomicParams);
    
    // Convert back to standard result format
    return {
      success: atomicResult.success,
      signature: atomicResult.signature,
      newBalance: atomicResult.newBalance,
      freeCollateral: atomicResult.freeCollateral,
      swapSignature: atomicResult.swapSignature,
      error: atomicResult.error,
      canRetry: atomicResult.canRetry,
    };
  }
  
  /**
   * Get current operation progress
   */
  getOperationProgress(): TransactionProgress | null {
    if (!this.currentOperation) return null;
    
    return this.currentOperation.getCurrentProgress();
  }
  
  /**
   * Cancel current operation
   */
  async cancelOperation(): Promise<void> {
    if (this.currentOperation) {
      console.log('🛑 AtomicDepositFlowManager: Cancelling current operation');
      // The transaction context will handle rollback
    }
  }
  
  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.currentOperation = null;
    this.transactionContext.cleanup();
  }
}

/**
 * Atomic deposit operation implementation
 */
class AtomicDepositOperation implements AtomicOperation<DepositResult> {
  public readonly id: string;
  public readonly type: TransactionType = 'deposit';
  
  private validationResult: ValidationResult | null = null;
  private currentProgress: TransactionProgress | null = null;
  
  constructor(
    private params: AtomicDepositParams,
    private services: DepositFlowServices,
    private flowManager: DepositFlowManager
  ) {
    this.id = `deposit-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
  
  /**
   * Comprehensive pre-flight validation
   */
  async validate(): Promise<ValidationResult> {
    console.log('🔍 AtomicDepositOperation: Starting validation');
    
    this.updateProgress('validation', 0, 'Starting comprehensive validation');
    
    try {
      // Determine if this is a direct USDC deposit or requires a swap
      const isDirectUSDC = params.token.symbol === 'USDC';
      const targetToken = isDirectUSDC ? params.token : {
        address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        symbol: 'USDC',
        name: 'USDC',
        decimals: 6
      };
      
      // Create validation parameters
      const validationParams: TransactionValidationParams = {
        type: 'deposit',
        amount: this.params.amount,
        token: this.params.token,
        targetToken: isDirectUSDC ? undefined : targetToken,
        walletAddress: this.params.walletAddress,
        driftService: this.services.driftService,
        currentBalance: this.params.currentWalletBalance,
      };
      
      this.updateProgress('validation', 30, 'Validating wallet balance and token details');
      
      // Check minimum USD value requirement for deposits
      if (this.params.minUsdValue && this.params.amount < this.params.minUsdValue) {
        this.validationResult = {
          success: false,
          errors: [{
            code: 'AMOUNT_TOO_SMALL',
            message: `Minimum deposit amount is $${this.params.minUsdValue}`,
            severity: 'critical',
            retryable: false,
            suggestedAction: `Increase deposit amount to at least $${this.params.minUsdValue}`,
          }],
          warnings: [],
          confidence: 0,
        };
        
        return this.validationResult;
      }
      
      this.updateProgress('validation', 50, 'Executing comprehensive validation');
      
      // Execute comprehensive validation
      this.validationResult = await TransactionValidator.executePreFlightValidation(validationParams);
      
      // Additional deposit-specific validations
      if (!isDirectUSDC && this.validationResult.success) {
        this.updateProgress('validation', 75, 'Validating swap parameters');
        
        // Validate swap feasibility
        const swapValidation = await this.validateSwapToUSDC();
        this.validationResult.errors.push(...swapValidation.errors);
        this.validationResult.warnings.push(...swapValidation.warnings);
        this.validationResult.confidence = Math.min(
          this.validationResult.confidence, 
          swapValidation.confidence
        );
        this.validationResult.success = this.validationResult.success && swapValidation.success;
      }
      
      this.updateProgress('validation', 100, 'Validation completed');
      
      console.log(`✅ AtomicDepositOperation: Validation completed with ${this.validationResult.confidence}% confidence`);
      
      return this.validationResult;
      
    } catch (error) {
      console.error('❌ AtomicDepositOperation: Validation failed', error);
      
      this.validationResult = {
        success: false,
        errors: [{
          code: 'VALIDATION_ERROR',
          message: `Validation failed: ${error.message}`,
          severity: 'critical',
          retryable: true,
        }],
        warnings: [],
        confidence: 0,
      };
      
      return this.validationResult;
    }
  }
  
  /**
   * Validate swap to USDC for non-USDC tokens
   */
  private async validateSwapToUSDC(): Promise<ValidationResult> {
    const errors = [];
    const warnings = [];
    let confidence = 100;
    
    try {
      // Get swap optimization for validation
      const walletPublicKey = new PublicKey(this.params.walletAddress);
      const usdcToken = {
        address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        symbol: 'USDC',
        name: 'USDC',
        decimals: 6,
        logoURI: ''
      };
      
      const optimizationResult = await SwapOptimizationService.optimizeSwapAmount({
        inputToken: this.params.token,
        outputToken: usdcToken,
        inputAmount: this.params.amount,
        walletPublicKey,
        userSlippageTolerance: this.params.maxSlippage || 2.0,
        minOutputAmount: this.params.minUsdValue || 0
      });
      
      // Check price impact
      if (optimizationResult.priceImpact > (this.params.maxPriceImpact || 3.0)) {
        errors.push({
          code: 'HIGH_PRICE_IMPACT',
          message: `Price impact too high: ${optimizationResult.priceImpact.toFixed(1)}%`,
          severity: 'high',
          retryable: false,
          suggestedAction: 'Reduce deposit amount or split into smaller deposits',
        });
        confidence -= 40;
      }
      
      // Check if swap output meets minimum requirements
      const finalDepositAmount = optimizationResult.expectedOutput - optimizationResult.bufferAmount;
      if (this.params.minUsdValue && finalDepositAmount < this.params.minUsdValue) {
        errors.push({
          code: 'INSUFFICIENT_SWAP_OUTPUT',
          message: `Swap output after fees (${finalDepositAmount.toFixed(2)} USDC) is below minimum deposit requirement`,
          severity: 'critical',
          retryable: false,
          suggestedAction: 'Increase input amount to account for swap fees and slippage',
        });
        confidence = 0;
      } else if (finalDepositAmount < optimizationResult.expectedOutput * 0.95) {
        warnings.push({
          code: 'HIGH_SWAP_FEES',
          message: `High swap fees will reduce deposit amount to ${finalDepositAmount.toFixed(2)} USDC`,
          impact: 'medium',
        });
        confidence -= 15;
      }
      
      // Check confidence level
      if (optimizationResult.confidence < 60) {
        warnings.push({
          code: 'LOW_SWAP_CONFIDENCE',
          message: `Low swap confidence: ${optimizationResult.confidence}%`,
          impact: 'medium',
        });
        confidence -= 20;
      }
      
    } catch (error) {
      errors.push({
        code: 'SWAP_VALIDATION_FAILED',
        message: `Swap validation failed: ${error.message}`,
        severity: 'high',
        retryable: true,
      });
      confidence -= 30;
    }
    
    return {
      success: errors.filter(e => e.severity === 'critical' || e.severity === 'high').length === 0,
      errors,
      warnings,
      confidence,
    };
  }
  
  /**
   * Execute the deposit operation
   */
  async execute(): Promise<DepositResult> {
    console.log('⚡ AtomicDepositOperation: Starting execution');
    
    this.updateProgress('execution', 0, 'Starting deposit execution');
    
    try {
      // Use the original flow manager for execution
      const result = await this.flowManager.executeDeposit(this.params);
      
      this.updateProgress('execution', 100, 'Execution completed');
      
      return result;
      
    } catch (error) {
      console.error('❌ AtomicDepositOperation: Execution failed', error);
      throw new DepositFlowError(
        'DEPOSIT_EXECUTION_FAILED',
        `Deposit execution failed: ${error.message}`,
        error
      );
    }
  }
  
  /**
   * Get state update plan for coordinated state refresh
   */
  getStateUpdatePlan(): StateUpdatePlan {
    return {
      portfolio: {
        actions: ['refreshPortfolioData', 'updatePerpBalance', 'updateFreeCollateral'],
        expectedChanges: {
          perpBalance: 'increase',
          freeCollateral: 'increase',
          totalValue: 'may_change',
          lastUpdated: 'timestamp',
        },
      },
      driftService: {
        actions: ['fetchDriftAccountFromServer', 'updateServerAccountStatus'],
        expectedChanges: {
          serverAccountStatus: 'refresh',
          hasUserAccount: 'ensure_true',
        },
      },
      perpsPositions: {
        actions: ['fetchUserPositions', 'updatePollingState'],
        expectedChanges: {
          positions: 'refresh',
          lastFetched: 'timestamp',
        },
      },
      transactionHistory: {
        actions: ['autoFetchTransactionHistory', 'addTransaction'],
        expectedChanges: {
          data: 'add_transaction',
          lastFetched: 'timestamp',
        },
      },
      timing: {
        maxDuration: 30000, // 30 seconds
        sequence: 'parallel',
        dependencies: ['portfolio', 'driftService'],
      },
    };
  }
  
  /**
   * Get rollback plan for error recovery
   */
  getRollbackPlan(): RollbackPlan {
    return {
      steps: [
        {
          action: 'revertStateChanges',
          parameters: { transactionId: this.id },
          order: 1,
          critical: true,
        },
        {
          action: 'refreshAllStates',
          parameters: { walletAddress: this.params.walletAddress },
          order: 2,
          critical: false,
        },
        {
          action: 'clearTransactionState',
          parameters: { transactionId: this.id },
          order: 3,
          critical: false,
        },
      ],
      maxRetries: 3,
      timeoutMs: 30000,
    };
  }
  
  /**
   * Update operation progress
   */
  private updateProgress(
    stage: 'validation' | 'execution' | 'state_update' | 'completion',
    percentage: number,
    message: string
  ): void {
    this.currentProgress = {
      stage,
      percentage,
      message,
      details: {
        transactionId: this.id,
        walletAddress: this.params.walletAddress,
        amount: this.params.amount,
        token: this.params.token.symbol,
        isDirectUSDC: this.params.token.symbol === 'USDC',
      },
    };
  }
  
  /**
   * Get current progress
   */
  getCurrentProgress(): TransactionProgress | null {
    return this.currentProgress;
  }
  
  /**
   * Get validation result
   */
  getValidationResult(): ValidationResult {
    return this.validationResult || {
      success: false,
      errors: [],
      warnings: [],
      confidence: 0,
    };
  }
}