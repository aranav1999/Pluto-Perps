/**
 * Position Close Polling Service
 * 
 * Manages 500ms polling intervals that start after position close confirmation
 * and poll the drift positions API until a new closed position entry is found
 */

import { store } from '@/shared/state/store';
import { 
  pollForClosedPosition,
  startPositionClosePolling,
  stopPositionClosePolling,
  cleanupStalePositionClosePolling
} from '@/shared/state/perpsPositions';

interface ActivePolling {
  walletAddress: string;
  marketIndex: number;
  intervalId: NodeJS.Timeout;
  startTime: number;
  closeInitiatedTimestamp: number;
}

export class PositionClosePollingService {
  private static instance: PositionClosePollingService;
  private activePolling: Map<string, ActivePolling> = new Map();
  private readonly POLLING_INTERVAL = 500; // 500ms as requested
  
  // Singleton pattern
  public static getInstance(): PositionClosePollingService {
    if (!PositionClosePollingService.instance) {
      PositionClosePollingService.instance = new PositionClosePollingService();
    }
    return PositionClosePollingService.instance;
  }
  
  private constructor() {
    // Auto-cleanup stale polling every 60 seconds
    setInterval(() => {
      this.cleanupStalePolling();
    }, 60000);
  }
  
  /**
   * Start polling for a closed position entry after position close confirmation
   */
  public startPolling(
    walletAddress: string, 
    marketIndex: number, 
    closeInitiatedTimestamp: number
  ): void {
    const pollingKey = `${walletAddress}:${marketIndex}`;
    
    // Stop any existing polling for this position
    this.stopPolling(walletAddress, marketIndex);
    
    // Start Redux state tracking
    store.dispatch(startPositionClosePolling({
      walletAddress,
      marketIndex,
      closeInitiatedTimestamp
    }));
    
    // Start 500ms interval
    const intervalId = setInterval(async () => {
      try {
        // Dispatch the polling thunk
        const result = await store.dispatch(pollForClosedPosition({
          walletAddress,
          marketIndex
        }));
        
        // Check if polling should stop
        if (pollForClosedPosition.fulfilled.match(result)) {
          const { foundEntry } = result.payload;
          if (foundEntry) {
            // Entry found - polling will be stopped by the thunk
            this.stopPolling(walletAddress, marketIndex);
          }
        } else if (pollForClosedPosition.rejected.match(result)) {
          // Error or timeout - polling will be stopped by the thunk
          this.stopPolling(walletAddress, marketIndex);
        }
      } catch (error) {
        console.error(`❌ Error in position close polling interval for market ${marketIndex}:`, error);
        this.stopPolling(walletAddress, marketIndex);
      }
    }, this.POLLING_INTERVAL);
    
    // Track the active polling
    this.activePolling.set(pollingKey, {
      walletAddress,
      marketIndex,
      intervalId,
      startTime: Date.now(),
      closeInitiatedTimestamp
    });
  }
  
  /**
   * Stop polling for a specific position
   */
  public stopPolling(walletAddress: string, marketIndex: number): void {
    const pollingKey = `${walletAddress}:${marketIndex}`;
    const activePolling = this.activePolling.get(pollingKey);
    
    if (activePolling) {
      clearInterval(activePolling.intervalId);
      this.activePolling.delete(pollingKey);
      
      // Update Redux state
      store.dispatch(stopPositionClosePolling({
        walletAddress,
        marketIndex,
        reason: 'manual'
      }));
    }
  }
  
  /**
   * Stop all polling for a wallet
   */
  public stopAllPollingForWallet(walletAddress: string): void {
    const toStop = Array.from(this.activePolling.entries())
      .filter(([key]) => key.startsWith(`${walletAddress}:`));
    
    toStop.forEach(([key, polling]) => {
      clearInterval(polling.intervalId);
      this.activePolling.delete(key);
    });
  }
  
  /**
   * Check if polling is active for a specific position
   */
  public isPollingActive(walletAddress: string, marketIndex: number): boolean {
    const pollingKey = `${walletAddress}:${marketIndex}`;
    return this.activePolling.has(pollingKey);
  }
  
  /**
   * Get active polling count for a wallet
   */
  public getActivePollingCount(walletAddress: string): number {
    return Array.from(this.activePolling.keys())
      .filter(key => key.startsWith(`${walletAddress}:`))
      .length;
  }
  
  /**
   * Cleanup stale polling intervals
   */
  private cleanupStalePolling(): void {
    const now = Date.now();
    const STALE_THRESHOLD = 60000; // 60 seconds
    
    const staleEntries = Array.from(this.activePolling.entries())
      .filter(([, polling]) => now - polling.startTime > STALE_THRESHOLD);
    
    staleEntries.forEach(([key, polling]) => {
      clearInterval(polling.intervalId);
      this.activePolling.delete(key);
      
      // Also clean up Redux state
      store.dispatch(cleanupStalePositionClosePolling({
        walletAddress: polling.walletAddress
      }));
    });
  }
  
  /**
   * Stop all polling (for app cleanup)
   */
  public stopAllPolling(): void {
    this.activePolling.forEach((polling) => {
      clearInterval(polling.intervalId);
    });
    
    this.activePolling.clear();
  }
}

// Export singleton instance
export const positionClosePollingService = PositionClosePollingService.getInstance();
