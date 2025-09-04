import { maxLeverageCache } from './maxLeverageCache';
import { unifiedDriftManager } from './unifiedDriftManager';
import { dynamicMarketService } from './dynamicMarketService';

class MaxLeveragePrefetchService {
  private static instance: MaxLeveragePrefetchService;
  private isPrefetching = false;
  private lastPrefetchTime = 0;
  private readonly PREFETCH_INTERVAL = 30 * 60 * 1000; // 30 minutes
  private readonly MAX_RETRIES = 3;
  private readonly RETRY_DELAY = 2000; // 2 seconds
  private prefetchPromise: Promise<void> | null = null;

  static getInstance(): MaxLeveragePrefetchService {
    if (!MaxLeveragePrefetchService.instance) {
      MaxLeveragePrefetchService.instance = new MaxLeveragePrefetchService();
    }
    return MaxLeveragePrefetchService.instance;
  }

  /**
   * Start prefetching max leverage data
   */
  async startPrefetching(walletAddress: string): Promise<void> {
    console.log('🚀 Starting max leverage prefetching for wallet:', walletAddress.substring(0, 8) + '...');
    
    // Check for warm start and defer if needed
    try {
      const { store } = require('@/shared/state/store');
      const state = store.getState();
      const persistentState = state?.driftServicePersistent;
      
      if (persistentState?.core?.walletAddress === walletAddress && 
          persistentState?.core?.isValid &&
          (Date.now() - persistentState.core.lastSuccessfulInit) < 5000) {
        setTimeout(() => {
          this.startPrefetching(walletAddress);
        }, 2000);
        return;
      }
    } catch (error) {
      // Proceed normally if check fails
    }
    
    // Check if we need to prefetch (throttle requests)
    const now = Date.now();
    if (now - this.lastPrefetchTime < this.PREFETCH_INTERVAL && !this.needsForcedRefresh(walletAddress)) {
      console.log('⏭️ Skipping prefetch - too soon since last prefetch');
      return;
    }

    // Prevent concurrent prefetching
    if (this.isPrefetching) {
      console.log('⏭️ Already prefetching, waiting for completion...');
      if (this.prefetchPromise) {
        await this.prefetchPromise;
      }
      return;
    }

    this.prefetchPromise = this.performPrefetch(walletAddress);
    await this.prefetchPromise;
  }

  /**
   * Perform the actual prefetching with retry logic
   */
  private async performPrefetch(walletAddress: string): Promise<void> {
    this.isPrefetching = true;
    
    try {
      console.log('📊 Prefetching max leverage for all supported markets...');
      console.time('maxLeveragePrefetch');

      // Wait for drift service to be ready
      const driftService = await unifiedDriftManager.waitForDriftService();
      if (!driftService) {
        throw new Error('Drift service not available');
      }

      // Check if user has account
      const hasUserAccount = await driftService.hasUserAccount();
      if (!hasUserAccount) {
        console.log('⚠️ User has no drift account, skipping max leverage prefetch');
        return;
      }

      // Get all active markets from dynamic service
      const allActiveMarkets = dynamicMarketService.getAllActiveMarkets();
      if (allActiveMarkets.length === 0) {
        console.warn('⚠️ No active markets found from dynamic market service');
        return;
      }

      console.log(`📊 Fetching max leverage for ${allActiveMarkets.length} active markets...`);

      // Fetch max leverage for all markets in parallel with retry logic
      const leverageResults = await Promise.allSettled(
        allActiveMarkets.map(({ symbol, marketIndex }) =>
          this.fetchMaxLeverageWithRetry(driftService, marketIndex, symbol)
        )
      );

      // Process results and cache successful ones
      const successfulResults: Array<{ marketIndex: number; maxLeverage: number }> = [];
      let successCount = 0;
      let failureCount = 0;

      leverageResults.forEach((result, index) => {
        const { symbol, marketIndex } = allActiveMarkets[index];
        
        if (result.status === 'fulfilled') {
          successfulResults.push({
            marketIndex,
            maxLeverage: result.value
          });
          successCount++;
          console.log(`✅ ${symbol} (${marketIndex}): ${result.value}x`);
        } else {
          failureCount++;
          console.warn(`❌ ${symbol} (${marketIndex}): ${result.reason}`);
        }
      });

      // Bulk cache successful results
      if (successfulResults.length > 0) {
        await maxLeverageCache.storeMultipleMaxLeverages(walletAddress, successfulResults);
        console.log(`✅ Cached max leverage for ${successfulResults.length} markets`);
      }

      console.timeEnd('maxLeveragePrefetch');
      console.log(`📊 Max leverage prefetch completed: ${successCount} success, ${failureCount} failures`);
      
      this.lastPrefetchTime = Date.now();

    } catch (error) {
      console.error('❌ Max leverage prefetch failed:', error);
      throw error;
    } finally {
      this.isPrefetching = false;
      this.prefetchPromise = null;
    }
  }

  /**
   * Fetch max leverage for a single market with retry logic
   */
  private async fetchMaxLeverageWithRetry(
    driftService: any,
    marketIndex: number,
    symbol: string,
    retryCount = 0
  ): Promise<number> {
    try {
      const maxLeverage = await driftService.getMaxLeverageForPerp(marketIndex);
      
      if (!maxLeverage || maxLeverage <= 0) {
        throw new Error(`Invalid max leverage value: ${maxLeverage}`);
      }
      
      return maxLeverage;
    } catch (error) {
      if (retryCount < this.MAX_RETRIES) {
        console.log(`🔄 Retrying max leverage fetch for ${symbol} (attempt ${retryCount + 1}/${this.MAX_RETRIES})`);
        await new Promise(resolve => setTimeout(resolve, this.RETRY_DELAY * (retryCount + 1)));
        return this.fetchMaxLeverageWithRetry(driftService, marketIndex, symbol, retryCount + 1);
      }
      
      throw new Error(`Failed to fetch max leverage for ${symbol} after ${this.MAX_RETRIES} retries: ${error}`);
    }
  }

  /**
   * Get cached max leverage or fetch if not available
   */
  async getMaxLeverage(walletAddress: string, marketIndex: number): Promise<number> {
    // First, try to get from cache
    const cachedValue = await maxLeverageCache.getCachedMaxLeverage(walletAddress, marketIndex);
    if (cachedValue !== null) {
      return cachedValue;
    }

    // If not in cache, try to start prefetching in background
    if (!this.isPrefetching) {
      this.startPrefetching(walletAddress).catch(error => {
        console.warn('Background prefetch failed:', error);
      });
    }

    // Fallback: fetch this specific market's max leverage immediately
    try {
      const driftService = await unifiedDriftManager.waitForDriftService();
      if (!driftService) {
        throw new Error('Drift service not available');
      }

      const marketSymbol = dynamicMarketService.getSymbolByMarketIndex(marketIndex) || `Market-${marketIndex}`;
      const maxLeverage = await this.fetchMaxLeverageWithRetry(driftService, marketIndex, marketSymbol);
      
      // Cache the result
      await maxLeverageCache.storeMaxLeverage(walletAddress, marketIndex, maxLeverage);
      
      return maxLeverage;
    } catch (error) {
      console.error(`❌ Failed to fetch max leverage for market ${marketIndex}:`, error);
      return 100; // Return reasonable default
    }
  }

  /**
   * Check if we need a forced refresh (e.g., no cached data)
   */
  private async needsForcedRefresh(walletAddress: string): Promise<boolean> {
    const cachedLeverages = await maxLeverageCache.getAllCachedMaxLeverages(walletAddress);
    
    // If we have no cached data, force refresh
    if (!cachedLeverages || cachedLeverages.size === 0) {
      return true;
    }
    
    // If we have cached data for less than half the markets, force refresh
    const allActiveMarkets = dynamicMarketService.getAllActiveMarkets();
    if (cachedLeverages.size < allActiveMarkets.length / 2) {
      return true;
    }
    
    return false;
  }

  /**
   * Clear cache and force refresh
   */
  async forceRefresh(walletAddress: string): Promise<void> {
    console.log('🔄 Force refreshing max leverage cache...');
    await maxLeverageCache.clearCache(walletAddress);
    this.lastPrefetchTime = 0; // Reset throttle
    await this.startPrefetching(walletAddress);
  }

  /**
   * Get prefetch status
   */
  getPrefetchStatus(): { isPrefetching: boolean; lastPrefetchTime: number; timeSinceLastPrefetch: number } {
    return {
      isPrefetching: this.isPrefetching,
      lastPrefetchTime: this.lastPrefetchTime,
      timeSinceLastPrefetch: Date.now() - this.lastPrefetchTime
    };
  }

  /**
   * Cleanup method
   */
  cleanup(): void {
    this.isPrefetching = false;
    this.prefetchPromise = null;
    console.log('🧹 Max leverage prefetch service cleaned up');
  }
}

export const maxLeveragePrefetchService = MaxLeveragePrefetchService.getInstance(); 