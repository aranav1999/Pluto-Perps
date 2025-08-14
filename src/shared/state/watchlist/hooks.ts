import { useCallback } from 'react';
import { useAppSelector, useAppDispatch } from '../../hooks/useReduxHooks';
import { 
  selectWatchlistTokens, 
  selectWatchlistLoading, 
  selectWatchlistError, 
  selectIsTokenWatchlisted,
  selectWatchlistCount,
  selectWatchlistStatus
} from './selectors';
import { 
  fetchWatchlist, 
  addToWatchlistAsync, 
  removeFromWatchlistAsync, 
  toggleWatchlistAsync 
} from './actions';
import { resetWatchlist } from './reducer';

/**
 * Hook for managing watchlist state and actions
 */
export const useWatchlist = (userId?: string) => {
  const dispatch = useAppDispatch();
  const tokens = useAppSelector(selectWatchlistTokens);
  const loading = useAppSelector(selectWatchlistLoading);
  const error = useAppSelector(selectWatchlistError);
  const count = useAppSelector(selectWatchlistCount);
  const status = useAppSelector(selectWatchlistStatus);

  // Action creators
  const loadWatchlist = useCallback(async () => {
    if (!userId) {
      console.warn('[useWatchlist] Cannot load watchlist without userId');
      return;
    }
    try {
      await dispatch(fetchWatchlist(userId)).unwrap();
    } catch (error) {
      console.error('[useWatchlist] Failed to load watchlist:', error);
    }
  }, [dispatch, userId]);

  const addToWatchlist = useCallback(async (tokenAddress: string) => {
    if (!userId) {
      console.warn('[useWatchlist] Cannot add to watchlist without userId');
      return false;
    }
    try {
      await dispatch(addToWatchlistAsync({ userId, tokenAddress })).unwrap();
      return true;
    } catch (error) {
      console.error('[useWatchlist] Failed to add to watchlist:', error);
      return false;
    }
  }, [dispatch, userId]);

  const removeFromWatchlist = useCallback(async (tokenAddress: string) => {
    if (!userId) {
      console.warn('[useWatchlist] Cannot remove from watchlist without userId');
      return false;
    }
    try {
      await dispatch(removeFromWatchlistAsync({ userId, tokenAddress })).unwrap();
      return true;
    } catch (error) {
      console.error('[useWatchlist] Failed to remove from watchlist:', error);
      return false;
    }
  }, [dispatch, userId]);

  const toggleWatchlist = useCallback(async (tokenAddress: string, isCurrentlyWatchlisted: boolean) => {
    if (!userId) {
      console.warn('[useWatchlist] Cannot toggle watchlist without userId');
      return null;
    }
    try {
      const result = await dispatch(toggleWatchlistAsync({ 
        userId, 
        tokenAddress, 
        isCurrentlyWatchlisted 
      })).unwrap();
      return result.action;
    } catch (error) {
      console.error('[useWatchlist] Failed to toggle watchlist:', error);
      return null;
    }
  }, [dispatch, userId]);

  const resetState = useCallback(() => {
    dispatch(resetWatchlist());
  }, [dispatch]);

  return {
    // State
    tokens,
    loading,
    error,
    count,
    status,
    // Actions
    loadWatchlist,
    addToWatchlist,
    removeFromWatchlist,
    toggleWatchlist,
    resetState,
  };
};

/**
 * Hook for checking if a specific token is watchlisted
 */
export const useIsTokenWatchlisted = (tokenAddress: string) => {
  return useAppSelector(selectIsTokenWatchlisted(tokenAddress));
};

/**
 * Hook for watchlist statistics
 */
export const useWatchlistStats = () => {
  const count = useAppSelector(selectWatchlistCount);
  const status = useAppSelector(selectWatchlistStatus);
  
  return {
    count,
    isEmpty: count === 0,
    hasTokens: count > 0,
    isLoading: status.isLoading,
    hasError: status.hasError,
    lastUpdated: status.lastUpdated,
  };
};