import { createAsyncThunk } from '@reduxjs/toolkit';
import { watchlistService } from '../../services/watchlistService';
import { WatchlistAPIResponse } from './types';
import { 
  setLoading, 
  setError, 
  setWatchlist, 
  addToken, 
  removeToken, 
  revertOptimisticUpdate 
} from './reducer';
import { RootState } from '../store';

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