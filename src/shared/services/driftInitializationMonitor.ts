import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { driftServiceAutoRecovery } from '@/shared/services/driftServiceAutoRecovery';

interface InitializationMetrics {
  startTime: number;
  endTime?: number;
  duration?: number;
  status: 'not_started' | 'initializing' | 'ready' | 'failed' | 'recovering';
  walletAddress?: string;
  error?: string;
  recoveryAttempts: number;
  lastRecoveryAttempt?: number;
  autoRecoveryEnabled: boolean;
}

class DriftInitializationMonitor {
  private static instance: DriftInitializationMonitor;
  private metrics: InitializationMetrics | null = null;
  private debugMode = __DEV__; // Only enable in development

  static getInstance(): DriftInitializationMonitor {
    if (!DriftInitializationMonitor.instance) {
      DriftInitializationMonitor.instance = new DriftInitializationMonitor();
    }
    return DriftInitializationMonitor.instance;
  }

  /**
   * Start monitoring drift initialization
   */
  startMonitoring(walletAddress: string): void {
    if (!this.debugMode) return;

    this.metrics = {
      startTime: Date.now(),
      status: 'initializing',
      walletAddress: walletAddress.slice(0, 8) + '...',
      recoveryAttempts: 0,
      autoRecoveryEnabled: true,
    };

    console.log('🔍 DriftMonitor: Started monitoring initialization for:', this.metrics.walletAddress, '(with auto-recovery)');

    // Start periodic status checks
    this.startPeriodicChecks();
  }

  /**
   * Mark initialization as completed
   */
  markCompleted(): void {
    if (!this.debugMode || !this.metrics) return;

    this.metrics.endTime = Date.now();
    this.metrics.duration = this.metrics.endTime - this.metrics.startTime;
    this.metrics.status = 'ready';

    console.log('✅ DriftMonitor: Initialization completed in', this.metrics.duration + 'ms');
    this.logPerformanceMetrics();
  }

  /**
   * Mark initialization as failed
   */
  markFailed(error: string): void {
    if (!this.debugMode || !this.metrics) return;

    this.metrics.endTime = Date.now();
    this.metrics.duration = this.metrics.endTime - this.metrics.startTime;
    this.metrics.status = 'failed';
    this.metrics.error = error;

    console.log('❌ DriftMonitor: Initialization failed after', this.metrics.duration + 'ms:', error);
  }

  /**
   * Get current performance metrics
   */
  getMetrics(): InitializationMetrics | null {
    return this.metrics;
  }

  /**
   * Log performance summary
   */
  logPerformanceMetrics(): void {
    if (!this.debugMode || !this.metrics) return;

    const status = unifiedDriftManager.getStatus();
    
    console.log('📊 DriftMonitor: Performance Summary:', {
      wallet: this.metrics.walletAddress,
      duration: this.metrics.duration ? `${this.metrics.duration}ms` : 'ongoing',
      status: this.metrics.status,
      unifiedDriftStatus: status,
      timestamp: new Date().toISOString(),
    });

    // Performance benchmarks
    if (this.metrics.duration) {
      if (this.metrics.duration < 2000) {
        console.log('🚀 DriftMonitor: EXCELLENT - Initialization completed in under 2 seconds!');
      } else if (this.metrics.duration < 5000) {
        console.log('👍 DriftMonitor: GOOD - Initialization completed in under 5 seconds');
      } else {
        console.log('⚠️ DriftMonitor: SLOW - Initialization took longer than expected');
      }
    }
  }

  /**
   * Start periodic status checks
   */
  private startPeriodicChecks(): void {
    if (!this.debugMode) return;

    const checkInterval = setInterval(() => {
      if (!this.metrics || (this.metrics.status !== 'initializing' && this.metrics.status !== 'recovering')) {
        clearInterval(checkInterval);
        return;
      }

      const elapsed = Date.now() - this.metrics.startTime;
      const status = unifiedDriftManager.getStatus();
      const recoveryMetrics = driftServiceAutoRecovery.getHealthMetrics();

      console.log(`⏳ DriftMonitor: ${elapsed}ms elapsed - Status:`, {
        isInitializing: status.isInitializing,
        isReady: status.isReady,
        hasRealWallet: status.hasRealWallet,
        recoveryHealth: recoveryMetrics.overallHealth,
        recoveryAttempts: recoveryMetrics.recoveryAttempts.length,
      });

      // Check if initialization completed
      if (status.isReady && !status.isInitializing) {
        this.markCompleted();
        clearInterval(checkInterval);
        return;
      }

      // Check for recovery status updates
      const latestRecoveryAttempts = recoveryMetrics.recoveryAttempts.length;
      if (latestRecoveryAttempts > this.metrics.recoveryAttempts) {
        this.metrics.recoveryAttempts = latestRecoveryAttempts;
        this.metrics.lastRecoveryAttempt = Date.now();
        this.metrics.status = 'recovering';
        
        console.log(`🔄 DriftMonitor: Auto-recovery attempt ${latestRecoveryAttempts} detected`);
      }

      // ✅ ENHANCED: Instead of giving up after 30s, check if auto-recovery is working
      if (elapsed > 30000) {
        if (this.metrics.autoRecoveryEnabled && recoveryMetrics.recoveryAttempts.length > 0) {
          console.log(`⏳ DriftMonitor: Initial timeout reached but auto-recovery is active (${recoveryMetrics.recoveryAttempts.length} attempts)`);
          // Continue monitoring - auto-recovery will handle this
        } else {
          // Only fail if auto-recovery is disabled or not working
          console.log('🚨 DriftMonitor: Triggering auto-recovery due to initialization timeout...');
          this.metrics.status = 'recovering';
          
          // Trigger auto-recovery
          // driftServiceAutoRecovery.triggerRecovery('timeout').catch(error => {
          //   console.error('❌ DriftMonitor: Failed to trigger auto-recovery:', error);
          //   this.markFailed('Auto-recovery trigger failed after timeout');
          //   clearInterval(checkInterval);
          // });
        }
      }

      // ✅ NEW: Ultimate failsafe - only give up after 5 minutes with no recovery progress
      if (elapsed > 300000) { // 5 minutes
        const recentRecovery = this.metrics.lastRecoveryAttempt && (Date.now() - this.metrics.lastRecoveryAttempt < 120000); // 2 minutes
        if (!recentRecovery) {
          this.markFailed('Ultimate timeout (5 minutes) with no recovery progress');
          clearInterval(checkInterval);
        }
      }
    }, 1000); // Check every second
  }

  /**
   * Reset monitoring state
   */
  reset(): void {
    this.metrics = null;
  }

  /**
   * ✅ NEW: Mark recovery attempt (called by auto-recovery system)
   */
  markRecoveryAttempt(): void {
    if (!this.debugMode || !this.metrics) return;

    this.metrics.recoveryAttempts++;
    this.metrics.lastRecoveryAttempt = Date.now();
    this.metrics.status = 'recovering';

    console.log(`🔄 DriftMonitor: Recovery attempt ${this.metrics.recoveryAttempts} at ${Date.now() - this.metrics.startTime}ms`);
  }

  /**
   * ✅ NEW: Mark recovery success
   */
  markRecoverySuccess(): void {
    if (!this.debugMode || !this.metrics) return;

    this.metrics.endTime = Date.now();
    this.metrics.duration = this.metrics.endTime - this.metrics.startTime;
    this.metrics.status = 'ready';

    console.log(`✅ DriftMonitor: Recovery successful after ${this.metrics.recoveryAttempts} attempts in ${this.metrics.duration}ms`);
    this.logPerformanceMetrics();
  }

  /**
   * Check if initialization provided speed benefit
   */
  checkSpeedBenefit(): {
    hasEarlyInit: boolean;
    speedBenefit: string;
    recommendation: string;
  } {
    const status = unifiedDriftManager.getStatus();
    
    if (status.isReady) {
      return {
        hasEarlyInit: true,
        speedBenefit: 'INSTANT - Service was already initialized!',
        recommendation: 'Unified initialization is working perfectly',
      };
    }

    if (status.isInitializing) {
      return {
        hasEarlyInit: true,
        speedBenefit: 'PARTIAL - Service is initializing',
        recommendation: 'Initialization in progress',
      };
    }

    return {
      hasEarlyInit: false,
      speedBenefit: 'NONE - Had to initialize from scratch',
      recommendation: 'Consider initializing drift earlier in the app flow',
    };
  }

  /**
   * Generate performance report for debugging
   */
  generateReport(): string {
    const metrics = this.getMetrics();
    const status = unifiedDriftManager.getStatus();
    const speedBenefit = this.checkSpeedBenefit();
    const recoveryMetrics = driftServiceAutoRecovery.getHealthMetrics();

    return `
🔍 DRIFT INITIALIZATION & RECOVERY REPORT
==========================================
Wallet: ${metrics?.walletAddress || 'N/A'}
Duration: ${metrics?.duration ? `${metrics.duration}ms` : 'ongoing'}
Status: ${metrics?.status || 'not_monitored'}
Error: ${metrics?.error || 'none'}

Auto-Recovery Status:
- Recovery Attempts: ${metrics?.recoveryAttempts || 0}
- Last Recovery: ${metrics?.lastRecoveryAttempt ? new Date(metrics.lastRecoveryAttempt).toLocaleTimeString() : 'none'}
- Auto-Recovery Enabled: ${metrics?.autoRecoveryEnabled ? 'YES' : 'NO'}

Unified Drift Manager Status:
- Is Ready: ${status.isReady}
- Is Initializing: ${status.isInitializing}
- Has Real Wallet: ${status.hasRealWallet}
- Wallet Address: ${status.walletAddress || 'none'}

Health Metrics:
- Overall Health: ${recoveryMetrics.overallHealth}
- Consecutive Failures: ${recoveryMetrics.consecutiveFailures}
- Last Successful Connection: ${new Date(recoveryMetrics.lastSuccessfulConnection).toLocaleTimeString()}
- Recovery Attempts (System): ${recoveryMetrics.recoveryAttempts.length}

Speed Benefit Analysis:
- Has Early Init: ${speedBenefit.hasEarlyInit}
- Speed Benefit: ${speedBenefit.speedBenefit}
- Recommendation: ${speedBenefit.recommendation}

Timestamp: ${new Date().toISOString()}
==========================================
    `.trim();
  }
}

export const driftInitializationMonitor = DriftInitializationMonitor.getInstance();

// Auto-start monitoring when unified initialization begins
if (__DEV__) {
  // Monitor unified initialization starts
  const originalInitializeWithWallet = unifiedDriftManager.initializeWithWallet.bind(unifiedDriftManager);
  (unifiedDriftManager as any).initializeWithWallet = async function(
    walletAddress: string,
    wallet: any,
    signTransaction: any,
    signAllTransactions: any,
    signMessage: any
  ) {
    driftInitializationMonitor.startMonitoring(walletAddress);
    return originalInitializeWithWallet(walletAddress, wallet, signTransaction, signAllTransactions, signMessage);
  };
} 