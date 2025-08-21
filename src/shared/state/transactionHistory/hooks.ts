import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useReduxHooks';
import { 
  fetchTransactionHistory, 
  autoFetchTransactionHistory,
  loadMoreTransactions,
  clearTransactionHistory,
  clearError,
  triggerRefresh 
} from './reducer';

/**
 * Custom hook for managing transaction history
 */
export const useTransactionHistory = (walletAddress?: string, accountId?: string) => {
  const dispatch = useAppDispatch();
  
  // Get transaction history state
  const transactionHistory = useAppSelector(state => state.transactionHistory);
  
  // Extract data for current wallet
  const transactions = walletAddress ? (transactionHistory.data[walletAddress] || []) : [];
  const loading = walletAddress ? (transactionHistory.loading[walletAddress] || false) : false;
  const loadingMore = walletAddress ? (transactionHistory.loadingMore[walletAddress] || false) : false;
  const error = walletAddress ? (transactionHistory.error[walletAddress] || null) : null;
  const hasMore = walletAddress ? (transactionHistory.hasMore[walletAddress] || false) : false;
  const lastFetched = walletAddress ? (transactionHistory.lastFetched[walletAddress] || 0) : 0;
  const endReached = walletAddress ? (transactionHistory.endReached?.[walletAddress] || false) : false;

  // Actions
  const fetchHistory = useCallback((forceRefresh: boolean = false, limit: number = 50, dataSource: 'wallet' | 'perps' = 'wallet') => {
    if (!walletAddress) return;
    return dispatch(fetchTransactionHistory({ 
      walletAddress, 
      forceRefresh, 
      limit,
      dataSource,
      accountId
    }));
  }, [dispatch, walletAddress, accountId]);

  const autoFetch = useCallback(() => {
    if (!walletAddress) return;
    return dispatch(autoFetchTransactionHistory(walletAddress));
  }, [dispatch, walletAddress]);

  const refreshHistory = useCallback((dataSource: 'wallet' | 'perps' = 'wallet') => {
    if (!walletAddress) return;
    dispatch(triggerRefresh(walletAddress));
    return fetchHistory(true, 50, dataSource);
  }, [dispatch, walletAddress, fetchHistory]);

  const loadMore = useCallback(() => {
    if (!walletAddress) return;
    return dispatch(loadMoreTransactions(walletAddress));
  }, [dispatch, walletAddress]);

  const clearHistory = useCallback(() => {
    if (!walletAddress) return;
    dispatch(clearTransactionHistory(walletAddress));
  }, [dispatch, walletAddress]);

  const clearErrorState = useCallback(() => {
    if (!walletAddress) return;
    dispatch(clearError(walletAddress));
  }, [dispatch, walletAddress]);

  // Check if data is stale (older than 5 minutes)
  const isStale = Date.now() - lastFetched > 5 * 60 * 1000;

  return {
    // Data
    transactions,
    loading,
    loadingMore,
    error,
    hasMore,
    endReached,
    isStale,
    lastFetched,
    
    // Actions
    fetchHistory,
    autoFetch,
    refreshHistory,
    loadMore,
    clearHistory,
    clearErrorState,
  };
}; 

/**
 * Enhanced hook for managing transaction history with multiple data sources
 */
export const useFilteredTransactionHistory = (
  walletAddress?: string, 
  filterType: 'wallet' | 'perps' = 'wallet',
  accountId?: string
) => {
  const dispatch = useAppDispatch();
  
  // Create a unique key for this filter type
  const cacheKey = walletAddress ? `${walletAddress}_${filterType}` : '';
  
  // Get transaction history state for this specific filter
  const transactionHistory = useAppSelector(state => state.transactionHistory);
  
  // Extract data for current wallet and filter
  const transactions = cacheKey ? (transactionHistory.data[cacheKey] || []) : [];
  const loading = cacheKey ? (transactionHistory.loading[cacheKey] || false) : false;
  const loadingMore = cacheKey ? (transactionHistory.loadingMore[cacheKey] || false) : false;
  const error = cacheKey ? (transactionHistory.error[cacheKey] || null) : null;
  const hasMore = cacheKey ? (transactionHistory.hasMore[cacheKey] || false) : false;
  const lastFetched = cacheKey ? (transactionHistory.lastFetched[cacheKey] || 0) : 0;
  const endReached = cacheKey ? (transactionHistory.endReached?.[cacheKey] || false) : false;

  // Actions
  const fetchHistory = useCallback((forceRefresh: boolean = false, limit: number = 50) => {
    if (!walletAddress) return;
    return dispatch(fetchTransactionHistory({ 
      walletAddress: cacheKey, // Use the cache key that includes filter type
      forceRefresh, 
      limit,
      dataSource: filterType,
      accountId
    }));
  }, [dispatch, cacheKey, filterType, accountId]);

  const autoFetch = useCallback(() => {
    if (!walletAddress) return;
    return dispatch(autoFetchTransactionHistory(walletAddress));
  }, [dispatch, walletAddress]);

  const refreshHistory = useCallback(() => {
    if (!walletAddress) return;
    dispatch(triggerRefresh(cacheKey));
    return fetchHistory(true);
  }, [dispatch, cacheKey, fetchHistory]);

  const loadMore = useCallback(() => {
    if (!walletAddress) return;
    return dispatch(loadMoreTransactions(cacheKey));
  }, [dispatch, cacheKey]);

  const clearHistory = useCallback(() => {
    if (!walletAddress) return;
    dispatch(clearTransactionHistory(cacheKey));
  }, [dispatch, cacheKey]);

  const clearErrorState = useCallback(() => {
    if (!walletAddress) return;
    dispatch(clearError(cacheKey));
  }, [dispatch, cacheKey]);

  // Check if data is stale (older than 5 minutes)
  const isStale = Date.now() - lastFetched > 5 * 60 * 1000;

  return {
    // Data
    transactions,
    loading,
    loadingMore,
    error,
    hasMore,
    endReached,
    isStale,
    lastFetched,
    
    // Actions
    fetchHistory,
    autoFetch,
    refreshHistory,
    loadMore,
    clearHistory,
    clearErrorState,
  };
}; 