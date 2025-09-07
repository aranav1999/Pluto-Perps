/**
 * DriftInitializationState - Unified state management for drift initialization
 * 
 * This provides a single source of truth for:
 * 1. Initialization progress and status
 * 2. Loading states across all components
 * 3. Error states and recovery information
 * 4. Step-by-step progress tracking
 */

export type DriftInitializationStatus = 
  | 'idle'           // Not started
  | 'starting'       // Beginning initialization
  | 'validating'     // Validating cache and dependencies
  | 'connecting'     // Establishing connection
  | 'subscribing'    // Setting up subscriptions
  | 'verifying'      // Verifying service state
  | 'loading_data'   // Loading initial data
  | 'ready'          // Fully initialized and ready
  | 'error'          // Failed with error
  | 'recovering';    // Running recovery

export type DriftInitializationStep = 
  | 'cache_validation'
  | 'warm_start_attempt' 
  | 'connection_setup'
  | 'drift_service_init'
  | 'subscription_setup'
  | 'service_verification'
  | 'initial_data_load'
  | 'position_fetch'
  | 'polling_setup'
  | 'complete';

export interface DriftInitializationProgress {
  currentStep: DriftInitializationStep;
  stepProgress: number; // 0-100 for current step
  overallProgress: number; // 0-100 for entire process
  stepStartTime: number;
  totalStartTime: number;
  estimatedTimeRemaining?: number;
}

export interface DriftInitializationError {
  code: string;
  message: string;
  step: DriftInitializationStep;
  timestamp: number;
  recoverable: boolean;
  retryCount: number;
  lastRetryTime?: number;
  userFriendlyMessage: string;
  possibleCauses: string[];
  recommendedActions: string[];
}

export interface DriftInitializationMetrics {
  totalAttempts: number;
  successfulAttempts: number;
  failedAttempts: number;
  avgInitTime: number;
  warmStartSuccessRate: number;
  lastSuccessfulInit?: number;
  lastFailedInit?: number;
  failuresByStep: Record<DriftInitializationStep, number>;
}

export interface DriftRecoveryState {
  isRecovering: boolean;
  recoveryType: 'auto' | 'manual' | 'emergency' | null;
  recoveryStartTime?: number;
  recoveryActions: string[];
  needsUserAction: boolean;
  userActionMessage?: string;
}

export interface DriftInitializationState {
  // Core status
  status: DriftInitializationStatus;
  isInitializing: boolean;
  isReady: boolean;
  
  // Wallet context
  walletAddress: string | null;
  
  // Progress tracking
  progress: DriftInitializationProgress;
  
  // Error handling
  error: DriftInitializationError | null;
  
  // Recovery state
  recovery: DriftRecoveryState;
  
  // Performance metrics
  metrics: DriftInitializationMetrics;
  
  // Configuration
  config: {
    enableProgressTracking: boolean;
    enableMetrics: boolean;
    maxRetries: number;
    timeoutMs: number;
    enableAutoRecovery: boolean;
  };
  
  // Loading states for UI components
  uiStates: {
    showLoadingShimmer: boolean;
    showProgressBar: boolean;
    showErrorMessage: boolean;
    showRecoveryOptions: boolean;
    allowUserInteraction: boolean;
  };
}

// Payload types for actions

export interface StartInitializationPayload {
  walletAddress: string;
  type: 'fresh' | 'warm_start' | 'recovery';
  forceRestart?: boolean;
}

export interface UpdateProgressPayload {
  step: DriftInitializationStep;
  stepProgress: number;
  overallProgress: number;
  estimatedTimeRemaining?: number;
  message?: string;
}

export interface CompleteStepPayload {
  step: DriftInitializationStep;
  success: boolean;
  duration: number;
  data?: any;
}

export interface SetErrorPayload {
  error: Omit<DriftInitializationError, 'timestamp'>;
  shouldRetry?: boolean;
  retryDelayMs?: number;
}

export interface StartRecoveryPayload {
  type: 'auto' | 'manual' | 'emergency';
  reason: string;
  userTriggered?: boolean;
}

export interface UpdateRecoveryPayload {
  actions: string[];
  needsUserAction?: boolean;
  userActionMessage?: string;
}

export interface CompleteInitializationPayload {
  success: boolean;
  totalDuration: number;
  type: 'fresh' | 'warm_start' | 'recovery';
  accountState: {
    hasUserAccount: boolean;
    hasSwiftAccount: boolean;
  };
}
