/**
 * Atomic Transactions Redux State Types
 * 
 * Redux state management for atomic transaction operations
 */

export interface AtomicTransactionState {
  // Active transactions
  activeTransactions: Record<string, ActiveTransaction>;
  
  // Completed transactions history (limited to last 50)
  completedTransactions: CompletedTransaction[];
  
  // State coordination queue
  pendingStateUpdates: StateUpdateQueue[];
  
  // System health
  systemHealth: {
    isHealthy: boolean;
    activeCount: number;
    maxConcurrent: number;
    lastHealthCheck: number;
  };
  
  // Configuration
  config: TransactionSystemConfig;
}

export interface ActiveTransaction {
  id: string;
  type: 'deposit' | 'withdraw';
  walletAddress: string;
  status: 'preparing' | 'validating' | 'executing' | 'updating_state' | 'completing';
  startTime: number;
  currentStage: string;
  progress: number; // 0-100
  stageTimings: Record<string, number>;
  metadata: Record<string, any>;
}

export interface CompletedTransaction {
  id: string;
  type: 'deposit' | 'withdraw';
  walletAddress: string;
  status: 'completed' | 'failed' | 'rolled_back';
  startTime: number;
  endTime: number;
  totalDuration: number;
  stageTimings: Record<string, number>;
  error?: TransactionErrorDetails;
  finalStateChanges: Record<string, any>;
}

export interface TransactionErrorDetails {
  code: string;
  message: string;
  stage: string;
  recoverable: boolean;
  rollbackSuccessful?: boolean;
}

export interface StateUpdateQueue {
  id: string;
  transactionId: string;
  slices: Array<'portfolio' | 'driftService' | 'perpsPositions' | 'transactionHistory'>;
  actions: StateUpdateAction[];
  priority: 'high' | 'medium' | 'low';
  timestamp: number;
  status: 'pending' | 'executing' | 'completed' | 'failed';
}

export interface StateUpdateAction {
  slice: string;
  action: string;
  payload: any;
  dependencies?: string[];
}

export interface TransactionSystemConfig {
  maxConcurrentTransactions: number;
  defaultTimeoutMs: number;
  validationTimeoutMs: number;
  stateUpdateTimeoutMs: number;
  retryConfig: {
    maxRetries: number;
    baseDelayMs: number;
    exponentialBackoff: boolean;
  };
  enableTelemetry: boolean;
}

// Payload types for Redux actions
export interface StartTransactionPayload {
  id: string;
  type: 'deposit' | 'withdraw';
  walletAddress: string;
  metadata?: Record<string, any>;
}

export interface UpdateTransactionProgressPayload {
  id: string;
  status: ActiveTransaction['status'];
  stage: string;
  progress: number;
  stageTimings?: Record<string, number>;
}

export interface CompleteTransactionPayload {
  id: string;
  status: 'completed' | 'failed' | 'rolled_back';
  endTime: number;
  totalDuration: number;
  finalStateChanges: Record<string, any>;
  error?: TransactionErrorDetails;
}

export interface QueueStateUpdatePayload {
  transactionId: string;
  slices: Array<'portfolio' | 'driftService' | 'perpsPositions' | 'transactionHistory'>;
  actions: StateUpdateAction[];
  priority?: 'high' | 'medium' | 'low';
}

export interface ExecuteStateUpdatePayload {
  queueId: string;
}

export interface UpdateSystemHealthPayload {
  isHealthy: boolean;
  activeCount: number;
  lastHealthCheck: number;
}