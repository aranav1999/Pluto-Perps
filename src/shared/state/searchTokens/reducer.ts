import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { BIRDEYE_API_KEY } from '@env';
import { searchTokens as apiSearchTokens, searchTokensJupiterUltra, TokenSearchParams } from '@/modules/data-module/services/tokenService';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';

// Token type for trending tokens (simplified from BirdEye API)
export interface TrendingToken {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  logoURI?: string;
  price: number;
  priceChange24h?: number;
  rank?: number;
  liquidity?: number;
  volume24hUSD?: number;
  volume24hChangePercent?: number;
  fdv?: number;
  marketcap?: number;
}

export interface SearchTokensState {
  // Trending tokens from BirdEye API
  trendingTokens: TrendingToken[];
  trendingLoading: boolean;
  trendingError: string | null;
  
  // Search results from API
  searchResults: TokenInfo[];
  searchLoading: boolean;
  searchError: string | null;
  searchQuery: string;
  
  // Combined filtered results (trending + search)
  filteredTokens: (TrendingToken | TokenInfo)[];
  
  // Search state
  isSearchingApi: boolean; // True when searching via API
  hasSearched: boolean; // True when user has started searching
  
  // WebSocket state
  webSocketStatus: 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'stale';
  isUsingWebSocket: boolean;
  connectionRetryCount: number;
  lastWebSocketUpdate: number | null;
}

const initialState: SearchTokensState = {
  trendingTokens: [],
  trendingLoading: false,
  trendingError: null,
  
  searchResults: [],
  searchLoading: false,
  searchError: null,
  searchQuery: '',
  
  filteredTokens: [],
  isSearchingApi: false,
  hasSearched: false,
  
  // WebSocket state
  webSocketStatus: 'disconnected',
  isUsingWebSocket: false,
  connectionRetryCount: 0,
  lastWebSocketUpdate: null,
};

// Async thunk for fetching trending tokens
export const fetchTrendingTokens = createAsyncThunk(
  'searchTokens/fetchTrending',
  async (_, { rejectWithValue }) => {
    try {
      if (!BIRDEYE_API_KEY) {
        throw new Error('BIRDEYE_API_KEY not configured');
      }
      
      const response = await fetch(
        'https://public-api.birdeye.so/defi/token_trending?sort_by=rank&sort_type=asc&offset=0&limit=20',
        {
          method: 'GET',
          headers: {
            'accept': 'application/json',
            'x-chain': 'solana',
            'X-API-KEY': BIRDEYE_API_KEY,
            'Content-Type': 'application/json',
          },
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`API Error: ${response.status} ${response.statusText} - ${errorText}`);
      }

      const data = await response.json();
      
      if (data.success && data.data?.tokens) {
        const formattedTokens: TrendingToken[] = data.data.tokens.map((token: any) => ({
          address: token.address,
          name: token.name,
          symbol: token.symbol,
          decimals: token.decimals,
          logoURI: token.logoURI,
          price: token.price,
          priceChange24h: token.price24hChangePercent,
          rank: token.rank,
          liquidity: token.liquidity,
          volume24hUSD: token.volume24hUSD,
          volume24hChangePercent: token.volume24hChangePercent,
          fdv: token.fdv,
          marketcap: token.marketcap,
        }));
        
        return formattedTokens;
      } else {
        throw new Error('Invalid API response format');
      }
    } catch (error: any) {
      return rejectWithValue(error.message || 'Failed to fetch trending tokens');
    }
  }
);

// Async thunk for searching tokens via API
export const searchTokensApi = createAsyncThunk(
  'searchTokens/searchApi',
  async (query: string, { rejectWithValue }) => {
    try {
      if (!query.trim()) {
        return [];
      }
      
      const params: TokenSearchParams = {
        keyword: query,
        sort_by: 'volume_24h_usd',
        sort_type: 'desc',
        offset: 0,
        limit: 20
      };
      
      const result = await apiSearchTokens(params);
      
      // Filter out tokens with invalid properties
      const validTokens = result.filter(token => 
        token && 
        token.address && 
        token.symbol !== null && token.symbol !== undefined &&
        token.name !== null && token.name !== undefined &&
        token.decimals !== null && token.decimals !== undefined
      );
      
      return validTokens;
    } catch (error: any) {
      return rejectWithValue(error.message || 'Failed to search tokens');
    }
  }
);

// Async thunk for searching tokens via Jupiter Ultra API (fallback)
export const searchTokensJupiterUltraApi = createAsyncThunk(
  'searchTokens/searchJupiterUltraApi',
  async (query: string, { rejectWithValue }) => {
    try {
      if (!query.trim()) {
        return [];
      }
      
      console.log('🔍 Searching with Jupiter Ultra API as fallback for query:', query);
      const result = await searchTokensJupiterUltra(query);
      
      // Filter out tokens with invalid properties
      const validTokens = result.filter(token => 
        token && 
        token.address && 
        token.symbol !== null && token.symbol !== undefined &&
        token.name !== null && token.name !== undefined &&
        token.decimals !== null && token.decimals !== undefined
      );
      
      console.log('🔍 Jupiter Ultra API returned', validTokens.length, 'valid tokens');
      return validTokens;
    } catch (error: any) {
      return rejectWithValue(error.message || 'Failed to search tokens via Jupiter Ultra');
    }
  }
);

const searchTokensSlice = createSlice({
  name: 'searchTokens',
  initialState,
  reducers: {
    setSearchQuery: (state, action: PayloadAction<string>) => {
      state.searchQuery = action.payload;
      state.hasSearched = action.payload.trim().length > 0;
      
      // Filter trending tokens locally first
      if (action.payload.trim() === '') {
        state.filteredTokens = state.trendingTokens;
        state.isSearchingApi = false;
      } else {
        const query = action.payload.toLowerCase();
        const filtered = state.trendingTokens.filter(token =>
          token.name.toLowerCase().includes(query) ||
          token.symbol.toLowerCase().includes(query)
        );
        
        state.filteredTokens = filtered;
        
        // If no local results found, we'll trigger API search
        state.isSearchingApi = filtered.length === 0;
      }
    },
    
    clearSearch: (state) => {
      state.searchQuery = '';
      state.hasSearched = false;
      state.isSearchingApi = false;
      state.searchResults = [];
      state.searchError = null;
      state.filteredTokens = state.trendingTokens;
    },
    
    resetSearchState: (state) => {
      state.searchResults = [];
      state.searchLoading = false;
      state.searchError = null;
      state.searchQuery = '';
      state.filteredTokens = state.trendingTokens;
      state.isSearchingApi = false;
      state.hasSearched = false;
    },
    
    // WebSocket actions
    setWebSocketStatus: (state, action: PayloadAction<'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'stale'>) => {
      state.webSocketStatus = action.payload;
      
      // Update retry count
      if (action.payload === 'reconnecting') {
        state.connectionRetryCount += 1;
      } else if (action.payload === 'connected') {
        state.connectionRetryCount = 0;
      }
    },
    
    setIsUsingWebSocket: (state, action: PayloadAction<boolean>) => {
      state.isUsingWebSocket = action.payload;
    },
    
    updateTrendingTokensFromWebSocket: (state, action: PayloadAction<TrendingToken[]>) => {
      state.trendingTokens = action.payload;
      state.lastWebSocketUpdate = Date.now();
      
      // Update filtered tokens if no search query
      if (!state.hasSearched) {
        state.filteredTokens = action.payload;
      } else {
        // Re-apply local search filter with new data
        const query = state.searchQuery.toLowerCase();
        const filtered = action.payload.filter(token =>
          token.name.toLowerCase().includes(query) ||
          token.symbol.toLowerCase().includes(query)
        );
        
        // Only update filtered tokens if we're not currently searching API
        if (!state.isSearchingApi) {
          state.filteredTokens = filtered;
        }
      }
    },
    
    // Merge per-token updates (from token details WS) into trending tokens
    mergeTokenDetailsFromWebSocket: (
      state,
      action: PayloadAction<{ address: string; liquidity?: number; marketcap?: number; price?: number }>
    ) => {
      const { address, liquidity, marketcap, price } = action.payload;
      const updateArray = (arr: (TrendingToken | TokenInfo)[]) =>
        arr.map((token) => {
          // Only update items that have an address and match
          // Works for both TrendingToken and TokenInfo where applicable
          // eslint-disable-next-line @typescript-eslint/ban-ts-comment
          // @ts-ignore
          if (token && 'address' in token && token.address === address) {
            const updated: any = { ...token };
            if (typeof liquidity === 'number') updated.liquidity = liquidity;
            if (typeof marketcap === 'number') updated.marketcap = marketcap;
            if (typeof price === 'number') updated.price = price;
            return updated;
          }
          return token;
        });

      state.trendingTokens = updateArray(state.trendingTokens) as TrendingToken[];
      state.filteredTokens = updateArray(state.filteredTokens);
    },
    
    clearWebSocketState: (state) => {
      state.webSocketStatus = 'disconnected';
      state.isUsingWebSocket = false;
      state.connectionRetryCount = 0;
      state.lastWebSocketUpdate = null;
    },
  },
  extraReducers: (builder) => {
    // Trending tokens
    builder
      .addCase(fetchTrendingTokens.pending, (state) => {
        state.trendingLoading = true;
        state.trendingError = null;
      })
      .addCase(fetchTrendingTokens.fulfilled, (state, action) => {
        state.trendingLoading = false;
        state.trendingTokens = action.payload;
        // If no search query, show trending tokens
        if (!state.hasSearched) {
          state.filteredTokens = action.payload;
        }
      })
      .addCase(fetchTrendingTokens.rejected, (state, action) => {
        state.trendingLoading = false;
        state.trendingError = action.payload as string;
      })
      
      // API search
      .addCase(searchTokensApi.pending, (state) => {
        state.searchLoading = true;
        state.searchError = null;
      })
      .addCase(searchTokensApi.fulfilled, (state, action) => {
        state.searchLoading = false;
        state.searchResults = action.payload;
        
        // Update filtered tokens with search results
        if (state.isSearchingApi) {
          state.filteredTokens = action.payload;
        }
      })
      .addCase(searchTokensApi.rejected, (state, action) => {
        state.searchLoading = false;
        state.searchError = action.payload as string;
        
        // Keep local filtered results if API search fails
        if (state.isSearchingApi) {
          state.filteredTokens = [];
        }
      })
      
      // Jupiter Ultra API search (fallback)
      .addCase(searchTokensJupiterUltraApi.pending, (state) => {
        state.searchLoading = true;
        state.searchError = null;
      })
      .addCase(searchTokensJupiterUltraApi.fulfilled, (state, action) => {
        state.searchLoading = false;
        state.searchResults = action.payload;
        
        // Update filtered tokens with Jupiter Ultra search results
        if (state.isSearchingApi) {
          state.filteredTokens = action.payload;
        }
      })
      .addCase(searchTokensJupiterUltraApi.rejected, (state, action) => {
        state.searchLoading = false;
        state.searchError = action.payload as string;
        
        // Keep local filtered results if Jupiter Ultra search fails
        if (state.isSearchingApi) {
          state.filteredTokens = [];
        }
      });
  },
});

export const { 
  setSearchQuery, 
  clearSearch, 
  resetSearchState,
  setWebSocketStatus,
  setIsUsingWebSocket,
  updateTrendingTokensFromWebSocket,
  mergeTokenDetailsFromWebSocket,
  clearWebSocketState
} = searchTokensSlice.actions;
export default searchTokensSlice.reducer; 