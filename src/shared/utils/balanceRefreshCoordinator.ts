/**
 * ✅ Balance Refresh Coordinator
 * Prevents excessive balance refresh calls through intelligent debouncing and batching
 */

interface RefreshRequest {
  reasons: Set<string>;
  timeoutId: NodeJS.Timeout;
  timestamp: number;
  priority: 'normal' | 'high' | 'critical';
}

interface RefreshMetrics {
  totalRequests: number;
  batchedRequests: number;
  executedRefreshes: number;
  averageDebounceTime: number;
}

export class BalanceRefreshCoordinator {
  private static instance: BalanceRefreshCoordinator;
  private refreshQueue = new Map<string, RefreshRequest>();
  private metrics: RefreshMetrics = {
    totalRequests: 0,
    batchedRequests: 0,
    executedRefreshes: 0,
    averageDebounceTime: 0
  };
  
  // Configuration
  private readonly DEBOUNCE_MS = {
    normal: 2000,     // Normal operations (2s)
    high: 1000,       // User-initiated (1s)
    critical: 500     // Account creation, errors (500ms)
  };
  
  private readonly MAX_BATCH_REASONS = 5; // Max reasons to batch together
  
  // Singleton
  public static getInstance(): BalanceRefreshCoordinator {
    if (!BalanceRefreshCoordinator.instance) {
      BalanceRefreshCoordinator.instance = new BalanceRefreshCoordinator();
    }
    return BalanceRefreshCoordinator.instance;
  }
  
  private constructor() {
    console.log('⚡ BalanceRefreshCoordinator initialized');
  }
  
  /**
   * ✅ Request a balance refresh with intelligent batching
   */
  public requestRefresh(
    walletAddress: string, 
    reason: string, 
    priority: 'normal' | 'high' | 'critical' = 'normal',
    refreshFunction?: () => Promise<void>
  ): void {
    this.metrics.totalRequests++;
    
    const existing = this.refreshQueue.get(walletAddress);
    
    if (existing) {
      // ✅ BATCH: Add reason to existing request
      existing.reasons.add(reason);
      this.metrics.batchedRequests++;
      
      // ✅ PRIORITY: If new request has higher priority, reduce debounce time
      if (priority === 'critical' || (priority === 'high' && existing.priority === 'normal')) {
        clearTimeout(existing.timeoutId);
        existing.priority = priority;
        
        const timeoutId = setTimeout(() => {
          this.executeRefresh(walletAddress, refreshFunction);
        }, this.DEBOUNCE_MS[priority]);
        
        existing.timeoutId = timeoutId;
      }
      
      // Prevent batching too many reasons (performance)
      if (existing.reasons.size > this.MAX_BATCH_REASONS) {
        console.log(`⚡ Immediate execution due to too many batched reasons (${existing.reasons.size})`);
        clearTimeout(existing.timeoutId);
        this.executeRefresh(walletAddress, refreshFunction);
      }
      
      return;
    }
    
    // ✅ NEW REQUEST: Create new debounced refresh
    const timeoutId = setTimeout(() => {
      this.executeRefresh(walletAddress, refreshFunction);
    }, this.DEBOUNCE_MS[priority]);
    
    this.refreshQueue.set(walletAddress, {
      reasons: new Set([reason]),
      timeoutId,
      timestamp: Date.now(),
      priority
    });
    
    console.log(`📊 Refresh requested: ${reason} (${priority}) for ${walletAddress.slice(0,8)}... [Debounce: ${this.DEBOUNCE_MS[priority]}ms]`);
  }
  
  /**
   * ✅ Execute the actual refresh with all batched reasons
   */
  private async executeRefresh(walletAddress: string, customRefreshFunction?: () => Promise<void>): Promise<void> {
    const request = this.refreshQueue.get(walletAddress);
    if (!request) return;
    
    const reasons = Array.from(request.reasons);
    const debounceTime = Date.now() - request.timestamp;
    
    // Update metrics
    this.metrics.executedRefreshes++;
    this.metrics.averageDebounceTime = (this.metrics.averageDebounceTime + debounceTime) / 2;
    
    console.log(`🔄 Executing batched refresh for ${walletAddress.slice(0,8)}... [${reasons.join(', ')}] (Debounced: ${debounceTime}ms)`);
    
    try {
      if (customRefreshFunction) {
        await customRefreshFunction();
      } else {
        // Default refresh logic
        await this.defaultComprehensiveRefresh(walletAddress, reasons);
      }
      
      console.log(`✅ Batched refresh completed for ${walletAddress.slice(0,8)}... [${reasons.length} reasons]`);
    } catch (error) {
      console.error(`❌ Batched refresh failed for ${walletAddress.slice(0,8)}...`, error);
      
      // ✅ RETRY: On error, retry with critical priority after short delay
      setTimeout(() => {
        this.requestRefresh(walletAddress, 'retry_after_error', 'critical');
      }, 3000);
    } finally {
      this.refreshQueue.delete(walletAddress);
    }
  }
  
  /**
   * ✅ Default comprehensive refresh implementation
   */
  private async defaultComprehensiveRefresh(walletAddress: string, reasons: string[]): Promise<void> {
    // Use dynamic imports to avoid circular dependencies
    const { store } = await import('@/shared/state/store');
    const { refreshAllBalancesAfterPerpOperation } = await import('@/shared/state/portfolio/reducer');
    
    // Execute comprehensive refresh
    await store.dispatch(refreshAllBalancesAfterPerpOperation(walletAddress));
  }
  
  /**
   * ✅ Force immediate refresh (bypasses debouncing)
   */
  public forceImmediateRefresh(walletAddress: string, reason: string): void {
    const existing = this.refreshQueue.get(walletAddress);
    if (existing) {
      clearTimeout(existing.timeoutId);
      existing.reasons.add(reason);
    }
    
    console.log(`⚡ Forcing immediate refresh: ${reason} for ${walletAddress.slice(0,8)}...`);
    this.executeRefresh(walletAddress);
  }
  
  /**
   * ✅ Cancel any pending refresh for a wallet
   */
  public cancelPendingRefresh(walletAddress: string): void {
    const existing = this.refreshQueue.get(walletAddress);
    if (existing) {
      clearTimeout(existing.timeoutId);
      this.refreshQueue.delete(walletAddress);
      console.log(`🚫 Cancelled pending refresh for ${walletAddress.slice(0,8)}...`);
    }
  }
  
  /**
   * ✅ Get current metrics for monitoring
   */
  public getMetrics(): RefreshMetrics {
    return { ...this.metrics };
  }
  
  /**
   * ✅ Reset metrics (useful for testing)
   */
  public resetMetrics(): void {
    this.metrics = {
      totalRequests: 0,
      batchedRequests: 0,
      executedRefreshes: 0,
      averageDebounceTime: 0
    };
  }
  
  /**
   * ✅ Cleanup on app shutdown
   */
  public cleanup(): void {
    for (const [walletAddress, request] of this.refreshQueue.entries()) {
      clearTimeout(request.timeoutId);
    }
    this.refreshQueue.clear();
    console.log('🧹 BalanceRefreshCoordinator cleaned up');
  }
}

// Export singleton instance
export const balanceRefreshCoordinator = BalanceRefreshCoordinator.getInstance();
