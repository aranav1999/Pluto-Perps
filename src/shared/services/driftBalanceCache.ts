import AsyncStorage from '@react-native-async-storage/async-storage';

interface CachedDriftBalance {
  balance: number;
  hasUserAccount: boolean;
  freeCollateral: number;
  marginRequirement: number;
  unrealizedPnl: number;
  unrealizedFundingPnl: number;
  timestamp: number;
  walletAddress: string;
}

interface CachedSpotBalance {
  balance: number;
  solBalance: number;
  solPrice: number;
  timestamp: number;
  walletAddress: string;
}

class DriftBalanceCache {
  private static instance: DriftBalanceCache;
  private cacheKey = 'drift_balance_cache';
  private spotCacheKey = 'spot_balance_cache';
  private memoryCache: Map<string, CachedDriftBalance> = new Map();
  private spotMemoryCache: Map<string, CachedSpotBalance> = new Map();
  private readonly CACHE_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
  private readonly SPOT_CACHE_EXPIRY_MS = 2 * 60 * 1000; // 2 minutes for spot (faster changing)

  static getInstance(): DriftBalanceCache {
    if (!DriftBalanceCache.instance) {
      DriftBalanceCache.instance = new DriftBalanceCache();
    }
    return DriftBalanceCache.instance;
  }

  /**
   * Store balance data in both memory and persistent storage
   */
  async storeBalance(walletAddress: string, data: {
    balance: number;
    hasUserAccount: boolean;
    freeCollateral: number;
    marginRequirement: number;
    unrealizedPnl: number;
    unrealizedFundingPnl: number;
  }): Promise<void> {
    const cachedData: CachedDriftBalance = {
      ...data,
      timestamp: Date.now(),
      walletAddress
    };

    // Store in memory for immediate access
    this.memoryCache.set(walletAddress, cachedData);

    // Store in persistent storage for app restarts
    try {
      const allCachedData = await this.getAllCachedData();
      allCachedData[walletAddress] = cachedData;
      
      await AsyncStorage.setItem(this.cacheKey, JSON.stringify(allCachedData));
      console.log('💾 Drift balance cached for wallet:', walletAddress.substring(0, 8) + '...');
    } catch (error) {
      console.warn('⚠️ Failed to cache drift balance to storage:', error);
    }
  }

  /**
   * Get cached balance data (checks memory first, then storage)
   */
  async getCachedBalance(walletAddress: string): Promise<CachedDriftBalance | null> {
    // Check memory cache first (fastest)
    const memoryData = this.memoryCache.get(walletAddress);
    if (memoryData && this.isCacheValid(memoryData)) {
      console.log('⚡ Using memory-cached drift balance for:', walletAddress.substring(0, 8) + '...');
      return memoryData;
    }

    // Check persistent storage
    try {
      const allCachedData = await this.getAllCachedData();
      const cachedData = allCachedData[walletAddress];
      
      if (cachedData && this.isCacheValid(cachedData)) {
        // Store back in memory for faster subsequent access
        this.memoryCache.set(walletAddress, cachedData);
        console.log('💾 Using storage-cached drift balance for:', walletAddress.substring(0, 8) + '...');
        return cachedData;
      }
    } catch (error) {
      console.warn('⚠️ Failed to read cached drift balance:', error);
    }

    return null;
  }

  /**
   * Get the most recent cached balance (even if expired) for immediate display
   */
  async getLastKnownBalance(walletAddress: string): Promise<CachedDriftBalance | null> {
    // Check memory first
    const memoryData = this.memoryCache.get(walletAddress);
    if (memoryData) {
      return memoryData;
    }

    // Check storage
    try {
      const allCachedData = await this.getAllCachedData();
      const cachedData = allCachedData[walletAddress];
      
      if (cachedData) {
        this.memoryCache.set(walletAddress, cachedData);
        return cachedData;
      }
    } catch (error) {
      console.warn('⚠️ Failed to read last known drift balance:', error);
    }

    return null;
  }

  /**
   * Store spot balance data
   */
  async storeSpotBalance(walletAddress: string, data: {
    balance: number;
    solBalance: number;
    solPrice: number;
  }): Promise<void> {
    const cachedData: CachedSpotBalance = {
      ...data,
      timestamp: Date.now(),
      walletAddress
    };

    // Store in memory for immediate access
    this.spotMemoryCache.set(walletAddress, cachedData);

    // Store in persistent storage
    try {
      const allCachedData = await this.getAllSpotCachedData();
      allCachedData[walletAddress] = cachedData;
      
      await AsyncStorage.setItem(this.spotCacheKey, JSON.stringify(allCachedData));
      console.log('💾 Spot balance cached for wallet:', walletAddress.substring(0, 8) + '...');
    } catch (error) {
      console.warn('⚠️ Failed to cache spot balance to storage:', error);
    }
  }

  /**
   * Get cached spot balance
   */
  async getCachedSpotBalance(walletAddress: string): Promise<CachedSpotBalance | null> {
    // Check memory cache first
    const memoryData = this.spotMemoryCache.get(walletAddress);
    if (memoryData && this.isSpotCacheValid(memoryData)) {
      console.log('⚡ Using memory-cached spot balance for:', walletAddress.substring(0, 8) + '...');
      return memoryData;
    }

    // Check persistent storage
    try {
      const allCachedData = await this.getAllSpotCachedData();
      const cachedData = allCachedData[walletAddress];
      
      if (cachedData && this.isSpotCacheValid(cachedData)) {
        this.spotMemoryCache.set(walletAddress, cachedData);
        console.log('💾 Using storage-cached spot balance for:', walletAddress.substring(0, 8) + '...');
        return cachedData;
      }
    } catch (error) {
      console.warn('⚠️ Failed to read cached spot balance:', error);
    }

    return null;
  }

  /**
   * Get last known spot balance (even if expired)
   */
  async getLastKnownSpotBalance(walletAddress: string): Promise<CachedSpotBalance | null> {
    // Check memory first
    const memoryData = this.spotMemoryCache.get(walletAddress);
    if (memoryData) {
      return memoryData;
    }

    // Check storage
    try {
      const allCachedData = await this.getAllSpotCachedData();
      const cachedData = allCachedData[walletAddress];
      
      if (cachedData) {
        this.spotMemoryCache.set(walletAddress, cachedData);
        return cachedData;
      }
    } catch (error) {
      console.warn('⚠️ Failed to read last known spot balance:', error);
    }

    return null;
  }

  /**
   * Check if cached data is still valid (within expiry time)
   */
  private isCacheValid(data: CachedDriftBalance): boolean {
    return (Date.now() - data.timestamp) < this.CACHE_EXPIRY_MS;
  }

  /**
   * Check if spot cached data is still valid
   */
  private isSpotCacheValid(data: CachedSpotBalance): boolean {
    return (Date.now() - data.timestamp) < this.SPOT_CACHE_EXPIRY_MS;
  }

  /**
   * Get all cached data from storage
   */
  private async getAllCachedData(): Promise<Record<string, CachedDriftBalance>> {
    try {
      const stored = await AsyncStorage.getItem(this.cacheKey);
      return stored ? JSON.parse(stored) : {};
    } catch (error) {
      console.warn('⚠️ Failed to parse cached drift data:', error);
      return {};
    }
  }

  /**
   * Get all spot cached data from storage
   */
  private async getAllSpotCachedData(): Promise<Record<string, CachedSpotBalance>> {
    try {
      const stored = await AsyncStorage.getItem(this.spotCacheKey);
      return stored ? JSON.parse(stored) : {};
    } catch (error) {
      console.warn('⚠️ Failed to parse cached spot data:', error);
      return {};
    }
  }

  /**
   * Clear cache for a specific wallet
   */
  async clearCache(walletAddress: string): Promise<void> {
    this.memoryCache.delete(walletAddress);
    this.spotMemoryCache.delete(walletAddress);
    
    try {
      // Clear drift cache
      const allCachedData = await this.getAllCachedData();
      delete allCachedData[walletAddress];
      await AsyncStorage.setItem(this.cacheKey, JSON.stringify(allCachedData));
      
      // Clear spot cache
      const allSpotCachedData = await this.getAllSpotCachedData();
      delete allSpotCachedData[walletAddress];
      await AsyncStorage.setItem(this.spotCacheKey, JSON.stringify(allSpotCachedData));
      
      console.log('🗑️ Cleared both balance caches for:', walletAddress.substring(0, 8) + '...');
    } catch (error) {
      console.warn('⚠️ Failed to clear balance caches:', error);
    }
  }

  /**
   * Clear all cached data
   */
  async clearAllCache(): Promise<void> {
    this.memoryCache.clear();
    this.spotMemoryCache.clear();
    
    try {
      await AsyncStorage.removeItem(this.cacheKey);
      await AsyncStorage.removeItem(this.spotCacheKey);
      console.log('🗑️ Cleared all balance caches');
    } catch (error) {
      console.warn('⚠️ Failed to clear all balance caches:', error);
    }
  }

  /**
   * Get cache status for debugging
   */
  getCacheStatus(walletAddress: string): {
    hasMemoryCache: boolean;
    memoryCacheAge?: number;
    isMemoryCacheValid?: boolean;
  } {
    const memoryData = this.memoryCache.get(walletAddress);
    
    if (memoryData) {
      const age = Date.now() - memoryData.timestamp;
      return {
        hasMemoryCache: true,
        memoryCacheAge: age,
        isMemoryCacheValid: this.isCacheValid(memoryData)
      };
    }
    
    return {
      hasMemoryCache: false
    };
  }
}

export const driftBalanceCache = DriftBalanceCache.getInstance(); 