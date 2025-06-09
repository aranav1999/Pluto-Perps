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

interface BirdeyeApiResponse {
  success: boolean;
  data: {
    totalValueInUSD: number;
    items: Array<{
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
    }>;
  };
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
      const url = `https://public-api.birdeye.so/v1/wallet/token_list`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-API-KEY': BIRDEYE_API_KEY,
          'Content-Type': 'application/json',
        },
        // Add wallet address and network as query parameters
      });

      if (!response.ok) {
        throw new Error(`Birdeye API error: ${response.status} ${response.statusText}`);
      }

      const data: BirdeyeApiResponse = await response.json();
      
      if (!data.success) {
        throw new Error('Birdeye API returned unsuccessful response');
      }

      const processedPortfolio: BirdeyePortfolioData = {
        totalValueInUSD: data.data.totalValueInUSD || 0,
        tokens: data.data.items?.map(item => ({
          address: item.address,
          symbol: item.symbol,
          name: item.name,
          decimals: item.decimals,
          logoURI: item.logoURI,
          balance: item.balance,
          balanceInUSD: item.balanceInUSD,
          priceInUSD: item.priceInUSD,
          change24h: item.change24h,
          change24hPercent: item.change24hPercent,
        })) || [],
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