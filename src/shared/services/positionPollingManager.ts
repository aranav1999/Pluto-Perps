import { 
  PollingState, 
  PollingContext, 
  StateTransition, 
  PollingConfig, 
  PollingStateInfo,
  StateTransitionCallback,
  PollingCallback,
  PositionCountChangeCallback
} from '@/shared/state/perpsPositions/pollingTypes';

/**
 * Centralized Position Polling Manager
 * 
 * Manages intelligent position polling with the following behavior:
 * - IDLE: No positions, no polling
 * - ORDER_VERIFICATION: 1s polling after order placed until position count increases
 * - POSITION_MONITORING: 10s polling when active positions exist
 * - CLOSE_VERIFICATION: 1s polling after close order until position count decreases
 */
export class PositionPollingManager {
  private static instance: PositionPollingManager;
  
  // Configuration
  private config: PollingConfig = {
    idleInterval: 0, // No polling when idle
    verificationInterval: 1000, // 1 second for order/close verification
    monitoringInterval: 10000, // 10 seconds for position monitoring
    maxVerificationAttempts: 30, // Max 30 seconds of verification attempts
    verificationTimeoutMs: 30000 // 30 second timeout for verification
  };
  
  // State management per wallet
  private pollingStates: Map<string, PollingStateInfo> = new Map();
  private pollingIntervals: Map<string, NodeJS.Timeout> = new Map();
  private positionCounts: Map<string, number> = new Map();
  
  // Callbacks
  private stateTransitionCallbacks: Set<StateTransitionCallback> = new Set();
  private pollingCallback: PollingCallback | null = null;
  private positionCountChangeCallbacks: Set<PositionCountChangeCallback> = new Set();
  
  // Singleton pattern
  public static getInstance(): PositionPollingManager {
    if (!PositionPollingManager.instance) {
      PositionPollingManager.instance = new PositionPollingManager();
    }
    return PositionPollingManager.instance;
  }
  
  private constructor() {
    console.log('🏗️ PositionPollingManager initialized');
  }
  
  /**
   * Initialize the polling manager with configuration and callbacks
   */
  public initialize(
    pollingCallback: PollingCallback,
    config?: Partial<PollingConfig>
  ): void {
    this.pollingCallback = pollingCallback;
    if (config) {
      this.config = { ...this.config, ...config };
    }
    console.log('✅ PositionPollingManager initialized with config:', this.config);
  }
  
  /**
   * Register a callback for state transitions
   */
  public onStateTransition(callback: StateTransitionCallback): () => void {
    this.stateTransitionCallbacks.add(callback);
    return () => this.stateTransitionCallbacks.delete(callback);
  }
  
  /**
   * Register a callback for position count changes
   */
  public onPositionCountChange(callback: PositionCountChangeCallback): () => void {
    this.positionCountChangeCallbacks.add(callback);
    return () => this.positionCountChangeCallbacks.delete(callback);
  }
  
  /**
   * Update position count and trigger state changes if needed
   */
  public updatePositionCount(walletAddress: string, newCount: number): void {
    const oldCount = this.positionCounts.get(walletAddress) || 0;
    
    if (oldCount !== newCount) {
      console.log(`📊 Position count changed for ${walletAddress}: ${oldCount} → ${newCount}`);
      
      this.positionCounts.set(walletAddress, newCount);
      
      // Notify position count change callbacks
      this.positionCountChangeCallbacks.forEach(callback => {
        try {
          callback(walletAddress, oldCount, newCount);
        } catch (error) {
          console.error('Error in position count change callback:', error);
        }
      });
      
      // Handle state transitions based on count changes
      this.handlePositionCountChange(walletAddress, oldCount, newCount);
    }
  }
  
  /**
   * Start order verification polling
   */
  public startOrderVerification(walletAddress: string, context: Omit<PollingContext, 'walletAddress'>): void {
    const fullContext: PollingContext = { ...context, walletAddress };
    
    this.transitionToState(walletAddress, PollingState.ORDER_VERIFICATION, fullContext);
  }
  
  /**
   * Start position close verification polling
   */
  public startCloseVerification(walletAddress: string, context: Omit<PollingContext, 'walletAddress'>): void {
    const fullContext: PollingContext = { ...context, walletAddress };
    
    this.transitionToState(walletAddress, PollingState.CLOSE_VERIFICATION, fullContext);
  }
  
  /**
   * Manually trigger position monitoring (for active positions)
   */
  public startPositionMonitoring(walletAddress: string): void {
    const context: PollingContext = {
      walletAddress,
      triggeredBy: 'background_sync',
      timestamp: Date.now()
    };
    
    this.transitionToState(walletAddress, PollingState.POSITION_MONITORING, context);
  }
  
  /**
   * Stop all polling for a wallet (e.g., when wallet disconnects)
   */
  public stopPolling(walletAddress: string): void {
    this.clearPollingInterval(walletAddress);
    this.pollingStates.delete(walletAddress);
    this.positionCounts.delete(walletAddress);
    console.log(`🛑 Stopped all polling for wallet: ${walletAddress}`);
  }
  
  /**
   * Stop all polling for all wallets
   */
  public stopAllPolling(): void {
    for (const walletAddress of this.pollingStates.keys()) {
      this.stopPolling(walletAddress);
    }
    console.log('🛑 Stopped all polling for all wallets');
  }
  
  /**
   * Get current polling state for a wallet
   */
  public getPollingState(walletAddress: string): PollingState {
    return this.pollingStates.get(walletAddress)?.state || PollingState.IDLE;
  }
  
  /**
   * Get detailed polling info for a wallet
   */
  public getPollingInfo(walletAddress: string): PollingStateInfo | null {
    return this.pollingStates.get(walletAddress) || null;
  }
  
  /**
   * Force a manual poll for a wallet
   */
  public async forcePoll(walletAddress: string): Promise<void> {
    if (this.pollingCallback) {
      console.log(`🔄 Manual poll triggered for ${walletAddress}`);
      await this.pollingCallback(walletAddress, true);
    }
  }

  /**
   * Get comprehensive status for debugging and UI
   */
  public getComprehensiveStatus(): {
    activeWallets: number;
    totalPollingStates: Record<string, PollingState>;
    positionCounts: Record<string, number>;
    hasActivePolling: boolean;
  } {
    const activeWallets = this.pollingStates.size;
    const totalPollingStates: Record<string, PollingState> = {};
    const positionCounts: Record<string, number> = {};
    
    for (const [walletAddress, stateInfo] of this.pollingStates) {
      totalPollingStates[walletAddress] = stateInfo.state;
    }
    
    for (const [walletAddress, count] of this.positionCounts) {
      positionCounts[walletAddress] = count;
    }
    
    const hasActivePolling = Array.from(this.pollingStates.values()).some(
      info => info.state !== PollingState.IDLE
    );
    
    return {
      activeWallets,
      totalPollingStates,
      positionCounts,
      hasActivePolling
    };
  }
  
  /**
   * Handle state transitions based on position count changes
   */
  private handlePositionCountChange(walletAddress: string, oldCount: number, newCount: number): void {
    const currentState = this.getPollingState(walletAddress);
    
    // Handle position count increase (order filled)
    if (newCount > oldCount && currentState === PollingState.ORDER_VERIFICATION) {
      console.log(`✅ Order filled detected: ${oldCount} → ${newCount} positions`);
      
      if (newCount > 0) {
        // Switch to position monitoring
        const context: PollingContext = {
          walletAddress,
          triggeredBy: 'background_sync',
          timestamp: Date.now()
        };
        this.transitionToState(walletAddress, PollingState.POSITION_MONITORING, context);
      } else {
        // No positions, go idle
        this.transitionToState(walletAddress, PollingState.IDLE);
      }
    }
    
    // Handle position count decrease (position closed)
    else if (newCount < oldCount && currentState === PollingState.CLOSE_VERIFICATION) {
      console.log(`✅ Position close detected: ${oldCount} → ${newCount} positions`);
      
      if (newCount > 0) {
        // Still have positions, continue monitoring
        const context: PollingContext = {
          walletAddress,
          triggeredBy: 'background_sync',
          timestamp: Date.now()
        };
        this.transitionToState(walletAddress, PollingState.POSITION_MONITORING, context);
      } else {
        // No positions left, go idle
        this.transitionToState(walletAddress, PollingState.IDLE);
      }
    }
    
    // Handle general position state changes
    else if (currentState === PollingState.IDLE && newCount > 0) {
      // Positions appeared while idle, start monitoring
      const context: PollingContext = {
        walletAddress,
        triggeredBy: 'background_sync',
        timestamp: Date.now()
      };
      this.transitionToState(walletAddress, PollingState.POSITION_MONITORING, context);
    }
    
    else if (currentState === PollingState.POSITION_MONITORING && newCount === 0) {
      // All positions gone, go idle
      this.transitionToState(walletAddress, PollingState.IDLE);
    }
  }
  
  /**
   * Core state transition logic
   */
  private transitionToState(
    walletAddress: string, 
    newState: PollingState, 
    context?: PollingContext
  ): void {
    const currentInfo = this.pollingStates.get(walletAddress);
    const currentState = currentInfo?.state || PollingState.IDLE;
    
    if (currentState === newState) {
      console.log(`⚡ Already in state ${newState} for ${walletAddress}`);
      return;
    }
    
    console.log(`🔄 State transition for ${walletAddress}: ${currentState} → ${newState}`);
    
    // Clear existing polling
    this.clearPollingInterval(walletAddress);
    
    // Create new state info
    const stateInfo: PollingStateInfo = {
      state: newState,
      interval: this.getIntervalForState(newState),
      startTime: Date.now(),
      lastPollTime: 0,
      attempts: 0,
      context
    };
    
    this.pollingStates.set(walletAddress, stateInfo);
    
    // Start new polling if needed
    if (newState !== PollingState.IDLE) {
      this.startPollingInterval(walletAddress, stateInfo);
    }
    
    // Notify state transition callbacks
    const transition: StateTransition = {
      from: currentState,
      to: newState,
      context: context || {
        walletAddress,
        triggeredBy: 'background_sync',
        timestamp: Date.now()
      },
      reason: `Position count: ${this.positionCounts.get(walletAddress) || 0}`
    };
    
    this.stateTransitionCallbacks.forEach(callback => {
      try {
        callback(transition);
      } catch (error) {
        console.error('Error in state transition callback:', error);
      }
    });
  }
  
  /**
   * Get polling interval for a given state
   */
  private getIntervalForState(state: PollingState): number {
    switch (state) {
      case PollingState.IDLE:
        return this.config.idleInterval;
      case PollingState.ORDER_VERIFICATION:
      case PollingState.CLOSE_VERIFICATION:
        return this.config.verificationInterval;
      case PollingState.POSITION_MONITORING:
        return this.config.monitoringInterval;
      default:
        return this.config.monitoringInterval;
    }
  }
  
  /**
   * Start polling interval for a wallet
   */
  private startPollingInterval(walletAddress: string, stateInfo: PollingStateInfo): void {
    if (!this.pollingCallback) {
      console.error('No polling callback registered');
      return;
    }
    
    const pollFunction = async () => {
      try {
        stateInfo.attempts++;
        stateInfo.lastPollTime = Date.now();
        
        console.log(`🔄 Polling ${walletAddress} in ${stateInfo.state} state (attempt ${stateInfo.attempts})`);
        
        await this.pollingCallback(walletAddress, false);
        
        // Check for verification timeout
        if ((stateInfo.state === PollingState.ORDER_VERIFICATION || 
             stateInfo.state === PollingState.CLOSE_VERIFICATION) &&
            (Date.now() - stateInfo.startTime) > this.config.verificationTimeoutMs) {
          
          console.warn(`⏰ Verification timeout for ${walletAddress}, switching to monitoring`);
          
          const positionCount = this.positionCounts.get(walletAddress) || 0;
          if (positionCount > 0) {
            this.startPositionMonitoring(walletAddress);
          } else {
            this.transitionToState(walletAddress, PollingState.IDLE);
          }
        }
        
      } catch (error) {
        console.error(`Error in polling for ${walletAddress}:`, error);
      }
    };
    
    // Start interval
    const interval = setInterval(pollFunction, stateInfo.interval);
    this.pollingIntervals.set(walletAddress, interval);
    
    console.log(`⏰ Started ${stateInfo.state} polling for ${walletAddress} every ${stateInfo.interval}ms`);
  }
  
  /**
   * Clear polling interval for a wallet
   */
  private clearPollingInterval(walletAddress: string): void {
    const interval = this.pollingIntervals.get(walletAddress);
    if (interval) {
      clearInterval(interval);
      this.pollingIntervals.delete(walletAddress);
      console.log(`🛑 Cleared polling interval for ${walletAddress}`);
    }
  }
}

// Export singleton instance
export const positionPollingManager = PositionPollingManager.getInstance();

// ✅ DEBUG: Global debug helper (only in development)
if (typeof __DEV__ !== 'undefined' && __DEV__) {
  try {
    (global as any).debugPollingManager = () => {
      const status = positionPollingManager.getComprehensiveStatus();
      console.log('🔍 Position Polling Manager Debug Status:', {
        ...status,
        timestamp: new Date().toISOString()
      });
      
      // List all wallet states
      Object.entries(status.totalPollingStates).forEach(([wallet, state]) => {
        const info = positionPollingManager.getPollingInfo(wallet);
        console.log(`📱 Wallet ${wallet.slice(0, 8)}... State: ${state}`, info);
      });
      
      return status;
    };
  } catch (error) {
    console.warn('Could not set up debug helper:', error);
  }
} 