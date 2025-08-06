/**
 * Unified Balance Coordinator
 * 
 * Single source of truth for all balance operations and state coordination.
 * Manages balance refresh, state synchronization, and operation coordination.
 */

import { store } from '@/shared/state/store';
import { unifiedDriftManager } from './unifiedDriftManager';
import { 
  setPerpBalance, 
  setPerpBalanceLoading, 
  refreshAllDataComprehensive,
  invalidatePortfolioCache
} from '@/shared/state/portfolio/reducer';
import {
  fetchUserPositions,
  invalidatePositionsCache,
  updatePositionCount
} from '@/shared/state/perpsPositions/reducer';
import {
  fetchDriftAccountFromServer,
  updateUserAccountStatus
} from '@/shared/state/driftService/reducer';

interface BalanceRefreshOptions {
  source: 'deposit' | 'withdraw' | 'swap' | 'manual' | 'transaction' | 'background';
  forceRefresh?: boolean;
  skipCache?: boolean;
  priority?: 'high' | 'normal' | 'low';
  transactionSignature?: string;
  expectedChange?: {
    spotDelta?: number;
    perpDelta?: number;
    operation: string;
  };
}

interface RefreshResult {
  success: boolean;
  timestamp: number;
  source: string;
  balances?: {
    spot: number;
    perp: number;
    freeCollateral: number;
  };
  error?: string;
  partial?: boolean;
}

interface BalanceState {
  spot: number;
  perp: number;
  freeCollateral: number;
  loading: boolean;
  lastUpdated: number;
  hasAccount: boolean;
}

class BalanceCoordinator {
  private static instance: BalanceCoordinator;
  private refreshQueue: Map<string, Promise<RefreshResult>> = new Map();
  private lastRefreshTimes: Map<string, number> = new Map();
  private refreshCallbacks: Set<(result: RefreshResult) => void> = new Set();
  private balanceStates: Map<string, BalanceState> = new Map();
  
  // Coordination settings - ✅ MORE CONSERVATIVE to prevent excessive refreshing
  private readonly DEBOUNCE_MS = 2000; // ✅ Restored to 2000ms to prevent excessive calls
  private readonly MAX_CONCURRENT_REFRESHES = 1; // ✅ Reduced to 1 to prevent conflicts
  private readonly CACHE_DURATION = 45000; // ✅ Increased to 45 seconds for better caching
  private readonly TRANSACTION_TIMEOUT = 20000; // ✅ Reduced to 20 seconds
  
  // Active refresh tracking
  private activeRefreshes: Set<string> = new Set();
  private refreshTimeouts: Map<string, NodeJS.Timeout> = new Map();

  static getInstance(): BalanceCoordinator {
    if (!BalanceCoordinator.instance) {
      BalanceCoordinator.instance = new BalanceCoordinator();
    }
    return BalanceCoordinator.instance;
  }

  /**
   * Main public method to refresh balances with full coordination
   */
  async refreshBalances(
    walletAddress: string, 
    options: BalanceRefreshOptions = { source: 'manual' }
  ): Promise<RefreshResult> {
    if (!walletAddress) {
      throw new Error('Wallet address is required for balance refresh');
    }

    const refreshKey = `${walletAddress}-${options.source}`;
    
    // ✅ ENHANCED: Race condition protection with smart joining/cancellation
    const anyActiveRefresh = Array.from(this.refreshQueue.keys()).find(key => key.startsWith(walletAddress));
    
    if (anyActiveRefresh) {
      const isHigherPriority = (options.priority === 'high' && !anyActiveRefresh.includes('manual')) || 
                               (options.source === 'manual' && !anyActiveRefresh.includes('manual'));
      
      if (options.forceRefresh || isHigherPriority) {
        console.log(`🚀 Cancelling lower priority refresh for ${walletAddress} to start ${options.source} refresh`);
        // Cancel existing lower priority refresh
        this.refreshQueue.delete(anyActiveRefresh);
        this.activeRefreshes.delete(walletAddress);
      } else {
        console.log(`🔄 Balance refresh already in progress for ${walletAddress}, joining existing operation`);
        return this.refreshQueue.get(anyActiveRefresh)!;
      }
    }

    // ✅ CRITICAL FIX: Improved caching logic for manual refresh and force refresh
    const isManualRefresh = options.source === 'manual';
    const shouldBypassCache = options.forceRefresh || isManualRefresh || options.priority === 'high' || options.skipCache;
    
    if (!shouldBypassCache) {
      const lastRefresh = this.lastRefreshTimes.get(walletAddress) || 0;
      const timeSinceLastRefresh = Date.now() - lastRefresh;
      
      if (timeSinceLastRefresh < this.DEBOUNCE_MS) {
        console.log(`⏳ Debouncing balance refresh for ${walletAddress}, ${this.DEBOUNCE_MS - timeSinceLastRefresh}ms remaining`);
        
        // Return cached result if available and recent
        const cachedState = this.balanceStates.get(walletAddress);
        if (cachedState && (Date.now() - cachedState.lastUpdated) < this.CACHE_DURATION) {
          console.log('📦 Returning cached balance data (debounced)');
          return {
            success: true,
            timestamp: cachedState.lastUpdated,
            source: 'cache',
            balances: {
              spot: cachedState.spot,
              perp: cachedState.perp,
              freeCollateral: cachedState.freeCollateral
            }
          };
        }
      }
    } else {
      console.log(`🚀 Bypassing cache for ${options.source} refresh (forceRefresh: ${options.forceRefresh}, manual: ${isManualRefresh})`);
    }

    // Create refresh promise
    const refreshPromise = this.executeRefresh(walletAddress, options);
    this.refreshQueue.set(refreshKey, refreshPromise);

    try {
      const result = await refreshPromise;
      
      // Update last refresh time
      this.lastRefreshTimes.set(walletAddress, Date.now());
      
      // Store balance state
      if (result.success && result.balances) {
        this.balanceStates.set(walletAddress, {
          spot: result.balances.spot,
          perp: result.balances.perp,
          freeCollateral: result.balances.freeCollateral,
          loading: false,
          lastUpdated: result.timestamp,
          hasAccount: true // If we got balances, account exists
        });
      }

      // Notify callbacks
      this.refreshCallbacks.forEach(callback => {
        try {
          callback(result);
        } catch (error) {
          console.error('Error in refresh callback:', error);
        }
      });

      return result;
    } finally {
      // Clean up
      this.refreshQueue.delete(refreshKey);
      this.activeRefreshes.delete(walletAddress);
    }
  }

  /**
   * Core refresh execution with atomic operations
   * ✅ CRITICAL FIX: Now properly coordinates loading state with actual data completion
   */
  private async executeRefresh(
    walletAddress: string, 
    options: BalanceRefreshOptions
  ): Promise<RefreshResult> {
    const startTime = Date.now();
    console.log(`🚀 Starting coordinated balance refresh for ${walletAddress} (${options.source})`);

    // Mark as active
    this.activeRefreshes.add(walletAddress);

    // Set loading state immediately
    store.dispatch(setPerpBalanceLoading(true));

    let coordinatedResult: Omit<RefreshResult, 'timestamp' | 'source'>;

    try {
      // Step 1: Wait for transaction confirmation if provided
      if (options.transactionSignature) {
        console.log(`⏳ Waiting for transaction confirmation: ${options.transactionSignature}`);
        await this.waitForTransactionConfirmation(options.transactionSignature);
      }

      // Step 2: Invalidate caches if needed 
      // ✅ CRITICAL FIX: Cache invalidation now works for ALL refresh types when forceRefresh is true
      const shouldInvalidateCache = options.skipCache || options.forceRefresh || 
        options.source === 'manual' || options.priority === 'high';
        
      if (shouldInvalidateCache) {
        console.log('🗑️ Invalidating caches for fresh data');
        store.dispatch(invalidatePortfolioCache());
        store.dispatch(invalidatePositionsCache({ walletAddress, reason: `${options.source} operation` }));
      }

      // Step 3: Execute parallel refresh operations
      const refreshOperations = await this.executeParallelRefresh(walletAddress, options);

      // Step 4: Validate and coordinate results (this now updates Redux state)
      coordinatedResult = await this.coordinateRefreshResults(walletAddress, refreshOperations, options);

      // Step 5: Update position polling if needed
      if (coordinatedResult.success && coordinatedResult.balances) {
        await this.updatePositionPolling(walletAddress, coordinatedResult);
      }

      const executionTime = Date.now() - startTime;
      console.log(`✅ Coordinated balance refresh completed in ${executionTime}ms for ${walletAddress}`);

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error(`❌ Balance refresh failed after ${executionTime}ms:`, error);

      coordinatedResult = {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }

    // ✅ CRITICAL FIX: Only clear loading state AFTER all operations complete AND state is updated
    console.log('🔄 Clearing loading state after coordinated refresh completion');
    store.dispatch(setPerpBalanceLoading(false));

    return {
      ...coordinatedResult,
      timestamp: Date.now(),
      source: options.source
    };
  }

  /**
   * Execute multiple refresh operations in parallel with proper error handling
   */
  private async executeParallelRefresh(walletAddress: string, options: BalanceRefreshOptions) {
    const operations = [
      // Portfolio data (spot balances)
      {
        name: 'portfolio',
        operation: () => store.dispatch(refreshAllDataComprehensive(walletAddress))
      },
      // Perp positions
      {
        name: 'positions',
        operation: () => store.dispatch(fetchUserPositions({ 
          walletAddress, 
          forceRefresh: options.forceRefresh || false,
          source: options.source === 'manual' ? 'manual' : 'background'
        }))
      },
      // Server account status
      {
        name: 'serverAccount',
        operation: () => store.dispatch(fetchDriftAccountFromServer(walletAddress))
      }
    ];

    // Execute all operations in parallel with individual error handling
    const results = await Promise.allSettled(
      operations.map(async ({ name, operation }) => {
        try {
          const result = await operation();
          console.log(`✅ ${name} refresh completed for ${walletAddress}`);
          return { name, success: true, result };
        } catch (error) {
          console.error(`❌ ${name} refresh failed for ${walletAddress}:`, error);
          return { name, success: false, error };
        }
      })
    );

    return results.map((result, index) => ({
      name: operations[index].name,
      status: result.status,
      ...(result.status === 'fulfilled' ? result.value : { success: false, error: result.reason })
    }));
  }

  /**
   * Coordinate refresh results and ensure state consistency
   * ✅ CRITICAL FIX: Now waits for actual Redux state updates and dispatches balance updates
   */
  private async coordinateRefreshResults(
    walletAddress: string, 
    refreshOperations: any[], 
    options: BalanceRefreshOptions
  ): Promise<Omit<RefreshResult, 'timestamp' | 'source'>> {
    let hasAnySuccess = false;
    let hasAnyFailure = false;
    const errors: string[] = [];

    // Check operation results and wait for their completion
    console.log('⏳ Waiting for all refresh operations to update Redux state...');
    
    // ✅ CRITICAL: Wait for async thunks to actually complete their state updates
    // Multiple small delays ensure all Redux updates propagate properly
    await new Promise(resolve => setTimeout(resolve, 50));
    
    // ✅ CRITICAL FIX: Wait for ALL data sources to complete, especially Birdeye
    let retries = 0;
    const maxRetries = 25; // Increased timeout for Birdeye API
    while (retries < maxRetries) {
      const currentState = store.getState();
      const stillLoadingPortfolio = currentState.portfolio.heliusLoading || 
                                  currentState.portfolio.birdeyeLoading;
      const stillLoadingPositions = currentState.perpsPositions.loading[walletAddress];
      
      // ✅ CRITICAL: Don't proceed until Birdeye data is loaded for spot balance accuracy
      if (!stillLoadingPortfolio && !stillLoadingPositions) {
        console.log(`✅ All data sources completed after ${retries * 100 + 50}ms`);
        break;
      }
      
      if (stillLoadingPortfolio) {
        console.log(`⏳ Still waiting for portfolio data (Helius: ${currentState.portfolio.heliusLoading}, Birdeye: ${currentState.portfolio.birdeyeLoading})`);
      }
      if (stillLoadingPositions) {
        console.log(`⏳ Still waiting for positions data for ${walletAddress}`);
      }
      
      await new Promise(resolve => setTimeout(resolve, 200)); // Longer intervals for API calls
      retries++;
    }
    
    if (retries >= maxRetries) {
      console.warn(`⚠️ Timeout waiting for data sources after ${retries * 200 + 50}ms - proceeding anyway`);
    }
    
    console.log(`⏳ Final wait time: ${retries * 200 + 50}ms for complete data propagation`);
    
    for (const op of refreshOperations) {
      if (op.success) {
        hasAnySuccess = true;
        console.log(`✅ Operation ${op.name} completed successfully`);
      } else {
        hasAnyFailure = true;
        errors.push(`${op.name}: ${op.error}`);
        console.error(`❌ Operation ${op.name} failed:`, op.error);
      }
    }

    // ✅ CRITICAL: Get fresh state from Redux AFTER operations complete
    const state = store.getState();
    const portfolioState = state.portfolio;
    const perpsState = state.perpsPositions;
    const driftState = state.driftService;

    // ✅ CRITICAL: Extract balances from actual Redux state WITH fresh Birdeye data
    const totalPortfolioValue = portfolioState.totalPortfolioValue;
    const perpBalance = portfolioState.perpBalance;
    const freeCollateral = portfolioState.freeCollateral;
    const hasUserAccount = perpsState.hasUserAccount[walletAddress] || false;
    
    // ✅ CRITICAL: Calculate spot balance correctly using fresh portfolio data
    const spotBalance = totalPortfolioValue - perpBalance;
    
    console.log('💰 Fresh balance calculations from Redux:', {
      totalPortfolioValue,
      perpBalance, 
      spotBalance,
      freeCollateral,
      birdeyeLoading: portfolioState.birdeyeLoading,
      heliusLoading: portfolioState.heliusLoading
    });
    
    console.log('📊 Current Redux balance state:', {
      spotBalance,
      perpBalance,
      freeCollateral,
      hasUserAccount,
      totalPortfolioValue: portfolioState.totalPortfolioValue
    });
    
    // ✅ CRITICAL: Now actually dispatch balance updates to Redux
    // This ensures the coordinator updates the actual state, not just loading
    if (hasAnySuccess) {
      console.log('🔄 Coordinator dispatching balance updates to Redux...');
      
      // Update perp balance state with fresh data
      store.dispatch(setPerpBalance({
        balance: perpBalance,
        hasUserAccount: hasUserAccount,
        freeCollateral: freeCollateral
      }));

      // Update drift service account status
      store.dispatch(updateUserAccountStatus({ 
        hasUserAccount,
        hasSwiftAccount: false // Update as needed
      }));

      // ✅ CRITICAL: Force portfolio state recalculation to ensure spot balance updates
      // This triggers UI components to recalculate spotWalletValue with fresh Birdeye data
      const { updateComputedValues } = await import('@/shared/state/portfolio/reducer');
      store.dispatch(updateComputedValues());

      console.log('✅ Coordinator successfully updated Redux state with fresh balance data and triggered recalculation');
    }
    
    // Validate balance consistency
    const hasValidBalances = this.validateBalanceConsistency({
      spot: spotBalance,
      perp: perpBalance,
      freeCollateral
    }, options.expectedChange);

    if (!hasValidBalances) {
      console.warn('⚠️ Balance validation failed, may indicate data inconsistency');
    }

    // Determine overall success
    const overallSuccess = hasAnySuccess && hasValidBalances;

    return {
      success: overallSuccess,
      partial: hasAnySuccess && hasAnyFailure,
      balances: overallSuccess ? {
        spot: spotBalance,
        perp: perpBalance,
        freeCollateral
      } : undefined,
      error: errors.length > 0 ? errors.join('; ') : undefined
    };
  }

  /**
   * Validate balance consistency and expected changes
   */
  private validateBalanceConsistency(
    balances: { spot: number; perp: number; freeCollateral: number },
    expectedChange?: BalanceRefreshOptions['expectedChange']
  ): boolean {
    // Basic validation
    if (balances.spot < 0 || balances.perp < 0 || balances.freeCollateral < 0) {
      console.warn('⚠️ Negative balance detected:', balances);
      return false;
    }

    // Check if balances are reasonable (not NaN or Infinity)
    if (!isFinite(balances.spot) || !isFinite(balances.perp) || !isFinite(balances.freeCollateral)) {
      console.warn('⚠️ Invalid balance values detected:', balances);
      return false;
    }

    // Validate expected changes if provided
    if (expectedChange) {
      // This could include more sophisticated validation
      // For now, just log the expectation
      console.log('💰 Expected balance change:', expectedChange);
    }

    return true;
  }

  /**
   * Update position polling system with new balance data
   */
  private async updatePositionPolling(walletAddress: string, result: RefreshResult): Promise<void> {
    try {
      const state = store.getState();
      const positions = state.perpsPositions.positions[walletAddress] || [];
      const realPositionCount = positions.filter(pos => !pos.isOptimistic).length;
      
      // Update position count in Redux
      store.dispatch(updatePositionCount({ walletAddress, count: realPositionCount }));
      
      // Notify position polling manager if available
      const { positionPollingManager } = await import('./positionPollingManager');
      await positionPollingManager.updatePositionCount(walletAddress, realPositionCount);
      
      console.log(`📊 Updated position polling: ${walletAddress} -> ${realPositionCount} positions`);
    } catch (error) {
      console.error('❌ Error updating position polling:', error);
    }
  }

  /**
   * Wait for transaction confirmation with timeout
   */
  private async waitForTransactionConfirmation(txSignature: string): Promise<boolean> {
    const maxAttempts = 15; // 30 seconds total
    const attemptInterval = 2000; // 2 seconds per attempt

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await fetch('https://api.mainnet-beta.solana.com', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getSignatureStatuses',
            params: [[txSignature]]
          })
        });

        const data = await response.json();
        const status = data.result?.value?.[0];

        if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') {
          console.log(`✅ Transaction confirmed after ${attempt} attempts: ${txSignature}`);
          return true;
        }

        if (status?.err) {
          console.error('❌ Transaction failed:', status.err);
          return false;
        }

        // Wait before next attempt
        if (attempt < maxAttempts) {
          await new Promise(resolve => setTimeout(resolve, attemptInterval));
        }
      } catch (error) {
        console.warn(`⚠️ Confirmation attempt ${attempt} failed:`, error);
        if (attempt === maxAttempts) {
          console.warn('⚠️ Max confirmation attempts reached, proceeding anyway');
          return false;
        }
        await new Promise(resolve => setTimeout(resolve, attemptInterval));
      }
    }

    return false;
  }

  /**
   * Register callback for balance refresh events
   */
  onRefresh(callback: (result: RefreshResult) => void): () => void {
    this.refreshCallbacks.add(callback);
    return () => this.refreshCallbacks.delete(callback);
  }

  /**
   * Get current balance state for wallet
   */
  getBalanceState(walletAddress: string): BalanceState | null {
    return this.balanceStates.get(walletAddress) || null;
  }

  /**
   * Clear all cached data for wallet (on logout/switch)
   */
  clearWalletData(walletAddress: string): void {
    this.balanceStates.delete(walletAddress);
    this.lastRefreshTimes.delete(walletAddress);
    this.activeRefreshes.delete(walletAddress);
    
    // Clear any timeouts
    const timeout = this.refreshTimeouts.get(walletAddress);
    if (timeout) {
      clearTimeout(timeout);
      this.refreshTimeouts.delete(walletAddress);
    }
    
    console.log(`🧹 Cleared balance coordinator data for ${walletAddress}`);
  }

  /**
   * Check if refresh is currently active for wallet
   */
  isRefreshing(walletAddress: string): boolean {
    return this.activeRefreshes.has(walletAddress);
  }
}

export const balanceCoordinator = BalanceCoordinator.getInstance();