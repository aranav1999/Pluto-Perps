import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import Svg, { Path, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';
import COLORS from '@/assets/colors';
import { useTokenPriceHistory } from './useTokenPriceHistory';

interface IsolatedTokenGraphProps {
    tokenAddress: string;
    width?: number | string;
    height?: number;
    strokeWidth?: number;
    delayMs?: number;
}

const IsolatedTokenGraph: React.FC<IsolatedTokenGraphProps> = ({
    tokenAddress,
    width = "100%",
    height = 30,
    strokeWidth = 1.5,
    delayMs = 0,
}) => {
    const [isReady, setIsReady] = useState(false);
    const [localData, setLocalData] = useState<{ data: number[], isPositive: boolean } | null>(null);
    const hasFetched = useRef(false);
    const hasAnimated = useRef(false); // Track if animation has already completed
    const isInitialized = useRef(false); // Track if component is initialized

    // Use a smaller numeric width for path calculation to center the graph better
    const numericWidth = typeof width === 'string' ? 150 : width;

    // Animation value for fade-in effect - start at 1 if already animated
    const fadeAnim = useRef(new Animated.Value(hasAnimated.current ? 1 : 0)).current;

    const { fetchTokenPriceHistory, getTokenPriceHistory } = useTokenPriceHistory();

    // Initialize component only once
    useEffect(() => {
        if (!isInitialized.current) {
            isInitialized.current = true;

            // Check if we already have cached data
            const existingData = getTokenPriceHistory(tokenAddress);
            if (existingData && existingData.data.length > 0) {
                console.log(`📊 Component initialized with cached data for ${tokenAddress}`);
                setLocalData(existingData);
                setIsReady(true);
                hasAnimated.current = true;
                fadeAnim.setValue(1); // Start visible if data already exists
                return;
            }

            // Otherwise start the delay process
            if (delayMs > 0) {
                const timer = setTimeout(() => {
                    console.log(`🎨 Graph ready for token: ${tokenAddress} (delay: ${delayMs}ms)`);
                    setIsReady(true);
                }, delayMs);
                return () => clearTimeout(timer);
            } else {
                setIsReady(true);
            }
        }
    }, []); // Empty dependency array - only run once

    // Fetch price history when ready (only if not already fetched)
    useEffect(() => {
        if (isReady && tokenAddress && !hasFetched.current && !localData) {
            hasFetched.current = true;

            console.log(`🚀 Starting graph data fetch for: ${tokenAddress}`);

            // Fetch the data
            fetchTokenPriceHistory(tokenAddress);

            // Check for existing data first
            const existingData = getTokenPriceHistory(tokenAddress);
            if (existingData && existingData.data.length > 0) {
                console.log(`📊 Found existing data for ${tokenAddress}:`, existingData.data.length, 'points');
                setLocalData(existingData);
                return;
            }

            // Check periodically for data (without causing parent re-renders)
            const checkInterval = setInterval(() => {
                const priceData = getTokenPriceHistory(tokenAddress);
                if (priceData && priceData.data.length > 0) {
                    console.log(`✨ Graph data loaded for ${tokenAddress}:`, priceData.data.length, 'points');
                    setLocalData(priceData);
                    clearInterval(checkInterval);
                }
            }, 100);

            // Clean up after 10 seconds if no data
            const timeout = setTimeout(() => {
                console.log(`⏰ Graph data timeout for ${tokenAddress}`);
                clearInterval(checkInterval);
            }, 10000);

            return () => {
                clearInterval(checkInterval);
                clearTimeout(timeout);
            };
        }
    }, [isReady, tokenAddress, fetchTokenPriceHistory, getTokenPriceHistory, localData]);

    // Trigger fade-in animation when data becomes available (only if not already animated)
    useEffect(() => {
        if (localData && localData.data.length > 0 && !hasAnimated.current) {
            hasAnimated.current = true;
            console.log(`🎭 Starting fade-in animation for ${tokenAddress}`);
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 800, // 800ms fade-in duration
                useNativeDriver: true,
            }).start(() => {
                console.log(`✨ Fade-in completed for ${tokenAddress}`);
            });
        }
    }, [localData, fadeAnim, tokenAddress]);

    // Keep checking for cached data even after initialization
    useEffect(() => {
        if (!localData) {
            const checkForCachedData = () => {
                const cachedData = getTokenPriceHistory(tokenAddress);
                if (cachedData && cachedData.data.length > 0) {
                    console.log(`🔄 Restored cached data for ${tokenAddress}`);
                    setLocalData(cachedData);
                    if (!hasAnimated.current) {
                        hasAnimated.current = true;
                        fadeAnim.setValue(1); // Show immediately since data was already cached
                    }
                }
            };

            const interval = setInterval(checkForCachedData, 500);
            return () => clearInterval(interval);
        }
    }, [localData, tokenAddress, getTokenPriceHistory, fadeAnim]);

    // Generate path data
    const pathData = React.useMemo(() => {
        if (!localData || localData.data.length < 2) return '';

        const data = localData.data;
        const minValue = Math.min(...data);
        const maxValue = Math.max(...data);
        const range = maxValue - minValue;

        if (range === 0) {
            const y = height / 2;
            return `M0,${y} L${numericWidth},${y}`;
        }

        const step = numericWidth / (data.length - 1);
        let path = '';

        data.forEach((value, index) => {
            const x = index * step;
            const y = height - ((value - minValue) / range) * height;

            if (index === 0) {
                path += `M${x},${y}`;
            } else {
                path += ` L${x},${y}`;
            }
        });

        return path;
    }, [localData, numericWidth, height]);

    // Debug logging
    useEffect(() => {
        if (localData) {
            console.log(`🎯 Graph rendering for ${tokenAddress}:`, {
                dataPoints: localData.data.length,
                isPositive: localData.isPositive,
                hasPath: !!pathData,
                pathLength: pathData.length
            });
        }
    }, [localData, pathData, tokenAddress]);

    // Don't render anything until we have data
    if (!localData || !pathData) {
        return null;
    }

    const strokeColor = localData.isPositive ? COLORS.brandPrimary : '#FF6B6B';
    const gradientId = `isolated-gradient-${localData.isPositive ? 'positive' : 'negative'}-${tokenAddress.slice(-6)}`;

    console.log(`🖼️ Rendering graph for ${tokenAddress} with color:`, strokeColor);

    return (
        <Animated.View
            style={[
                styles.container,
                {
                    width,
                    height,
                    opacity: fadeAnim, // Apply fade animation
                }
            ]}
            pointerEvents="none"
        >
            {/* Center the SVG within the available space */}
            <View style={styles.svgContainer}>
                <Svg width={numericWidth} height={height}>
                    <Defs>
                        <SvgLinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
                            <Stop offset="0%" stopColor={strokeColor} stopOpacity="0.8" />
                            <Stop offset="100%" stopColor={strokeColor} stopOpacity="1" />
                        </SvgLinearGradient>
                    </Defs>
                    <Path
                        d={pathData}
                        stroke={`url(#${gradientId})`}
                        strokeWidth={strokeWidth}
                        fill="none"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </Svg>
            </View>
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        justifyContent: 'center',
        alignItems: 'center',
    },
    svgContainer: {
        justifyContent: 'center',
        alignItems: 'center',
    },
});

export default React.memo(IsolatedTokenGraph, (prevProps, nextProps) => {
    // Only re-render if tokenAddress changes
    return prevProps.tokenAddress === nextProps.tokenAddress;
}); 