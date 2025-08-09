import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '../state/store';
import {
  selectVerificationResult,
  selectHasValidVerification,
  selectDiscoveryResult,
  selectHasValidDiscovery,
  selectOrdersForMarket,
  selectHasValidOrders,
  selectShouldFetchVerification,
  selectShouldFetchDiscovery,
  selectShouldFetchOrders,
  selectCacheStats,
  selectRateLimitingStatus,
  selectCacheHealth,
} from '../state/accountCache/selectors';
import {
  cacheVerificationResult,
  cacheDiscoveryResult,
  cacheOrdersResult,
  invalidateCache,
  cleanExpiredCache,
  performVerificationWithRateLimit,
} from '../state/accountCache/reducer';
import { createCacheInvalidator } from '../state/middleware/accountCacheMiddleware';

export interface UseAccountCacheReturn {
  // Verification cache
  getVerificationResult: (walletAddress: string, subAccountId: number) => ReturnType<typeof selectVerificationResult>;
  hasValidVerification: (walletAddress: string, subAccountId: number) => boolean;
  shouldFetchVerification: (walletAddress: string, subAccountId: number) => boolean;
  cacheVerification: (payload: Parameters<typeof cacheVerificationResult>[0]) => void;
  
  // Discovery cache
  getDiscoveryResult: (walletAddress: string) => ReturnType<typeof selectDiscoveryResult>;
  hasValidDiscovery: (walletAddress: string) => boolean;
  shouldFetchDiscovery: (walletAddress: string) => boolean;
  cacheDiscovery: (payload: Parameters<typeof cacheDiscoveryResult>[0]) => void;
  
  // Orders cache
  getOrdersForMarket: (walletAddress: string, marketIndex: number) => ReturnType<typeof selectOrdersForMarket>;
  hasValidOrders: (walletAddress: string, marketIndex: number) => boolean;
  shouldFetchOrders: (walletAddress: string, marketIndex: number) => boolean;
  cacheOrders: (payload: Parameters<typeof cacheOrdersResult>[0]) => void;
  
  // Cache management
  invalidateVerification: (walletAddress: string, subAccountId: number) => void;
  invalidateOrders: (walletAddress: string, marketIndex: number) => void;
  invalidateWallet: (walletAddress: string) => void;
  invalidateAll: () => void;
  cleanExpired: () => void;
  
  // Rate limiting
  performVerificationWithRateLimit: (payload: Parameters<typeof performVerificationWithRateLimit>[0]) => Promise<any>;
  rateLimitingStatus: ReturnType<typeof selectRateLimitingStatus>;
  
  // Stats and debugging
  cacheStats: ReturnType<typeof selectCacheStats>;
  cacheHealth: ReturnType<typeof selectCacheHealth>;
}

/**
 * Hook to interact with the account cache Redux state
 * Provides caching for verification, discovery, and orders data
 */
export const useAccountCache = (): UseAccountCacheReturn => {
  const dispatch = useDispatch();
  
  // Create cache invalidator utility
  const cacheInvalidator = createCacheInvalidator(dispatch);
  
  return {
    // Verification cache
    getVerificationResult: (walletAddress: string, subAccountId: number) =>
      useSelector((state: RootState) => selectVerificationResult(state, walletAddress, subAccountId)),
    
    hasValidVerification: (walletAddress: string, subAccountId: number) => {
      const result = useSelector((state: RootState) => selectVerificationResult(state, walletAddress, subAccountId));
      return useSelector(() => selectHasValidVerification.resultFunc(result));
    },
    
    shouldFetchVerification: (walletAddress: string, subAccountId: number) => {
      const result = useSelector((state: RootState) => selectVerificationResult(state, walletAddress, subAccountId));
      const rateLimitStatus = useSelector(selectRateLimitingStatus);
      return useSelector(() => selectShouldFetchVerification.resultFunc(result, rateLimitStatus));
    },
    
    cacheVerification: (payload) => {
      dispatch(cacheVerificationResult(payload));
    },
    
    // Discovery cache
    getDiscoveryResult: (walletAddress: string) =>
      useSelector((state: RootState) => selectDiscoveryResult(state, walletAddress)),
    
    hasValidDiscovery: (walletAddress: string) => {
      const result = useSelector((state: RootState) => selectDiscoveryResult(state, walletAddress));
      return useSelector(() => selectHasValidDiscovery.resultFunc(result));
    },
    
    shouldFetchDiscovery: (walletAddress: string) => {
      const result = useSelector((state: RootState) => selectDiscoveryResult(state, walletAddress));
      return useSelector(() => selectShouldFetchDiscovery.resultFunc(result));
    },
    
    cacheDiscovery: (payload) => {
      dispatch(cacheDiscoveryResult(payload));
    },
    
    // Orders cache
    getOrdersForMarket: (walletAddress: string, marketIndex: number) =>
      useSelector((state: RootState) => selectOrdersForMarket(state, walletAddress, marketIndex)),
    
    hasValidOrders: (walletAddress: string, marketIndex: number) => {
      const result = useSelector((state: RootState) => selectOrdersForMarket(state, walletAddress, marketIndex));
      return useSelector(() => selectHasValidOrders.resultFunc(result));
    },
    
    shouldFetchOrders: (walletAddress: string, marketIndex: number) => {
      const result = useSelector((state: RootState) => selectOrdersForMarket(state, walletAddress, marketIndex));
      return useSelector(() => selectShouldFetchOrders.resultFunc(result));
    },
    
    cacheOrders: (payload) => {
      dispatch(cacheOrdersResult(payload));
    },
    
    // Cache management
    invalidateVerification: cacheInvalidator.invalidateVerification,
    invalidateOrders: cacheInvalidator.invalidateOrders,
    invalidateWallet: cacheInvalidator.invalidateWallet,
    invalidateAll: cacheInvalidator.invalidateAll,
    cleanExpired: cacheInvalidator.cleanExpired,
    
    // Rate limiting
    performVerificationWithRateLimit: (payload) => {
      return dispatch(performVerificationWithRateLimit(payload)).unwrap();
    },
    
    rateLimitingStatus: useSelector(selectRateLimitingStatus),
    
    // Stats and debugging
    cacheStats: useSelector(selectCacheStats),
    cacheHealth: useSelector(selectCacheHealth),
  };
};

/**
 * Simpler hook for services that don't use React hooks
 * Returns functions that work with store.dispatch directly
 */
export const createAccountCacheService = (dispatch: any) => {
  const cacheInvalidator = createCacheInvalidator(dispatch);
  
  return {
    cacheVerification: (payload: Parameters<typeof cacheVerificationResult>[0]) => {
      dispatch(cacheVerificationResult(payload));
    },
    
    cacheDiscovery: (payload: Parameters<typeof cacheDiscoveryResult>[0]) => {
      dispatch(cacheDiscoveryResult(payload));
    },
    
    cacheOrders: (payload: Parameters<typeof cacheOrdersResult>[0]) => {
      dispatch(cacheOrdersResult(payload));
    },
    
    ...cacheInvalidator,
    
    performVerificationWithRateLimit: (payload: Parameters<typeof performVerificationWithRateLimit>[0]) => {
      return dispatch(performVerificationWithRateLimit(payload));
    },
  };
};
