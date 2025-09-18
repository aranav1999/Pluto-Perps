import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { BIRDEYE_API_KEY } from '@env';
import { searchTokens as apiSearchTokens, searchTokensJupiterUltra, TokenSearchParams } from '@/modules/data-module/services/tokenService';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { DataSource, DATA_SOURCE_PRIORITY, shouldReplaceData } from '@/shared/types/dataSource';

// Enhanced TrendingToken with data source tracking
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
  // NEW: Data source tracking
  dataSource?: DataSource;
  lastUpdated?: number;
  dataQuality?: 'realtime' | 'recent' | 'stale';
}

// Using shared data source priority levels from @/shared/types/dataSource

export interface SearchTokensState {
  // Trending tokens from multiple sources
  trendingTokens: TrendingToken[];
  trendingLoading: boolean;
  trendingError: string | null;
  
  // Typing state to prevent WebSocket interference
  isTyping: boolean;
  
  // NEW: Data source tracking
  trendingDataSource: DataSource | null;
  trendingLastUpdate: number | null;
  
  // Search results from API
  searchResults: TokenInfo[];
  searchLoading: boolean;
  searchError: string | null;
  searchQuery: string;
  
  // Combined filtered results (trending + search)
  filteredTokens: (TrendingToken | TokenInfo)[];
  
  // Search state
  isSearchingApi: boolean;
  hasSearched: boolean;
  
  // Enhanced WebSocket state
  webSocketStatus: 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'stale';
  isUsingWebSocket: boolean;
  connectionRetryCount: number;
  lastWebSocketUpdate: number | null;
  webSocketHealthy: boolean;
  
  // NEW: Fallback mechanism state
  fallbackInProgress: boolean;
  fallbackReason: string | null;
  lastApiAttempt: number | null;
  
  // NEW: Cache management
  cachedTrendingTokens: TrendingToken[];
  cacheLastUpdate: number | null;
  cacheValid: boolean;
}

const initialState: SearchTokensState = {
  trendingTokens: [],
  trendingLoading: false,
  trendingError: null,
  isTyping: false,
  trendingDataSource: null,
  trendingLastUpdate: null,
  
  searchResults: [],
  searchLoading: false,
  searchError: null,
  searchQuery: '',
  
  filteredTokens: [],
  
  isSearchingApi: false,
  hasSearched: false,
  
  webSocketStatus: 'disconnected',
  isUsingWebSocket: false,
  connectionRetryCount: 0,
  lastWebSocketUpdate: null,
  webSocketHealthy: false,
  
  fallbackInProgress: false,
  fallbackReason: null,
  lastApiAttempt: null,
  
  cachedTrendingTokens: [],
  cacheLastUpdate: null,
  cacheValid: false,
};

// Using shared shouldReplaceData function from @/shared/types/dataSource

// Enhanced async thunk for fetching trending tokens with proper priority
export const fetchTrendingTokens = createAsyncThunk(
  'searchTokens/fetchTrending',
  async (params: { source?: DataSource; forceUpdate?: boolean } = {}, { getState, rejectWithValue }) => {
    const { source = 'api', forceUpdate = false } = params;
    const state = getState() as any;
    const currentState = state.searchTokens;
    
    const now = Date.now();
    
    // Check if we should skip this request based on data priority
    if (!forceUpdate && !shouldReplaceData(
      currentState.trendingDataSource,
      source,
      currentState.trendingLastUpdate,
      now
    )) {
      console.log(`⏭️ Skipping ${source} trending tokens fetch - higher priority data exists`);
      return { tokens: currentState.trendingTokens, source, timestamp: now, skipped: true };
    }
    try {
      console.log(`🔄 Fetching trending tokens from ${source}...`);
      
      if (source === 'cache') {
        // Return cached data if valid
        if (currentState.cacheValid && currentState.cachedTrendingTokens.length > 0) {
          return {
            tokens: currentState.cachedTrendingTokens,
            source: 'cache' as const,
            timestamp: currentState.cacheLastUpdate || now
          };
        } else {
          throw new Error('No valid cache available');
        }
      }
      
      if (!BIRDEYE_API_KEY) {
        throw new Error('BIRDEYE_API_KEY not configured');
      }
      
      // Fetch from BirdEye API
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
        // ✅ DEBUG: Log first token to understand Birdeye API structure
        if (data.data.tokens.length > 0) {
          console.log('🔍 Birdeye API token structure (first token):', {
            symbol: data.data.tokens[0].symbol,
            price: data.data.tokens[0].price,
            available_fields: Object.keys(data.data.tokens[0]),
            priceChange_fields: {
              price24hChangePercent: data.data.tokens[0].price24hChangePercent,
              priceChange24h: data.data.tokens[0].priceChange24h,
              change24h: data.data.tokens[0].change24h,
              price_change_24h: data.data.tokens[0].price_change_24h,
            }
          });
        }
        
        const tokens: TrendingToken[] = data.data.tokens.map((token: any, index: number) => ({
          address: token.address,
          name: token.name || 'Unknown Token',
          symbol: token.symbol || '???',
          decimals: token.decimals || 9,
          logoURI: token.logoURI,
          price: token.price || 0,
          // ✅ FIX: Ensure priceChange24h is properly mapped from multiple possible fields
          priceChange24h: token.price24hChangePercent ?? token.priceChange24h ?? token.change24h ?? token.price_change_24h ?? 0,
          rank: index + 1,
          liquidity: token.liquidity || 0,
          volume24hUSD: token.volume24hUSD || 0,
          volume24hChangePercent: token.volume24hChangePercent || 0,
          fdv: token.fdv || 0,
          marketcap: token.marketcap || 0,
          dataSource: source,
          lastUpdated: now,
          dataQuality: source === 'websocket' ? 'realtime' : 'recent',
        }));

        return { tokens, source, timestamp: now };
      } else {
        throw new Error('Invalid API response format');
      }
    } catch (error: any) {
      console.error(`❌ Failed to fetch trending tokens from ${source}:`, error);
      return rejectWithValue({
        message: error.message || `Failed to fetch from ${source}`,
        source,
        timestamp: now
      });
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
      const newQuery = action.payload;
      
      // Prevent unnecessary updates if query hasn't changed
      if (state.searchQuery === newQuery) {
        return;
      }
      
      state.searchQuery = newQuery;
      state.hasSearched = newQuery.trim().length > 0;
      state.isTyping = true; // Mark as typing when search query changes
      
      // Filter trending tokens locally first
      if (newQuery.trim() === '') {
        state.filteredTokens = state.trendingTokens;
        state.isSearchingApi = false;
        state.isTyping = false; // Not typing when clearing
      } else {
        const query = newQuery.toLowerCase();
        const filtered = state.trendingTokens.filter(token =>
          token.name.toLowerCase().includes(query) ||
          token.symbol.toLowerCase().includes(query)
        );
        
        state.filteredTokens = filtered;
        
        // If no local results found, we'll trigger API search
        state.isSearchingApi = filtered.length === 0;
      }
    },
    
    setTypingState: (state, action: PayloadAction<boolean>) => {
      state.isTyping = action.payload;
    },
    
    clearSearch: (state) => {
      state.searchQuery = '';
      state.hasSearched = false;
      state.isTyping = false;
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
    
    // Enhanced WebSocket status management
    setWebSocketStatus: (state, action: PayloadAction<typeof state.webSocketStatus>) => {
      const oldStatus = state.webSocketStatus;
      state.webSocketStatus = action.payload;
      
      // Update health status
      state.webSocketHealthy = action.payload === 'connected';
      
      // Reset retry count on successful connection
      if (action.payload === 'connected') {
        state.connectionRetryCount = 0;
        state.fallbackInProgress = false;
        state.fallbackReason = null;
      }
      
      // Increment retry count on failed connections
      if (action.payload === 'failed' || action.payload === 'stale') {
        state.connectionRetryCount += 1;
      }
      
      console.log(`🔌 WebSocket status: ${oldStatus} → ${action.payload}`);
    },

    setIsUsingWebSocket: (state, action: PayloadAction<boolean>) => {
      state.isUsingWebSocket = action.payload;
      
      if (!action.payload) {
        // If WebSocket is disabled, mark as unhealthy
        state.webSocketHealthy = false;
      }
    },

    // NEW: Initiate fallback mechanism
    initiateFallback: (state, action: PayloadAction<{ reason: string }>) => {
      state.fallbackInProgress = true;
      state.fallbackReason = action.payload.reason;
      state.webSocketHealthy = false;
      
      console.log(`🔄 Initiating fallback to API: ${action.payload.reason}`);
    },

    // NEW: Clear fallback state
    clearFallback: (state) => {
      state.fallbackInProgress = false;
      state.fallbackReason = null;
    },

    // NEW: Cache management
    invalidateCache: (state) => {
      state.cacheValid = false;
      state.cachedTrendingTokens = [];
      state.cacheLastUpdate = null;
    },

    updateCache: (state, action: PayloadAction<TrendingToken[]>) => {
      state.cachedTrendingTokens = action.payload;
      state.cacheLastUpdate = Date.now();
      state.cacheValid = true;
    },
    
    // ✅ IMPROVED: WebSocket enhances trending data intelligently
    updateTrendingTokensFromWebSocket: (state, action: PayloadAction<TrendingToken[]>) => {
      const now = Date.now();
      console.log('🔄 Redux: WebSocket updating trending data with', action.payload.length, 'tokens');
      
      // ✅ FIX: Accept WebSocket data even without Birdeye baseline to prevent blocking
      if (state.trendingTokens.length === 0) {
        console.log('📦 Using WebSocket data as initial trending tokens');
        // Use WebSocket data as initial data if no Birdeye data yet
        const wsTokens = action.payload.map(token => ({
          ...token,
          dataSource: 'websocket' as const,
          lastUpdated: now,
          dataQuality: 'realtime' as const,
        }));
        
        state.trendingTokens = wsTokens;
        state.lastWebSocketUpdate = now;
        state.webSocketHealthy = true;
        state.trendingDataSource = 'websocket';
        state.trendingLastUpdate = now;
        
        // Update filtered tokens if no search query
        if (!state.hasSearched) {
          state.filteredTokens = wsTokens;
        }
        
        console.log(`✅ Set ${wsTokens.length} WebSocket tokens as initial trending data`);
        return;
      }
      
      // ✅ ENHANCED: Merge WebSocket updates with existing data (Birdeye or WebSocket)
      const enhancedTokens = state.trendingTokens.map(existingToken => {
        const wsUpdate = action.payload.find(wsToken => wsToken.address === existingToken.address);
        
        if (wsUpdate) {
          // ✅ CRITICAL: Use WebSocket data for price updates while preserving metadata
          return {
            ...existingToken, // Keep existing metadata (name, rank, etc.)
            // Update with fresh WebSocket real-time data
            price: typeof wsUpdate.price === 'number' ? wsUpdate.price : existingToken.price,
            priceChange24h: typeof wsUpdate.priceChange24h === 'number' ? wsUpdate.priceChange24h : existingToken.priceChange24h,
            liquidity: typeof wsUpdate.liquidity === 'number' ? wsUpdate.liquidity : existingToken.liquidity,
            marketcap: typeof wsUpdate.marketcap === 'number' ? wsUpdate.marketcap : existingToken.marketcap,
            volume24hUSD: typeof wsUpdate.volume24hUSD === 'number' ? wsUpdate.volume24hUSD : existingToken.volume24hUSD,
            // Mark as enhanced with WebSocket
            dataSource: 'websocket' as const,
            lastUpdated: now,
            dataQuality: 'realtime' as const,
          };
        }
        
        return existingToken; // Keep unchanged if no WebSocket update
      });
      
      // ✅ FIX: Add new tokens from WebSocket that aren't in existing list
      const existingAddresses = new Set(state.trendingTokens.map(token => token.address));
      const newWebSocketTokens = action.payload
        .filter(wsToken => !existingAddresses.has(wsToken.address))
        .map(token => ({
          ...token,
          dataSource: 'websocket' as const,
          lastUpdated: now,
          dataQuality: 'realtime' as const,
        }));
      
      const finalTokens = [...enhancedTokens, ...newWebSocketTokens];
      
      state.trendingTokens = finalTokens;
      state.lastWebSocketUpdate = now;
      state.webSocketHealthy = true;
      state.trendingDataSource = 'websocket'; // Mark as WebSocket enhanced
      state.trendingLastUpdate = now;
      
      // Update filtered tokens if no search query OR user is not actively typing
      if (!state.hasSearched) {
        state.filteredTokens = finalTokens;
      } else if (!state.isTyping) {
        // Only re-apply search filter when user is not typing to prevent interference
        const query = state.searchQuery.toLowerCase();
        const filtered = finalTokens.filter(token =>
          token.name.toLowerCase().includes(query) ||
          token.symbol.toLowerCase().includes(query)
        );
        
        if (!state.isSearchingApi) {
          state.filteredTokens = filtered;
        }
      }
      
      console.log(`✅ Enhanced ${enhancedTokens.length} trending tokens with WebSocket data`);
    },
    
    // Enhanced token details merge with priority checking
    mergeTokenDetailsFromWebSocket: (state, action: PayloadAction<{ 
      address: string; 
      updates: Partial<TrendingToken> 
    }>) => {
      const { address, updates } = action.payload;
      const now = Date.now();
      
      // Update trending tokens
      state.trendingTokens = state.trendingTokens.map(token => {
        if (token.address === address) {
          // Only update if current data is not more recent WebSocket data
          const shouldUpdate = !token.lastUpdated || 
            token.dataSource !== 'websocket' || 
            (now - token.lastUpdated) > 5000; // 5 seconds threshold
          
          if (shouldUpdate) {
            return {
              ...token,
              ...updates,
              lastUpdated: now,
              dataSource: 'websocket' as const,
              dataQuality: 'realtime' as const,
            };
          }
        }
        return token;
      });
      
      // Update filtered tokens
      state.filteredTokens = state.filteredTokens.map(token => {
        if ('address' in token && token.address === address) {
          const trendingToken = token as TrendingToken;
          const shouldUpdate = !trendingToken.lastUpdated || 
            trendingToken.dataSource !== 'websocket' || 
            (now - trendingToken.lastUpdated) > 5000;
          
          if (shouldUpdate) {
            return {
              ...trendingToken,
              ...updates,
              lastUpdated: now,
              dataSource: 'websocket' as const,
              dataQuality: 'realtime' as const,
            };
          }
        }
        return token;
      });
      
    },
    
    clearWebSocketState: (state) => {
      state.webSocketStatus = 'disconnected';
      state.isUsingWebSocket = false;
      state.connectionRetryCount = 0;
      state.lastWebSocketUpdate = null;
      state.webSocketHealthy = false;
      state.fallbackInProgress = false;
      state.fallbackReason = null;
    },
  },
  extraReducers: (builder) => {
    // Enhanced trending tokens fetch handling
    builder
      .addCase(fetchTrendingTokens.pending, (state, action) => {
        const source = action.meta.arg?.source || 'api';
        
        // Only show loading for API requests (WebSocket updates are silent)
        if (source === 'api') {
          state.trendingLoading = true;
          state.trendingError = null;
          state.lastApiAttempt = Date.now();
        }
      })
      .addCase(fetchTrendingTokens.fulfilled, (state, action) => {
        const { tokens, source, timestamp, skipped } = action.payload;
        
        if (skipped) {
          console.log(`⏭️ Skipped ${source} update due to priority`);
          return;
        }
        
        // ✅ FIX: Enhanced logic to handle WebSocket vs API data properly
        const canReplaceData = shouldReplaceData(state.trendingDataSource, source, state.trendingLastUpdate, timestamp);
        
        if (canReplaceData) {
          // ✅ SMART MERGE: If we already have WebSocket data, enhance API data rather than replace
          if (state.trendingDataSource === 'websocket' && source === 'api' && state.trendingTokens.length > 0) {
            console.log('🔄 Merging API metadata with existing WebSocket real-time data');
            
            // Create a map of existing WebSocket data for quick lookup
            const wsTokenMap = new Map(state.trendingTokens.map(token => [token.address, token]));
            
            // Enhance API tokens with WebSocket real-time data where available
            const enhancedTokens = tokens.map(apiToken => {
              const wsToken = wsTokenMap.get(apiToken.address);
              if (wsToken && wsToken.dataSource === 'websocket') {
                // Use WebSocket real-time data for prices, but API for metadata
                return {
                  ...apiToken, // API metadata (name, rank, etc.)
                  // Keep WebSocket real-time data
                  price: wsToken.price,
                  priceChange24h: wsToken.priceChange24h,
                  liquidity: wsToken.liquidity,
                  marketcap: wsToken.marketcap,
                  volume24hUSD: wsToken.volume24hUSD,
                  // Mark as WebSocket enhanced
                  dataSource: 'websocket' as const,
                  lastUpdated: wsToken.lastUpdated,
                  dataQuality: 'realtime' as const,
                };
              }
              return {
                ...apiToken,
                dataSource: source as const,
                lastUpdated: timestamp,
                dataQuality: 'recent' as const,
              };
            });
            
            state.trendingTokens = enhancedTokens;
            console.log(`✅ Enhanced ${enhancedTokens.length} API tokens with WebSocket data`);
          } else {
            // Standard replacement for new data or higher priority
            const enhancedTokens = tokens.map(token => ({
              ...token,
              dataSource: source as const,
              lastUpdated: timestamp,
              dataQuality: source === 'websocket' ? 'realtime' as const : 'recent' as const,
            }));
            
            state.trendingTokens = enhancedTokens;
            console.log(`✅ Updated trending tokens from ${source}: ${enhancedTokens.length} tokens`);
          }
          
          state.trendingDataSource = source;
          state.trendingLastUpdate = timestamp;
          state.trendingError = null;
          
          // Update cache if this is fresh data
          if (source !== 'cache') {
            state.cachedTrendingTokens = state.trendingTokens;
            state.cacheLastUpdate = timestamp;
            state.cacheValid = true;
          }
          
          // Update filtered tokens if no search
          if (!state.hasSearched) {
            state.filteredTokens = state.trendingTokens;
          }
        } else {
          console.log(`⏭️ Keeping existing ${state.trendingDataSource} data over ${source} update`);
        }
        
        state.trendingLoading = false;
        state.fallbackInProgress = false;
      })
      .addCase(fetchTrendingTokens.rejected, (state, action) => {
        const error = action.payload as any;
        const source = error?.source || 'api';
        
        state.trendingLoading = false;
        
        // Only set error for API failures (WebSocket failures are handled separately)
        if (source === 'api') {
          state.trendingError = error?.message || 'Failed to fetch trending tokens';
          
          // If API fails and we have valid cache, use it
          if (state.cacheValid && state.cachedTrendingTokens.length > 0) {
            console.log('📦 Falling back to cached data after API failure');
            state.trendingTokens = state.cachedTrendingTokens;
            state.trendingDataSource = 'cache';
            state.trendingLastUpdate = state.cacheLastUpdate;
            state.filteredTokens = state.cachedTrendingTokens;
          }
        }
        
        state.fallbackInProgress = false;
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
  setTypingState,
  clearSearch,
  resetSearchState,
  setWebSocketStatus,
  setIsUsingWebSocket,
  initiateFallback,
  clearFallback,
  invalidateCache,
  updateCache,
  updateTrendingTokensFromWebSocket,
  mergeTokenDetailsFromWebSocket,
  clearWebSocketState,
} = searchTokensSlice.actions;
export default searchTokensSlice.reducer; 