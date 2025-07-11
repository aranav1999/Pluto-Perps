import { earlyDriftInitializer } from '@/shared/services/earlyDriftInitializer';

interface InitializationMetrics {
  startTime: number;
  endTime?: number;
  duration?: number;
  status: 'not_started' | 'initializing' | 'ready' | 'failed';
  walletAddress?: string;
  error?: string;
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
    };

    console.log('🔍 DriftMonitor: Started monitoring initialization for:', this.metrics.walletAddress);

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

    const status = earlyDriftInitializer.getStatus();
    
    console.log('📊 DriftMonitor: Performance Summary:', {
      wallet: this.metrics.walletAddress,
      duration: this.metrics.duration ? `${this.metrics.duration}ms` : 'ongoing',
      status: this.metrics.status,
      earlyInitializerStatus: status,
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
      if (!this.metrics || this.metrics.status !== 'initializing') {
        clearInterval(checkInterval);
        return;
      }

      const elapsed = Date.now() - this.metrics.startTime;
      const status = earlyDriftInitializer.getStatus();

      console.log(`⏳ DriftMonitor: ${elapsed}ms elapsed - Status:`, {
        isInitializing: status.isInitializing,
        isReady: status.isReady,
        hasAdditionalData: status.hasAdditionalData,
      });

      // Check if initialization completed
      if (status.isReady && !status.isInitializing) {
        this.markCompleted();
        clearInterval(checkInterval);
      }

      // Check for timeout (30 seconds)
      if (elapsed > 30000) {
        this.markFailed('Initialization timeout (30s)');
        clearInterval(checkInterval);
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
   * Check if early initialization provided speed benefit
   */
  checkSpeedBenefit(): {
    hasEarlyInit: boolean;
    speedBenefit: string;
    recommendation: string;
  } {
    const status = earlyDriftInitializer.getStatus();
    
    if (status.isReady) {
      return {
        hasEarlyInit: true,
        speedBenefit: 'INSTANT - Service was already initialized!',
        recommendation: 'Early initialization is working perfectly',
      };
    }

    if (status.isInitializing) {
      return {
        hasEarlyInit: true,
        speedBenefit: 'PARTIAL - Service is initializing in background',
        recommendation: 'Early initialization started but still in progress',
      };
    }

    return {
      hasEarlyInit: false,
      speedBenefit: 'NONE - Had to initialize from scratch',
      recommendation: 'Consider starting early initialization earlier in the app flow',
    };
  }

  /**
   * Generate performance report for debugging
   */
  generateReport(): string {
    const metrics = this.getMetrics();
    const status = earlyDriftInitializer.getStatus();
    const speedBenefit = this.checkSpeedBenefit();

    return `
🔍 DRIFT INITIALIZATION REPORT
=====================================
Wallet: ${metrics?.walletAddress || 'N/A'}
Duration: ${metrics?.duration ? `${metrics.duration}ms` : 'N/A'}
Status: ${metrics?.status || 'not_monitored'}
Error: ${metrics?.error || 'none'}

Early Initializer Status:
- Is Ready: ${status.isReady}
- Is Initializing: ${status.isInitializing}
- Has Additional Data: ${status.hasAdditionalData}
- Wallet Address: ${status.walletAddress || 'none'}

Speed Benefit Analysis:
- Has Early Init: ${speedBenefit.hasEarlyInit}
- Speed Benefit: ${speedBenefit.speedBenefit}
- Recommendation: ${speedBenefit.recommendation}

Timestamp: ${new Date().toISOString()}
=====================================
    `.trim();
  }
}

export const driftInitializationMonitor = DriftInitializationMonitor.getInstance();

// Auto-start monitoring when early initialization begins
if (__DEV__) {
  // Monitor early initialization starts
  const originalStartEarlyInit = earlyDriftInitializer.startEarlyInitialization.bind(earlyDriftInitializer);
  earlyDriftInitializer.startEarlyInitialization = function(walletAddress: string) {
    driftInitializationMonitor.startMonitoring(walletAddress);
    return originalStartEarlyInit(walletAddress);
  };
} 