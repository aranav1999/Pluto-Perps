import { Store } from '@reduxjs/toolkit';
import { fetchAllPortfolioData } from '@/shared/state/portfolio/reducer';
import { setPerpBalance, setPerpBalanceLoading } from '@/shared/state/portfolio/reducer';
import { searchTokens } from '@/modules/data-module/services/tokenService';
import { getTokenImageFromBirdeye } from '@/shared/services/birdeyeBulkTokenService';
import { Connection, PublicKey } from '@solana/web3.js';
import { HELIUS_STAKED_URL } from '@env';
import { DriftService } from '@/shared/services/driftService';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { 
  Markets24hApiResponse, 
  transformMarkets24hToDriftMarket, 
  PerpMarketAccountsApiResponse,
  getValidMarketIndices 
} from '@/shared/types/drift';
import { fetchWatchlistWithTokenData } from '@/shared/state/watchlist/actions';
import { dynamicMarketService } from '@/shared/services/dynamicMarketService';
import { marketImageService } from '@/shared/services/marketImageService';
import { enhancedImageCache } from '@/shared/services/enhancedImageCache';
import axios from 'axios';

export interface PrefetchedData {
  markets?: any[];
  tokenAddresses?: Record<string, string>;
  tokenImages?: Record<string, string>;
  driftBalance?: number;
  hasUserAccount?: boolean;
  userInviteCodes?: any[];
  isReady: boolean;
}

class DataPrefetchService {
  private static instance: DataPrefetchService;
  private prefetchedData: PrefetchedData = { isReady: false };
  private isPreloading = false;
  private store?: Store;
  private driftService?: DriftService;
  
  // ✅ ENHANCED: Track prefetch timing to prevent duplicates
  private lastPrefetchTime = 0;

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
      console.log('🔄 Data prefetch already in progress, skipping duplicate request');
      return;
    }

    // ✅ OPTIMIZED: Reduced cooldown for faster development iteration
    const now = Date.now();
    const timeSinceLastPrefetch = now - (this.lastPrefetchTime || 0);
    const PREFETCH_COOLDOWN = 20000; // ✅ REDUCED: 20 seconds for faster testing and development
    
    if (this.prefetchedData.isReady && timeSinceLastPrefetch < PREFETCH_COOLDOWN) {
      console.log(`⏭️ Data prefetch skipped: Recent completion ${Math.round(timeSinceLastPrefetch/1000)}s ago`);
      return;
    }

    this.isPreloading = true;
    this.lastPrefetchTime = now;
    console.log('🚀 Starting CONTROLLED data prefetch...');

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
          this.prefetchUserInviteCodes(walletAddress),
        ] : [])
      ]);

      // Log results for debugging
      const operations = ['markets', 'portfolio', 'drift-balance', 'watchlist', 'invite-codes'];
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
      console.log('📊 Prefetching markets data with perpmarketaccounts filtering...');
      console.time('prefetchMarkets');
      
      // Add timeout to the request
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 second timeout for both requests
      
      try {
        // Fetch valid market indices from perpmarketaccounts API first
        console.time('fetchPerpMarketAccounts');
        const perpMarketAccountsResponse = await this.retryOperation(async () => {
          return await axios.get<PerpMarketAccountsApiResponse>(
            'https://mainnet-beta.api.drift.trade/stats/perpmarketaccounts',
            { 
              signal: controller.signal,
              timeout: 8000 // 8 second axios timeout
            }
          );
        });
        console.timeEnd('fetchPerpMarketAccounts');
        
        // Get valid market indices (filter out prediction, settlement, reduceOnly)
        const validMarketIndices = getValidMarketIndices(perpMarketAccountsResponse.data.result);
        console.log(`🔍 Found ${validMarketIndices.size} valid markets from perpmarketaccounts API`);
        
        // Fetch markets from markets24h API
        console.time('fetchMarkets24h');
        const marketsResponse = await this.retryOperation(async () => {
          return await axios.get<Markets24hApiResponse>(
            'https://mainnet-beta.api.drift.trade/markets24h',
            { 
              signal: controller.signal,
              timeout: 8000 // 8 second axios timeout
            }
          );
        });
        console.timeEnd('fetchMarkets24h');
        
        clearTimeout(timeoutId);
        
        console.log('🔓 Processing markets with perpmarketaccounts filtering...');
        
        // Transform and filter PERP markets based on valid market indices
        const allPerpMarkets = marketsResponse.data.data
          .filter(m => m.marketType.perp) // Only PERP markets
          .filter(m => validMarketIndices.has(m.marketIndex)) // Filter by valid market indices
          .map(transformMarkets24hToDriftMarket) // Transform to DriftMarket format
          .sort((a, b) => parseFloat(b.quote_volume) - parseFloat(a.quote_volume)); // Sort by volume

        const perpMarkets = allPerpMarkets;

        console.log(`✅ Processing ${perpMarkets.length} filtered PERP markets (${validMarketIndices.size} valid from API)`);
        this.prefetchedData.markets = perpMarkets;

        // Discover dynamic markets and cache them
        console.time('discoverDynamicMarkets');
        await dynamicMarketService.discoverAllMarkets(
          this.driftService?.getDriftClient() || null, 
          perpMarkets
        );
        console.timeEnd('discoverDynamicMarkets');

        // ✅ OPTIMIZED: Start image prefetch EARLY in parallel while fetching other data
        const symbols = perpMarkets.map(m => m.base_currency);
        const uniqueSymbols = [...new Set(symbols)]; // Get all unique symbols
        console.log(`🎯 Processing ${uniqueSymbols.length} unique market symbols`);
        
        // Start image prefetch immediately (don't wait)
        const imagePrefetchPromise = enhancedImageCache.prefetchAllMarkets(uniqueSymbols)
          .then(results => {
            const successful = results.filter(r => r.success).length;
            console.log(`🖼️ EARLY prefetch completed: ${successful}/${uniqueSymbols.length} images cached in parallel`);
          })
          .catch(error => console.warn('⚠️ Early image prefetch failed:', error));
        
        // Fetch token addresses in parallel
        console.time('fetchAllTokenAddresses');
        const addresses: Record<string, string> = {};
        const imageUrls: Record<string, string> = {};

        // ✅ EXPANDED: Comprehensive known token addresses to minimize API calls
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
          'TRUMP': 'CWX6t6pGJ1zsnuywnyd2ZMZJ7inB2sWuPdsteoT6pump',
          'DRIFT': 'DriFtupJYLTosbwoN8koMbEYSx54aFAVLddWsbksjwg7',
          'FARTCOIN': '9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump',
          'PYTH': 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3',
          'PENGU': '2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv',
          'PUMP': 'pumpkinsEq8xENVZE6QgTS93EN4r9iKvNxNALS1ooyp',
          'JTO': 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
          'DOGE': '7ZCm8WBN9aLa3o47SoYctU6iLdj7wkGG5SV2hE5CgtD5',
          'RENDER': 'rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof',
          'W': 'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij',
          'SEI': '6pKHwNCpzgZuC9o5FzvCZkYSUGfQddhUYtMyDbEVpump',
          'BNB': '9gP2kCy3wA1ctvYWQk75guqXuHfrEomqydHLtcTCqiLa',
          'OP': '9JhFqCA21MoAXs2PTaeqNQp2XngPn1PgYr2rsEVCpump',
          'HNT': 'hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux',
          'FWOG': 'A8C3xuqscfmyLrte3VmTqrAq8kgMASius9AFNANwpump',
          'MOODENG': 'ED5nyyWEzpPPiWimP8vYm7sD7TD3LAt3Q3gRTWHzPJBY',
          'GOAT': 'CzLSujWBLFsSjncfkh59rUFqvafWcY5tzedWJSuypump',
          'MOTHER': '3S8qX1MsMqRbiwKg2cQyx7nis1oHMgaCuc9c4VfvVdPN',
          'CLOUD': 'CLoUDKc4Ane7HeQcPpE3YHnznRxhMimJ4MyaUqyHFzAu',
          'PNUT': '2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump',
          'ME': 'MEFNBXixkEbait3xn9bkm8WsJzXtVsaJEn4c8Sam21u',
          'MICHI': '5mbK36SZ7J19An8jFochhQS4of8g6BwUjbeCSxBSoWdp',
          'TRUMP-WIN-2024-BET': 'HUxHaPfmVjppmmA3LNZgMJVgCLBhXbPCBqEaWbBLFYGn'
        };

        // ✅ OPTIMIZED: Parallel token address fetching with batching
        const tokensToSearch = uniqueSymbols.filter(symbol => !knownTokenAddresses[symbol]);
        const BATCH_SIZE = 10; // Process 10 tokens concurrently
        
        // Add known addresses immediately
        Object.entries(knownTokenAddresses).forEach(([symbol, address]) => {
          if (uniqueSymbols.includes(symbol)) {
            addresses[symbol] = address;
          }
        });
        
        console.log(`📊 Found ${Object.keys(addresses).length} known addresses, searching ${tokensToSearch.length} tokens in parallel`);
        
        // Process unknown tokens in parallel batches
        const searchPromises = [];
        for (let i = 0; i < tokensToSearch.length; i += BATCH_SIZE) {
          const batch = tokensToSearch.slice(i, i + BATCH_SIZE);
          const batchPromise = Promise.allSettled(
            batch.map(async (symbol) => {
              try {
                const results = await this.retryOperation(async () => {
                  return await searchTokens({ keyword: symbol, limit: 1 });
                });
                
                if (results.length > 0) {
                  addresses[symbol] = results[0].address;
                  return { symbol, address: results[0].address, success: true };
                } else {
                  return { symbol, success: false, reason: 'not_found' };
                }
              } catch (error) {
                return { symbol, success: false, reason: 'error', error };
              }
            })
          );
          searchPromises.push(batchPromise);
        }
        
        // Wait for all batches to complete
        if (searchPromises.length > 0) {
          const allResults = await Promise.all(searchPromises);
          let foundCount = 0;
          
          allResults.flat().forEach(result => {
            if (result.status === 'fulfilled' && result.value.success) {
              foundCount++;
            }
          });
          
          console.log(`📍 Parallel token search completed: ${foundCount}/${tokensToSearch.length} found`);
        }
        console.timeEnd('fetchAllTokenAddresses');

        this.prefetchedData.tokenAddresses = addresses;

        // ✅ OPTIMIZED: Wait for the early image prefetch to complete instead of duplicate fetching
        console.log('⏳ Waiting for parallel image prefetch to complete...');
        await imagePrefetchPromise;
        
        // Store empty object for backward compatibility (images are now cached in enhancedImageCache)
        this.prefetchedData.tokenImages = {};

        console.log(`✅ ALL markets data prefetched successfully (${perpMarkets.length} markets, ${uniqueSymbols.length} symbols)`);
        console.timeEnd('prefetchMarkets');
      } catch (error) {
        clearTimeout(timeoutId);
        console.error('❌ Failed to fetch from perpmarketaccounts API, falling back to unfiltered markets:', error);
        
        // Fallback: Fetch markets without filtering if perpmarketaccounts API fails
        try {
          console.log('🔄 Falling back to unfiltered markets from markets24h API...');
          const fallbackResponse = await this.retryOperation(async () => {
            return await axios.get<Markets24hApiResponse>(
              'https://mainnet-beta.api.drift.trade/markets24h',
              { timeout: 8000 }
            );
          });
          
          const allPerpMarkets = fallbackResponse.data.data
            .filter(m => m.marketType.perp) // Only PERP markets
            .map(transformMarkets24hToDriftMarket) // Transform to DriftMarket format
            .sort((a, b) => parseFloat(b.quote_volume) - parseFloat(a.quote_volume)); // Sort by volume

          const perpMarkets = allPerpMarkets;
          console.log(`⚠️ Using fallback: ${perpMarkets.length} unfiltered PERP markets`);
          this.prefetchedData.markets = perpMarkets;
          
          // Continue with the rest of the logic
          await dynamicMarketService.discoverAllMarkets(
            this.driftService?.getDriftClient() || null, 
            perpMarkets
          );
          
          const symbols = perpMarkets.map(m => m.base_currency);
          const uniqueSymbols = [...new Set(symbols)];
          
          const imagePrefetchPromise = enhancedImageCache.prefetchAllMarkets(uniqueSymbols)
            .then(results => {
              const successful = results.filter(r => r.success).length;
              console.log(`🖼️ Fallback prefetch completed: ${successful}/${uniqueSymbols.length} images cached`);
            })
            .catch(error => console.warn('⚠️ Fallback image prefetch failed:', error));
          
          // Set minimal data for fallback
          this.prefetchedData.tokenAddresses = {};
          this.prefetchedData.tokenImages = {};
          
          console.log(`⚠️ Fallback markets data prefetched (${perpMarkets.length} markets)`);
          
        } catch (fallbackError) {
          console.error('❌ Fallback also failed:', fallbackError);
          throw fallbackError;
        }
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

  private async prefetchUserInviteCodes(walletAddress: string): Promise<void> {
    try {
      console.log('🎁 Prefetching user invite codes...');
      
      // Add delay to spread out network requests (lowest priority)
      await new Promise(resolve => setTimeout(resolve, 1200));
      
      // Import FinalAuthApiService dynamically to avoid circular dependencies
      const { FinalAuthApiService } = await import('@/shared/services/finalAuthApiService');
      
      const response = await FinalAuthApiService.get('/api/invite/get-user-codes');
      
      if (response.data.success) {
        this.prefetchedData.userInviteCodes = response.data.data.codes;
        console.log(`✅ User invite codes prefetched: ${response.data.data.codes.length} codes`);
      } else {
        console.warn('⚠️ Failed to prefetch invite codes:', response.data.error);
      }
    } catch (error) {
      console.error('❌ Failed to prefetch user invite codes:', error);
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