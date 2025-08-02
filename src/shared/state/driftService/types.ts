export type DriftServiceStatus = 'idle' | 'initializing' | 'ready' | 'error' | 'reconnecting';

export interface DriftServiceState {
  // Service status
  status: DriftServiceStatus;
  
  // Service availability
  isReady: boolean;
  isInitializing: boolean;
  
  // User account status (local drift client)
  hasUserAccount: boolean;
  hasSwiftAccount: boolean;
  
  // Server-side account status (persistent, source of truth for UI)
  serverAccountStatus: {
    hasAccount: boolean;
    isLoading: boolean;
    lastChecked: number | null;
    error: string | null;
  };
  
  // ✅ Account deletion tracking to prevent race conditions
  isDeletingAccount: boolean;
  deletionInProgress: {
    subAccountId: number | null;
    startTime: number | null;
  };
  
  // Error tracking
  error: string | null;
  errorCount: number;
  lastErrorTime: number | null;
  
  // Initialization tracking
  initializationAttempts: number;
  lastInitializationTime: number | null;
  
  // Circuit breaker
  circuitBreakerOpen: boolean;
  circuitBreakerOpenUntil: number | null;
  
  // Current wallet
  currentWallet: string | null;
}

export interface InitializeDriftServicePayload {
  walletAddress: string;
  force?: boolean;
}

export interface DriftServiceError {
  message: string;
  code?: string;
  timestamp: number;
} 