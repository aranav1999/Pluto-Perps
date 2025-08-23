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
    Linking,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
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
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useWatchlist, useIsTokenWatchlisted } from '@/shared/state/watchlist/hooks';
import { useToast } from '@/shared/contexts/ToastContext';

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
        
        // ✅ FIX: Proper animation cleanup
        return () => {
            loop.stop();
            try {
                shimmerAnim.removeAllListeners();
            } catch (error) {
                console.warn('[ChartSkeleton] Animation cleanup warning:', error);
            }
        };
    }, [shimmerAnim]);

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
    token: { name: string; symbol: string; logoURI?: string; address: string };
    metadata: any;
    swapButtonScale: Animated.Value;
    onStarPress: () => void;
    isStarred: boolean;
    headerCondensed: Animated.Value;
    displayPrice: number;
    priceChangeData: { amount: string; percentage: string; isPositive: boolean };
    isCondensed: boolean;
    starOpacity: Animated.Value;
    priceOpacity: Animated.Value;
    priceScale: Animated.Value;
}> = React.memo(({ token, metadata, swapButtonScale, onStarPress, isStarred, headerCondensed, displayPrice, priceChangeData, isCondensed, starOpacity, priceOpacity, priceScale }) => {
    const { t } = useTranslation();
    const imageOpacity = useRef(new Animated.Value(0)).current;
    const hasLoadedRef = useRef(false);

    // Animation values for copy button
    const copyIconOpacity = useRef(new Animated.Value(1)).current;
    const checkIconOpacity = useRef(new Animated.Value(0)).current;
    const checkIconScale = useRef(new Animated.Value(0)).current;
    const copyIconScale = useRef(new Animated.Value(1)).current;

    const handleCopyAddress = async () => {
        try {
            await Clipboard.setStringAsync(token.address);
            animateCopyToCheck();
        } catch (error) {
            console.error('Failed to copy address:', error);
        }
    };

    const animateCopyToCheck = () => {
        Animated.sequence([
            Animated.parallel([
                Animated.spring(copyIconScale, {
                    toValue: 0.6,
                    tension: 400,
                    friction: 10,
                    useNativeDriver: true,
                }),
                Animated.timing(copyIconOpacity, {
                    toValue: 0,
                    duration: 180,
                    easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
                    useNativeDriver: true,
                }),
                Animated.sequence([
                    Animated.delay(80),
                    Animated.parallel([
                        Animated.spring(checkIconScale, {
                            toValue: 1,
                            tension: 200,
                            friction: 8,
                            useNativeDriver: true,
                        }),
                        Animated.timing(checkIconOpacity, {
                            toValue: 1,
                            duration: 250,
                            easing: Easing.bezier(0.34, 1.56, 0.64, 1),
                            useNativeDriver: true,
                        }),
                    ]),
                ]),
            ]),
            Animated.delay(400),
            Animated.parallel([
                Animated.spring(checkIconScale, {
                    toValue: 0,
                    tension: 200,
                    friction: 10,
                    useNativeDriver: true,
                }),
                Animated.timing(checkIconOpacity, {
                    toValue: 0,
                    duration: 150,
                    easing: Easing.bezier(0.55, 0.06, 0.68, 0.19),
                    useNativeDriver: true,
                }),
                Animated.sequence([
                    Animated.delay(50),
                    Animated.parallel([
                        Animated.spring(copyIconScale, {
                            toValue: 1,
                            tension: 200,
                            friction: 8,
                            useNativeDriver: true,
                        }),
                        Animated.timing(copyIconOpacity, {
                            toValue: 1,
                            duration: 200,
                            easing: Easing.bezier(0.34, 1.56, 0.64, 1),
                            useNativeDriver: true,
                        }),
                    ]),
                ]),
            ]),
        ]).start();
    };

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
            </View>
            <View style={[styles.tokenInfo, { flex: 1, marginRight: 130 }]}>
                <View style={styles.tokenNameContainer}>
                    <Text style={styles.tokenName} numberOfLines={1} ellipsizeMode="tail">{token.name}</Text>
                    {metadata?.extensions?.coingecko_id && (
                        <Icons.shieldBlue width={14} height={16} style={styles.verifiedIcon} />
                    )}
                </View>
                <View style={styles.tokenSymbolContainer}>
                    <Text style={styles.tokenSymbol}>{token.symbol}</Text>
                    <TouchableOpacity
                        style={styles.copyButton}
                        onPress={handleCopyAddress}
                        activeOpacity={0.7}
                    >
                        <View style={styles.copyButtonContainer}>
                            <Animated.View style={{
                                position: 'absolute',
                                opacity: copyIconOpacity,
                                transform: [{ scale: copyIconScale }],
                            }}>
                                <Icons.copyIcon width={14} height={14} color={COLORS.greyMid} />
                            </Animated.View>
                            <Animated.View style={{
                                position: 'absolute',
                                opacity: checkIconOpacity,
                                transform: [{ scale: checkIconScale }],
                            }}>
                                <Icons.CheckIcon width={14} height={14} color={COLORS.successGreen} />
                            </Animated.View>
                        </View>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Right side content - Star button (normal state) and Price (condensed state) */}
            <View style={styles.starButton}>
                {/* Price info - with smooth fade and scale animation */}
                <Animated.View style={{
                    position: 'absolute',
                    right: 0,
                    top: 0,
                    bottom: 0,
                    justifyContent: 'center',
                    alignItems: 'flex-end',
                    width: 150,
                    opacity: priceOpacity,
                    transform: [{ scale: priceScale }],
                }}>
                    <Text style={styles.condensedPrice} numberOfLines={1} adjustsFontSizeToFit={true} minimumFontScale={0.8}>
                        ${displayPrice ? formatPriceWithSubscript(displayPrice) : '0.00'}
                    </Text>
                    <Text style={[
                        styles.condensedPriceChange,
                        { color: priceChangeData.isPositive ? COLORS.brandPrimary : '#FF5252' }
                    ]} numberOfLines={1} adjustsFontSizeToFit={true} minimumFontScale={0.7}>
                        {priceChangeData.isPositive ? '▲' : '▼'} {priceChangeData.percentage}
                    </Text>
                </Animated.View>

                {/* Star button - with smooth fade animation */}
                <Animated.View style={{
                    position: 'absolute',
                    right: 0,
                    top: 0,
                    bottom: 0,
                    justifyContent: 'center',
                    opacity: starOpacity,
                }}>
                    <TouchableOpacity
                        style={[
                            styles.starButtonInner,
                            {
                                transform: [{ scale: swapButtonScale }],
                                backgroundColor: isStarred ? COLORS.neonGreenBg : 'rgba(255, 255, 255, 0.05)',
                                borderColor: isStarred ? COLORS.neonGreen : COLORS.greyMid,
                            }
                        ]}
                        onPress={onStarPress}
                        activeOpacity={0.7}
                        hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
                    >
                        <Text style={[
                            styles.starIcon,
                            { color: isStarred ? COLORS.neonGreen : COLORS.greyMid }
                        ]}>
                            ★
                        </Text>
                    </TouchableOpacity>
                </Animated.View>
            </View>
        </View>
    );
});

// Helper function to format price with subscript notation for small values
const formatPriceWithSubscript = (price: number): string => {
    if (price >= 0.01) {
        return price.toLocaleString('en-US', { 
            minimumFractionDigits: 2, 
            maximumFractionDigits: price > 1 ? 2 : 4
        });
    }
    
    if (price > 0 && price < 0.01) {
        const str = price.toString();
        const match = str.match(/^0\.0*(\d+)/);
        if (match) {
            const decimalPart = str.split('.')[1];
            if (!decimalPart) return price.toFixed(6);
            const leadingZeros = decimalPart.match(/^0*/)?.[0]?.length || 0;
            const significantDigits = match[1];
            
            const subscriptMap: { [key: string]: string } = {
                '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
                '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉'
            };
            
            if (leadingZeros > 2) {
                const subscriptZeros = leadingZeros.toString().split('').map(d => subscriptMap[d]).join('');
                const displayDigits = significantDigits.substring(0, 4); // Show up to 4 significant digits
                return `0.0${subscriptZeros}${displayDigits}`;
            }
        }
    }
    
    return price.toFixed(6);
};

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
        visible,
        tokenSymbol: token.symbol,
    });

    // Performance optimization: Lazy chart loading state (moved up for proper scoping)
    const [isChartReady, setIsChartReady] = useState(false);
    const [showSimpleSkeleton, setShowSimpleSkeleton] = useState(true);

    // State for tracking hovered price from graph
    const [hoveredPrice, setHoveredPrice] = useState<number | null>(null);
    const [hoveredTimestamp, setHoveredTimestamp] = useState<number | null>(null);
    const [isGraphInteracting, setIsGraphInteracting] = useState<boolean>(false);

    // State for star/favorite functionality
    // Get user address for watchlist operations
    const userAddress = useAppSelector((state) => state.auth.address);

    // Initialize watchlist hooks
    const { loadWatchlist, toggleWatchlist, loading: watchlistLoading } = useWatchlist(userAddress || undefined);
    const isTokenWatchlisted = useIsTokenWatchlisted(token.address);

    // Global toast context
    const { showToast } = useToast();

    // Check if user owns this token in portfolio
    const portfolioData = useAppSelector((state) => state.portfolio.heliusData);
    const solBalance = useAppSelector((state) => state.portfolio.solBalance);

    const ownsToken = (() => {
        // Check if it's SOL (wrapped SOL address or native SOL)
        if (token.address === 'So11111111111111111111111111111111111111112' ||
            token.symbol === 'SOL') {
            // For SOL, check both native balance and portfolio items
            return solBalance > 0 ||
                (portfolioData.nativeBalance && portfolioData.nativeBalance.lamports > 0) ||
                portfolioData.items.some((item) =>
                    (item.id === token.address || item.symbol === 'SOL') &&
                    item.token_info?.balance &&
                    parseFloat(item.token_info.balance) > 0
                );
        }

        // For other tokens, check portfolio items
        return portfolioData.items.some((item) =>
            item.id === token.address &&
            item.token_info?.balance &&
            parseFloat(item.token_info.balance) > 0
        );
    })();

    // Get token balance and USD value for holdings section
    const getTokenHoldings = () => {
        if (!ownsToken) return { balance: 0, balanceString: '0', usdValue: 0 };

        // Handle SOL specially
        if (token.address === 'So11111111111111111111111111111111111111112' ||
            token.symbol === 'SOL') {
            const balance = solBalance;
            const usdValue = balance * (displayPrice || token.price || 0);
            return {
                balance,
                balanceString: balance.toFixed(3), // Show 3 decimals for SOL
                usdValue
            };
        }

        // Handle other tokens
        const portfolioItem = portfolioData.items.find((item) =>
            item.id === token.address &&
            item.token_info?.balance &&
            parseFloat(item.token_info.balance) > 0
        );

        if (portfolioItem && portfolioItem.token_info) {
            const rawBalance = parseFloat(portfolioItem.token_info.balance);
            const decimals = portfolioItem.token_info.decimals || 6;
            const balance = rawBalance / Math.pow(10, decimals);
            const price = portfolioItem.token_info.price_info?.price_per_token || displayPrice || token.price || 0;
            const usdValue = balance * price;

            return {
                balance,
                balanceString: formatNumber(balance),
                usdValue
            };
        }

        return { balance: 0, balanceString: '0', usdValue: 0 };
    };

    const tokenHoldings = getTokenHoldings();

    // Get social links from metadata
    const getSocialLinks = () => {
        const links = {
            twitter: null as string | null,
            telegram: null as string | null,
            website: null as string | null,
        };

        // Check various possible metadata structures for social links
        if (metadata) {
            // Check extensions for social links
            const ext: any = metadata.extensions || {};
            links.twitter = ext.twitter || ext.twitterUrl || ext.twitter_url || null;
            links.telegram = ext.telegram || ext.telegramUrl || ext.telegram_url || null;
            links.website = ext.website || ext.websiteUrl || ext.website_url || ext.web || null;

            // Also check direct properties
            links.twitter = links.twitter || metadata.twitter || metadata.twitterUrl || null;
            links.telegram = links.telegram || metadata.telegram || metadata.telegramUrl || null;
            links.website = links.website || metadata.website || metadata.websiteUrl || metadata.web || null;
        }

        return links;
    };

    const socialLinks = getSocialLinks();
    const hasSocialLinks = socialLinks.twitter || socialLinks.telegram || socialLinks.website;

    // Get token description from metadata
    const getTokenDescription = () => {
        if (!metadata) return null;

        // Check various possible fields for description
        return metadata.description ||
            metadata.extensions?.description ||
            metadata.info?.description ||
            metadata.about ||
            null;
    };

    const tokenDescription = getTokenDescription();

    // Handle social link press
    const handleSocialLinkPress = async (url: string) => {
        try {
            const supported = await Linking.canOpenURL(url);
            if (supported) {
                await Linking.openURL(url);
            } else {
                Alert.alert('Error', 'Cannot open this link');
            }
        } catch (error) {
            console.error('Failed to open link:', error);
            Alert.alert('Error', 'Failed to open link');
        }
    };

    // Handle explorer (Solscan) press
    const handleExplorerPress = () => {
        const solscanUrl = `https://solscan.io/token/${token.address}`;
        handleSocialLinkPress(solscanUrl);
    };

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

    // ✅ OPTIMIZED: Comprehensive cleanup on component unmount or when modal becomes invisible
    useEffect(() => {
        if (!visible) {
            setLastLivePrice(null);
            setMergedChartData([]);
            setHoveredPrice(null);
            setHoveredTimestamp(null);
            setIsGraphInteracting(false);
        }
    }, [visible]);

    // ✅ FIX: Component unmount cleanup
    useEffect(() => {
        return () => {
            // Clear all animation values
            try {
                chartFadeAnim.removeAllListeners();
                swapButtonScale.removeAllListeners();
                scrollY.removeAllListeners();
                headerCondensed.removeAllListeners();
                starOpacity.removeAllListeners();
                priceOpacity.removeAllListeners();
                priceScale.removeAllListeners();
                mainPriceOpacity.removeAllListeners();
            } catch (error) {
                console.warn('[TokenDetailsSheet] Final cleanup warning:', error);
            }
            
            // Clear any pending chart timer
            if (chartPrepTimerRef.current) {
                clearTimeout(chartPrepTimerRef.current);
                chartPrepTimerRef.current = null;
            }
        };
    }, []);

    // Load watchlist when component becomes visible and user is authenticated
    useEffect(() => {
        if (visible && userAddress) {
            loadWatchlist();
        }
    }, [visible, userAddress, loadWatchlist]);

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

    // Animation values for scroll-based header condensing
    const scrollY = useRef(new Animated.Value(0)).current;
    const headerCondensed = useRef(new Animated.Value(0)).current;

    // Fast but smooth transitions for great UX
    const [isCondensed, setIsCondensed] = useState(false);
    const starOpacity = useRef(new Animated.Value(1)).current;
    const priceOpacity = useRef(new Animated.Value(0)).current;
    const priceScale = useRef(new Animated.Value(0.9)).current;
    const mainPriceOpacity = useRef(new Animated.Value(1)).current;

    // Listen to headerCondensed changes and trigger fast animations
    useEffect(() => {
        const listener = headerCondensed.addListener(({ value }) => {
            const shouldCondense = value >= 0.5;

            if (shouldCondense !== isCondensed) {
                setIsCondensed(shouldCondense);

                // Fast, smooth micro-animations (150ms max)
                if (shouldCondense) {
                    // Switching to price view
                    Animated.parallel([
                        Animated.timing(starOpacity, {
                            toValue: 0,
                            duration: 100,
                            easing: Easing.out(Easing.quad),
                            useNativeDriver: true,
                        }),
                        Animated.timing(priceOpacity, {
                            toValue: 1,
                            duration: 150,
                            easing: Easing.out(Easing.quad),
                            useNativeDriver: true,
                        }),
                        Animated.spring(priceScale, {
                            toValue: 1,
                            tension: 300,
                            friction: 20,
                            useNativeDriver: true,
                        }),
                        Animated.timing(mainPriceOpacity, {
                            toValue: 0,
                            duration: 100,
                            easing: Easing.out(Easing.quad),
                            useNativeDriver: true,
                        }),
                    ]).start();
                } else {
                    // Switching to star view
                    Animated.parallel([
                        Animated.timing(priceOpacity, {
                            toValue: 0,
                            duration: 100,
                            easing: Easing.in(Easing.quad),
                            useNativeDriver: true,
                        }),
                        Animated.timing(starOpacity, {
                            toValue: 1,
                            duration: 150,
                            easing: Easing.out(Easing.quad),
                            useNativeDriver: true,
                        }),
                        Animated.timing(priceScale, {
                            toValue: 0.9,
                            duration: 100,
                            useNativeDriver: true,
                        }),
                        Animated.timing(mainPriceOpacity, {
                            toValue: 1,
                            duration: 150,
                            easing: Easing.out(Easing.quad),
                            useNativeDriver: true,
                        }),
                    ]).start();
                }
            }
        });

        return () => {
            headerCondensed.removeListener(listener);
        };
    }, [headerCondensed, isCondensed]);

    // Handle scroll-based header condensing - made snappy and robust
    const handleScroll = Animated.event(
        [{ nativeEvent: { contentOffset: { y: scrollY } } }],
        {
            useNativeDriver: false,
            listener: (event: any) => {
                const offsetY = event.nativeEvent.contentOffset.y;
                const shouldCondense = offsetY > 50; // Start condensing after 50px scroll

                // Instant transition for snappy feel - no gradual animation
                headerCondensed.setValue(shouldCondense ? 1 : 0);
            }
        }
    );

    // ✅ OPTIMIZED: Reset animations when modal closes with proper cleanup
    useEffect(() => {
        if (!visible) {
            // Reset animation values
            chartFadeAnim.setValue(0);
            swapButtonScale.setValue(1);
            scrollY.setValue(0);
            headerCondensed.setValue(0);
            setIsCondensed(false);
            
            // Reset header animation values
            starOpacity.setValue(1);
            priceOpacity.setValue(0);
            priceScale.setValue(0.9);
            mainPriceOpacity.setValue(1);
            
            // Reset component state
            setIsChartReady(false);
            setShowSimpleSkeleton(true);
            
            // ✅ FIX: Clean up animation listeners when closing
            try {
                chartFadeAnim.removeAllListeners();
                swapButtonScale.removeAllListeners();
                scrollY.removeAllListeners();
                headerCondensed.removeAllListeners();
                starOpacity.removeAllListeners();
                priceOpacity.removeAllListeners();
                priceScale.removeAllListeners();
                mainPriceOpacity.removeAllListeners();
            } catch (error) {
                // Animations may have already been cleaned up
                console.warn('[TokenDetailsSheet] Animation cleanup warning:', error);
            }
        }
    }, [visible, chartFadeAnim, swapButtonScale, scrollY, headerCondensed, starOpacity, priceOpacity, priceScale, mainPriceOpacity]);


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

    // Prepare price change data for condensed header
    const priceChangeData = useMemo(() => {
        const change24h = realtimeData?.priceChange24h ?? token.priceChange24h ?? 0;
        const changeAmount = Math.abs(displayPrice * (change24h / 100));
        return {
            amount: `$${changeAmount.toFixed(Math.min(5, changeAmount < 1 ? 5 : 2))}`,
            percentage: formatPriceChange(change24h),
            isPositive: change24h >= 0
        };
    }, [displayPrice, realtimeData?.priceChange24h, token.priceChange24h]);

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



    // ✅ OPTIMIZED: Performance optimized chart loading with proper cleanup
    const chartPrepTimerRef = useRef<NodeJS.Timeout | null>(null);
    
    useEffect(() => {
        if (!visible) return;

        // Phase 1: Show simple skeleton immediately
        setShowSimpleSkeleton(true);
        setIsChartReady(false);

        // Phase 2: After BaseDrawer animation (350ms), prepare chart
        chartPrepTimerRef.current = setTimeout(() => {
            setShowSimpleSkeleton(false);
            setIsChartReady(true);

            // Phase 3: Fade in chart smoothly
            Animated.timing(chartFadeAnim, {
                toValue: 1,
                duration: 200,
                useNativeDriver: true,
            }).start();
            
            chartPrepTimerRef.current = null;
        }, 350);

        return () => {
            if (chartPrepTimerRef.current) {
                clearTimeout(chartPrepTimerRef.current);
                chartPrepTimerRef.current = null;
            }
        };
    }, [visible, chartFadeAnim]);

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

    // Handle star button press with animation
    const handleStarPress = async () => {
        if (!userAddress) {
            showToast('Please log in to use watchlist', true, false);
            return;
        }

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

        // Toggle watchlist state
        const action = await toggleWatchlist(token.address, isTokenWatchlisted);

        // Only show toast for errors, not for successful add/remove operations
        if (!action) {
            showToast('Failed to update watchlist', true, false);
        }
    };

    // Handle buy button press - navigate to swap with token as output (to buy)
    const handleBuyPress = () => {
        // Close the current modal first
        onClose();

        // Navigate to SwapScreen with token as output (user wants to buy this token)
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
    };

    // Handle sell button press - navigate to swap with token as input (to sell)
    const handleSellPress = () => {
        // Close the current modal first
        onClose();

        // Navigate to SwapScreen with token as input (user wants to sell this token)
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
    };

    // Custom header component for TokenDetailsSheet (memoized)

    return (
        <BaseDrawer
            visible={visible}
            onClose={onClose}
            allowDragToClose={true}
            allowBackdropClose={true}
            height="90%"
            header={<View />}
            contentStyle={{ paddingHorizontal: 16 }}
        >
            {/* Sticky Token Header */}
            <View style={{
                position: 'absolute',
                top: 0,
                left: 16,
                right: 16,
                zIndex: 10,
                backgroundColor: COLORS.drawerBg,
                paddingTop: 8,
                paddingBottom: 8,
            }}>
                <TokenHeader
                    token={token}
                    metadata={metadata}
                    swapButtonScale={swapButtonScale}
                    onStarPress={handleStarPress}
                    isStarred={isTokenWatchlisted}
                    headerCondensed={headerCondensed}
                    displayPrice={displayPrice}
                    priceChangeData={priceChangeData}
                    isCondensed={isCondensed}
                    starOpacity={starOpacity}
                    priceOpacity={priceOpacity}
                    priceScale={priceScale}
                />
            </View>

            <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{
                    paddingTop: 80, // Space for sticky header
                    paddingBottom: 100 // Extra padding for fixed buttons
                }}
                showsVerticalScrollIndicator={false}
                bounces={true}
                scrollEnabled={!isGraphInteracting}
                onScroll={handleScroll}
                scrollEventThrottle={16}
            >
                {/* Price Information - Fades out smoothly when header is condensed */}
                <Animated.View style={[
                    styles.priceContainer,
                    { opacity: mainPriceOpacity }
                ]}>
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
                                {formatDollarChange(displayPrice, realtimeData?.priceChange24h ?? token.priceChange24h)} ({formatPriceChange(realtimeData?.priceChange24h ?? token.priceChange24h)})
                            </Text>
                        </View>
                    )}
                </Animated.View>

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

                {/* Your Holdings Section - Only show if user owns this token */}
                {ownsToken && (
                    <View style={styles.holdingsSection}>
                        <Text style={styles.holdingsSectionTitle}>{t('tokenDetails.yourHoldings', { defaultValue: 'Your Holdings' })}</Text>
                        <View style={styles.holdingsGrid}>
                            <View style={styles.holdingsCard}>
                                <Text style={styles.holdingsCardLabel}>Balance</Text>
                                <Text style={styles.holdingsCardValue}>
                                    {tokenHoldings.balanceString} {token.symbol}
                                </Text>
                            </View>
                            <View style={styles.holdingsCard}>
                                <Text style={styles.holdingsCardLabel}>Value</Text>
                                <Text style={styles.holdingsCardValue}>
                                    ${formatNumber(tokenHoldings.usdValue)}
                                </Text>
                            </View>
                        </View>
                    </View>
                )}

                {/* Token Info Section */}
                <View style={styles.tokenInfoSection}>
                    <Text style={styles.sectionTitle}>{t('tokenDetails.tokenInfo', { defaultValue: 'Token Info' })}</Text>
                    <View style={styles.tokenInfoList}>
                        {/* Address */}
                        <View style={styles.tokenInfoItem}>
                            <View style={styles.tokenInfoLeft}>
                                <Icons.AddressPin width={20} height={20} color={COLORS.greyMid} />
                                <Text style={styles.tokenInfoLabel}>Address</Text>
                            </View>
                            <Text style={styles.tokenInfoValue} numberOfLines={1}>
                                {token.address.substring(0, 4)}...{token.address.substring(token.address.length - 4)}
                            </Text>
                        </View>

                        {/* Market Cap */}
                        <View style={styles.tokenInfoItem}>
                            <View style={styles.tokenInfoLeft}>
                                <Icons.MarketCapIcon width={20} height={20} color={COLORS.greyMid} />
                                <Text style={styles.tokenInfoLabel}>Market Cap</Text>
                            </View>
                            <Text style={styles.tokenInfoValue}>
                                {(() => {
                                    const marketCap = realtimeData?.marketCap || tokenOverview?.market_cap || tokenOverview?.marketCap;
                                    return marketCap && marketCap > 0 ? `$${formatNumber(marketCap)}` : '$--';
                                })()}
                            </Text>
                        </View>

                        {/* Volume */}
                        <View style={styles.tokenInfoItem}>
                            <View style={styles.tokenInfoLeft}>
                                <Icons.VolumeIcon width={20} height={20} color={COLORS.greyMid} />
                                <Text style={styles.tokenInfoLabel}>Volume (24h)</Text>
                            </View>
                            <Text style={styles.tokenInfoValue}>
                                {(() => {
                                    const volume = tradeData?.volume_24h || tokenOverview?.volume_24h || tokenOverview?.volume24h;
                                    return volume && volume > 0 ? `$${formatNumber(volume)}` : '$--';
                                })()}
                            </Text>
                        </View>

                        {/* Liquidity */}
                        <View style={styles.tokenInfoItem}>
                            <View style={styles.tokenInfoLeft}>
                                <Icons.LiquidityIcon width={20} height={20} color={COLORS.greyMid} />
                                <Text style={styles.tokenInfoLabel}>Liquidity</Text>
                            </View>
                            <Text style={styles.tokenInfoValue}>
                                {(() => {
                                    const liquidity = realtimeData?.liquidity || tokenOverview?.liquidity || tradeData?.liquidity;
                                    return liquidity && liquidity > 0 ? `$${formatNumber(liquidity)}` : '$--';
                                })()}
                            </Text>
                        </View>

                        {/* Holders */}
                        <View style={styles.tokenInfoItem}>
                            <View style={styles.tokenInfoLeft}>
                                <Icons.HoldersIcon width={20} height={20} color={COLORS.greyMid} />
                                <Text style={styles.tokenInfoLabel}>Holders</Text>
                            </View>
                            <Text style={styles.tokenInfoValue}>
                                {(() => {
                                    const count = realtimeData?.holderCount ||
                                        riskReport?.totalHolders ||
                                        tokenOverview?.holder_count ||
                                        tokenOverview?.holderCount;
                                    return count && count > 0 ? count.toLocaleString() : '--';
                                })()}
                            </Text>
                        </View>

                        {/* Circulating Supply */}
                        <View style={styles.tokenInfoItem}>
                            <View style={styles.tokenInfoLeft}>
                                <Icons.CirculatingSupplyIcon width={20} height={20} color={COLORS.greyMid} />
                                <Text style={styles.tokenInfoLabel}>Circulating Supply</Text>
                            </View>
                            <Text style={styles.tokenInfoValue}>
                                {(() => {
                                    const supply = tokenOverview?.supply?.circulating || tokenOverview?.circulatingSupply;
                                    return supply && supply > 0 ? formatNumber(supply) : '--';
                                })()}
                            </Text>
                        </View>
                    </View>
                </View>

                {/* 24h Performance Section - COMMENTED OUT */}
                {/* 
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
                */}

                {/* Risk Analysis Section (Security Analysis) - Outside container */}
                <Text style={styles.firstSectionTitle}>{t('tokenDetails.securityAnalysis')}</Text>
                <RiskAnalysisSection tokenAddress={token.address} />

                {/* About Token Section - Show if description exists or any social links */}
                {(tokenDescription || hasSocialLinks || true) && (
                    <View style={styles.aboutTokenSection}>
                        <Text style={styles.aboutTokenTitle}>{t('tokenDetails.aboutToken', { defaultValue: 'About Token' })}</Text>

                        {/* Token Description */}
                        {tokenDescription && (
                            <View style={styles.tokenDescriptionContainer}>
                                <Text style={styles.tokenDescription}>
                                    {tokenDescription}
                                </Text>
                            </View>
                        )}

                        {/* Social Links */}
                        <View style={styles.socialLinksGrid}>
                            {/* Top row: Twitter, Website, Telegram */}
                            <View style={styles.socialLinksTopRow}>
                                {socialLinks.twitter && (
                                    <TouchableOpacity
                                        style={styles.socialLinkButton}
                                        onPress={() => handleSocialLinkPress(socialLinks.twitter!)}
                                        activeOpacity={0.8}
                                    >
                                        <Icons.TwitterIcon width={16} height={16} color={COLORS.white} />
                                        <Text style={styles.socialLinkText}>Twitter</Text>
                                    </TouchableOpacity>
                                )}
                                {socialLinks.website && (
                                    <TouchableOpacity
                                        style={styles.socialLinkButton}
                                        onPress={() => handleSocialLinkPress(socialLinks.website!)}
                                        activeOpacity={0.8}
                                    >
                                        <Icons.WebsiteIcon width={16} height={16} color={COLORS.white} />
                                        <Text style={styles.socialLinkText}>Website</Text>
                                    </TouchableOpacity>
                                )}
                                {socialLinks.telegram && (
                                    <TouchableOpacity
                                        style={styles.socialLinkButton}
                                        onPress={() => handleSocialLinkPress(socialLinks.telegram!)}
                                        activeOpacity={0.8}
                                    >
                                        <Icons.TelegramIcon width={16} height={16} color={COLORS.white} />
                                        <Text style={styles.socialLinkText}>Telegram</Text>
                                    </TouchableOpacity>
                                )}
                            </View>

                            {/* Bottom row: Explorer (full width) */}
                            <TouchableOpacity
                                style={styles.explorerButton}
                                onPress={handleExplorerPress}
                                activeOpacity={0.8}
                            >
                                <Icons.searchIcon width={16} height={16} color={COLORS.white} />
                                <Text style={styles.explorerText}>Explorer</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                )}
            </ScrollView>

            {/* Fixed Bottom Buttons */}
            <View style={styles.fixedBottomSection}>
                {ownsToken ? (
                    // Show both Sell and Buy buttons when user owns the token
                    <View style={styles.twoButtonContainer}>
                        <TouchableOpacity
                            style={[styles.sellButton, styles.bottomButton]}
                            onPress={handleSellPress}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.sellButtonText}>Sell</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.buyButton, styles.bottomButton]}
                            onPress={handleBuyPress}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.buyButtonText}>Buy</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    // Show single Buy Token button when user doesn't own the token
                    <TouchableOpacity
                        style={[styles.buyTokenButton, styles.bottomButton]}
                        onPress={handleBuyPress}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.buyTokenButtonText}>Buy Token</Text>
                    </TouchableOpacity>
                )}
            </View>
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