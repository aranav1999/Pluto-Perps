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

  // Default values with random image
  const getRandomEmojiImage = (): string => {
    const randomIndex = Math.floor(Math.random() * 15);
    return `emoji_${randomIndex}`;
  };

  const defaultCustomization: WalletCustomization = {
    walletName: 'My Wallet',
    walletEmoji: getRandomEmojiImage(),
  };

  const walletCustomization = walletData || defaultCustomization;
  const isReady = !loading && walletData !== null;

  // Fetch data when wallet address changes and auto-assign random image if needed
  useEffect(() => {
    if (walletAddress && !walletData && !loading) {
      dispatch(fetchWalletCustomization(walletAddress));
    }
  }, [walletAddress, walletData, loading, dispatch]);

  // Auto-save random emoji if user has no emoji set or has old emoji characters
  useEffect(() => {
    const autoAssignRandomEmoji = async () => {
      if (walletAddress && walletData) {
        const { walletEmoji } = walletData;
        
        // Check if user needs a new image: no emoji, empty, or not from sendEmojis set
        const needsNewImage = !walletEmoji || 
                              walletEmoji === '' || 
                              !walletEmoji.startsWith('emoji_');
        
        if (needsNewImage) {
          const randomEmoji = getRandomEmojiImage();
          console.log('Auto-assigning random emoji:', randomEmoji, 'for wallet:', walletAddress.substring(0, 8), 'replacing:', walletEmoji);
          try {
            await saveCustomization(walletData.walletName || 'My Wallet', randomEmoji);
            console.log('Successfully auto-saved random emoji');
          } catch (error) {
            console.warn('Failed to auto-save random emoji:', error);
          }
        }
      }
    };

    autoAssignRandomEmoji();
  }, [walletAddress, walletData, saveCustomization]);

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