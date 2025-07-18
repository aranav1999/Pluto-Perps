import AsyncStorage from '@react-native-async-storage/async-storage';

interface CachedMinOrderSize {
  marketIndex: number;
  minOrderSize: number; // In market units (e.g., 0.01 SOL)
  minOrderSizeUsd: number; // In USD value
  price: number; // Price used for USD calculation
  timestamp: number;
  walletAddress: string;
  symbol: string;
}

interface MinOrderSizeCacheData {
  [walletAddress: string]: {
    [marketIndex: string]: CachedMinOrderSize;
  };
}

class MinOrderSizeCache {
  private static instance: MinOrderSizeCache;
  private cacheKey = 'min_order_size_cache';
  private memoryCache: Map<string, Map<number, CachedMinOrderSize>> = new Map();
  private readonly CACHE_EXPIRY_MS = 60 * 60 * 1000; // 1 hour - order sizes don't change often

  static getInstance(): MinOrderSizeCache {
    if (!MinOrderSizeCache.instance) {
      MinOrderSizeCache.instance = new MinOrderSizeCache();
    }
    return MinOrderSizeCache.instance;
  }

  /**
   * Store min order size data for a specific wallet and market
   */
  async storeMinOrderSize(
    walletAddress: string,
    marketIndex: number,
    minOrderSize: number,
    minOrderSizeUsd: number,
    price: number,
    symbol: string
  ): Promise<void> {
    const cachedData: CachedMinOrderSize = {
      marketIndex,
      minOrderSize,
      minOrderSizeUsd,
      price,
      timestamp: Date.now(),
      walletAddress,
      symbol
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
      console.log(`💾 Min order size cached for ${symbol} (${marketIndex}): ${minOrderSize} units ($${minOrderSizeUsd.toFixed(2)})`);
    } catch (error) {
      console.warn('⚠️ Failed to cache min order size to storage:', error);
    }
  }

  /**
   * Store min order size data for multiple markets at once
   */
  async storeMultipleMinOrderSizes(
    walletAddress: string,
    orderSizeData: Array<{
      marketIndex: number;
      minOrderSize: number;
      minOrderSizeUsd: number;
      price: number;
      symbol: string;
    }>
  ): Promise<void> {
    const timestamp = Date.now();
    
    // Store in memory
    if (!this.memoryCache.has(walletAddress)) {
      this.memoryCache.set(walletAddress, new Map());
    }
    const walletCache = this.memoryCache.get(walletAddress)!;
    
    orderSizeData.forEach(({ marketIndex, minOrderSize, minOrderSizeUsd, price, symbol }) => {
      walletCache.set(marketIndex, {
        marketIndex,
        minOrderSize,
        minOrderSizeUsd,
        price,
        timestamp,
        walletAddress,
        symbol
      });
    });

    // Store in persistent storage
    try {
      const allCachedData = await this.getAllCachedData();
      if (!allCachedData[walletAddress]) {
        allCachedData[walletAddress] = {};
      }
      
      orderSizeData.forEach(({ marketIndex, minOrderSize, minOrderSizeUsd, price, symbol }) => {
        allCachedData[walletAddress][marketIndex.toString()] = {
          marketIndex,
          minOrderSize,
          minOrderSizeUsd,
          price,
          timestamp,
          walletAddress,
          symbol
        };
      });
      
      await AsyncStorage.setItem(this.cacheKey, JSON.stringify(allCachedData));
      console.log(`💾 Bulk min order size cached for wallet ${walletAddress.substring(0, 8)}...: ${orderSizeData.length} markets`);
    } catch (error) {
      console.warn('⚠️ Failed to bulk cache min order size to storage:', error);
    }
  }

  /**
   * Get cached min order size (checks memory first, then storage)
   */
  async getCachedMinOrderSize(
    walletAddress: string, 
    marketIndex: number, 
    currentPrice?: number
  ): Promise<{ minOrderSize: number; minOrderSizeUsd: number } | null> {
    // Check memory cache first (fastest)
    const walletCache = this.memoryCache.get(walletAddress);
    if (walletCache) {
      const memoryData = walletCache.get(marketIndex);
      if (memoryData && this.isCacheValid(memoryData)) {
        // If we have a current price, recalculate USD value if price has changed significantly
        if (currentPrice && Math.abs(currentPrice - memoryData.price) / memoryData.price > 0.05) {
          // Price changed by more than 5%, recalculate USD value
          const updatedUsdValue = memoryData.minOrderSize * currentPrice;
          console.log(`⚡ Using memory-cached min order size for market ${marketIndex} with updated USD value: ${memoryData.minOrderSize} units ($${updatedUsdValue.toFixed(2)})`);
          return {
            minOrderSize: memoryData.minOrderSize,
            minOrderSizeUsd: updatedUsdValue
          };
        }
        
        console.log(`⚡ Using memory-cached min order size for market ${marketIndex}: ${memoryData.minOrderSize} units ($${memoryData.minOrderSizeUsd.toFixed(2)})`);
        return {
          minOrderSize: memoryData.minOrderSize,
          minOrderSizeUsd: memoryData.minOrderSizeUsd
        };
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
        
        // Recalculate USD value if current price is provided and different
        let usdValue = cachedData.minOrderSizeUsd;
        if (currentPrice && Math.abs(currentPrice - cachedData.price) / cachedData.price > 0.05) {
          usdValue = cachedData.minOrderSize * currentPrice;
        }
        
        console.log(`💾 Using storage-cached min order size for market ${marketIndex}: ${cachedData.minOrderSize} units ($${usdValue.toFixed(2)})`);
        return {
          minOrderSize: cachedData.minOrderSize,
          minOrderSizeUsd: usdValue
        };
      }
    } catch (error) {
      console.warn(`⚠️ Failed to read cached min order size for market ${marketIndex}:`, error);
    }

    return null;
  }

  /**
   * Get all cached min order sizes for a wallet
   */
  async getAllCachedMinOrderSizes(walletAddress: string): Promise<Map<number, CachedMinOrderSize> | null> {
    const result = new Map<number, CachedMinOrderSize>();
    
    // Check memory cache first
    const walletCache = this.memoryCache.get(walletAddress);
    if (walletCache) {
      let hasValidData = false;
      walletCache.forEach((data, marketIndex) => {
        if (this.isCacheValid(data)) {
          result.set(marketIndex, data);
          hasValidData = true;
        }
      });
      if (hasValidData) {
        console.log(`⚡ Using memory-cached min order sizes for ${result.size} markets`);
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
            result.set(marketIndex, cachedData);
            hasValidData = true;
            
            // Store back in memory
            if (!this.memoryCache.has(walletAddress)) {
              this.memoryCache.set(walletAddress, new Map());
            }
            this.memoryCache.get(walletAddress)!.set(marketIndex, cachedData);
          }
        });
        
        if (hasValidData) {
          console.log(`💾 Using storage-cached min order sizes for ${result.size} markets`);
          return result;
        }
      }
    } catch (error) {
      console.warn('⚠️ Failed to read cached min order sizes:', error);
    }

    return null;
  }

  /**
   * Check if cached data is still valid
   */
  private isCacheValid(cachedData: CachedMinOrderSize): boolean {
    return Date.now() - cachedData.timestamp < this.CACHE_EXPIRY_MS;
  }

  /**
   * Get all cached data from storage
   */
  private async getAllCachedData(): Promise<MinOrderSizeCacheData> {
    try {
      const data = await AsyncStorage.getItem(this.cacheKey);
      return data ? JSON.parse(data) : {};
    } catch (error) {
      console.warn('⚠️ Failed to read min order size cache from storage:', error);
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
      console.log(`🗑️ Cleared min order size cache for wallet: ${walletAddress.substring(0, 8)}...`);
    } catch (error) {
      console.warn('⚠️ Failed to clear min order size cache:', error);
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
      console.log('🗑️ Cleared all min order size cache data');
    } catch (error) {
      console.warn('⚠️ Failed to clear all min order size cache:', error);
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

export const minOrderSizeCache = MinOrderSizeCache.getInstance(); 