import { useCallback } from 'react';
import { useAppSelector, useAppDispatch } from './useReduxHooks';
import {
  openTokenDetails,
  closeTokenDetails,
  clearSelectedToken,
  clearTokenCache,
  clearAllCache,
  fetchAllTokenDetails,
  fetchBirdeyePriceHistory,
} from '@/shared/state/tokenDetails/reducer';
import {
  selectIsDrawerVisible,
  selectSelectedTokenMint,
  selectCurrentTokenData,
  selectCurrentJupiterData,
  selectCurrentHeliusData,
  selectCurrentRiskReport,
  selectShouldShowLoading,
  selectCurrentTokenError,
  selectHasValidCachedData,
  selectTokenData,
} from '@/shared/state/tokenDetails/selectors';

/**
 * Custom hook for managing token details with optimized caching and Redux state management
 * 
 * Features:
 * - Automatic caching with TTL (5 minutes)
 * - Memoized selectors to prevent unnecessary re-renders
 * - Optimized data fetching (parallel requests)
 * - Error handling and loading states
 * - Clean API for opening/closing token details
 */
export const useTokenDetails = () => {
  const dispatch = useAppDispatch();

  // Memoized selectors for drawer state
  const isDrawerVisible = useAppSelector(selectIsDrawerVisible);
  const selectedTokenMint = useAppSelector(selectSelectedTokenMint);
  const currentTokenData = useAppSelector(selectCurrentTokenData);
  const isLoading = useAppSelector(selectShouldShowLoading);
  const error = useAppSelector(selectCurrentTokenError);
  const hasValidCache = useAppSelector(selectHasValidCachedData);

  // Memoized selectors for token data
  const jupiterData = useAppSelector(selectCurrentJupiterData);
  const heliusData = useAppSelector(selectCurrentHeliusData);
  const riskReport = useAppSelector(selectCurrentRiskReport);

  // Action creators
  const openToken = useCallback((tokenMint: string) => {
    dispatch(openTokenDetails(tokenMint));
    
    // Automatically fetch data if not cached
    if (!hasValidCache) {
      dispatch(fetchAllTokenDetails(tokenMint));
    }
  }, [dispatch, hasValidCache]);

  const closeToken = useCallback(() => {
    dispatch(closeTokenDetails());
  }, [dispatch]);

  const clearToken = useCallback(() => {
    dispatch(clearSelectedToken());
  }, [dispatch]);

  const refreshTokenData = useCallback((tokenMint?: string) => {
    const targetMint = tokenMint || selectedTokenMint;
    if (targetMint) {
      // Clear cache first to force refresh
      dispatch(clearTokenCache(targetMint));
      dispatch(fetchAllTokenDetails(targetMint));
    }
  }, [dispatch, selectedTokenMint]);

  const clearCache = useCallback((tokenMint?: string) => {
    if (tokenMint) {
      dispatch(clearTokenCache(tokenMint));
    } else {
      dispatch(clearAllCache());
    }
  }, [dispatch]);

  // Get token data for any mint (not just selected)
  const getTokenData = useCallback((tokenMint: string) => {
    return useAppSelector((state) => selectTokenData(state, tokenMint));
  }, []);

  // Preload token data (for performance optimization)
  const preloadTokenData = useCallback((tokenMint: string) => {
    dispatch(fetchAllTokenDetails(tokenMint));
  }, [dispatch]);

  return {
    // Drawer state
    isDrawerVisible,
    selectedTokenMint,
    isLoading,
    error,
    hasValidCache,

    // Token data
    currentTokenData,
    jupiterData,
    heliusData,
    riskReport,

    // Actions
    openToken,
    closeToken,
    clearToken,
    refreshTokenData,
    clearCache,
    getTokenData,
    preloadTokenData,

    // Utils
    isTokenLoaded: (tokenMint: string) => {
      const tokenData = getTokenData(tokenMint);
      return !!tokenData && (!!tokenData.jupiterData || !!tokenData.heliusData);
    },
    
    isTokenCached: (tokenMint: string) => {
      const tokenData = getTokenData(tokenMint);
      if (!tokenData) return false;
      const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
      return Date.now() - tokenData.lastFetched < CACHE_TTL;
    },
  };
};

/**
 * Simple hook for just opening token details (most common use case)
 */
export const useOpenTokenDetails = () => {
  const dispatch = useAppDispatch();
  
  return useCallback((tokenMint: string) => {
    dispatch(openTokenDetails(tokenMint));
  }, [dispatch]);
};

/**
 * Hook for accessing token data without drawer controls
 */
export const useTokenData = (tokenMint?: string) => {
  const dispatch = useAppDispatch();
  
  const tokenData = useAppSelector((state) => 
    tokenMint ? selectTokenData(state, tokenMint) : selectCurrentTokenData(state)
  );
  
  const fetchData = useCallback((mint: string) => {
    dispatch(fetchAllTokenDetails(mint));
  }, [dispatch]);

  return {
    tokenData,
    fetchData,
    isLoaded: !!tokenData && (!!tokenData.jupiterData || !!tokenData.heliusData),
    isCached: tokenData ? (() => {
      const CACHE_TTL = 5 * 60 * 1000;
      return Date.now() - tokenData.lastFetched < CACHE_TTL;
    })() : false,
  };
};

export const useFetchPriceHistory = () => {
  const dispatch = useAppDispatch();
  
  return useCallback((tokenMint: string, timeframe: '1h' | '24h' | '7d' | '30d' = '24h') => {
    dispatch(fetchBirdeyePriceHistory({ tokenMint, timeframe }));
  }, [dispatch]);
}; 