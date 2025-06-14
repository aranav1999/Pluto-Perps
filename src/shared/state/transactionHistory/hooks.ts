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
export const useTransactionHistory = (walletAddress?: string) => {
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

  // Actions
  const fetchHistory = useCallback((forceRefresh: boolean = false, limit: number = 50) => {
    if (!walletAddress) return;
    return dispatch(fetchTransactionHistory({ 
      walletAddress, 
      forceRefresh, 
      limit 
    }));
  }, [dispatch, walletAddress]);

  const autoFetch = useCallback(() => {
    if (!walletAddress) return;
    return dispatch(autoFetchTransactionHistory(walletAddress));
  }, [dispatch, walletAddress]);

  const refreshHistory = useCallback(() => {
    if (!walletAddress) return;
    dispatch(triggerRefresh(walletAddress));
    return fetchHistory(true);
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