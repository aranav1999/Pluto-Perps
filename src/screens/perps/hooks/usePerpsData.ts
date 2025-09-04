import { useState, useEffect, useMemo, useRef } from 'react';
import { Alert } from 'react-native';
import axios from 'axios';
import { 
  DriftMarket, 
  Markets24hApiResponse, 
  transformMarkets24hToDriftMarket,
  PerpMarketAccountsApiResponse,
  getValidMarketIndices 
} from '@/shared/types/drift';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';
import { TOKEN_ADDRESSES, TOKEN_IMAGES } from '@/shared/config/tokenMaps';
import { FALLBACK_MARKET_INDICES } from '@/shared/config/markets';

// ✅ REMOVED: No longer filtering to only supported markets - use ALL markets
// const SUPPORTED_MARKETS = SUPPORTED_MARKET_INDICES.map(m => m.symbol);

// Create placeholder markets with hardcoded names and basic data - memoized to prevent recreation
// CRITICAL: Use actual market indices from Drift SDK, NOT array indices
const PLACEHOLDER_MARKETS: DriftMarket[] = FALLBACK_MARKET_INDICES.map((marketConfig) => {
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
  const [tokenAddresses] = useState<Record<string, string>>(TOKEN_ADDRESSES);
  const [tokenImages] = useState<Record<string, string>>(TOKEN_IMAGES);
  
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
          console.log('✅ Using prefetched markets data - ALL MARKETS (no filtering)');
          
          // ✅ UPDATED: Use ALL markets from prefetch, no filtering
          const allMarkets = prefetchedData.markets as DriftMarket[];
          
          // Sort by volume (highest first) instead of hardcoded order
          const sortedMarkets = allMarkets.sort((a, b) => 
            parseFloat(b.quote_volume || '0') - parseFloat(a.quote_volume || '0')
          );
          
          if (sortedMarkets.length > 0) {
            console.log(`📊 Updating markets with real price data: ${sortedMarkets.length} markets`);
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
        console.log('⚠️ Prefetched data not ready, fetching with perpmarketaccounts filtering...');
        
        let sortedMarkets: DriftMarket[] = [];
        
        try {
          // Fetch valid market indices from perpmarketaccounts API first
          const perpMarketAccountsResponse = await axios.get<PerpMarketAccountsApiResponse>(
            'https://mainnet-beta.api.drift.trade/stats/perpmarketaccounts'
          );
          
          const validMarketIndices = getValidMarketIndices(perpMarketAccountsResponse.data.result);
          console.log(`🔍 Found ${validMarketIndices.size} valid markets from perpmarketaccounts API`);
          
          // Fetch markets from markets24h API
          const response = await axios.get<Markets24hApiResponse>(
            'https://mainnet-beta.api.drift.trade/markets24h',
          );
          
          // Transform and filter PERP markets based on valid market indices
          const allPerpMarkets = response.data.data
            .filter(m => m.marketType.perp) // Only PERP markets
            .filter(m => validMarketIndices.has(m.marketIndex)) // Filter by valid market indices
            .map(transformMarkets24hToDriftMarket); // Transform to DriftMarket format
            
          // Use filtered markets, sorted by volume
          sortedMarkets = allPerpMarkets.sort((a, b) => 
            parseFloat(b.quote_volume || '0') - parseFloat(a.quote_volume || '0')
          );
          
        } catch (filterError) {
          console.error('❌ Failed to fetch with filtering, falling back to unfiltered:', filterError);
          
          // Final fallback: fetch without filtering
          const response = await axios.get<Markets24hApiResponse>(
            'https://mainnet-beta.api.drift.trade/markets24h',
          );
          
          const allPerpMarkets = response.data.data
            .filter(m => m.marketType.perp) // Only PERP markets
            .map(transformMarkets24hToDriftMarket); // Transform to DriftMarket format
            
          sortedMarkets = allPerpMarkets.sort((a, b) => 
            parseFloat(b.quote_volume || '0') - parseFloat(a.quote_volume || '0')
          );
        }
        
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