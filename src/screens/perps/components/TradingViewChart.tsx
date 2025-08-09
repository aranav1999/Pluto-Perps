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
// ✅ NEW: Import store for direct Redux listening
import { store } from '@/shared/state/store';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { showErrorNotification, showSuccessNotification } from '@/shared/state/notification/reducer';
import { fetchUserPositions } from '@/shared/state/perpsPositions/reducer';
import { BN } from '@drift-labs/sdk';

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
    // ✅ NEW: TP/SL data for permanent lines
    stopLossPrice?: number | null;
    takeProfitPrice?: number | null;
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
    onPositionClose?: (marketIndex: number, positionData?: PositionData) => Promise<{ success: boolean; message?: string }>; // ✅ NEW: Position close callback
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
    interval = '5',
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
    onPositionClose, // ✅ NEW: Position close callback prop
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
    
    // ✅ NEW: Timeframe change state tracking
    const [isTimeframeChanging, setIsTimeframeChanging] = useState(false);
    const timeframeChangeTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    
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
    const webViewUrlRef = useRef('https://tv-chart-perps.vercel.app/');

    // Get position data from Redux
    const { positions: reduxPositions } = usePerpsPositions();
    
    // Get current wallet address
    const walletAddress = useSelector((state: RootState) => state.auth.address);
    
    // Redux dispatch for immediate updates
    const dispatch = useAppDispatch();

    // ✅ NEW: Track previous PnL values for real-time updates
    const previousPnLRef = useRef<Record<string, { pnl: number; pnlPercentage: number }>>({});
    
    // ✅ NEW: Track previous TP/SL signature for change detection
    const previousTPSLRef = useRef<string>('');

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
    // ✅ CHART FIX: Convert Redux Position to PositionData format with filtering for chart display
    const convertReduxPositionToPositionData = useCallback((reduxPosition: Position): PositionData | null => {
        // ✅ ENHANCED DEBUG: Log all position states for debugging
        
        // ✅ FIX ISSUE 1: Filter out optimistic positions to prevent duplicate lines
        if (reduxPosition.isOptimistic) {
            return null;
        }
        
        // ✅ FIX ISSUE 2: Filter out closing positions to prevent persistent lines
        if ((reduxPosition as any).isClosing) {
            return null;
        }
        
        const convertedPosition: PositionData = {
            id: `position-${reduxPosition.marketIndex}`,
            entryPrice: reduxPosition.entryPrice,
            currentPrice: reduxPosition.currentPrice,
            side: reduxPosition.direction === 'LONG' ? 'long' as const : 'short' as const,
            size: reduxPosition.baseAssetAmount,
            pnl: reduxPosition.pnlValue,
            unrealizedPnl: reduxPosition.pnlValue,
            symbol: reduxPosition.market,
            // ✅ FIXED: Include pnlPercentage from Redux for consistent display with PerpPositionCard
            pnlPercentage: reduxPosition.pnlPercentage,
            // ✅ NEW: Include color information for real-time updates
            pnlColor: getProfitColor(reduxPosition.pnlValue),
            // ✅ NEW: Include TP/SL data for permanent lines
            stopLossPrice: reduxPosition.stopLossPrice,
            takeProfitPrice: reduxPosition.takeProfitPrice
        };

        // ✅ DEBUG: Log TP/SL data conversion
        console.log('🎯 Mobile Chart: Converting Redux position with TP/SL:', {
            marketIndex: reduxPosition.marketIndex,
            stopLossPrice: reduxPosition.stopLossPrice,
            takeProfitPrice: reduxPosition.takeProfitPrice,
            hasStopLoss: reduxPosition.stopLossPrice !== null && reduxPosition.stopLossPrice !== undefined,
            hasTakeProfit: reduxPosition.takeProfitPrice !== null && reduxPosition.takeProfitPrice !== undefined,
            convertedStopLoss: convertedPosition.stopLossPrice,
            convertedTakeProfit: convertedPosition.takeProfitPrice
        });

        return convertedPosition;
    }, [getProfitColor]);

    // ✅ ENHANCED: Include PnL in position reference and detect PnL-only changes
    const stablePositionReference = React.useMemo(() => {
        const stableKey = reduxPositions.map(pos => 
            `${pos.marketIndex}-${pos.entryPrice}-${pos.direction}-${pos.market}-${pos.pnlValue}-${pos.pnlPercentage}`
        ).join('|');
        
        return stableKey;
    }, [
        reduxPositions.length,
        reduxPositions.map(p => `${p.marketIndex}-${p.entryPrice}-${p.direction}-${p.market}-${p.pnlValue}-${p.pnlPercentage}`).join('|')
    ]);



    // ✅ CRITICAL FIX: Structural reference should ONLY include positions that will actually be sent to chart
    // This prevents infinite loops where reference includes closing positions but chart filters them out
    const structuralPositionReference = React.useMemo(() => {
        // ✅ MATCH THE FILTERING: Only include positions that pass the same filters as the actual sending logic
        const validPositions = reduxPositions.filter(p => !p.isOptimistic && !(p as any).isClosing);
        
        // ✅ FIXED: Include TP/SL prices in structural reference for real-time chart updates
        const structuralKey = validPositions.map(pos => 
            `${pos.marketIndex}-${pos.entryPrice}-${pos.direction}-${pos.market}-${pos.stopLossPrice || 'null'}-${pos.takeProfitPrice || 'null'}`
        ).join('|');
        
        return structuralKey;
    }, [
        reduxPositions.length,
        // ✅ CRITICAL: Dependency must match the filtering logic + include TP/SL prices
        reduxPositions.filter(p => !p.isOptimistic && !(p as any).isClosing).map(p => `${p.marketIndex}-${p.entryPrice}-${p.direction}-${p.market}-${p.stopLossPrice || 'null'}-${p.takeProfitPrice || 'null'}`).join('|')
    ]);

    // ✅ ENHANCED: Separate PnL reference for PnL-only changes
    const pnlOnlyReference = React.useMemo(() => {
        const pnlKey = reduxPositions.map(pos => 
            `${pos.marketIndex}-${pos.pnlValue}-${pos.pnlPercentage}`
        ).join('|');
        
        
        
        return pnlKey;
    }, [
        reduxPositions.length,
        reduxPositions.map(p => `${p.marketIndex}-${p.pnlValue}-${p.pnlPercentage}`).join('|')
    ]);

    // ✅ IMPROVED: Filter positions based on structural reference
    const currentSymbolPositions = React.useMemo(() => {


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



            return isMatch;
        });

        // ✅ CHART FIX: Convert and filter positions for chart display
        const convertedPositions = matchingReduxPositions
            .map(reduxPosition => convertReduxPositionToPositionData(reduxPosition))
            .filter((position): position is PositionData => position !== null); // Filter out null values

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
        // Clear any existing data for this market in the processor
        dataProcessor.clearMarketData(marketKey);

        driftWebSocketService.addEventListener(tradeEventKey, handleTradeData);
        
        driftWebSocketService.subscribeToTrades(marketType, symbol);

        return () => {
            // Remove event listener first
            driftWebSocketService.removeEventListener(tradeEventKey, handleTradeData);

            // Then unsubscribe from trades
            driftWebSocketService.unsubscribeFromTrades(marketType, symbol);

            // Clear market data from processor
            dataProcessor.clearMarketData(marketKey);
        };
    }, [symbol, marketType, dataProcessor, marketKey, onPriceChange]);

    // ✅ IMMEDIATE CHART UPDATE: Handle TP/SL cancellation from chart
    const handleTPSLCancellation = useCallback(async (
        marketIndex: number, 
        orderType: 'stopLoss' | 'takeProfit',
        cancelledPrice: number
    ) => {
        try {
            console.log(`🔄 Cancelling ${orderType} order from chart:`, {
                marketIndex,
                orderType,
                cancelledPrice
            });

            // Get drift service
            const driftService = unifiedDriftManager.isReady() 
                ? await unifiedDriftManager.waitForDriftService() 
                : null;

            if (!driftService) {
                throw new Error('Drift service not available');
            }

            // Find the current position to get the position size
            const currentPosition = reduxPositions.find(p => p?.marketIndex === marketIndex);
            if (!currentPosition) {
                throw new Error(`Position not found for market ${marketIndex}`);
            }

            // Use precise position size if available
            const positionSize = currentPosition.baseAssetAmountPrecise 
                ? new BN(currentPosition.baseAssetAmountPrecise)
                : currentPosition.baseAssetAmount;

            // Cancel the specific order by setting it to undefined (convert null to undefined)
            const stopLossPrice = orderType === 'stopLoss' ? undefined : (currentPosition.stopLossPrice || undefined);
            const takeProfitPrice = orderType === 'takeProfit' ? undefined : (currentPosition.takeProfitPrice || undefined);

            console.log(`📤 Cancelling ${orderType} atomically:`, {
                marketIndex,
                positionSize: typeof positionSize === 'object' ? positionSize.toString() : positionSize,
                stopLossPrice,
                takeProfitPrice
            });

            // Use atomic update to cancel the order
            const results = await driftService.updateStopLossAndTakeProfitAtomic(
                marketIndex,
                positionSize,
                stopLossPrice,
                takeProfitPrice,
                'market'
            );

            if (!results.success) {
                throw new Error(results.error || 'Failed to cancel order');
            }

            console.log(`✅ ${orderType} cancellation completed:`, results);

            // ✅ IMMEDIATE CHART UPDATE: Force position refresh
            if (walletAddress) {
                dispatch(fetchUserPositions({ 
                    walletAddress, 
                    forceRefresh: true, 
                    source: 'manual' 
                }));
            }

            // Show success notification
            const orderTypeText = orderType === 'stopLoss' ? 'Stop Loss' : 'Take Profit';
            dispatch(showSuccessNotification({
                message: `${orderTypeText} cancelled successfully`
            }));

        } catch (error) {
            console.error(`❌ Failed to cancel ${orderType}:`, error);
            
            const orderTypeText = orderType === 'stopLoss' ? 'Stop Loss' : 'Take Profit';
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            
            dispatch(showErrorNotification({
                message: `Failed to cancel ${orderTypeText}: ${errorMessage}`
            }));
        }
    }, [reduxPositions, dispatch]);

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
                    isDataLoadedRef.current = true;
                    break;

                case 'INTERVAL_CHANGED':
                    // ✅ FIXED: Coordinate timeframe changes with position management
                    console.log('📊 TradingViewChart: Timeframe changed, coordinating position restoration');
                    
                    // Set timeframe changing state to prevent aggressive clearing
                    setIsTimeframeChanging(true);
                    
                    // Clear any existing timeout
                    if (timeframeChangeTimeoutRef.current) {
                        clearTimeout(timeframeChangeTimeoutRef.current);
                    }
                    
                    // Re-send all current orders and positions after timeframe change
                    timeframeChangeTimeoutRef.current = setTimeout(() => {
                        if (webViewRef.current && isChartReady) {
                            const validPositions = allPositions.filter((p): p is PositionData => p !== null);
                            
                            // Re-send orders if any exist
                            if (orders.length > 0) {
                                console.log('📤 Re-sending order lines after timeframe change:', orders.length);
                                webViewRef.current.postMessage(JSON.stringify({
                                    type: 'SET_ORDER_LINES',
                                    payload: { orders },
                                    reason: 'timeframe_changed'
                                }));
                            }
                            
                            // Re-send positions if any exist
                            if (validPositions.length > 0) {
                                console.log('📤 Re-sending position lines after timeframe change:', validPositions.length);
                                webViewRef.current.postMessage(JSON.stringify({
                                    type: 'SET_POSITION_LINES',
                                    payload: { positions: validPositions },
                                    timestamp: Date.now(),
                                    reason: 'timeframe_changed',
                                    sequenceId: Date.now() + 1000 // Higher priority sequence
                                }));
                            }
                            
                            // Clear timeframe changing state after restoration
                            setIsTimeframeChanging(false);
                        }
                    }, 600); // Slightly longer delay to ensure chart is fully ready
                    break;

                case 'SYMBOL_CHANGED':
                    break;

                case 'ERROR':
                    console.error('TradingViewChart: Chart error:', message.payload?.error);
                    // Retry configuration if we get an error and haven't exceeded retries
                    if (!isChartReady && retryCount.current < maxRetries) {
                        retryCount.current++;
                        setTimeout(() => {
                            isConfigSentRef.current = false;
                            sendChartConfig();
                        }, 1000 * retryCount.current); // Exponential backoff
                    }
                    break;

                case 'ORDER_LINE_CLICKED':
                    if (message.payload?.orderId && onOrderLineClick) {
                        onOrderLineClick(message.payload.orderId);
                    }
                    break;

                case 'ORDER_LINE_DRAGGED':
                    if (message.payload?.orderId && message.payload?.newPrice && onOrderLineDrag) {
                        onOrderLineDrag(message.payload.orderId, message.payload.newPrice);
                    }
                    break;
                    


                case 'TEST_CHART_API_RESULT':
                    break;

                case 'POSITION_LINE_REVERSE':
                    // Handle position line reverse event if needed
                    // This could trigger a position reversal flow in the future
                    break;

                case 'STOP_LOSS_CANCEL':
                    // Handle stop loss order cancellation from chart
                    if (message.payload?.positionId && message.payload?.stopLossPrice) {
                        console.log('🔴 Stop Loss cancellation requested from chart:', {
                            positionId: message.payload.positionId,
                            stopLossPrice: message.payload.stopLossPrice,
                            marketIndex: message.payload.marketIndex
                        });
                        
                        // ✅ IMPLEMENT: Cancel stop loss order and update chart immediately
                        handleTPSLCancellation(
                            parseInt(message.payload.marketIndex, 10),
                            'stopLoss',
                            message.payload.stopLossPrice
                        );
                    }
                    break;

                case 'TAKE_PROFIT_CANCEL':
                    // Handle take profit order cancellation from chart
                    if (message.payload?.positionId && message.payload?.takeProfitPrice) {
                        console.log('🟢 Take Profit cancellation requested from chart:', {
                            positionId: message.payload.positionId,
                            takeProfitPrice: message.payload.takeProfitPrice,
                            marketIndex: message.payload.marketIndex
                        });
                        
                        // ✅ IMPLEMENT: Cancel take profit order and update chart immediately
                        handleTPSLCancellation(
                            parseInt(message.payload.marketIndex, 10),
                            'takeProfit',
                            message.payload.takeProfitPrice
                        );
                    }
                    break;

                case 'POSITION_LINE_CLOSE':
                    
                    // ✅ IMMEDIATE FIX: Remove position line from chart immediately for instant UI feedback
                    if (message.payload?.positionId) {
                        
                        // Send immediate removal message to web chart
                        if (webViewRef.current && isChartReady) {
                            webViewRef.current.postMessage(JSON.stringify({
                                type: 'REMOVE_POSITION_LINES',
                                payload: { positionId: message.payload.positionId }
                            }));
                        }
                    }
                    
                    // ✅ THEN: Handle business logic position close via callback
                    if (message.payload?.marketIndex && onPositionClose) {
                        
                        // Extract market index from payload
                        const marketIndex = parseInt(message.payload.marketIndex, 10);
                        
                        // Find the position data for additional context
                        const positionData = allPositions.filter((p): p is PositionData => p !== null).find(p => 
                            p.id === message.payload.positionId || 
                            p.id === `position-${marketIndex}`
                        );
                        
                        // Call the position close callback (business logic)
                        onPositionClose(marketIndex, positionData)
                            .then(result => {
                                if (!result.success && result.message) {
                                    console.warn('⚠️ TradingViewChart: Position close failed:', result.message);
                                    
                                    // ✅ If close failed, we might want to restore the line
                                    // But for now, keep it removed for better UX
                                }
                            })
                            .catch(error => {
                                console.error('❌ TradingViewChart: Position close callback error:', error);
                                
                                // ✅ If close failed, we might want to restore the line
                                // But for now, keep it removed for better UX
                            });
                    } else {
                        console.warn('⚠️ TradingViewChart: Cannot close position - missing marketIndex or onPositionClose callback:', {
                            hasMarketIndex: !!message.payload?.marketIndex,
                            hasCallback: !!onPositionClose,
                            payload: message.payload
                        });
                    }
                    break;

                default:
                    console.log('TradingViewChart: Unknown message type:', message.type);
            }
        } catch (error) {
            console.error('TradingViewChart: Error parsing message:', error);
        }
    }, [formattedSymbol, chartInterval, onPriceChange, onVolumeChange, onReady, isChartReady, dataProcessor, marketKey, onOrderLineClick, onOrderLineDrag, onPositionClose, allPositions]);

    // Send chart configuration to WebView
    const sendChartConfig = useCallback(() => {
        if (!webViewRef.current || isConfigSentRef.current) {
            return;
        }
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
                    'header_indicators',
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
            }
        }, 200);

        isConfigSentRef.current = true;
    }, [formattedSymbol, chartInterval, theme]);

    // Update symbol
    const updateSymbol = useCallback((newSymbol: string) => {
        if (!webViewRef.current || !isChartReady) {
            return;
        }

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
            // Set timeframe changing state before sending the change
            setIsTimeframeChanging(true);
            
            webViewRef.current.postMessage(JSON.stringify({
                type: 'UPDATE_INTERVAL',
                payload: { interval: newInterval }
            }));
        }
    }, [isChartReady]);

    // Order line management methods
    const addOrderLine = useCallback((order: OrderData) => {
        if (webViewRef.current && isChartReady) {
            webViewRef.current.postMessage(JSON.stringify({
                type: 'ADD_ORDER_LINE',
                payload: { order }
            }));
        }
    }, [isChartReady]);

    const removeOrderLine = useCallback((orderId: string) => {
        if (webViewRef.current && isChartReady) {
            webViewRef.current.postMessage(JSON.stringify({
                type: 'REMOVE_ORDER_LINE',
                payload: { orderId }
            }));
        }
    }, [isChartReady]);

    const updateOrderLine = useCallback((orderId: string, updates: Partial<OrderData>) => {
        if (webViewRef.current && isChartReady) {
            webViewRef.current.postMessage(JSON.stringify({
                type: 'UPDATE_ORDER_LINE',
                payload: { orderId, updates }
            }));
        }
    }, [isChartReady]);

    const addPositionLines = useCallback((position: PositionData) => {
        if (webViewRef.current && isChartReady) {
            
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
            webViewRef.current.postMessage(JSON.stringify({
                type: 'REMOVE_POSITION_LINES',
                payload: { positionId }
            }));
        }
    }, [isChartReady]);

    const clearAllOrderLines = useCallback(() => {
        if (webViewRef.current && isChartReady) {
            webViewRef.current.postMessage(JSON.stringify({
                type: 'CLEAR_ALL_ORDER_LINES',
                payload: {}
            }));
        }
    }, [isChartReady]);

    // ✅ NEW: Test chart API functionality
    const testChartAPI = useCallback(() => {
        if (webViewRef.current && isChartReady) {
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
                    payload: { positions },
                    timestamp: Date.now(),
                    sequenceId: Date.now() // ✅ NEW: Add sequence ID for proper ordering
                };

                // ✅ DEBUG: Log exactly what's being sent to web chart
                console.log('📤 Mobile Chart: Sending positions to web chart:', {
                    positionsCount: positions.length,
                    tpslSummary: positions.map(p => ({
                        id: p.id,
                        stopLossPrice: p.stopLossPrice,
                        takeProfitPrice: p.takeProfitPrice,
                        hasStopLoss: p.stopLossPrice !== null && p.stopLossPrice !== undefined,
                        hasTakeProfit: p.takeProfitPrice !== null && p.takeProfitPrice !== undefined
                    })),
                    messageType: positionMessage.type,
                    timestamp: positionMessage.timestamp
                });

                webViewRef.current.postMessage(JSON.stringify(positionMessage));
            } catch (error) {
                console.error('❌ TradingViewChart: Error sending consolidated data:', error);
            }
        }, 300), // 300ms debounce to prevent rapid sends
        [isChartReady]
    );

    // ✅ ENHANCED: Single effect for structural position sending (without PnL interference)
    React.useEffect(() => {
        // Do not send structural updates during timeframe change to avoid racing clears
        if (isTimeframeChanging) {
            debouncedSendPositions.cancel();
            return;
        }

        // ✅ NEW: Special logging for position removal scenarios
        if (allPositions.length === 0) {
        }

        // Use debounced sender for structural changes only (filter out null values)
        const validPositions = allPositions.filter((p): p is PositionData => p !== null);
        
        // ✅ CRITICAL FIX: Send empty positions IMMEDIATELY without debouncing
        // This ensures position lines are cleared instantly when positions are closed
        if (validPositions.length === 0 && isChartReady && webViewRef.current) {
            // Cancel any pending debounced calls
            debouncedSendPositions.cancel();
            
            // Send clear message immediately
            const clearMessage = {
                type: 'SET_POSITION_LINES',
                payload: { positions: [] },
                timestamp: Date.now(),
                reason: 'immediate_clear_for_empty_positions',
                sequenceId: Date.now()
            };
            
            webViewRef.current.postMessage(JSON.stringify(clearMessage));
        } else {
            // ✅ ENHANCED: Check for actual TP/SL CHANGES (not just existence)
            const currentTPSLSignature = validPositions.map(p => 
                `${p.id}:${p.stopLossPrice || 'null'}:${p.takeProfitPrice || 'null'}`
            ).join('|');
            
            const previousTPSLSignature = previousTPSLRef.current || '';
            const hasTPSLChanges = currentTPSLSignature !== previousTPSLSignature;
            
            // ✅ CRITICAL: Update TP/SL reference for next comparison
            previousTPSLRef.current = currentTPSLSignature;
            
            if (hasTPSLChanges && isChartReady && webViewRef.current) {
                // Send TP/SL updates immediately without debouncing
                console.log('🎯 TradingViewChart: Detected TP/SL CHANGES, sending immediate update to chart', {
                    previousSignature: previousTPSLSignature,
                    currentSignature: currentTPSLSignature,
                    changedPositions: validPositions.map(p => ({
                        id: p.id,
                        symbol: p.symbol,
                        stopLossPrice: p.stopLossPrice,
                        takeProfitPrice: p.takeProfitPrice
                    }))
                });
                
                const tpslMessage = {
                    type: 'SET_POSITION_LINES',
                    payload: { positions: validPositions },
                    timestamp: Date.now(),
                    reason: 'immediate_tpsl_change_detected',
                    sequenceId: Date.now() + 1000, // Higher priority sequence
                    forceUpdate: true // ✅ Force web chart to recreate all lines
                };

                // ✅ DEBUG: Log immediate TP/SL update details
                console.log('🚀 Mobile Chart: Sending IMMEDIATE TP/SL update:', {
                    positionsCount: validPositions.length,
                    tpslDetails: validPositions.map(p => ({
                        id: p.id,
                        stopLossPrice: p.stopLossPrice,
                        takeProfitPrice: p.takeProfitPrice,
                        hasStopLoss: p.stopLossPrice !== null && p.stopLossPrice !== undefined,
                        hasTakeProfit: p.takeProfitPrice !== null && p.takeProfitPrice !== undefined
                    })),
                    reason: tpslMessage.reason,
                    sequenceId: tpslMessage.sequenceId
                });

                webViewRef.current.postMessage(JSON.stringify(tpslMessage));
            } else {
                // For other changes, use debouncing to prevent rapid updates
                debouncedSendPositions(validPositions, orders);
            }
        }

        return () => {
            // Cleanup debounced function on unmount
            debouncedSendPositions.cancel();
        };
    }, [structuralPositionReference, isChartReady, debouncedSendPositions, allPositions, orders, isTimeframeChanging]);
    
    // ✅ CLEANUP: Clear timeframe change timeout on unmount
    useEffect(() => {
        return () => {
            if (timeframeChangeTimeoutRef.current) {
                clearTimeout(timeframeChangeTimeoutRef.current);
            }
        };
    }, []);

    // ✅ NEW: Track closing positions and immediately remove chart lines
    const previousClosingPositionsRef = useRef<Set<number>>(new Set());
    
    useEffect(() => {
        const walletAddress = store.getState().auth.address;
        if (!walletAddress) return;

        // Get current closing positions
        const currentClosingPositions = new Set(
            reduxPositions
                .filter(pos => (pos as any).isClosing)
                .map(pos => pos.marketIndex)
        );

        // Find newly closing positions (not in previous set)
        const newlyClosingPositions = Array.from(currentClosingPositions)
            .filter(marketIndex => !previousClosingPositionsRef.current.has(marketIndex));

        // Send immediate removal for newly closing positions
        if (newlyClosingPositions.length > 0 && isChartReady) {
            
                         newlyClosingPositions.forEach(marketIndex => {
                 const positionId = `position-${marketIndex}`;
                 
                 // ✅ Send individual position removal message
                 const removalMessage = {
                     type: 'REMOVE_POSITION_LINES',
                     payload: { positionId },
                     reason: 'position_marked_closing',
                     marketIndex: marketIndex,
                     timestamp: Date.now()
                 };
                 
                 
                 if (webViewRef.current) {
                     webViewRef.current.postMessage(JSON.stringify(removalMessage));
                 }
             });
             
             // ✅ ADDITIONAL: Also send a clear all positions message for redundancy
             const clearAllMessage = {
                 type: 'SET_POSITION_LINES',
                 payload: { positions: [] },
                 reason: 'positions_closing',
                 timestamp: Date.now()
             };
             
             
             if (webViewRef.current) {
                 webViewRef.current.postMessage(JSON.stringify(clearAllMessage));
             }
            
        }

        // Update the reference for next comparison
        previousClosingPositionsRef.current = currentClosingPositions;

    }, [reduxPositions, isChartReady]);

    // ✅ FIXED: Conditional position clearing that respects timeframe changes
    useEffect(() => {
        if (!isChartReady || !webViewRef.current) return;
        
        // ✅ CRITICAL FIX: Don't clear positions during timeframe changes
        if (isTimeframeChanging) {
            console.log('⏳ TradingViewChart: Skipping position clear during timeframe change');
            return;
        }
        
        // Track positions that are being closed
        const closingPositions = reduxPositions.filter(pos => (pos as any).isClosing);
        
        if (closingPositions.length > 0) {  
            console.log('🧹 TradingViewChart: Clearing position lines for closing positions:', closingPositions.length);
            
            // ✅ TARGETED CLEARING: Only clear specific closing positions, not all positions
            closingPositions.forEach(position => {
                const positionId = `position-${position.marketIndex}`;
                
                if (webViewRef.current) {
                    webViewRef.current.postMessage(JSON.stringify({
                        type: 'REMOVE_POSITION_LINES',
                        payload: { positionId },
                        reason: 'position_closing_initiated',
                        timestamp: Date.now()
                    }));
                }
            });
            
            // ✅ SMART CLEARING: Only send empty positions if ALL positions are closing
            const allPositionsClosing = reduxPositions.length > 0 && 
                reduxPositions.every(pos => (pos as any).isClosing || pos.isOptimistic);
            
            if (allPositionsClosing) {
                console.log('🧹 TradingViewChart: All positions closing - sending empty position array');
                const forceClearMessage = {
                    type: 'SET_POSITION_LINES',
                    payload: { positions: [] },
                    reason: 'all_positions_closing',
                    timestamp: Date.now()
                };
                webViewRef.current.postMessage(JSON.stringify(forceClearMessage));
            }
        }
    }, [reduxPositions.filter(p => (p as any).isClosing).length, isChartReady, isTimeframeChanging]);

    // ✅ FIXED: Separate PnL updates from position filtering to prevent stale PnL
    const sendPnLUpdatesForAllPositions = useCallback((positions: Position[]) => {
        if (!isChartReady || !webViewRef.current) {
            return;
        }

        // ✅ CRITICAL FIX: Process ALL Redux positions for PnL updates, not just filtered ones
        const allReduxPositionsForPnL = positions
            .map(reduxPosition => {
                // Convert to PositionData but DON'T filter out closing positions for PnL updates
                const positionData: PositionData = {
                    id: `position-${reduxPosition.marketIndex}`,
                    entryPrice: reduxPosition.entryPrice,
                    currentPrice: reduxPosition.currentPrice,
                    side: reduxPosition.direction === 'LONG' ? 'long' : 'short',
                    size: reduxPosition.baseAssetAmount,
                    pnl: reduxPosition.pnlValue,
                    unrealizedPnl: reduxPosition.pnlValue,
                    symbol: reduxPosition.market,
                    pnlPercentage: reduxPosition.pnlPercentage,
                    pnlColor: getProfitColor(reduxPosition.pnlValue)
                };
                return positionData;
            })
            .filter(position => {
                // Only filter by symbol matching, NOT by closing state
                const symbolVariants = [
                    symbol,
                    symbol.replace('-PERP', ''),
                    symbol.replace('DRIFT:', ''),
                    symbol.replace('DRIFT:', '').replace('-PERP', ''),
                    symbol.split('-')[0],
                ];

                const colonSplit = symbol.split(':').pop();
                if (colonSplit) {
                    const dashSplit = colonSplit.split('-')[0];
                    if (dashSplit) {
                        symbolVariants.push(dashSplit);
                    }
                }

                const uniqueSymbolVariants = Array.from(new Set(symbolVariants)).filter(Boolean);
                const positionMarket = position.symbol || '';

                return uniqueSymbolVariants.some(variant => 
                    variant === positionMarket ||
                    variant.includes(positionMarket) ||
                    positionMarket.includes(variant) ||
                    variant.toLowerCase() === positionMarket.toLowerCase()
                );
            });

        let pnlUpdatesCount = 0;
        let initialValuesSet = 0;

        allReduxPositionsForPnL.forEach(position => {
            const positionKey = position.id;
            const currentPnL = {
                pnl: position.pnl || 0,
                pnlPercentage: (position as any).pnlPercentage || 0
            };
            
            const previousPnL = previousPnLRef.current[positionKey];
            
            if (!previousPnL) {
                previousPnLRef.current[positionKey] = currentPnL;
                initialValuesSet++;
            } else if (Math.abs(previousPnL.pnl - currentPnL.pnl) > 0.001 || 
                       Math.abs(previousPnL.pnlPercentage - currentPnL.pnlPercentage) > 0.001) {

                if (webViewRef.current) {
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

                previousPnLRef.current[positionKey] = currentPnL;
            }
        });

    }, [isChartReady, getProfitColor, symbol]);

    // ✅ ENHANCED: Separate effect for real-time PnL updates only (now using ALL positions)
    React.useEffect(() => {
        // ✅ CRITICAL FIX: Only send PnL updates for positions that still exist in structural reference
        // This prevents race conditions where PnL effect has stale position data after positions are closed
        if (isChartReady && reduxPositions.length > 0) {
            // Filter positions to only include those that are in the current structural reference
            const validPositionsForPnL = reduxPositions.filter(position => {
                const positionKey = `${position.marketIndex}-${position.entryPrice}-${position.direction}-${position.market}`;
                return structuralPositionReference.includes(positionKey);
            });
            
            
            
            if (validPositionsForPnL.length > 0) {
                sendPnLUpdatesForAllPositions(validPositionsForPnL);
            } else {
            }
        }
    }, [pnlOnlyReference, isChartReady, sendPnLUpdatesForAllPositions, reduxPositions, structuralPositionReference]);

    // ✅ NEW: Enhanced position synchronization protocol
    const syncPositionsWithChart = useCallback(() => {
        if (!isChartReady || !webViewRef.current) return;
        
        // Get all active positions (excluding optimistic and closing)
        const activePositions = currentSymbolPositions.filter(p => p !== null) as PositionData[];
        
        // Get all positions that should have lines (including those being closed for now)
        const allReduxPositionIds = reduxPositions.map(p => `position-${p.marketIndex}`);
        
        // Send comprehensive sync message
        const syncMessage = {
            type: 'SYNC_POSITIONS',
            payload: {
                activePositions,
                allPositionIds: allReduxPositionIds,
                timestamp: Date.now()
            }
        };
        
        
        webViewRef.current.postMessage(JSON.stringify(syncMessage));
    }, [isChartReady, currentSymbolPositions, reduxPositions]);
    
    // Run sync periodically to ensure consistency
    useEffect(() => {
        if (!isChartReady) return;
        
        // Initial sync
        syncPositionsWithChart();
        
        // Periodic sync every 5 seconds
        const syncInterval = setInterval(() => {
            syncPositionsWithChart();
        }, 5000);
        
        return () => clearInterval(syncInterval);
    }, [isChartReady, syncPositionsWithChart]);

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
          <Animated.View
            style={[styles.loadingContainer, {opacity: loadingOpacity}]}>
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
                        document.documentElement.style.backgroundColor = 'rgba(0, 19, 29, 1)';
                        document.body.style.backgroundColor = 'rgba(0, 19, 29, 1)';
                        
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
    backgroundColor: COLORS.backgroundHomeScreen,
  },
  loadingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
    backgroundColor: COLORS.backgroundHomeScreen,
  },
  webViewContainer: {
    flex: 1,
  },
  webView: {
    flex: 1,
    backgroundColor: COLORS.backgroundHomeScreen,
  },
});

// Export types for external use
export type { OrderData, PositionData };

export default TradingViewChart; 