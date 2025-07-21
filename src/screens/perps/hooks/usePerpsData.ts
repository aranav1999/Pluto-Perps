import { useState, useEffect, useMemo, useRef } from 'react';
import { Alert } from 'react-native';
import axios from 'axios';
import { DriftMarket, Markets24hApiResponse, transformMarkets24hToDriftMarket } from '@/shared/types/drift';
import { searchTokens } from '@/modules/data-module/services/tokenService';
import { getTokenImageFromBirdeye } from '@/shared/services/birdeyeBulkTokenService';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';
import { DEFAULT_IMAGES } from '@/shared/config/constants';
import { SUPPORTED_MARKET_INDICES } from '@/shared/config/markets';

// Extract just the symbols for easy reference
const SUPPORTED_MARKETS = SUPPORTED_MARKET_INDICES.map(m => m.symbol);

// Hardcoded token addresses for our supported markets
const HARDCODED_TOKEN_ADDRESSES: Record<string, string> = {
  'BTC': '9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E',
  'SOL': 'So11111111111111111111111111111111111111112',
  'ETH': '2FPyTwcZLUg1MDrwsyoP4D6s1tM7hAkHYRjkNb5w6Pxk',
  'SUI': 'F2mTaXqaokfqyWCYhUTTERkmyR9xpWaeCKbP8QPjSxRt',
  'WIF': 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  'TAO': 'AFbX8oGjGpmVFywbVouvhQSRmiW2aR1mohfahi4Y2AdB',
  'XRP': 'HfoQLWjFqK6D1vG6tYFqy5UGCyuKhxfgpTpXfvCvQE7e',
  'BNB': '9gP2kCy3wA1ctvYWQk75guqXuHfrEomqydHLtcTCqiLa',
  '1MBONK': 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  'HYPE': '2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv'
};

// Hardcoded token images for our supported markets
const HARDCODED_TOKEN_IMAGES: Record<string, any> = {
  'BTC': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E/logo.png',
  'SOL': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
  'ETH': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/2FPyTwcZLUg1MDrwsyoP4D6s1tM7hAkHYRjkNb5w6Pxk/logo.png',
  'SUI': 'https://pbs.twimg.com/profile_images/1928528183466373120/4xpp6RSr_400x400.jpg',
  'WIF': 'https://dd.dexscreener.com/ds-data/tokens/solana/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm.png',
  'TAO': 'https://s2.coinmarketcap.com/static/img/coins/64x64/22974.png',
  'XRP': 'https://pbs.twimg.com/profile_images/1864533793945640960/7aJUzLpc_400x400.jpg',
  'BNB': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9gP2kCy3wA1ctvYWQk75guqXuHfrEomqydHLtcTCqiLa/logo.png',
  '1MBONK': 'https://arweave.net/hQiPZOsRZXGXBJd_82PhVdlM_hACsT_q6wqwf5cSY7I',
  'HYPE': 'https://pbs.twimg.com/profile_images/1646991609416806408/vKLEZxhh_400x400.png',
  'SEND': DEFAULT_IMAGES.SENDlogo, // Use image from constants
  'USDC': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/logo.png'
};

// Create placeholder markets with hardcoded names and basic data - memoized to prevent recreation
// CRITICAL: Use actual market indices from Drift SDK, NOT array indices
const PLACEHOLDER_MARKETS: DriftMarket[] = SUPPORTED_MARKET_INDICES.map((marketConfig) => {
  const baseCurrency = marketConfig.baseAssetSymbol;
  return {
    ticker_id: marketConfig.symbol,
    base_currency: baseCurrency,
    quote_currency: 'USD',
    last_price: '0.00', // Placeholder price
    quote_volume: '0', // Placeholder volume
    product_type: 'PERP',
    contract_index: marketConfig.marketIndex, // ✅ FIXED: Use actual market index from Drift SDK
    // Add other required fields with placeholder values
    base_volume: '0',
    bid: '0.00',
    ask: '0.00',
    high: '0.00',
    low: '0.00',
    open: '0.00',
    timestamp: Date.now().toString(),
  } as any;
});

export const usePerpsData = () => {
  const [markets, setMarkets] = useState<DriftMarket[]>(PLACEHOLDER_MARKETS);
  const [isLoadingMarkets, setIsLoadingMarkets] = useState(false); // Start as false since we have placeholder data
  const [selectedMarket, setSelectedMarket] = useState<DriftMarket | null>(null);
  const [tokenAddresses] = useState<Record<string, string>>(HARDCODED_TOKEN_ADDRESSES);
  const [tokenImages] = useState<Record<string, string>>(HARDCODED_TOKEN_IMAGES);
  
  // Use ref to prevent multiple API calls
  const hasInitializedRef = useRef(false);
  const lastFetchTimeRef = useRef(0);

  // Memoize the initial selected market to prevent unnecessary re-renders
  const initialSelectedMarket = useMemo(() => {
    const solPerp = PLACEHOLDER_MARKETS.find((m) => m.ticker_id === 'SOL-PERP');
    return solPerp || PLACEHOLDER_MARKETS[0];
  }, []);

  // Set initial selected market from placeholder data - only once
  useEffect(() => {
    if (!selectedMarket && !hasInitializedRef.current) {
      setSelectedMarket(initialSelectedMarket);
      hasInitializedRef.current = true;
      console.log('PerpsScreen: Initial market set to:', initialSelectedMarket.ticker_id);
    }
  }, [selectedMarket, initialSelectedMarket]);

  // Fetch real market data in background - optimized to prevent multiple calls
  useEffect(() => {
    const fetchRealMarketData = async () => {
      // Prevent duplicate fetches within 10 seconds
      const now = Date.now();
      if (now - lastFetchTimeRef.current < 10000) {
        return;
      }
      lastFetchTimeRef.current = now;

      try {
        console.log('🔄 Fetching real market data in background...');
        
        // Check if we have prefetched data available
        const prefetchedData = dataPrefetchService.getPrefetchedData();
        
        if (prefetchedData.isReady && prefetchedData.markets) {
          console.log('✅ Using prefetched markets data, filtering for supported markets');
          
          // Filter prefetched data to only include our supported markets
          const filteredMarkets = prefetchedData.markets.filter((market) => 
            SUPPORTED_MARKETS.includes(market.ticker_id as any)
          );
          
          // Sort by our preferred order (BTC first, then SOL, etc.)
          const sortedMarkets = SUPPORTED_MARKETS.map(tickerId => 
            filteredMarkets.find(market => market.ticker_id === tickerId)
          ).filter(Boolean) as DriftMarket[];
          
          if (sortedMarkets.length > 0) {
            console.log('📊 Updating markets with real price data');
            setMarkets(prevMarkets => {
              // Only update if data actually changed
              const hasChanges = sortedMarkets.some((newMarket, index) => {
                const prevMarket = prevMarkets[index];
                return !prevMarket || prevMarket.last_price !== newMarket.last_price;
              });
              
              if (hasChanges) {
                return sortedMarkets;
              }
              return prevMarkets;
            });
            
            // Update selected market with real data if it exists
            setSelectedMarket(prevSelected => {
              if (prevSelected) {
                const updatedSelectedMarket = sortedMarkets.find(m => m.ticker_id === prevSelected.ticker_id);
                if (updatedSelectedMarket && updatedSelectedMarket.last_price !== prevSelected.last_price) {
                  return updatedSelectedMarket;
                }
              }
              return prevSelected;
            });
          }
          return;
        }
        
        // Fallback to fetching data if prefetch not ready
        console.log('⚠️ Prefetched data not ready, fetching from API...');
        
        const response = await axios.get<Markets24hApiResponse>(
          'https://mainnet-beta.api.drift.trade/markets24h',
        );
        
        // Transform and filter to only include our supported PERP markets
        const allPerpMarkets = response.data.data
          .filter(m => m.marketType.perp) // Only PERP markets
          .map(transformMarkets24hToDriftMarket); // Transform to DriftMarket format
          
        const filteredMarkets = allPerpMarkets.filter((market: DriftMarket) => 
          SUPPORTED_MARKETS.includes(market.ticker_id as any)
        );
        
        // Sort by our preferred order
        const sortedMarkets = SUPPORTED_MARKETS.map(tickerId => 
          filteredMarkets.find((market: DriftMarket) => market.ticker_id === tickerId)
        ).filter(Boolean) as DriftMarket[];
        
        if (sortedMarkets.length > 0) {
          console.log(`📊 Updated ${sortedMarkets.length} markets with real price data:`, sortedMarkets.map(m => `${m.ticker_id}: $${m.last_price}`));
          setMarkets(prevMarkets => {
            // Only update if data actually changed
            const hasChanges = sortedMarkets.some((newMarket, index) => {
              const prevMarket = prevMarkets[index];
              return !prevMarket || prevMarket.last_price !== newMarket.last_price;
            });
            
            if (hasChanges) {
              return sortedMarkets;
            }
            return prevMarkets;
          });
          
          // Update selected market with real data if it exists
          setSelectedMarket(prevSelected => {
            if (prevSelected) {
              const updatedSelectedMarket = sortedMarkets.find(m => m.ticker_id === prevSelected.ticker_id);
              if (updatedSelectedMarket && updatedSelectedMarket.last_price !== prevSelected.last_price) {
                return updatedSelectedMarket;
              }
            }
            return prevSelected;
          });
        }
      } catch (error) {
        console.error('Failed to fetch real market data:', error);
        // Don't show error alert since we have placeholder data - just log the error
        console.log('Using placeholder data due to API error');
      }
    };

    // Fetch real data after a short delay to allow UI to render first
    const timeoutId = setTimeout(fetchRealMarketData, 100);
    return () => clearTimeout(timeoutId);
  }, []); // Empty dependency array to prevent multiple calls

  // Stable market selection handler
  const handleSelectMarket = useMemo(() => {
    return (market: DriftMarket, onMarketChange?: () => void) => {
      console.log('PerpsScreen: Market selected:', market.ticker_id);
      
      // Reset price state before changing market to prevent stale data
      if (onMarketChange) {
        onMarketChange();
      }
      
      setSelectedMarket(market);
    };
  }, []);

  // Return memoized values to prevent unnecessary re-renders
  return useMemo(() => ({
    markets,
    isLoadingMarkets,
    selectedMarket,
    tokenAddresses,
    tokenImages,
    handleSelectMarket,
  }), [markets, isLoadingMarkets, selectedMarket, tokenAddresses, tokenImages, handleSelectMarket]);
}; 