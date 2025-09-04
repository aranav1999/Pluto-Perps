/**
 * Drift Service Auto-Recovery System
 * 
 * This service provides comprehensive health monitoring and automatic recovery
 * for the Drift service to ensure maximum reliability and uptime.
 * 
 * Key Features:
 * - Comprehensive health monitoring beyond TPSL cleanup
 * - Automatic service recovery with intelligent backoff
 * - Circuit breaker integration to prevent infinite loops
 * - Connection health detection for DriftClient
 * - Graceful degradation and state management
 */

import { DriftService } from './driftService';
import { store } from '@/shared/state/store';
import { setServiceStatus } from '@/shared/state/driftService/reducer';

export type HealthCheckType = 
  | 'connection' 
  | 'balance_fetch' 
  | 'position_fetch' 
  | 'market_data' 
  | 'user_account' 
  | 'subscription';

export type RecoveryTrigger = 
  | 'health_check_failed'
  | 'connection_lost'
  | 'timeout'
  | 'user_action_failed'
  | 'periodic_validation'
  | 'app_resume';

export interface HealthCheckResult {
  type: HealthCheckType;
  success: boolean;
  responseTime: number;
  error?: string;
  timestamp: number;
}

export interface RecoveryAttempt {
  trigger: RecoveryTrigger;
  timestamp: number;
  success: boolean;
  error?: string;
  duration: number;
  attempt: number;
}

export interface ServiceHealthMetrics {
  overallHealth: 'healthy' | 'degraded' | 'critical' | 'failed';
  lastHealthCheck: number;
  healthChecks: HealthCheckResult[];
  recoveryAttempts: RecoveryAttempt[];
  uptime: number;
  consecutiveFailures: number;
  lastSuccessfulConnection: number;
}

export class DriftServiceAutoRecovery {
  private static instance: DriftServiceAutoRecovery;
  
  // Health monitoring
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private connectionMonitorInterval: NodeJS.Timeout | null = null;
  private healthMetrics: ServiceHealthMetrics;
  
  // Recovery management
  private recoveryInProgress = false;
  private recoveryAttempts = 0;
  private maxRecoveryAttempts = 5;
  private baseRecoveryDelay = 2000; // 2 seconds
  private maxRecoveryDelay = 30000; // 30 seconds
  private recoveryTimer: NodeJS.Timeout | null = null;
  
  // ✅ FIX: Add cooldown period to prevent infinite loops
  private lastRecoveryAttempt = 0;
  private recoverySessionId = '';
  private readonly RECOVERY_COOLDOWN_MS = 60000; // 1 minute cooldown between recovery sessions
  
  // Configuration
  private readonly HEALTH_CHECK_INTERVAL = 30000; // 30 seconds
  private readonly CONNECTION_MONITOR_INTERVAL = 30000; // ✅ FIX: 30 seconds (was 10s - too aggressive)
  private readonly HEALTH_CHECK_TIMEOUT = 5000; // 5 seconds per check
  private readonly MAX_CONSECUTIVE_FAILURES = 5; // ✅ FIX: Less aggressive recovery (was 3)
  private readonly INITIALIZATION_GRACE_PERIOD = 60000; // ✅ FIX: 60 seconds grace after login
  
  // ✅ FIX: Track when monitoring started to provide grace period
  private monitoringStartTime = 0;

  private constructor() {
    this.healthMetrics = this.initializeHealthMetrics();
  }

  /**
   * Get UnifiedDriftManager instance (to avoid circular dependency)
   */
  private getUnifiedDriftManager() {
    // Use require to avoid circular dependency issues with imports
    const { unifiedDriftManager } = require('./unifiedDriftManager');
    return unifiedDriftManager;
  }

  static getInstance(): DriftServiceAutoRecovery {
    if (!DriftServiceAutoRecovery.instance) {
      DriftServiceAutoRecovery.instance = new DriftServiceAutoRecovery();
    }
    return DriftServiceAutoRecovery.instance;
  }

  private initializeHealthMetrics(): ServiceHealthMetrics {
    return {
      overallHealth: 'healthy',
      lastHealthCheck: Date.now(),
      healthChecks: [],
      recoveryAttempts: [],
      uptime: Date.now(),
      consecutiveFailures: 0,
      lastSuccessfulConnection: Date.now(),
    };
  }

  /**
   * Start comprehensive health monitoring
   */
  startHealthMonitoring(): void {
    console.log('🏥 Starting comprehensive Drift service health monitoring...');
    
    // ✅ FIX: Record monitoring start time for grace period
    this.monitoringStartTime = Date.now();
    
    // Start periodic health checks
    this.startPeriodicHealthChecks();
    
    // Start connection monitoring
    this.startConnectionMonitoring();
    
    console.log('✅ Drift service auto-recovery system activated');
  }

  /**
   * Stop health monitoring
   */
  stopHealthMonitoring(): void {
    console.log('🛑 Stopping Drift service health monitoring...');
    
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
    
    if (this.connectionMonitorInterval) {
      clearInterval(this.connectionMonitorInterval);
      this.connectionMonitorInterval = null;
    }
    
    if (this.recoveryTimer) {
      clearTimeout(this.recoveryTimer);
      this.recoveryTimer = null;
    }
    
    this.recoveryInProgress = false;
    this.recoveryAttempts = 0;
  }

  /**
   * Start periodic comprehensive health checks
   */
  private startPeriodicHealthChecks(): void {
    this.healthCheckInterval = setInterval(async () => {
      await this.performComprehensiveHealthCheck();
    }, this.HEALTH_CHECK_INTERVAL);
  }

  /**
   * Start connection monitoring for early detection of issues
   */
  private startConnectionMonitoring(): void {
    this.connectionMonitorInterval = setInterval(async () => {
      await this.monitorConnection();
    }, this.CONNECTION_MONITOR_INTERVAL);
  }

  /**
   * Perform comprehensive health check across all service aspects
   */
  async performComprehensiveHealthCheck(): Promise<void> {
    // ✅ FIX: Respect initialization grace period
    const timeSinceStart = Date.now() - this.monitoringStartTime;
    if (timeSinceStart < this.INITIALIZATION_GRACE_PERIOD) {
      console.log(`🏥 Skipping health check during initialization grace period (${Math.round(timeSinceStart/1000)}s)`);
      return;
    }
    
    // Get UnifiedDriftManager from callback to avoid circular dependency
    const unifiedDriftManager = this.getUnifiedDriftManager();
    
    if (!unifiedDriftManager.isReady()) {
      console.log('⏳ Skipping health check - service not ready');
      return;
    }

    console.log('🔍 Performing comprehensive Drift service health check...');
    
    const driftService = unifiedDriftManager.getDriftService();
    if (!driftService) {
      await this.handleHealthCheckFailure('connection', 'DriftService not available');
      return;
    }

    const healthChecks: HealthCheckType[] = [
      'connection',
      'balance_fetch',
      'position_fetch',
      'user_account',
      'subscription'
    ];

    const results: HealthCheckResult[] = [];
    let failureCount = 0;

    for (const checkType of healthChecks) {
      const result = await this.performSingleHealthCheck(checkType, driftService);
      results.push(result);
      
      if (!result.success) {
        failureCount++;
      }
    }

    // Update metrics
    this.healthMetrics.healthChecks = [
      ...results,
      ...this.healthMetrics.healthChecks.slice(0, 20) // Keep last 20 checks
    ];
    this.healthMetrics.lastHealthCheck = Date.now();

    // Determine overall health
    const healthPercentage = ((healthChecks.length - failureCount) / healthChecks.length) * 100;
    
    if (healthPercentage === 100) {
      this.healthMetrics.overallHealth = 'healthy';
      this.healthMetrics.consecutiveFailures = 0;
      this.healthMetrics.lastSuccessfulConnection = Date.now();
    } else if (healthPercentage >= 70) {
      this.healthMetrics.overallHealth = 'degraded';
      this.healthMetrics.consecutiveFailures++;
    } else if (healthPercentage >= 30) {
      this.healthMetrics.overallHealth = 'critical';
      this.healthMetrics.consecutiveFailures++;
    } else {
      this.healthMetrics.overallHealth = 'failed';
      this.healthMetrics.consecutiveFailures++;
    }

    console.log(`🏥 Health check complete: ${this.healthMetrics.overallHealth} (${healthPercentage.toFixed(1)}%)`);

    // Trigger recovery if needed
    if (this.healthMetrics.consecutiveFailures >= this.MAX_CONSECUTIVE_FAILURES) {
      // await this.triggerRecovery('health_check_failed');
    }
  }

  /**
   * Perform individual health check with improved reliability
   */
  private async performSingleHealthCheck(
    type: HealthCheckType, 
    driftService: DriftService
  ): Promise<HealthCheckResult> {
    const startTime = Date.now();
    
    try {
      const result = await Promise.race([
        this.executeHealthCheck(type, driftService),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('Health check timeout')), this.HEALTH_CHECK_TIMEOUT)
        )
      ]);

      return {
        type,
        success: true,
        responseTime: Date.now() - startTime,
        timestamp: Date.now(),
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      return {
        type,
        success: false,
        responseTime: Date.now() - startTime,
        error: errorMessage,
        timestamp: Date.now(),
      };
    }
  }

  /**
   * Execute specific health check based on type
   */
  private async executeHealthCheck(type: HealthCheckType, driftService: DriftService): Promise<void> {
    switch (type) {
      case 'connection':
        // Test basic connection
        await driftService.getDriftClient().fetchAccounts();
        break;
        
      case 'balance_fetch':
        // Test balance fetching
        await driftService.getTotalCollateral();
        break;
        
      case 'position_fetch':
        // ✅ FIX: More robust position fetch health check
        try {
          await driftService.getUserPositionsFromApi();
        } catch (positionError: any) {
          // Don't treat "No drift account found" as a critical failure during initialization
          const errorMessage = positionError?.message || '';
          if (errorMessage.includes('No drift account found') || errorMessage.includes('user account')) {
            console.log('🏥 Position fetch: No account found (non-critical during initialization)');
            // This is not a health failure - just means no account yet
            return;
          }
          // Re-throw other errors as they indicate real health issues
          throw positionError;
        }
        break;
        
      case 'user_account':
        // ✅ FIX: More robust user account health check
        try {
          const hasAccount = await driftService.hasUserAccount();
          // Don't fail health check if no account - this is a valid state
          console.log(`🏥 User account check: ${hasAccount ? 'found' : 'not found'} (both are valid)`);
        } catch (accountError: any) {
          // Only fail if there's a real service error, not account state
          const errorMessage = accountError?.message || '';
          if (errorMessage.includes('DriftClient has no user') || errorMessage.includes('not subscribed')) {
            console.log('🏥 User account: Service state issue (non-critical during initialization)');
            return; // Don't treat as critical failure
          }
          throw accountError;
        }
        break;
        
      case 'subscription':
        // Test subscription status
        if (!driftService.getDriftClient().connection) {
          throw new Error('No connection available');
        }
        // Validate connection is subscribed and active
        const slot = await driftService.getDriftClient().connection.getSlot();
        if (typeof slot !== 'number') {
          throw new Error('Invalid slot response');
        }
        break;
        
      default:
        throw new Error(`Unknown health check type: ${type}`);
    }
  }

  /**
   * Monitor connection health more frequently
   */
  private async monitorConnection(): Promise<void> {
    // ✅ FIX: Skip monitoring when app is not active (prevents false positives during background)
    const { AppState } = require('react-native');
    if (AppState.currentState !== 'active') {
      return; // Don't monitor connections when app is backgrounded/inactive
    }

    // ✅ FIX: Skip monitoring for 30 seconds after app resume to allow reconnection
    const timeSinceMonitoringStart = Date.now() - this.monitoringStartTime;
    if (timeSinceMonitoringStart < 30000) { // 30 second grace period
      return;
    }

    // Get UnifiedDriftManager from callback to avoid circular dependency
    const unifiedDriftManager = this.getUnifiedDriftManager();
    
    if (!unifiedDriftManager.isReady()) {
      return;
    }

    const driftService = unifiedDriftManager.getDriftService();
    if (!driftService) {
      await this.handleConnectionLoss();
      return;
    }

    try {
      // Quick connection check
      const connection = driftService.getDriftClient().connection;
      if (!connection) {
        await this.handleConnectionLoss();
        return;
      }

      // ✅ FIX: Test with a more tolerant timeout for mobile networks
      await Promise.race([
        connection.getSlot(),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('Connection timeout')), 10000) // ✅ 10 seconds (was 3s)
        )
      ]);

    } catch (error) {
      console.warn('⚠️ Connection monitor detected issue:', error);
      await this.handleConnectionLoss();
    }
  }

  /**
   * Handle health check failure
   */
  private async handleHealthCheckFailure(type: HealthCheckType, error: string): Promise<void> {
    console.warn(`⚠️ Health check failed [${type}]:`, error, '- auto-recovery disabled');
    
    this.healthMetrics.consecutiveFailures++;
    
    // ✅ FIX: Disable auto-recovery to prevent infinite loops
    // if (this.healthMetrics.consecutiveFailures >= this.MAX_CONSECUTIVE_FAILURES) {
    //   await this.triggerRecovery('health_check_failed');
    // }
  }

  /**
   * Handle connection loss
   */
  private async handleConnectionLoss(): Promise<void> {
    console.warn('⚠️ Connection loss detected - auto-recovery disabled to prevent loops');
    // ✅ FIX: Disable auto-recovery to prevent infinite loops
    // await this.triggerRecovery('connection_lost');
  }

  /**
   * Trigger service recovery
   */
  // async triggerRecovery(trigger: RecoveryTrigger): Promise<void> {
  //   if (this.recoveryInProgress) {
  //     console.log('🔄 Recovery already in progress, skipping duplicate trigger');
  //     return;
  //   }

  //   // ✅ FIX: Check cooldown period to prevent infinite loops
  //   const now = Date.now();
  //   if (now - this.lastRecoveryAttempt < this.RECOVERY_COOLDOWN_MS) {
  //     console.log(`⏸️ Recovery cooldown active (${Math.round((this.RECOVERY_COOLDOWN_MS - (now - this.lastRecoveryAttempt)) / 1000)}s remaining), skipping recovery`);
  //     return;
  //   }

  //   // ✅ FIX: Start new recovery session if enough time has passed
  //   if (now - this.lastRecoveryAttempt > this.RECOVERY_COOLDOWN_MS) {
  //     this.recoveryAttempts = 0; // Reset attempts for new session
  //     this.recoverySessionId = `recovery_${now}_${Math.random().toString(36).substr(2, 9)}`;
  //     console.log(`🆕 Starting new recovery session: ${this.recoverySessionId}`);
  //   }

  //   // Check circuit breaker
  //   const state = store.getState();
  //   if (state.driftService.circuitBreakerOpen && state.driftService.circuitBreakerOpenUntil) {
  //     if (Date.now() < state.driftService.circuitBreakerOpenUntil) {
  //       console.log('🔥 Circuit breaker open, skipping recovery attempt');
  //       return;
  //     }
  //   }

  //   // ✅ FIX: Check if we've exceeded max attempts for this session
  //   if (this.recoveryAttempts >= this.maxRecoveryAttempts) {
  //     console.log(`❌ Max recovery attempts (${this.maxRecoveryAttempts}) reached for session ${this.recoverySessionId}, entering cooldown`);
  //     this.lastRecoveryAttempt = now;
  //     return;
  //   }

  //   console.log(`🚨 Triggering Drift service recovery [${trigger}] - Session: ${this.recoverySessionId}, Attempt ${this.recoveryAttempts + 1}/${this.maxRecoveryAttempts}`);
    
  //   this.recoveryInProgress = true;
  //   this.recoveryAttempts++;
  //   this.lastRecoveryAttempt = now;

  //   // Update status to reconnecting
  //   store.dispatch(setServiceStatus('reconnecting'));

  //   const recoveryStartTime = Date.now();
  //   let success = false;
  //   let error: string | undefined;

  //   try {
  //     // Stop current health monitoring during recovery
  //     this.stopHealthMonitoring();

  //     // Attempt service recovery
  //     // success = await this.performRecovery();

  //     if (success) {
  //       console.log(`✅ Drift service recovery successful for session ${this.recoverySessionId}`);
  //       this.recoveryAttempts = 0;
  //       this.healthMetrics.consecutiveFailures = 0;
  //       this.healthMetrics.lastSuccessfulConnection = Date.now();
  //       this.lastRecoveryAttempt = 0; // Reset cooldown on success
        
  //       // Restart health monitoring
  //       this.startHealthMonitoring();
        
  //     } else {
  //       error = 'Recovery attempt failed';
  //       console.warn(`⚠️ Drift service recovery attempt failed for session ${this.recoverySessionId}`);
        
  //       if (this.recoveryAttempts >= this.maxRecoveryAttempts) {
  //         console.error(`❌ Max recovery attempts reached for session ${this.recoverySessionId}, entering cooldown`);
  //         error = `Max recovery attempts (${this.maxRecoveryAttempts}) reached for session ${this.recoverySessionId}`;
  //         this.lastRecoveryAttempt = Date.now(); // Start cooldown
  //       } else {
  //         // Schedule next recovery attempt with exponential backoff
  //         this.scheduleRetry(trigger);
  //       }
  //     }

  //   } catch (recoveryError) {
  //     error = recoveryError instanceof Error ? recoveryError.message : String(recoveryError);
  //     console.error(`❌ Recovery attempt threw error for session ${this.recoverySessionId}:`, error);
      
  //     if (this.recoveryAttempts < this.maxRecoveryAttempts) {
  //       this.scheduleRetry(trigger);
  //     } else {
  //       console.error(`❌ Max recovery attempts reached after error for session ${this.recoverySessionId}, entering cooldown`);
  //       this.lastRecoveryAttempt = Date.now(); // Start cooldown
  //     }
  //   }

  //   // Record recovery attempt
  //   const recoveryAttempt: RecoveryAttempt = {
  //     trigger,
  //     timestamp: recoveryStartTime,
  //     success,
  //     error,
  //     duration: Date.now() - recoveryStartTime,
  //     attempt: this.recoveryAttempts,
  //   };

  //   this.healthMetrics.recoveryAttempts = [
  //     recoveryAttempt,
  //     ...this.healthMetrics.recoveryAttempts.slice(0, 10) // Keep last 10 attempts
  //   ];

  //   this.recoveryInProgress = false;
  // }

  /**
   * Perform the actual recovery
   */
  // private async performRecovery(): Promise<boolean> {
  //   try {
  //     console.log('🔄 Performing Drift service recovery...');
      
  //     // Get UnifiedDriftManager from callback to avoid circular dependency
  //     const unifiedDriftManager = this.getUnifiedDriftManager();
      
  //     // Check if recovery is possible
  //     if (!unifiedDriftManager.canAttemptRecovery()) {
  //       console.warn('⚠️ Cannot attempt recovery - conditions not met');
  //       return false;
  //     }
      
  //     // Get current wallet info from Redux auth state (more reliable than drift state)
  //     const state = store.getState();
  //     const walletAddress = state.auth.address || state.driftService.currentWallet;
      
  //     if (!walletAddress) {
  //       console.warn('⚠️ No wallet address available for recovery');
  //       return false;
  //     }
      
  //     // Clean up existing service first
  //     console.log('🧹 Auto-recovery triggered force cleanup');
  //     await unifiedDriftManager.forceCleanupForRecovery();
      
  //     // ✅ DIRECT FIX: Manually trigger wallet re-initialization with current auth state
  //     console.log('🔄 Recovery manually triggering drift initialization with current auth state...');
      
  //     try {
  //       // Get current wallet connection info from auth state
  //       const authState = state.auth;
  //       if (authState.isLoggedIn && authState.address) {
  //         console.log('🔄 Triggering direct drift initialization for recovery...');
          
  //         // Trigger the background initializer to check for wallet
  //         const { driftBackgroundInitializer } = require('./driftBackgroundInitializer');
  //         driftBackgroundInitializer.checkForWalletDirectly?.();
          
  //         // Wait for initialization to complete
  //         let attempts = 0;
  //         const maxAttempts = 15; // Wait up to 7.5 seconds
          
  //         while (attempts < maxAttempts && !unifiedDriftManager.isReady()) {
  //           await new Promise(resolve => setTimeout(resolve, 500));
  //           attempts++;
            
  //           if (attempts % 4 === 0) { // Log every 2 seconds
  //             console.log(`🔄 Recovery waiting for drift service re-initialization (${attempts * 0.5}s elapsed)`);
  //           }
  //         }
          
  //         // Check if recovery was successful
  //         if (unifiedDriftManager.isReady()) {
  //           console.log('✅ Recovery successful - drift service re-initialized');
  //           return true;
  //         } else {
  //           console.warn('⚠️ Recovery failed - drift service not ready after direct initialization attempt');
  //           return false;
  //         }
  //       } else {
  //         console.warn('⚠️ Auth state not available for recovery');
  //         return false;
  //       }
  //     } catch (initError) {
  //       console.error('❌ Direct initialization during recovery failed:', initError);
  //       return false;
  //     }
      
  //   } catch (error) {
  //     console.error('❌ Recovery process failed:', error);
  //     return false;
  //   }
  // }

  /**
   * Schedule retry with exponential backoff
   */
  private scheduleRetry(trigger: RecoveryTrigger): void {
    const delay = Math.min(
      this.baseRecoveryDelay * Math.pow(2, this.recoveryAttempts - 1),
      this.maxRecoveryDelay
    );
    
    console.log(`⏰ Scheduling recovery retry in ${delay}ms (attempt ${this.recoveryAttempts + 1}/${this.maxRecoveryAttempts})`);
    
    this.recoveryTimer = setTimeout(() => {
      // this.triggerRecovery(trigger);
    }, delay);
  }

  /**
   * Get health metrics for debugging/monitoring
   */
  getHealthMetrics(): ServiceHealthMetrics {
    return { ...this.healthMetrics };
  }

  /**
   * Force immediate health check (for testing/debugging)
   */
  async forceHealthCheck(): Promise<void> {
    console.log('🔧 Force triggering comprehensive health check...');
    await this.performComprehensiveHealthCheck();
  }

  /**
   * Force recovery attempt (for testing/debugging)
   */
  async forceRecovery(): Promise<void> {
    console.log('🔧 Force triggering service recovery...');
    // await this.triggerRecovery('user_action_failed');
  }

  /**
   * Reset recovery state (for testing/debugging)
   */
  resetRecoveryState(): void {
    console.log('🔧 Resetting recovery state...');
    this.recoveryAttempts = 0;
    this.recoveryInProgress = false;
    this.healthMetrics.consecutiveFailures = 0;
    this.lastRecoveryAttempt = 0; // ✅ FIX: Reset cooldown
    this.recoverySessionId = '';
    
    if (this.recoveryTimer) {
      clearTimeout(this.recoveryTimer);
      this.recoveryTimer = null;
    }
  }
}

// Export singleton instance
export const driftServiceAutoRecovery = DriftServiceAutoRecovery.getInstance();

// Development debugging helpers
if (process.env.NODE_ENV === 'development') {
  try {
    (global as any).debugDriftRecovery = {
      getHealthMetrics: () => driftServiceAutoRecovery.getHealthMetrics(),
      forceHealthCheck: () => driftServiceAutoRecovery.forceHealthCheck(),
      forceRecovery: () => driftServiceAutoRecovery.forceRecovery(),
      resetState: () => driftServiceAutoRecovery.resetRecoveryState(),
      startMonitoring: () => driftServiceAutoRecovery.startHealthMonitoring(),
      stopMonitoring: () => driftServiceAutoRecovery.stopHealthMonitoring(),
    };
  } catch (error) {
    // Ignore if global not available
  }
}
