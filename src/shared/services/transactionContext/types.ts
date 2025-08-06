/**
 * Atomic Transaction Context Types
 * 
 * This module defines the types for the atomic transaction context system
 * that ensures reliable deposits and withdrawals with coordinated state management.
 */

export type TransactionType = 'deposit' | 'withdraw';
export type TransactionStatus = 'preparing' | 'validating' | 'executing' | 'updating_state' | 'completed' | 'failed' | 'rolling_back' | 'rolled_back';

export interface TransactionParams {
  id: string;
  type: TransactionType;
  walletAddress: string;
  amount: number;
  timestamp: number;
}

export interface ValidationResult {
  success: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  confidence: number; // 0-100 confidence score
}

export interface ValidationError {
  code: string;
  message: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  retryable: boolean;
  suggestedAction?: string;
}

export interface ValidationWarning {
  code: string;
  message: string;
  impact: 'high' | 'medium' | 'low';
}

export interface StateSnapshot {
  timestamp: number;
  transactionId: string;
  states: {
    portfolio: any;
    driftService: any;
    perpsPositions: any;
    transactionHistory: any;
    auth: any;
  };
  checksums: Record<string, string>;
}

export interface StateUpdatePlan {
  portfolio?: {
    actions: string[];
    expectedChanges: Record<string, any>;
  };
  driftService?: {
    actions: string[];
    expectedChanges: Record<string, any>;
  };
  perpsPositions?: {
    actions: string[];
    expectedChanges: Record<string, any>;
  };
  transactionHistory?: {
    actions: string[];
    expectedChanges: Record<string, any>;
  };
  timing: {
    maxDuration: number;
    sequence: 'parallel' | 'sequential';
    dependencies: string[];
  };
}

export interface RollbackPlan {
  steps: RollbackStep[];
  maxRetries: number;
  timeoutMs: number;
}

export interface RollbackStep {
  action: string;
  parameters: Record<string, any>;
  order: number;
  critical: boolean;
}

export interface AtomicOperation<T = any> {
  id: string;
  type: TransactionType;
  
  // Pre-flight validation
  validate(): Promise<ValidationResult>;
  
  // Execute the core operation
  execute(): Promise<T>;
  
  // Define what states need updating
  getStateUpdatePlan(): StateUpdatePlan;
  
  // Rollback plan if anything fails
  getRollbackPlan(): RollbackPlan;
  
  // Progress tracking
  onProgress?: (progress: TransactionProgress) => void;
}

export interface TransactionProgress {
  stage: 'validation' | 'execution' | 'state_update' | 'completion';
  percentage: number;
  message: string;
  details?: Record<string, any>;
}

export interface TransactionResult<T = any> {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  result?: T;
  error?: TransactionError;
  duration: number;
  stageTimings: Record<string, number>;
  finalStateChanges: Record<string, any>;
}

export interface TransactionError {
  code: string;
  message: string;
  stage: string;
  originalError: any;
  recoverable: boolean;
  rollbackSuccessful?: boolean;
}

export interface StateRefreshPayload {
  walletAddress: string;
  operationType: TransactionType;
  affectedSystems: Array<'portfolio' | 'driftService' | 'perpsPositions' | 'transactionHistory'>;
  transactionId: string;
  forceRefresh?: boolean;
}

export interface OperationContext {
  transactionId: string;
  walletAddress: string;
  startTime: number;
  currentStage: string;
  metadata: Record<string, any>;
}

// Event types for the transaction system
export enum TransactionEvent {
  TRANSACTION_STARTED = 'transaction_started',
  VALIDATION_COMPLETED = 'validation_completed',
  EXECUTION_STARTED = 'execution_started',
  EXECUTION_COMPLETED = 'execution_completed',
  STATE_UPDATE_STARTED = 'state_update_started',
  STATE_UPDATE_COMPLETED = 'state_update_completed',
  TRANSACTION_COMPLETED = 'transaction_completed',
  TRANSACTION_FAILED = 'transaction_failed',
  ROLLBACK_STARTED = 'rollback_started',
  ROLLBACK_COMPLETED = 'rollback_completed',
  BALANCE_UPDATE_REQUIRED = 'balance_update_required',
  STATE_SYNC_REQUIRED = 'state_sync_required'
}

export interface TransactionEventPayload {
  transactionId: string;
  event: TransactionEvent;
  timestamp: number;
  data?: any;
}

// Configuration for the transaction system
export interface TransactionContextConfig {
  maxConcurrentTransactions: number;
  defaultTimeoutMs: number;
  validationTimeoutMs: number;
  stateUpdateTimeoutMs: number;
  rollbackTimeoutMs: number;
  retryConfig: {
    maxRetries: number;
    baseDelayMs: number;
    maxDelayMs: number;
    exponentialBackoff: boolean;
  };
  enableTelemetry: boolean;
  enableDetailedLogging: boolean;
}