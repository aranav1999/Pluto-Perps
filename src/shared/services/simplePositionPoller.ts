/**
 * Simple Position Poller
 * 
 * ✅ SIMPLIFIED APPROACH:
 * - Single 100ms interval when positions exist
 * - No complex state machines
 * - Uses Redux for all state management
 * - Triggers TPSL cache refresh when needed
 */

import { store } from '@/shared/state/store';
import { 
  fetchUserPositions,
  fetchTPSLOrders,
  updatePollingActive,
  updatePositionCount,
  invalidateTPSLCache
} from '@/shared/state/perpsPositions/reducer';
import { ordersPollingService } from './ordersPollingService';

interface PollingState {
  walletAddress: string;
  interval: NodeJS.Timeout;
  isActive: boolean;
  positionCount: number;
  lastPositions: Array<{
    marketIndex: number;
    baseAssetAmount: number;
    timestamp: number;
  }>;
  lastTPSLCheck: number;
  // ✅ CIRCUIT BREAKER: Track restart attempts to prevent infinite loops
  restartCount: number;
  lastRestartTime: number;
}

export class SimplePositionPoller {
  private static instance: SimplePositionPoller;
  private pollingIntervals: Map<string, PollingState> = new Map();
  private readonly POLLING_INTERVAL = 500; // 100ms as requested
  
  // ✅ CIRCUIT BREAKER: Constants to prevent infinite restart loops
  private readonly MAX_RESTART_ATTEMPTS = 5; // Max restarts within time window
  private readonly RESTART_WINDOW_MS = 30000; // 30 seconds
  private readonly CIRCUIT_BREAKER_COOLDOWN = 60000; // 60 seconds timeout
  
  // Singleton pattern
  public static getInstance(): SimplePositionPoller {
    if (!SimplePositionPoller.instance) {
      SimplePositionPoller.instance = new SimplePositionPoller();
    }
    return SimplePositionPoller.instance;
  }
  
  private constructor() {
    console.log('🏗️ SimplePositionPoller initialized with 100ms interval');
  }
  
  /**
   * Start 100ms polling for a wallet when positions exist (including optimistic positions)
   */
  public startPolling(walletAddress: string, positionCount: number): void {
    if (positionCount <= 0) {
      this.stopPolling(walletAddress);
      return;
    }
    
    // ✅ CIRCUIT BREAKER: Check for excessive restart attempts
    const existingState = this.pollingIntervals.get(walletAddress);
    if (existingState) {
      const now = Date.now();
      
      // Check if we're in circuit breaker cooldown
      if (existingState.restartCount >= this.MAX_RESTART_ATTEMPTS) {
        const timeSinceLastRestart = now - existingState.lastRestartTime;
        if (timeSinceLastRestart < this.CIRCUIT_BREAKER_COOLDOWN) {
          console.warn(`🚨 CIRCUIT BREAKER: Too many restart attempts for ${walletAddress.substring(0, 8)}... (${existingState.restartCount}/${this.MAX_RESTART_ATTEMPTS}). Cooling down for ${Math.round((this.CIRCUIT_BREAKER_COOLDOWN - timeSinceLastRestart) / 1000)}s`);
          return;
        } else {
          // Reset counter after cooldown
          existingState.restartCount = 0;
          console.log(`🔄 Circuit breaker reset for ${walletAddress.substring(0, 8)}... after cooldown`);
        }
      }
      
      // If already polling for this wallet
      if (existingState.isActive) {
        // Update position count but don't restart interval
        console.log(`⚡ Already polling for ${walletAddress.substring(0, 8)}..., updating count from ${existingState.positionCount} to ${positionCount}`);
        existingState.positionCount = positionCount;
        store.dispatch(updatePositionCount({ walletAddress, count: positionCount }));
        return;
      }
      
      // Track restart attempt
      const timeSinceLastRestart = now - existingState.lastRestartTime;
      if (timeSinceLastRestart < this.RESTART_WINDOW_MS) {
        existingState.restartCount += 1;
        console.log(`⚠️ Restart attempt ${existingState.restartCount}/${this.MAX_RESTART_ATTEMPTS} for ${walletAddress.substring(0, 8)}... within ${Math.round(timeSinceLastRestart / 1000)}s`);
      } else {
        // Reset counter if enough time has passed
        existingState.restartCount = 1;
      }
      existingState.lastRestartTime = now;
    }
    
    console.log(`🚀 SimplePositionPoller: Starting 100ms polling for ${positionCount} positions (${walletAddress.substring(0, 8)}...)`);
    
    // Clear any existing interval
    this.stopPolling(walletAddress);
    
    // Start new 100ms interval
    const interval = setInterval(async () => {
      try {
        await this.pollPositions(walletAddress);
      } catch (error) {
        console.error(`❌ Error in 100ms polling for ${walletAddress.substring(0, 8)}...:`, error);
      }
    }, this.POLLING_INTERVAL);
    
    // Store polling state
    const newState = {
      walletAddress,
      interval,
      isActive: true,
      positionCount,
      lastPositions: [],
      lastTPSLCheck: Date.now(),
      // ✅ CIRCUIT BREAKER: Initialize circuit breaker fields
      restartCount: existingState?.restartCount || 0,
      lastRestartTime: existingState?.lastRestartTime || Date.now(),
    };
    
    this.pollingIntervals.set(walletAddress, newState);
    
    // ✅ FIXED: Initialize event-driven orders service (no continuous polling)
    if (!ordersPollingService.isPollingActive(walletAddress)) {
      ordersPollingService.initializeWallet(walletAddress);
    }
    
    // Update Redux state
    store.dispatch(updatePollingActive({ walletAddress, isActive: true }));
    store.dispatch(updatePositionCount({ walletAddress, count: positionCount }));
    
    console.log(`✅ 100ms polling started for ${walletAddress.substring(0, 8)}... (${positionCount} positions)`);
    console.log(`📊 Polling intervals active: ${this.pollingIntervals.size}`);
    
    // Verify Redux state was updated
    setTimeout(() => {
      const state = store.getState();
      const reduxPollingActive = state.perpsPositions.isPollingActive[walletAddress];
      console.log(`🔍 Redux polling state verification:`, {
        walletAddress: walletAddress.substring(0, 8) + '...',
        reduxPollingActive,
        localPollingActive: this.pollingIntervals.has(walletAddress)
      });
    }, 100);
  }
  
  /**
   * Stop polling for a wallet when no positions exist
   */
  public stopPolling(walletAddress: string): void {
    const existingState = this.pollingIntervals.get(walletAddress);
    if (existingState) {
      clearInterval(existingState.interval);
      this.pollingIntervals.delete(walletAddress);
      
      console.log(`🛑 Stopped 100ms polling for ${walletAddress.substring(0, 8)}...`);
    }
    
    // ✅ FIXED: Clean up event-driven orders service
    if (ordersPollingService.isPollingActive(walletAddress)) {
      ordersPollingService.cleanupWallet(walletAddress);
    }
    
    // Update Redux state
    store.dispatch(updatePollingActive({ walletAddress, isActive: false }));
    store.dispatch(updatePositionCount({ walletAddress, count: 0 }));
  }
  
  /**
   * Stop all polling (for app cleanup)
   */
  public stopAllPolling(): void {
    console.log(`🛑 Stopping all 100ms polling (${this.pollingIntervals.size} active wallets)`);
    
    // ✅ NEW: Stop all independent orders polling as well
    ordersPollingService.stopAllPolling();
    
    this.pollingIntervals.forEach((pollingState, walletAddress) => {
      clearInterval(pollingState.interval);
      store.dispatch(updatePollingActive({ walletAddress, isActive: false }));
    });
    
    this.pollingIntervals.clear();
  }
  
  /**
   * Core polling function - fetches positions and manages TPSL cache
   */
  private async pollPositions(walletAddress: string): Promise<void> {
    // ✅ CRITICAL OPERATION COORDINATION: Defer polling during critical operations
    try {
      const { criticalOperationCoordinator } = require('@/shared/services/criticalOperationCoordinator');
      
      if (criticalOperationCoordinator.hasCriticalOperations()) {
        // Skip this polling cycle during critical operations to reduce system load
        console.log(`⏸️ Skipping position polling for ${walletAddress.substring(0, 8)}... due to critical operation`);
        return;
      }
    } catch (error) {
      // If coordinator is not available, continue with normal polling
    }

    try {
      // 1. Fetch positions (this is the primary purpose of 100ms polling)
      const resultAction = await store.dispatch(fetchUserPositions({
        walletAddress,
        forceRefresh: true,
        source: 'polling'
      }));
      
      if (fetchUserPositions.fulfilled.match(resultAction)) {
        const positions = resultAction.payload.positions || [];
        const realPositionCount = positions.filter(pos => !pos.isOptimistic).length;
        
        // ✅ NEW: Track position changes for TPSL execution detection
        const existingState = this.pollingIntervals.get(walletAddress);
        const previousPositionCount = existingState?.positionCount || 0;
        const previousPositions = existingState?.lastPositions || [];
        
        // Update position count in polling state
        if (existingState) {
          existingState.positionCount = realPositionCount;
          existingState.lastPositions = positions.map(p => ({
            marketIndex: p.marketIndex,
            baseAssetAmount: p.baseAssetAmount,
            timestamp: Date.now()
          }));
        }
        
        // ✅ ENHANCED: Detect TPSL execution and position size reductions
        if (previousPositions.length > 0 && this.shouldCheckForTPSLExecution(existingState)) {
          await this.detectAndCleanupExecutedTPSL(walletAddress, previousPositions, positions);
        }
        
        // ✅ NEW: Detect individual position size reductions (partial TPSL execution)
        if (previousPositions.length > 0 && positions.length > 0) {
          const positionSizeReductions = this.detectPositionSizeReductions(previousPositions, positions);
          
          if (positionSizeReductions.length > 0) {
            console.log(`🔍 Detected ${positionSizeReductions.length} position size reductions - potential TPSL execution`);
            
            // Trigger immediate cleanup for each affected market
            positionSizeReductions.forEach(({ marketIndex }) => {
              setImmediate(async () => {
                try {
                  console.log(`⚡ IMMEDIATE TPSL cleanup for market ${marketIndex} after size reduction...`);
                  const { unifiedDriftManager } = require('@/shared/services/unifiedDriftManager');
                  const result = await unifiedDriftManager.triggerImmediateHealthCheck();
                  
                  if (result.success && result.cancelledCount > 0) {
                    console.log(`🧹 Size reduction cleanup: removed ${result.cancelledCount} orders from market ${marketIndex}`);
                  }
                } catch (error) {
                  console.warn(`⚠️ Size reduction cleanup failed for market ${marketIndex}:`, error);
                }
              });
            });
          }
        }
        
        // ✅ FIXED: Event-driven TPSL check when positions are closed
        if (realPositionCount === 0 && previousPositionCount > 0) {
          console.log(`🚨 All positions closed, checking for TPSL order execution for ${walletAddress.substring(0, 8)}...`);
          
          // ✅ EVENT-DRIVEN: Fetch TPSL orders to check for execution
          ordersPollingService.fetchTPSLOrders(walletAddress, 'position_closed');
          
          // ✅ CLEANUP: Remove any orphaned TPSL orders after position closure
          setImmediate(async () => {
            try {
              console.log('🚀 Cleanup orphaned TPSL orders after position closure...');
              const { unifiedDriftManager } = require('@/shared/services/unifiedDriftManager');
              const result = await unifiedDriftManager.cleanupOrphanedTPSLOrders('periodic_health_check');
              
              if (result.success && result.cancelledCount > 0) {
                console.log(`✅ Cleaned up ${result.cancelledCount} orphaned orders after position closure`);
              }
            } catch (error) {
              console.warn('⚠️ TPSL cleanup after position closure failed:', error);
            }
          });
        }
        
        // Stop polling if no positions left
        if (realPositionCount === 0) {
          console.log(`🛑 No positions detected, stopping 100ms polling for ${walletAddress.substring(0, 8)}...`);
          this.stopPolling(walletAddress);
          return;
        }
        
        // ✅ FIXED: No more aggressive TPSL polling during position updates
        // TPSL orders will only be fetched when:
        // 1. TPSL orders are placed/updated/cancelled (event-driven)
        // 2. Positions are closed (to check for execution)
        // 3. Manual refresh requested
        
        // Position polling focuses only on position updates
        
      } else if (fetchUserPositions.rejected.match(resultAction)) {
        console.warn(`⚠️ Position fetch failed during polling for ${walletAddress.substring(0, 8)}...:`, resultAction.payload);
      }
      
    } catch (error) {
      console.error(`❌ Error in pollPositions for ${walletAddress.substring(0, 8)}...:`, error);
    }
  }
  
  /**
   * Force refresh TPSL cache for a wallet
   */
  public refreshTPSLCache(walletAddress: string, reason: 'order_placed' | 'order_cancelled' | 'position_closed' | 'manual' = 'manual'): void {
    store.dispatch(invalidateTPSLCache({ walletAddress, reason }));
    
    // Trigger fresh fetch
    store.dispatch(fetchTPSLOrders({ walletAddress, forceRefresh: true }));
  }
  
  /**
   * Get polling status for debugging
   */
  public getPollingStatus(): {
    activeWallets: number;
    pollingStates: Record<string, { isActive: boolean; positionCount: number }>;
  } {
    const states: Record<string, { isActive: boolean; positionCount: number }> = {};
    
    this.pollingIntervals.forEach((pollingState, walletAddress) => {
      states[walletAddress] = {
        isActive: pollingState.isActive,
        positionCount: pollingState.positionCount,
      };
    });
    
    return {
      activeWallets: this.pollingIntervals.size,
      pollingStates: states,
    };
  }
  
  /**
   * Check if wallet is currently being polled
   */
  public isPollingActive(walletAddress: string): boolean {
    const pollingState = this.pollingIntervals.get(walletAddress);
    return pollingState?.isActive || false;
  }

  /**
   * ✅ NEW: Check if enough time has passed for TPSL execution detection
   */
  private shouldCheckForTPSLExecution(pollingState: PollingState | undefined): boolean {
    if (!pollingState) return false;
    
    const now = Date.now();
    const timeSinceLastCheck = now - (pollingState.lastTPSLCheck || 0);
    
    // Check every 2 seconds to avoid excessive detection attempts
    return timeSinceLastCheck > 2000;
  }

  /**
   * ✅ NEW: Detect position size reductions that indicate TPSL execution
   */
  private detectPositionSizeReductions(
    previousPositions: Array<{ marketIndex: number; baseAssetAmount: number; timestamp: number }>,
    currentPositions: Array<{ marketIndex: number; baseAssetAmount: number }>
  ): Array<{ marketIndex: number; previousSize: number; currentSize: number; reduction: number }> {
    const reductions: Array<{ marketIndex: number; previousSize: number; currentSize: number; reduction: number }> = [];
    
    // Compare each current position with its previous state
    currentPositions.forEach(currentPos => {
      const previousPos = previousPositions.find(prev => prev.marketIndex === currentPos.marketIndex);
      
      if (previousPos) {
        const previousSize = Math.abs(previousPos.baseAssetAmount);
        const currentSize = Math.abs(currentPos.baseAssetAmount);
        const reduction = previousSize - currentSize;
        
        // Consider it a significant reduction if position reduced by more than 1% of original size
        const reductionPercentage = previousSize > 0 ? (reduction / previousSize) * 100 : 0;
        
        if (reduction > 0.001 && reductionPercentage > 1) {
          reductions.push({
            marketIndex: currentPos.marketIndex,
            previousSize,
            currentSize,
            reduction
          });
        }
      }
    });
    
    return reductions;
  }

  /**
   * ✅ NEW: Detect TPSL execution by comparing position changes and trigger cleanup
   */
  private async detectAndCleanupExecutedTPSL(
    walletAddress: string,
    previousPositions: Array<{ marketIndex: number; baseAssetAmount: number; timestamp: number }>,
    currentPositions: Array<any>
  ): Promise<void> {
    try {
      // Get drift service for detection
      const { unifiedDriftManager } = require('@/shared/services/unifiedDriftManager');
      const driftService = await unifiedDriftManager.waitForDriftService();
      
      if (!driftService) {
        console.warn('⚠️ Drift service not available for TPSL execution detection');
        return;
      }

      const marketsWithExecution: number[] = [];
      
      // Compare each position for size changes
      for (const prevPos of previousPositions) {
        const currentPos = currentPositions.find(p => p.marketIndex === prevPos.marketIndex);
        
        if (currentPos) {
          // Position still exists, check for size reduction
          const detection = driftService.detectTPSLExecution(
            prevPos.marketIndex,
            prevPos.baseAssetAmount,
            currentPos.baseAssetAmount
          );
          
          if (detection.executed && detection.confidence !== 'low') {
            marketsWithExecution.push(prevPos.marketIndex);
          }
        } else {
          // Position no longer exists - could be full close via TPSL
          marketsWithExecution.push(prevPos.marketIndex);
        }
      }

      // Update last check time
      const pollingState = this.pollingIntervals.get(walletAddress);
      if (pollingState) {
        pollingState.lastTPSLCheck = Date.now();
      }

      // Trigger cleanup for markets with detected execution
      if (marketsWithExecution.length > 0) {
        // Use background cleanup to avoid blocking polling
        setTimeout(async () => {
          try {
            await unifiedDriftManager.cleanupOrphanedTPSLOrders('periodic_health_check');
          } catch (error) {
            console.warn('⚠️ TPSL execution cleanup failed:', error);
          }
        }, 100);
      }
      
    } catch (error) {
      console.warn('⚠️ TPSL execution detection failed:', error);
    }
  }
}

// Export singleton instance
export const simplePositionPoller = SimplePositionPoller.getInstance();

// ✅ DEBUG: Global debug helper (only in development)
if (process.env.NODE_ENV === 'development') {
  try {
    (global as any).debugSimplePoller = () => {
      const status = simplePositionPoller.getPollingStatus();
      console.log('🔍 Simple Position Poller Debug Status:', {
        ...status,
        timestamp: new Date().toISOString()
      });
      return status;
    };
    
    // Add a helper to force start polling for testing
    (global as any).forceStartPolling = (walletAddress: string) => {
      console.log(`🚀 DEBUG: Force starting 100ms polling for ${walletAddress.substring(0, 8)}...`);
      simplePositionPoller.startPolling(walletAddress, 1);
    };
    
    // Add helper to check Redux state
    (global as any).checkPollingReduxState = (walletAddress: string) => {
      const state = store.getState();
      console.log('🔍 Redux Polling State:', {
        isPollingActive: state.perpsPositions.isPollingActive[walletAddress],
        positionCount: state.perpsPositions.positionCounts[walletAddress],
        positionsLength: state.perpsPositions.positions[walletAddress]?.length || 0,
        tpslOrdersLength: state.perpsPositions.tpslOrders[walletAddress]?.orders?.length || 0
      });
    };
  } catch (error) {
    console.warn('Could not set up debug helper:', error);
  }
}
