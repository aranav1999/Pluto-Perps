/**
 * Drift Service Persistent State Types
 * 
 * This defines the critical drift service state that should persist across app restarts
 * to enable fast warm starts and avoid re-initialization
 */

export interface DriftServicePersistentState {
  // Core identifiers
  core: {
    walletAddress: string | null;
    activeSubAccountId: number;
    lastSuccessfulInit: number;
    isValid: boolean;
    initVersion: string; // Track initialization logic version for invalidation
  };
  
  // Connection state
  connection: {
    endpoint: string;
    lastValidated: number;
    params: {
      commitment: string;
      wsEndpoint?: string;
      httpHeaders?: Record<string, string>;
    };
    isHealthy: boolean;
  };
  
  // Account state
  accounts: {
    discovered: number[];
    hasUserAccount: boolean;
    hasSwiftAccount: boolean;
    hasHighLeverageMode: boolean; // ✅ NEW: Cache high leverage mode status
    highLeverageModeLastVerified: number; // ✅ NEW: Timestamp of last verification
    lastVerified: number;
    lastDiscovery: number;
  };
  
  // Subscription state (for quick restoration)
  subscription: {
    subscribedMarkets: number[];
    subscriptionConfig: any;
    lastSubscriptionTime: number;
    isSubscribed: boolean;
  };
  
  // Performance tracking
  performance: {
    avgInitTime: number;
    successfulInits: number;
    lastFailure: number;
    warmStartCount: number;
    fullInitCount: number;
  };
  
  // Cache validation
  cache: {
    balanceChecksum: string;
    positionChecksum: string;
    lastBalanceUpdate: number;
    lastPositionUpdate: number;
  };
}

export interface WarmStartValidationResult {
  isValid: boolean;
  reason?: string;
  fallbackRequired: boolean;
  validatedComponents: {
    walletMatch: boolean;
    timeValid: boolean;
    connectionValid: boolean;
    accountValid: boolean;
  };
}

export interface WarmStartMetrics {
  startTime: number;
  validationTime: number;
  restorationTime: number;
  totalTime: number;
  componentsRestored: string[];
  fallbackUsed: boolean;
}

// Payloads for actions
export interface UpdatePersistentStatePayload {
  walletAddress: string;
  updates: Partial<Omit<DriftServicePersistentState, 'core'>> & {
    core?: Partial<DriftServicePersistentState['core']>;
  };
}

export interface InvalidatePersistentStatePayload {
  reason: 'wallet_change' | 'init_failure' | 'cache_corruption' | 'manual';
  walletAddress?: string;
}

export interface WarmStartAttemptPayload {
  walletAddress: string;
  persistentState: DriftServicePersistentState;
}

// Constants
export const DRIFT_PERSISTENCE_VERSION = '1.0.0';
export const MAX_CACHE_AGE_MS = 60 * 60 * 1000; // 1 hour
export const MIN_WARM_START_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes between attempts
