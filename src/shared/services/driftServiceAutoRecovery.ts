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
  
  // Configuration
  private readonly HEALTH_CHECK_INTERVAL = 30000; // 30 seconds
  private readonly CONNECTION_MONITOR_INTERVAL = 10000; // 10 seconds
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
      await this.triggerRecovery('health_check_failed');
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

      // Test with a timeout
      await Promise.race([
        connection.getSlot(),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('Connection timeout')), 3000)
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
    console.warn(`⚠️ Health check failed [${type}]:`, error);
    
    this.healthMetrics.consecutiveFailures++;
    
    if (this.healthMetrics.consecutiveFailures >= this.MAX_CONSECUTIVE_FAILURES) {
      await this.triggerRecovery('health_check_failed');
    }
  }

  /**
   * Handle connection loss
   */
  private async handleConnectionLoss(): Promise<void> {
    console.warn('⚠️ Connection loss detected');
    await this.triggerRecovery('connection_lost');
  }

  /**
   * Trigger service recovery
   */
  async triggerRecovery(trigger: RecoveryTrigger): Promise<void> {
    if (this.recoveryInProgress) {
      console.log('🔄 Recovery already in progress, skipping duplicate trigger');
      return;
    }

    // Check circuit breaker
    const state = store.getState();
    if (state.driftService.circuitBreakerOpen && state.driftService.circuitBreakerOpenUntil) {
      if (Date.now() < state.driftService.circuitBreakerOpenUntil) {
        console.log('🔥 Circuit breaker open, skipping recovery attempt');
        return;
      }
    }

    console.log(`🚨 Triggering Drift service recovery [${trigger}] - Attempt ${this.recoveryAttempts + 1}/${this.maxRecoveryAttempts}`);
    
    this.recoveryInProgress = true;
    this.recoveryAttempts++;

    // Update status to reconnecting
    store.dispatch(setServiceStatus('reconnecting'));

    const recoveryStartTime = Date.now();
    let success = false;
    let error: string | undefined;

    try {
      // Stop current health monitoring during recovery
      this.stopHealthMonitoring();

      // Attempt service recovery
      success = await this.performRecovery();

      if (success) {
        console.log('✅ Drift service recovery successful');
        this.recoveryAttempts = 0;
        this.healthMetrics.consecutiveFailures = 0;
        this.healthMetrics.lastSuccessfulConnection = Date.now();
        
        // Restart health monitoring
        this.startHealthMonitoring();
        
      } else {
        error = 'Recovery attempt failed';
        console.warn('⚠️ Drift service recovery attempt failed');
        
        if (this.recoveryAttempts >= this.maxRecoveryAttempts) {
          console.error('❌ Max recovery attempts reached');
          error = `Max recovery attempts (${this.maxRecoveryAttempts}) reached`;
        } else {
          // Schedule next recovery attempt with exponential backoff
          this.scheduleRetry(trigger);
        }
      }

    } catch (recoveryError) {
      error = recoveryError instanceof Error ? recoveryError.message : String(recoveryError);
      console.error('❌ Recovery attempt threw error:', error);
      
      if (this.recoveryAttempts < this.maxRecoveryAttempts) {
        this.scheduleRetry(trigger);
      }
    }

    // Record recovery attempt
    const recoveryAttempt: RecoveryAttempt = {
      trigger,
      timestamp: recoveryStartTime,
      success,
      error,
      duration: Date.now() - recoveryStartTime,
      attempt: this.recoveryAttempts,
    };

    this.healthMetrics.recoveryAttempts = [
      recoveryAttempt,
      ...this.healthMetrics.recoveryAttempts.slice(0, 10) // Keep last 10 attempts
    ];

    this.recoveryInProgress = false;
  }

  /**
   * Perform the actual recovery
   */
  private async performRecovery(): Promise<boolean> {
    try {
      console.log('🔄 Performing Drift service recovery...');
      
      // Get UnifiedDriftManager from callback to avoid circular dependency
      const unifiedDriftManager = this.getUnifiedDriftManager();
      
      // Check if recovery is possible
      if (!unifiedDriftManager.canAttemptRecovery()) {
        console.warn('⚠️ Cannot attempt recovery - conditions not met');
        return false;
      }
      
      // Clean up existing service
      await unifiedDriftManager.forceCleanupForRecovery();
      
      // Get current wallet info
      const state = store.getState();
      const walletAddress = state.driftService.currentWallet;
      
      if (!walletAddress) {
        console.warn('⚠️ No wallet address available for recovery');
        return false;
      }
      
      // Use the existing initialize method which handles wallet connection internally
      console.log('🔄 Recovery using existing initialize method...');
      
      const recovered = await unifiedDriftManager.initialize(walletAddress);
      
      if (recovered) {
        // Verify recovery with a quick health check
        const driftService = unifiedDriftManager.getDriftService();
        if (driftService) {
          await driftService.getTotalCollateral(); // Quick validation
          return true;
        }
      }
      
      return false;
      
    } catch (error) {
      console.error('❌ Recovery process failed:', error);
      return false;
    }
  }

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
      this.triggerRecovery(trigger);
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
    await this.triggerRecovery('user_action_failed');
  }

  /**
   * Reset recovery state (for testing/debugging)
   */
  resetRecoveryState(): void {
    console.log('🔧 Resetting recovery state...');
    this.recoveryAttempts = 0;
    this.recoveryInProgress = false;
    this.healthMetrics.consecutiveFailures = 0;
    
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
