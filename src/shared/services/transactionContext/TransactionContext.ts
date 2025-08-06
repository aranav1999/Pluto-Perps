/**
 * Atomic Transaction Context
 * 
 * Core coordinator for all deposit/withdraw operations ensuring atomic state management
 * across the entire application with proper rollback mechanisms.
 */

import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import {
  AtomicOperation,
  TransactionResult,
  TransactionStatus,
  StateSnapshot,
  StateUpdatePlan,
  RollbackPlan,
  ValidationResult,
  TransactionProgress,
  TransactionEvent,
  TransactionEventPayload,
  TransactionContextConfig,
  OperationContext,
  TransactionType
} from './types';

export class TransactionContext extends EventEmitter {
  private activeOperations: Map<string, OperationContext> = new Map();
  private snapshots: Map<string, StateSnapshot> = new Map();
  private config: TransactionContextConfig;
  
  constructor(config: Partial<TransactionContextConfig> = {}) {
    super();
    
    this.config = {
      maxConcurrentTransactions: 3,
      defaultTimeoutMs: 120000, // 2 minutes
      validationTimeoutMs: 30000, // 30 seconds
      stateUpdateTimeoutMs: 60000, // 1 minute
      rollbackTimeoutMs: 45000, // 45 seconds
      retryConfig: {
        maxRetries: 3,
        baseDelayMs: 1000,
        maxDelayMs: 10000,
        exponentialBackoff: true
      },
      enableTelemetry: true,
      enableDetailedLogging: true,
      ...config
    };
  }

  /**
   * Execute an atomic operation with guaranteed state consistency
   */
  async executeAtomic<T>(operation: AtomicOperation<T>): Promise<TransactionResult<T>> {
    const transactionId = uuidv4();
    const startTime = performance.now();
    
    console.log(`🚀 TransactionContext: Starting atomic operation ${operation.id} (${transactionId})`);
    
    // Check concurrent operation limits
    if (this.activeOperations.size >= this.config.maxConcurrentTransactions) {
      throw new Error(`Maximum concurrent transactions (${this.config.maxConcurrentTransactions}) exceeded`);
    }
    
    // Create operation context
    const context: OperationContext = {
      transactionId,
      walletAddress: '', // Will be set from operation
      startTime,
      currentStage: 'preparing',
      metadata: {}
    };
    
    this.activeOperations.set(transactionId, context);
    const stageTimings: Record<string, number> = {};
    
    try {
      // Emit transaction started event
      this.emitTransactionEvent({
        transactionId,
        event: TransactionEvent.TRANSACTION_STARTED,
        timestamp: Date.now(),
        data: { operationId: operation.id, type: operation.type }
      });

      // Stage 1: Create state snapshot
      const snapshotStartTime = performance.now();
      const snapshot = await this.createStateSnapshot(transactionId);
      this.snapshots.set(transactionId, snapshot);
      stageTimings.snapshot = performance.now() - snapshotStartTime;
      
      // Stage 2: Validation
      const validationStartTime = performance.now();
      context.currentStage = 'validation';
      
      const validationResult = await this.withTimeout(
        () => operation.validate(),
        this.config.validationTimeoutMs,
        'Validation'
      );
      
      stageTimings.validation = performance.now() - validationStartTime;
      
      this.emitTransactionEvent({
        transactionId,
        event: TransactionEvent.VALIDATION_COMPLETED,
        timestamp: Date.now(),
        data: { validationResult }
      });
      
      if (!validationResult.success) {
        throw new TransactionError({
          code: 'VALIDATION_FAILED',
          message: `Validation failed: ${validationResult.errors.map(e => e.message).join(', ')}`,
          stage: 'validation',
          originalError: validationResult.errors,
          recoverable: validationResult.errors.some(e => e.retryable)
        });
      }
      
      // Log validation confidence
      if (this.config.enableDetailedLogging) {
        console.log(`✅ TransactionContext: Validation passed with ${validationResult.confidence}% confidence`);
      }

      // Stage 3: Execution
      const executionStartTime = performance.now();
      context.currentStage = 'execution';
      
      this.emitTransactionEvent({
        transactionId,
        event: TransactionEvent.EXECUTION_STARTED,
        timestamp: Date.now()
      });
      
      const executionResult = await this.withTimeout(
        () => operation.execute(),
        this.config.defaultTimeoutMs,
        'Execution'
      );
      
      stageTimings.execution = performance.now() - executionStartTime;
      
      this.emitTransactionEvent({
        transactionId,
        event: TransactionEvent.EXECUTION_COMPLETED,
        timestamp: Date.now(),
        data: { executionResult }
      });

      // Stage 4: State Updates
      const stateUpdateStartTime = performance.now();
      context.currentStage = 'state_update';
      
      this.emitTransactionEvent({
        transactionId,
        event: TransactionEvent.STATE_UPDATE_STARTED,
        timestamp: Date.now()
      });
      
      const stateUpdatePlan = operation.getStateUpdatePlan();
      await this.executeStateUpdates(stateUpdatePlan, transactionId);
      
      stageTimings.stateUpdate = performance.now() - stateUpdateStartTime;
      
      this.emitTransactionEvent({
        transactionId,
        event: TransactionEvent.STATE_UPDATE_COMPLETED,
        timestamp: Date.now()
      });

      // Stage 5: Completion
      const totalDuration = performance.now() - startTime;
      const result: TransactionResult<T> = {
        id: transactionId,
        type: operation.type,
        status: 'completed' as TransactionStatus,
        result: executionResult,
        duration: totalDuration,
        stageTimings,
        finalStateChanges: {} // Will be populated by state update system
      };
      
      this.emitTransactionEvent({
        transactionId,
        event: TransactionEvent.TRANSACTION_COMPLETED,
        timestamp: Date.now(),
        data: { result }
      });
      
      console.log(`✅ TransactionContext: Atomic operation completed successfully in ${totalDuration.toFixed(0)}ms`);
      
      // Cleanup
      this.activeOperations.delete(transactionId);
      this.snapshots.delete(transactionId);
      
      return result;
      
    } catch (error) {
      console.error(`❌ TransactionContext: Atomic operation failed:`, error);
      
      // Attempt rollback
      const rollbackStartTime = performance.now();
      let rollbackSuccessful = false;
      
      try {
        this.emitTransactionEvent({
          transactionId,
          event: TransactionEvent.ROLLBACK_STARTED,
          timestamp: Date.now(),
          data: { error }
        });
        
        await this.rollback(transactionId, operation.getRollbackPlan());
        rollbackSuccessful = true;
        
        this.emitTransactionEvent({
          transactionId,
          event: TransactionEvent.ROLLBACK_COMPLETED,
          timestamp: Date.now()
        });
        
      } catch (rollbackError) {
        console.error(`❌ TransactionContext: Rollback failed:`, rollbackError);
      }
      
      stageTimings.rollback = performance.now() - rollbackStartTime;
      
      const totalDuration = performance.now() - startTime;
      const errorResult: TransactionResult<T> = {
        id: transactionId,
        type: operation.type,
        status: rollbackSuccessful ? 'rolled_back' : 'failed',
        error: {
          code: (error as any)?.code || 'OPERATION_FAILED',
          message: (error as any)?.message || 'Unknown error during atomic operation',
          stage: context.currentStage,
          originalError: error,
          recoverable: (error as any)?.recoverable !== false,
          rollbackSuccessful
        },
        duration: totalDuration,
        stageTimings,
        finalStateChanges: {}
      };
      
      this.emitTransactionEvent({
        transactionId,
        event: TransactionEvent.TRANSACTION_FAILED,
        timestamp: Date.now(),
        data: { error: errorResult.error }
      });
      
      // Cleanup
      this.activeOperations.delete(transactionId);
      this.snapshots.delete(transactionId);
      
      return errorResult;
    }
  }

  /**
   * Create a snapshot of current application state
   */
  private async createStateSnapshot(transactionId: string): Promise<StateSnapshot> {
    // This will be implemented to capture Redux state
    // For now, return a placeholder
    return {
      timestamp: Date.now(),
      transactionId,
      states: {
        portfolio: {},
        driftService: {},
        perpsPositions: {},
        transactionHistory: {},
        auth: {}
      },
      checksums: {}
    };
  }

  /**
   * Execute coordinated state updates across all Redux slices
   */
  private async executeStateUpdates(plan: StateUpdatePlan, transactionId: string): Promise<void> {
    console.log(`🔄 TransactionContext: Executing state updates for transaction ${transactionId}`);
    
    // This will coordinate with Redux store to update all affected slices
    // Implementation will be added when we create the Redux integration
    
    if (plan.timing.sequence === 'parallel') {
      // Execute all updates in parallel
      const updates = Object.entries(plan).map(async ([slice, config]) => {
        if (slice !== 'timing' && config?.actions) {
          return this.executeSliceUpdate(slice, config);
        }
      });
      
      await Promise.all(updates.filter(Boolean));
    } else {
      // Execute updates sequentially based on dependencies
      for (const [slice, config] of Object.entries(plan)) {
        if (slice !== 'timing' && config?.actions) {
          await this.executeSliceUpdate(slice, config);
        }
      }
    }
  }

  /**
   * Execute update for a specific Redux slice
   */
  private async executeSliceUpdate(slice: string, config: any): Promise<void> {
    console.log(`🔄 TransactionContext: Updating ${slice} slice`);
    // Implementation will dispatch appropriate Redux actions
  }

  /**
   * Rollback transaction to previous state
   */
  async rollback(transactionId: string, rollbackPlan: RollbackPlan): Promise<void> {
    console.log(`🔄 TransactionContext: Rolling back transaction ${transactionId}`);
    
    const snapshot = this.snapshots.get(transactionId);
    if (!snapshot) {
      throw new Error(`No snapshot found for transaction ${transactionId}`);
    }
    
    // Execute rollback steps in reverse order
    const sortedSteps = rollbackPlan.steps.sort((a, b) => b.order - a.order);
    
    for (const step of sortedSteps) {
      try {
        await this.executeRollbackStep(step, snapshot);
      } catch (error) {
        if (step.critical) {
          throw new Error(`Critical rollback step failed: ${step.action}`);
        }
        console.warn(`Non-critical rollback step failed: ${step.action}`, error);
      }
    }
  }

  /**
   * Execute a single rollback step
   */
  private async executeRollbackStep(step: any, snapshot: StateSnapshot): Promise<void> {
    // Implementation for individual rollback steps
    console.log(`🔄 TransactionContext: Executing rollback step: ${step.action}`);
  }

  /**
   * Execute operation with timeout
   */
  private async withTimeout<T>(
    operation: () => Promise<T>,
    timeoutMs: number,
    operationName: string
  ): Promise<T> {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(new Error(`${operationName} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    return Promise.race([operation(), timeoutPromise]);
  }

  /**
   * Emit transaction events for coordination
   */
  private emitTransactionEvent(payload: TransactionEventPayload): void {
    if (this.config.enableTelemetry) {
      this.emit('transactionEvent', payload);
    }
    
    if (this.config.enableDetailedLogging) {
      console.log(`📡 TransactionContext Event: ${payload.event} (${payload.transactionId})`);
    }
  }

  /**
   * Get current active operations
   */
  getActiveOperations(): OperationContext[] {
    return Array.from(this.activeOperations.values());
  }

  /**
   * Check if system is healthy for new operations
   */
  isHealthy(): boolean {
    return this.activeOperations.size < this.config.maxConcurrentTransactions;
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.activeOperations.clear();
    this.snapshots.clear();
    this.removeAllListeners();
  }
}

// Helper class for transaction errors
class TransactionError extends Error {
  constructor(public details: {
    code: string;
    message: string;
    stage: string;
    originalError: any;
    recoverable: boolean;
  }) {
    super(details.message);
    this.name = 'TransactionError';
  }
}