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
        const addresses: Record<string, string> = {};
        for (const symbol of uniqueSymbols) {
          const results = await searchTokens({ keyword: symbol, limit: 1 });
          if (results.length > 0) {
            addresses[symbol] = results[0].address;
            console.log(`📍 Token Address - ${symbol}: ${results[0].address}`);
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

  // Load token images
  useEffect(() => {
    const loadTokenImages = async () => {
      const tokenAddresses = {
        'Solana': 'So11111111111111111111111111111111111111112',
        'USDC': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        'SEND': 'SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa',
      };

      const imagePromises = Object.entries(tokenAddresses).map(async ([tokenName, address]) => {
        try {
          const imageUrl = await getTokenImageFromBirdeye(address);
          return { tokenName, imageUrl };
        } catch (error) {
          console.warn(`Failed to load image for ${tokenName}:`, error);
          return { tokenName, imageUrl: null };
        }
      });

      const results = await Promise.allSettled(imagePromises);
      const images: Record<string, string> = {};

      results.forEach((result) => {
        if (result.status === 'fulfilled' && result.value.imageUrl) {
          images[result.value.tokenName] = result.value.imageUrl;
        }
      });

      setTokenImages(images);
    };

    loadTokenImages();
  }, []);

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