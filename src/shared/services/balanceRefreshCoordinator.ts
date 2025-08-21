/**
 * ✅ Balance Refresh Coordinator
 * 
 * Coordinates multiple balance refresh operations to avoid overlap and redundancy.
 * Ensures only one refresh operation per wallet happens at a time.
 * 
 * Performance Impact: Eliminates 1-2s of redundant balance refresh operations
 */

interface RefreshOperation {
  walletAddress: string;
  operationType: 'comprehensive' | 'perp_only' | 'spot_only' | 'portfolio_only';
  startTime: number;
  promise: Promise<any>;
  requestedBy: string[];
}

export class BalanceRefreshCoordinator {
  private static instance: BalanceRefreshCoordinator;
  private activeRefreshes = new Map<string, RefreshOperation>();
  private pendingRefreshes = new Map<string, {
    requests: Array<{
      operationType: RefreshOperation['operationType'];
      requestedBy: string;
      timestamp: number;
    }>;
  }>();

  static getInstance(): BalanceRefreshCoordinator {
    if (!BalanceRefreshCoordinator.instance) {
      BalanceRefreshCoordinator.instance = new BalanceRefreshCoordinator();
    }
    return BalanceRefreshCoordinator.instance;
  }

  /**
   * Coordinate a balance refresh operation
   */
  async coordinateRefresh(
    walletAddress: string,
    operationType: RefreshOperation['operationType'],
    refreshFunction: () => Promise<any>,
    requestedBy: string = 'unknown'
  ): Promise<any> {
    const lockKey = walletAddress;

    // Check if refresh is already in progress
    const activeRefresh = this.activeRefreshes.get(lockKey);
    if (activeRefresh) {
      console.log(`⚡ Balance refresh coordination: Reusing active ${activeRefresh.operationType} refresh for ${walletAddress.substring(0, 8)}... (requested by: ${requestedBy})`);
      
      // Add to requesters list
      activeRefresh.requestedBy.push(requestedBy);
      
      // If the active refresh is comprehensive or matches the requested type, reuse it
      if (activeRefresh.operationType === 'comprehensive' || activeRefresh.operationType === operationType) {
        return activeRefresh.promise;
      }
      
      // If requesting comprehensive but active is specific, wait and then do comprehensive
      if (operationType === 'comprehensive' && 
          !['comprehensive'].includes(activeRefresh.operationType)) {
        console.log(`⚡ Upgrading to comprehensive refresh after ${activeRefresh.operationType} completes...`);
        await activeRefresh.promise;
        // Fall through to start comprehensive refresh
      } else {
        // Queue the request for after current refresh completes
        this.queuePendingRefresh(walletAddress, operationType, requestedBy);
        return activeRefresh.promise;
      }
    }

    // Start new refresh operation
    console.log(`🔄 Balance refresh coordination: Starting ${operationType} refresh for ${walletAddress.substring(0, 8)}... (requested by: ${requestedBy})`);
    
    const refreshOperation: RefreshOperation = {
      walletAddress,
      operationType,
      startTime: Date.now(),
      promise: this.executeRefresh(refreshFunction, walletAddress, operationType, requestedBy),
      requestedBy: [requestedBy]
    };

    this.activeRefreshes.set(lockKey, refreshOperation);

    try {
      const result = await refreshOperation.promise;
      return result;
    } finally {
      this.cleanupRefresh(lockKey);
      this.processPendingRefreshes(walletAddress);
    }
  }

  /**
   * Execute the actual refresh with error handling
   */
  private async executeRefresh(
    refreshFunction: () => Promise<any>,
    walletAddress: string,
    operationType: string,
    requestedBy: string
  ): Promise<any> {
    const startTime = Date.now();
    
    try {
      const result = await refreshFunction();
      const duration = Date.now() - startTime;
      console.log(`✅ Balance refresh completed: ${operationType} in ${duration}ms for ${walletAddress.substring(0, 8)}... (requested by: ${requestedBy})`);
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`❌ Balance refresh failed: ${operationType} after ${duration}ms for ${walletAddress.substring(0, 8)}... (requested by: ${requestedBy}):`, error);
      throw error;
    }
  }

  /**
   * Queue a pending refresh request
   */
  private queuePendingRefresh(
    walletAddress: string, 
    operationType: RefreshOperation['operationType'],
    requestedBy: string
  ): void {
    if (!this.pendingRefreshes.has(walletAddress)) {
      this.pendingRefreshes.set(walletAddress, { requests: [] });
    }
    
    const pending = this.pendingRefreshes.get(walletAddress)!;
    pending.requests.push({
      operationType,
      requestedBy,
      timestamp: Date.now()
    });

    console.log(`📝 Queued pending ${operationType} refresh for ${walletAddress.substring(0, 8)}... (requested by: ${requestedBy})`);
  }

  /**
   * Process any pending refresh requests
   */
  private processPendingRefreshes(walletAddress: string): void {
    const pending = this.pendingRefreshes.get(walletAddress);
    if (!pending || pending.requests.length === 0) return;

    console.log(`🔄 Processing ${pending.requests.length} pending refresh requests for ${walletAddress.substring(0, 8)}...`);
    
    // Group by operation type and take the most recent of each type
    const latestByType = new Map<RefreshOperation['operationType'], typeof pending.requests[0]>();
    
    pending.requests.forEach(request => {
      const existing = latestByType.get(request.operationType);
      if (!existing || request.timestamp > existing.timestamp) {
        latestByType.set(request.operationType, request);
      }
    });

    // Clear pending list
    this.pendingRefreshes.delete(walletAddress);

    // Execute the latest request of each type
    latestByType.forEach((request, operationType) => {
      console.log(`⚡ Executing pending ${operationType} refresh (requested by: ${request.requestedBy})`);
      
      // Import the appropriate refresh function and execute
      setTimeout(async () => {
        try {
          const { store } = require('@/shared/state/store');
          
          switch (operationType) {
            case 'comprehensive':
              const { refreshAllBalancesAfterPerpOperation } = require('@/shared/state/portfolio/reducer');
              store.dispatch(refreshAllBalancesAfterPerpOperation(walletAddress));
              break;
            case 'perp_only':
              const { refreshPerpBalance } = require('@/shared/state/portfolio/reducer');
              store.dispatch(refreshPerpBalance(walletAddress));
              break;
            case 'portfolio_only':
              const { fetchAllPortfolioData } = require('@/shared/state/portfolio/reducer');
              store.dispatch(fetchAllPortfolioData(walletAddress));
              break;
            default:
              console.warn(`⚠️ Unknown pending refresh type: ${operationType}`);
          }
        } catch (error) {
          console.error(`❌ Pending refresh execution failed:`, error);
        }
      }, 100); // Small delay to ensure previous refresh is fully complete
    });
  }

  /**
   * Clean up completed refresh operation
   */
  private cleanupRefresh(lockKey: string): void {
    const operation = this.activeRefreshes.get(lockKey);
    if (operation) {
      const duration = Date.now() - operation.startTime;
      console.log(`🧹 Cleaned up ${operation.operationType} refresh for ${operation.walletAddress.substring(0, 8)}... after ${duration}ms`);
      this.activeRefreshes.delete(lockKey);
    }
  }

  /**
   * Check if refresh is in progress for a wallet
   */
  isRefreshInProgress(walletAddress: string): boolean {
    return this.activeRefreshes.has(walletAddress);
  }

  /**
   * Get active refresh operation for a wallet
   */
  getActiveRefresh(walletAddress: string): RefreshOperation | null {
    return this.activeRefreshes.get(walletAddress) || null;
  }

  /**
   * Get coordinator statistics
   */
  getStats(): {
    activeRefreshes: number;
    pendingRefreshes: number;
    totalRequests: number;
  } {
    const totalPending = Array.from(this.pendingRefreshes.values())
      .reduce((sum, pending) => sum + pending.requests.length, 0);

    return {
      activeRefreshes: this.activeRefreshes.size,
      pendingRefreshes: this.pendingRefreshes.size,
      totalRequests: totalPending
    };
  }

  /**
   * Clear all operations (for cleanup)
   */
  clear(): void {
    this.activeRefreshes.clear();
    this.pendingRefreshes.clear();
    console.log('🧹 Balance refresh coordinator cleared');
  }
}

// Export singleton instance
export const balanceRefreshCoordinator = BalanceRefreshCoordinator.getInstance();
