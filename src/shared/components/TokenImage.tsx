import React, { useState, useMemo, useEffect } from 'react';
import { View, Image, Text } from 'react-native';
import { SvgUri } from 'react-native-svg';
import { getTokenImageUrl } from '@/shared/config/tokenMaps';
import { BIRDEYE_API_KEY } from '@env';

// Cache for token images to avoid repeated API calls
const tokenImageCache = new Map<string, string>();

interface TokenImageProps {
  symbol: string;
  size: number;
  style?: any;
  tokenAddress?: string; // Kept for potential future use, but symbol is primary
}

const TokenImage: React.FC<TokenImageProps> = ({
  symbol,
  size,
  style,
  tokenAddress,
}) => {
  const [hasError, setHasError] = useState(false);
  const [dynamicImageUrl, setDynamicImageUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Clean symbol for display purposes
  const cleanSymbol = useMemo(() => {
    let cleanedSymbol = 'SOL'; // Default fallback
    if (symbol && typeof symbol === 'string') {
      cleanedSymbol = symbol
        .trim()
        .toUpperCase()
        .replace(/^(1M|1K|1000)/, '')
        .replace(/-PERP$/, '')
        .replace(/\s+/g, '');
        
      if (!cleanedSymbol || cleanedSymbol.length === 0) {
        cleanedSymbol = 'SOL';
      }
    }
    return cleanedSymbol;
  }, [symbol]);

  // Fetch token image from Birdeye API for ALL tokens (except SOL)
  useEffect(() => {
    const fetchTokenImage = async () => {
      // Only skip if no token address (but always fetch for non-SOL tokens)
      if (!tokenAddress) {
        return;
      }

      // Check cache first
      if (tokenImageCache.has(tokenAddress)) {
        const cachedUrl = tokenImageCache.get(tokenAddress)!;
        if (cachedUrl) {
          setDynamicImageUrl(cachedUrl);
        }
        // If cached as empty string, skip API call but don't set dynamic URL
        return;
      }

      // Always try dynamic fetching for ALL tokens (including those with static mappings)
      // This ensures we get the most up-to-date logos from the API
      setIsLoading(true);
      try {
        const response = await fetch(
          `https://public-api.birdeye.so/defi/token_overview?address=${tokenAddress}`,
          {
            headers: {
              'X-API-KEY': BIRDEYE_API_KEY,
              'Accept': 'application/json',
            },
          }
        );

        if (response.ok) {
          const data = await response.json();
          if (data.success && data.data?.logoURI) {
            const logoUri = data.data.logoURI;
            setDynamicImageUrl(logoUri);
            tokenImageCache.set(tokenAddress, logoUri); // Cache the result
            console.log(`✅ Fetched dynamic image for ${symbol}:`, logoUri);
          } else {
            // Cache null result to avoid repeated failed attempts
            tokenImageCache.set(tokenAddress, '');
            console.log(`⚠️ No logoURI found for ${symbol} (${tokenAddress})`);
          }
        } else {
          // Cache failed result to avoid repeated attempts
          tokenImageCache.set(tokenAddress, '');
        }
      } catch (error) {
        console.warn(`Failed to fetch image for ${symbol}:`, error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchTokenImage();
  }, [tokenAddress, symbol]);

  // Determine final image URL
  const imageUrl = useMemo(() => {
    // Use dynamic URL if available (preferred for all tokens)
    if (dynamicImageUrl) {
      return dynamicImageUrl;
    }
    
    // Fall back to static mapping only while loading or if dynamic fetch failed
    return getTokenImageUrl(symbol, tokenAddress);
  }, [dynamicImageUrl, symbol, tokenAddress]);

  // Loading state
  if (isLoading) {
    return (
      <View
        style={[
          style,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: '#2C2C2E',
            justifyContent: 'center',
            alignItems: 'center',
            borderWidth: 1,
            borderColor: '#404040',
          },
        ]}
      >
        <Text
          style={{
            color: '#666666',
            fontSize: size * 0.3,
            fontWeight: 'bold',
          }}
        >
          ...
        </Text>
      </View>
    );
  }

  // Error fallback with better styling
  if (hasError) {
    return (
      <View
        style={[
          style,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: '#2C2C2E',
            justifyContent: 'center',
            alignItems: 'center',
            borderWidth: 1,
            borderColor: '#404040',
          },
        ]}
      >
        {/* Show first letter of symbol as fallback */}
        <Text
          style={{
            color: '#FFFFFF',
            fontSize: size * 0.4,
            fontWeight: 'bold',
            textAlign: 'center',
          }}
        >
          {cleanSymbol.charAt(0)}
        </Text>
      </View>
    );
  }

  // Safe check for SVG extension
  const isSvg = imageUrl && typeof imageUrl === 'string' && imageUrl.toLowerCase().endsWith('.svg');

  return isSvg ? (
    <SvgUri
      uri={imageUrl}
      width={size}
      height={size}
      style={style}
      onError={() => {
        console.warn(`Failed to load SVG image for token ${cleanSymbol}:`, imageUrl);
        setHasError(true);
      }}
    />
  ) : (
    <Image
      source={{ uri: imageUrl }}
      style={[
        style,
        {
          width: size,
          height: size,
          borderRadius: style?.borderRadius !== undefined ? style.borderRadius : size / 2,
        },
      ]}
      onError={() => {
        console.warn(`Failed to load image for token ${cleanSymbol}:`, imageUrl);
        setHasError(true);
      }}
    />
  );
};

export default TokenImage; 