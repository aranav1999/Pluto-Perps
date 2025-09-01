import React, { useState, useMemo, useEffect, useRef } from 'react';
import { View, Image, Text } from 'react-native';
import { SvgUri } from 'react-native-svg';
import { getTokenImageUrl } from '@/shared/config/tokenMaps';
import { enhancedImageCache } from '@/shared/services/enhancedImageCache';
import { base64ImageCache } from '@/shared/services/base64ImageCache';

interface TokenImageProps {
    symbol: string;
    size: number;
    style?: any;
    tokenAddress?: string;
}

const TokenImageOptimized: React.FC<TokenImageProps> = ({
    symbol,
    size,
    style,
    tokenAddress,
}) => {
    const [hasError, setHasError] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [base64Data, setBase64Data] = useState<string | null>(null);
    const isMountedRef = useRef(true);

    // Clean symbol for consistent processing
    const cleanSymbol = useMemo(() => {
        return symbol.replace(/^(1M|1K|1000)/, '').replace(/-PERP$/, '').toLowerCase();
    }, [symbol]);

    // ✅ OPTIMIZED: Immediate Base64 check (synchronous)
    const cachedBase64 = useMemo(() => {
        return base64ImageCache.getBase64Image(cleanSymbol);
    }, [cleanSymbol]);

    // ✅ OPTIMIZED: Get final image source with priority order and format detection
    const imageInfo = useMemo(() => {
        // 1. First priority: Base64 cached data (instant) - only for non-SVGs
        if (cachedBase64) {
            return { uri: cachedBase64, isSvg: false };
        }

        // 2. Second priority: Base64 data from state - only for non-SVGs
        if (base64Data) {
            return { uri: base64Data, isSvg: false };
        }

        // 3. Third priority: Enhanced cache URL
        if (enhancedImageCache.isImageAvailable(cleanSymbol)) {
            const cacheUrl = enhancedImageCache.getImageUrl(cleanSymbol);
            if (cacheUrl) {
                const isSvg = cacheUrl.toLowerCase().includes('.svg');
                // Trigger background Base64 caching for future use (non-SVGs only)
                if (!isSvg && !base64ImageCache.isImageAvailable(cleanSymbol)) {
                    base64ImageCache.cacheImageFromUrl(cleanSymbol, cacheUrl);
                }
                return { uri: cacheUrl, isSvg };
            }
        }

        // 4. Fourth priority: Static token mapping
        const staticImageUrl = getTokenImageUrl(symbol, tokenAddress);
        const isDefaultFallback = staticImageUrl === getTokenImageUrl('SOL');

        if (!isDefaultFallback) {
            const isSvg = staticImageUrl.toLowerCase().includes('.svg');
            // Trigger background Base64 caching for static images (non-SVGs only)
            if (!isSvg && !base64ImageCache.isImageAvailable(cleanSymbol)) {
                base64ImageCache.cacheImageFromUrl(cleanSymbol, staticImageUrl);
            }
            return { uri: staticImageUrl, isSvg };
        }

        return null;
    }, [cachedBase64, base64Data, cleanSymbol, symbol, tokenAddress]);

    // ✅ ENHANCED: Background Base64 caching for future instant loading (non-SVGs only)
    useEffect(() => {
        const cacheInBackground = async () => {
            if (!isMountedRef.current) return;

            // Skip if already cached or loading
            if (base64ImageCache.isImageAvailable(cleanSymbol) || isLoading) {
                return;
            }

            // Get URL to cache
            let urlToCache: string | null = null;

            if (enhancedImageCache.isImageAvailable(cleanSymbol)) {
                const cacheUrl = enhancedImageCache.getImageUrl(cleanSymbol);
                // Only cache non-SVGs
                if (cacheUrl && !cacheUrl.toLowerCase().includes('.svg')) {
                    urlToCache = cacheUrl;
                }
            } else {
                const staticImageUrl = getTokenImageUrl(symbol, tokenAddress);
                const isDefaultFallback = staticImageUrl === getTokenImageUrl('SOL');
                // Only cache non-SVGs and non-fallback
                if (!isDefaultFallback && !staticImageUrl.toLowerCase().includes('.svg')) {
                    urlToCache = staticImageUrl;
                }
            }

            if (urlToCache) {
                setIsLoading(true);
                const success = await base64ImageCache.cacheImageFromUrl(cleanSymbol, urlToCache);

                if (success && isMountedRef.current) {
                    const newBase64Data = base64ImageCache.getBase64Image(cleanSymbol);
                    if (newBase64Data) {
                        setBase64Data(newBase64Data);
                    }
                }

                if (isMountedRef.current) {
                    setIsLoading(false);
                }
            }
        };

        cacheInBackground();
    }, [cleanSymbol, symbol, tokenAddress, isLoading]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    // Handle image load error
    const handleImageError = () => {
        if (!isMountedRef.current) return;

        // Reduced logging for betting markets to prevent spam
        if (!cleanSymbol.includes('BET')) {
            console.warn(`Failed to load image for token ${cleanSymbol}`, imageInfo?.uri);
        }
        setHasError(true);
    };

    // Loading state
    if (isLoading && !imageInfo) {
        return (
            <View
                style={[
                    style,
                    {
                        width: size,
                        height: size,
                        borderRadius: size / 2,
                        backgroundColor: '#1C1C1E',
                        justifyContent: 'center',
                        alignItems: 'center',
                    },
                ]}
            >
                <View
                    style={{
                        width: size * 0.6,
                        height: size * 0.6,
                        borderRadius: (size * 0.6) / 2,
                        backgroundColor: '#2C2C2E',
                    }}
                />
            </View>
        );
    }

    // Error fallback
    if (hasError || !imageInfo) {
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
                        color: '#FFFFFF',
                        fontSize: size * 0.4,
                        fontWeight: 'bold',
                        textAlign: 'center',
                    }}
                >
                    {cleanSymbol.charAt(0).toUpperCase()}
                </Text>
            </View>
        );
    }

    // ✅ OPTIMIZED: Render image with proper SVG vs bitmap handling
    if (imageInfo.isSvg) {
        return (
            <SvgUri
                uri={imageInfo.uri}
                width={size}
                height={size}
                style={style}
                onError={handleImageError}
            />
        );
    }

    return (
        <Image
            source={{ uri: imageInfo.uri }}
            style={[
                style,
                {
                    width: size,
                    height: size,
                    borderRadius: style?.borderRadius !== undefined ? style.borderRadius : size / 2,
                },
            ]}
            onError={handleImageError}
            // Better performance settings
            resizeMode="cover"
            defaultSource={undefined} // Remove default source for better performance
        />
    );
};

export default TokenImageOptimized;
