import { minOrderSizeCache } from './minOrderSizeCache';
import { unifiedDriftManager } from './unifiedDriftManager';
import { dataPrefetchService } from './dataPrefetchService';
import { dynamicMarketService } from './dynamicMarketService';

class MinOrderSizePrefetchService {
  private static instance: MinOrderSizePrefetchService;
  private isPrefetching = false;
  private lastPrefetchTime = 0;
  private readonly PREFETCH_INTERVAL = 60 * 60 * 1000; // 1 hour
  private readonly MAX_RETRIES = 3;
  private readonly RETRY_DELAY = 2000; // 2 seconds
  private prefetchPromise: Promise<void> | null = null;

  static getInstance(): MinOrderSizePrefetchService {
    if (!MinOrderSizePrefetchService.instance) {
      MinOrderSizePrefetchService.instance = new MinOrderSizePrefetchService();
    }
    return MinOrderSizePrefetchService.instance;
  }

  /**
   * Start prefetching min order size data
   */
  async startPrefetching(walletAddress: string): Promise<void> {
    console.log('🚀 Starting min order size prefetching for wallet:', walletAddress.substring(0, 8) + '...');
    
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
      console.log('⏭️ Skipping min order size prefetch - too soon since last prefetch');
      return;
    }

    // Prevent concurrent prefetching
    if (this.isPrefetching) {
      console.log('⏭️ Already prefetching min order sizes, waiting for completion...');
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
      console.log('📊 Prefetching min order sizes for all supported markets...');
      console.time('minOrderSizePrefetch');

      // Wait for drift service to be ready
      const driftService = await unifiedDriftManager.waitForDriftService();
      if (!driftService) {
        throw new Error('Drift service not available');
      }

      // Check if user has account
      const hasUserAccount = await driftService.hasUserAccount();
      if (!hasUserAccount) {
        console.log('⚠️ User has no drift account, skipping min order size prefetch');
        return;
      }

      // Get all active markets from dynamic service
      const allActiveMarkets = dynamicMarketService.getAllActiveMarkets();
      if (allActiveMarkets.length === 0) {
        console.warn('⚠️ No active markets found from dynamic market service');
        return;
      }

      console.log(`📊 Fetching min order sizes for ${allActiveMarkets.length} active markets...`);

      // We also need current prices for USD calculations - try to get from markets data
      let marketsData: Array<{ symbol: string; marketIndex: number; price: number }> = [];
      try {
        // Try to get market prices from data prefetch service
        const prefetchedData = dataPrefetchService.getPrefetchedData();
        
        if (prefetchedData.isReady && prefetchedData.markets) {
          marketsData = allActiveMarkets.map(({ symbol, marketIndex }) => {
            const market = prefetchedData.markets?.find(m => m.ticker_id === symbol);
            const price = market ? parseFloat(market.last_price) : 0;
            return { symbol, marketIndex, price };
          }).filter(m => m.price > 0);
          
          console.log(`✅ Got market prices for ${marketsData.length} markets from prefetch service`);
        }
      } catch (error) {
        console.warn('⚠️ Could not get market prices from prefetch service:', error);
      }

      // Fetch min order size for all markets in parallel with retry logic
      const orderSizeResults = await Promise.allSettled(
        allActiveMarkets.map(({ symbol, marketIndex }) => {
          const marketData = marketsData.find(m => m.marketIndex === marketIndex);
          const price = marketData?.price || 0;
          return this.fetchMinOrderSizeWithRetry(driftService, marketIndex, symbol, price);
        })
      );

      // Process results and cache successful ones
      const successfulResults: Array<{
        marketIndex: number;
        minOrderSize: number;
        minOrderSizeUsd: number;
        price: number;
        symbol: string;
      }> = [];
      let successCount = 0;
      let failureCount = 0;

      orderSizeResults.forEach((result, index) => {
        const { symbol, marketIndex } = allActiveMarkets[index];
        
        if (result.status === 'fulfilled' && result.value) {
          successfulResults.push({
            marketIndex,
            minOrderSize: result.value.minOrderSize,
            minOrderSizeUsd: result.value.minOrderSizeUsd,
            price: result.value.price,
            symbol
          });
          successCount++;
          console.log(`✅ ${symbol} (${marketIndex}): ${result.value.minOrderSize} units ($${result.value.minOrderSizeUsd.toFixed(2)})`);
        } else {
          failureCount++;
          console.warn(`❌ ${symbol} (${marketIndex}): ${result.status === 'rejected' ? result.reason : 'No data'}`);
        }
      });

      // Bulk cache successful results
      if (successfulResults.length > 0) {
        await minOrderSizeCache.storeMultipleMinOrderSizes(walletAddress, successfulResults);
        console.log(`✅ Cached min order sizes for ${successfulResults.length} markets`);
      }

      console.timeEnd('minOrderSizePrefetch');
      console.log(`📊 Min order size prefetch completed: ${successCount} success, ${failureCount} failures`);
      
      this.lastPrefetchTime = Date.now();

    } catch (error) {
      console.error('❌ Min order size prefetch failed:', error);
      throw error;
    } finally {
      this.isPrefetching = false;
      this.prefetchPromise = null;
    }
  }

  /**
   * Fetch min order size for a single market with retry logic
   */
  private async fetchMinOrderSizeWithRetry(
    driftService: any,
    marketIndex: number,
    symbol: string,
    fallbackPrice: number,
    retryCount = 0
  ): Promise<{ minOrderSize: number; minOrderSizeUsd: number; price: number } | null> {
    try {
      // Get perpMarketAccount
      const perpMarketAccount = driftService.getPerpMarketAccount(marketIndex);
      if (!perpMarketAccount?.amm?.minOrderSize) {
        throw new Error(`No perpMarketAccount or minOrderSize found for market ${marketIndex}`);
      }

      // Get current price - try multiple sources
      let priceToUse = fallbackPrice;
      
      if (priceToUse <= 0) {
        try {
          // Try to get oracle price
          const oracleInfo = driftService.getDriftClient().getOracleDataForPerpMarket(marketIndex);
          if (oracleInfo?.price) {
            priceToUse = oracleInfo.price.toNumber() / 1e6;
          }
        } catch (oracleError) {
          console.warn(`Could not get oracle price for ${symbol}:`, oracleError);
        }
      }

      if (priceToUse <= 0) {
        throw new Error(`No valid price found for ${symbol}`);
      }

      // Calculate min order size
      const minOrderSizeRaw = perpMarketAccount.amm.minOrderSize;
      const minOrderSizeInMarketUnits = minOrderSizeRaw.toNumber() / 1e9;
      const minOrderSizeInUsd = minOrderSizeInMarketUnits * priceToUse;

      if (minOrderSizeInMarketUnits <= 0 || minOrderSizeInUsd <= 0) {
        throw new Error(`Invalid calculated values: marketUnits=${minOrderSizeInMarketUnits}, usd=${minOrderSizeInUsd}`);
      }

      return {
        minOrderSize: minOrderSizeInMarketUnits,
        minOrderSizeUsd: minOrderSizeInUsd,
        price: priceToUse
      };

    } catch (error) {
      if (retryCount < this.MAX_RETRIES) {
        console.log(`🔄 Retrying min order size fetch for ${symbol} (attempt ${retryCount + 1}/${this.MAX_RETRIES})`);
        await new Promise(resolve => setTimeout(resolve, this.RETRY_DELAY * (retryCount + 1)));
        return this.fetchMinOrderSizeWithRetry(driftService, marketIndex, symbol, fallbackPrice, retryCount + 1);
      }
      
      console.error(`Failed to fetch min order size for ${symbol} after ${this.MAX_RETRIES} retries:`, error);
      return null;
    }
  }

  /**
   * Get cached min order size or fetch if not available
   */
  async getMinOrderSize(
    walletAddress: string,
    marketIndex: number,
    selectedMarket?: any,
    currentPrice?: number
  ): Promise<{ minOrderSize: number; minOrderSizeUsd: number } | null> {
    // First, try to get from cache
    const cachedValue = await minOrderSizeCache.getCachedMinOrderSize(walletAddress, marketIndex, currentPrice);
    if (cachedValue !== null) {
      return cachedValue;
    }

    // If not in cache, try to start prefetching in background
    if (!this.isPrefetching) {
      this.startPrefetching(walletAddress).catch(error => {
        console.warn('Background min order size prefetch failed:', error);
      });
    }

    // Fallback: fetch this specific market's min order size immediately
    try {
      const driftService = await unifiedDriftManager.waitForDriftService();
      if (!driftService) {
        throw new Error('Drift service not available');
      }

      // Get price for calculation
      let priceToUse = currentPrice;
      if (!priceToUse && selectedMarket?.last_price) {
        priceToUse = parseFloat(selectedMarket.last_price);
      }

      const marketSymbol = dynamicMarketService.getSymbolByMarketIndex(marketIndex) || `Market-${marketIndex}`;
      const result = await this.fetchMinOrderSizeWithRetry(driftService, marketIndex, marketSymbol, priceToUse || 0);
      
      if (result) {
        // Cache the result
        await minOrderSizeCache.storeMinOrderSize(
          walletAddress,
          marketIndex,
          result.minOrderSize,
          result.minOrderSizeUsd,
          result.price,
          marketSymbol
        );
        
        return {
          minOrderSize: result.minOrderSize,
          minOrderSizeUsd: result.minOrderSizeUsd
        };
      }
      
      return null;
    } catch (error) {
      console.error(`❌ Failed to fetch min order size for market ${marketIndex}:`, error);
      return null;
    }
  }

  /**
   * Check if we need a forced refresh (e.g., no cached data)
   */
  private async needsForcedRefresh(walletAddress: string): Promise<boolean> {
    const cachedOrderSizes = await minOrderSizeCache.getAllCachedMinOrderSizes(walletAddress);
    
    // If we have no cached data, force refresh
    if (!cachedOrderSizes || cachedOrderSizes.size === 0) {
      return true;
    }
    
    // If we have cached data for less than half the markets, force refresh
    const allActiveMarkets = dynamicMarketService.getAllActiveMarkets();
    if (cachedOrderSizes.size < allActiveMarkets.length / 2) {
      return true;
    }
    
    return false;
  }

  /**
   * Clear cache and force refresh
   */
  async forceRefresh(walletAddress: string): Promise<void> {
    console.log('🔄 Force refreshing min order size cache...');
    await minOrderSizeCache.clearCache(walletAddress);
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
    console.log('🧹 Min order size prefetch service cleaned up');
  }
}

export const minOrderSizePrefetchService = MinOrderSizePrefetchService.getInstance(); 