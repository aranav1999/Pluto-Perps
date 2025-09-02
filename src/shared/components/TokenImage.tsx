import React, { useState, useMemo, useEffect } from 'react';
import { View, Image, Text } from 'react-native';
import { SvgUri } from 'react-native-svg';
import FastImage from 'react-native-fast-image';
import { getTokenImageUrl } from '@/shared/config/tokenMaps';
import { marketImageService } from '@/shared/services/marketImageService';
import { enhancedImageCache } from '@/shared/services/enhancedImageCache';
import { base64ImageCache } from '@/shared/services/base64ImageCache';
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

  // Check if we should use Birdeye API - only for tokens NOT in static maps
  useEffect(() => {
    const fetchTokenImage = async () => {
      // Skip if no token address
      if (!tokenAddress) {
        return;
      }

      // ✅ ENHANCED: Check enhanced cache first for immediate availability
      const isMarketImageAvailable = enhancedImageCache.isImageAvailable(cleanSymbol);

      if (isMarketImageAvailable) {
        // We have a cached market image, don't use Birdeye API
        return;
      }

      const staticImageUrl = getTokenImageUrl(symbol, tokenAddress);
      const isDefaultFallback = staticImageUrl === getTokenImageUrl('SOL'); // Check if it fell back to SOL

      if (!isDefaultFallback) {
        // We have a specific static mapping, don't use Birdeye API
        console.log(`✅ Using static image mapping for ${symbol}: ${staticImageUrl}`);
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

      // Only fetch from Birdeye for tokens without static mappings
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

  // ✅ OPTIMIZED: Determine final image URL with Base64 cache priority
  const imageUrl = useMemo(() => {
    // 1. HIGHEST PRIORITY: Base64 cache (instant loading)
    const base64Data = base64ImageCache.getBase64Image(cleanSymbol);
    if (base64Data) {
      return base64Data;
    }

    // 2. Enhanced cache for URLs
    if (enhancedImageCache.isImageAvailable(cleanSymbol)) {
      const cacheUrl = enhancedImageCache.getImageUrl(cleanSymbol);
      if (cacheUrl) {
        // Background Base64 caching for non-SVGs
        if (!cacheUrl.toLowerCase().includes('.svg') && !base64ImageCache.isImageAvailable(cleanSymbol)) {
          base64ImageCache.cacheImageFromUrl(cleanSymbol, cacheUrl);
        }
        return cacheUrl;
      }
    }

    // 3. Static mapping from tokenMaps
    const staticImageUrl = getTokenImageUrl(symbol, tokenAddress);
    const isDefaultFallback = staticImageUrl === getTokenImageUrl('SOL');

    if (!isDefaultFallback) {
      // Background Base64 caching for non-SVGs
      if (!staticImageUrl.toLowerCase().includes('.svg') && !base64ImageCache.isImageAvailable(cleanSymbol)) {
        base64ImageCache.cacheImageFromUrl(cleanSymbol, staticImageUrl);
      }
      return staticImageUrl;
    }

    // 4. Dynamic URL from Birdeye if available
    if (dynamicImageUrl) {
      // Background Base64 caching for non-SVGs
      if (!dynamicImageUrl.toLowerCase().includes('.svg') && !base64ImageCache.isImageAvailable(cleanSymbol)) {
        base64ImageCache.cacheImageFromUrl(cleanSymbol, dynamicImageUrl);
      }
      return dynamicImageUrl;
    }

    // 5. Final fallback to static mapping (SOL)
    return staticImageUrl;
  }, [cleanSymbol, dynamicImageUrl, symbol, tokenAddress]);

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

  // ✅ IMPROVED: Better SVG detection (handles both .svg extension and SVG data URLs)
  const isSvg = imageUrl && typeof imageUrl === 'string' &&
    (imageUrl.toLowerCase().includes('.svg') || imageUrl.startsWith('data:image/svg+xml'));

  return isSvg ? (
    <SvgUri
      uri={imageUrl}
      width={size}
      height={size}
      style={style}
      onError={() => {
        // Reduced logging for betting markets to prevent spam
        if (!cleanSymbol.includes('BET')) {
          console.warn(`Failed to load SVG image for token ${cleanSymbol}:`, imageUrl);
        }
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
        // Reduced logging for betting markets to prevent spam
        if (!cleanSymbol.includes('BET')) {
          console.warn(`Failed to load image for token ${cleanSymbol}:`, imageUrl);
        }
        setHasError(true);
      }}
    />
  );
};

export default TokenImage; 