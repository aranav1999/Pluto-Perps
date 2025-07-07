import { useState, useEffect } from 'react';
import { walletCustomizationService } from '@/shared/services/walletCustomizationService';

interface WalletCustomization {
  walletName: string;
  walletEmoji: string;
}

// Default emojis to choose from randomly
const DEFAULT_EMOJIS = ['😀', '😃', '😄', '😁', '😅', '😊', '🙂', '😉', '😍', '🥰', '😎', '🤩', '🥳', '😏', '🤓', '🤗', '😇', '🙃', '😋', '😛'];

const getRandomEmoji = (): string => {
  return DEFAULT_EMOJIS[Math.floor(Math.random() * DEFAULT_EMOJIS.length)];
};

export const useWalletCustomization = (walletAddress: string | null) => {
  const [walletCustomization, setWalletCustomization] = useState<WalletCustomization | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchWalletCustomization = async () => {
    if (!walletAddress) {
      setWalletCustomization({
        walletName: 'My Wallet',
        walletEmoji: getRandomEmoji(),
      });
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    
    try {
      const data = await walletCustomizationService.getWalletCustomization(walletAddress);
      setWalletCustomization({
        walletName: data.walletName || 'My Wallet',
        walletEmoji: data.walletEmoji || getRandomEmoji(),
      });
    } catch (err) {
      console.error('Error fetching wallet customization:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch wallet customization');
      // Set default values on error
      setWalletCustomization({
        walletName: 'My Wallet',
        walletEmoji: getRandomEmoji(),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWalletCustomization();
  }, [walletAddress]);

  const refreshCustomization = () => {
    fetchWalletCustomization();
  };

  return {
    walletCustomization: walletCustomization || { walletName: 'My Wallet', walletEmoji: '😀' },
    loading,
    error,
    refreshCustomization,
    isReady: !loading && walletCustomization !== null,
  };
}; 