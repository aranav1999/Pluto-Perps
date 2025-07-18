import AsyncStorage from '@react-native-async-storage/async-storage';

interface CachedMaxLeverage {
  marketIndex: number;
  maxLeverage: number;
  timestamp: number;
  walletAddress: string;
}

interface MaxLeverageCacheData {
  [walletAddress: string]: {
    [marketIndex: string]: CachedMaxLeverage;
  };
}

class MaxLeverageCache {
  private static instance: MaxLeverageCache;
  private cacheKey = 'max_leverage_cache';
  private memoryCache: Map<string, Map<number, CachedMaxLeverage>> = new Map();
  private readonly CACHE_EXPIRY_MS = 30 * 60 * 1000; // 30 minutes - leverage limits don't change often

  static getInstance(): MaxLeverageCache {
    if (!MaxLeverageCache.instance) {
      MaxLeverageCache.instance = new MaxLeverageCache();
    }
    return MaxLeverageCache.instance;
  }

  /**
   * Store max leverage data for a specific wallet and market
   */
  async storeMaxLeverage(
    walletAddress: string,
    marketIndex: number,
    maxLeverage: number
  ): Promise<void> {
    const cachedData: CachedMaxLeverage = {
      marketIndex,
      maxLeverage,
      timestamp: Date.now(),
      walletAddress
    };

    // Store in memory for immediate access
    if (!this.memoryCache.has(walletAddress)) {
      this.memoryCache.set(walletAddress, new Map());
    }
    this.memoryCache.get(walletAddress)!.set(marketIndex, cachedData);

    // Store in persistent storage
    try {
      const allCachedData = await this.getAllCachedData();
      if (!allCachedData[walletAddress]) {
        allCachedData[walletAddress] = {};
      }
      allCachedData[walletAddress][marketIndex.toString()] = cachedData;
      
      await AsyncStorage.setItem(this.cacheKey, JSON.stringify(allCachedData));
      console.log(`💾 Max leverage cached for wallet ${walletAddress.substring(0, 8)}... market ${marketIndex}: ${maxLeverage}x`);
    } catch (error) {
      console.warn('⚠️ Failed to cache max leverage to storage:', error);
    }
  }

  /**
   * Store max leverage data for multiple markets at once
   */
  async storeMultipleMaxLeverages(
    walletAddress: string,
    leverageData: Array<{ marketIndex: number; maxLeverage: number }>
  ): Promise<void> {
    const timestamp = Date.now();
    
    // Store in memory
    if (!this.memoryCache.has(walletAddress)) {
      this.memoryCache.set(walletAddress, new Map());
    }
    const walletCache = this.memoryCache.get(walletAddress)!;
    
    leverageData.forEach(({ marketIndex, maxLeverage }) => {
      walletCache.set(marketIndex, {
        marketIndex,
        maxLeverage,
        timestamp,
        walletAddress
      });
    });

    // Store in persistent storage
    try {
      const allCachedData = await this.getAllCachedData();
      if (!allCachedData[walletAddress]) {
        allCachedData[walletAddress] = {};
      }
      
      leverageData.forEach(({ marketIndex, maxLeverage }) => {
        allCachedData[walletAddress][marketIndex.toString()] = {
          marketIndex,
          maxLeverage,
          timestamp,
          walletAddress
        };
      });
      
      await AsyncStorage.setItem(this.cacheKey, JSON.stringify(allCachedData));
      console.log(`💾 Bulk max leverage cached for wallet ${walletAddress.substring(0, 8)}...: ${leverageData.length} markets`);
    } catch (error) {
      console.warn('⚠️ Failed to bulk cache max leverage to storage:', error);
    }
  }

  /**
   * Get cached max leverage (checks memory first, then storage)
   */
  async getCachedMaxLeverage(walletAddress: string, marketIndex: number): Promise<number | null> {
    // Check memory cache first (fastest)
    const walletCache = this.memoryCache.get(walletAddress);
    if (walletCache) {
      const memoryData = walletCache.get(marketIndex);
      if (memoryData && this.isCacheValid(memoryData)) {
        console.log(`⚡ Using memory-cached max leverage for market ${marketIndex}: ${memoryData.maxLeverage}x`);
        return memoryData.maxLeverage;
      }
    }

    // Check persistent storage
    try {
      const allCachedData = await this.getAllCachedData();
      const cachedData = allCachedData[walletAddress]?.[marketIndex.toString()];
      
      if (cachedData && this.isCacheValid(cachedData)) {
        // Store back in memory for faster subsequent access
        if (!this.memoryCache.has(walletAddress)) {
          this.memoryCache.set(walletAddress, new Map());
        }
        this.memoryCache.get(walletAddress)!.set(marketIndex, cachedData);
        
        console.log(`💾 Using storage-cached max leverage for market ${marketIndex}: ${cachedData.maxLeverage}x`);
        return cachedData.maxLeverage;
      }
    } catch (error) {
      console.warn(`⚠️ Failed to read cached max leverage for market ${marketIndex}:`, error);
    }

    return null;
  }

  /**
   * Get all cached max leverages for a wallet
   */
  async getAllCachedMaxLeverages(walletAddress: string): Promise<Map<number, number> | null> {
    const result = new Map<number, number>();
    
    // Check memory cache first
    const walletCache = this.memoryCache.get(walletAddress);
    if (walletCache) {
      let hasValidData = false;
      walletCache.forEach((data, marketIndex) => {
        if (this.isCacheValid(data)) {
          result.set(marketIndex, data.maxLeverage);
          hasValidData = true;
        }
      });
      if (hasValidData) {
        console.log(`⚡ Using memory-cached max leverages for ${result.size} markets`);
        return result;
      }
    }

    // Check persistent storage
    try {
      const allCachedData = await this.getAllCachedData();
      const walletData = allCachedData[walletAddress];
      
      if (walletData) {
        let hasValidData = false;
        Object.entries(walletData).forEach(([marketIndexStr, cachedData]) => {
          if (this.isCacheValid(cachedData)) {
            const marketIndex = parseInt(marketIndexStr);
            result.set(marketIndex, cachedData.maxLeverage);
            hasValidData = true;
            
            // Store back in memory
            if (!this.memoryCache.has(walletAddress)) {
              this.memoryCache.set(walletAddress, new Map());
            }
            this.memoryCache.get(walletAddress)!.set(marketIndex, cachedData);
          }
        });
        
        if (hasValidData) {
          console.log(`💾 Using storage-cached max leverages for ${result.size} markets`);
          return result;
        }
      }
    } catch (error) {
      console.warn('⚠️ Failed to read cached max leverages:', error);
    }

    return null;
  }

  /**
   * Check if cached data is still valid
   */
  private isCacheValid(cachedData: CachedMaxLeverage): boolean {
    return Date.now() - cachedData.timestamp < this.CACHE_EXPIRY_MS;
  }

  /**
   * Get all cached data from storage
   */
  private async getAllCachedData(): Promise<MaxLeverageCacheData> {
    try {
      const data = await AsyncStorage.getItem(this.cacheKey);
      return data ? JSON.parse(data) : {};
    } catch (error) {
      console.warn('⚠️ Failed to read max leverage cache from storage:', error);
      return {};
    }
  }

  /**
   * Clear cache for a specific wallet
   */
  async clearCache(walletAddress: string): Promise<void> {
    // Clear memory cache
    this.memoryCache.delete(walletAddress);

    // Clear persistent storage
    try {
      const allCachedData = await this.getAllCachedData();
      delete allCachedData[walletAddress];
      await AsyncStorage.setItem(this.cacheKey, JSON.stringify(allCachedData));
      console.log(`🗑️ Cleared max leverage cache for wallet: ${walletAddress.substring(0, 8)}...`);
    } catch (error) {
      console.warn('⚠️ Failed to clear max leverage cache:', error);
    }
  }

  /**
   * Clear all cache data
   */
  async clearAllCache(): Promise<void> {
    // Clear memory cache
    this.memoryCache.clear();

    // Clear persistent storage
    try {
      await AsyncStorage.removeItem(this.cacheKey);
      console.log('🗑️ Cleared all max leverage cache data');
    } catch (error) {
      console.warn('⚠️ Failed to clear all max leverage cache:', error);
    }
  }

  /**
   * Get cache statistics for debugging
   */
  getCacheStats(): { memoryEntries: number; wallets: string[] } {
    const wallets = Array.from(this.memoryCache.keys());
    const memoryEntries = Array.from(this.memoryCache.values())
      .reduce((total, walletCache) => total + walletCache.size, 0);
    
    return {
      memoryEntries,
      wallets: wallets.map(w => w.substring(0, 8) + '...')
    };
  }
}

export const maxLeverageCache = MaxLeverageCache.getInstance(); 