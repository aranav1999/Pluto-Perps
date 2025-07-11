import { useState, useEffect } from 'react';
import { Alert } from 'react-native';
import axios from 'axios';
import { DriftMarket } from '@/shared/types/drift';
import { searchTokens } from '@/modules/data-module/services/tokenService';
import { getTokenImageFromBirdeye } from '@/shared/services/birdeyeBulkTokenService';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';

// Hardcoded configuration for the 10 specific markets we want to support
const SUPPORTED_MARKETS = [
  'BTC-PERP',
  'SOL-PERP', 
  'ETH-PERP',
  'SUI-PERP',
  'WIF-PERP',
  'TAO-PERP',
  'XRP-PERP',
  'BNB-PERP',
  '1MBONK-PERP',
  'HYPE-PERP'
] as const;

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
const HARDCODED_TOKEN_IMAGES: Record<string, string> = {
  'BTC': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E/logo.png',
  'SOL': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
  'ETH': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/2FPyTwcZLUg1MDrwsyoP4D6s1tM7hAkHYRjkNb5w6Pxk/logo.png',
  'SUI': 'https://pbs.twimg.com/profile_images/1928528183466373120/4xpp6RSr_400x400.jpg',
  'WIF': 'https://dd.dexscreener.com/ds-data/tokens/solana/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm.png',
  'TAO': 'https://s2.coinmarketcap.com/static/img/coins/64x64/22974.png',
  'XRP': 'https://pbs.twimg.com/profile_images/1864533793945640960/7aJUzLpc_400x400.jpg',
  'BNB': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9gP2kCy3wA1ctvYWQk75guqXuHfrEomqydHLtcTCqiLa/logo.png',
  '1MBONK': 'https://arweave.net/hQiPZOsRZXGXBJd_82PhVdlM_hACsT_q6wqwf5cSY7I',
  'HYPE': 'https://pbs.twimg.com/profile_images/1646991609416806408/vKLEZxhh_400x400.png'
};

// Create placeholder markets with hardcoded names and basic data
const createPlaceholderMarkets = (): DriftMarket[] => {
  return SUPPORTED_MARKETS.map((tickerId, index) => {
    const baseCurrency = tickerId.replace('-PERP', '');
    return {
      ticker_id: tickerId,
      base_currency: baseCurrency,
      quote_currency: 'USD',
      last_price: '0.00', // Placeholder price
      quote_volume: '0', // Placeholder volume
      product_type: 'PERP',
      contract_index: index,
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
};

export const usePerpsData = () => {
  const [markets, setMarkets] = useState<DriftMarket[]>(createPlaceholderMarkets());
  const [isLoadingMarkets, setIsLoadingMarkets] = useState(false); // Start as false since we have placeholder data
  const [selectedMarket, setSelectedMarket] = useState<DriftMarket | null>(null);
  const [tokenAddresses, setTokenAddresses] = useState<Record<string, string>>(HARDCODED_TOKEN_ADDRESSES);
  const [tokenImages, setTokenImages] = useState<Record<string, string>>(HARDCODED_TOKEN_IMAGES);

  // Set initial selected market from placeholder data
  useEffect(() => {
    const placeholderMarkets = createPlaceholderMarkets();
    const solPerp = placeholderMarkets.find((m) => m.ticker_id === 'SOL-PERP');
    setSelectedMarket(solPerp || placeholderMarkets[0]);
    console.log('PerpsScreen: Initial market set to:', solPerp?.ticker_id || placeholderMarkets[0]?.ticker_id);
  }, []);

  // Fetch real market data in background
  useEffect(() => {
    const fetchRealMarketData = async () => {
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
            setMarkets(sortedMarkets);
            
            // Update selected market with real data if it exists
            const currentSelectedTicker = selectedMarket?.ticker_id;
            if (currentSelectedTicker) {
              const updatedSelectedMarket = sortedMarkets.find(m => m.ticker_id === currentSelectedTicker);
              if (updatedSelectedMarket) {
                setSelectedMarket(updatedSelectedMarket);
              }
            }
          }
          return;
        }
        
        // Fallback to fetching data if prefetch not ready
        console.log('⚠️ Prefetched data not ready, fetching from API...');
        
        const response = await axios.get<{ contracts: DriftMarket[] }>(
          'https://data.api.drift.trade/contracts',
        );
        
        // Filter to only include our supported markets
        const allPerpMarkets = response.data.contracts.filter((m) => m.product_type === 'PERP');
        const filteredMarkets = allPerpMarkets.filter((market) => 
          SUPPORTED_MARKETS.includes(market.ticker_id as any)
        );
        
        // Sort by our preferred order
        const sortedMarkets = SUPPORTED_MARKETS.map(tickerId => 
          filteredMarkets.find(market => market.ticker_id === tickerId)
        ).filter(Boolean) as DriftMarket[];
        
        if (sortedMarkets.length > 0) {
          console.log(`📊 Updated ${sortedMarkets.length} markets with real price data:`, sortedMarkets.map(m => `${m.ticker_id}: $${m.last_price}`));
          setMarkets(sortedMarkets);
          
          // Update selected market with real data if it exists
          const currentSelectedTicker = selectedMarket?.ticker_id;
          if (currentSelectedTicker) {
            const updatedSelectedMarket = sortedMarkets.find(m => m.ticker_id === currentSelectedTicker);
            if (updatedSelectedMarket) {
              setSelectedMarket(updatedSelectedMarket);
            }
          }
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
  }, [selectedMarket?.ticker_id]);

  // No longer needed - using hardcoded token images

  const handleSelectMarket = (market: DriftMarket, onMarketChange?: () => void) => {
    console.log('PerpsScreen: Market selected:', market.ticker_id);
    
    // Reset price state before changing market to prevent stale data
    if (onMarketChange) {
      onMarketChange();
    }
    
    setSelectedMarket(market);
  };

  return {
    markets,
    isLoadingMarkets,
    selectedMarket,
    tokenAddresses,
    tokenImages,
    handleSelectMarket,
  };
}; 