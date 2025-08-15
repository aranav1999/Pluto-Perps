import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { WatchlistState, WatchlistTokenData } from './types';

const initialState: WatchlistState = {
  tokens: [],
  tokenData: {},
  loading: false,
  error: null,
  lastUpdated: null,
  dataLoading: false,
  dataError: null,
  lastDataUpdate: null,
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

    setTokenData: (state, action: PayloadAction<WatchlistTokenData[]>) => {
      const newTokenData: Record<string, WatchlistTokenData> = {};
      action.payload.forEach(token => {
        newTokenData[token.address] = token;
      });
      state.tokenData = newTokenData;
      state.dataLoading = false;
      state.dataError = null;
      state.lastDataUpdate = new Date().toISOString();
    },

    updateTokenData: (state, action: PayloadAction<WatchlistTokenData>) => {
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
} = watchlistSlice.actions;

export default watchlistSlice.reducer;