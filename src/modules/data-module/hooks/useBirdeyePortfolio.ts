import { useState, useEffect, useCallback, useMemo } from 'react';
import { BIRDEYE_API_KEY } from '@env';

export interface BirdeyeToken {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI?: string;
  balance: string;
  balanceInUSD: number;
  priceInUSD: number;
  change24h?: number;
  change24hPercent?: number;
}

export interface BirdeyePortfolioData {
  totalValueInUSD: number;
  tokens: BirdeyeToken[];
}



/**
 * Hook to fetch wallet portfolio data using Birdeye API
 */
export function useBirdeyePortfolio(walletAddress?: string) {
  const [portfolio, setPortfolio] = useState<BirdeyePortfolioData>({
    totalValueInUSD: 0,
    tokens: [],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPortfolioData = useCallback(async () => {
    if (!walletAddress || !BIRDEYE_API_KEY) {
      console.warn('Missing wallet address or Birdeye API key');
      return;
    }
    
    setLoading(true);
    setError(null);
    
    try {
      const url = `https://public-api.birdeye.so/v1/wallet/token_list?wallet=${walletAddress}&chain=solana`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-API-KEY': BIRDEYE_API_KEY,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Birdeye API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      
      // Check if the response indicates success
      if (data.success === false) {
        throw new Error(`Birdeye API error: ${data.message || 'Unknown error'}`);
      }

      // Handle Birdeye API response structure (same as Redux implementation)
      let tokens = [];
      let totalValue = 0;

      if (data.data) {
        totalValue = data.data.totalUsd || 0;
        tokens = data.data.items || [];
      } else if (Array.isArray(data)) {
        tokens = data;
      } else if (data.items) {
        tokens = data.items;
        totalValue = data.totalUsd || 0;
      }

      // Process tokens with proper address normalization
      const processedTokens = tokens.map((item: any) => {
        // Normalize SOL address
        let address = item.address || item.mint || item.token_address;
        if (item.symbol === 'SOL' || 
            address === 'So11111111111111111111111111111111111111111' ||
            address === 'solana' || 
            address === 'native') {
          address = 'So11111111111111111111111111111111111111112'; // Use standard SOL address
        }
        
        return {
          address,
          symbol: item.symbol || item.token_symbol || 'UNKNOWN',
          name: item.name || item.token_name || item.symbol || 'Unknown Token',
          decimals: item.decimals || 9,
          logoURI: item.logoURI || item.icon || item.image,
          balance: item.uiAmount ? item.uiAmount.toString() : (item.balance || '0'),
          balanceInUSD: item.valueUsd || item.usd_value || item.value_usd || 0,
          priceInUSD: item.priceUsd || item.price || item.price_usd || 0,
          change24h: 0,
          change24hPercent: 0,
        };
      });

      const processedPortfolio: BirdeyePortfolioData = {
        totalValueInUSD: totalValue,
        tokens: processedTokens,
      };

      setPortfolio(processedPortfolio);
    } catch (err: any) {
      console.error('Birdeye portfolio fetch error:', err);
      setError(err.message || 'Failed to fetch portfolio from Birdeye');
      setPortfolio({
        totalValueInUSD: 0,
        tokens: [],
      });
    } finally {
      setLoading(false);
    }
  }, [walletAddress]);

  useEffect(() => {
    if (!walletAddress) {
      setPortfolio({
        totalValueInUSD: 0,
        tokens: [],
      });
      return;
    }

    fetchPortfolioData();
  }, [walletAddress, fetchPortfolioData]);

  return useMemo(() => ({
    portfolio,
    loading,
    error,
    refetch: fetchPortfolioData,
  }), [portfolio, loading, error, fetchPortfolioData]);
} 