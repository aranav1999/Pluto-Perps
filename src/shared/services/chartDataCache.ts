import AsyncStorage from '@react-native-async-storage/async-storage';

interface CachedChartData {
  symbol: string;
  lastPrice: number;
  priceChangePercent: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  timestamp: number;
  candleData?: any[]; // Recent candles
}

/**
 * Chart Data Cache Service - Caches recent chart data for instant display
 */
class ChartDataCacheService {
  private static instance: ChartDataCacheService;
  private memoryCache: Map<string, CachedChartData> = new Map();
  private readonly CACHE_DURATION = 60 * 1000; // 1 minute cache
  private readonly STORAGE_KEY_PREFIX = 'chart_data_';

  static getInstance(): ChartDataCacheService {
    if (!ChartDataCacheService.instance) {
      ChartDataCacheService.instance = new ChartDataCacheService();
    }
    return ChartDataCacheService.instance;
  }

  /**
   * Store chart data in cache
   */
  async storeChartData(symbol: string, data: Omit<CachedChartData, 'symbol' | 'timestamp'>): Promise<void> {
    const cacheData: CachedChartData = {
      ...data,
      symbol,
      timestamp: Date.now(),
    };

    // Store in memory
    this.memoryCache.set(symbol, cacheData);

    // Also persist to AsyncStorage for app restarts
    try {
      await AsyncStorage.setItem(
        `${this.STORAGE_KEY_PREFIX}${symbol}`,
        JSON.stringify(cacheData)
      );
    } catch (error) {
      console.warn('Failed to persist chart data to storage:', error);
    }
  }

  /**
   * Get cached chart data
   */
  async getChartData(symbol: string): Promise<CachedChartData | null> {
    // First check memory cache
    const memoryData = this.memoryCache.get(symbol);
    if (memoryData && this.isDataFresh(memoryData.timestamp)) {
      return memoryData;
    }

    // If not in memory, check persistent storage
    try {
      const storedData = await AsyncStorage.getItem(`${this.STORAGE_KEY_PREFIX}${symbol}`);
      if (storedData) {
        const parsedData: CachedChartData = JSON.parse(storedData);
        
        // Check if data is still fresh
        if (this.isDataFresh(parsedData.timestamp)) {
          // Restore to memory cache
          this.memoryCache.set(symbol, parsedData);
          return parsedData;
        }
      }
    } catch (error) {
      console.warn('Failed to retrieve chart data from storage:', error);
    }

    return null;
  }

  /**
   * Update specific fields in cached data
   */
  updateChartData(symbol: string, updates: Partial<CachedChartData>): void {
    const existing = this.memoryCache.get(symbol);
    if (existing) {
      const updated = {
        ...existing,
        ...updates,
        timestamp: Date.now(),
      };
      this.memoryCache.set(symbol, updated);
      
      // Async persist without blocking
      AsyncStorage.setItem(
        `${this.STORAGE_KEY_PREFIX}${symbol}`,
        JSON.stringify(updated)
      ).catch(console.warn);
    }
  }

  /**
   * Check if cached data is still fresh
   */
  private isDataFresh(timestamp: number): boolean {
    return Date.now() - timestamp < this.CACHE_DURATION;
  }

  /**
   * Preload data for common markets
   */
  async preloadCommonMarkets(): Promise<void> {
    const commonMarkets = ['SOL-PERP', 'BTC-PERP', 'ETH-PERP'];
    
    try {
      const promises = commonMarkets.map(async (symbol) => {
        const storedData = await AsyncStorage.getItem(`${this.STORAGE_KEY_PREFIX}${symbol}`);
        if (storedData) {
          const parsedData: CachedChartData = JSON.parse(storedData);
          // Don't check freshness for preload - we want any data
          this.memoryCache.set(symbol, parsedData);
        }
      });

      await Promise.all(promises);
      console.log(`📊 Preloaded ${this.memoryCache.size} markets into chart cache`);
    } catch (error) {
      console.warn('Failed to preload chart data:', error);
    }
  }

  /**
   * Clear cache for a specific symbol or all
   */
  async clearCache(symbol?: string): Promise<void> {
    if (symbol) {
      this.memoryCache.delete(symbol);
      await AsyncStorage.removeItem(`${this.STORAGE_KEY_PREFIX}${symbol}`);
    } else {
      this.memoryCache.clear();
      
      // Clear all chart data from storage
      const keys = await AsyncStorage.getAllKeys();
      const chartKeys = keys.filter(key => key.startsWith(this.STORAGE_KEY_PREFIX));
      if (chartKeys.length > 0) {
        await AsyncStorage.multiRemove(chartKeys);
      }
    }
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    cachedSymbols: number;
    symbols: string[];
  } {
    return {
      cachedSymbols: this.memoryCache.size,
      symbols: Array.from(this.memoryCache.keys()),
    };
  }
}

export const chartDataCache = ChartDataCacheService.getInstance(); 