/**
 * Optimized Position Polling Manager
 * High-performance polling system for position monitoring and verification
 */

import { store } from '@/shared/state/store';
import { 
  fetchUserPositions,
  showPnLModal,
  confirmOptimisticPosition,
  updatePollingState,
  confirmPositionClose
} from '@/shared/state/perpsPositions/reducer';
import { refreshPerpBalance } from '@/shared/state/portfolio/reducer';
import { PollingState } from '@/shared/state/perpsPositions/pollingTypes';

interface VerificationTask {
  id: string;
  type: 'ORDER_PLACEMENT' | 'POSITION_CLOSE';
  walletAddress: string;
  marketIndex?: number;
  startTime: number;
  interval: NodeJS.Timeout;
  maxAttempts: number;
  currentAttempts: number;
  metadata?: any;
}

export class SimplePositionPollingManager {
  private static instance: SimplePositionPollingManager;
  
  // Background monitoring
  private monitoringIntervals: Map<string, NodeJS.Timeout> = new Map();
  private monitoringStates: Map<string, 'IDLE' | 'MONITORING'> = new Map();
  
  // Active verifications
  private activeVerifications: Map<string, VerificationTask> = new Map();
  
  // Position counts for verification
  private lastKnownPositionCounts: Map<string, number> = new Map();
  
  // Configuration
  private config = {
    monitoringInterval: 8000, // 8s for background monitoring
    verificationInterval: 1000, // 1s for order/close verification
    maxVerificationAttempts: 30, // 30 seconds max
  };
  
  // Singleton
  public static getInstance(): SimplePositionPollingManager {
    if (!SimplePositionPollingManager.instance) {
      SimplePositionPollingManager.instance = new SimplePositionPollingManager();
    }
    return SimplePositionPollingManager.instance;
  }
  
  private constructor() {
    // Silent initialization for performance
  }
  
  /**
   * Start background monitoring for a wallet
   */
  public startMonitoring(walletAddress: string, positionCount: number): void {
    // Update position count
    this.lastKnownPositionCounts.set(walletAddress, positionCount);
    
    // If already monitoring, no need to start again
    if (this.monitoringStates.get(walletAddress) === 'MONITORING') {
      return;
    }
    
    // Clear any existing interval
    this.stopMonitoring(walletAddress);
    
    // Start monitoring only if there are positions
    if (positionCount > 0) {
      this.monitoringStates.set(walletAddress, 'MONITORING');
      
      // Update Redux state
      store.dispatch(updatePollingState({
        walletAddress,
        state: PollingState.POSITION_MONITORING
      }));
      
      // Start interval
      const interval = setInterval(async () => {
        await this.pollPositions(walletAddress, false);
      }, this.config.monitoringInterval);
      
      this.monitoringIntervals.set(walletAddress, interval);
    } else {
      this.monitoringStates.set(walletAddress, 'IDLE');
      
      // Update Redux state
      store.dispatch(updatePollingState({
        walletAddress,
        state: PollingState.IDLE
      }));
    }
  }
  
  /**
   * Stop background monitoring
   */
  public stopMonitoring(walletAddress: string): void {
    const interval = this.monitoringIntervals.get(walletAddress);
    if (interval) {
      clearInterval(interval);
      this.monitoringIntervals.delete(walletAddress);
    }
    
    this.monitoringStates.set(walletAddress, 'IDLE');
    
    // Update Redux state
    store.dispatch(updatePollingState({
      walletAddress,
      state: PollingState.IDLE
    }));
  }
  
  /**
   * Start order placement verification
   */
  public startOrderVerification(
    orderId: string, 
    walletAddress: string,
    metadata?: any
  ): void {
    // Update Redux state
    store.dispatch(updatePollingState({
      walletAddress,
      state: PollingState.ORDER_VERIFICATION
    }));
    
    const task: VerificationTask = {
      id: orderId,
      type: 'ORDER_PLACEMENT',
      walletAddress,
      startTime: Date.now(),
      maxAttempts: this.config.maxVerificationAttempts,
      currentAttempts: 0,
      metadata,
      interval: setInterval(() => {
        this.verifyOrderPlacement(task);
      }, this.config.verificationInterval)
    };
    
    this.activeVerifications.set(orderId, task);
  }
  
  /**
   * Start position close verification
   */
  public startCloseVerification(
    marketIndex: number,
    walletAddress: string,
    positionData: any
  ): void {
    const verificationId = `close_${marketIndex}_${Date.now()}`;
    
    // Update Redux state
    store.dispatch(updatePollingState({
      walletAddress,
      state: PollingState.CLOSE_VERIFICATION
    }));
    
    const task: VerificationTask = {
      id: verificationId,
      type: 'POSITION_CLOSE',
      walletAddress,
      marketIndex,
      startTime: Date.now(),
      maxAttempts: this.config.maxVerificationAttempts,
      currentAttempts: 0,
      metadata: positionData,
      interval: setInterval(() => {
        this.verifyPositionClose(task);
      }, this.config.verificationInterval)
    };
    
    this.activeVerifications.set(verificationId, task);
  }
  
  /**
   * Verify order placement
   */
  private async verifyOrderPlacement(task: VerificationTask): Promise<void> {
    task.currentAttempts++;
    
    try {
      // Fetch fresh positions
      const result = await store.dispatch(fetchUserPositions({
        walletAddress: task.walletAddress,
        forceRefresh: true,
        source: 'polling'
      }));
      
      if (fetchUserPositions.fulfilled.match(result)) {
        const positions = result.payload.positions || [];
        const currentCount = positions.filter(p => !p.isOptimistic).length;
        const previousCount = this.lastKnownPositionCounts.get(task.walletAddress) || 0;
        
        // Check if position count increased
        if (currentCount > previousCount) {
          // Update position count
          this.lastKnownPositionCounts.set(task.walletAddress, currentCount);
          
          // Confirm optimistic position
          if (task.metadata?.optimisticId) {
            store.dispatch(confirmOptimisticPosition({
              walletAddress: task.walletAddress,
              optimisticId: task.metadata.optimisticId,
              confirmedPosition: positions[positions.length - 1] // Assume newest position
            }));
          }
          
          // Clean up verification
          this.cleanupVerification(task);
          
          // Transition to monitoring
          this.startMonitoring(task.walletAddress, currentCount);
        } else if (task.currentAttempts >= task.maxAttempts) {
          this.cleanupVerification(task);
          
          // Return to previous state
          if (currentCount > 0) {
            this.startMonitoring(task.walletAddress, currentCount);
          } else {
            this.stopMonitoring(task.walletAddress);
          }
        }
      }
    } catch (error) {
      console.error('Position polling error:', error);
      if (task.currentAttempts >= task.maxAttempts) {
        this.cleanupVerification(task);
      }
    }
  }
  
  /**
   * Verify position close
   */
  private async verifyPositionClose(task: VerificationTask): Promise<void> {
    task.currentAttempts++;
    
    try {
      // Fetch fresh positions
      const result = await store.dispatch(fetchUserPositions({
        walletAddress: task.walletAddress,
        forceRefresh: true,
        source: 'polling'
      }));
      
      if (fetchUserPositions.fulfilled.match(result)) {
        const positions = result.payload.positions || [];
        const targetPosition = positions.find(p => p.marketIndex === task.marketIndex);
        
        // Check if position is gone
        if (!targetPosition) {
          // Update position count
          const currentCount = positions.filter(p => !p.isOptimistic).length;
          this.lastKnownPositionCounts.set(task.walletAddress, currentCount);
          
          // Confirm position close in Redux
          store.dispatch(confirmPositionClose({
            walletAddress: task.walletAddress,
            marketIndex: task.marketIndex!
          }));
          
          // Show PnL modal if we have the closed position data
          if (task.metadata) {
            store.dispatch(showPnLModal({
              walletAddress: task.walletAddress,
              positionData: task.metadata,
              successMessage: `Closed ${task.metadata.direction} ${task.metadata.market} position`,
              sourceComponent: 'position_close',
              displayMode: 'celebration',
              isRealizedPnL: true
            }));
          }
          
          // Refresh balance
          store.dispatch(refreshPerpBalance(task.walletAddress));
          
          // Clean up verification
          this.cleanupVerification(task);
          
          // Update monitoring state
          if (currentCount > 0) {
            this.startMonitoring(task.walletAddress, currentCount);
          } else {
            this.stopMonitoring(task.walletAddress);
          }
        } else if (task.currentAttempts >= task.maxAttempts) {
          this.cleanupVerification(task);
          
          // Return to monitoring
          const currentCount = positions.filter(p => !p.isOptimistic).length;
          if (currentCount > 0) {
            this.startMonitoring(task.walletAddress, currentCount);
          }
        }
      }
    } catch (error) {
      console.error('Position close verification error:', error);
      if (task.currentAttempts >= task.maxAttempts) {
        this.cleanupVerification(task);
      }
    }
  }
  
  /**
   * Poll positions for background monitoring
   */
  private async pollPositions(walletAddress: string, forceRefresh: boolean): Promise<void> {
    try {
      const result = await store.dispatch(fetchUserPositions({
        walletAddress,
        forceRefresh: true, // Always force refresh for real-time data during monitoring
        source: 'polling'
      }));
      
      if (fetchUserPositions.fulfilled.match(result)) {
        const positions = result.payload.positions || [];
        const currentCount = positions.filter(p => !p.isOptimistic).length;
        const previousCount = this.lastKnownPositionCounts.get(walletAddress) || 0;
        
        // Update count
        this.lastKnownPositionCounts.set(walletAddress, currentCount);
        
        // Check if we should stop monitoring
        if (currentCount === 0 && previousCount > 0) {
          this.stopMonitoring(walletAddress);
        }
      }
    } catch (error) {
      console.error('Position polling error:', error);
    }
  }
  
  /**
   * Clean up verification task
   */
  private cleanupVerification(task: VerificationTask): void {
    clearInterval(task.interval);
    this.activeVerifications.delete(task.id);
    
    // Check if there are other active verifications
    const hasOtherVerifications = Array.from(this.activeVerifications.values())
      .some(t => t.walletAddress === task.walletAddress);
    
    if (!hasOtherVerifications) {
      // No other verifications, return to appropriate state
      const positionCount = this.lastKnownPositionCounts.get(task.walletAddress) || 0;
      if (positionCount > 0) {
        // Return to monitoring
        store.dispatch(updatePollingState({
          walletAddress: task.walletAddress,
          state: PollingState.POSITION_MONITORING
        }));
      } else {
        // Return to idle
        store.dispatch(updatePollingState({
          walletAddress: task.walletAddress,
          state: PollingState.IDLE
        }));
      }
    }
  }
  
  /**
   * Get current status
   */
  public getStatus(walletAddress: string): {
    monitoringState: 'IDLE' | 'MONITORING';
    activeVerifications: number;
    positionCount: number;
  } {
    const verifications = Array.from(this.activeVerifications.values())
      .filter(t => t.walletAddress === walletAddress);
    
    return {
      monitoringState: this.monitoringStates.get(walletAddress) || 'IDLE',
      activeVerifications: verifications.length,
      positionCount: this.lastKnownPositionCounts.get(walletAddress) || 0
    };
  }
  
  /**
   * Force a single poll (for testing or manual refresh)
   */
  public async forcePoll(walletAddress: string): Promise<void> {
    await this.pollPositions(walletAddress, true);
  }
  
  /**
   * Clean up all resources
   */
  public cleanup(): void {
    // Clear all monitoring intervals
    this.monitoringIntervals.forEach(interval => clearInterval(interval));
    this.monitoringIntervals.clear();
    
    // Clear all verification tasks
    this.activeVerifications.forEach(task => clearInterval(task.interval));
    this.activeVerifications.clear();
    
    // Clear states
    this.monitoringStates.clear();
    this.lastKnownPositionCounts.clear();
  }
}

// Export singleton instance
export const simplePositionPollingManager = SimplePositionPollingManager.getInstance();
