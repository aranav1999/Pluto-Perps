import React, { useState, useMemo, useEffect } from 'react';
import { View, Image, Text } from 'react-native';
import { SvgUri } from 'react-native-svg';
import FastImage from 'react-native-fast-image';
import { getTokenImageUrl } from '@/shared/config/tokenMaps';
import { enhancedImageCache } from '@/shared/services/enhancedImageCache';
import { BIRDEYE_API_KEY } from '@env';

// ✅ ENHANCED: Legacy cache kept for Birdeye API results
const tokenImageCache = new Map<string, string>();

interface TokenImageProps {
    symbol: string;
    size: number;
    style?: any;
    tokenAddress?: string;
}

const TokenImageEnhanced: React.FC<TokenImageProps> = ({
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

    // ✅ ENHANCED: Fetch Birdeye images only for tokens not in enhanced cache or static maps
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
                const marketImageUrl = enhancedImageCache.getImageUrl(cleanSymbol);
                console.log(`✅ Using enhanced cached image for ${symbol}: ${marketImageUrl}`);
                return;
            }

            const staticImageUrl = getTokenImageUrl(symbol, tokenAddress);
            const isDefaultFallback = staticImageUrl === getTokenImageUrl('SOL'); // Check if it fell back to SOL

            if (!isDefaultFallback) {
                // We have a specific static mapping, don't use Birdeye API
                console.log(`✅ Using static image mapping for ${symbol}: ${staticImageUrl}`);
                return;
            }

            // Check Birdeye cache first
            if (tokenImageCache.has(tokenAddress)) {
                const cachedUrl = tokenImageCache.get(tokenAddress)!;
                if (cachedUrl) {
                    setDynamicImageUrl(cachedUrl);
                }
                return;
            }

            // Only fetch from Birdeye for tokens without static mappings or enhanced cache
            setIsLoading(true);
            try {
                const response = await fetch(
                    `https://public-api.birdeye.so/v1/token/${tokenAddress}?chain=solana`,
                    {
                        headers: {
                            'X-API-KEY': BIRDEYE_API_KEY,
                        },
                    }
                );

                if (response.ok) {
                    const data = await response.json();
                    const logoUri = data?.data?.logoURI;

                    if (logoUri && logoUri.trim() !== '') {
                        console.log(`✅ Fetched dynamic image for ${symbol}: ${logoUri}`);
                        setDynamicImageUrl(logoUri);
                        tokenImageCache.set(tokenAddress, logoUri);
                    } else {
                        tokenImageCache.set(tokenAddress, '');
                    }
                } else {
                    tokenImageCache.set(tokenAddress, '');
                }
            } catch (error) {
                console.warn(`Failed to fetch image for ${symbol}:`, error);
                tokenImageCache.set(tokenAddress, '');
            } finally {
                setIsLoading(false);
            }
        };

        fetchTokenImage();
    }, [tokenAddress, symbol, cleanSymbol]);

    // ✅ ENHANCED: Determine final image URL with enhanced caching priority
    const imageUrl = useMemo(() => {
        // 1. Enhanced cache first (fastest, persistent across sessions)
        if (enhancedImageCache.isImageAvailable(cleanSymbol)) {
            return enhancedImageCache.getImageUrl(cleanSymbol);
        }

        // 2. Try static mapping from tokenMaps
        const staticImageUrl = getTokenImageUrl(symbol, tokenAddress);
        const isDefaultFallback = staticImageUrl === getTokenImageUrl('SOL');

        // If we have a specific static mapping, use it
        if (!isDefaultFallback) {
            return staticImageUrl;
        }

        // 3. Use dynamic URL from Birdeye if available
        if (dynamicImageUrl) {
            return dynamicImageUrl;
        }

        // 4. Try enhanced cache URL even if not marked as available (for loading states)
        const enhancedCacheUrl = enhancedImageCache.getImageUrl(cleanSymbol);
        if (enhancedCacheUrl !== staticImageUrl) {
            return enhancedCacheUrl;
        }

        // 5. Final fallback to static mapping (SOL)
        return staticImageUrl;
    }, [cleanSymbol, symbol, tokenAddress, dynamicImageUrl]);

    // ✅ ENHANCED: Determine image format for optimal rendering
    const imageFormat = useMemo(() => {
        if (imageUrl.includes('.svg')) return 'svg';
        if (imageUrl.includes('.webp')) return 'webp';
        return 'bitmap';
    }, [imageUrl]);

    // Show error state if we couldn't load the image
    if (hasError && !isLoading) {
        return (
            <View
                style={[
                    {
                        width: size,
                        height: size,
                        borderRadius: size / 2,
                        backgroundColor: '#f0f0f0',
                        justifyContent: 'center',
                        alignItems: 'center',
                    },
                    style,
                ]}>
                <Text style={{ fontSize: size * 0.4, color: '#999' }}>
                    {cleanSymbol.charAt(0)}
                </Text>
            </View>
        );
    }

    // ✅ ENHANCED: Use appropriate image component based on format and caching strategy
    const renderImage = () => {
        if (imageFormat === 'svg') {
            return (
                <SvgUri
                    uri={imageUrl}
                    width={size}
                    height={size}
                    onError={() => {
                        console.warn(`❌ Failed to load SVG image for ${symbol}: ${imageUrl}`);
                        setHasError(true);
                    }}
                />
            );
        }

        // ✅ ENHANCED: Use FastImage for better caching of bitmap images
        if (imageFormat === 'webp' || imageUrl.includes('birdeye') || imageUrl.includes('coingecko')) {
            return (
                <FastImage
                    source={{
                        uri: imageUrl,
                        priority: FastImage.priority.high,
                        cache: FastImage.cacheControl.immutable,
                    }}
                    style={{
                        width: size,
                        height: size,
                        borderRadius: size / 2,
                    }}
                    onError={() => {
                        console.warn(`❌ Failed to load FastImage for ${symbol}: ${imageUrl}`);
                        setHasError(true);
                    }}
                    resizeMode={FastImage.resizeMode.cover}
                />
            );
        }

        // Default React Native Image for other cases
        return (
            <Image
                source={{ uri: imageUrl }}
                style={{
                    width: size,
                    height: size,
                    borderRadius: size / 2,
                }}
                onError={() => {
                    console.warn(`❌ Failed to load standard image for ${symbol}: ${imageUrl}`);
                    setHasError(true);
                }}
                resizeMode="cover"
            />
        );
    };

    return (
        <View
            style={[
                {
                    width: size,
                    height: size,
                    borderRadius: size / 2,
                    overflow: 'hidden',
                    backgroundColor: 'transparent',
                },
                style,
            ]}>
            {renderImage()}
        </View>
    );
};

export default TokenImageEnhanced;
