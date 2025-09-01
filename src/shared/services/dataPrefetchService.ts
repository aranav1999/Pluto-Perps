import { Store } from '@reduxjs/toolkit';
import { fetchAllPortfolioData } from '@/shared/state/portfolio/reducer';
import { setPerpBalance, setPerpBalanceLoading } from '@/shared/state/portfolio/reducer';
import { searchTokens } from '@/modules/data-module/services/tokenService';
import { getTokenImageFromBirdeye } from '@/shared/services/birdeyeBulkTokenService';
import { Connection, PublicKey } from '@solana/web3.js';
import { HELIUS_STAKED_URL } from '@env';
import { DriftService } from '@/shared/services/driftService';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { Markets24hApiResponse, transformMarkets24hToDriftMarket } from '@/shared/types/drift';
import { fetchWatchlistWithTokenData } from '@/shared/state/watchlist/actions';
import { dynamicMarketService } from '@/shared/services/dynamicMarketService';
import { marketImageService } from '@/shared/services/marketImageService';
import axios from 'axios';

export interface PrefetchedData {
  markets?: any[];
  tokenAddresses?: Record<string, string>;
  tokenImages?: Record<string, string>;
  driftBalance?: number;
  hasUserAccount?: boolean;
  isReady: boolean;
}

class DataPrefetchService {
  private static instance: DataPrefetchService;
  private prefetchedData: PrefetchedData = { isReady: false };
  private isPreloading = false;
  private store?: Store;
  private driftService?: DriftService;

  private async retryOperation<T>(
    operation: () => Promise<T>,
    retries: number = 2,
    delayMs: number = 1000
  ): Promise<T> {
    for (let i = 0; i <= retries; i++) {
      try {
        return await operation();
      } catch (error) {
        if (i === retries) {
          throw error;
        }
        console.warn(`⚠️ Operation failed, retrying in ${delayMs}ms... (attempt ${i + 1}/${retries + 1})`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
        delayMs *= 1.5; // Exponential backoff
      }
    }
    throw new Error('Retry operation failed');
  }

  public static getInstance(): DataPrefetchService {
    if (!DataPrefetchService.instance) {
      DataPrefetchService.instance = new DataPrefetchService();
    }
    return DataPrefetchService.instance;
  }

  public setStore(store: Store) {
    this.store = store;
  }

  public setDriftService(driftService: DriftService) {
    this.driftService = driftService;
  }

  public getDriftService(): DriftService | null {
    return this.driftService || null;
  }

  public async startPrefetch(walletAddress?: string): Promise<void> {
    if (this.isPreloading) {
      console.log('🔄 Data prefetch already in progress');
      return;
    }

    this.isPreloading = true;
    console.log('🚀 Starting data prefetch...');

    try {
      // ✅ OPTIMIZED: Reduce delay for faster Holdings section visibility
      // Only add a minimal delay to prevent network congestion
      await new Promise(resolve => setTimeout(resolve, 100));

      // Execute prefetch operations sequentially to avoid overwhelming the network
      const results = await Promise.allSettled([
        this.prefetchMarkets(),
        // Only prefetch wallet-dependent data if we have a wallet address
        ...(walletAddress ? [
          this.prefetchPortfolio(walletAddress),
          this.prefetchDriftBalance(walletAddress),
          this.prefetchWatchlist(walletAddress),
        ] : [])
      ]);

      // Log results for debugging
      const operations = ['markets', 'portfolio', 'drift-balance', 'watchlist'];
      results.forEach((result, index) => {
        const operation = operations[index] || `operation-${index}`;
        if (result.status === 'fulfilled') {
          console.log(`✅ ${operation} prefetch completed`);
        } else {
          console.warn(`⚠️ ${operation} prefetch failed:`, result.reason);
        }
      });
      
      this.prefetchedData.isReady = true;
      console.log('✅ Data prefetch completed');
    } catch (error) {
      console.error('❌ Data prefetch failed:', error);
    } finally {
      this.isPreloading = false;
    }
  }

  private async prefetchMarkets(): Promise<void> {
    try {
      console.log('📊 Prefetching ALL markets data (no filtering)...');
      console.time('prefetchMarkets');
      
      // Add timeout to the request
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout
      
      try {
        console.time('fetchDriftContracts');
        // Fetch markets from Drift API with retry logic
        const response = await this.retryOperation(async () => {
          return await axios.get<Markets24hApiResponse>(
            'https://mainnet-beta.api.drift.trade/markets24h',
            { 
              signal: controller.signal,
              timeout: 8000 // 8 second axios timeout
            }
          );
        });
        console.timeEnd('fetchDriftContracts');
        
        clearTimeout(timeoutId);
        
        // ✅ REMOVED FILTERING: Support ALL PERP markets, not just hardcoded 10
        console.log('🔓 Processing ALL available PERP markets without filtering...');
        
        // Transform ALL PERP markets (no filtering by hardcoded list)
        const allPerpMarkets = response.data.data
          .filter(m => m.marketType.perp) // Only PERP markets
          .map(transformMarkets24hToDriftMarket) // Transform to DriftMarket format
          .sort((a, b) => parseFloat(b.quote_volume) - parseFloat(a.quote_volume)); // Sort by volume

        // Use ALL markets instead of filtering to 10-15
        const perpMarkets = allPerpMarkets;

        console.log(`✅ Processing ${perpMarkets.length} PERP markets (all available, no filtering)`);
        this.prefetchedData.markets = perpMarkets;

        // Discover dynamic markets and cache them
        console.time('discoverDynamicMarkets');
        await dynamicMarketService.discoverAllMarkets(
          this.driftService?.getDriftClient() || null, 
          perpMarkets
        );
        console.timeEnd('discoverDynamicMarkets');

        // Fetch token data for ALL markets
        console.time('fetchAllTokenAddresses');
        const symbols = perpMarkets.map(m => m.base_currency);
        const uniqueSymbols = [...new Set(symbols)]; // Get all unique symbols
        console.log(`🎯 Processing ${uniqueSymbols.length} unique market symbols`);
        
        const addresses: Record<string, string> = {};
        const imageUrls: Record<string, string> = {};

        // Known token addresses for perp markets
        const knownTokenAddresses: Record<string, string> = {
          'SOL': 'So11111111111111111111111111111111111111112',
          'ETH': '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs',
          'BTC': '9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E',
          'XRP': 'Ga2AXHpfAF6mv2ekZwcsJFqu7wB4NV331qNH7fW9Nst8',
          'SUI': 'BJUH9GJLaMSLV1E7B3SQLCy9eCfyr6zsrwGcpS2MkqR1',
          '1MBONK': 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
          'WIF': 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
          'HYPE': 'HYP3HUP5PaQo2X6BagXgG5XK46Ckv6Pv6J4XPLj9rQoQ',
          'JUP': 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
          'USDC': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
          'TRUMP-WIN-2024-BET': 'HUxHaPfmVjppmmA3LNZgMJVgCLBhXbPCBqEaWbBLFYGn'
        };

        // Fetch token addresses for all unique symbols with known addresses as fallback
        const prioritySymbols = uniqueSymbols;

        for (const symbol of prioritySymbols) {
          // Check known addresses first
          if (knownTokenAddresses[symbol]) {
            addresses[symbol] = knownTokenAddresses[symbol];
          } else {
            // Search for unknown tokens
            try {
              console.time(`searchToken-${symbol}`);
              await new Promise(resolve => setTimeout(resolve, 300)); // Slower, more conservative
              const results = await this.retryOperation(async () => {
                return await searchTokens({ keyword: symbol, limit: 1 });
              });
              
              if (results.length > 0) {
                addresses[symbol] = results[0].address;
                console.log(`📍 Token Address (Search) - ${symbol}: ${results[0].address}`);
              } else {
                console.warn(`⚠️ No address found for ${symbol}`);
              }
              console.timeEnd(`searchToken-${symbol}`);
            } catch (error) {
              console.timeEnd(`searchToken-${symbol}`);
              console.warn(`⚠️ Failed to get address for ${symbol}:`, error);
            }
          }
        }
        console.timeEnd('fetchAllTokenAddresses');

        this.prefetchedData.tokenAddresses = addresses;

        // ✅ IMPLEMENT IMAGE PREFETCHING as requested by user
        console.log('🖼️ Starting image prefetching for ALL markets...');
        console.time('prefetchMarketImages');
        
        try {
          // Prefetch images for all unique symbols using the S3 CDN service
          await marketImageService.prefetchMarketImages(uniqueSymbols);
          
          // Get cache statistics
          const imageStats = marketImageService.getCacheStats();
          console.log(`📸 Image prefetch completed: ${imageStats.loadedImages}/${imageStats.totalEntries} images cached (${imageStats.cacheHitRate.toFixed(1)}% success rate)`);
          
          // Store empty object for backward compatibility (images are now cached in marketImageService)
          this.prefetchedData.tokenImages = {};
          
        } catch (error) {
          console.error('❌ Image prefetching failed:', error);
          this.prefetchedData.tokenImages = {};
        }
        console.timeEnd('prefetchMarketImages');

        console.log(`✅ ALL markets data prefetched successfully (${perpMarkets.length} markets, ${uniqueSymbols.length} symbols)`);
        console.timeEnd('prefetchMarkets');
      } catch (error) {
        clearTimeout(timeoutId);
        throw error;
      }
    } catch (error) {
      console.error('❌ Failed to prefetch markets:', error);
      throw error; // Re-throw to be caught by Promise.allSettled
    }
  }

  private async prefetchPortfolio(walletAddress: string): Promise<void> {
    if (!this.store) {
      console.warn('⚠️ Store not available for portfolio prefetch');
      return;
    }

    try {
      console.log('💼 Prefetching portfolio data...');
      
      // Add a delay before portfolio fetch to spread out the network requests
      await new Promise(resolve => setTimeout(resolve, 500));
      
      await this.store.dispatch(fetchAllPortfolioData(walletAddress) as any);
      console.log('✅ Portfolio data prefetched successfully');
    } catch (error) {
      console.error('❌ Failed to prefetch portfolio:', error);
      throw error; // Re-throw to be caught by Promise.allSettled
    }
  }

  private async prefetchDriftBalance(walletAddress: string): Promise<void> {
    if (!this.store) {
      console.warn('⚠️ Store not available for drift balance prefetch');
      return;
    }

    try {
      console.log('⚖️ Checking if drift service is ready for balance prefetch...');
      
      const state = this.store.getState();
      const isDriftReady = state.perpsPositions?.isDriftServiceReady;
      const persistentState = state.driftServicePersistent;
      
      // If warm start is happening, let it handle the balance loading
      if (persistentState?.core?.walletAddress === walletAddress && 
          persistentState?.core?.isValid &&
          (Date.now() - persistentState.core.lastSuccessfulInit) < 5000) {
        return;
      }
      
      if (!isDriftReady) {
        console.log('⏳ Drift service not ready yet, skipping balance prefetch (will be loaded when ready)');
        return;
      }

      // If drift is ready, try to get the service
      let driftServiceToUse = this.driftService;
      
      if (!driftServiceToUse) {
        console.log('🔧 Getting drift service from unified manager for balance prefetch...');
        const unifiedService = unifiedDriftManager.getDriftService();
        if (unifiedService) {
          driftServiceToUse = unifiedService;
          console.log('✅ Using unified drift service for prefetch');
        } else {
          console.log('⏳ Drift service not available yet, skipping prefetch');
          return;
        }
      }

      // Don't set loading state here - let the main initialization handle it
      // this.store.dispatch(setPerpBalanceLoading(true));

      // Check if user account exists
      const userExists = await driftServiceToUse.hasUserAccount();
      this.prefetchedData.hasUserAccount = userExists;

      if (userExists) {
        // Get total collateral (balance) from drift
        const totalCollateral = await driftServiceToUse.getTotalCollateral();
        // Convert from BN to number (assuming USDC with 6 decimals)
        const balanceNumber = totalCollateral.toNumber() / 1e6;
        this.prefetchedData.driftBalance = balanceNumber;

        // Don't update Redux here - let unified drift manager handle state updates
        console.log(`✅ Drift balance prefetched: $${balanceNumber.toFixed(2)}`);
      } else {
        this.prefetchedData.driftBalance = 0;
        console.log('✅ No Drift account found, balance set to 0');
      }
      
    } catch (error) {
      console.error('❌ Failed to prefetch Drift balance:', error);
      // Don't update Redux state on error - let main initialization handle it
    }
  }

  private async prefetchWatchlist(walletAddress: string): Promise<void> {
    if (!this.store) {
      console.warn('⚠️ Store not available for watchlist prefetch');
      return;
    }

    try {
      console.log('⭐ Prefetching watchlist data...');
      
      // Add a delay before watchlist fetch to spread out the network requests
      await new Promise(resolve => setTimeout(resolve, 800));
      
      // Dispatch the watchlist fetch action
      await this.store.dispatch(fetchWatchlistWithTokenData(walletAddress) as any);
      console.log('✅ Watchlist data prefetched successfully');
    } catch (error) {
      console.error('❌ Failed to prefetch watchlist:', error);
      // Don't throw error to avoid failing the entire prefetch process
    }
  }

  public getPrefetchedData(): PrefetchedData {
    return this.prefetchedData;
  }

  public isDataReady(): boolean {
    return this.prefetchedData.isReady;
  }

  public clearPrefetchedData(): void {
    this.prefetchedData = { isReady: false };
    console.log('🧹 Prefetched data cleared');
  }
}

export const dataPrefetchService = DataPrefetchService.getInstance(); 