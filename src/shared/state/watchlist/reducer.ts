import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { WatchlistState } from './types';

const initialState: WatchlistState = {
  tokens: [],
  loading: false,
  error: null,
  lastUpdated: null,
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
} = watchlistSlice.actions;

export default watchlistSlice.reducer;