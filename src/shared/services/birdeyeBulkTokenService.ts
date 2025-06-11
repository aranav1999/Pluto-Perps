/**
 * Birdeye Bulk Token Service
 * Efficiently fetches multiple token details and images using Birdeye's bulk APIs
 */

export interface BirdeyeBulkTokenInfo {
  address: string;
  decimals: number;
  name: string;
  symbol: string;
  logoURI: string;
  icon?: string;
  priceUsd: number;
  balance?: number;
  uiAmount?: number;
  valueUsd?: number;
  chainId?: string;
  mc?: number; // Market cap
  liquidity?: number;
  v24hChangePercent?: number;
  v24hUSD?: number;
  lastTradeUnixTime?: number;
}

export interface BulkTokenResponse {
  success: boolean;
  data: {
    tokens: BirdeyeBulkTokenInfo[];
    totalCount: number;
  };
}

export interface WalletTokenResponse {
  success: boolean;
  data: {
    items: BirdeyeBulkTokenInfo[];
    total: number;
  };
}

// Cache for bulk token data
const bulkTokenCache = new Map<string, {
  data: BirdeyeBulkTokenInfo[];
  timestamp: number;
}>();

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const BIRDEYE_API_KEY = '9084650ca8444af1b7ddf30c134e0bd5';

/**
 * Fetch all tokens in a wallet with their metadata and images
 */
export const fetchWalletTokensWithImages = async (walletAddress: string): Promise<BirdeyeBulkTokenInfo[]> => {
  const cacheKey = `wallet_${walletAddress}`;
  const cached = bulkTokenCache.get(cacheKey);
  
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    console.log('📦 Using cached wallet tokens for:', walletAddress);
    return cached.data;
  }

  try {
    const url = `https://public-api.birdeye.so/v1/wallet/token_list?wallet=${walletAddress}`;
    
    console.log('🔍 Fetching wallet tokens from Birdeye:', url);
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-API-KEY': BIRDEYE_API_KEY,
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Birdeye API error: ${response.status}`);
    }

    const data: WalletTokenResponse = await response.json();
    
    if (!data.success || !data.data?.items) {
      throw new Error('Invalid response from Birdeye API');
    }

    // Process and normalize the token data
    const processedTokens: BirdeyeBulkTokenInfo[] = data.data.items.map(token => ({
      address: token.address,
      decimals: token.decimals,
      name: token.name,
      symbol: token.symbol,
      logoURI: token.logoURI || token.icon || '',
      icon: token.icon,
      priceUsd: token.priceUsd || 0,
      balance: token.balance,
      uiAmount: token.uiAmount,
      valueUsd: token.valueUsd,
      chainId: token.chainId,
    }));

    // Cache the result
    bulkTokenCache.set(cacheKey, {
      data: processedTokens,
      timestamp: Date.now(),
    });

    console.log('✅ Successfully fetched', processedTokens.length, 'wallet tokens from Birdeye');
    return processedTokens;
  } catch (error) {
    console.error('❌ Failed to fetch wallet tokens from Birdeye:', error);
    throw error;
  }
};

/**
 * Fetch token metadata for specific token addresses
 */
export const fetchTokensMetadata = async (tokenAddresses: string[]): Promise<Map<string, BirdeyeBulkTokenInfo>> => {
  const result = new Map<string, BirdeyeBulkTokenInfo>();
  const uncachedTokens: string[] = [];
  
  // Check cache first
  tokenAddresses.forEach(address => {
    const cached = bulkTokenCache.get(`token_${address}`);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      if (cached.data.length > 0) {
        result.set(address, cached.data[0]);
      }
    } else {
      uncachedTokens.push(address);
    }
  });

  if (uncachedTokens.length === 0) {
    console.log('📦 All tokens found in cache');
    return result;
  }

  // Fetch each token individually using the single token endpoint
  console.log('🔍 Fetching', uncachedTokens.length, 'token metadata individually from Birdeye');
  
  const fetchPromises = uncachedTokens.map(async (address) => {
    try {
      const url = `https://public-api.birdeye.so/defi/v3/token/meta-data/single?address=${address}&chain=solana`;
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-API-KEY': BIRDEYE_API_KEY,
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        console.warn(`⚠️ Failed to fetch metadata for ${address}: ${response.status}`);
        return null;
      }

      const data = await response.json();
      
      if (!data.success || !data.data) {
        console.warn(`⚠️ Invalid response for ${address}:`, data);
        return null;
      }

      const tokenData = data.data;
      const processedToken: BirdeyeBulkTokenInfo = {
        address: tokenData.address || address,
        decimals: tokenData.decimals || 9,
        name: tokenData.name || 'Unknown Token',
        symbol: tokenData.symbol || 'UNKNOWN',
        logoURI: tokenData.logo_uri || '',
        priceUsd: 0, // Price requires separate market data call
        mc: 0,
        liquidity: 0,
        v24hChangePercent: 0,
        v24hUSD: 0,
        lastTradeUnixTime: 0,
      };

      // Cache individual token
      bulkTokenCache.set(`token_${address}`, {
        data: [processedToken],
        timestamp: Date.now(),
      });

      return { address, token: processedToken };
    } catch (error) {
      console.warn(`⚠️ Error fetching metadata for ${address}:`, error);
      return null;
    }
  });

  try {
    const results = await Promise.allSettled(fetchPromises);
    
    results.forEach((promiseResult) => {
      if (promiseResult.status === 'fulfilled' && promiseResult.value) {
        const { address, token } = promiseResult.value;
        result.set(address, token);
      }
    });

    console.log('✅ Successfully fetched metadata for', result.size, 'out of', uncachedTokens.length, 'tokens from Birdeye');
    return result;
  } catch (error) {
    console.error('❌ Failed to fetch token metadata from Birdeye:', error);
    throw error;
  }
};

/**
 * Get token image URL with fallback
 */
export const getTokenImageFromBirdeye = async (tokenAddress: string): Promise<string | null> => {
  try {
    const metadata = await fetchTokensMetadata([tokenAddress]);
    const tokenData = metadata.get(tokenAddress);
    return tokenData?.logoURI || null;
  } catch (error) {
    console.warn('Failed to get token image from Birdeye:', error);
    return null;
  }
};

/**
 * Preload token images for better UX
 */
export const preloadWalletTokenImages = async (walletAddress: string): Promise<void> => {
  try {
    await fetchWalletTokensWithImages(walletAddress);
    console.log('🖼️ Preloaded token images for wallet:', walletAddress);
  } catch (error) {
    console.warn('Failed to preload wallet token images:', error);
  }
};

/**
 * Get token info for transaction displays
 */
export const getTransactionTokenInfo = async (
  tokenAddresses: string[]
): Promise<Map<string, BirdeyeBulkTokenInfo>> => {
  return await fetchTokensMetadata(tokenAddresses);
};

/**
 * Clear cache (useful for testing or manual refresh)
 */
export const clearBulkTokenCache = (): void => {
  bulkTokenCache.clear();
  console.log('🗑️ Cleared bulk token cache');
}; 