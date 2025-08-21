import { useEffect, useState } from 'react';
import { tradingViewPreloaderManager } from '@/shared/components/TradingViewPreloader';

export interface PreloadedTradingViewState {
  isPrewarmed: boolean;
}

/**
 * Hook to check if TradingView WebView has been pre-warmed
 * 
 * This hook:
 * 1. Subscribes to the preloader manager state
 * 2. Indicates if the chart has been pre-warmed for faster loading
 * 3. Helps TradingViewChart optimize its loading behavior
 */
export const usePreloadedTradingView = (): PreloadedTradingViewState => {
  const [isPrewarmed, setIsPrewarmed] = useState(false);

  useEffect(() => {
    // Subscribe to preloader manager updates
    const unsubscribe = tradingViewPreloaderManager.subscribe((prewarmed) => {
      setIsPrewarmed(prewarmed);
    });

    // Get initial state
    const initialPrewarmed = tradingViewPreloaderManager.getPrewarmedState();
    setIsPrewarmed(initialPrewarmed);

    return unsubscribe;
  }, []);

  return {
    isPrewarmed,
  };
};