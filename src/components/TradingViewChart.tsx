import React, { useEffect, useRef, useState, memo } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';
import COLORS from '@/assets/colors';

interface TradingViewChartProps {
    symbol: string;
    theme?: 'light' | 'dark';
    timeframe?: string;
    height?: number;
    onPriceChange?: (price: number) => void;
    onVolumeChange?: (volume: number) => void;
    showOrderBook?: boolean;
    marketType?: 'spot' | 'perp';
}

export interface TradingViewChartRef {
    changeSymbol: (newSymbol: string) => void;
    changeTimeframe: (newTimeframe: string) => void;
}

const TradingViewChart = memo(({
    symbol = 'SOL-PERP',
    theme = 'dark',
    timeframe = '1m',
    height = 400,
    onPriceChange,
    onVolumeChange,
    showOrderBook = false,
    marketType = 'perp'
}: TradingViewChartProps) => {
    const webViewRef = useRef<WebView>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [currentPrice, setCurrentPrice] = useState<number | null>(null);

    // Map timeframe to TradingView interval
    const intervalMap: Record<string, string> = {
        '1m': '1',
        '5m': '5',
        '15m': '15',
        '30m': '30',
        '1h': '60',
        '4h': '240',
        '1d': 'D',
        '1w': 'W',
        '1M': 'M'
    };

    const interval = intervalMap[timeframe] || '1';

    // Format symbol for TradingView - handle both PERP and spot markets
    const formatSymbolForTradingView = (inputSymbol: string) => {
        if (inputSymbol.includes(':')) {
            return inputSymbol;
        }

        // Remove -PERP suffix if present
        const baseSymbol = inputSymbol.replace('-PERP', '');

        // Map common symbols to TradingView format
        const symbolMap: Record<string, string> = {
            'SOL': 'SOLUSDT',
            'BTC': 'BTCUSDT',
            'ETH': 'ETHUSDT',
            'BONK': 'BONKUSDT',
            'WIF': 'WIFUSDT',
            'POPCAT': 'POPCATUSDT',
            'JUP': 'JUPUSDT',
            'RAY': 'RAYUSDT',
            'ORCA': 'ORCAUSDT',
            'PYTH': 'PYTHUSDT',
            'JTO': 'JTOUSDT',
            'DRIFT': 'DRIFTUSDT'
        };

        const mappedSymbol = symbolMap[baseSymbol] || `${baseSymbol}USDT`;
        return `BINANCE:${mappedSymbol}`;
    };

    const formattedSymbol = formatSymbolForTradingView(symbol);

    // Create the HTML content for the WebView using iframe embed
    const createTradingViewHTML = () => {
        const backgroundColor = theme === 'dark' ? COLORS.background : '#FFFFFF';
        const toolbarBg = theme === 'dark' ? COLORS.lighterBackground.replace('#', '') : 'f1f3f6';

        // Build the iframe URL with all necessary parameters
        const iframeParams = new URLSearchParams({
            frameElementId: 'tradingview_widget',
            symbol: formattedSymbol,
            interval: interval,
            hidesidetoolbar: '0', // Show side toolbar
            symboledit: '1',
            saveimage: '1',
            toolbarbg: toolbarBg,
            studies: '[]',
            theme: theme,
            style: '1',
            timezone: 'Etc/UTC',
            withdateranges: '1',
            range: '1D',
            hide_side_toolbar: '0', // Ensure side toolbar is visible
            allow_symbol_change: '1',
            details: '1',
            hotlist: '1',
            calendar: '1',
            studies_overrides: '{}',
            overrides: JSON.stringify({
                "mainSeriesProperties.candleStyle.upColor": COLORS.successGreen,
                "mainSeriesProperties.candleStyle.downColor": "#ef4444",
                "mainSeriesProperties.candleStyle.wickUpColor": COLORS.successGreen,
                "mainSeriesProperties.candleStyle.wickDownColor": "#ef4444",
                "mainSeriesProperties.candleStyle.borderUpColor": COLORS.successGreen,
                "mainSeriesProperties.candleStyle.borderDownColor": "#ef4444",
                "paneProperties.background": backgroundColor,
                "paneProperties.backgroundType": "solid",
                "paneProperties.vertGridProperties.color": "rgba(0, 0, 0, 0)", // Remove vertical grid lines
                "paneProperties.horzGridProperties.color": "rgba(0, 0, 0, 0)", // Remove horizontal grid lines
                "paneProperties.vertGridProperties.style": 2, // Hide vertical grid
                "paneProperties.horzGridProperties.style": 2, // Hide horizontal grid
                "scalesProperties.backgroundColor": backgroundColor,
                "scalesProperties.textColor": theme === 'dark' ? COLORS.white : '#131722',
                "scalesProperties.lineColor": "rgba(0, 0, 0, 0)", // Remove scale lines
                "scalesProperties.showSeriesLastValue": true,
                "scalesProperties.showSymbolLabels": true,
                // Remove chart borders
                "paneProperties.topMargin": 0,
                "paneProperties.bottomMargin": 0,
                "paneProperties.leftAxisProperties.autoScale": true,
                "paneProperties.rightAxisProperties.autoScale": true,
                // Remove separator lines
                "paneProperties.separatorColor": "rgba(0, 0, 0, 0)",
                // Minimal crosshair
                "crosshairProperties.color": theme === 'dark' ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)',
                "crosshairProperties.width": 1,
                "crosshairProperties.style": 2,
                // Remove legend background
                "legendProperties.showLegend": true,
                "legendProperties.showStudyArguments": false,
                "legendProperties.showStudyTitles": false,
                "legendProperties.showStudyValues": false,
                "legendProperties.showSeriesTitle": false,
                "legendProperties.showBarChange": false,
                "legendProperties.showBarChangePercent": false
            }),
            enabled_features: JSON.stringify([
                "left_toolbar",
                "header_chart_type",
                "header_resolutions",
                "header_interval_dialog_button",
                "show_interval_dialog_on_key_press",
                "header_symbol_search",
                "header_screenshot",
                "header_fullscreen_button",
                "header_compare",
                "header_undo_redo",
                "header_settings",
                "context_menus",
                "control_bar",
                "timeframes_toolbar",
                "edit_buttons_in_legend",
                "chart_property_page_background",
                "chart_property_page_scales",
                "drawing_templates",
                "study_dialog_search_control",
                "studies_access",
                "show_object_tree"
            ]),
            disabled_features: JSON.stringify([
                "popup_hints",
                "header_saveload",
                "create_volume_indicator_by_default",
                "widget_logo",
                "border_around_the_chart", // Remove chart border
                "chart_crosshair_menu",
                "go_to_date"
            ]),
            locale: 'en',
            utm_source: '',
            utm_medium: 'widget',
            utm_campaign: 'chart'
        });

        const iframeUrl = `https://s.tradingview.com/widgetembed/?${iframeParams.toString()}`;

        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        html, body {
            width: 100%;
            height: 100%;
            background-color: ${backgroundColor};
            overflow: hidden;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }
        
        .tradingview-widget-container {
            position: relative;
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            background-color: ${backgroundColor};
        }
        
        #tradingview_widget {
            width: 100%;
            height: 100%;
            border: none !important;
            outline: none !important;
            background-color: ${backgroundColor};
            flex: 1;
            display: block;
        }
        
        /* Remove any potential borders or outlines */
        iframe {
            border: none !important;
            outline: none !important;
            box-shadow: none !important;
        }
        
        /* Ensure seamless integration */
        .tradingview-widget-container::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background-color: ${backgroundColor};
            z-index: -1;
        }
        
        /* Additional styling to ensure no borders appear */
        .tradingview-widget-container * {
            border: none !important;
            outline: none !important;
        }
    </style>
</head>
<body>
    <div class="tradingview-widget-container">
        <iframe 
            id="tradingview_widget"
            src="${iframeUrl}"
            frameborder="0"
            allowtransparency="true"
            scrolling="no"
            allowfullscreen
            style="border: none !important; outline: none !important;">
        </iframe>
    </div>

    <script type="text/javascript">
        // Handle iframe messages for price updates
        let lastPrice = null;
        
        function handleIframeMessage(event) {
            try {
                if (event.data && typeof event.data === 'object') {
                    if (event.data.type === 'price_update' && event.data.price !== lastPrice) {
                        lastPrice = event.data.price;
                        window.ReactNativeWebView?.postMessage(JSON.stringify({
                            type: 'priceUpdate',
                            price: event.data.price,
                            volume: event.data.volume || 0
                        }));
                    }
                }
            } catch (error) {
                console.error('Error handling iframe message:', error);
            }
        }
        
        window.addEventListener('message', handleIframeMessage);
        
        // Ensure the chart fills the container properly and remove borders
        function resizeChart() {
            const iframe = document.getElementById('tradingview_widget');
            if (iframe) {
                iframe.style.width = '100%';
                iframe.style.height = '100%';
                iframe.style.border = 'none';
                iframe.style.outline = 'none';
                iframe.style.boxShadow = 'none';
            }
        }
        
        // Additional function to remove borders after chart loads
        function removeBorders() {
            const iframe = document.getElementById('tradingview_widget');
            if (iframe) {
                // Try to access iframe content and remove borders (may be blocked by CORS)
                try {
                    const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
                    if (iframeDoc) {
                        const style = iframeDoc.createElement('style');
                        style.textContent = \`
                            * { border: none !important; outline: none !important; }
                            .chart-container { border: none !important; }
                            .pane { border: none !important; }
                        \`;
                        iframeDoc.head.appendChild(style);
                    }
                } catch (e) {
                    // CORS will prevent this, but that's okay
                    console.log('Cannot access iframe content due to CORS policy');
                }
            }
        }
        
        // Notify React Native that the chart is ready
        setTimeout(() => {
            resizeChart();
            removeBorders();
            window.ReactNativeWebView?.postMessage(JSON.stringify({
                type: 'chartReady'
            }));
        }, 1500);
        
        // Handle symbol changes from React Native
        window.addEventListener('message', function(event) {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'changeSymbol' || data.type === 'changeInterval') {
                    // For iframe embed, we need to reload with new parameters
                    const iframe = document.getElementById('tradingview_widget');
                    if (iframe && data.symbol) {
                        const newParams = new URLSearchParams(iframe.src.split('?')[1]);
                        if (data.type === 'changeSymbol') {
                            newParams.set('symbol', data.symbol);
                        }
                        if (data.type === 'changeInterval') {
                            newParams.set('interval', data.interval);
                        }
                        iframe.src = 'https://s.tradingview.com/widgetembed/?' + newParams.toString();
                        
                        // Remove borders after reload
                        setTimeout(() => {
                            resizeChart();
                            removeBorders();
                        }, 1000);
                    }
                }
            } catch (error) {
                console.error('Error handling message:', error);
            }
        });
        
        // Handle window resize
        window.addEventListener('resize', resizeChart);
        
        // Initial resize
        document.addEventListener('DOMContentLoaded', resizeChart);
    </script>
</body>
</html>`;
    };

    // Handle messages from WebView
    const handleWebViewMessage = (event: any) => {
        try {
            const data = JSON.parse(event.nativeEvent.data);

            switch (data.type) {
                case 'chartReady':
                    setIsLoading(false);
                    break;
                case 'priceUpdate':
                    if (data.price !== currentPrice) {
                        setCurrentPrice(data.price);
                        onPriceChange?.(data.price);
                    }
                    if (data.volume) {
                        onVolumeChange?.(data.volume);
                    }
                    break;
                case 'error':
                    console.error('TradingView error:', data.message);
                    setIsLoading(false);
                    break;
            }
        } catch (error) {
            console.error('Error parsing WebView message:', error);
        }
    };

    // Change symbol programmatically
    const changeSymbol = (newSymbol: string) => {
        const formattedNewSymbol = formatSymbolForTradingView(newSymbol);
        webViewRef.current?.postMessage(JSON.stringify({
            type: 'changeSymbol',
            symbol: formattedNewSymbol
        }));
    };

    // Change timeframe programmatically
    const changeTimeframe = (newTimeframe: string) => {
        const newInterval = intervalMap[newTimeframe] || '1';
        webViewRef.current?.postMessage(JSON.stringify({
            type: 'changeInterval',
            interval: newInterval
        }));
    };

    // Methods are available via the component's internal state
    // changeSymbol and changeTimeframe can be called via props

    return (
        <View style={[styles.container, { height }]}>
            {isLoading && (
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={COLORS.brandPrimary} />
                </View>
            )}
            <WebView
                ref={webViewRef}
                source={{ html: createTradingViewHTML() }}
                style={styles.webView}
                onMessage={handleWebViewMessage}
                javaScriptEnabled={true}
                domStorageEnabled={true}
                startInLoadingState={true}
                mixedContentMode="compatibility"
                allowsInlineMediaPlayback={true}
                mediaPlaybackRequiresUserAction={false}
                onLoadStart={() => setIsLoading(true)}
                onLoadEnd={() => {
                    // Keep loading state until chart is ready
                }}
                onError={(error) => {
                    console.error('WebView error:', error);
                    setIsLoading(false);
                }}
                renderLoading={() => (
                    <View style={styles.loadingContainer}>
                        <ActivityIndicator size="large" color={COLORS.brandPrimary} />
                    </View>
                )}
            />
        </View>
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