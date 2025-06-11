/**
 * Token Image Service
 * Provides token images from various sources with fallbacks
 */

export interface TokenImageInfo {
  uri: string;
  symbol: string;
  name?: string;
}

// Well-known token images (hardcoded as backup)
const WELL_KNOWN_TOKENS: Record<string, TokenImageInfo> = {
  'So11111111111111111111111111111111111111112': {
    uri: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
    symbol: 'SOL',
    name: 'Solana'
  },
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': {
    uri: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/logo.png',
    symbol: 'USDC',
    name: 'USD Coin'
  },
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB': {
    uri: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB/logo.svg',
    symbol: 'USDT',
    name: 'Tether USD'
  },
  'SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa': {
    uri: 'https://bafkreidbv4xyzmhnyj5p5bv2dr2nldctxmlpuy53ilkd2hwqj5reuv5uxm.ipfs.nftstorage.link/',
    symbol: 'SEND',
    name: 'SEND'
  }
};

// Cache for token metadata
const tokenImageCache = new Map<string, TokenImageInfo | null>();

/**
 * Get token image URI for a given token address and symbol
 */
export const getTokenImageUri = async (
  tokenAddress: string, 
  symbol: string
): Promise<string | null> => {
  // Check cache first
  if (tokenImageCache.has(tokenAddress)) {
    const cached = tokenImageCache.get(tokenAddress);
    return cached?.uri || null;
  }

  try {
    // Check well-known tokens first
    if (WELL_KNOWN_TOKENS[tokenAddress]) {
      const tokenInfo = WELL_KNOWN_TOKENS[tokenAddress];
      tokenImageCache.set(tokenAddress, tokenInfo);
      return tokenInfo.uri;
    }

    // Try Jupiter token list API
    const jupiterResponse = await fetch(`https://tokens.jup.ag/token/${tokenAddress}`);
    if (jupiterResponse.ok) {
      const tokenData = await jupiterResponse.json();
      if (tokenData.logoURI) {
        const tokenInfo: TokenImageInfo = {
          uri: tokenData.logoURI,
          symbol: tokenData.symbol || symbol,
          name: tokenData.name
        };
        tokenImageCache.set(tokenAddress, tokenInfo);
        return tokenInfo.uri;
      }
    }

    // Try Solana token registry
    const registryResponse = await fetch(
      `https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/${tokenAddress}/logo.png`
    );
    if (registryResponse.ok) {
      const tokenInfo: TokenImageInfo = {
        uri: registryResponse.url,
        symbol,
      };
      tokenImageCache.set(tokenAddress, tokenInfo);
      return registryResponse.url;
    }

    // Try with .svg extension
    const svgResponse = await fetch(
      `https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/${tokenAddress}/logo.svg`
    );
    if (svgResponse.ok) {
      const tokenInfo: TokenImageInfo = {
        uri: svgResponse.url,
        symbol,
      };
      tokenImageCache.set(tokenAddress, tokenInfo);
      return svgResponse.url;
    }

    // Cache miss
    tokenImageCache.set(tokenAddress, null);
    return null;
  } catch (error) {
    console.warn('Failed to fetch token image for', symbol, error);
    tokenImageCache.set(tokenAddress, null);
    return null;
  }
};

/**
 * Get a fallback icon based on token symbol
 */
export const getFallbackTokenIcon = (symbol: string): string => {
  // Generate a consistent color based on symbol
  const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8'];
  const charCode = symbol.charCodeAt(0) || 65;
  const colorIndex = charCode % colors.length;
  
  return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="${colors[colorIndex]}"/><text x="20" y="26" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="white" text-anchor="middle">${symbol.substring(0, 3).toUpperCase()}</text></svg>`;
};

/**
 * Preload token images for better UX
 */
export const preloadTokenImages = async (tokens: Array<{ address: string; symbol: string }>) => {
  const promises = tokens.map(token => getTokenImageUri(token.address, token.symbol));
  await Promise.allSettled(promises);
}; 