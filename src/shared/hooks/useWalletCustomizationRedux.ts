import { useEffect, useCallback } from 'react';
import { useAppDispatch, useAppSelector } from './useReduxHooks';
import {
  fetchWalletCustomization,
  saveWalletCustomization as saveWalletCustomizationAction,
  updateWalletCustomization,
  clearError,
} from '@/shared/state/walletCustomization/reducer';
import type { WalletCustomization } from '@/shared/state/walletCustomization/reducer';

export const useWalletCustomizationRedux = (walletAddress: string | null) => {
  const dispatch = useAppDispatch();
  const walletCustomizationState = useAppSelector((state) => state.walletCustomization);

  // Get data for current wallet
  const walletData = walletAddress ? walletCustomizationState.data[walletAddress] : null;
  const loading = walletAddress ? (walletCustomizationState.loading[walletAddress] || false) : false;
  const error = walletAddress ? (walletCustomizationState.error[walletAddress] || null) : null;

  // Default values
  const defaultCustomization: WalletCustomization = {
    walletName: 'My Wallet',
    walletEmoji: '😀',
  };

  const walletCustomization = walletData || defaultCustomization;
  const isReady = !loading && walletData !== null;

  // Fetch data when wallet address changes
  useEffect(() => {
    if (walletAddress && !walletData && !loading) {
      dispatch(fetchWalletCustomization(walletAddress));
    }
  }, [walletAddress, walletData, loading, dispatch]);

  // Save customization function
  const saveCustomization = useCallback(
    async (walletName: string, walletEmoji: string) => {
      if (!walletAddress) {
        throw new Error('No wallet address provided');
      }

      // Optimistic update
      dispatch(updateWalletCustomization({
        walletAddress,
        walletName,
        walletEmoji,
      }));

      // Save to backend
      try {
        await dispatch(saveWalletCustomizationAction({
          walletAddress,
          walletName,
          walletEmoji,
        })).unwrap();
      } catch (error) {
        // Revert optimistic update on error by refetching
        dispatch(fetchWalletCustomization(walletAddress));
        throw error;
      }
    },
    [walletAddress, dispatch]
  );

  // Refresh data function
  const refreshCustomization = useCallback(() => {
    if (walletAddress) {
      dispatch(fetchWalletCustomization(walletAddress));
    }
  }, [walletAddress, dispatch]);

  // Clear error function
  const clearCustomizationError = useCallback(() => {
    if (walletAddress) {
      dispatch(clearError(walletAddress));
    }
  }, [walletAddress, dispatch]);

  return {
    walletCustomization,
    loading,
    error,
    isReady,
    saveCustomization,
    refreshCustomization,
    clearError: clearCustomizationError,
  };
}; 