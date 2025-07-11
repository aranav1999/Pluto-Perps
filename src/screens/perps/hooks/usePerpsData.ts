import { useState, useEffect } from 'react';
import { Alert } from 'react-native';
import axios from 'axios';
import { DriftMarket } from '@/shared/types/drift';
import { searchTokens } from '@/modules/data-module/services/tokenService';
import { getTokenImageFromBirdeye } from '@/shared/services/birdeyeBulkTokenService';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';

export const usePerpsData = () => {
  const [markets, setMarkets] = useState<DriftMarket[]>([]);
  const [isLoadingMarkets, setIsLoadingMarkets] = useState(true);
  const [selectedMarket, setSelectedMarket] = useState<DriftMarket | null>(null);
  const [tokenAddresses, setTokenAddresses] = useState<Record<string, string>>({});
  const [tokenImages, setTokenImages] = useState<Record<string, string>>({});

  // Fetch markets and token data
  useEffect(() => {
    const fetchMarkets = async () => {
      try {
        setIsLoadingMarkets(true);
        
        // Check if we have prefetched data available
        const prefetchedData = dataPrefetchService.getPrefetchedData();
        
        if (prefetchedData.isReady && prefetchedData.markets && prefetchedData.tokenAddresses && prefetchedData.tokenImages) {
          console.log('✅ Using prefetched markets data');
          
          // Use prefetched data
          setMarkets(prefetchedData.markets);
          setTokenAddresses(prefetchedData.tokenAddresses);
          setTokenImages(prefetchedData.tokenImages);
          
          // Set initial market
          if (prefetchedData.markets.length > 0) {
            const solPerp = prefetchedData.markets.find((m) => m.ticker_id === 'SOL-PERP');
            setSelectedMarket(solPerp || prefetchedData.markets[0]);
            console.log('PerpsScreen: Initial market set to:', solPerp?.ticker_id || prefetchedData.markets[0]?.ticker_id);
          }
          
          setIsLoadingMarkets(false);
          return;
        }
        
        // Fallback to fetching data if prefetch not ready
        console.log('⚠️ Prefetched data not ready, fetching markets...');
        
        const response = await axios.get<{ contracts: DriftMarket[] }>(
          'https://data.api.drift.trade/contracts',
        );
        const perpMarkets = response.data.contracts
          .filter((m) => m.product_type === 'PERP')
          .sort(
            (a, b) => parseFloat(b.quote_volume) - parseFloat(a.quote_volume),
          )
          .slice(0, 10);
        setMarkets(perpMarkets);

        const symbols = perpMarkets.map((m) => m.base_currency);
        const uniqueSymbols = [...new Set(symbols)];
        
        // Known token addresses for perp markets
        const knownTokenAddresses: Record<string, string> = {
          'SOL': 'So11111111111111111111111111111111111111112',
          'ETH': '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs',
          'BTC': '9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E',
          'XRP': 'Ga2AXHpfAF6mv2ekZwcsJFqu7wB4NV331qNH7fW9Nst8',
          'SUI': 'BJUH9GJLaMSLV1E7B3SQLCy9eCfyr6zsrwGcpS2MkqR1',
          '1MBONK': 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
          'WIF': 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
          'HYPE': 'HYP3HUP5PaQo2X6BagXgG5XK46Ckv6Pv6J4XPLj9rQoQ',
          'JUP': 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
          'USDC': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
          'TRUMP-WIN-2024-BET': 'HUxHaPfmVjppmmA3LNZgMJVgCLBhXbPCBqEaWbBLFYGn' // Prediction market token
        };

        const addresses: Record<string, string> = {};
        for (const symbol of uniqueSymbols) {
          // Check known addresses first
          if (knownTokenAddresses[symbol]) {
            addresses[symbol] = knownTokenAddresses[symbol];
            console.log(`📍 Token Address (Known) - ${symbol}: ${knownTokenAddresses[symbol]}`);
          } else {
            // Search for unknown tokens
            try {
              const results = await searchTokens({ keyword: symbol, limit: 1 });
              if (results.length > 0) {
                addresses[symbol] = results[0].address;
                console.log(`📍 Token Address (Search) - ${symbol}: ${results[0].address}`);
              } else {
                console.log(`⚠️ No address found for ${symbol}`);
              }
            } catch (error) {
              console.log(`❌ Failed to search for ${symbol}:`, error);
            }
          }
        }
        setTokenAddresses(addresses);

        // Fetch and log image URLs for all tokens
        const imageUrls: Record<string, string> = {};
        for (const [symbol, address] of Object.entries(addresses)) {
          try {
            const imageUrl = await getTokenImageFromBirdeye(address);
            if (imageUrl) {
              imageUrls[symbol] = imageUrl;
              console.log(`🖼️ Image URL - ${symbol}: ${imageUrl}`);
            } else {
              console.log(`⚠️ No image URL returned for ${symbol}`);
            }
          } catch (error) {
            console.log(`❌ Failed to get image for ${symbol}:`, error);
          }
        }
        setTokenImages(imageUrls);
        console.log('🎯 All Token Image URLs:', imageUrls);

        if (perpMarkets.length > 0) {
          const solPerp = perpMarkets.find((m) => m.ticker_id === 'SOL-PERP');
          setSelectedMarket(solPerp || perpMarkets[0]);
          console.log('PerpsScreen: Initial market set to:', solPerp?.ticker_id || perpMarkets[0]?.ticker_id);
        }
      } catch (error) {
        console.error('Failed to fetch markets:', error);
        Alert.alert('Error', 'Failed to load markets. Please try again.');
      } finally {
        setIsLoadingMarkets(false);
      }
    };

    fetchMarkets();
  }, []);

  // Load token images for all markets (this effect runs when markets change)
  useEffect(() => {
    const loadTokenImages = async () => {
      if (markets.length === 0) return;

      console.log('🖼️ Loading token images for all markets...');
      const images: Record<string, string> = {};

      // Get all unique symbols from markets
      const symbols = [...new Set(markets.map((m) => m.base_currency))];
      
      const imagePromises = symbols.map(async (symbol) => {
        try {
          // Use the token address if we have it, otherwise try to fetch the image by symbol
          const address = tokenAddresses[symbol];
          if (address) {
            const imageUrl = await getTokenImageFromBirdeye(address);
            return { symbol, imageUrl };
          } else {
            console.warn(`No token address found for ${symbol}`);
            return { symbol, imageUrl: null };
          }
        } catch (error) {
          console.warn(`Failed to load image for ${symbol}:`, error);
          return { symbol, imageUrl: null };
        }
      });

      const results = await Promise.allSettled(imagePromises);
      
      results.forEach((result) => {
        if (result.status === 'fulfilled' && result.value.imageUrl) {
          images[result.value.symbol] = result.value.imageUrl;
          console.log(`✅ Loaded image for ${result.value.symbol}`);
        }
      });

      setTokenImages(images);
      console.log('🖼️ Completed loading images for', Object.keys(images).length, 'tokens');
    };

    loadTokenImages();
  }, [markets, tokenAddresses]); // Run when markets or token addresses change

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