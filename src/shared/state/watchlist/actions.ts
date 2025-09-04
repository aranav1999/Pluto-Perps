import { createAsyncThunk } from '@reduxjs/toolkit';
import { watchlistService } from '../../services/watchlistService';
import { WatchlistAPIResponse, WatchlistTokenData } from './types';
import { 
  setLoading, 
  setError, 
  setWatchlist, 
  addToken, 
  removeToken, 
  revertOptimisticUpdate,
  setDataLoading,
  setDataError,
  setTokenData,
  updateTokenData,
  removeTokenData
} from './reducer';
import { RootState } from '../store';
import { fetchWatchlistTokenData } from '../../services/birdeyeWatchlistService';

// Async thunk for fetching user's watchlist
export const fetchWatchlist = createAsyncThunk<
  string[],
  string,
  { state: RootState }
>(
  'watchlist/fetchWatchlist',
  async (userId: string, { dispatch, rejectWithValue }) => {
    try {
      dispatch(setLoading(true));
      
      const response = await watchlistService.getUserWatchlist(userId);
      
      if (!response.success) {
        throw new Error(response.error || 'Failed to fetch watchlist');
      }
      
      const watchlist = response.watchlist || [];
      dispatch(setWatchlist(watchlist));
      return watchlist;
      
    } catch (error: any) {
      const errorMessage = error.message || 'Failed to fetch watchlist';
      dispatch(setError(errorMessage));
      return rejectWithValue(errorMessage);
    }
  }
);

// Async thunk for adding token to watchlist with optimistic update
export const addToWatchlistAsync = createAsyncThunk<
  string[],
  { userId: string; tokenAddress: string },
  { state: RootState }
>(
  'watchlist/addToWatchlist',
  async ({ userId, tokenAddress }, { dispatch, getState, rejectWithValue }) => {
    try {
      // Get current state for potential revert
      const currentState = getState().watchlist;
      const previousTokens = [...currentState.tokens];
      
      // Optimistic update
      dispatch(addToken(tokenAddress));
      
      const response = await watchlistService.addToWatchlist(userId, tokenAddress);
      
      if (!response.success) {
        // Revert optimistic update on failure
        dispatch(revertOptimisticUpdate({
          tokens: previousTokens,
          error: response.error || 'Failed to add token to watchlist'
        }));
        throw new Error(response.error || 'Failed to add token to watchlist');
      }
      
      // Update with server response to ensure consistency
      const watchlist = response.watchlist || [...previousTokens, tokenAddress];
      dispatch(setWatchlist(watchlist));
      
      // Fetch token data for the newly added token to ensure immediate display
      try {
        const tokenDataArray = await fetchWatchlistTokenData([tokenAddress]);
        if (tokenDataArray.length > 0) {
          dispatch(updateTokenData(tokenDataArray[0]));
        }
      } catch (dataError) {
        console.warn('[addToWatchlistAsync] Failed to fetch token data for new token:', dataError);
        // Don't fail the main operation if token data fetch fails
      }
      
      return watchlist;
      
    } catch (error: any) {
      const errorMessage = error.message || 'Failed to add token to watchlist';
      return rejectWithValue(errorMessage);
    }
  }
);

// Async thunk for removing token from watchlist with optimistic update
export const removeFromWatchlistAsync = createAsyncThunk<
  string[],
  { userId: string; tokenAddress: string },
  { state: RootState }
>(
  'watchlist/removeFromWatchlist',
  async ({ userId, tokenAddress }, { dispatch, getState, rejectWithValue }) => {
    try {
      // Get current state for potential revert
      const currentState = getState().watchlist;
      const previousTokens = [...currentState.tokens];
      
      // Optimistic update
      dispatch(removeToken(tokenAddress));
      
      const response = await watchlistService.removeFromWatchlist(userId, tokenAddress);
      
      if (!response.success) {
        // Revert optimistic update on failure
        dispatch(revertOptimisticUpdate({
          tokens: previousTokens,
          error: response.error || 'Failed to remove token from watchlist'
        }));
        throw new Error(response.error || 'Failed to remove token from watchlist');
      }
      
      // Update with server response to ensure consistency
      const watchlist = response.watchlist || previousTokens.filter(addr => addr !== tokenAddress);
      dispatch(setWatchlist(watchlist));
      
      // Remove token data for the removed token
      dispatch(removeTokenData(tokenAddress));
      
      return watchlist;
      
    } catch (error: any) {
      const errorMessage = error.message || 'Failed to remove token from watchlist';
      return rejectWithValue(errorMessage);
    }
  }
);

// Async thunk for toggling watchlist status
export const toggleWatchlistAsync = createAsyncThunk<
  { watchlist: string[]; action: 'added' | 'removed' },
  { userId: string; tokenAddress: string; isCurrentlyWatchlisted: boolean },
  { state: RootState }
>(
  'watchlist/toggleWatchlist',
  async ({ userId, tokenAddress, isCurrentlyWatchlisted }, { dispatch, rejectWithValue }) => {
    try {
      if (isCurrentlyWatchlisted) {
        const result = await dispatch(removeFromWatchlistAsync({ userId, tokenAddress })).unwrap();
        return { watchlist: result, action: 'removed' };
      } else {
        const result = await dispatch(addToWatchlistAsync({ userId, tokenAddress })).unwrap();
        return { watchlist: result, action: 'added' };
      }
    } catch (error: any) {
      const errorMessage = error.message || 'Failed to toggle watchlist status';
      return rejectWithValue(errorMessage);
    }
  }
);

// Async thunk for fetching token data for watchlist
export const fetchWatchlistTokenDataAsync = createAsyncThunk<
  WatchlistTokenData[],
  string[], // Array of token addresses
  { state: RootState }
>(
  'watchlist/fetchTokenData',
  async (addresses, { dispatch, rejectWithValue }) => {
    try {
      if (addresses.length === 0) {
        dispatch(setTokenData([]));
        return [];
      }

      dispatch(setDataLoading(true));
      
      const tokenData = await fetchWatchlistTokenData(addresses);
      dispatch(setTokenData(tokenData));
      
      return tokenData;
    } catch (error: any) {
      const errorMessage = error.message || 'Failed to fetch watchlist token data';
      dispatch(setDataError(errorMessage));
      return rejectWithValue(errorMessage);
    }
  }
);

// Combined action to fetch watchlist and token data
export const fetchWatchlistWithTokenData = createAsyncThunk<
  { watchlist: string[]; tokenData: WatchlistTokenData[] },
  string, // userId
  { state: RootState }
>(
  'watchlist/fetchWithTokenData',
  async (userId, { dispatch, rejectWithValue }) => {
    try {
      // First fetch the watchlist addresses
      const watchlist = await dispatch(fetchWatchlist(userId)).unwrap();
      
      // Then fetch token data for those addresses
      const tokenData = await dispatch(fetchWatchlistTokenDataAsync(watchlist)).unwrap();
      
      return { watchlist, tokenData };
    } catch (error: any) {
      const errorMessage = error.message || 'Failed to fetch watchlist with token data';
      return rejectWithValue(errorMessage);
    }
  }
);

// Refresh only token data (useful for price updates)
export const refreshWatchlistTokenData = createAsyncThunk<
  WatchlistTokenData[],
  void,
  { state: RootState }
>(
  'watchlist/refreshTokenData',
  async (_, { dispatch, getState, rejectWithValue }) => {
    try {
      const state = getState();
      const addresses = state.watchlist.tokens;
      
      if (addresses.length === 0) {
        return [];
      }

      dispatch(setDataLoading(true));
      
      const tokenData = await fetchWatchlistTokenData(addresses);
      dispatch(setTokenData(tokenData));
      
      // Re-subscribe to WebSocket for live updates after manual refresh
      try {
        const unifiedWebSocketManager = require('../../services/unifiedWebSocketManager').unifiedWebSocketManager;
        if (addresses.length > 0 && unifiedWebSocketManager && typeof unifiedWebSocketManager.subscribe === 'function') {
          console.log('🔄 Re-subscribing to WebSocket for live watchlist updates');
          unifiedWebSocketManager.subscribe('tokens', { addresses });
        }
      } catch (error) {
        console.warn('⚠️ Failed to re-subscribe to WebSocket after refresh:', error);
      }
      
      return tokenData;
    } catch (error: any) {
      const errorMessage = error.message || 'Failed to refresh watchlist token data';
      dispatch(setDataError(errorMessage));
      return rejectWithValue(errorMessage);
    }
  }
);