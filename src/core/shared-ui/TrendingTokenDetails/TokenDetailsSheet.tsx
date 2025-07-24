import React, { useRef, useEffect, useState, useMemo } from 'react';
import {
    View,
    Text,
    Modal,
    TouchableOpacity,
    TouchableWithoutFeedback,
    Image,
    Dimensions,
    ScrollView,
    ActivityIndicator,
    Animated,
    Easing,
    PanResponder,
    Platform,
    Alert,
    StyleSheet,
} from 'react-native';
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

// Sleek gray chart skeleton component with smooth highlighting
const ChartSkeleton: React.FC<{ width: number; height: number }> = React.memo(({ width, height }) => {
    // Shimmer animation
    const shimmerAnim = useRef(new Animated.Value(0)).current;
    const fadeAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        // Fade in animation
        Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 300,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start();

        // Shimmer effect
        const shimmerAnimation = Animated.loop(
            Animated.timing(shimmerAnim, {
                toValue: 1,
                duration: 1800,
                easing: Easing.inOut(Easing.ease),
                useNativeDriver: true,
            })
        );
        shimmerAnimation.start();

        return () => {
            shimmerAnimation.stop();
        };
    }, []);

    // Generate upward trending points for the skeleton
    const points = React.useMemo(() => {
        const pointCount = 25;
        const padding = 16;
        const usableWidth = width - (padding * 2);
        const usableHeight = height - 32;

        const result = [];
        const startY = height * 0.75; // Start from bottom
        const endY = height * 0.25;   // End near top

        for (let i = 0; i < pointCount; i++) {
            const progress = i / (pointCount - 1);
            const x = padding + progress * usableWidth;

            // Create upward trend with realistic variations
            const trendY = startY + (endY - startY) * progress;
            const volatility = Math.sin(i * 0.8) * 12 + Math.cos(i * 1.3) * 8;
            const microMovement = Math.sin(i * 2.1) * 4;

            const y = Math.max(16, Math.min(height - 16, trendY + volatility + microMovement));
            result.push({ x, y });
        }
        return result;
    }, [width, height]);

    // Create smooth path
    const pathData = React.useMemo(() => {
        if (points.length < 2) return '';

        let path = `M ${points[0].x} ${points[0].y}`;

        for (let i = 1; i < points.length; i++) {
            const current = points[i];
            const previous = points[i - 1];

            // Create smooth bezier curves
            const controlX = (previous.x + current.x) / 2;
            path += ` Q ${controlX} ${previous.y} ${current.x} ${current.y}`;
        }

        return path;
    }, [points]);

    // Shimmer gradient position
    const shimmerTranslateX = shimmerAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [-width * 0.5, width * 1.5],
    });

    return (
        <Animated.View style={{
            width,
            height,
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: COLORS.background,
            opacity: fadeAnim,
            overflow: 'hidden'
        }}>
            <Svg width={width} height={height}>
                <Defs>
                    <SvgLinearGradient id="skeletonGradient" x1="0" y1="0" x2="1" y2="0">
                        <Stop offset="0" stopColor="#8E8E93" stopOpacity={0.15} />
                        <Stop offset="0.5" stopColor="#8E8E93" stopOpacity={0.4} />
                        <Stop offset="1" stopColor="#8E8E93" stopOpacity={0.15} />
                    </SvgLinearGradient>
                </Defs>

                {/* Main skeleton line */}
                <Path
                    d={pathData}
                    stroke="url(#skeletonGradient)"
                    strokeWidth={2.5}
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />

                {/* Subtle dots at key points */}
                {points.filter((_, i) => i % 5 === 0 && i > 0).map((point, i) => (
                    <Circle
                        key={i}
                        cx={point.x}
                        cy={point.y}
                        r={1.5}
                        fill="#8E8E93"
                        fillOpacity={0.3}
                    />
                ))}

                {/* End point highlight */}
                <Circle
                    cx={points[points.length - 1]?.x}
                    cy={points[points.length - 1]?.y}
                    r={4}
                    fill="#8E8E93"
                    fillOpacity={0.2}
                />
                <Circle
                    cx={points[points.length - 1]?.x}
                    cy={points[points.length - 1]?.y}
                    r={2}
                    fill="#8E8E93"
                    fillOpacity={0.5}
                />
            </Svg>
        </Animated.View>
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

    // State for tracking hovered price from graph
    const [hoveredPrice, setHoveredPrice] = useState<number | null>(null);
    const [hoveredTimestamp, setHoveredTimestamp] = useState<number | null>(null);
    const [isGraphInteracting, setIsGraphInteracting] = useState<boolean>(false);
    
    // State for live chart data management
    const [mergedChartData, setMergedChartData] = useState<ChartDataPoint[]>([]);
    const [lastLivePrice, setLastLivePrice] = useState<number | null>(null);

    // Create throttled update function for live data (max 1 update per 2 seconds)
    const throttledChartUpdate = useMemo(() => createUpdateThrottle(2000), []);

    // Merge historical and live data for chart display with debugging
    const chartData = useMemo(() => {
        console.log('📊 chartData useMemo triggered:', {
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
        token.symbol
    ]);

    // Extract chart values and timestamps for LineGraph with debugging
    const { chartValues, chartTimestamps } = useMemo(() => {
        console.log('📊 chartValues useMemo triggered:', {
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
    }, [chartData]);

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

    // Animation values for smooth transitions
    const chartFadeAnim = useRef(new Animated.Value(1)).current;
    const skeletonFadeAnim = useRef(new Animated.Value(0)).current;
    const swapButtonScale = useRef(new Animated.Value(1)).current;
    const sectionsOpacity = useRef(new Animated.Value(0)).current;
    const sectionsTranslateY = useRef(new Animated.Value(20)).current;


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

    const panY = useRef(new Animated.Value(0)).current;
    const opacity = useRef(new Animated.Value(1)).current;

    const panResponder = useRef(
        PanResponder.create({
            // Start responding to any downward gesture
            onStartShouldSetPanResponder: (evt, gestureState) => {
                const { dy } = gestureState;
                const { locationY } = evt.nativeEvent;
                // Allow drag from top area or anywhere when moving down
                return (locationY < 150 || dy > 5) && dy >= 0;
            },
            // More lenient movement detection for better responsiveness
            onMoveShouldSetPanResponder: (_, { dx, dy }) => {
                const verticalThreshold = 5;
                const horizontalThreshold = 20;
                // Respond to downward movements with reasonable tolerance
                return Math.abs(dy) > verticalThreshold &&
                    dy > 0 &&
                    Math.abs(dx) < horizontalThreshold;
            },
            onPanResponderGrant: () => {
                // No haptic feedback on drag start
            },
            onPanResponderMove: (_, { dy }) => {
                const clampedDy = Math.max(0, dy);
                panY.setValue(clampedDy);

                // Smooth opacity transition
                const opacityProgress = clampedDy / (height * 0.3);
                const newOpacity = Math.max(0.2, 1 - opacityProgress * 0.8);
                opacity.setValue(newOpacity);
            },
            onPanResponderRelease: (_, { dy, vy }) => {
                // More sensitive close detection
                const shouldClose = dy > 80 || vy > 0.6;

                if (shouldClose) {
                    // Smooth close animation
                    Animated.parallel([
                        Animated.timing(panY, {
                            toValue: height,
                            duration: 300,
                            easing: Easing.out(Easing.cubic),
                            useNativeDriver: true,
                        }),
                        Animated.timing(opacity, {
                            toValue: 0,
                            duration: 300,
                            easing: Easing.out(Easing.cubic),
                            useNativeDriver: true,
                        })
                    ]).start(() => {
                        onClose();
                    });
                } else {
                    // Bouncy return animation
                    Animated.parallel([
                        Animated.spring(panY, {
                            toValue: 0,
                            tension: 150,
                            friction: 10,
                            useNativeDriver: true,
                        }),
                        Animated.spring(opacity, {
                            toValue: 1,
                            tension: 150,
                            friction: 10,
                            useNativeDriver: true,
                        })
                    ]).start();
                }
            },
            // Ensure smooth gesture handling
            onPanResponderTerminationRequest: () => false,
            onShouldBlockNativeResponder: () => true,
        }),
    ).current;

    useEffect(() => {
        if (visible) {
            panY.setValue(0);
            opacity.setValue(1);
            sectionsOpacity.setValue(0);
            sectionsTranslateY.setValue(20);

            // Entrance animation
            Animated.parallel([
                Animated.spring(panY, {
                    toValue: 0,
                    tension: 100,
                    friction: 8,
                    useNativeDriver: true,
                }),
                Animated.timing(opacity, {
                    toValue: 1,
                    duration: 200,
                    useNativeDriver: true,
                })
            ]).start(() => {
                // Animate sections in after modal is visible
                Animated.parallel([
                    Animated.timing(sectionsOpacity, {
                        toValue: 1,
                        duration: 400,
                        delay: 150,
                        easing: Easing.out(Easing.cubic),
                        useNativeDriver: true,
                    }),
                    Animated.timing(sectionsTranslateY, {
                        toValue: 0,
                        duration: 400,
                        delay: 150,
                        easing: Easing.out(Easing.cubic),
                        useNativeDriver: true,
                    })
                ]).start();
            });
        }
    }, [visible]);

    // Handle smooth chart transitions
    useEffect(() => {
        if (loading) {
            // Show skeleton, hide chart
            Animated.parallel([
                Animated.timing(skeletonFadeAnim, {
                    toValue: 1,
                    duration: 200,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: true,
                }),
                Animated.timing(chartFadeAnim, {
                    toValue: 0,
                    duration: 150,
                    easing: Easing.in(Easing.cubic),
                    useNativeDriver: true,
                })
            ]).start();
        } else {
            // Show chart, hide skeleton with slight delay
            setTimeout(() => {
                Animated.parallel([
                    Animated.timing(chartFadeAnim, {
                        toValue: 1,
                        duration: 300,
                        easing: Easing.out(Easing.cubic),
                        useNativeDriver: true,
                    }),
                    Animated.timing(skeletonFadeAnim, {
                        toValue: 0,
                        duration: 200,
                        easing: Easing.in(Easing.cubic),
                        useNativeDriver: true,
                    })
                ]).start();
            }, 100);
        }
    }, [loading]);

    // Handle swap button press with animation
    const handleSwapPress = () => {
        // Animate button press
        Animated.sequence([
            Animated.timing(swapButtonScale, {
                toValue: 0.95,
                duration: 100,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(swapButtonScale, {
                toValue: 1,
                duration: 100,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            })
        ]).start();

        // Close the current modal first
        onClose();

        // Navigate to SwapScreen with different token positioning based on source
        if (sourceScreen === 'HomeScreen') {
            // From HomeScreen: User wants to sell/swap their existing token → set as input
            navigation.navigate('SwapScreen', {
                inputToken: {
                    address: token.address,
                    symbol: token.symbol,
                    name: token.name,
                    logoURI: token.logoURI,
                },
                showBackButton: true,
                shouldInitialize: true,
            });
        } else {
            // From SearchScreen or default: User wants to buy the token → set as output
            navigation.navigate('SwapScreen', {
                outputToken: {
                    address: token.address,
                    symbol: token.symbol,
                    name: token.name,
                    logoURI: token.logoURI,
                },
                showBackButton: true,
                shouldInitialize: true,
            });
        }
    };

    return (
        <Modal
            animationType="slide"
            transparent
            visible={visible}
            onRequestClose={onClose}
        >
            <TouchableWithoutFeedback onPress={onClose}>
                <View style={styles.overlay} />
            </TouchableWithoutFeedback>

            <Animated.View style={[
                styles.container,
                {
                    transform: [{ translateY: panY }],
                    opacity: opacity
                }
            ]}>
                {/* Draggable Header Area */}
                <View style={styles.draggableHeader} {...panResponder.panHandlers}>
                    <View style={styles.handleContainer}>
                        <View style={styles.handle} />
                    </View>

                    {/* Token Header */}
                    <View style={styles.header}>
                        <View style={styles.tokenImageContainer}>
                            <Image
                                source={{ uri: token.logoURI }}
                                style={styles.tokenLogo}
                                defaultSource={require('@/assets/images/SENDlogo.png')}
                            />
                            <View style={styles.tokenBadge}>
                                <Text style={styles.tokenBadgeText}>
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
                            onPress={handleSwapPress}
                            activeOpacity={0.9}
                        >
                            <Text style={styles.swapButtonText}>{t('swap.swap')}</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <ScrollView
                    style={styles.content}
                    showsVerticalScrollIndicator={false}
                    bounces={true}
                    scrollEnabled={!isGraphInteracting}
                >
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
                                {/* Chart Skeleton - Always rendered but with opacity animation */}
                                <Animated.View style={{
                                    position: 'absolute',
                                    width: '100%',
                                    height: '100%',
                                    opacity: skeletonFadeAnim,
                                    zIndex: loading ? 2 : 1
                                }}>
                                    <ChartSkeleton width={width} height={220} />
                                </Animated.View>

                                {/* Actual Chart - Always rendered but with opacity animation */}
                                {chartValues.length > 0 ? (
                                    <Animated.View style={{
                                        position: 'absolute',
                                        width: '100%',
                                        height: '100%',
                                        opacity: chartFadeAnim,
                                        zIndex: loading ? 1 : 2
                                    }}>
                                        <LineGraph
                                            data={chartValues}
                                            width={width}
                                            timestamps={chartTimestamps}
                                            onPriceHover={handlePriceHover}
                                            isLive={realtimeData?.isLive || false}
                                            key={`chart-${chartValues.length}-${chartValues[chartValues.length - 1]}`}
                                        />
                                    </Animated.View>
                                ) : !loading ? (
                                    <Animated.View style={{
                                        position: 'absolute',
                                        width: '100%',
                                        height: '100%',
                                        opacity: chartFadeAnim,
                                        zIndex: 2
                                    }}>
                                        <View style={styles.noDataContainer}>
                                            <Icons.SwapIcon width={32} height={32} style={{ opacity: 0.3 }} />
                                            <Text style={styles.noDataText}>{t('tokenDetails.noDataAvailable')}</Text>
                                            <Text style={styles.noDataSubtext}>{t('tokenDetails.chartWillAppear')}</Text>
                                        </View>
                                    </Animated.View>
                                ) : null}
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
                    <Animated.View style={[
                        styles.infoSection,
                        {
                            opacity: sectionsOpacity,
                            transform: [{ translateY: sectionsTranslateY }],
                        }
                    ]}>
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
                    </Animated.View>

                    {/* 24h Performance Section */}
                    <Animated.View style={[
                        styles.performanceSection,
                        {
                            opacity: sectionsOpacity,
                            transform: [{ translateY: sectionsTranslateY }],
                        }
                    ]}>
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
                    </Animated.View>
                </ScrollView>
            </Animated.View>
        </Modal>
    );
};

export default TokenDetailsSheet; 