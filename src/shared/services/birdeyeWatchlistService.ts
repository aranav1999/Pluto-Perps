/**
 * Birdeye Watchlist Service
 * Fetches bulk token data for watchlist tokens using Birdeye's multi-token APIs
 */

import { BIRDEYE_API_KEY } from '@env';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';

export interface WatchlistTokenData {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI: string;
  price: number;
  priceChange24h: number;
  marketCap: number;
  liquidity: number;
  volume24h: number;
}

export interface BirdeyeMultiPriceResponse {
  success: boolean;
  data: {
    [address: string]: {
      value: number;
      updateUnixTime: number;
      updateHumanTime: string;
      priceChange24h: number;
    };
  };
}

export interface BirdeyeMultiMetadataResponse {
  success: boolean;
  data: {
    [address: string]: {
      address: string;
      decimals: number;
      name: string;
      symbol: string;
      logoURI: string;
    };
  };
}

export interface BirdeyeTokenOverviewResponse {
  success: boolean;
  data: {
    address: string;
    decimals: number;
    symbol: string;
    name: string;
    logoURI: string;
    mc: number;
    liquidity: number;
    v24hUSD: number;
    priceChange24h: number;
    price: number;
  };
}

// Cache for token data
const watchlistTokenCache = new Map<string, {
  data: WatchlistTokenData[];
  timestamp: number;
}>();

const CACHE_TTL = 2 * 60 * 1000; // 2 minutes for watchlist data

/**
 * Fetch bulk price data for multiple tokens
 */
const fetchMultiTokenPrices = async (addresses: string[]): Promise<Map<string, any>> => {
  const result = new Map();
  
  try {
    // Birdeye multi-price API supports up to 50 tokens
    const chunks = [];
    for (let i = 0; i < addresses.length; i += 50) {
      chunks.push(addresses.slice(i, i + 50));
    }

    for (const chunk of chunks) {
      const addressList = chunk.join(',');
      const url = `https://public-api.birdeye.so/defi/v3/token/multi-price?list_address=${addressList}`;
      
      console.log(`🔍 Fetching multi-token prices for ${chunk.length} tokens from Birdeye`);
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-API-KEY': BIRDEYE_API_KEY,
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        console.warn(`⚠️ Failed to fetch multi-token prices: ${response.status}`);
        continue;
      }

      const data: BirdeyeMultiPriceResponse = await response.json();
      
      if (data.success && data.data) {
        Object.entries(data.data).forEach(([address, priceData]) => {
          result.set(address, priceData);
        });
      }
    }
  } catch (error) {
    console.error('❌ Error fetching multi-token prices:', error);
  }

  return result;
};

/**
 * Fetch metadata for multiple tokens
 */
const fetchMultiTokenMetadata = async (addresses: string[]): Promise<Map<string, any>> => {
  const result = new Map();
  
  try {
    // Process in chunks of 50
    const chunks = [];
    for (let i = 0; i < addresses.length; i += 50) {
      chunks.push(addresses.slice(i, i + 50));
    }

    for (const chunk of chunks) {
      const addressList = chunk.join(',');
      const url = `https://public-api.birdeye.so/defi/v3/token/meta-data/multiple?list_address=${addressList}`;
      
      console.log(`🔍 Fetching multi-token metadata for ${chunk.length} tokens from Birdeye`);
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-API-KEY': BIRDEYE_API_KEY,
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        console.warn(`⚠️ Failed to fetch multi-token metadata: ${response.status}`);
        continue;
      }

      const data: BirdeyeMultiMetadataResponse = await response.json();
      
      if (data.success && data.data) {
        Object.entries(data.data).forEach(([address, metadata]) => {
          result.set(address, metadata);
        });
      }
    }
  } catch (error) {
    console.error('❌ Error fetching multi-token metadata:', error);
  }

  return result;
};

/**
 * Fetch token overview data (includes market cap, liquidity, volume)
 */
const fetchTokenOverviewData = async (address: string): Promise<any> => {
  try {
    const url = `https://public-api.birdeye.so/defi/token_overview?address=${address}`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-API-KEY': BIRDEYE_API_KEY,
        'Accept': 'application/json',
        'x-chain': 'solana',
      },
    });

    if (!response.ok) {
      return null;
    }

    const data: BirdeyeTokenOverviewResponse = await response.json();
    
    if (data.success && data.data) {
      return data.data;
    }
  } catch (error) {
    console.warn(`⚠️ Error fetching token overview for ${address}:`, error);
  }

  return null;
};

/**
 * Main function to fetch complete watchlist token data
 */
export const fetchWatchlistTokenData = async (addresses: string[]): Promise<WatchlistTokenData[]> => {
  if (addresses.length === 0) {
    return [];
  }

  const cacheKey = addresses.sort().join(',');
  const cached = watchlistTokenCache.get(cacheKey);
  
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    console.log('📦 Using cached watchlist token data for', addresses.length, 'tokens');
    return cached.data;
  }

  try {
    console.log('🔍 Fetching watchlist token data for', addresses.length, 'tokens');
    
    // Fetch price and metadata in parallel
    const [priceData, metadataData] = await Promise.all([
      fetchMultiTokenPrices(addresses),
      fetchMultiTokenMetadata(addresses)
    ]);

    // For tokens missing metadata or detailed data, fetch individual overviews
    const missingDataTokens = addresses.filter(addr => 
      !metadataData.has(addr) || !priceData.has(addr)
    );

    const overviewPromises = missingDataTokens.map(addr => 
      fetchTokenOverviewData(addr).then(data => ({ address: addr, data }))
    );
    
    const overviewResults = await Promise.allSettled(overviewPromises);
    const overviewData = new Map();
    
    overviewResults.forEach(result => {
      if (result.status === 'fulfilled' && result.value.data) {
        overviewData.set(result.value.address, result.value.data);
      }
    });

    // Combine all data
    const tokenData: WatchlistTokenData[] = addresses.map(address => {
      const metadata = metadataData.get(address);
      const price = priceData.get(address);
      const overview = overviewData.get(address);

      // Use overview data as primary source, fallback to individual sources
      const tokenInfo = overview || {};
      
      return {
        address,
        symbol: metadata?.symbol || tokenInfo.symbol || 'UNKNOWN',
        name: metadata?.name || tokenInfo.name || 'Unknown Token',
        decimals: metadata?.decimals || tokenInfo.decimals || 9,
        logoURI: metadata?.logoURI || tokenInfo.logoURI || '',
        price: price?.value || tokenInfo.price || 0,
        priceChange24h: price?.priceChange24h || tokenInfo.priceChange24h || 0,
        marketCap: tokenInfo.mc || 0,
        liquidity: tokenInfo.liquidity || 0,
        volume24h: tokenInfo.v24hUSD || 0,
      };
    }).filter(token => token.symbol !== 'UNKNOWN'); // Filter out tokens with no data

    // Cache the result
    watchlistTokenCache.set(cacheKey, {
      data: tokenData,
      timestamp: Date.now(),
    });

    console.log('✅ Successfully fetched watchlist data for', tokenData.length, 'tokens');
    return tokenData;
  } catch (error) {
    console.error('❌ Failed to fetch watchlist token data:', error);
    return [];
  }
};

/**
 * Convert WatchlistTokenData to TokenInfo format for compatibility
 */
export const convertWatchlistTokenToTokenInfo = (watchlistToken: WatchlistTokenData): TokenInfo => {
  return {
    address: watchlistToken.address,
    symbol: watchlistToken.symbol,
    name: watchlistToken.name,
    decimals: watchlistToken.decimals,
    logoURI: watchlistToken.logoURI,
  };
};

/**
 * Convert WatchlistTokenData to SearchScreen compatible format
 */
export const convertWatchlistTokenToDisplayToken = (watchlistToken: WatchlistTokenData) => {
  return {
    address: watchlistToken.address,
    symbol: watchlistToken.symbol,
    name: watchlistToken.name,
    logoURI: watchlistToken.logoURI,
    price: watchlistToken.price,
    priceChange24h: watchlistToken.priceChange24h,
    marketCap: watchlistToken.marketCap,
    liquidity: watchlistToken.liquidity,
    volume24h: watchlistToken.volume24h,
  };
};

/**
 * Clear cache (useful for testing or manual refresh)
 */
export const clearWatchlistTokenCache = (): void => {
  watchlistTokenCache.clear();
  console.log('🗑️ Cleared watchlist token cache');
};

/**
 * Get cache info for debugging
 */
export const getWatchlistCacheInfo = () => {
  return {
    size: watchlistTokenCache.size,
    keys: Array.from(watchlistTokenCache.keys()),
  };
};