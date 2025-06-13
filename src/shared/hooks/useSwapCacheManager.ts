import { useEffect, useRef } from 'react';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { swapDataCache } from '@/shared/services/swapDataCache';

/**
 * Hook to manage swap cache and handle user state changes
 */
export function useSwapCacheManager() {
  const authState = useAppSelector(state => state.auth);
  const lastUserAddressRef = useRef<string | null>(null);

  // Handle user login/logout
  useEffect(() => {
    const currentUserAddress = authState.address;
    const previousUserAddress = lastUserAddressRef.current;

    // User logged in
    if (currentUserAddress && currentUserAddress !== previousUserAddress) {
      console.log('[SwapCacheManager] User logged in, loading balances...');
      
      // Load user balances for default tokens
      swapDataCache.loadUserBalances(currentUserAddress);
      lastUserAddressRef.current = currentUserAddress;
    }
    
    // User logged out
    if (!currentUserAddress && previousUserAddress) {
      console.log('[SwapCacheManager] User logged out, clearing user data...');
      swapDataCache.clearUserData();
      lastUserAddressRef.current = null;
    }
  }, [authState.address]);

  // Return cache status
  return {
    isReady: swapDataCache.isReady(),
    currentUserAddress: authState.address,
  };
} 