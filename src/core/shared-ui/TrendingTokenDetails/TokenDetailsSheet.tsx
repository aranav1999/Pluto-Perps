import React, { useRef, useEffect, useState, useMemo } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    Image,
    Dimensions,
    ScrollView,
    ActivityIndicator,
    Animated,
    Easing,
    Platform,
    Alert,
    StyleSheet,
} from 'react-native';
import { BaseDrawer } from '@/shared/components/drawers';
import Svg, { Path, Circle, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { styles } from './TokenDetailsSheet.styles';
import { TokenDetailsSheetProps } from '@/modules/data-module/types/tokenDetails.types';
import { useTokenDetails } from '@/modules/data-module/hooks/useTokenDetails';
import {
    formatDollarChange,
    formatNumber,
    formatPrice,
    formatPriceChange,
    getGraphData,
    formatRealtimeVolume,
    formatAuthorityStatus,
    mergeHistoricalWithLiveData,
    extractChartValues,
    extractChartTimestamps,
    createUpdateThrottle,
    isSignificantPriceChange,
    ChartDataPoint
} from '@/modules/data-module/utils/tokenDetailsFormatters';
import RiskAnalysisSection from './RiskAnalysisSection';
import LineGraph from '@/core/shared-ui/TradeCard/LineGraph';
import AnimatedPrice from './AnimatedPrice';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';

const { width, height } = Dimensions.get('window');

type TokenDetailsNavigationProp = NativeStackNavigationProp<RootStackParamList, 'SwapScreen'>;

// Ultra-lightweight simple skeleton for fast entrance
const SimpleSkeleton: React.FC<{ width: number; height: number }> = React.memo(({ width, height }) => (
    <View style={{
        width,
        height,
        backgroundColor: COLORS.lightBackground,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
    }}>
        <View style={{
            width: '80%',
            height: 4,
            backgroundColor: COLORS.greyMid,
            borderRadius: 2,
            opacity: 0.3,
        }} />
        <View style={{
            width: '60%',
            height: 4,
            backgroundColor: COLORS.greyMid,
            borderRadius: 2,
            opacity: 0.2,
            marginTop: 8,
        }} />
    </View>
));

// Animated chart skeleton with shimmer and soft grid lines
const ChartSkeleton: React.FC<{ width: number; height: number }> = React.memo(({ width, height }) => {
    const shimmerAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const loop = Animated.loop(
            Animated.timing(shimmerAnim, {
                toValue: 1,
                duration: 1400,
                easing: Easing.linear,
                useNativeDriver: true,
            })
        );
        loop.start();
        return () => loop.stop();
    }, []);

    const translateX = shimmerAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [-width, width],
    });

    const gridLine = (i: number, total: number) => (
        <View
            key={`grid-${i}`}
            style={{
                position: 'absolute',
                top: ((i + 1) / (total + 1)) * height,
                left: 12,
                right: 12,
                height: 1,
                backgroundColor: 'rgba(255,255,255,0.06)',
            }}
        />
    );

    return (
        <View
            style={{
                width,
                height,
                borderRadius: 12,
                backgroundColor: COLORS.drawerBg,
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: COLORS.borderDarkColor,
            }}
        >
            {/* Subtle grid lines */}
            {Array.from({ length: 4 }).map((_, i) => gridLine(i, 4))}

            {/* Placeholder sparkline blocks (left/right fades) */}
            <LinearGradient
                colors={['rgba(255,255,255,0.05)', 'rgba(255,255,255,0.0)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 24 }}
            />
            <LinearGradient
                colors={['rgba(255,255,255,0.0)', 'rgba(255,255,255,0.05)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 24 }}
            />

            {/* Animated shimmer sweep */}
            <Animated.View
                style={{
                    ...StyleSheet.absoluteFillObject,
                    transform: [{ translateX }],
                }}
            >
                <LinearGradient
                    colors={['transparent', 'rgba(255,255,255,0.08)', 'transparent']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{ width: Math.max(width * 0.45, 120), height: '100%' }}
                />
            </Animated.View>
        </View>
    );
});

// Header with image fade-in, memoized to prevent image flicker on re-renders
const TokenHeader: React.FC<{
    token: { name: string; symbol: string; logoURI?: string };
    metadata: any;
    swapButtonScale: Animated.Value;
    onSwapPress: () => void;
}> = React.memo(({ token, metadata, swapButtonScale, onSwapPress }) => {
    const { t } = useTranslation();
    const imageOpacity = useRef(new Animated.Value(0)).current;
    const hasLoadedRef = useRef(false);

    const getValidImageUri = (uri?: string) => {
        if (!uri) return undefined as unknown as string;
        if (uri.startsWith('http://')) return uri.replace('http://', 'https://');
        return uri;
    };

    useEffect(() => {
        // Keep image visible across re-renders once loaded
        if (hasLoadedRef.current) {
            imageOpacity.setValue(1);
        }
    });

    const handleImageLoad = () => {
        if (!hasLoadedRef.current) {
            hasLoadedRef.current = true;
            Animated.timing(imageOpacity, {
                toValue: 1,
                duration: 250,
                useNativeDriver: true,
            }).start();
        }
    };

    return (
        <View style={styles.header}>
            <View style={styles.tokenImageContainer}>
                {/* Skeleton placeholder under the image */}
                <View style={{
                    position: 'absolute',
                    width: styles.tokenLogo.width,
                    height: styles.tokenLogo.height,
                    borderRadius: (styles.tokenLogo as any).borderRadius,
                    backgroundColor: 'rgba(255,255,255,0.06)'
                }} />
                <Animated.Image
                    source={{
                        uri: getValidImageUri(token.logoURI),
                        ...(Platform.OS === 'android' && {
                            cache: 'force-cache',
                            headers: { 'User-Agent': 'PlutoMobile' },
                        }),
                    }}
                    style={[styles.tokenLogo, { opacity: imageOpacity }]}
                    onLoad={handleImageLoad}
                    defaultSource={require('@/assets/images/SENDlogo.png')}
                    {...(Platform.OS === 'android' && { fadeDuration: 0, progressiveRenderingEnabled: true })}
                />
                <View style={styles.tokenBadge}>
                    <Text style={styles.tokenBadgeText} numberOfLines={1}>
                        {metadata?.extensions?.coingecko_id ? t('tokenDetails.verified') : t('tokenDetails.new')}
                    </Text>
                </View>
            </View>
            <View style={styles.tokenInfo}>
                <Text style={styles.tokenName} numberOfLines={1}>{token.name}</Text>
                <Text style={styles.tokenSymbol}>{token.symbol}</Text>
            </View>
            <TouchableOpacity
                style={[
                    styles.swapButton,
                    {
                        transform: [{ scale: swapButtonScale }],
                    }
                ]}
                onPress={onSwapPress}
                activeOpacity={0.9}
            >
                <Text style={styles.swapButtonText}>{t('swap.swap')}</Text>
            </TouchableOpacity>
        </View>
    );
});

const TokenDetailsSheet: React.FC<TokenDetailsSheetProps> = ({
    visible,
    onClose,
    token,
    sourceScreen,
}) => {
    const { t } = useTranslation();
    const navigation = useNavigation<TokenDetailsNavigationProp>();
    const {
        priceHistory,
        metadata,
        tokenOverview,
        tokenSecurity,
        marketData,
        tradeData,
        loading,
        selectedTimeframe,
        handleTimeframeChange,
        getTimestamps,
        riskReport,
        realtimeData
    } = useTokenDetails({
        tokenAddress: token.address,
        visible
    });

    // Performance optimization: Lazy chart loading state (moved up for proper scoping)
    const [isChartReady, setIsChartReady] = useState(false);
    const [showSimpleSkeleton, setShowSimpleSkeleton] = useState(true);

    // State for tracking hovered price from graph
    const [hoveredPrice, setHoveredPrice] = useState<number | null>(null);
    const [hoveredTimestamp, setHoveredTimestamp] = useState<number | null>(null);
    const [isGraphInteracting, setIsGraphInteracting] = useState<boolean>(false);

    // State for live chart data management
    const [mergedChartData, setMergedChartData] = useState<ChartDataPoint[]>([]);
    const [lastLivePrice, setLastLivePrice] = useState<number | null>(null);

    // Create throttled update function for live data (max 1 update per 2 seconds)
    const throttledChartUpdate = useMemo(() => createUpdateThrottle(2000), []);

    // Optimize: Defer heavy chart data processing until chart is ready
    const chartData = useMemo(() => {
        // Skip heavy processing during entrance for better performance
        if (!isChartReady) {
            return [];
        }

        console.log('📊 chartData useMemo triggered (chart ready):', {
            priceHistoryLength: priceHistory?.length || 0,
            currentPrice: realtimeData?.currentPrice,
            lastUpdate: realtimeData?.lastUpdate,
            isLive: realtimeData?.isLive,
            selectedTimeframe,
            token: token.symbol
        });

        // Handle edge case: no historical data but live data available
        if ((!priceHistory || priceHistory.length === 0) &&
            realtimeData?.currentPrice &&
            realtimeData?.isLive) {
            console.log('📊 No historical data available, using live data only for:', token.symbol);
            const result = mergeHistoricalWithLiveData(
                [], // Empty historical data
                realtimeData.currentPrice,
                realtimeData.lastUpdate || undefined
            );
            console.log('📊 Live-only chart data generated:', result.length, 'points');
            return result;
        }

        // Standard case: merge historical with live data
        if (priceHistory && priceHistory.length > 0) {
            const merged = mergeHistoricalWithLiveData(
                priceHistory,
                realtimeData?.currentPrice,
                realtimeData?.lastUpdate || undefined
            );
            console.log('📊 Merged chart data generated:', {
                originalHistoricalPoints: priceHistory.length,
                mergedPoints: merged.length,
                hasLiveData: !!realtimeData?.currentPrice,
                lastMergedPrice: merged[merged.length - 1]?.value
            });
            return merged;
        }

        // Fallback: no data available
        console.log('📊 No chart data available');
        return [];
    }, [
        priceHistory,
        realtimeData?.currentPrice,
        realtimeData?.lastUpdate,
        realtimeData?.isLive,
        selectedTimeframe,
        token.symbol,
        isChartReady // Add dependency to trigger when chart becomes ready
    ]);

    // Optimize: Only process chart data when chart is ready to avoid heavy computation during entrance
    const { chartValues, chartTimestamps } = useMemo(() => {
        // Skip heavy processing during entrance
        if (!isChartReady) {
            return { chartValues: [], chartTimestamps: [] };
        }

        console.log('📊 chartValues useMemo triggered (chart ready):', {
            chartDataLength: chartData?.length || 0,
            firstPoint: chartData?.[0],
            lastPoint: chartData?.[chartData?.length - 1]
        });

        if (!chartData || chartData.length === 0) {
            console.log('📊 No chart data to extract values from');
            return { chartValues: [], chartTimestamps: [] };
        }

        const values = extractChartValues(chartData);
        const timestamps = extractChartTimestamps(chartData);

        const result = {
            chartValues: getGraphData(values), // Apply existing smoothing logic
            chartTimestamps: timestamps
        };

        console.log('📊 Chart values extracted:', {
            originalValues: values.length,
            processedValues: result.chartValues.length,
            lastValue: result.chartValues[result.chartValues.length - 1],
            timestamps: result.chartTimestamps.length
        });

        return result;
    }, [chartData, isChartReady]);

    // Debug chartValues changes to track data flow to LineGraph
    useEffect(() => {
        console.log('📊 chartValues changed - LineGraph should update:', {
            valuesLength: chartValues.length,
            timestampsLength: chartTimestamps.length,
            lastValue: chartValues[chartValues.length - 1],
            token: token.symbol
        });
    }, [chartValues, chartTimestamps, token.symbol]);

    // Enhanced debugging for real-time data flow
    useEffect(() => {
        console.log('📊 TokenDetailsSheet: realtimeData changed:', {
            hasRealtimeData: !!realtimeData,
            currentPrice: realtimeData?.currentPrice,
            lastUpdate: realtimeData?.lastUpdate,
            isLive: realtimeData?.isLive,
            token: token.symbol,
            lastLivePrice
        });
    }, [realtimeData, token.symbol, lastLivePrice]);

    // Handle live price updates with improved logic 
    useEffect(() => {
        if (!realtimeData) {
            console.log('📊 No realtime data available for:', token.symbol);
            return;
        }

        const { currentPrice, lastUpdate, isLive } = realtimeData;

        // Only process live updates if we have valid real-time data and WebSocket is connected
        if (currentPrice &&
            lastUpdate &&
            isLive &&
            typeof currentPrice === 'number' &&
            currentPrice > 0) {

            console.log('📊 Processing live price update:', {
                currentPrice,
                lastLivePrice,
                significant: !lastLivePrice || isSignificantPriceChange(lastLivePrice, currentPrice, 0.001),
                token: token.symbol
            });

            // Check if the price change is significant enough to update
            const shouldUpdate = !lastLivePrice ||
                isSignificantPriceChange(lastLivePrice, currentPrice, 0.001);

            if (shouldUpdate) {
                // Remove throttling temporarily to test immediate updates
                setLastLivePrice(currentPrice);
                console.log('✅ Live price updated in chart:', {
                    price: currentPrice,
                    timestamp: lastUpdate,
                    token: token.symbol,
                    isLive
                });
            }
        } else if (!isLive && lastLivePrice) {
            // WebSocket disconnected, clear live data to prevent stale updates
            console.log('📊 WebSocket disconnected, clearing live chart data for:', token.symbol);
            setLastLivePrice(null);
        }
    }, [
        realtimeData?.currentPrice,
        realtimeData?.lastUpdate,
        realtimeData?.isLive,
        lastLivePrice,
        token.symbol
    ]);

    // Clear live data when timeframe changes to prevent mixing with new historical data
    useEffect(() => {
        setLastLivePrice(null);
        setMergedChartData([]);
    }, [selectedTimeframe]);

    // Cleanup on component unmount or when modal becomes invisible
    useEffect(() => {
        if (!visible) {
            setLastLivePrice(null);
            setMergedChartData([]);
        }
    }, [visible]);



    // Debug real-time data updates
    useEffect(() => {
        if (realtimeData) {
            console.log('📊 TokenDetailsSheet: Real-time data updated:', {
                isLive: realtimeData.isLive,
                dailyVolume: realtimeData.dailyVolume,
                lastUpdate: realtimeData.lastUpdate,
                authorities: realtimeData.authorities,
                token: token.symbol
            });
        } else {
            console.log('📊 TokenDetailsSheet: No real-time data available for token:', token.symbol);
        }
    }, [realtimeData, token.symbol]);

    // Animation values for content transitions (BaseDrawer handles modal animations)
    const chartFadeAnim = useRef(new Animated.Value(0)).current;
    const swapButtonScale = useRef(new Animated.Value(1)).current;

    // Reset animations when modal closes
    useEffect(() => {
        if (!visible) {
            chartFadeAnim.setValue(0);
            swapButtonScale.setValue(1);
            setIsChartReady(false);
            setShowSimpleSkeleton(true);
        }
    }, [visible]);


    // Handle price hover from graph
    const handlePriceHover = (price: number | null, timestamp?: number) => {
        setHoveredPrice(price);
        setHoveredTimestamp(timestamp || null);
        setIsGraphInteracting(price !== null); // Track if user is interacting with graph
    };

    // Get the display price (hovered price if available, otherwise WebSocket price, then fallback to token price)
    const displayPrice = hoveredPrice !== null
        ? hoveredPrice
        : (realtimeData?.currentPrice || token.price);

    // Format timestamp for display
    const formatTimestamp = (ts: number) => {
        const inMs = ts < 10000000000 ? ts * 1000 : ts;
        const d = new Date(inMs);
        if (isNaN(d.getTime())) return '';
        return d.toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };



    // Performance optimized chart loading - load chart after drawer animation
    useEffect(() => {
        if (!visible) return;

        // Phase 1: Show simple skeleton immediately
        setShowSimpleSkeleton(true);
        setIsChartReady(false);

        // Phase 2: After BaseDrawer animation (350ms), prepare chart
        const chartPrepTimer = setTimeout(() => {
            setShowSimpleSkeleton(false);
            setIsChartReady(true);

            // Phase 3: Fade in chart smoothly
            Animated.timing(chartFadeAnim, {
                toValue: 1,
                duration: 200,
                useNativeDriver: true,
            }).start();
        }, 350);

        return () => clearTimeout(chartPrepTimer);
    }, [visible]);

    // Handle loading states after chart is ready
    useEffect(() => {
        if (!isChartReady) return;

        if (loading) {
            Animated.timing(chartFadeAnim, {
                toValue: 0.3,
                duration: 150,
                useNativeDriver: true,
            }).start();
        } else {
            Animated.timing(chartFadeAnim, {
                toValue: 1,
                duration: 200,
                useNativeDriver: true,
            }).start();
        }
    }, [loading, isChartReady]);

    // Handle swap button press with animation
    const handleSwapPress = () => {
        // Quick button press animation
        Animated.sequence([
            Animated.timing(swapButtonScale, {
                toValue: 0.95,
                duration: 80,
                useNativeDriver: true,
            }),
            Animated.timing(swapButtonScale, {
                toValue: 1,
                duration: 80,
                useNativeDriver: true,
            })
        ]).start();

        // Close the current modal first
        onClose();

        // Navigate to SwapScreen with different token positioning based on source
        if (sourceScreen === 'HomeScreen') {
            // From HomeScreen: User wants to sell/swap their existing token → set as input
            // @ts-ignore - navigate to nested tab
            navigation.navigate('MainTabs', {
                screen: 'Swap',
                params: {
                    inputToken: {
                        address: token.address,
                        symbol: token.symbol,
                        name: token.name,
                        logoURI: token.logoURI,
                    },
                    shouldInitialize: true,
                    showBackButton: false,
                },
            });
        } else {
            // From SearchScreen or default: User wants to buy the token → set as output
            // @ts-ignore - navigate to nested tab
            navigation.navigate('MainTabs', {
                screen: 'Swap',
                params: {
                    outputToken: {
                        address: token.address,
                        symbol: token.symbol,
                        name: token.name,
                        logoURI: token.logoURI,
                    },
                    shouldInitialize: true,
                    showBackButton: false,
                },
            });
        }
    };

    // Custom header component for TokenDetailsSheet (memoized)

    return (
        <BaseDrawer
            visible={visible}
            onClose={onClose}
            title={token.symbol}
            allowDragToClose={true}
            allowBackdropClose={true}
            contentStyle={{ paddingHorizontal: 16 }}
        >
            <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingBottom: 20 }}
                showsVerticalScrollIndicator={false}
                bounces={true}
                scrollEnabled={!isGraphInteracting}
            >
                {/* Token Header */}
                <TokenHeader
                    token={token}
                    metadata={metadata}
                    swapButtonScale={swapButtonScale}
                    onSwapPress={handleSwapPress}
                />

                {/* Price Information */}
                <View style={styles.priceContainer}>
                    <AnimatedPrice
                        value={displayPrice}
                        style={styles.price}
                    />
                    {hoveredTimestamp ? (
                        <View style={styles.timestampContainer}>
                            <Text style={styles.timestampText}>
                                {formatTimestamp(hoveredTimestamp)}
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.priceChangeContainer}>
                            <Text style={[
                                styles.priceChangeAmount,
                                { color: (realtimeData?.priceChange24h ?? token.priceChange24h ?? 0) >= 0 ? COLORS.brandPrimary : '#FF5252' }
                            ]}>
                                {formatDollarChange(displayPrice, realtimeData?.priceChange24h ?? token.priceChange24h)}
                            </Text>
                            <Text style={[
                                styles.percentageText,
                                { color: (realtimeData?.priceChange24h ?? token.priceChange24h ?? 0) >= 0 ? COLORS.brandPrimary : '#FF5252', marginLeft: 8 }
                            ]}>
                                {formatPriceChange(realtimeData?.priceChange24h ?? token.priceChange24h)}
                            </Text>
                        </View>
                    )}
                </View>

                {/* Chart Section */}
                <View style={styles.chartSection}>
                    <View style={styles.chartContainer}>
                        <View style={styles.graphWrapper}>
                            {/* Phase 1: Ultra-fast simple skeleton during entrance */}
                            {/* {showSimpleSkeleton && (
                                <SimpleSkeleton width={width} height={220} />
                            )} */}

                            {/* Phase 2: Heavy chart components only after drawer animation */}
                            {isChartReady && (
                                <>
                                    {/* Loading skeleton */}
                                    {loading && (
                                        <ChartSkeleton width={width} height={220} />
                                    )}

                                    {/* Actual chart */}
                                    {!loading && (
                                        <Animated.View style={{
                                            opacity: chartFadeAnim,
                                        }}>
                                            {chartValues.length > 0 ? (
                                                <LineGraph
                                                    data={chartValues}
                                                    width={width}
                                                    timestamps={chartTimestamps}
                                                    onPriceHover={handlePriceHover}
                                                    isLive={realtimeData?.isLive || false}
                                                    key={`chart-${chartValues.length}-${chartValues[chartValues.length - 1]}`}
                                                />
                                            ) : (
                                                <View style={styles.noDataContainer}>
                                                    <Icons.SwapIcon width={32} height={32} style={{ opacity: 0.3 }} />
                                                    <Text style={styles.noDataText}>{t('tokenDetails.noDataAvailable')}</Text>
                                                    <Text style={styles.noDataSubtext}>{t('tokenDetails.chartWillAppear')}</Text>
                                                </View>
                                            )}
                                        </Animated.View>
                                    )}
                                </>
                            )}
                        </View>

                        <View style={styles.timeframeContainer}>
                            {['1H', '1D', '1W', '1M', 'YTD', 'ALL'].map((tf) => (
                                <TouchableOpacity
                                    key={tf}
                                    style={[
                                        styles.timeframeButton,
                                        selectedTimeframe === tf && styles.selectedTimeframe,
                                        loading && styles.disabledButton
                                    ]}
                                    onPress={() => !loading && handleTimeframeChange(tf as any)}
                                    disabled={loading}
                                >
                                    <Text style={[
                                        styles.timeframeText,
                                        selectedTimeframe === tf && styles.selectedTimeframeText,
                                        loading && styles.disabledText
                                    ]}>
                                        {tf}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>
                </View>

                {/* Risk Analysis Section */}
                <View style={styles.firstSection}>
                    <Text style={styles.firstSectionTitle}>{t('tokenDetails.securityAnalysis')}</Text>
                    <RiskAnalysisSection tokenAddress={token.address} />
                </View>

                {/* Info Section */}
                <View style={styles.infoSection}>
                    <Text style={styles.sectionTitle}>{t('tokenDetails.info')}</Text>
                    <View style={[styles.infoGrid, { flexDirection: 'row', flexWrap: 'wrap' }]}>
                        <View style={styles.infoItem}>
                            <Text style={styles.infoLabel}>{t('tokenDetails.liquidity')}</Text>
                            <Text style={styles.infoValue}>
                                ${formatNumber(realtimeData?.liquidity || tokenOverview?.liquidity || tradeData?.liquidity)}
                            </Text>
                        </View>
                        <View style={styles.infoItem}>
                            <Text style={styles.infoLabel}>{t('tokenDetails.status')}</Text>
                            <Text style={styles.infoValue}>{metadata?.extensions?.coingecko_id ? t('tokenDetails.listed') : t('tokenDetails.unlisted')}</Text>
                        </View>
                        <View style={styles.infoItem}>
                            <Text style={styles.infoLabel}>{t('tokenDetails.mint')}</Text>
                            <Text style={styles.infoValue} numberOfLines={1}>
                                {token.address.substring(0, 4)}...{token.address.substring(token.address.length - 4)}
                            </Text>
                        </View>
                        <View style={styles.infoItem}>
                            <Text style={styles.infoLabel}>{t('tokenDetails.marketCap')}</Text>
                            <Text style={styles.infoValue}>
                                ${formatNumber(realtimeData?.marketCap || tokenOverview?.market_cap || tokenOverview?.marketCap)}
                            </Text>
                        </View>
                        <View style={styles.infoItem}>
                            <Text style={styles.infoLabel}>{t('tokenDetails.circulatingSupply')}</Text>
                            <Text style={styles.infoValue}>
                                {formatNumber(tokenOverview?.supply?.circulating ||
                                    tokenOverview?.circulatingSupply)}
                            </Text>
                        </View>
                        <View style={styles.infoItem}>
                            <Text style={styles.infoLabel}>{t('tokenDetails.holders')}</Text>
                            <Text style={styles.infoValue}>
                                {(() => {
                                    const count = realtimeData?.holderCount ||
                                        riskReport?.totalHolders ||
                                        tokenOverview?.holder_count ||
                                        tokenOverview?.holderCount;
                                    return count ? count.toLocaleString() : 'N/A';
                                })()}
                            </Text>
                        </View>
                        {realtimeData?.authorities && (
                            <View style={styles.infoItem}>
                                <Text style={styles.infoLabel}>Mint Authority</Text>
                                <Text style={styles.infoValue}>
                                    {formatAuthorityStatus(realtimeData.authorities.mint)}
                                </Text>
                            </View>
                        )}
                    </View>
                </View>

                {/* 24h Performance Section */}
                <View style={styles.performanceSection}>
                    <Text style={styles.sectionTitle}>{t('tokenDetails.performance24h')}</Text>
                    <View style={[styles.performanceGrid, { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }]}>
                        <View style={styles.performanceItem}>
                            <Text style={styles.performanceLabel}>{t('tokenDetails.volume')}</Text>
                            <Text style={styles.performanceValue}>
                                ${formatRealtimeVolume(realtimeData?.dailyVolume, tradeData?.volume_24h_usd)}
                            </Text>
                        </View>
                        <View style={styles.performanceItem}>
                            <Text style={styles.performanceLabel}>{t('tokenDetails.trades')}</Text>
                            <Text style={styles.performanceValue}>
                                {(realtimeData?.volume24h ?
                                    (realtimeData.volume24h.total / ((realtimeData.currentPrice || token.price) || 1)).toFixed(0) :
                                    tradeData?.trade_24h?.toLocaleString()) || 'N/A'}
                            </Text>
                        </View>
                        <View style={styles.performanceItem}>
                            <Text style={styles.performanceLabel}>{t('tokenDetails.buyVolume')}</Text>
                            <Text style={styles.performanceValue}>
                                ${formatNumber(realtimeData?.volume24h?.buy || tradeData?.volume_buy_24h_usd)}
                            </Text>
                        </View>
                        <View style={styles.performanceItem}>
                            <Text style={styles.performanceLabel}>{t('tokenDetails.sellVolume')}</Text>
                            <Text style={styles.performanceValue}>
                                ${formatNumber(realtimeData?.volume24h?.sell || tradeData?.volume_sell_24h_usd)}
                            </Text>
                        </View>
                        <View style={styles.performanceItem}>
                            <Text style={styles.performanceLabel}>{t('tokenDetails.uniqueWallets')}</Text>
                            <Text style={styles.performanceValue}>
                                {tradeData?.unique_wallet_24h?.toLocaleString() || 'N/A'}
                            </Text>
                        </View>
                        <View style={styles.performanceItem}>
                            <Text style={styles.performanceLabel}>{t('tokenDetails.walletChange')}</Text>
                            <Text style={[
                                styles.performanceValue,
                                { color: (tradeData?.unique_wallet_24h_change_percent || 0) >= 0 ? COLORS.brandPrimary : COLORS.errorRed }
                            ]}>
                                {tradeData?.unique_wallet_24h_change_percent
                                    ? `${tradeData.unique_wallet_24h_change_percent >= 0 ? '+' : ''}${tradeData.unique_wallet_24h_change_percent.toFixed(2)}%`
                                    : 'N/A'}
                            </Text>
                        </View>
                    </View>
                </View>
            </ScrollView>
        </BaseDrawer>
    );
};

export default React.memo(TokenDetailsSheet, (prevProps, nextProps) => {
    // Only re-render if essential props change
    return (
        prevProps.visible === nextProps.visible &&
        prevProps.token.address === nextProps.token.address &&
        prevProps.sourceScreen === nextProps.sourceScreen
    );
}); 