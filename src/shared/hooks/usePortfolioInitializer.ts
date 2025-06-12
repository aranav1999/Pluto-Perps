import { useEffect, useRef } from 'react';
import { useAppSelector, useAppDispatch } from './useReduxHooks';
import { fetchAllPortfolioData, clearPortfolioData, loadHiddenTokens } from '@/shared/state/portfolio/reducer';

/**
 * Hook to initialize and manage portfolio data fetching
 * This should be called at the app level to ensure portfolio data is available throughout the app
 */
export function usePortfolioInitializer() {
  const dispatch = useAppDispatch();
  const walletAddress = useAppSelector((state) => state.auth.address);
  const isLoggedIn = useAppSelector((state) => state.auth.isLoggedIn);
  const lastWalletAddress = useRef<string | null>(null);
  const hasLoadedHiddenTokens = useRef<boolean>(false);

  // Load hidden tokens once when the hook first runs
  useEffect(() => {
    if (!hasLoadedHiddenTokens.current) {
      console.log('🔐 Loading hidden tokens from storage');
      dispatch(loadHiddenTokens());
      hasLoadedHiddenTokens.current = true;
    }
  }, [dispatch]);

  useEffect(() => {
    // If user logs out or no wallet address, clear portfolio data
    if (!isLoggedIn || !walletAddress) {
      if (lastWalletAddress.current) {
        dispatch(clearPortfolioData());
        lastWalletAddress.current = null;
      }
      return;
    }

    // If wallet address changed, fetch new portfolio data
    if (walletAddress !== lastWalletAddress.current) {
      lastWalletAddress.current = walletAddress;
      
      // Fetch all portfolio data (Helius + Birdeye + SOL price)
      dispatch(fetchAllPortfolioData(walletAddress));
    }
  }, [walletAddress, isLoggedIn, dispatch]);

  // Return a function to manually refresh portfolio data
  const refreshPortfolio = () => {
    if (walletAddress) {
      dispatch(fetchAllPortfolioData(walletAddress));
    }
  };

  return { refreshPortfolio };
} 