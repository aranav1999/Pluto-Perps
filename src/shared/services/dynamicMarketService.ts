/**
 * Dynamic Market Discovery Service
 * Handles discovery and caching of all available Drift markets
 * Replaces hardcoded market configurations with dynamic discovery
 */

import { DriftClient } from '@drift-labs/sdk';
import { DriftMarket } from '../types/drift';

export interface DynamicMarketInfo {
  symbol: string;
  marketIndex: number;
  baseAssetSymbol: string;
  maintenanceMarginRatio: number;
  isActive: boolean;
  lastUpdated: number;
}

export interface MarketDiscoveryCache {
  markets: Map<number, DynamicMarketInfo>;
  symbolToIndex: Map<string, number>;
  indexToSymbol: Map<number, string>;
  lastDiscovery: number;
  isDiscovering: boolean;
}

export class DynamicMarketService {
  private static instance: DynamicMarketService;
  private cache: MarketDiscoveryCache = {
    markets: new Map(),
    symbolToIndex: new Map(),
    indexToSymbol: new Map(),
    lastDiscovery: 0,
    isDiscovering: false,
  };
  
  private readonly CACHE_TTL = 30 * 60 * 1000; // 30 minutes
  private readonly DEFAULT_MAINTENANCE_MARGIN = 0.05; // 5% default

  private constructor() {}

  public static getInstance(): DynamicMarketService {
    if (!DynamicMarketService.instance) {
      DynamicMarketService.instance = new DynamicMarketService();
    }
    return DynamicMarketService.instance;
  }

  /**
   * Discover all available markets from DriftClient
   * This is the core method that replaces hardcoded market lists
   * @param driftClient - Initialized DriftClient instance
   * @param apiMarkets - Markets from the API for additional metadata
   * @returns Promise<DynamicMarketInfo[]> - All discovered markets
   */
  public async discoverAllMarkets(
    driftClient: DriftClient | null, 
    apiMarkets: DriftMarket[] = []
  ): Promise<DynamicMarketInfo[]> {
    console.log('🔍 Discovering all available markets...');
    const startTime = performance.now();
    
    // Check if discovery is already in progress
    if (this.cache.isDiscovering) {
      console.log('⏳ Market discovery already in progress, waiting...');
      await this.waitForDiscovery();
      return Array.from(this.cache.markets.values());
    }

    // Check if cache is still valid
    if (this.isCacheValid() && this.cache.markets.size > 0) {
      console.log(`⚡ Using cached market discovery (${this.cache.markets.size} markets)`);
      return Array.from(this.cache.markets.values());
    }

    this.cache.isDiscovering = true;

    try {
      const discoveredMarkets: DynamicMarketInfo[] = [];

      // Strategy 1: Discover from API markets (primary source)
      if (apiMarkets.length > 0) {
        console.log(`📊 Discovering from API markets (${apiMarkets.length} markets)...`);
        
        for (const apiMarket of apiMarkets) {
          try {
            const marketInfo = await this.createMarketInfoFromApi(apiMarket, driftClient);
            if (marketInfo) {
              discoveredMarkets.push(marketInfo);
            }
          } catch (error) {
            console.warn(`⚠️ Failed to process API market ${apiMarket.ticker_id}:`, error);
            continue;
          }
        }
      }

      // Strategy 2: Discover from DriftClient (SDK markets) as fallback/supplement
      if (driftClient && discoveredMarkets.length === 0) {
        console.log('🔄 Falling back to SDK market discovery...');
        const sdkMarkets = await this.discoverFromSDK(driftClient);
        discoveredMarkets.push(...sdkMarkets);
      }

      // Strategy 3: Use known markets as absolute fallback
      if (discoveredMarkets.length === 0) {
        console.log('⚠️ Using fallback known markets...');
        const fallbackMarkets = this.getFallbackMarkets();
        discoveredMarkets.push(...fallbackMarkets);
      }

      // Update cache with discovered markets
      this.updateCache(discoveredMarkets);

      const totalTime = performance.now() - startTime;
      console.log(`✅ Market discovery completed: ${discoveredMarkets.length} markets in ${totalTime.toFixed(0)}ms`);

      return discoveredMarkets;

    } catch (error) {
      console.error('❌ Market discovery failed:', error);
      
      // Return cached data if available, otherwise fallback markets
      if (this.cache.markets.size > 0) {
        console.log('🔄 Using stale cache due to discovery error');
        return Array.from(this.cache.markets.values());
      } else {
        console.log('🔄 Using fallback markets due to discovery error');
        const fallbackMarkets = this.getFallbackMarkets();
        this.updateCache(fallbackMarkets);
        return fallbackMarkets;
      }
      
    } finally {
      this.cache.isDiscovering = false;
    }
  }

  /**
   * Create market info from API market data
   * @param apiMarket - Market data from Drift API
   * @param driftClient - Optional DriftClient for additional data
   * @returns DynamicMarketInfo or null if invalid
   */
  private async createMarketInfoFromApi(
    apiMarket: DriftMarket, 
    driftClient: DriftClient | null
  ): Promise<DynamicMarketInfo | null> {
    try {
      // Extract market index from API data
      let marketIndex = apiMarket.contract_index;
      
      // If no contract_index, try to derive from ticker_id
      if (marketIndex === undefined || marketIndex === null) {
        marketIndex = this.deriveMarketIndexFromSymbol(apiMarket.ticker_id);
        if (marketIndex === undefined) {
          console.warn(`⚠️ Cannot determine market index for ${apiMarket.ticker_id}`);
          return null;
        }
      }

      // Get maintenance margin ratio from SDK if available
      let maintenanceMarginRatio = this.DEFAULT_MAINTENANCE_MARGIN;
      if (driftClient) {
        try {
          const perpMarket = driftClient.getPerpMarketAccount(marketIndex);
          if (perpMarket) {
            // Convert from BN to number and normalize
            maintenanceMarginRatio = perpMarket.maintenanceMarginRatio.toNumber() / 10000;
          }
        } catch (error) {
          // Use default if SDK lookup fails
        }
      }

      const marketInfo: DynamicMarketInfo = {
        symbol: apiMarket.ticker_id,
        marketIndex: marketIndex,
        baseAssetSymbol: apiMarket.base_currency,
        maintenanceMarginRatio,
        isActive: true,
        lastUpdated: Date.now(),
      };

      return marketInfo;
      
    } catch (error) {
      console.warn(`⚠️ Failed to create market info for ${apiMarket.ticker_id}:`, error);
      return null;
    }
  }

  /**
   * Discover markets directly from SDK
   * @param driftClient - Initialized DriftClient
   * @returns Promise<DynamicMarketInfo[]>
   */
  private async discoverFromSDK(driftClient: DriftClient): Promise<DynamicMarketInfo[]> {
    const discoveredMarkets: DynamicMarketInfo[] = [];
    
    try {
      // Get all perp market accounts from SDK
      const perpMarkets = driftClient.getPerpMarketAccounts();
      
      for (const [marketIndex, perpMarket] of perpMarkets) {
        try {
          const symbol = this.generateSymbolFromIndex(marketIndex);
          const baseAssetSymbol = this.extractBaseAssetFromSymbol(symbol);
          
          const marketInfo: DynamicMarketInfo = {
            symbol,
            marketIndex,
            baseAssetSymbol,
            maintenanceMarginRatio: perpMarket.maintenanceMarginRatio.toNumber() / 10000,
            isActive: !perpMarket.status.halted,
            lastUpdated: Date.now(),
          };
          
          discoveredMarkets.push(marketInfo);
          
        } catch (error) {
          console.warn(`⚠️ Failed to process SDK market ${marketIndex}:`, error);
          continue;
        }
      }
      
    } catch (error) {
      console.error('❌ SDK market discovery failed:', error);
    }
    
    return discoveredMarkets;
  }

  /**
   * Get fallback markets (known major markets) if all discovery fails
   * @returns DynamicMarketInfo[] - Known major markets
   */
  private getFallbackMarkets(): DynamicMarketInfo[] {
    const knownMarkets = [
      { symbol: 'SOL-PERP', marketIndex: 0, baseAssetSymbol: 'SOL', maintenanceMarginRatio: 0.0066 },
      { symbol: 'BTC-PERP', marketIndex: 1, baseAssetSymbol: 'BTC', maintenanceMarginRatio: 0.0066 },
      { symbol: 'ETH-PERP', marketIndex: 2, baseAssetSymbol: 'ETH', maintenanceMarginRatio: 0.0066 },
      { symbol: '1MBONK-PERP', marketIndex: 4, baseAssetSymbol: '1MBONK', maintenanceMarginRatio: 0.05 },
      { symbol: 'BNB-PERP', marketIndex: 8, baseAssetSymbol: 'BNB', maintenanceMarginRatio: 0.05 },
      { symbol: 'SUI-PERP', marketIndex: 9, baseAssetSymbol: 'SUI', maintenanceMarginRatio: 0.05 },
      { symbol: 'XRP-PERP', marketIndex: 13, baseAssetSymbol: 'XRP', maintenanceMarginRatio: 0.065 },
      { symbol: 'WIF-PERP', marketIndex: 23, baseAssetSymbol: 'WIF', maintenanceMarginRatio: 0.05 },
      { symbol: 'TAO-PERP', marketIndex: 26, baseAssetSymbol: 'TAO', maintenanceMarginRatio: 0.10 },
      { symbol: 'HYPE-PERP', marketIndex: 59, baseAssetSymbol: 'HYPE', maintenanceMarginRatio: 0.05 },
    ];

    return knownMarkets.map(market => ({
      ...market,
      isActive: true,
      lastUpdated: Date.now(),
    }));
  }

  /**
   * Update internal cache with discovered markets
   * @param markets - Array of discovered markets
   */
  private updateCache(markets: DynamicMarketInfo[]): void {
    // Clear existing cache
    this.cache.markets.clear();
    this.cache.symbolToIndex.clear();
    this.cache.indexToSymbol.clear();

    // Populate cache with new markets
    for (const market of markets) {
      this.cache.markets.set(market.marketIndex, market);
      this.cache.symbolToIndex.set(market.symbol, market.marketIndex);
      this.cache.symbolToIndex.set(market.baseAssetSymbol, market.marketIndex);
      this.cache.indexToSymbol.set(market.marketIndex, market.symbol);
    }

    this.cache.lastDiscovery = Date.now();
    console.log(`💾 Updated market cache with ${markets.length} markets`);
  }

  /**
   * Get all discovered market indices for DriftClient initialization
   * @returns number[] - Array of all market indices
   */
  public getAllMarketIndices(): number[] {
    return Array.from(this.cache.markets.keys()).sort((a, b) => a - b);
  }

  /**
   * Get market index by symbol (supports both full symbol and base asset)
   * @param symbol - Market symbol (e.g., 'BTC-PERP' or 'BTC')
   * @returns number | undefined
   */
  public getMarketIndexBySymbol(symbol: string): number | undefined {
    return this.cache.symbolToIndex.get(symbol.toUpperCase());
  }

  /**
   * Get symbol by market index
   * @param marketIndex - Market index
   * @returns string | undefined
   */
  public getSymbolByMarketIndex(marketIndex: number): string | undefined {
    return this.cache.indexToSymbol.get(marketIndex);
  }

  /**
   * Get market info by index
   * @param marketIndex - Market index
   * @returns DynamicMarketInfo | undefined
   */
  public getMarketInfo(marketIndex: number): DynamicMarketInfo | undefined {
    return this.cache.markets.get(marketIndex);
  }

  /**
   * Get maintenance margin ratio for a market
   * @param marketIndex - Market index
   * @returns number - Maintenance margin ratio
   */
  public getMaintenanceMarginRatio(marketIndex: number): number {
    const market = this.cache.markets.get(marketIndex);
    return market?.maintenanceMarginRatio ?? this.DEFAULT_MAINTENANCE_MARGIN;
  }

  /**
   * Check if a market is supported/active
   * @param marketIndex - Market index
   * @returns boolean
   */
  public isMarketActive(marketIndex: number): boolean {
    const market = this.cache.markets.get(marketIndex);
    return market?.isActive ?? false;
  }

  /**
   * Get all active markets sorted by market index
   * @returns DynamicMarketInfo[]
   */
  public getAllActiveMarkets(): DynamicMarketInfo[] {
    return Array.from(this.cache.markets.values())
      .filter(market => market.isActive)
      .sort((a, b) => a.marketIndex - b.marketIndex);
  }

  /**
   * Private helper methods
   */
  private isCacheValid(): boolean {
    return (Date.now() - this.cache.lastDiscovery) < this.CACHE_TTL;
  }

  private async waitForDiscovery(): Promise<void> {
    while (this.cache.isDiscovering) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  private deriveMarketIndexFromSymbol(symbol: string): number | undefined {
    // This would need to be implemented based on Drift's naming conventions
    // For now, return undefined to trigger fallback discovery
    return undefined;
  }

  private generateSymbolFromIndex(marketIndex: number): string {
    // This would generate a symbol from market index
    // For now, use a generic format
    return `MARKET-${marketIndex}-PERP`;
  }

  private extractBaseAssetFromSymbol(symbol: string): string {
    return symbol.replace('-PERP', '').replace('_PERP', '');
  }

  /**
   * Clear cache and force rediscovery on next call
   */
  public clearCache(): void {
    this.cache = {
      markets: new Map(),
      symbolToIndex: new Map(),
      indexToSymbol: new Map(),
      lastDiscovery: 0,
      isDiscovering: false,
    };
    console.log('🧹 Dynamic market cache cleared');
  }

  /**
   * Get cache statistics for debugging
   */
  public getCacheStats(): {
    totalMarkets: number;
    activeMarkets: number;
    lastDiscovery: number;
    cacheAge: number;
    isValid: boolean;
  } {
    const activeMarkets = Array.from(this.cache.markets.values()).filter(m => m.isActive).length;
    
    return {
      totalMarkets: this.cache.markets.size,
      activeMarkets,
      lastDiscovery: this.cache.lastDiscovery,
      cacheAge: Date.now() - this.cache.lastDiscovery,
      isValid: this.isCacheValid(),
    };
  }
}

// Export singleton instance
export const dynamicMarketService = DynamicMarketService.getInstance();