import React, { useRef, useState, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import { View, Animated, Dimensions, StyleSheet, Pressable } from 'react-native';
import { WebView } from 'react-native-webview';
import LottieView from 'lottie-react-native';

import { getDriftDatafeedInstance } from '@/services/driftDatafeedService';
import { driftWebSocketService } from '@/shared/services/driftWebSocketService';
import { DriftChartDataProcessor } from '@/shared/utils/driftChartDataProcessor';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import COLORS from '@/assets/colors';

import perpsGraphLoadingAnimation from '@/assets/animation/perps_graph_loading.json';
import { usePerpsPositions } from '../hooks/usePerpsPositions';
import { Position } from '@/shared/state/perpsPositions/types';
// ✅ NEW: Import store for direct Redux listening
import { store } from '@/shared/state/store';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { fetchUserPositions } from '@/shared/state/perpsPositions/reducer';
import { useToast } from '@/shared/contexts/ToastContext';
import { BN } from '@drift-labs/sdk';
import { ConfirmClosePositionDrawer } from '@/shared/components/drawers';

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
    positions?: PositionData[];
    onPositionClose?: (marketIndex: number, positionData?: PositionData) => Promise<{ success: boolean; message?: string }>; // ✅ NEW: Position close callback
}

export interface TradingViewChartRef {
    changeSymbol: (newSymbol: string) => void;
    changeTimeframe: (newTimeframe: string) => void;
    addPositionLines: (position: PositionData) => void;
    removePositionLines: (positionId: string) => void;
    testChartAPI: () => void;
    // ✅ NEW: Optimistic position management methods
    removePositionImmediately: (marketIndex: number) => void;
    rollbackPositionRemoval: (marketIndex: number, position: PositionData) => void;
    updatePositionPnL: (marketIndex: number, pnlValue: number, pnlPercentage: number, color: string) => void;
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
    positions = [],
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

    // ✅ NEW: Enhanced chart readiness and position retry mechanism
    const [isWidgetReady, setIsWidgetReady] = useState(false);
    const [hasPendingPositions, setHasPendingPositions] = useState(false);
    const positionRetryTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const chartReadinessCheckRef = useRef<NodeJS.Timeout | null>(null);

    // Loading animation
    const loadingOpacity = useRef(new Animated.Value(1)).current;
    // Chart fade-in animation
    const chartOpacity = useRef(new Animated.Value(0)).current;

    // Configuration flags
    const isConfigSentRef = useRef(false);
    const isWebViewLoadedRef = useRef(false);
    const isDataLoadedRef = useRef(false);

    // ✅ NEW: Enhanced readiness tracking
    const isTradingViewAPIReadyRef = useRef(false);
    const lastPositionSendAttemptRef = useRef(0);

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
    
    // ✅ CRITICAL DEBUG: Log position data and chart symbol
    useEffect(() => {
        console.log('🔍 TradingViewChart: POSITION DATA FLOW DEBUG:', {
            chartSymbol: symbol,
            positionsCount: reduxPositions.length,
            positionMarkets: reduxPositions.map(p => p.market),
            positions: reduxPositions.map(p => ({
                marketIndex: p.marketIndex,
                market: p.market,
                direction: p.direction,
                isOptimistic: p.isOptimistic,
                isClosing: (p as any).isClosing,
                isClosingOptimistically: p.isClosingOptimistically
            }))
        });
    }, [symbol, reduxPositions.length, reduxPositions]);

    // Get current wallet address
    const walletAddress = useSelector((state: RootState) => state.auth.address);

    // Redux dispatch for immediate updates
    const dispatch = useAppDispatch();
    const { showToast } = useToast();

    // ✅ NEW: Track previous PnL values for real-time updates
    const previousPnLRef = useRef<Record<string, { pnl: number; pnlPercentage: number }>>({});

    // ✅ NEW: Track previous TP/SL signature for change detection
    const previousTPSLRef = useRef<string>('');

    // ✅ NEW: Position retry mechanism
    const pendingPositionsRef = useRef<PositionData[]>([]);

    // ✅ NEW: Confirmation drawer state
    const [confirmDrawerVisible, setConfirmDrawerVisible] = useState(false);
    const [pendingClose, setPendingClose] = useState<{ positionId: string; marketIndex: number; position?: PositionData } | null>(null);
    const [isClosingInProgress, setIsClosingInProgress] = useState(false);

    // ✅ NEW: Color logic matching PerpPositionCard exactly
    const getProfitColor = useCallback((value: number): string => {
        if (isNaN(value) || value === null || value === undefined) return '#8E8E93'; // grey
        if (value > 0) return '#34C759'; // green - matches HomeScreen.tsx
        if (value < 0) return '#FF453A'; // red - matches HomeScreen.tsx  
        return '#8E8E93'; // grey
    }, []);

    // ✅ NEW: Enhanced chart readiness detection
    const isChartFullyReady = useCallback((): boolean => {
        const ready = isWebViewLoadedRef.current &&
            isChartReady &&
            isWidgetReady &&
            isTradingViewAPIReadyRef.current &&
            !isTimeframeChanging;

        console.log('🔍 TradingViewChart: Chart readiness check:', {
            isWebViewLoaded: isWebViewLoadedRef.current,
            isChartReady,
            isWidgetReady,
            isTradingViewAPIReady: isTradingViewAPIReadyRef.current,
            isTimeframeChanging,
            fullyReady: ready
        });

        return ready;
    }, [isChartReady, isWidgetReady, isTimeframeChanging]);

    // ✅ NEW: Position retry mechanism
    const retryPendingPositions = useCallback(() => {
        if (!isChartFullyReady() || pendingPositionsRef.current.length === 0) {
            return;
        }

        const positions = pendingPositionsRef.current;
        console.log('🔄 TradingViewChart: Retrying pending positions:', {
            positionsCount: positions.length,
            positions: positions.map(p => ({ id: p.id, symbol: p.symbol, entryPrice: p.entryPrice }))
        });

        // Clear pending positions first
        pendingPositionsRef.current = [];
        setHasPendingPositions(false);

        // Send positions immediately since chart is ready
        if (webViewRef.current) {
            try {
                const message = {
                    type: 'SET_POSITION_LINES',
                    payload: { positions },
                    timestamp: Date.now(),
                    reason: 'retry_pending_positions',
                    sequenceId: Date.now() + 10000 // Very high priority
                };

                webViewRef.current.postMessage(JSON.stringify(message));
                console.log('✅ TradingViewChart: Successfully sent pending positions on retry');
            } catch (error) {
                console.error('❌ TradingViewChart: Error sending pending positions on retry:', error);
                // Put positions back in pending queue for another retry
                pendingPositionsRef.current = positions;
                setHasPendingPositions(true);
            }
        }
    }, [isChartFullyReady]);

    // ✅ NEW: Smart position sending with retry fallback
    const sendPositionsToChart = useCallback((positions: PositionData[], reason: string = 'update') => {
        console.log('📤 TradingViewChart: sendPositionsToChart called:', {
            positionsCount: positions.length,
            reason,
            isChartFullyReady: isChartFullyReady(),
            hasWebViewRef: !!webViewRef.current
        });

        // If chart is not fully ready, queue positions for retry
        if (!isChartFullyReady() || !webViewRef.current) {
            console.log('⏳ TradingViewChart: Chart not ready, queuing positions for retry:', {
                positionsCount: positions.length,
                reason
            });

            pendingPositionsRef.current = positions;
            setHasPendingPositions(true);

            // Schedule retry
            if (positionRetryTimeoutRef.current) {
                clearTimeout(positionRetryTimeoutRef.current);
            }

            positionRetryTimeoutRef.current = setTimeout(() => {
                retryPendingPositions();
            }, 500); // Retry after 500ms

            return false;
        }

        // Chart is ready, send immediately
        try {
            const message = {
                type: 'SET_POSITION_LINES',
                payload: { positions },
                timestamp: Date.now(),
                reason,
                sequenceId: Date.now()
            };

            webViewRef.current.postMessage(JSON.stringify(message));
            lastPositionSendAttemptRef.current = Date.now();

            console.log('✅ TradingViewChart: Successfully sent positions to chart:', {
                positionsCount: positions.length,
                reason
            });

            return true;
        } catch (error) {
            console.error('❌ TradingViewChart: Error sending positions to chart:', error);

            // Queue for retry on error
            pendingPositionsRef.current = positions;
            setHasPendingPositions(true);

            return false;
        }
    }, [isChartFullyReady, retryPendingPositions]);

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
        // ✅ ENHANCED: Filter out optimistic positions, legacy closing positions, AND new optimistic closing positions
        const validPositions = reduxPositions.filter(p =>
            !p.isOptimistic &&
            !(p as any).isClosing &&
            !p.isClosingOptimistically
        );

        // ✅ NEW: Log position filtering for optimistic closing states
        const closingOptimistically = reduxPositions.filter(p => p.isClosingOptimistically);
        if (closingOptimistically.length > 0) {
            console.log('🔍 TradingViewChart: Filtering out optimistically closing positions:',
                closingOptimistically.map(p => ({
                    market: p.market,
                    marketIndex: p.marketIndex,
                    closingId: p.closingOptimisticId
                }))
            );
        }

        // ✅ FIXED: Include TP/SL prices in structural reference for real-time chart updates
        const structuralKey = validPositions.map(pos =>
            `${pos.marketIndex}-${pos.entryPrice}-${pos.direction}-${pos.market}-${pos.stopLossPrice || 'null'}-${pos.takeProfitPrice || 'null'}`
        ).join('|');

        return structuralKey;
    }, [
        reduxPositions.length,
        // ✅ CRITICAL: Dependency must match the filtering logic + include TP/SL prices + optimistic closing state
        reduxPositions.filter(p =>
            !p.isOptimistic &&
            !(p as any).isClosing &&
            !p.isClosingOptimistically
        ).map(p => `${p.marketIndex}-${p.entryPrice}-${p.direction}-${p.market}-${p.stopLossPrice || 'null'}-${p.takeProfitPrice || 'null'}`).join('|')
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

    // Optimized position filtering based on symbol matching
    const currentSymbolPositions = React.useMemo(() => {
        // Create symbol variants for matching
        const symbolVariants = [
            symbol, // Original symbol (e.g., "SOL-PERP")
            symbol.replace('-PERP', ''), // Remove -PERP (e.g., "SOL")
            symbol.replace('DRIFT:', ''), // Remove DRIFT: prefix
            symbol.replace('DRIFT:', '').replace('-PERP', ''), // Remove both (e.g., "SOL")
            symbol.split('-')[0], // Take first part before dash (e.g., "SOL")
        ];
        
        // Safe handling of optional chain
        const colonSplit = symbol.split(':').pop();
        if (colonSplit) {
            const dashSplit = colonSplit.split('-')[0];
            if (dashSplit) {
                symbolVariants.push(dashSplit); // Handle "DRIFT:SOL-PERP" -> "SOL"
            }
        }

        // Remove duplicates and undefined values
        const uniqueSymbolVariants = Array.from(new Set(symbolVariants)).filter(Boolean);

        // Prioritize simple exact matching first, then fallback to complex matching
        const matchingReduxPositions = reduxPositions.filter(pos => {
            const positionMarket = pos.market;

            // Check the most common case first - remove PERP suffix from symbol
            const simplifiedSymbol = symbol.replace('-PERP', '').replace('DRIFT:', '');
            const exactMatch = positionMarket === simplifiedSymbol || 
                              positionMarket === simplifiedSymbol.toUpperCase() || 
                              positionMarket === simplifiedSymbol.toLowerCase();

            if (exactMatch) {
                return true;
            }

            // Fallback to complex matching
            return uniqueSymbolVariants.includes(positionMarket) ||
                   uniqueSymbolVariants.some(variant => variant.includes(positionMarket)) ||
                   uniqueSymbolVariants.some(variant => positionMarket.includes(variant)) ||
                   uniqueSymbolVariants.some(variant => variant.toLowerCase() === positionMarket.toLowerCase());
        });

        // Convert and filter positions for chart display
        const convertedPositions = matchingReduxPositions
            .filter(p => !p.isClosingOptimistically) // Don't show positions that are closing optimistically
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
            showToast(
                `${orderTypeText} cancelled successfully`,
                false, // isError
                true   // isSuccess
            );

        } catch (error) {
            console.error(`❌ Failed to cancel ${orderType}:`, error);

            const orderTypeText = orderType === 'stopLoss' ? 'Stop Loss' : 'Take Profit';
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';

            showToast(
                `Failed to cancel ${orderTypeText}: ${errorMessage}`,
                true,  // isError
                false  // isSuccess
            );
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
                    console.log('📈 TradingViewChart: CHART_READY received, setting up chart...');
                    setIsChartReady(true);

                    // Update symbol and interval after chart is ready
                    if (message.payload?.symbol !== formattedSymbol) {
                        updateSymbol(formattedSymbol);
                    }
                    if (message.payload?.interval !== chartInterval) {
                        updateInterval(chartInterval);
                    }

                    // ✅ NEW: Check for TradingView API readiness after a short delay
                    chartReadinessCheckRef.current = setTimeout(() => {
                        console.log('🔍 TradingViewChart: Checking TradingView API readiness...');
                        if (webViewRef.current) {
                            webViewRef.current.postMessage(JSON.stringify({
                                type: 'CHECK_API_READINESS',
                                payload: {},
                                timestamp: Date.now()
                            }));
                        }
                    }, 200);

                    onReady?.();
                    break;

                case 'API_READY':
                    // ✅ NEW: Handle TradingView API readiness confirmation
                    console.log('🎉 TradingViewChart: TradingView API is ready!');
                    isTradingViewAPIReadyRef.current = true;
                    setIsWidgetReady(true);

                    // Retry any pending positions now that API is ready
                    if (hasPendingPositions) {
                        console.log('🔄 TradingViewChart: API ready, retrying pending positions...');
                        retryPendingPositions();
                    }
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

                    // ✅ NEW: Consider this as additional readiness signal
                    if (!isTradingViewAPIReadyRef.current) {
                        console.log('📈 TradingViewChart: Data loaded, assuming API is ready');
                        isTradingViewAPIReadyRef.current = true;
                        setIsWidgetReady(true);

                        // Retry pending positions
                        if (hasPendingPositions) {
                            retryPendingPositions();
                        }
                    }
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

                    // Re-send positions after timeframe change
                    timeframeChangeTimeoutRef.current = setTimeout(() => {
                        if (webViewRef.current && isChartReady) {
                            const validPositions = allPositions.filter((p): p is PositionData => p !== null);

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

                // ✅ REMOVED: ORDER_LINE_CLICKED and ORDER_LINE_DRAGGED handlers (not used)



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
                    console.log('🔴 TradingViewChart: POSITION_LINE_CLOSE received from web chart:', {
                        positionId: message.payload?.positionId,
                        marketIndex: message.payload?.marketIndex,
                        hasCallback: !!onPositionClose
                    });
                    // ✅ NEW: Open confirmation drawer instead of immediate close
                    if (message.payload?.marketIndex) {
                        const marketIndex = parseInt(message.payload.marketIndex, 10);
                        const positionData = allPositions.filter((p): p is PositionData => p !== null).find(p =>
                            p.id === message.payload.positionId ||
                            p.id === `position-${marketIndex}`
                        );
                        setPendingClose({
                            positionId: message.payload.positionId || `position-${marketIndex}`,
                            marketIndex,
                            position: positionData,
                        });
                        setConfirmDrawerVisible(true);
                    }
                    break;

                default:
                    console.log('TradingViewChart: Unknown message type:', message.type);
            }
        } catch (error) {
            console.error('TradingViewChart: Error parsing message:', error);
        }
    }, [formattedSymbol, chartInterval, onPriceChange, onVolumeChange, onReady, isChartReady, dataProcessor, marketKey, onPositionClose, allPositions, handleTPSLCancellation]);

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
            // Smooth cross-fade transition from Lottie to real chart
            Animated.parallel([
                // Fade out loading animation
                Animated.timing(loadingOpacity, {
                    toValue: 0,
                    duration: 600,
                    useNativeDriver: true,
                }),
                // Fade in chart
                Animated.timing(chartOpacity, {
                    toValue: 1,
                    duration: 600,
                    useNativeDriver: true,
                })
            ]).start(() => {
                setIsLoading(false);
            });
        }
    }, [isChartReady, isLoading]);

    // Fallback timeout - hide loading after reasonable time if chart doesn't load
    useEffect(() => {
        if (isLoading) {
            const timeout = setTimeout(() => {
                if (isLoading) {
                    // Use same cross-fade animation for fallback timeout
                    Animated.parallel([
                        Animated.timing(loadingOpacity, {
                            toValue: 0,
                            duration: 600,
                            useNativeDriver: true,
                        }),
                        Animated.timing(chartOpacity, {
                            toValue: 1,
                            duration: 600,
                            useNativeDriver: true,
                        })
                    ]).start(() => {
                        setIsLoading(false);
                    });
                }
            }, 10000); // 10 second fallback

            return () => clearTimeout(timeout);
        }
    }, [isLoading, loadingOpacity, chartOpacity]);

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

    // Intercept navigation attempts inside the WebView and block external links
    const handleShouldStartLoadWithRequest = useCallback((request: any) => {
        try {
            const url: string = request?.url || '';
            // Allow initial load and refreshes of our hosted chart page
            const allowedHost = 'tv-chart-perps.vercel.app';
            if (!url) return true;
            if (url.startsWith('about:blank')) return true;
            if (url === webViewUrlRef.current) return true;
            const hostname = new URL(url).hostname;
            if (hostname === allowedHost) return true;

            // Block TradingView and any other external navigation
            if (url.includes('tradingview.com')) {
                return false;
            }

            // Default: block external links
            return false;
        } catch {
            // On parsing error, block to be safe
            return false;
        }
    }, []);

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

    // ✅ REMOVED: Unused order line management methods (toolbar orders not implemented)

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

    // ✅ NEW: Immediate optimistic position removal for enhanced UX
    const removePositionImmediately = useCallback((marketIndex: number) => {
        console.log('🚀 TradingViewChart: Immediate position removal for market:', marketIndex);

        const positionId = `position-${marketIndex}`;

        if (webViewRef.current && isChartReady) {
            webViewRef.current.postMessage(JSON.stringify({
                type: 'REMOVE_POSITION_LINES',
                payload: { positionId },
                reason: 'optimistic_position_close',
                timestamp: Date.now(),
                immediate: true
            }));

            console.log('✅ TradingViewChart: Sent immediate position removal message for market:', marketIndex);
        } else {
            console.warn('⚠️ TradingViewChart: Cannot remove position immediately - chart not ready');
        }
    }, [isChartReady]);

    // ✅ NEW: Rollback position removal on error
    const rollbackPositionRemoval = useCallback((marketIndex: number, position: PositionData) => {
        console.log('🔄 TradingViewChart: Rolling back position removal for market:', marketIndex);

        if (webViewRef.current && isChartReady && position) {
            // Re-add the position lines
            webViewRef.current.postMessage(JSON.stringify({
                type: 'ADD_POSITION_LINES',
                payload: { position },
                reason: 'rollback_position_close',
                timestamp: Date.now()
            }));

            console.log('✅ TradingViewChart: Rolled back position removal for market:', marketIndex);
        } else {
            console.warn('⚠️ TradingViewChart: Cannot rollback position removal - chart not ready or no position data');
        }
    }, [isChartReady]);

    // ✅ NEW: Update position PnL and color in real-time
    const updatePositionPnL = useCallback((marketIndex: number, pnlValue: number, pnlPercentage: number, color: string) => {
        const positionId = `position-${marketIndex}`;

        if (webViewRef.current && isChartReady) {
            webViewRef.current.postMessage(JSON.stringify({
                type: 'UPDATE_POSITION_PNL',
                payload: {
                    positionId,
                    pnlValue,
                    pnlPercentage,
                    color
                },
                reason: 'real_time_pnl_update',
                timestamp: Date.now()
            }));
        }
    }, [isChartReady]);

    // ✅ REMOVED: clearAllOrderLines (not used since toolbar orders aren't implemented)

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



    // ✅ ENHANCED: Smart position sending with retry mechanism and proper readiness detection
    const debouncedSendPositions = React.useCallback(
        debounce((positions: PositionData[], reason: string = 'debounced_update') => {
            console.log('📤 TradingViewChart: debouncedSendPositions called:', {
                positionsCount: positions.length,
                reason,
                isChartFullyReady: isChartFullyReady()
            });

            sendPositionsToChart(positions, reason);
        }, 300), // 300ms debounce to prevent rapid sends
        [sendPositionsToChart, isChartFullyReady]
    );

    // ✅ ENHANCED: Smart position sending effect with retry mechanism for late chart initialization
    React.useEffect(() => {
        // Skip during timeframe changes to avoid racing with chart reloads
        if (isTimeframeChanging) {
            debouncedSendPositions.cancel();
            return;
        }

        // ✅ CRITICAL: Use currentSymbolPositions directly (already filtered for chart symbol)
        const validPositions = currentSymbolPositions.filter((p): p is PositionData => p !== null);

        console.log('📍 TradingViewChart: Enhanced position update effect triggered:', {
            validPositionsCount: validPositions.length,
            currentSymbolPositionsCount: currentSymbolPositions.length,
            reduxPositionsCount: reduxPositions.length,
            chartSymbol: symbol,
            isChartFullyReady: isChartFullyReady(),
            hasPendingPositions,
            reason: validPositions.length === 0 ? 'no_valid_positions' : 'positions_updated'
        });

        // ✅ IMMEDIATE CLEAR: Only send empty array if ALL positions are genuinely gone
        if (validPositions.length === 0) {
            console.log('🧹 TradingViewChart: Sending immediate clear for no valid positions');
            debouncedSendPositions.cancel();

            // Clear any pending positions
            pendingPositionsRef.current = [];
            setHasPendingPositions(false);

            // Send clear message using smart sending
            sendPositionsToChart([], 'no_valid_positions');
        } else {
            // ✅ ENHANCED: Check for actual TP/SL CHANGES (not just existence)
            const currentTPSLSignature = validPositions.map(p =>
                `${p.id}:${p.stopLossPrice || 'null'}:${p.takeProfitPrice || 'null'}`
            ).join('|');

            const previousTPSLSignature = previousTPSLRef.current || '';
            const hasTPSLChanges = currentTPSLSignature !== previousTPSLSignature;

            // Update TP/SL reference for next comparison
            previousTPSLRef.current = currentTPSLSignature;

            if (hasTPSLChanges) {
                // Send TP/SL updates immediately without debouncing
                console.log('🎯 TradingViewChart: Detected TP/SL changes, sending immediate update');
                sendPositionsToChart(validPositions, 'tpsl_changes_detected');
            } else {
                // For other changes, use debounced sending
                debouncedSendPositions(validPositions, 'positions_updated');
            }
        }

        return () => {
            debouncedSendPositions.cancel();
        };
    }, [structuralPositionReference, isChartFullyReady, debouncedSendPositions, allPositions, isTimeframeChanging, sendPositionsToChart, hasPendingPositions]);

    // ✅ NEW: Effect to retry pending positions when chart becomes ready
    React.useEffect(() => {
        if (isChartFullyReady() && hasPendingPositions) {
            console.log('🚀 TradingViewChart: Chart became ready, retrying pending positions');
            retryPendingPositions();
        }
    }, [isChartFullyReady, hasPendingPositions, retryPendingPositions]);

    // ✅ NEW: Effect to send existing positions when chart becomes fully ready for the first time
    React.useEffect(() => {
        if (isChartFullyReady()) {
            const validPositions = allPositions.filter((p): p is PositionData => p !== null);

            console.log('🔄 TradingViewChart: Chart became ready, checking for positions to send:', {
                validPositionsCount: validPositions.length,
                allPositionsCount: allPositions.length,
                reduxPositionsCount: reduxPositions.length,
                chartSymbol: symbol,
                chartWasReady: !!webViewRef.current,
                currentSymbolPositionsCount: currentSymbolPositions.length
            });

            // ✅ CRITICAL FIX: Force position update when chart becomes ready
            // This ensures chart is in sync with current position state
            if (validPositions.length > 0 || currentSymbolPositions.length > 0) {
                console.log('🚀 TradingViewChart: FORCING position update for ready chart');
                sendPositionsToChart(currentSymbolPositions, 'chart_ready_force_update');
            } else {
                sendPositionsToChart([], 'chart_ready_clear');
            }
        }
    }, [isChartFullyReady, currentSymbolPositions.length]); // Also depend on position count changes

    // ✅ NEW: Additional effect to handle late-arriving position data
    // This handles cases where positions arrive after chart is ready
    React.useEffect(() => {
        if (isChartFullyReady() && allPositions.length > 0) {
            const validPositions = allPositions.filter((p): p is PositionData => p !== null);

            if (validPositions.length > 0) {
                console.log('🔄 TradingViewChart: Late-arriving positions detected, ensuring they are sent to chart:', {
                    positionsCount: validPositions.length
                });

                // Small delay to avoid race conditions with the main position sending effect
                setTimeout(() => {
                    sendPositionsToChart(validPositions, 'late_arriving_positions');
                }, 50);
            }
        }
    }, [allPositions.length, isChartFullyReady, sendPositionsToChart]);

    // ✅ ENHANCED: Clean up all timeouts and refs on unmount
    useEffect(() => {
        return () => {
            if (timeframeChangeTimeoutRef.current) {
                clearTimeout(timeframeChangeTimeoutRef.current);
            }
            if (positionRetryTimeoutRef.current) {
                clearTimeout(positionRetryTimeoutRef.current);
            }
            if (chartReadinessCheckRef.current) {
                clearTimeout(chartReadinessCheckRef.current);
            }

            // Clear pending positions
            pendingPositionsRef.current = [];
        };
    }, []);

    // ✅ SIMPLIFIED: Single effect to handle position removal when positions change to closing state
    // This replaces multiple conflicting removal effects with one clear mechanism
    const previousPositionStatesRef = useRef<Map<number, boolean>>(new Map());

    useEffect(() => {
        if (!isChartReady || !webViewRef.current) return;

        // Track which positions just changed to closing state
        const currentPositionStates = new Map<number, boolean>();
        const newlyClosingPositions: number[] = [];

        reduxPositions.forEach(pos => {
            const isClosing = (pos as any).isClosing || pos.isClosingOptimistically;
            const wasClosing = previousPositionStatesRef.current.get(pos.marketIndex) || false;

            currentPositionStates.set(pos.marketIndex, isClosing);

            // If position just changed to closing state, remove it immediately
            if (isClosing && !wasClosing) {
                newlyClosingPositions.push(pos.marketIndex);
            }
        });

        // Send immediate removal for newly closing positions
        if (newlyClosingPositions.length > 0) {
            console.log('🚀 TradingViewChart: Removing positions that just changed to closing state:', newlyClosingPositions);

            newlyClosingPositions.forEach(marketIndex => {
                const positionId = `position-${marketIndex}`;
                webViewRef.current!.postMessage(JSON.stringify({
                    type: 'REMOVE_POSITION_LINES',
                    payload: { positionId },
                    reason: 'position_newly_closing',
                    timestamp: Date.now()
                }));
            });
        }

        // Update the reference for next comparison
        previousPositionStatesRef.current = currentPositionStates;

    }, [reduxPositions, isChartReady]);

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
                    const pnlColor = getProfitColor(currentPnL.pnl);

                    webViewRef.current.postMessage(JSON.stringify({
                        type: 'UPDATE_POSITION_PNL',
                        payload: {
                            positionId: position.id,
                            pnlValue: currentPnL.pnl,
                            pnlPercentage: currentPnL.pnlPercentage,
                            color: pnlColor
                        },
                        reason: 'real_time_pnl_color_update',
                        timestamp: Date.now()
                    }));
                    pnlUpdatesCount++;

                    // ✅ NEW: Enhanced logging for real-time color updates
                    console.log(`🎨 Real-time PnL color update for ${position.id}: ${currentPnL.pnl.toFixed(2)} (${pnlColor})`);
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



    // Expose methods via ref
    useImperativeHandle(ref, () => ({
        changeSymbol,
        changeTimeframe,
        addPositionLines,
        removePositionLines,
        testChartAPI,
        // ✅ NEW: Optimistic position management methods
        removePositionImmediately,
        rollbackPositionRemoval,
        updatePositionPnL,
    }), [
        changeSymbol,
        changeTimeframe,
        addPositionLines,
        removePositionLines,
        testChartAPI,
        removePositionImmediately,
        rollbackPositionRemoval,
        updatePositionPnL
    ]);

    return (
        <View style={[styles.container, { height }]}>
            {isLoading && (
                <Animated.View
                    style={[styles.loadingContainer, { opacity: loadingOpacity }]}>
                    <LottieView
                        source={perpsGraphLoadingAnimation}
                        style={{
                            width: screenWidth,
                            height: height * 0.9,
                            alignSelf: 'stretch',
                            position: 'relative',
                            left: 0,
                            right: 0,
                            top: -12
                        }}
                        autoPlay={true}
                        loop={true}
                        resizeMode="cover"
                    />
                </Animated.View>
            )}
            <Animated.View style={[styles.webViewContainer, { opacity: chartOpacity }]}>
                <WebView
                    ref={webViewRef}
                    source={{ uri: webViewUrlRef.current }}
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
                    onShouldStartLoadWithRequest={handleShouldStartLoadWithRequest}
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

                           // ✅ BLOCK EXTERNAL POPUPS (e.g., TradingView logo)
                           (function(){
                             try {
                               const blockedHosts = ['tradingview.com', 'www.tradingview.com'];
                               const _open = window.open;
                               window.open = function(url){
                                 try {
                                   if (url && blockedHosts.some(h => String(url).indexOf(h) !== -1)) {
                                     return null;
                                   }
                                 } catch(e) {}
                                 return _open ? _open.apply(window, arguments) : null;
                               };

                               // Intercept clicks on anchors pointing to blocked hosts
                               document.addEventListener('click', function(e){
                                 try {
                                   var el = e.target;
                                   while (el && el.tagName && el !== document.body) {
                                     if (el.tagName.toLowerCase() === 'a') {
                                       var href = el.getAttribute('href') || '';
                                       if (blockedHosts.some(h => href.indexOf(h) !== -1)) {
                                         e.preventDefault();
                                         e.stopPropagation();
                                         return false;
                                       }
                                     }
                                     el = el.parentNode;
                                   }
                                 } catch(err) {}
                               }, true);
                             } catch(err) {}
                           })();
                    `}
                />
                {/** Small invisible overlay to block taps on the TradingView logo button (bottom-left) */}
                <Pressable
                    onPress={() => { }}
                    style={styles.tvLogoBlocker}
                    hitSlop={8}
                    pointerEvents="auto"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                />
            </Animated.View>
            {/* Confirm Close Position Drawer */}
            <ConfirmClosePositionDrawer
                visible={confirmDrawerVisible}
                position={pendingClose ? {
                    symbol: pendingClose.position?.symbol,
                    side: pendingClose.position?.side || 'long',
                    size: pendingClose.position?.size || 0,
                    entryPrice: pendingClose.position?.entryPrice || 0,
                    currentPrice: pendingClose.position?.currentPrice || 0,
                    pnl: pendingClose.position?.pnl,
                    pnlPercentage: pendingClose.position?.pnlPercentage,
                } : undefined}
                marketIndex={pendingClose?.marketIndex}
                loading={isClosingInProgress}
                onCancel={() => {
                    if (isClosingInProgress) return;
                    setConfirmDrawerVisible(false);
                    setPendingClose(null);
                }}
                onConfirm={async () => {
                    if (!pendingClose || isClosingInProgress) return;
                    if (!onPositionClose) {
                        setConfirmDrawerVisible(false);
                        setPendingClose(null);
                        return;
                    }
                    try {
                        setIsClosingInProgress(true);
                        // Optimistic: remove line immediately
                        removePositionImmediately(pendingClose.marketIndex);
                        const result = await onPositionClose(pendingClose.marketIndex, pendingClose.position);
                        if (!result?.success) {
                            // Rollback
                            if (pendingClose.position) {
                                rollbackPositionRemoval(pendingClose.marketIndex, pendingClose.position);
                            }
                        } else {
                            if (walletAddress) {
                                dispatch(fetchUserPositions({ walletAddress, forceRefresh: true, source: 'manual' }));
                            }
                        }
                    } catch (err: any) {
                        if (pendingClose?.position) {
                            rollbackPositionRemoval(pendingClose.marketIndex, pendingClose.position);
                        }
                    } finally {
                        setIsClosingInProgress(false);
                        setConfirmDrawerVisible(false);
                        setPendingClose(null);
                    }
                }}
            />
        </View>
    );
});

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.backgroundHomeScreen,
    },
    loadingContainer: {
        position: 'relative',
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
    // Absolute, tiny overlay covering the TradingView logo area to block taps
    tvLogoBlocker: {
        position: 'absolute',
        left: 6,
        bottom: 6,
        width: 32,
        height: 32,
        // Keep it invisible but ensure it intercepts touches
        backgroundColor: 'transparent',
        zIndex: 2,
    },
});

// Export types for external use
export type { OrderData, PositionData };

export default TradingViewChart; 