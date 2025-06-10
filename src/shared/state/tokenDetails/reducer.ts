import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { fetchUserAssets } from '@/modules/data-module/utils/fetch';
import { fetchJupiterTokenData as fetchJupiterTokenDataApi } from '@/modules/data-module/utils/tokenUtils';
import { getTokenRiskReport, TokenRiskReport } from '@/shared/services/rugCheckService';

// SOL token mint address for special handling
const SOL_MINT = 'So11111111111111111111111111111111111111111';

// Types for token details
export interface TokenData {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI?: string;
  extensions?: {
    description?: string;
    website?: string;
    coingeckoId?: string;
  };
  tags?: string[];
}

export interface BirdeyeTokenData {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI?: string;
  balance: string;
  balanceInUSD: number;
  priceInUSD: number;
  change24h?: number;
  change24hPercent?: number;
}

export interface HeliusTokenData {
  token_info?: {
    balance: string;
    decimals: number;
    symbol: string;
    token_program?: string;
    price_info?: {
      price_per_token?: number;
      total_price?: number;
    };
  };
}

export interface CoingeckoData {
  timeframe: string;
  price: number;
  change24h: number;
  marketCap: number;
  fdv: number;
  liquidityScore: number;
  graphData: number[];
  timestamps: number[];
}

export interface BirdeyePriceHistoryData {
  prices: number[];
  timestamps: number[];
  timeframe: '1h' | '24h' | '7d' | '30d';
  currentPrice: number;
}

export interface TokenDetailsState {
  // Selected token
  selectedTokenMint: string | null;
  isDrawerVisible: boolean;
  
  // Cached token data - keyed by token mint
  tokenDataCache: Record<string, {
    birdeyeData: BirdeyeTokenData | null; // Primary data source
    birdeyePriceHistory: BirdeyePriceHistoryData | null; // Price history for charts
    jupiterData: TokenData | null;
    heliusData: HeliusTokenData | null;
    riskReport: TokenRiskReport | null;
    coingeckoData: CoingeckoData | null;
    lastFetched: number;
    priceHistoryLastFetched: number;
    error: string | null;
  }>;
  
  // Loading states
  loadingStates: Record<string, {
    birdeye: boolean;
    birdeyePriceHistory: boolean;
    jupiter: boolean;
    helius: boolean;
    risk: boolean;
    coingecko: boolean;
  }>;
  
  // Global error state
  globalError: string | null;
}

const initialState: TokenDetailsState = {
  selectedTokenMint: null,
  isDrawerVisible: false,
  tokenDataCache: {},
  loadingStates: {},
  globalError: null,
};

// Cache TTL in milliseconds (5 minutes)
const CACHE_TTL = 5 * 60 * 1000;

// Helper function to check if cache is valid
const isCacheValid = (lastFetched: number): boolean => {
  return Date.now() - lastFetched < CACHE_TTL;
};

// Helper function to initialize token cache entry
const initializeTokenCache = (tokenMint: string) => ({
  birdeyeData: null,
  birdeyePriceHistory: null,
  jupiterData: null,
  heliusData: null,
  riskReport: null,
  coingeckoData: null,
  lastFetched: 0,
  priceHistoryLastFetched: 0,
  error: null,
});

// Helper function to initialize loading states
const initializeLoadingStates = () => ({
  birdeye: false,
  birdeyePriceHistory: false,
  jupiter: false,
  helius: false,
  risk: false,
  coingecko: false,
});

// Helper function to safely initialize token cache while preserving existing data
const safeInitializeTokenCache = (state: any, tokenMint: string) => {
  if (!state.tokenDataCache[tokenMint]) {
    state.tokenDataCache[tokenMint] = initializeTokenCache(tokenMint);
  }
  // If cache exists, don't overwrite it - just ensure all required fields exist
  const cache = state.tokenDataCache[tokenMint];
  if (cache.birdeyeData === undefined) cache.birdeyeData = null;
  if (cache.birdeyePriceHistory === undefined) cache.birdeyePriceHistory = null;
  if (cache.jupiterData === undefined) cache.jupiterData = null;
  if (cache.heliusData === undefined) cache.heliusData = null;
  if (cache.riskReport === undefined) cache.riskReport = null;
  if (cache.coingeckoData === undefined) cache.coingeckoData = null;
  if (cache.lastFetched === undefined) cache.lastFetched = 0;
  if (cache.priceHistoryLastFetched === undefined) cache.priceHistoryLastFetched = 0;
  if (cache.error === undefined) cache.error = null;
};

// Helper function to validate token mint
const isValidTokenMint = (tokenMint: string): boolean => {
  if (!tokenMint || typeof tokenMint !== 'string') return false;
  // Basic validation - should be 32-44 characters (base58 encoded)
  return tokenMint.length >= 32 && tokenMint.length <= 44;
};

// Async thunk to fetch Birdeye token data from portfolio state
export const fetchBirdeyeTokenData = createAsyncThunk(
  'tokenDetails/fetchBirdeyeTokenData',
  async (tokenMint: string, { getState, rejectWithValue }) => {
    try {
      if (!isValidTokenMint(tokenMint)) {
        throw new Error('Invalid token mint address');
      }

      const state = getState() as any;
      const cached = state.tokenDetails.tokenDataCache[tokenMint];
      
      // Return cached data if valid
      if (cached?.birdeyeData && isCacheValid(cached.lastFetched)) {
        return { tokenMint, data: cached.birdeyeData, fromCache: true };
      }

      // Get Birdeye data from portfolio state
      const portfolioState = state.portfolio;
      const birdeyeToken = portfolioState.birdeyeData?.tokens?.find(
        (token: any) => token.address === tokenMint
      );

      if (birdeyeToken) {
        const processedData: BirdeyeTokenData = {
          address: birdeyeToken.address || tokenMint,
          symbol: birdeyeToken.symbol || 'UNKNOWN',
          name: birdeyeToken.name || birdeyeToken.symbol || 'Unknown Token',
          decimals: birdeyeToken.decimals || 9,
          logoURI: birdeyeToken.logoURI,
          balance: birdeyeToken.balance || '0',
          balanceInUSD: birdeyeToken.balanceInUSD || 0,
          priceInUSD: birdeyeToken.priceInUSD || 0,
          change24h: birdeyeToken.change24h,
          change24hPercent: birdeyeToken.change24hPercent,
        };
        
        return { tokenMint, data: processedData, fromCache: false };
      }

      return { tokenMint, data: null, fromCache: false };
    } catch (error: any) {
      return rejectWithValue({
        tokenMint,
        error: error.message || 'Failed to fetch Birdeye token data'
      });
    }
  }
);

// Async thunk to fetch Jupiter token data (with better error handling)
export const fetchJupiterTokenData = createAsyncThunk(
  'tokenDetails/fetchJupiterTokenData',
  async (tokenMint: string, { getState, rejectWithValue }) => {
    try {
      if (!isValidTokenMint(tokenMint)) {
        throw new Error('Invalid token mint address');
      }

      const state = getState() as any;
      const cached = state.tokenDetails.tokenDataCache[tokenMint];
      
      // Return cached data if valid
      if (cached?.jupiterData && isCacheValid(cached.lastFetched)) {
        return { tokenMint, data: cached.jupiterData, fromCache: true };
      }

      // Skip Jupiter for SOL token as it often fails
      if (tokenMint === SOL_MINT) {
        const solData: TokenData = {
          address: SOL_MINT,
          symbol: 'SOL',
          name: 'Solana',
          decimals: 9,
          logoURI: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111111/logo.png',
          extensions: {
            description: 'Solana is a high-performance blockchain platform designed for scalable applications.',
            website: 'https://solana.com',
            coingeckoId: 'solana',
          },
          tags: ['native', 'layer-1'],
        };
        return { tokenMint, data: solData, fromCache: false };
      }
      
      const data = await fetchJupiterTokenDataApi(tokenMint);
      if (!data) {
        throw new Error('Token data not found');
      }
      
      return { tokenMint, data, fromCache: false };
    } catch (error: any) {
      return rejectWithValue({
        tokenMint,
        error: error.message || 'Failed to fetch Jupiter token data'
      });
    }
  }
);

// Async thunk to fetch Helius token data
export const fetchHeliusTokenData = createAsyncThunk(
  'tokenDetails/fetchHeliusTokenData',
  async (tokenMint: string, { getState, rejectWithValue }) => {
    try {
      if (!isValidTokenMint(tokenMint)) {
        throw new Error('Invalid token mint address');
      }

      const state = getState() as any;
      const cached = state.tokenDetails.tokenDataCache[tokenMint];
      
      // Return cached data if valid
      if (cached?.heliusData && isCacheValid(cached.lastFetched)) {
        return { tokenMint, data: cached.heliusData, fromCache: true };
      }
      
      // Fetch from Helius with dummy wallet
      const dummyWallet = '11111111111111111111111111111111';
      const result = await fetchUserAssets(dummyWallet);
      const tokenInfo = result.items.find(
        (item: any) => item.id === tokenMint || item.mint === tokenMint,
      );
      
      return { tokenMint, data: tokenInfo || null, fromCache: false };
    } catch (error: any) {
      return rejectWithValue({
        tokenMint,
        error: error.message || 'Failed to fetch Helius token data'
      });
    }
  }
);

// Async thunk to fetch risk report (with validation)
export const fetchTokenRiskReport = createAsyncThunk(
  'tokenDetails/fetchTokenRiskReport',
  async (tokenMint: string, { getState, rejectWithValue }) => {
    try {
      if (!isValidTokenMint(tokenMint)) {
        console.log('[TokenRisk] Skipping risk check for invalid token mint:', tokenMint);
        return { tokenMint, data: null, fromCache: false };
      }

      // Skip risk check for SOL token
      if (tokenMint === SOL_MINT) {
        console.log('[TokenRisk] Skipping risk check for SOL token');
        return { tokenMint, data: null, fromCache: false };
      }

      const state = getState() as any;
      const cached = state.tokenDetails.tokenDataCache[tokenMint];
      
      // Return cached data if valid
      if (cached?.riskReport && isCacheValid(cached.lastFetched)) {
        return { tokenMint, data: cached.riskReport, fromCache: true };
      }
      
      const report = await getTokenRiskReport(tokenMint);
      return { tokenMint, data: report, fromCache: false };
    } catch (error: any) {
      console.log('[TokenRisk] Error fetching risk report:', error.message);
      // Don't fail the entire process for risk report errors
      return { tokenMint, data: null, fromCache: false };
    }
  }
);

// Async thunk to fetch Birdeye price history for LineGraph
export const fetchBirdeyePriceHistory = createAsyncThunk(
  'tokenDetails/fetchBirdeyePriceHistory',
  async ({ tokenMint, timeframe = '24h' }: { tokenMint: string; timeframe?: '1h' | '24h' | '7d' | '30d' }, { getState, rejectWithValue }) => {
    try {
      if (!isValidTokenMint(tokenMint)) {
        throw new Error('Invalid token mint address');
      }

      const state = getState() as any;
      const cached = state.tokenDetails.tokenDataCache[tokenMint];
      
      // Cache TTL for price history (increased to 15 minutes for API rate limiting)
      const priceHistoryTTL = 15 * 60 * 1000; // Unified 15-minute cache for all timeframes
      const isPriceHistoryCacheValid = cached?.priceHistoryLastFetched && 
        (Date.now() - cached.priceHistoryLastFetched < priceHistoryTTL);
      
      // Return cached data if valid
      if (cached?.birdeyePriceHistory && isPriceHistoryCacheValid && cached.birdeyePriceHistory.timeframe === timeframe) {
        console.log('📈 Returning cached price history for:', tokenMint);
        return { tokenMint, data: cached.birdeyePriceHistory, fromCache: true };
      }

      // Use hardcoded API key that was provided by user
      const BIRDEYE_API_KEY = '9084650ca8444af1b7ddf30c134e0bd5';

      // Map timeframe to Birdeye API parameters (using correct formats)
      let timeType = '15m'; // Default to 15-minute intervals for good granularity
      let timeFrom = Math.floor(Date.now() / 1000) - 24 * 60 * 60; // 24 hours ago by default
      
      switch (timeframe) {
        case '1h':
          timeType = '15m'; // Use 15-minute intervals for 1-hour data
          timeFrom = Math.floor(Date.now() / 1000) - 60 * 60; // 1 hour ago
          break;
        case '24h':
          timeType = '15m'; // Use 15-minute intervals for 24-hour data
          timeFrom = Math.floor(Date.now() / 1000) - 24 * 60 * 60; // 24 hours ago
          break;
        case '7d':
          timeType = '1H'; // Use 1-hour intervals for 7-day data
          timeFrom = Math.floor(Date.now() / 1000) - 7 * 24 * 60 * 60; // 7 days ago
          break;
        case '30d':
          timeType = '1D'; // Use 1-day intervals for 30-day data
          timeFrom = Math.floor(Date.now() / 1000) - 30 * 24 * 60 * 60; // 30 days ago
          break;
      }

      const url = `https://public-api.birdeye.so/defi/history_price?address=${tokenMint}&address_type=token&type=${timeType}&time_from=${timeFrom}&time_to=${Math.floor(Date.now() / 1000)}`;
      
      console.log('📈 Fetching Birdeye price history:', url);
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-API-KEY': BIRDEYE_API_KEY,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('📈 Birdeye price history error:', errorText);
        
        // Special handling for rate limit errors
        if (response.status === 429) {
          console.error('🚫 Birdeye API rate limit exceeded. Backing off...');
          // Set a temporary cache entry to prevent immediate retries
          const backoffData: BirdeyePriceHistoryData = {
            prices: [],
            timestamps: [],
            timeframe,
            currentPrice: 0,
          };
          // Return empty data but mark as successful to prevent retry loops
          return { tokenMint, data: backoffData, fromCache: false };
        }
        
        throw new Error(`Birdeye API error: ${response.status}`);
      }

      const data = await response.json();
      
      if (data.success === false) {
        throw new Error(`Birdeye API error: ${data.message || 'Unknown error'}`);
      }

      // Process the price history data
      const historyItems = data.data?.items || [];
      const prices: number[] = [];
      const timestamps: number[] = [];

      historyItems.forEach((item: any) => {
        if (item.value && item.unixTime) {
          prices.push(item.value);
          timestamps.push(item.unixTime * 1000); // Convert to milliseconds
        }
      });

      // Get current price from the most recent data point
      const currentPrice = prices.length > 0 ? prices[prices.length - 1] : 0;

      const processedData: BirdeyePriceHistoryData = {
        prices,
        timestamps,
        timeframe,
        currentPrice,
      };

      console.log('📈 Processed Birdeye price history:', processedData.prices.length, 'data points');

      return { tokenMint, data: processedData, fromCache: false };
    } catch (error: any) {
      console.error('📈 Birdeye price history fetch error:', error.message);
      return rejectWithValue({
        tokenMint,
        error: error.message || 'Failed to fetch price history'
      });
    }
  }
);

// Async thunk to fetch all token details (prioritizing Birdeye)
export const fetchAllTokenDetails = createAsyncThunk(
  'tokenDetails/fetchAllTokenDetails',
  async (tokenMint: string, { dispatch, getState }) => {
    if (!isValidTokenMint(tokenMint)) {
      throw new Error('Invalid token mint address');
    }

    const state = getState() as any;
    const cached = state.tokenDetails.tokenDataCache[tokenMint];
    
    // Check if we have recent cached data
    const hasValidCache = cached && isCacheValid(cached.lastFetched);
    
    if (!hasValidCache) {
      // Fetch all data in parallel for better performance
      // Prioritize Birdeye data as requested
      const promises = [
        dispatch(fetchBirdeyeTokenData(tokenMint)),
        dispatch(fetchJupiterTokenData(tokenMint)),
        dispatch(fetchHeliusTokenData(tokenMint)),
        dispatch(fetchTokenRiskReport(tokenMint)),
      ];
      
      await Promise.allSettled(promises);
    }
    
    return tokenMint;
  }
);

const tokenDetailsSlice = createSlice({
  name: 'tokenDetails',
  initialState,
  reducers: {
    openTokenDetails: (state, action: PayloadAction<string>) => {
      state.selectedTokenMint = action.payload;
      state.isDrawerVisible = true;
      state.globalError = null;
      
      // Initialize loading states if not exists
      if (!state.loadingStates[action.payload]) {
        state.loadingStates[action.payload] = initializeLoadingStates();
      }
    },
    
    closeTokenDetails: (state) => {
      state.isDrawerVisible = false;
      // Don't clear selectedTokenMint to maintain data for quick reopening
    },
    
    clearSelectedToken: (state) => {
      state.selectedTokenMint = null;
      state.isDrawerVisible = false;
      state.globalError = null;
    },
    
    clearTokenCache: (state, action: PayloadAction<string>) => {
      delete state.tokenDataCache[action.payload];
      delete state.loadingStates[action.payload];
    },
    
    clearAllCache: (state) => {
      state.tokenDataCache = {};
      state.loadingStates = {};
    },
    
    setGlobalError: (state, action: PayloadAction<string | null>) => {
      state.globalError = action.payload;
    },
  },
  extraReducers: (builder) => {
    // Birdeye token data
    builder
      .addCase(fetchBirdeyeTokenData.pending, (state, action) => {
        const tokenMint = action.meta.arg;
        if (!state.loadingStates[tokenMint]) {
          state.loadingStates[tokenMint] = initializeLoadingStates();
        }
        state.loadingStates[tokenMint].birdeye = true;
      })
      .addCase(fetchBirdeyeTokenData.fulfilled, (state, action) => {
        const { tokenMint, data, fromCache } = action.payload;
        
        safeInitializeTokenCache(state, tokenMint);
        
        state.tokenDataCache[tokenMint].birdeyeData = data;
        if (!fromCache) {
          state.tokenDataCache[tokenMint].lastFetched = Date.now();
        }
        state.loadingStates[tokenMint].birdeye = false;
      })
      .addCase(fetchBirdeyeTokenData.rejected, (state, action) => {
        const { tokenMint, error } = action.payload as any;
        
        safeInitializeTokenCache(state, tokenMint);
        
        state.tokenDataCache[tokenMint].error = error;
        state.loadingStates[tokenMint].birdeye = false;
      });

    // Jupiter token data
    builder
      .addCase(fetchJupiterTokenData.pending, (state, action) => {
        const tokenMint = action.meta.arg;
        if (!state.loadingStates[tokenMint]) {
          state.loadingStates[tokenMint] = initializeLoadingStates();
        }
        state.loadingStates[tokenMint].jupiter = true;
      })
      .addCase(fetchJupiterTokenData.fulfilled, (state, action) => {
        const { tokenMint, data, fromCache } = action.payload;
        
        safeInitializeTokenCache(state, tokenMint);
        
        state.tokenDataCache[tokenMint].jupiterData = data;
        if (!fromCache) {
          state.tokenDataCache[tokenMint].lastFetched = Date.now();
        }
        state.tokenDataCache[tokenMint].error = null;
        state.loadingStates[tokenMint].jupiter = false;
      })
      .addCase(fetchJupiterTokenData.rejected, (state, action) => {
        const { tokenMint, error } = action.payload as any;
        
        safeInitializeTokenCache(state, tokenMint);
        
        state.tokenDataCache[tokenMint].error = error;
        state.loadingStates[tokenMint].jupiter = false;
      });

    // Helius token data
    builder
      .addCase(fetchHeliusTokenData.pending, (state, action) => {
        const tokenMint = action.meta.arg;
        if (!state.loadingStates[tokenMint]) {
          state.loadingStates[tokenMint] = initializeLoadingStates();
        }
        state.loadingStates[tokenMint].helius = true;
      })
      .addCase(fetchHeliusTokenData.fulfilled, (state, action) => {
        const { tokenMint, data, fromCache } = action.payload;
        
        safeInitializeTokenCache(state, tokenMint);
        
        state.tokenDataCache[tokenMint].heliusData = data;
        if (!fromCache) {
          state.tokenDataCache[tokenMint].lastFetched = Date.now();
        }
        state.loadingStates[tokenMint].helius = false;
      })
      .addCase(fetchHeliusTokenData.rejected, (state, action) => {
        const { tokenMint, error } = action.payload as any;
        
        safeInitializeTokenCache(state, tokenMint);
        
        state.tokenDataCache[tokenMint].error = error;
        state.loadingStates[tokenMint].helius = false;
      });

    // Risk report
    builder
      .addCase(fetchTokenRiskReport.pending, (state, action) => {
        const tokenMint = action.meta.arg;
        if (!state.loadingStates[tokenMint]) {
          state.loadingStates[tokenMint] = initializeLoadingStates();
        }
        state.loadingStates[tokenMint].risk = true;
      })
      .addCase(fetchTokenRiskReport.fulfilled, (state, action) => {
        const { tokenMint, data, fromCache } = action.payload;
        
        safeInitializeTokenCache(state, tokenMint);
        
        state.tokenDataCache[tokenMint].riskReport = data;
        if (!fromCache) {
          state.tokenDataCache[tokenMint].lastFetched = Date.now();
        }
        state.loadingStates[tokenMint].risk = false;
      })
      .addCase(fetchTokenRiskReport.rejected, (state, action) => {
        const { tokenMint } = action.payload as any;
        
        safeInitializeTokenCache(state, tokenMint);
        
        // Don't set error for risk reports as they're optional
        state.loadingStates[tokenMint].risk = false;
      });

    // Birdeye price history
    builder
      .addCase(fetchBirdeyePriceHistory.pending, (state, action) => {
        const { tokenMint } = action.meta.arg;
        if (!state.loadingStates[tokenMint]) {
          state.loadingStates[tokenMint] = initializeLoadingStates();
        }
        state.loadingStates[tokenMint].birdeyePriceHistory = true;
      })
      .addCase(fetchBirdeyePriceHistory.fulfilled, (state, action) => {
        const { tokenMint, data, fromCache } = action.payload;
        
        safeInitializeTokenCache(state, tokenMint);
        
        state.tokenDataCache[tokenMint].birdeyePriceHistory = data;
        if (!fromCache) {
          state.tokenDataCache[tokenMint].priceHistoryLastFetched = Date.now();
        }
        state.loadingStates[tokenMint].birdeyePriceHistory = false;
      })
      .addCase(fetchBirdeyePriceHistory.rejected, (state, action) => {
        const { tokenMint, error } = action.payload as any;
        
        safeInitializeTokenCache(state, tokenMint);
        
        // Log error but don't fail the entire process for price history
        console.warn('Failed to fetch price history for', tokenMint, ':', error);
        state.loadingStates[tokenMint].birdeyePriceHistory = false;
      });

    // All token details
    builder
      .addCase(fetchAllTokenDetails.fulfilled, (state, action) => {
        // This action doesn't need specific handling as individual thunks handle their own state
      });
  },
});

export const {
  openTokenDetails,
  closeTokenDetails,
  clearSelectedToken,
  clearTokenCache,
  clearAllCache,
  setGlobalError,
} = tokenDetailsSlice.actions;

export default tokenDetailsSlice.reducer; 