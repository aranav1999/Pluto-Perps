import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { WatchlistState, WatchlistTokenData, EnhancedWatchlistTokenData } from './types';

const initialState: WatchlistState = {
  tokens: [],
  tokenData: {},
  loading: false,
  error: null,
  lastUpdated: null,
  dataLoading: false,
  dataError: null,
  lastDataUpdate: null,
  // NEW: Real-time state
  liveTokens: [],
  webSocketConnected: false,
  lastWebSocketUpdate: null,
};

const watchlistSlice = createSlice({
  name: 'watchlist',
  initialState,
  reducers: {
    // Set loading state
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.loading = action.payload;
      if (action.payload) {
        state.error = null;
      }
    },

    // Set error state
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
      state.loading = false;
    },

    // Set the entire watchlist
    setWatchlist: (state, action: PayloadAction<string[]>) => {
      state.tokens = action.payload;
      state.loading = false;
      state.error = null;
      state.lastUpdated = new Date().toISOString();
      // Ensure liveTokens is always initialized
      if (!state.liveTokens) {
        state.liveTokens = [];
      }
    },

    // Add token to watchlist (optimistic update)
    addToken: (state, action: PayloadAction<string>) => {
      const tokenAddress = action.payload;
      if (!state.tokens.includes(tokenAddress)) {
        state.tokens.push(tokenAddress);
        state.lastUpdated = new Date().toISOString();
        state.error = null;
      }
    },

    // Remove token from watchlist (optimistic update)
    removeToken: (state, action: PayloadAction<string>) => {
      const tokenAddress = action.payload;
      state.tokens = state.tokens.filter(addr => addr !== tokenAddress);
      state.lastUpdated = new Date().toISOString();
      state.error = null;
    },

    // Revert optimistic update on API failure
    revertOptimisticUpdate: (state, action: PayloadAction<{ tokens: string[]; error: string }>) => {
      state.tokens = action.payload.tokens;
      state.error = action.payload.error;
      state.loading = false;
    },

    // Clear watchlist
    clearWatchlist: (state) => {
      state.tokens = [];
      state.error = null;
      state.loading = false;
      state.lastUpdated = new Date().toISOString();
    },

    // Reset state
    resetWatchlist: (state) => {
      Object.assign(state, initialState);
    },

    // Token data management
    setDataLoading: (state, action: PayloadAction<boolean>) => {
      state.dataLoading = action.payload;
      if (action.payload) {
        state.dataError = null;
      }
    },

    setDataError: (state, action: PayloadAction<string | null>) => {
      state.dataError = action.payload;
      state.dataLoading = false;
    },

    // Enhanced setTokenData with real-time preparation
    setTokenData: (state, action: PayloadAction<WatchlistTokenData[]>) => {
      const now = Date.now();
      const newTokenData: Record<string, EnhancedWatchlistTokenData> = {};
      
      // Ensure liveTokens is always initialized
      if (!state.liveTokens) {
        state.liveTokens = [];
      }
      
      action.payload.forEach(token => {
        newTokenData[token.address] = {
          ...token,
          dataSource: 'api',
          lastUpdated: now,
          isLive: state.webSocketConnected && state.liveTokens && state.liveTokens.includes(token.address),
        };
      });
      
      state.tokenData = newTokenData;
      state.dataLoading = false;
      state.dataError = null;
      state.lastDataUpdate = new Date().toISOString();
    },

    updateTokenData: (state, action: PayloadAction<EnhancedWatchlistTokenData>) => {
      const token = action.payload;
      state.tokenData[token.address] = token;
      state.lastDataUpdate = new Date().toISOString();
    },

    removeTokenData: (state, action: PayloadAction<string>) => {
      const address = action.payload;
      delete state.tokenData[address];
      state.lastDataUpdate = new Date().toISOString();
    },

    clearTokenData: (state) => {
      state.tokenData = {};
      state.dataError = null;
      state.dataLoading = false;
      state.lastDataUpdate = new Date().toISOString();
    },

    // ✅ FIX: Update token data from WebSocket with robust fallbacks
    updateTokenDataFromWebSocket: (state, action: PayloadAction<{
      address: string;
      updates: Partial<EnhancedWatchlistTokenData>;
    }>) => {
      const { address, updates } = action.payload;
      const now = Date.now();
      
      // ✅ CRITICAL FIX: Create token entry if it doesn't exist (for watchlisted tokens without data)
      if (!state.tokenData[address]) {
        // Check if this address is in the watchlist
        const isWatchlisted = state.tokens.includes(address);
        if (isWatchlisted) {
          // Create minimal token data structure with robust fallbacks
          state.tokenData[address] = {
            address,
            symbol: 'LOADING',
            name: 'Loading...',
            decimals: 9,
            logoURI: '',
            price: 0,
            priceChange24h: 0,
            marketCap: 0,
            liquidity: 0,
            volume24h: 0,
            dataSource: 'websocket',
            lastUpdated: now,
            isLive: true,
          } as EnhancedWatchlistTokenData;
        }
      }
      
      if (state.tokenData[address]) {
        const currentToken = state.tokenData[address] as EnhancedWatchlistTokenData;
        
        // ✅ FIX: Merge updates with robust fallbacks to prevent undefined/null values
        const sanitizedUpdates = {
          ...updates,
          // Ensure all numeric values have proper fallbacks
          price: (typeof updates.price === 'number' && updates.price > 0) ? updates.price : currentToken.price || 0,
          priceChange24h: (typeof updates.priceChange24h === 'number') ? updates.priceChange24h : currentToken.priceChange24h || 0,
          marketCap: (typeof updates.marketCap === 'number' && updates.marketCap > 0) ? updates.marketCap : currentToken.marketCap || 0,
          liquidity: (typeof updates.liquidity === 'number' && updates.liquidity > 0) ? updates.liquidity : currentToken.liquidity || 0,
          volume24h: (typeof updates.volume24h === 'number' && updates.volume24h > 0) ? updates.volume24h : currentToken.volume24h || 0,
        };
        
        // Always accept WebSocket data (highest priority)
        state.tokenData[address] = {
          ...currentToken,
          ...sanitizedUpdates,
          dataSource: 'websocket',
          lastUpdated: now,
          isLive: true,
        } as EnhancedWatchlistTokenData;
        
        state.lastWebSocketUpdate = now;
        state.lastDataUpdate = new Date().toISOString();
        
        console.log(`🔄 Updated watchlist token ${address} from WebSocket`);
      }
    },

    // NEW: Batch update multiple tokens from WebSocket
    batchUpdateTokenDataFromWebSocket: (state, action: PayloadAction<
      Array<{ address: string; updates: Partial<EnhancedWatchlistTokenData> }>
    >) => {
      const now = Date.now();
      const updates = action.payload;
      
      updates.forEach(({ address, updates: tokenUpdates }) => {
        // ✅ FIX: Create token entry if it doesn't exist (same as single update)
        if (!state.tokenData[address]) {
          const isWatchlisted = state.tokens.includes(address);
          if (isWatchlisted) {
            state.tokenData[address] = {
              address,
              symbol: 'LOADING',
              name: 'Loading...',
              decimals: 9,
              logoURI: '',
              price: 0,
              priceChange24h: 0,
              marketCap: 0,
              liquidity: 0,
              volume24h: 0,
              dataSource: 'websocket',
              lastUpdated: now,
              isLive: true,
            } as EnhancedWatchlistTokenData;
          }
        }
        
        if (state.tokenData[address]) {
          const currentToken = state.tokenData[address] as EnhancedWatchlistTokenData;
          
          // ✅ FIX: Sanitize batch updates with proper fallbacks
          const sanitizedUpdates = {
            ...tokenUpdates,
            price: (typeof tokenUpdates.price === 'number' && tokenUpdates.price > 0) ? tokenUpdates.price : currentToken.price || 0,
            priceChange24h: (typeof tokenUpdates.priceChange24h === 'number') ? tokenUpdates.priceChange24h : currentToken.priceChange24h || 0,
            marketCap: (typeof tokenUpdates.marketCap === 'number' && tokenUpdates.marketCap > 0) ? tokenUpdates.marketCap : currentToken.marketCap || 0,
            liquidity: (typeof tokenUpdates.liquidity === 'number' && tokenUpdates.liquidity > 0) ? tokenUpdates.liquidity : currentToken.liquidity || 0,
            volume24h: (typeof tokenUpdates.volume24h === 'number' && tokenUpdates.volume24h > 0) ? tokenUpdates.volume24h : currentToken.volume24h || 0,
          };
          
          state.tokenData[address] = {
            ...currentToken,
            ...sanitizedUpdates,
            dataSource: 'websocket',
            lastUpdated: now,
            isLive: true,
          } as EnhancedWatchlistTokenData;
        }
      });
      
      state.lastWebSocketUpdate = now;
      state.lastDataUpdate = new Date().toISOString();
      
      console.log(`🔄 Batch updated ${updates.length} watchlist tokens from WebSocket`);
    },

    // NEW: Set WebSocket connection status
    setWebSocketConnected: (state, action: PayloadAction<boolean>) => {
      state.webSocketConnected = action.payload;
      
      if (!action.payload) {
        // Mark all tokens as not live when WebSocket disconnects
        Object.keys(state.tokenData).forEach(address => {
          const token = state.tokenData[address] as EnhancedWatchlistTokenData;
          if (token.isLive) {
            state.tokenData[address] = {
              ...token,
              isLive: false,
            } as EnhancedWatchlistTokenData;
          }
        });
      }
    },

    // NEW: Mark tokens as live/not live
    setTokensLiveStatus: (state, action: PayloadAction<{
      addresses: string[];
      isLive: boolean;
    }>) => {
      const { addresses, isLive } = action.payload;
      
      addresses.forEach(address => {
        if (state.tokenData[address]) {
          const token = state.tokenData[address] as EnhancedWatchlistTokenData;
          state.tokenData[address] = {
            ...token,
            isLive,
          } as EnhancedWatchlistTokenData;
        }
      });
      
      // Ensure liveTokens is initialized
      if (!state.liveTokens) {
        state.liveTokens = [];
      }
      
      if (isLive) {
        addresses.forEach(addr => {
          if (!state.liveTokens.includes(addr)) {
            state.liveTokens.push(addr);
          }
        });
      } else {
        state.liveTokens = state.liveTokens.filter(addr => !addresses.includes(addr));
      }
    },
  },
  extraReducers: (builder) => {
    // Handle state rehydration to ensure liveTokens is always initialized
    builder.addMatcher(
      (action) => action.type === 'persist/REHYDRATE',
      (state: any, action: any) => {
        if (action.payload?.watchlist) {
          // Ensure liveTokens is always an array after rehydration
          if (!action.payload.watchlist.liveTokens || !Array.isArray(action.payload.watchlist.liveTokens)) {
            state.liveTokens = [];
          }
        }
      }
    );
  },
});

export const {
  setLoading,
  setError,
  setWatchlist,
  addToken,
  removeToken,
  revertOptimisticUpdate,
  clearWatchlist,
  resetWatchlist,
  setDataLoading,
  setDataError,
  setTokenData,
  updateTokenData,
  removeTokenData,
  clearTokenData,
  // NEW: Real-time actions
  updateTokenDataFromWebSocket,
  batchUpdateTokenDataFromWebSocket,
  setWebSocketConnected,
  setTokensLiveStatus,
} = watchlistSlice.actions;

export default watchlistSlice.reducer;