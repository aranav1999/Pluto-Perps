import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
    View,
    StyleSheet,
    Platform,
    Text,
    ActivityIndicator,
    Dimensions,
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

const TradingViewChart: React.FC<TradingViewChartProps> = ({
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
    const [isLoading, setIsLoading] = useState(true);
    const [isChartReady, setIsChartReady] = useState(false);
    const [isConfigSent, setIsConfigSent] = useState(false);
    const [isDataLoaded, setIsDataLoaded] = useState(false);
    const [isWebViewLoaded, setIsWebViewLoaded] = useState(false);
    const configSentRef = useRef(false); // Use ref to prevent re-render loops
    const driftDatafeedRef = useRef<any>(null);
    const retryCount = useRef(0);
    const maxRetries = 3;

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

    // Initialize Drift datafeed
    useEffect(() => {
        console.log('TradingViewChart: Initializing Drift datafeed');
        driftDatafeedRef.current = getDriftDatafeedInstance();

        return () => {
            console.log('TradingViewChart: Cleaning up Drift datafeed');
            // Note: We don't destroy the singleton here as it might be used elsewhere
        };
    }, []);

    // Real-time WebSocket connection for price updates
    useEffect(() => {
        console.log(`🔄 TradingViewChart: Setting up WebSocket for market: ${symbol}`);

        const handleTradeData = (data: any) => {
            try {
                console.log('📡 TradingViewChart: Received real-time trade data for', symbol, ':', data);

                // Process trade data to get real-time price and percentage
                const processedCandle = dataProcessor.processTrade(marketKey, data);

                if (processedCandle) {
                    const latestPrice = dataProcessor.getLastPrice(marketKey);
                    const priceChangePercent = dataProcessor.getPriceChangePercent(marketKey);

                    if (latestPrice !== null && onPriceChange) {
                        console.log(`📊 TradingViewChart: Price update for ${symbol} - $${latestPrice.toFixed(4)}, Change: ${priceChangePercent.toFixed(2)}%`);
                        onPriceChange(latestPrice, priceChangePercent);
                    }
                }
            } catch (error) {
                console.error('💥 TradingViewChart: Error processing real-time trade data:', error);
            }
        };

        // Subscribe to real-time WebSocket data
        const tradeEventKey = `trades_${marketType}_${symbol}`;
        console.log(`🔔 TradingViewChart: Subscribing to real-time data: ${tradeEventKey}`);

        // Clear any existing data for this market in the processor
        dataProcessor.clearMarketData(marketKey);

        driftWebSocketService.addEventListener(tradeEventKey, handleTradeData);
        driftWebSocketService.subscribeToTrades(marketType, symbol);

        return () => {
            console.log(`🔄 TradingViewChart: Cleaning up WebSocket for market: ${symbol}`);
            console.log(`🔄 TradingViewChart: Unsubscribing from real-time data: ${tradeEventKey}`);

            // Remove event listener first
            driftWebSocketService.removeEventListener(tradeEventKey, handleTradeData);

            // Then unsubscribe from trades
            driftWebSocketService.unsubscribeFromTrades(marketType, symbol);

            // Clear market data from processor
            dataProcessor.clearMarketData(marketKey);
        };
    }, [symbol, marketType, dataProcessor, marketKey, onPriceChange]); // Added all dependencies

    // Handle messages from WebView
    const handleWebViewMessage = useCallback((event: any) => {
        try {
            const message = JSON.parse(event.nativeEvent.data);
            console.log('TradingViewChart: Received message:', message.type);

            switch (message.type) {
                case 'COMPONENT_READY':
                    console.log('TradingViewChart: Hosted chart component ready');
                    // Reset retry count on successful component ready
                    retryCount.current = 0;
                    // Send configuration if not already sent
                    if (!configSentRef.current && !isConfigSent) {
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
                    setIsDataLoaded(true);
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
                            configSentRef.current = false;
                            setIsConfigSent(false);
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
    }, [formattedSymbol, chartInterval, isConfigSent, onPriceChange, onVolumeChange, onReady, isChartReady, dataProcessor, marketKey]);

    // Send chart configuration to WebView
    const sendChartConfig = useCallback(() => {
        if (!webViewRef.current || configSentRef.current) {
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
                    'header_settings',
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

        configSentRef.current = true;
        setIsConfigSent(true);
        console.log('TradingViewChart: Chart config sent successfully');
    }, [formattedSymbol, chartInterval, theme]);

    // Update symbol
    const updateSymbol = useCallback((newSymbol: string) => {
        if (!webViewRef.current || !isChartReady) {
            return;
        }

        console.log('TradingViewChart: Updating symbol to:', newSymbol);
        const message = {
            type: 'UPDATE_SYMBOL',
            payload: { symbol: newSymbol },
        };
        webViewRef.current.postMessage(JSON.stringify(message));
    }, [isChartReady]);

    // Update interval
    const updateInterval = useCallback((newInterval: string) => {
        if (!webViewRef.current || !isChartReady) {
            return;
        }

        console.log('TradingViewChart: Updating interval to:', newInterval);
        const message = {
            type: 'UPDATE_INTERVAL',
            payload: { interval: newInterval },
        };
        webViewRef.current.postMessage(JSON.stringify(message));
    }, [isChartReady]);

    // Handle prop changes
    useEffect(() => {
        if (isChartReady) {
            setIsDataLoaded(false); // Reset data loaded state when symbol changes
            setIsLoading(true); // Show loading skeleton again for new symbol
            updateSymbol(formattedSymbol);
        }
    }, [formattedSymbol, isChartReady, updateSymbol]);

    useEffect(() => {
        if (isChartReady) {
            setIsDataLoaded(false); // Reset data loaded state when interval changes
            setIsLoading(true); // Show loading skeleton again for new interval
            updateInterval(chartInterval);
        }
    }, [chartInterval, isChartReady, updateInterval]);

    // Update loading state when all conditions are met
    useEffect(() => {
        const allReady = isWebViewLoaded && isChartReady && isDataLoaded;
        if (allReady && isLoading) {
            console.log('TradingViewChart: All components ready, hiding loading skeleton');
            setIsLoading(false);
        }
    }, [isWebViewLoaded, isChartReady, isDataLoaded, isLoading]);

    // Fallback timeout - hide loading after 15 seconds even if data not loaded
    useEffect(() => {
        if (isWebViewLoaded && isChartReady && !isDataLoaded) {
            const timeout = setTimeout(() => {
                console.log('TradingViewChart: Timeout reached, hiding loading skeleton even without data loaded signal');
                setIsDataLoaded(true); // Force data loaded state
            }, 15000); // 15 second timeout

            return () => clearTimeout(timeout);
        }
    }, [isWebViewLoaded, isChartReady, isDataLoaded]);

    // Log current state for debugging
    useEffect(() => {
        console.log('TradingViewChart: Rendering with state:', {
            formattedSymbol,
            interval: chartInterval,
            isWebViewLoaded,
            isChartReady,
            isDataLoaded,
            isLoading,
        });
    });

    // Log prop changes
    useEffect(() => {
        console.log('TradingViewChart: Props changed:', {
            symbol,
            interval,
            theme,
            height,
            marketType,
            timeframe,
        });
    }, [symbol, interval, theme, height, marketType, timeframe]);

    // Reset flags when WebView reloads
    const handleWebViewLoadStart = useCallback(() => {
        console.log('TradingViewChart: WebView load started');
        setIsLoading(true);
        setIsConfigSent(false);
        setIsChartReady(false);
        setIsDataLoaded(false);
        setIsWebViewLoaded(false);
        configSentRef.current = false; // Reset ref as well
    }, []);

    // Handle WebView load end
    const handleWebViewLoadEnd = useCallback(() => {
        console.log('TradingViewChart: WebView load ended');
        setIsWebViewLoaded(true);
        // Give the page a moment to initialize before sending config
        setTimeout(() => {
            if (!configSentRef.current && !isConfigSent) {
                sendChartConfig();
            }
        }, 500);
    }, [isConfigSent, sendChartConfig]);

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
        <View style={[styles.container, { height }]}>
            {isLoading && (
                <View style={styles.loadingContainer}>
                    <ChartSkeleton width={screenWidth} height={height} />
                </View>
            )}
            <WebView
                ref={webViewRef}
                source={{ uri: 'https://tv-chart-perps.vercel.app/' }}
                style={[styles.webView, { opacity: isLoading ? 0 : 1 }]}
                onMessage={handleWebViewMessage}
                javaScriptEnabled={true}
                domStorageEnabled={true}
                startInLoadingState={true}
                mixedContentMode="compatibility"
                allowsInlineMediaPlayback={true}
                mediaPlaybackRequiresUserAction={false}
                nestedScrollEnabled={false}
                bounces={false}
                scrollEnabled={true}
                showsVerticalScrollIndicator={false}
                showsHorizontalScrollIndicator={false}
                onLoadStart={handleWebViewLoadStart}
                onLoadEnd={handleWebViewLoadEnd}
                onError={error => {
                    console.error('TradingViewChart: WebView error:', error);
                    setIsLoading(false);
                    setIsWebViewLoaded(false);
                    setIsChartReady(false);
                    setIsDataLoaded(false);
                }}
            />
        </View>
    );
};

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