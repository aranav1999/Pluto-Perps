import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
    View,
    StyleSheet,
    Platform,
    Text,
    ActivityIndicator,
    Dimensions,
    Animated,
} from 'react-native';
import { WebView } from 'react-native-webview';
import COLORS from '@/assets/colors';
import ChartSkeleton from '@/shared/components/ChartSkeleton';
import {
    getDriftDatafeedInstance,
    destroyDriftDatafeedInstance,
} from '@/services/driftDatafeedService';
import { driftWebSocketService } from '@/shared/services/driftWebSocketService';
import { DriftChartDataProcessor } from '@/shared/utils/driftChartDataProcessor';
import { earlyWebSocketInitializer } from '@/shared/services/earlyWebSocketInitializer';
import { chartDataCache } from '@/shared/services/chartDataCache';

declare global {
    interface Window {
        ReactNativeWebView?: {
            postMessage: (message: string) => void;
        };
    }
}

const { width: screenWidth } = Dimensions.get('window');

interface TradingViewChartProps {
    symbol: string;
    interval?: string;
    theme?: 'dark' | 'light';
    height?: number;
    width?: number;
    onPriceChange?: (price: number, priceChangePercent?: number) => void;
    onVolumeChange?: (volume: number) => void;
    onReady?: () => void;
    marketType?: 'spot' | 'perp';
    timeframe?: string;
    showOrderBook?: boolean;
}

export interface TradingViewChartRef {
    changeSymbol: (newSymbol: string) => void;
    changeTimeframe: (newTimeframe: string) => void;
}

const TradingViewChart: React.FC<TradingViewChartProps> = React.memo(({
    symbol,
    interval = '1',
    theme = 'dark',
    height = 400,
    onPriceChange,
    onVolumeChange,
    onReady,
    marketType = 'perp',
    timeframe = '1m',
}) => {
    const webViewRef = useRef<WebView>(null);
    const webViewUrlRef = useRef('https://tv-chart-perps.vercel.app/');
    
    // Check if WebSocket is already connected and market is pre-subscribed
    const wsStatus = earlyWebSocketInitializer.getConnectionStatus();
    const isMarketPreSubscribed = earlyWebSocketInitializer.isMarketSubscribed(symbol);
    const [hasCachedData, setHasCachedData] = useState(false);
    
    // Always show loading initially to prevent white screen
    const [isLoading, setIsLoading] = useState(true);
    const [isChartReady, setIsChartReady] = useState(false);
    const isConfigSentRef = useRef(false); // Use ref instead of state
    const isDataLoadedRef = useRef(false); // Start as false until data is loaded
    const isWebViewLoadedRef = useRef(false); // Use ref instead of state
    const driftDatafeedRef = useRef<any>(null);
    const retryCount = useRef(0);
    const maxRetries = 3;
    
    // Loading opacity animation - start visible to prevent white screen
    const loadingOpacity = useRef(new Animated.Value(1)).current; // Start visible

    // Real-time WebSocket data processor
    const [dataProcessor] = useState(() => new DriftChartDataProcessor());
    const marketKey = `${symbol}_${marketType}`;

    // Format symbol for display
    const formattedSymbol = symbol.includes(':') ? symbol : `DRIFT:${symbol}`;

    // Convert interval format
    const getIntervalFromTimeframe = (tf: string): string => {
        const intervalMap: { [key: string]: string } = {
            '1m': '1',
            '5m': '5',
            '15m': '15',
            '30m': '30',
            '1h': '60',
            '4h': '240',
            '1d': '1D',
        };
        return intervalMap[tf] || '1';
    };

    const chartInterval = getIntervalFromTimeframe(timeframe);
    
    // Track current symbol and interval to prevent unnecessary updates
    const [currentSymbol, setCurrentSymbol] = useState(formattedSymbol);
    const [currentInterval, setCurrentInterval] = useState(chartInterval);

    // ✅ CRITICAL: Check for cached data IMMEDIATELY on mount
    useEffect(() => {
        chartDataCache.getChartData(symbol).then(cachedData => {
            if (cachedData) {
                setHasCachedData(true);
                // Don't immediately hide loading - wait for WebView to be ready
                // This prevents white screen flash
            }
        });
    }, []); // Empty deps - run only once on mount

    // Initialize Drift datafeed
    useEffect(() => {
        console.log('TradingViewChart: Initializing Drift datafeed');
        driftDatafeedRef.current = getDriftDatafeedInstance();
        
        // Log WebSocket status for debugging
        const wsStatus = earlyWebSocketInitializer.getConnectionStatus();
        console.log('🔌 TradingViewChart: WebSocket status:', {
            isConnected: wsStatus.isConnected,
            connectionState: wsStatus.connectionState,
            subscribedMarkets: wsStatus.subscribedMarkets,
            isCurrentMarketPreSubscribed: earlyWebSocketInitializer.isMarketSubscribed(symbol)
        });

        // Load cached chart data immediately
        const loadCachedData = async () => {
            try {
                const cachedData = await chartDataCache.getChartData(symbol);
                if (cachedData) {
                    setHasCachedData(true);
                    
                    // Show cached data immediately but keep skeleton until WebView loads
                    if (onPriceChange) {
                        console.log(`📊 TradingViewChart: Showing cached data for ${symbol}:`, cachedData.lastPrice);
                        onPriceChange(cachedData.lastPrice, cachedData.priceChangePercent);
                        
                        if (onVolumeChange && cachedData.volume24h) {
                            onVolumeChange(cachedData.volume24h);
                        }
                    }
                }
            } catch (error) {
                console.warn('Failed to load cached chart data:', error);
            }
        };
        
        loadCachedData();

        return () => {
            console.log('TradingViewChart: Cleaning up Drift datafeed');
            // Note: We don't destroy the singleton here as it might be used elsewhere
        };
    }, [symbol, onPriceChange, onVolumeChange]);

    // Real-time WebSocket connection for price updates
    useEffect(() => {
        const handleTradeData = (data: any) => {
            try {
                // Process trade data to get real-time price and percentage
                const processedCandle = dataProcessor.processTrade(marketKey, data);

                if (processedCandle) {
                    const latestPrice = dataProcessor.getLastPrice(marketKey);
                    const priceChangePercent = dataProcessor.getPriceChangePercent(marketKey);

                    if (latestPrice !== null && onPriceChange) {
                        onPriceChange(latestPrice, priceChangePercent);
                        
                        // Cache the chart data for instant loading next time
                        chartDataCache.storeChartData(symbol, {
                            lastPrice: latestPrice,
                            priceChangePercent: priceChangePercent || 0,
                            volume24h: 0, // Will be updated separately
                            high24h: 0,
                            low24h: 0,
                        }).catch(console.warn);
                    }
                }
            } catch (error) {
                console.error('💥 TradingViewChart: Error processing real-time trade data:', error);
            }
        };

        // Subscribe to real-time WebSocket data
        const tradeEventKey = `trades_${marketType}_${symbol}`;
        console.log(`🔔 TradingViewChart: Setting up real-time data listener: ${tradeEventKey}`);

        // Clear any existing data for this market in the processor
        dataProcessor.clearMarketData(marketKey);

        driftWebSocketService.addEventListener(tradeEventKey, handleTradeData);
        
        // Check if market is already pre-subscribed
        if (earlyWebSocketInitializer.isMarketSubscribed(symbol)) {
            console.log(`✅ TradingViewChart: Market ${symbol} already pre-subscribed via early init`);
        } else {
            console.log(`🔔 TradingViewChart: Subscribing to new market: ${symbol}`);
            driftWebSocketService.subscribeToTrades(marketType, symbol);
            // Also add to early initializer for future instant loading
            earlyWebSocketInitializer.subscribeToMarket(marketType, symbol);
        }

        return () => {
            console.log(`🔄 TradingViewChart: Cleaning up WebSocket for market: ${symbol}`);
            console.log(`🔄 TradingViewChart: Unsubscribing from real-time data: ${tradeEventKey}`);

            // Remove event listener first
            driftWebSocketService.removeEventListener(tradeEventKey, handleTradeData);

            // Then unsubscribe from trades
            driftWebSocketService.unsubscribeFromTrades(marketType, symbol);

            // Clear market data from processor
            dataProcessor.clearMarketData(marketKey);
            
            // Clear any pending debounce timers
            if (symbolUpdateTimerRef.current) {
                clearTimeout(symbolUpdateTimerRef.current);
            }
            if (intervalUpdateTimerRef.current) {
                clearTimeout(intervalUpdateTimerRef.current);
            }
        };
    }, [symbol, marketType, dataProcessor, marketKey, onPriceChange]); // Added all dependencies

    // Handle messages from WebView
    const handleWebViewMessage = useCallback((event: any) => {
        try {
            const message = JSON.parse(event.nativeEvent.data);

            switch (message.type) {
                case 'COMPONENT_READY':
                    // Reset retry count on successful component ready
                    retryCount.current = 0;
                    // Send configuration if not already sent
                    if (!isConfigSentRef.current && !isConfigSentRef.current) {
                        sendChartConfig();
                    }
                    break;

                case 'CHART_READY':
                    console.log('TradingViewChart: Chart initialized with symbol:', message.payload?.symbol);
                    setIsChartReady(true);

                    // Update symbol and interval after chart is ready
                    if (message.payload?.symbol !== formattedSymbol) {
                        updateSymbol(formattedSymbol);
                    }
                    if (message.payload?.interval !== chartInterval) {
                        updateInterval(chartInterval);
                    }

                    onReady?.();
                    break;

                case 'PRICE_UPDATE':
                    if (message.payload?.price && onPriceChange) {
                        // This is from the WebView chart, but we prefer real-time WebSocket data
                        // Only use this as fallback if WebSocket data is not available
                        const wsPrice = dataProcessor.getLastPrice(marketKey);
                        if (wsPrice === null) {
                            onPriceChange(message.payload.price);
                        }
                    }
                    break;

                case 'VOLUME_UPDATE':
                    if (message.payload?.volume && onVolumeChange) {
                        onVolumeChange(message.payload.volume);
                    }
                    break;

                case 'DATA_LOADED':
                    console.log('TradingViewChart: Chart data loaded');
                    isDataLoadedRef.current = true;
                    break;

                case 'INTERVAL_CHANGED':
                    console.log('TradingViewChart: Interval changed to:', message.payload?.interval);
                    break;

                case 'SYMBOL_CHANGED':
                    console.log('TradingViewChart: Symbol changed to:', message.payload?.symbol);
                    break;

                case 'ERROR':
                    console.error('TradingViewChart: Chart error:', message.payload?.error);
                    // Retry configuration if we get an error and haven't exceeded retries
                    if (!isChartReady && retryCount.current < maxRetries) {
                        retryCount.current++;
                        console.log(`TradingViewChart: Retrying configuration (attempt ${retryCount.current}/${maxRetries})`);
                        setTimeout(() => {
                            isConfigSentRef.current = false;
                            sendChartConfig();
                        }, 1000 * retryCount.current); // Exponential backoff
                    }
                    break;

                default:
                    console.log('TradingViewChart: Unknown message type:', message.type);
            }
        } catch (error) {
            console.error('TradingViewChart: Error parsing message:', error);
        }
    }, [formattedSymbol, chartInterval, onPriceChange, onVolumeChange, onReady, isChartReady, dataProcessor, marketKey]);

    // Send chart configuration to WebView
    const sendChartConfig = useCallback(() => {
        if (!webViewRef.current || isConfigSentRef.current) {
            return;
        }

        console.log('TradingViewChart: Sending chart configuration for:', formattedSymbol);

        const config = {
            type: 'UPDATE_CHART_CONFIG',
            payload: {
                symbol: formattedSymbol,
                interval: chartInterval,
                theme: theme === 'dark' ? 'Dark' : 'Light',
                autosize: true,
                timezone: 'Etc/UTC',
                locale: 'en',
                debug: true,
                disabled_features: [
                    'use_localstorage_for_settings',
                    'volume_force_overlay',
                    'border_around_the_chart',
                    'header_saveload',
                    'header_fullscreen_button',
                    'go_to_date',
                    'study_templates',
                    'tick_labels',
                    'header_symbol_search',
                    'header_compare',
                    'bottom_toolbar',
                    'header_screenshot',
                ],
                enabled_features: [
                    'side_toolbar_in_fullscreen_mode',
                    'header_in_fullscreen_mode',
                    'constraint_dialogs_movement',
                    'adaptive_logo',
                    'hide_left_toolbar_by_default',
                    'move_logo_to_main_pane',
                    'touch_friendly_mobile',
                    'mobile_trading_chart',
                ],
                overrides: {
                    'paneProperties.legendProperties.showSeriesTitle': false,
                    'paneProperties.topMargin': 15,
                    'paneProperties.bottomMargin': 15,
                },
            },
        };

        // Send configuration
        webViewRef.current.postMessage(JSON.stringify(config));

        // Always enable Drift datafeed for perps
        setTimeout(() => {
            if (webViewRef.current) {
                const datafeedMessage = {
                    type: 'ENABLE_DRIFT_DATAFEED',
                    payload: true,
                };
                webViewRef.current.postMessage(JSON.stringify(datafeedMessage));
                console.log('TradingViewChart: Drift datafeed enabled');
            }
        }, 100);

        // Send UI customization
        setTimeout(() => {
            if (webViewRef.current) {
                const uiCustomizationMessage = {
                    type: 'UPDATE_UI_CUSTOMIZATION',
                    payload: {
                        colors: {
                            background: COLORS.background,
                            text: COLORS.white,
                            gridlines: COLORS.borderDarkColor,
                            upColor: '#26a699', // Custom green color for bullish candles
                            downColor: '#EF4444', // Traditional red for bearish
                            border: COLORS.borderDarkColor,
                        },
                    },
                };
                webViewRef.current.postMessage(JSON.stringify(uiCustomizationMessage));
                console.log('TradingViewChart: UI customization sent');
            }
        }, 200);

        isConfigSentRef.current = true;
        console.log('TradingViewChart: Chart config sent successfully');
    }, [formattedSymbol, chartInterval, theme]);

    // Debounce timer refs
    const symbolUpdateTimerRef = useRef<NodeJS.Timeout | null>(null);
    const intervalUpdateTimerRef = useRef<NodeJS.Timeout | null>(null);

    // Update symbol with debounce
    const updateSymbol = useCallback((newSymbol: string) => {
        if (!webViewRef.current || !isChartReady) {
            return;
        }

        // Clear any pending update
        if (symbolUpdateTimerRef.current) {
            clearTimeout(symbolUpdateTimerRef.current);
        }

        // Debounce the update
        symbolUpdateTimerRef.current = setTimeout(() => {
            console.log('TradingViewChart: Updating symbol to:', newSymbol);
            const message = {
                type: 'UPDATE_SYMBOL',
                payload: { symbol: newSymbol },
            };
            webViewRef.current?.postMessage(JSON.stringify(message));
        }, 100); // 100ms debounce
    }, [isChartReady]);

    // Update interval with debounce
    const updateInterval = useCallback((newInterval: string) => {
        if (!webViewRef.current || !isChartReady) {
            return;
        }

        // Clear any pending update
        if (intervalUpdateTimerRef.current) {
            clearTimeout(intervalUpdateTimerRef.current);
        }

        // Debounce the update
        intervalUpdateTimerRef.current = setTimeout(() => {
            console.log('TradingViewChart: Updating interval to:', newInterval);
            const message = {
                type: 'UPDATE_INTERVAL',
                payload: { interval: newInterval },
            };
            webViewRef.current?.postMessage(JSON.stringify(message));
        }, 100); // 100ms debounce
    }, [isChartReady]);

    // Handle prop changes without causing flicker
    useEffect(() => {
        if (isChartReady && formattedSymbol !== currentSymbol) {
            // Don't show loading for symbol changes - chart handles it internally
            updateSymbol(formattedSymbol);
            setCurrentSymbol(formattedSymbol);
        }
    }, [formattedSymbol, isChartReady, updateSymbol, currentSymbol]);

    useEffect(() => {
        if (isChartReady && chartInterval !== currentInterval) {
            // Don't show loading for interval changes - they're usually instant
            updateInterval(chartInterval);
            setCurrentInterval(chartInterval);
        }
    }, [chartInterval, isChartReady, updateInterval, currentInterval]);

    // Update loading state when all conditions are met
    useEffect(() => {
        // Only hide loading when WebView is properly loaded and chart is ready
        const isReady = isWebViewLoadedRef.current && isChartReady;
        
        if (isReady && isLoading) {
            console.log('TradingViewChart: Chart ready, hiding loading skeleton');
            
            // Hide loading with smooth animation
            Animated.timing(loadingOpacity, {
                toValue: 0,
                duration: 300,
                useNativeDriver: true,
            }).start(() => {
                setIsLoading(false);
            });
        }
    }, [isChartReady, isLoading]);

    // Fallback timeout - hide loading after reasonable time if chart doesn't load
    useEffect(() => {
        if (isLoading) {
            const timeout = setTimeout(() => {
                console.log('TradingViewChart: Fallback timeout reached, hiding loading skeleton');
                if (isLoading) {
                    Animated.timing(loadingOpacity, {
                        toValue: 0,
                        duration: 300,
                        useNativeDriver: true,
                    }).start(() => {
                        setIsLoading(false);
                    });
                }
            }, 10000); // 10 second fallback

            return () => clearTimeout(timeout);
        }
    }, [isLoading, loadingOpacity]);

    // Reset flags when WebView reloads
    const handleWebViewLoadStart = useCallback(() => {
        // Only reset flags on first load to prevent flickering
        if (!isWebViewLoadedRef.current) {
            isConfigSentRef.current = false;
            setIsChartReady(false);
            isDataLoadedRef.current = false;
            // Keep loading true to prevent white screen
            setIsLoading(true);
        }
    }, []);

    // Handle WebView load end
    const handleWebViewLoadEnd = useCallback(() => {
        console.log('TradingViewChart: WebView load ended');
        isWebViewLoadedRef.current = true;
        // Give the page a moment to initialize before sending config
        setTimeout(() => {
            if (!isConfigSentRef.current) {
                sendChartConfig();
            }
        }, 500);
    }, [sendChartConfig]);

    // Change symbol programmatically
    const changeSymbol = useCallback((newSymbol: string) => {
        const formattedNewSymbol = newSymbol.includes(':') ? newSymbol : `DRIFT:${newSymbol}`;
        if (webViewRef.current && isChartReady) {
            console.log('TradingViewChart: Programmatically changing symbol to:', formattedNewSymbol);
            webViewRef.current.postMessage(JSON.stringify({
                type: 'UPDATE_SYMBOL',
                payload: { symbol: formattedNewSymbol }
            }));
        }
    }, [isChartReady]);

    // Change timeframe programmatically
    const changeTimeframe = useCallback((newTimeframe: string) => {
        const newInterval = getIntervalFromTimeframe(newTimeframe);
        if (webViewRef.current && isChartReady) {
            console.log('TradingViewChart: Programmatically changing interval to:', newInterval);
            webViewRef.current.postMessage(JSON.stringify({
                type: 'UPDATE_INTERVAL',
                payload: { interval: newInterval }
            }));
        }
    }, [isChartReady]);

        return (
        <View style={[styles.container, {height}]}>
            {isLoading && (
                <Animated.View style={[styles.loadingContainer, {opacity: loadingOpacity}]}>
                    <ChartSkeleton width={screenWidth} height={height} />
                </Animated.View>
            )}
            <View style={styles.webViewContainer}>
                <WebView
                    ref={webViewRef}
                    source={{uri: webViewUrlRef.current}}
                    style={styles.webView}
                    onMessage={handleWebViewMessage}
                    javaScriptEnabled={true}
                    domStorageEnabled={true}
                    startInLoadingState={false} // Prevent native loading indicator
                    mixedContentMode="compatibility"
                    allowsInlineMediaPlayback={true}
                    mediaPlaybackRequiresUserAction={false}
                    nestedScrollEnabled={false}
                    bounces={false}
                    scrollEnabled={false} // Disable scrolling to prevent accidental page moves
                    showsVerticalScrollIndicator={false}
                    showsHorizontalScrollIndicator={false}
                    cacheEnabled={true}
                    cacheMode={'LOAD_CACHE_ELSE_NETWORK'}
                    onLoadStart={handleWebViewLoadStart}
                    onLoadEnd={handleWebViewLoadEnd}
                    onError={error => {
                        console.error('TradingViewChart: WebView error:', error);
                        setIsLoading(false);
                        isWebViewLoadedRef.current = false;
                        setIsChartReady(false);
                        isDataLoadedRef.current = false;
                    }}
                    // iOS specific optimizations
                    allowsBackForwardNavigationGestures={false}
                    allowsLinkPreview={false}
                    pagingEnabled={false}
                    // Android specific optimizations
                    androidLayerType="hardware"
                    setSupportMultipleWindows={false}
                    // Keep WebView instance alive
                    injectedJavaScriptBeforeContentLoaded={`
                        window.isReactNativeWebView = true;
                        // Set background color immediately to prevent white flash
                        document.documentElement.style.backgroundColor = '#0c101a';
                        document.body.style.backgroundColor = '#0c101a';
                        // Prevent page unload
                        window.addEventListener('beforeunload', function(e) {
                            e.preventDefault();
                            e.returnValue = '';
                            return false;
                        });
                        true;
                    `}
                />
            </View>
        </View>
    );
}, (prevProps, nextProps) => {
    // Custom comparison to prevent unnecessary re-renders
    return (
        prevProps.symbol === nextProps.symbol &&
        prevProps.timeframe === nextProps.timeframe &&
        prevProps.theme === nextProps.theme &&
        prevProps.height === nextProps.height &&
        prevProps.width === nextProps.width &&
        prevProps.marketType === nextProps.marketType &&
        prevProps.interval === nextProps.interval &&
        prevProps.showOrderBook === nextProps.showOrderBook
        // Don't compare callback functions as they might change on every render
    );
});

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
        position: 'relative',
        width: '100%',
    },
    webView: {
        flex: 1,
        backgroundColor: COLORS.background,
        width: '100%',
        height: '100%',
        opacity: 0.99, // Prevents white flash on some devices
    },
    webViewContainer: {
        flex: 1,
        width: '100%',
        height: '100%',
        backgroundColor: COLORS.background,
    },
    loadingContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: COLORS.background,
        zIndex: 1000,
    },
});

TradingViewChart.displayName = 'TradingViewChart';

export default TradingViewChart; 