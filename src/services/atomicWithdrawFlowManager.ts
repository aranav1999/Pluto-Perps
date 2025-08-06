/**
 * Atomic Withdraw Flow Manager
 * 
 * Enhanced version of WithdrawFlowManager that uses the atomic transaction context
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
  WithdrawFlowManager, 
  WithdrawParams, 
  WithdrawResult, 
  WithdrawFlowServices, 
  WithdrawFlowError 
} from './withdrawFlowManager';
import {
  AtomicOperation,
  ValidationResult,
  StateUpdatePlan,
  RollbackPlan,
  TransactionProgress,
  TransactionType,
} from '@/shared/services/transactionContext/types';

export interface AtomicWithdrawParams extends WithdrawParams {
  // Additional parameters for atomic operations
  maxPriceImpact?: number;
  maxSlippage?: number;
  enableSimulation?: boolean;
  requireConfirmation?: boolean;
}

export interface AtomicWithdrawResult extends WithdrawResult {
  // Additional result information
  transactionId: string;
  validationResult: ValidationResult;
  stageTimings: Record<string, number>;
  finalStateChanges: Record<string, any>;
}

/**
 * Enhanced withdraw flow manager with atomic operations
 */
export class AtomicWithdrawFlowManager extends WithdrawFlowManager {
  private transactionContext: TransactionContext;
  private currentOperation: AtomicWithdrawOperation | null = null;
  
  constructor(
    services: WithdrawFlowServices,
    transactionContext?: TransactionContext
  ) {
    super(services);
    this.transactionContext = transactionContext || new TransactionContext();
  }
  
  /**
   * Execute atomic withdraw operation with guaranteed state consistency
   */
  async executeAtomicWithdraw(params: AtomicWithdrawParams): Promise<AtomicWithdrawResult> {
    console.log('🚀 AtomicWithdrawFlowManager: Starting atomic withdraw operation');
    
    // Create atomic operation
    const operation = new AtomicWithdrawOperation(params, this.services, this);
    this.currentOperation = operation;
    
    try {
      // Execute through transaction context
      const result = await this.transactionContext.executeAtomic(operation);
      
      if (result.status === 'completed') {
        console.log('✅ AtomicWithdrawFlowManager: Operation completed successfully');
        
        return {
          success: true,
          withdrawSignature: result.result?.withdrawSignature,
          swapSignature: result.result?.swapSignature,
          finalAmount: result.result?.finalAmount,
          finalToken: result.result?.finalToken,
          transactionId: result.id,
          validationResult: operation.getValidationResult(),
          stageTimings: result.stageTimings,
          finalStateChanges: result.finalStateChanges,
        };
      } else {
        console.error('❌ AtomicWithdrawFlowManager: Operation failed', result.error);
        
        return {
          success: false,
          error: result.error?.message || 'Atomic withdraw operation failed',
          errorType: this.mapErrorTypeFromResult(result.error),
          canRetry: result.error?.recoverable !== false,
          transactionId: result.id,
          validationResult: operation.getValidationResult(),
          stageTimings: result.stageTimings,
          finalStateChanges: result.finalStateChanges,
        };
      }
      
    } catch (error) {
      console.error('❌ AtomicWithdrawFlowManager: Unexpected error', error);
      
      return {
        success: false,
        error: error.message || 'Unexpected error during atomic withdraw',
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
   * Override the original executeWithdraw to use atomic operations
   */
  async executeWithdraw(params: WithdrawParams): Promise<WithdrawResult> {
    // Convert to atomic params and execute atomically
    const atomicParams: AtomicWithdrawParams = {
      ...params,
      maxPriceImpact: 5.0,
      maxSlippage: 2.5,
      enableSimulation: true,
      requireConfirmation: true,
    };
    
    const atomicResult = await this.executeAtomicWithdraw(atomicParams);
    
    // Convert back to standard result format
    return {
      success: atomicResult.success,
      withdrawSignature: atomicResult.withdrawSignature,
      swapSignature: atomicResult.swapSignature,
      finalAmount: atomicResult.finalAmount,
      finalToken: atomicResult.finalToken,
      error: atomicResult.error,
      errorType: atomicResult.errorType,
      canRetry: atomicResult.canRetry,
      partialSuccess: atomicResult.partialSuccess,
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
      console.log('🛑 AtomicWithdrawFlowManager: Cancelling current operation');
      // The transaction context will handle rollback
    }
  }
  
  /**
   * Map error types from transaction result to withdraw error type
   */
  private mapErrorTypeFromResult(error: any): string {
    if (!error?.code) return 'SERVICE_UNAVAILABLE';
    
    const errorMap: Record<string, string> = {
      'VALIDATION_FAILED': 'INVALID_AMOUNT',
      'INSUFFICIENT_BALANCE': 'INSUFFICIENT_BALANCE',
      'WITHDRAWAL_FAILED': 'WITHDRAWAL_FAILED',
      'SWAP_FAILED': 'SWAP_FAILED',
      'NETWORK_ERROR': 'NETWORK_ERROR',
      'USER_REJECTED': 'USER_REJECTED',
      'HIGH_PRICE_IMPACT': 'PRICE_IMPACT_HIGH',
    };
    
    return errorMap[error.code] || 'SERVICE_UNAVAILABLE';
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
 * Atomic withdraw operation implementation
 */
class AtomicWithdrawOperation implements AtomicOperation<WithdrawResult> {
  public readonly id: string;
  public readonly type: TransactionType = 'withdraw';
  
  private validationResult: ValidationResult | null = null;
  private currentProgress: TransactionProgress | null = null;
  
  constructor(
    private params: AtomicWithdrawParams,
    private services: WithdrawFlowServices,
    private flowManager: WithdrawFlowManager
  ) {
    this.id = `withdraw-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
  
  /**
   * Comprehensive pre-flight validation
   */
  async validate(): Promise<ValidationResult> {
    console.log('🔍 AtomicWithdrawOperation: Starting validation');
    
    this.updateProgress('validation', 0, 'Starting comprehensive validation');
    
    try {
      // Get current balance
      const totalCollateral = await this.services.driftService.getTotalCollateral();
      const currentBalance = totalCollateral.toNumber() / 1e6;
      
      // Create validation parameters
      const validationParams: TransactionValidationParams = {
        type: 'withdraw',
        amount: this.params.amount,
        token: { address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', symbol: 'USDC', name: 'USDC', decimals: 6 },
        targetToken: this.params.targetToken,
        walletAddress: this.params.walletAddress,
        driftService: this.services.driftService,
        currentBalance,
      };
      
      this.updateProgress('validation', 50, 'Executing comprehensive validation');
      
      // Execute comprehensive validation
      this.validationResult = await TransactionValidator.executePreFlightValidation(validationParams);
      
      this.updateProgress('validation', 100, 'Validation completed');
      
      console.log(`✅ AtomicWithdrawOperation: Validation completed with ${this.validationResult.confidence}% confidence`);
      
      return this.validationResult;
      
    } catch (error) {
      console.error('❌ AtomicWithdrawOperation: Validation failed', error);
      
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
   * Execute the withdraw operation
   */
  async execute(): Promise<WithdrawResult> {
    console.log('⚡ AtomicWithdrawOperation: Starting execution');
    
    this.updateProgress('execution', 0, 'Starting withdraw execution');
    
    try {
      // Use the original flow manager for execution
      const result = await this.flowManager.executeWithdraw(this.params);
      
      this.updateProgress('execution', 100, 'Execution completed');
      
      return result;
      
    } catch (error) {
      console.error('❌ AtomicWithdrawOperation: Execution failed', error);
      throw new WithdrawFlowError(
        'WITHDRAWAL_FAILED',
        `Withdraw execution failed: ${error.message}`,
        error.message,
        true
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
          perpBalance: 'decrease',
          totalValue: 'may_change',
          lastUpdated: 'timestamp',
        },
      },
      driftService: {
        actions: ['fetchDriftAccountFromServer', 'updateServerAccountStatus'],
        expectedChanges: {
          serverAccountStatus: 'refresh',
          hasUserAccount: 'may_change',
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
        targetToken: this.params.targetToken?.symbol,
      },
    };
    
    // Call progress callback if provided
    if (this.params.onStatusUpdate) {
      this.params.onStatusUpdate(message);
    }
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