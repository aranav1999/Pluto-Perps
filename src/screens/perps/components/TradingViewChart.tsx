import React, { useRef, useState, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import { View, Animated, Dimensions, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

import { getDriftDatafeedInstance } from '@/services/driftDatafeedService';
import { driftWebSocketService } from '@/shared/services/driftWebSocketService';
import { DriftChartDataProcessor } from '@/shared/utils/driftChartDataProcessor';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import COLORS from '@/assets/colors';

import ChartSkeleton from '@/shared/components/ChartSkeleton';
import { usePerpsPositions } from '../hooks/usePerpsPositions';
import { Position } from '@/shared/state/perpsPositions/types';

const { width: screenWidth } = Dimensions.get('window');

// Declare window interface for React Native WebView
declare global {
    interface Window {
        ReactNativeWebView?: {
            postMessage: (message: string) => void;
        };
    }
}

export interface CandleData {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    priceChangePercent?: number;
}

interface OrderData {
    id: string;
    price: number;
    side: 'buy' | 'sell';
    status: 'pending' | 'filled' | 'cancelled' | 'partial';
    size: number;
    timestamp: number;
    symbol?: string;
}

interface PositionData {
    id: string;
    entryPrice: number;
    currentPrice: number;
    side: 'long' | 'short';
    size: number;
    pnl: number;
    unrealizedPnl: number;
    symbol?: string;
    // ✅ NEW: Enhanced PnL data from drift service
    realPnl?: number;
    realPnlPercent?: number;
    // ✅ FIXED: Add pnlPercentage from Redux to match PerpPositionCard
    pnlPercentage?: number;
    // ✅ NEW: Include color information for real-time updates
    pnlColor?: string;
}

interface TradingViewChartProps {
    symbol: string;
    interval?: string;
    theme?: 'dark' | 'light';
    height?: number;
    width?: number;
    onPriceChange?: (candle: CandleData) => void;
    onVolumeChange?: (volume: number) => void;
    onReady?: () => void;
    marketType?: 'spot' | 'perp';
    timeframe?: string;
    showOrderBook?: boolean;
    orders?: OrderData[];
    positions?: PositionData[];
    onOrderLineClick?: (orderId: string) => void;
    onOrderLineDrag?: (orderId: string, newPrice: number) => void;
}

export interface TradingViewChartRef {
    changeSymbol: (newSymbol: string) => void;
    changeTimeframe: (newTimeframe: string) => void;
    addOrderLine: (order: OrderData) => void;
    removeOrderLine: (orderId: string) => void;
    updateOrderLine: (orderId: string, updates: Partial<OrderData>) => void;
    addPositionLines: (position: PositionData) => void;
    removePositionLines: (positionId: string) => void;
    clearAllOrderLines: () => void;
    testChartAPI: () => void;
}

const TradingViewChart = forwardRef<TradingViewChartRef, TradingViewChartProps>(({
    symbol,
    interval = '1',
    theme = 'dark',
    height = 400,
    width,
    onPriceChange,
    onVolumeChange,
    onReady,
    marketType = 'perp',
    timeframe,
    showOrderBook = false,
    orders = [],
    positions = [],
    onOrderLineClick,
    onOrderLineDrag,
}, ref) => {
    // WebView reference
    const webViewRef = useRef<WebView>(null);
    
    // Drift datafeed reference
    const driftDatafeedRef = useRef<any>(null);
    
    // State management
    const [isLoading, setIsLoading] = useState(true);
    const [isChartReady, setIsChartReady] = useState(false);
    const [currentSymbol, setCurrentSymbol] = useState('');
    const [currentInterval, setCurrentInterval] = useState('');
    
    // Loading animation
    const loadingOpacity = useRef(new Animated.Value(1)).current;
    
    // Configuration flags
    const isConfigSentRef = useRef(false);
    const isWebViewLoadedRef = useRef(false);
    const isDataLoadedRef = useRef(false);
    
    // ✅ SURGICAL FIX: Simple debounce utility (avoids external dependency)
    const debounce = useCallback(<T extends (...args: any[]) => any>(
        func: T,
        delay: number
    ): T & { cancel: () => void } => {
        let timeoutId: NodeJS.Timeout;
        
        const debounced = ((...args: Parameters<T>) => {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => func(...args), delay);
        }) as T & { cancel: () => void };
        
        debounced.cancel = () => clearTimeout(timeoutId);
        
        return debounced;
    }, []);

    // Retry logic
    const retryCount = useRef(0);
    const maxRetries = 3;
    
    // Create trade data processor instance
    const dataProcessor = new DriftChartDataProcessor();
    
    // WebView URL
    const webViewUrlRef = useRef('http://localhost:3001/');

    // Get position data from Redux
    const { positions: reduxPositions } = usePerpsPositions();

    // ✅ NEW: Track previous PnL values for real-time updates
    const previousPnLRef = useRef<Record<string, { pnl: number; pnlPercentage: number }>>({});

    // ✅ NEW: Color logic matching PerpPositionCard exactly
    const getProfitColor = useCallback((value: number): string => {
        if (isNaN(value) || value === null || value === undefined) return '#8E8E93'; // grey
        if (value > 0) return '#34C759'; // green - matches HomeScreen.tsx
        if (value < 0) return '#FF453A'; // red - matches HomeScreen.tsx  
        return '#8E8E93'; // grey
    }, []);

    // 🎯 VERIFICATION: This chart now uses the EXACT same position data as PerpPositionCard!
    // Both components call usePerpsPositions() and get data from the same Redux state.
    // Any position changes in PerpPositionCard will automatically reflect in chart position lines.
    
    // ✅ POSITION LINE FIXES IMPLEMENTED:
    // 1. SYMBOL MATCHING: Robust matching with multiple symbol variants and case-insensitive matching
    // 2. DEBUG LOGGING: Comprehensive logging throughout the position data flow
    // 3. CONDITIONAL SENDING: Always send position data (even if empty) to allow proper clearing
    // 4. TIMING FIXES: Send position data immediately and with delay after chart ready
    // 5. ERROR HANDLING: Detailed error logging and graceful failure handling
    // 6. API TESTING: testChartAPI() method to verify TradingView API functionality
    // 7. REAL-TIME PNL: Efficient PnL-only updates with color coding
    //
    // If position lines still don't appear, check the console logs for:
    // - Position data filtering results
    // - Symbol matching analysis 
    // - WebView message sending confirmations
    // - Web chart API errors
    // ✅ NEW: Convert Redux Position to PositionData format with color information
    const convertReduxPositionToPositionData = useCallback((reduxPosition: Position): PositionData => {
        return {
            id: `position-${reduxPosition.marketIndex}`,
            entryPrice: reduxPosition.entryPrice,
            currentPrice: reduxPosition.currentPrice,
            side: reduxPosition.direction === 'LONG' ? 'long' : 'short',
            size: reduxPosition.baseAssetAmount,
            pnl: reduxPosition.pnlValue,
            unrealizedPnl: reduxPosition.pnlValue,
            symbol: reduxPosition.market,
            // ✅ FIXED: Include pnlPercentage from Redux for consistent display with PerpPositionCard
            pnlPercentage: reduxPosition.pnlPercentage,
            // ✅ NEW: Include color information for real-time updates
            pnlColor: getProfitColor(reduxPosition.pnlValue)
        };
    }, [getProfitColor]);

    // ✅ ENHANCED: Include PnL in position reference and detect PnL-only changes
    const stablePositionReference = React.useMemo(() => {
        const stableKey = reduxPositions.map(pos => 
            `${pos.marketIndex}-${pos.entryPrice}-${pos.direction}-${pos.market}-${pos.pnlValue}-${pos.pnlPercentage}`
        ).join('|');
        
        console.log('🔒 TradingViewChart: Creating position reference with real-time PnL tracking:', {
            stableKey,
            positionCount: reduxPositions.length,
            positionsStructure: reduxPositions.map(p => ({
                marketIndex: p.marketIndex,
                entryPrice: p.entryPrice,
                direction: p.direction,
                market: p.market,
                pnlValue: p.pnlValue,
                pnlPercentage: p.pnlPercentage
            }))
        });
        
        return stableKey;
    }, [
        reduxPositions.length,
        reduxPositions.map(p => `${p.marketIndex}-${p.entryPrice}-${p.direction}-${p.market}-${p.pnlValue}-${p.pnlPercentage}`).join('|')
    ]);

    // ✅ NEW: Detect and send PnL-only updates efficiently
    const sendPnLUpdates = useCallback((positions: PositionData[]) => {
        if (!isChartReady || !webViewRef.current) {
            console.log('⏳ TradingViewChart: PnL updates skipped - chart not ready');
            return;
        }

        let pnlUpdatesCount = 0;
        let initialValuesSet = 0;

        positions.forEach(position => {
            const positionKey = position.id;
            const currentPnL = {
                pnl: position.pnl || 0,
                pnlPercentage: (position as any).pnlPercentage || 0
            };
            
            const previousPnL = previousPnLRef.current[positionKey];
            
            // ✅ FIXED: Handle initial PnL values and detect changes
            if (!previousPnL) {
                // First time seeing this position - store initial values
                previousPnLRef.current[positionKey] = currentPnL;
                initialValuesSet++;
                console.log('📝 TradingViewChart: Stored initial PnL for position:', {
                    positionId: position.id,
                    initialPnL: currentPnL.pnl,
                    initialPercentage: currentPnL.pnlPercentage
                });
            } else if (Math.abs(previousPnL.pnl - currentPnL.pnl) > 0.001 || 
                       Math.abs(previousPnL.pnlPercentage - currentPnL.pnlPercentage) > 0.001) {
                
                // PnL changed - send real-time update
                console.log('💰 TradingViewChart: Detected PnL change, sending real-time update:', {
                    positionId: position.id,
                    previousPnL: previousPnL.pnl,
                    currentPnL: currentPnL.pnl,
                    pnlChange: currentPnL.pnl - previousPnL.pnl,
                    previousPercentage: previousPnL.pnlPercentage,
                    currentPercentage: currentPnL.pnlPercentage,
                    color: getProfitColor(currentPnL.pnl)
                });

                // ✅ FIXED: Add null check for webViewRef.current
                if (webViewRef.current) {
                    // Send efficient PnL-only update
                    webViewRef.current.postMessage(JSON.stringify({
                        type: 'UPDATE_POSITION_PNL',
                        payload: {
                            positionId: position.id,
                            pnlValue: currentPnL.pnl,
                            pnlPercentage: currentPnL.pnlPercentage,
                            color: getProfitColor(currentPnL.pnl)
                        }
                    }));

                    pnlUpdatesCount++;
                }

                // Update stored PnL values
                previousPnLRef.current[positionKey] = currentPnL;
            }
        });

        if (initialValuesSet > 0) {
            console.log(`📝 TradingViewChart: Set initial PnL values for ${initialValuesSet} positions`);
        }
        
        if (pnlUpdatesCount > 0) {
            console.log(`💰 TradingViewChart: Sent ${pnlUpdatesCount} real-time PnL updates`);
        }
    }, [isChartReady, getProfitColor]);

    // ✅ ENHANCED: Separate position reference for structural changes (without PnL)
    const structuralPositionReference = React.useMemo(() => {
        const structuralKey = reduxPositions.map(pos => 
            `${pos.marketIndex}-${pos.entryPrice}-${pos.direction}-${pos.market}`
        ).join('|');
        
        console.log('🏗️ TradingViewChart: Creating structural position reference (without PnL):', {
            structuralKey,
            positionCount: reduxPositions.length
        });
        
        return structuralKey;
    }, [
        reduxPositions.length,
        reduxPositions.map(p => `${p.marketIndex}-${p.entryPrice}-${p.direction}-${p.market}`).join('|')
    ]);

    // ✅ ENHANCED: Separate PnL reference for PnL-only changes
    const pnlOnlyReference = React.useMemo(() => {
        const pnlKey = reduxPositions.map(pos => 
            `${pos.marketIndex}-${pos.pnlValue}-${pos.pnlPercentage}`
        ).join('|');
        
        console.log('💰 TradingViewChart: Creating PnL-only reference for real-time updates:', {
            pnlKey,
            positionCount: reduxPositions.length,
            pnlData: reduxPositions.map(p => ({
                marketIndex: p.marketIndex,
                pnlValue: p.pnlValue,
                pnlPercentage: p.pnlPercentage
            }))
        });
        
        return pnlKey;
    }, [
        reduxPositions.length,
        reduxPositions.map(p => `${p.marketIndex}-${p.pnlValue}-${p.pnlPercentage}`).join('|')
    ]);

    // ✅ IMPROVED: Filter positions based on structural reference
    const currentSymbolPositions = React.useMemo(() => {
        console.log('🔍 TradingViewChart: Filtering positions (structural changes only):', {
            structuralReference: structuralPositionReference,
            symbol,
            totalReduxPositions: reduxPositions.length
        });

        // ✅ IMPROVED: More robust symbol matching logic
        const symbolVariants = [
            symbol, // Original symbol (e.g., "SOL-PERP")
            symbol.replace('-PERP', ''), // Remove -PERP (e.g., "SOL")
            symbol.replace('DRIFT:', ''), // Remove DRIFT: prefix
            symbol.replace('DRIFT:', '').replace('-PERP', ''), // Remove both (e.g., "SOL")
            symbol.split('-')[0], // Take first part before dash (e.g., "SOL")
        ];
        
        // Handle "DRIFT:SOL-PERP" -> "SOL" with proper null checking
        const colonSplit = symbol.split(':').pop();
        if (colonSplit) {
            const dashSplit = colonSplit.split('-')[0];
            if (dashSplit) {
                symbolVariants.push(dashSplit);
            }
        }
        
        // Remove duplicates and undefined values
        const uniqueSymbolVariants = Array.from(new Set(symbolVariants)).filter(Boolean);

        // ✅ IMPROVED: Check multiple matching strategies
        const matchingReduxPositions = reduxPositions.filter(pos => {
            const positionMarket = pos.market;
            
            const matches = {
                exact: uniqueSymbolVariants.includes(positionMarket),
                contains: uniqueSymbolVariants.some(variant => variant.includes(positionMarket)),
                positionContains: uniqueSymbolVariants.some(variant => positionMarket.includes(variant)),
                caseInsensitive: uniqueSymbolVariants.some(variant => 
                    variant.toLowerCase() === positionMarket.toLowerCase()
                )
            };

            const isMatch = Object.values(matches).some(Boolean);

            console.log('🔍 TradingViewChart: Position matching analysis:', {
                positionMarket,
                marketIndex: pos.marketIndex,
                symbolVariants: uniqueSymbolVariants,
                matches,
                finalMatch: isMatch
            });

            return isMatch;
        });
        
        console.log('📊 TradingViewChart: Position filtering results (structural only):', {
            symbol,
            allReduxPositions: reduxPositions.length,
            matchingPositionsCount: matchingReduxPositions.length,
            matchingPositionsData: matchingReduxPositions.map(p => ({
                marketIndex: p.marketIndex,
                market: p.market,
                direction: p.direction,
                entryPrice: p.entryPrice
            }))
        });

        // ✅ Convert to PositionData format with color information
        const convertedPositions = matchingReduxPositions.map(reduxPosition => {
            return convertReduxPositionToPositionData(reduxPosition);
        });

        console.log('✅ TradingViewChart: Final converted positions (structural):', {
            count: convertedPositions.length,
            triggeredBy: 'structuralReference'
        });

        return convertedPositions;
    }, [structuralPositionReference, symbol, convertReduxPositionToPositionData, reduxPositions]);

    // ✅ NEW: Combine prop positions with Redux positions (Redux takes priority)
    const allPositions = React.useMemo(() => {
        return [...currentSymbolPositions, ...positions];
    }, [currentSymbolPositions, positions]);

    // Format symbol for TradingView
    const formattedSymbol = symbol.includes(':') ? symbol : `DRIFT:${symbol}`;
    
    // Get chart interval from timeframe
    const getIntervalFromTimeframe = (tf: string): string => {
        const timeframeMap: Record<string, string> = {
            '1m': '1',
            '5m': '5', 
            '15m': '15',
            '30m': '30',
            '1h': '60',
            '4h': '240',
            '1d': '1D',
        };
        return timeframeMap[tf] || interval;
    };
    
    const chartInterval = timeframe ? getIntervalFromTimeframe(timeframe) : interval;
    
    // Market key for data processor
    const marketKey = `${marketType}_${symbol}`;
    
    // Initialize Drift datafeed
    useEffect(() => {
        console.log('TradingViewChart: Initializing Drift datafeed');
        driftDatafeedRef.current = getDriftDatafeedInstance();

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
                    const priceChangePercent = dataProcessor.getPriceChangePercent(marketKey);

                    if (onPriceChange) {
                        onPriceChange({ ...processedCandle, priceChangePercent });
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
        
        console.log(`🔔 TradingViewChart: Subscribing to new market: ${symbol}`);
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
    }, [symbol, marketType, dataProcessor, marketKey, onPriceChange]);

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
                            const fallbackCandle: CandleData = {
                                time: Date.now(),
                                open: message.payload.price,
                                high: message.payload.price,
                                low: message.payload.price,
                                close: message.payload.price,
                                volume: 0,
                            };
                            onPriceChange(fallbackCandle);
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

                case 'ORDER_LINE_CLICKED':
                    if (message.payload?.orderId && onOrderLineClick) {
                        console.log('TradingViewChart: Order line clicked:', message.payload.orderId);
                        onOrderLineClick(message.payload.orderId);
                    }
                    break;

                case 'ORDER_LINE_DRAGGED':
                    if (message.payload?.orderId && message.payload?.newPrice && onOrderLineDrag) {
                        console.log('TradingViewChart: Order line dragged:', message.payload.orderId, 'to price:', message.payload.newPrice);
                        onOrderLineDrag(message.payload.orderId, message.payload.newPrice);
                    }
                    break;

                case 'TEST_CHART_API_RESULT':
                    console.log('TradingViewChart: Chart API test result:', message.payload);
                    break;

                case 'POSITION_LINE_REVERSE':
                    console.log('TradingViewChart: Position line reverse event:', message.payload);
                    // Handle position line reverse event if needed
                    // This could trigger a position reversal flow in the future
                    break;

                case 'POSITION_LINE_CLOSE':
                    console.log('TradingViewChart: Position line close event:', message.payload);
                    // Handle position line close event if needed
                    // This could trigger a position closing flow in the future
                    break;

                default:
                    console.log('TradingViewChart: Unknown message type:', message.type);
            }
        } catch (error) {
            console.error('TradingViewChart: Error parsing message:', error);
        }
    }, [formattedSymbol, chartInterval, onPriceChange, onVolumeChange, onReady, isChartReady, dataProcessor, marketKey, onOrderLineClick, onOrderLineDrag]);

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
        webViewRef.current?.postMessage(JSON.stringify(message));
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
        webViewRef.current?.postMessage(JSON.stringify(message));
    }, [isChartReady]);

    // Handle prop changes without causing flicker
    useEffect(() => {
        if (isChartReady && formattedSymbol !== currentSymbol) {
            updateSymbol(formattedSymbol);
            setCurrentSymbol(formattedSymbol);
        }
    }, [formattedSymbol, isChartReady, updateSymbol, currentSymbol]);

    useEffect(() => {
        if (isChartReady && chartInterval !== currentInterval) {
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

    // Order line management methods
    const addOrderLine = useCallback((order: OrderData) => {
        if (webViewRef.current && isChartReady) {
            console.log('TradingViewChart: Adding order line:', order);
            webViewRef.current.postMessage(JSON.stringify({
                type: 'ADD_ORDER_LINE',
                payload: { order }
            }));
        }
    }, [isChartReady]);

    const removeOrderLine = useCallback((orderId: string) => {
        if (webViewRef.current && isChartReady) {
            console.log('TradingViewChart: Removing order line:', orderId);
            webViewRef.current.postMessage(JSON.stringify({
                type: 'REMOVE_ORDER_LINE',
                payload: { orderId }
            }));
        }
    }, [isChartReady]);

    const updateOrderLine = useCallback((orderId: string, updates: Partial<OrderData>) => {
        if (webViewRef.current && isChartReady) {
            console.log('TradingViewChart: Updating order line:', orderId, updates);
            webViewRef.current.postMessage(JSON.stringify({
                type: 'UPDATE_ORDER_LINE',
                payload: { orderId, updates }
            }));
        }
    }, [isChartReady]);

    const addPositionLines = useCallback((position: PositionData) => {
        if (webViewRef.current && isChartReady) {
            console.log('TradingViewChart: Adding position lines using createPositionLine API:', position);
            
            // ✅ SIMPLIFIED: No need for real PnL fetching since createPositionLine API handles styling natively
            // The web chart will use the official TradingView position line which provides:
            // - PnL text above the line
            // - Position details below the line  
            // - Professional native styling
            
            webViewRef.current.postMessage(JSON.stringify({
                type: 'ADD_POSITION_LINES',
                payload: { position }
            }));
        }
    }, [isChartReady]);

    const removePositionLines = useCallback((positionId: string) => {
        if (webViewRef.current && isChartReady) {
            console.log('TradingViewChart: Removing position lines:', positionId);
            webViewRef.current.postMessage(JSON.stringify({
                type: 'REMOVE_POSITION_LINES',
                payload: { positionId }
            }));
        }
    }, [isChartReady]);

    const clearAllOrderLines = useCallback(() => {
        if (webViewRef.current && isChartReady) {
            console.log('TradingViewChart: Clearing all order lines');
            webViewRef.current.postMessage(JSON.stringify({
                type: 'CLEAR_ALL_ORDER_LINES',
                payload: {}
            }));
        }
    }, [isChartReady]);

    // ✅ NEW: Test chart API functionality
    const testChartAPI = useCallback(() => {
        if (webViewRef.current && isChartReady) {
            console.log('🧪 TradingViewChart: Testing chart API...');
            webViewRef.current.postMessage(JSON.stringify({
                type: 'TEST_CHART_API',
                payload: {}
            }));
        } else {
            console.error('❌ TradingViewChart: Cannot test API - chart not ready:', {
                hasWebViewRef: !!webViewRef.current,
                isChartReady
            });
        }
    }, [isChartReady]);

    // ✅ SIMPLIFIED: Consolidated position sending without custom styling
    // The createPositionLine API handles all styling natively
    const debouncedSendPositions = React.useCallback(
        debounce((positions: PositionData[], orders: OrderData[]) => {
            if (!isChartReady || !webViewRef.current) {
                console.log('⏳ TradingViewChart: Not ready to send data - debounced send skipped');
                return;
            }

            try {
                console.log('📤 TradingViewChart: Sending consolidated position data (using createPositionLine API):', {
                    positionsCount: positions.length,
                    ordersCount: orders.length,
                    timestamp: Date.now()
                });

                // Send orders
                if (orders.length > 0) {
                    webViewRef.current.postMessage(JSON.stringify({
                        type: 'SET_ORDER_LINES',
                        payload: { orders }
                    }));
                }

                // ✅ SIMPLIFIED: Send positions without custom styling
                // The createPositionLine API provides native TradingView styling
                const positionMessage = {
                    type: 'SET_POSITION_LINES',
                    payload: { positions }
                };

                webViewRef.current.postMessage(JSON.stringify(positionMessage));
                
                console.log('✅ TradingViewChart: Consolidated position data sent successfully (createPositionLine API):', {
                    sentPositions: positions.length,
                    sentOrders: orders.length
                });

            } catch (error) {
                console.error('❌ TradingViewChart: Error sending consolidated data:', error);
            }
        }, 300), // 300ms debounce to prevent rapid sends
        [isChartReady]
    );

    // ✅ ENHANCED: Single effect for structural position sending (without PnL interference)
    React.useEffect(() => {
        console.log('🔄 TradingViewChart: Structural position sending effect triggered:', {
            structuralReference: structuralPositionReference,
            isChartReady,
            positionsCount: allPositions.length,
            ordersCount: orders.length
        });

        // Use debounced sender for structural changes only
        debouncedSendPositions(allPositions, orders);

        return () => {
            // Cleanup debounced function on unmount
            debouncedSendPositions.cancel();
        };
    }, [structuralPositionReference, isChartReady, debouncedSendPositions, allPositions, orders]);

    // ✅ ENHANCED: Separate effect for real-time PnL updates only
    React.useEffect(() => {
        console.log('💰 TradingViewChart: Real-time PnL update effect triggered:', {
            pnlOnlyReference: pnlOnlyReference,
            isChartReady,
            positionsCount: allPositions.length
        });

        // Send PnL updates when ready and PnL data changes
        if (isChartReady && allPositions.length > 0) {
            sendPnLUpdates(allPositions);
        }
    }, [pnlOnlyReference, isChartReady, sendPnLUpdates, allPositions]);

    // Expose methods via ref
    useImperativeHandle(ref, () => ({
        changeSymbol,
        changeTimeframe,
        addOrderLine,
        removeOrderLine,
        updateOrderLine,
        addPositionLines,
        removePositionLines,
        clearAllOrderLines,
        testChartAPI,
    }), [changeSymbol, changeTimeframe, addOrderLine, removeOrderLine, updateOrderLine, addPositionLines, removePositionLines, clearAllOrderLines, testChartAPI]);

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
                    nestedScrollEnabled={true} // ✅ ENABLE: Allow nested scrolling for chart interaction
                    bounces={false}
                    scrollEnabled={false} // Disable webpage scrolling but allow chart interaction
                    showsVerticalScrollIndicator={false}
                    showsHorizontalScrollIndicator={false}
                    cacheEnabled={false} // Disable caching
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
                    // Disable caching and preloading
                    injectedJavaScriptBeforeContentLoaded={`
                        window.isReactNativeWebView = true;
                        // Set background color immediately to prevent white flash
                        document.documentElement.style.backgroundColor = '#0c101a';
                        document.body.style.backgroundColor = '#0c101a';
                        
                        // ✅ ENSURE CHART INTERACTION: Enable touch events for chart navigation
                        document.addEventListener('DOMContentLoaded', function() {
                            // Make sure touch events are not prevented
                            document.body.style.touchAction = 'auto';
                            document.documentElement.style.touchAction = 'auto';
                        });
                    `}
                />
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    loadingContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 1,
        backgroundColor: COLORS.background,
    },
    webViewContainer: {
        flex: 1,
    },
    webView: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
});

// Export types for external use
export type { OrderData, PositionData };

export default TradingViewChart; 