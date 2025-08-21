import React, { useRef, useState, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import { View, Animated, Dimensions, StyleSheet, Pressable } from 'react-native';
import { WebView } from 'react-native-webview';
import LottieView from 'lottie-react-native';
import { usePreloadedTradingView } from '@/shared/hooks/usePreloadedTradingView';

import { getDriftDatafeedInstance } from '@/services/driftDatafeedService';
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
import { fetchUserPositions, addOptimisticTPSL, confirmOptimisticTPSL } from '@/shared/state/perpsPositions/reducer';
import { useToast } from '@/shared/contexts/ToastContext';
import { selectCombinedTPSLForMarket } from '@/shared/state/perpsPositions/selectors';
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
    // ✅ NEW: Manual debugging and sync methods
    forceSyncChartData: () => void;
    clearAllChartLines: () => void;
    debugChartState: () => void;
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
    // ✅ NEW: Check if chart has been pre-warmed
    const { isPrewarmed } = usePreloadedTradingView();
    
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

    // Get current wallet address
    const walletAddress = useSelector((state: RootState) => state.auth.address);

    // Get position data from Redux
    const { positions: reduxPositions } = usePerpsPositions();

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

    // ✅ NEW: Optimize loading when chart has been pre-warmed
    useEffect(() => {
        if (isPrewarmed) {
            console.log('🚀 TradingViewChart: Chart has been pre-warmed, optimizing loading experience');
            // The WebView should load faster since DNS resolution and initial page load already happened
        }
    }, [isPrewarmed]);

    // ✅ NEW: Color logic matching PerpPositionCard exactly
    const getProfitColor = useCallback((value: number): string => {
        if (isNaN(value) || value === null || value === undefined) return '#8E8E93'; // grey
        if (value > 0) return '#34C759'; // green - matches HomeScreen.tsx
        if (value < 0) return '#FF453A'; // red - matches HomeScreen.tsx  
        return '#8E8E93'; // grey
    }, []);

    // ✅ ENHANCED: Chart readiness detection (removed timeframe blocking)
    const isChartFullyReady = useCallback((): boolean => {
        const ready = isWebViewLoadedRef.current &&
            isChartReady &&
            isWidgetReady &&
            isTradingViewAPIReadyRef.current;
            // ✅ REMOVED: && !isTimeframeChanging - allows updates during timeframe changes

        return ready;
    }, [isChartReady, isWidgetReady]); // ✅ REMOVED: isTimeframeChanging dependency

    // ✅ NEW: Position retry mechanism
    const retryPendingPositions = useCallback(() => {
        if (!isChartFullyReady() || pendingPositionsRef.current.length === 0) {
            return;
        }

        const positions = pendingPositionsRef.current;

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
            } catch (error) {
                console.error('❌ TradingViewChart: Error sending pending positions on retry:', error);
                // Put positions back in pending queue for another retry
                pendingPositionsRef.current = positions;
                setHasPendingPositions(true);
            }
        }
    }, [isChartFullyReady]);

    // ✅ ENHANCED: Smart position sending with better clearing and retry logic
    const sendPositionsToChart = useCallback((positions: PositionData[], reason: string = 'update') => {
        // If chart is not fully ready, queue positions for retry
        if (!isChartFullyReady() || !webViewRef.current) {
            console.log('⏳ Chart not ready, queuing positions:', {
                positionsCount: positions.length,
                reason,
                chartReady: isChartFullyReady(),
                webViewReady: !!webViewRef.current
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
                sequenceId: Date.now(),
                // ✅ ENHANCED: Force clear when sending empty positions
                forceClear: positions.length === 0
            };

            console.log('📡 [CHART MESSAGE] Sending to web chart with detailed TP/SL analysis:', {
                type: message.type,
                positionsCount: positions.length,
                reason,
                forceClear: message.forceClear,
                
                // ✅ ENHANCED DEBUG: Show exact TP/SL data being sent
                positions: positions.map(p => ({ 
                    id: p.id, 
                    market: p.symbol,
                    entryPrice: p.entryPrice,
                    side: p.side,
                    // ✅ CRITICAL: Show raw TP/SL values with type analysis
                    stopLoss: {
                        raw: p.stopLossPrice,
                        type: typeof p.stopLossPrice,
                        isNull: p.stopLossPrice === null,
                        isUndefined: p.stopLossPrice === undefined,
                        isNumber: typeof p.stopLossPrice === 'number',
                        display: p.stopLossPrice ? `$${p.stopLossPrice.toFixed(2)}` : '--',
                        shouldShow: !!(p.stopLossPrice && p.stopLossPrice > 0)
                    },
                    takeProfit: {
                        raw: p.takeProfitPrice,
                        type: typeof p.takeProfitPrice,
                        isNull: p.takeProfitPrice === null,
                        isUndefined: p.takeProfitPrice === undefined,
                        isNumber: typeof p.takeProfitPrice === 'number',
                        display: p.takeProfitPrice ? `$${p.takeProfitPrice.toFixed(2)}` : '--',
                        shouldShow: !!(p.takeProfitPrice && p.takeProfitPrice > 0)
                    }
                })),
                
                // ✅ TIMESTAMP: For debugging data consistency
                messageTimestamp: message.timestamp,
                localTimestamp: Date.now()
            });

            webViewRef.current.postMessage(JSON.stringify(message));
            lastPositionSendAttemptRef.current = Date.now();

            console.log('✅ [CHART MESSAGE] Position data sent successfully');
            return true;
        } catch (error) {
            console.error('❌ TradingViewChart: Error sending positions to chart:', error);

            // Queue for retry on error
            pendingPositionsRef.current = positions;
            setHasPendingPositions(true);

            return false;
        }
    }, [isChartFullyReady, retryPendingPositions]);

    // 🎯 DATA SOURCE CONSISTENCY: This chart now uses the EXACT same data source as PerpPositionCard!
    // 
    // WHAT CHANGED:
    // ✅ Both chart and PerpPositionCard use the same Redux selectors
    // ✅ Both use selectCombinedTPSLForMarket() for TPSL data  
    // ✅ Both get the same optimistic updates simultaneously
    // ✅ Eliminated complex position conversion logic
    // ✅ Added enhanced chart clearing for empty positions
    // 
    // BENEFITS:
    // ✅ Perfect data consistency - no more chart/card mismatches
    // ✅ Immediate TPSL updates reflect in both places instantly
    // ✅ Simplified codebase - less complex data transformation
    // ✅ Better debugging - single source of truth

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
    // ✅ SIMPLIFIED: Use same data source as PerpPositionCard for perfect consistency
    const convertReduxPositionToPositionData = useCallback((reduxPosition: Position, combinedTPSLData: any): PositionData | null => {
        // ✅ Filter out optimistic positions to prevent duplicate lines
        if (reduxPosition.isOptimistic) {
            return null;
        }

        // ✅ Filter out closing positions to prevent persistent lines
        if ((reduxPosition as any).isClosing) {
            return null;
        }

        // ✅ SIMPLIFIED: Use same conversion as PerpPositionCard - no complex TPSL fetching
        const convertedPosition: PositionData = {
            id: `position-${reduxPosition.marketIndex}`,
            entryPrice: reduxPosition.entryPrice,
            currentPrice: reduxPosition.currentPrice,
            side: reduxPosition.direction === 'LONG' ? 'long' as const : 'short' as const,
            size: reduxPosition.baseAssetAmount,
            pnl: reduxPosition.pnlValue,
            unrealizedPnl: reduxPosition.pnlValue,
            symbol: `${reduxPosition.market}-PERP`,
            pnlPercentage: reduxPosition.pnlPercentage,
            pnlColor: getProfitColor(reduxPosition.pnlValue),
            // ✅ EXACT SAME LOGIC as PerpPositionCard lines 510, 532
            stopLossPrice: (combinedTPSLData?.stopLossPrice || reduxPosition.stopLossPrice) || null,
            takeProfitPrice: (combinedTPSLData?.takeProfitPrice || reduxPosition.takeProfitPrice) || null
        };

        return convertedPosition;
    }, [getProfitColor]);

    // ✅ ULTRA SIMPLIFIED: Remove all complex memoization that was causing constant updates
    // Just convert positions when needed, no complex dependency tracking

    // ✅ CROSS-MARKET POSITION PERSISTENCE: 
    // This component now shows ALL user positions across ALL markets on every chart
    // 
    // BEHAVIOR CHANGES:
    // ✅ Market Switch: Switching from SOL-PERP to BTC-PERP will show BOTH SOL and BTC positions
    // ✅ Timeframe Change: All positions persist when changing timeframes (1m, 5m, 1h, etc.)
    // ✅ Position Labels: Each position shows its market symbol (e.g., "SOL-PERP", "BTC-PERP")
    // ✅ TP/SL Orders: Take profit and stop loss lines persist across market switches
    // ✅ Real-time PnL: PnL updates work for all positions regardless of current chart symbol
    //
    // TESTING SCENARIOS:
    // 1. Open SOL-PERP position → Switch to BTC-PERP chart → SOL position should still be visible
    // 2. Open multiple positions → Change timeframes → All positions should persist
    // 3. Set TP/SL on one market → Switch to another market → TP/SL lines should remain
    // 4. Close position from chart → Should work regardless of current chart symbol
    // ✅ ENHANCED DATA SOURCE: Use exact same selectors as PerpPositionCard with comprehensive debugging
    const allUserPositions = React.useMemo(() => {
        if (!walletAddress) return [];
        
        return reduxPositions
            .filter(p => !p.isClosingOptimistically) // Only filter out closing positions
            .map(reduxPosition => {
                // ✅ Get combined TPSL data EXACTLY like PerpPositionCard does
                const combinedTPSLData = selectCombinedTPSLForMarket(
                    store.getState(), 
                    walletAddress, 
                    reduxPosition.marketIndex
                );
                
                return convertReduxPositionToPositionData(reduxPosition, combinedTPSLData);
            })
            .filter((position): position is PositionData => position !== null);
    }, [reduxPositions, walletAddress, convertReduxPositionToPositionData]);

    // ✅ NEW: Conversion function that includes ALL positions for removal detection
    const convertReduxPositionForRemovalDetection = useCallback((reduxPosition: Position, combinedTPSLData: any): PositionData | null => {
        // ✅ CRITICAL: Don't filter out ANY positions for removal detection
        // This ensures TP/SL executions and closing positions are tracked
        
        const convertedPosition: PositionData = {
            id: `position-${reduxPosition.marketIndex}`,
            entryPrice: reduxPosition.entryPrice,
            currentPrice: reduxPosition.currentPrice,
            side: reduxPosition.direction === 'LONG' ? 'long' as const : 'short' as const,
            size: reduxPosition.baseAssetAmount,
            pnl: reduxPosition.pnlValue,
            unrealizedPnl: reduxPosition.pnlValue,
            symbol: `${reduxPosition.market}-PERP`,
            pnlPercentage: reduxPosition.pnlPercentage,
            pnlColor: getProfitColor(reduxPosition.pnlValue),
            stopLossPrice: (combinedTPSLData?.stopLossPrice || reduxPosition.stopLossPrice) || null,
            takeProfitPrice: (combinedTPSLData?.takeProfitPrice || reduxPosition.takeProfitPrice) || null
        };

        return convertedPosition;
    }, [getProfitColor]);

    // ✅ NEW: All positions including closing ones for removal detection
    const allPositionsForRemovalDetection = React.useMemo(() => {
        if (!walletAddress) return [];
        
        return reduxPositions
            // Don't filter out ANY positions for removal detection
            .map(reduxPosition => {
                const combinedTPSLData = selectCombinedTPSLForMarket(
                    store.getState(), 
                    walletAddress, 
                    reduxPosition.marketIndex
                );
                
                return convertReduxPositionForRemovalDetection(reduxPosition, combinedTPSLData);
            })
            .filter((position): position is PositionData => position !== null);
    }, [reduxPositions, walletAddress, convertReduxPositionForRemovalDetection]);

    // ✅ NEW: Combine prop positions with Redux positions (Redux takes priority)
    const allPositions = React.useMemo(() => {
        return [...allUserPositions, ...positions];
    }, [allUserPositions, positions]);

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
        driftDatafeedRef.current = getDriftDatafeedInstance();

        return () => {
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

        return () => {
            // Clear market data from processor
            dataProcessor.clearMarketData(marketKey);
        };
    }, [symbol, marketType, dataProcessor, marketKey, onPriceChange]);

    // ✅ OPTIMISTIC TPSL CANCELLATION: Handle TP/SL cancellation from chart with immediate UI feedback
    const handleTPSLCancellation = useCallback(async (
        marketIndex: number,
        orderType: 'stopLoss' | 'takeProfit',
        cancelledPrice: number
    ) => {
        if (!walletAddress) {
            showToast('Wallet not connected', true, false);
            return;
        }

        // Find the current position to get current TP/SL prices
        const currentPosition = reduxPositions.find(p => p?.marketIndex === marketIndex);
        if (!currentPosition) {
            console.error(`Position not found for market ${marketIndex}`);
            showToast(`Position not found for market ${marketIndex}`, true, false);
            return;
        }

        // Get current combined TP/SL data
        const combinedTPSLData = selectCombinedTPSLForMarket(
            store.getState(), 
            walletAddress, 
            marketIndex
        );

        // Determine current prices (use combined data which includes optimistic updates)
        const currentStopLoss = combinedTPSLData?.stopLossPrice || currentPosition.stopLossPrice || null;
        const currentTakeProfit = combinedTPSLData?.takeProfitPrice || currentPosition.takeProfitPrice || null;

        console.log(`🎯 TPSL Cancellation initiated:`, {
            orderType,
            cancelledPrice,
            currentStopLoss,
            currentTakeProfit,
            marketIndex
        });

        // ✅ STEP 1: IMMEDIATE OPTIMISTIC UPDATE - Cancel only the specified order
        const optimisticId = `tpsl_cancel_${marketIndex}_${Date.now()}`;
        const optimisticStopLoss = orderType === 'stopLoss' ? null : currentStopLoss;
        const optimisticTakeProfit = orderType === 'takeProfit' ? null : currentTakeProfit;

        // Dispatch optimistic update immediately for instant UI feedback
        dispatch(addOptimisticTPSL({
            walletAddress,
            marketIndex,
            stopLossPrice: optimisticStopLoss || undefined,
            takeProfitPrice: optimisticTakeProfit || undefined,
            optimisticId
        }));

        console.log(`⚡ Added optimistic TPSL cancellation for immediate UI feedback:`, {
            optimisticId,
            optimisticStopLoss,
            optimisticTakeProfit,
            cancelledOrderType: orderType
        });

        try {
            // ✅ STEP 2: GET DRIFT SERVICE
            const driftService = unifiedDriftManager.isReady()
                ? await unifiedDriftManager.waitForDriftService()
                : null;

            if (!driftService) {
                throw new Error('Drift service not available');
            }

            // ✅ STEP 3: PREPARE PRECISE POSITION SIZE
            const positionSize = currentPosition.baseAssetAmountPrecise
                ? new BN(currentPosition.baseAssetAmountPrecise)
                : currentPosition.baseAssetAmount;

            console.log(`🔢 Using position size for TPSL cancellation:`, {
                hasPrecise: !!currentPosition.baseAssetAmountPrecise,
                positionSize: typeof positionSize === 'object' ? positionSize.toString() : positionSize
            });

            // ✅ STEP 4: ATOMIC API CALL - Cancel only the specified order type
            const results = await driftService.updateStopLossAndTakeProfitAtomic(
                marketIndex,
                positionSize,
                optimisticStopLoss || undefined, // Only cancel specified order
                optimisticTakeProfit || undefined, // Keep other order intact
                'market'
            );

            if (!results.success) {
                throw new Error(results.error || 'Failed to cancel order');
            }

            console.log(`✅ TPSL cancellation API call successful:`, {
                txSignature: results.txSignature,
                cancelledOrders: results.cancelledOrders,
                placedOrders: results.placedOrders,
                optimisticId
            });

            // ✅ STEP 5: CONFIRM OPTIMISTIC UPDATE
            dispatch(confirmOptimisticTPSL({
                walletAddress,
                marketIndex,
                optimisticId,
                success: true
            }));

            // ✅ STEP 6: REFRESH POSITIONS FOR ACCURATE DATA
            dispatch(fetchUserPositions({
                walletAddress,
                forceRefresh: true,
                source: 'manual'
            }));

            // ✅ STEP 7: SUCCESS NOTIFICATION
            const orderTypeText = orderType === 'stopLoss' ? 'Stop Loss' : 'Take Profit';
            showToast(
                `${orderTypeText} cancelled successfully`,
                false, // isError
                true   // isSuccess
            );

        } catch (error) {
            console.error(`❌ TPSL cancellation failed:`, error);

            // ✅ STEP 8: ROLLBACK OPTIMISTIC UPDATE ON ERROR
            dispatch(confirmOptimisticTPSL({
                walletAddress,
                marketIndex,
                optimisticId,
                success: false
            }));

            // Show error notification
            const orderTypeText = orderType === 'stopLoss' ? 'Stop Loss' : 'Take Profit';
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';

            showToast(
                `Failed to cancel ${orderTypeText}: ${errorMessage}`,
                true,  // isError
                false  // isSuccess
            );
        }
    }, [reduxPositions, dispatch, walletAddress, showToast]);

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

                    // ✅ NEW: Check for TradingView API readiness after a short delay
                    chartReadinessCheckRef.current = setTimeout(() => {
                        if (webViewRef.current) {
                            webViewRef.current.postMessage(JSON.stringify({
                                type: 'CHECK_API_READINESS',
                                payload: {},
                                timestamp: Date.now()
                            }));
                        }
                    }, 200);

                    // ✅ REMOVED: Don't send positions here - handled by dedicated effect

                    onReady?.();
                    break;

                case 'API_READY':
                    // ✅ NEW: Handle TradingView API readiness confirmation
                    isTradingViewAPIReadyRef.current = true;
                    setIsWidgetReady(true);

                    // Retry any pending positions now that API is ready
                    if (hasPendingPositions) {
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
                        isTradingViewAPIReadyRef.current = true;
                        setIsWidgetReady(true);

                        // Retry pending positions
                        if (hasPendingPositions) {
                            retryPendingPositions();
                        }
                    }
                    break;

                case 'INTERVAL_CHANGED':
                    // ✅ CRITICAL FIX: Enhanced timeframe change handling with proper web chart coordination and stale line cleanup
                    const chartFullyReady = message.payload?.chartFullyReady || false;
                    console.log('⚡ Chart timeframe changed:', {
                        interval: message.payload?.interval,
                        chartFullyReady,
                        timestamp: message.payload?.timestamp
                    });

                    // Clear any existing timeout
                    if (timeframeChangeTimeoutRef.current) {
                        clearTimeout(timeframeChangeTimeoutRef.current);
                    }

                    // ✅ ENHANCED: Clear stale position lines first to prevent multiple price labels
                    const clearStaleAndRestorePositions = () => {
                        if (webViewRef.current && isChartReady) {
                            console.log('🧹 [INTERVAL_CHANGED] Clearing stale position lines before restoration');
                            
                            // Step 1: Clear all existing position lines to prevent duplicates
                            webViewRef.current.postMessage(JSON.stringify({
                                type: 'CLEAR_ALL_LINES',
                                payload: {},
                                reason: 'timeframe_change_cleanup',
                                timestamp: Date.now(),
                                forceClear: true
                            }));
                            
                            // Step 2: Wait for cleanup then restore positions
                            setTimeout(() => {
                                if (webViewRef.current && isChartReady) {
                                    const validPositions = allUserPositions.filter((p): p is PositionData => p !== null);

                                    if (validPositions.length > 0) {
                                        console.log(`🔄 [INTERVAL_CHANGED] Restoring ${validPositions.length} position lines after timeframe change:`, {
                                            chartFullyReady,
                                            interval: message.payload?.interval,
                                            positions: validPositions.map(p => ({ 
                                                id: p.id, 
                                                market: p.symbol, 
                                                side: p.side,
                                                entryPrice: p.entryPrice,
                                                stopLoss: p.stopLossPrice,
                                                takeProfit: p.takeProfitPrice 
                                            }))
                                        });

                                        const timeframeMessage = {
                                            type: 'SET_POSITION_LINES',
                                            payload: { positions: validPositions },
                                            timestamp: Date.now(),
                                            reason: 'enhanced_timeframe_restore_clean_positions',
                                            forceUpdate: true, // Bypass throttling
                                            forceRecreate: true, // ✅ NEW: Force recreation for timeframe changes
                                            clearFirst: true, // ✅ NEW: Ensure web chart clears before creating
                                            sequenceId: Date.now() + 15000 // Highest priority
                                        };
                                        
                                        console.log('📡 [INTERVAL_CHANGED] Sending clean position restoration message to web chart:', {
                                            messageType: timeframeMessage.type,
                                            reason: timeframeMessage.reason,
                                            forceRecreate: timeframeMessage.forceRecreate,
                                            clearFirst: timeframeMessage.clearFirst,
                                            positionsCount: validPositions.length,
                                            interval: message.payload?.interval,
                                            chartFullyReady,
                                            webViewReady: !!webViewRef.current,
                                            chartReady: isChartReady
                                        });
                                        
                                        webViewRef.current.postMessage(JSON.stringify(timeframeMessage));
                                        
                                        console.log('✅ [INTERVAL_CHANGED] Clean position restoration message sent successfully');
                                    } else {
                                        console.log('🔄 No positions to restore after timeframe change');
                                    }
                                }
                            }, 150); // Wait for cleanup to complete
                        }
                    };

                    if (chartFullyReady) {
                        // Web chart is ready, clear and restore immediately
                        setTimeout(clearStaleAndRestorePositions, 50); // Small delay for safety
                    } else {
                        // Wait longer for chart to be ready
                        timeframeChangeTimeoutRef.current = setTimeout(clearStaleAndRestorePositions, 500);
                    }
                    
                    // ✅ REMOVED: Fallback can cause multiple overlapping position lines
                    // The cleanup + restore approach above should be sufficient
                    break;

                case 'SYMBOL_CHANGED':
                    // ✅ CRITICAL FIX: Add position restoration logic with debouncing to prevent duplicates
                    // When TradingView chart changes symbol, it clears all position lines
                    const symbolChangeKey = `symbol_change_${message.payload?.symbol}`;
                    const lastSymbolChange = (window as any).lastSymbolChangeTime || 0;
                    const now = Date.now();
                    
                    // ✅ DEBOUNCE: Prevent duplicate symbol change handling within 1 second
                    if (now - lastSymbolChange < 1000) {
                        console.log('🔄 [SYMBOL_CHANGED] Debouncing duplicate symbol change event');
                        break;
                    }
                    
                    (window as any).lastSymbolChangeTime = now;
                    
                    const restorePositionsAfterSymbolChange = () => {
                        if (webViewRef.current && isChartReady) {
                            const validPositions = allUserPositions.filter((p): p is PositionData => p !== null);

                            if (validPositions.length > 0) {
                                console.log(`🔄 [SYMBOL_CHANGED] Restoring ${validPositions.length} position lines after symbol change:`, {
                                    newSymbol: message.payload?.symbol,
                                    positions: validPositions.map(p => ({ 
                                        id: p.id, 
                                        market: p.symbol, 
                                        side: p.side,
                                        entryPrice: p.entryPrice,
                                        stopLoss: p.stopLossPrice,
                                        takeProfit: p.takeProfitPrice 
                                    }))
                                });

                                const positionMessage = {
                                    type: 'SET_POSITION_LINES',
                                    payload: { positions: validPositions },
                                    timestamp: Date.now(),
                                    reason: 'symbol_change_restore_all_positions',
                                    forceUpdate: true, // Bypass throttling
                                    forceRecreate: true, // ✅ NEW: Force recreation even if structure seems same
                                    sequenceId: Date.now() + 15000 // Highest priority
                                };
                                
                                console.log('📡 [SYMBOL_CHANGED] Sending position restoration message to web chart:', {
                                    messageType: positionMessage.type,
                                    reason: positionMessage.reason,
                                    forceRecreate: positionMessage.forceRecreate,
                                    positionsCount: validPositions.length,
                                    webViewReady: !!webViewRef.current,
                                    chartReady: isChartReady
                                });
                                
                                webViewRef.current.postMessage(JSON.stringify(positionMessage));
                                
                                console.log('✅ [SYMBOL_CHANGED] Position restoration message sent successfully');
                            } else {
                                console.log('🔄 [SYMBOL_CHANGED] No positions to restore after symbol change');
                            }
                        } else {
                            console.warn('❌ [SYMBOL_CHANGED] Cannot restore positions - webView or chart not ready:', {
                                hasWebView: !!webViewRef.current,
                                isChartReady
                            });
                        }
                    };

                    // ✅ TIMING: Symbol changes need time for chart to load new symbol data
                    setTimeout(restorePositionsAfterSymbolChange, 500); // Increased to 500ms for better reliability
                    
                    // ✅ FALLBACK: If web chart doesn't respond, try again with different approach
                    setTimeout(() => {
                        const validPositions = allUserPositions.filter((p): p is PositionData => p !== null);
                        if (validPositions.length > 0 && webViewRef.current && isChartReady) {
                            console.log('🔄 [SYMBOL_CHANGED] Fallback: Sending positions again in case web chart missed first message');
                            
                            webViewRef.current.postMessage(JSON.stringify({
                                type: 'SET_POSITION_LINES',
                                payload: { positions: validPositions },
                                timestamp: Date.now(),
                                reason: 'symbol_change_fallback_restore',
                                forceUpdate: true,
                                forceRecreate: true,
                                sequenceId: Date.now() + 20000 // Even higher priority
                            }));
                        }
                    }, 1000); // 1 second fallback
                    break;

                case 'ERROR':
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
                        // ✅ IMPLEMENT: Cancel take profit order and update chart immediately
                        handleTPSLCancellation(
                            parseInt(message.payload.marketIndex, 10),
                            'takeProfit',
                            message.payload.takeProfitPrice
                        );
                    }
                    break;

                case 'POSITION_LINE_CLOSE':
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


            }
        } catch (error) {
            // Silent error handling for message parsing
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

    // ✅ SIMPLIFIED: Handle prop changes without complex dependencies
    useEffect(() => {
        if (isChartReady && formattedSymbol !== currentSymbol) {
            console.log(`🔄 Chart symbol change: ${currentSymbol} → ${formattedSymbol}`);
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

    // ✅ ENHANCED: Immediate optimistic position removal with comprehensive clearing
    const removePositionImmediately = useCallback((marketIndex: number) => {
        const positionId = `position-${marketIndex}`;

        console.log('🗑️ [IMMEDIATE REMOVAL] Removing position immediately from chart:', {
            marketIndex,
            positionId,
            isChartReady,
            hasWebView: !!webViewRef.current
        });

        if (webViewRef.current && isChartReady) {
            // Step 1: Send immediate removal command
            webViewRef.current.postMessage(JSON.stringify({
                type: 'REMOVE_POSITION_LINES',
                payload: { positionId },
                reason: 'optimistic_position_close',
                timestamp: Date.now(),
                immediate: true,
                forceClear: true
            }));
            
            console.log('✅ [IMMEDIATE REMOVAL] Sent immediate removal command');
            
            // Step 2: Follow up with additional clear commands to ensure complete removal
            setTimeout(() => {
                if (webViewRef.current) {
                    console.log('🧹 [IMMEDIATE REMOVAL] Sending follow-up clear command');
                    webViewRef.current.postMessage(JSON.stringify({
                        type: 'CLEAR_ALL_LINES',
                        payload: {},
                        reason: 'follow_up_after_immediate_close',
                        timestamp: Date.now(),
                        forceClear: true
                    }));
                }
            }, 50);
        }
    }, [isChartReady]);

    // ✅ NEW: Rollback position removal on error
    const rollbackPositionRemoval = useCallback((marketIndex: number, position: PositionData) => {
        if (webViewRef.current && isChartReady && position) {
            // Re-add the position lines
            webViewRef.current.postMessage(JSON.stringify({
                type: 'ADD_POSITION_LINES',
                payload: { position },
                reason: 'rollback_position_close',
                timestamp: Date.now()
            }));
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

    // ✅ NEW: Force sync chart data with current Redux state
    const forceSyncChartData = useCallback(() => {
        console.log('🔄 [FORCE SYNC] Manually forcing chart data synchronization');
        
        if (!walletAddress) {
            console.warn('❌ [FORCE SYNC] No wallet address available');
            return;
        }
        
        // Get the freshest possible Redux state
        const currentState = store.getState();
        const freshPositions = currentState.perpsPositions.positions[walletAddress] || [];
        
        console.log('🔄 [FORCE SYNC] Fresh Redux analysis:', {
            totalPositions: freshPositions.length,
            positions: freshPositions.map(p => {
                const combinedTPSL = selectCombinedTPSLForMarket(currentState, walletAddress, p.marketIndex);
                return {
                    marketIndex: p.marketIndex,
                    market: p.market,
                    reduxSL: p.stopLossPrice,
                    reduxTP: p.takeProfitPrice,
                    combinedSL: combinedTPSL?.stopLossPrice,
                    combinedTP: combinedTPSL?.takeProfitPrice,
                    finalSL: (combinedTPSL?.stopLossPrice || p.stopLossPrice) || null,
                    finalTP: (combinedTPSL?.takeProfitPrice || p.takeProfitPrice) || null
                };
            })
        });
        
        // Force update allUserPositions by triggering a refresh
        if (webViewRef.current && isChartReady) {
            sendPositionsToChart(allUserPositions, 'manual_force_sync');
        }
    }, [walletAddress, allUserPositions, sendPositionsToChart, isChartReady]);

    // ✅ ENHANCED: Clear all chart lines with comprehensive approach
    const clearAllChartLines = useCallback(() => {
        console.log('🧹 [MANUAL CLEAR] Comprehensive chart line clearing initiated');
        
        if (webViewRef.current && isChartReady) {
            // Step 1: Send empty positions array
            console.log('🧹 [MANUAL CLEAR] Step 1: Sending empty positions array');
            sendPositionsToChart([], 'manual_clear_all');
            
            // Step 2: Send secondary clear command
            setTimeout(() => {
                if (webViewRef.current) {
                    console.log('🧹 [MANUAL CLEAR] Step 2: Sending secondary clear command');
                    webViewRef.current.postMessage(JSON.stringify({
                        type: 'CLEAR_ALL_LINES',
                        payload: {},
                        reason: 'manual_secondary_clear',
                        timestamp: Date.now(),
                        forceClear: true
                    }));
                }
            }, 50);
            
            // Step 3: Nuclear clear if needed
            setTimeout(() => {
                if (webViewRef.current) {
                    console.log('🧹 [MANUAL CLEAR] Step 3: Sending nuclear clear command');
                    webViewRef.current.postMessage(JSON.stringify({
                        type: 'NUCLEAR_CLEAR_ALL',
                        payload: {},
                        reason: 'manual_nuclear_clear',
                        timestamp: Date.now(),
                        forceClear: true
                    }));
                }
            }, 200);
        }
    }, [sendPositionsToChart, isChartReady]);

    // ✅ NEW: Debug chart state 
    const debugChartState = useCallback(() => {
        console.log('🔍 [DEBUG STATE] Current chart component state:', {
            walletAddress: walletAddress ? `${walletAddress.slice(0, 8)}...` : null,
            isChartReady,
            isChartFullyReady: isChartFullyReady(),
            reduxPositionsCount: reduxPositions.length,
            allUserPositionsCount: allUserPositions.length,
            
            // ✅ DETAILED POSITION ANALYSIS
            positionDetails: allUserPositions.map(p => ({
                id: p.id,
                market: p.symbol,
                entryPrice: p.entryPrice,
                side: p.side,
                stopLoss: {
                    value: p.stopLossPrice,
                    willShow: !!(p.stopLossPrice && p.stopLossPrice > 0),
                    display: p.stopLossPrice ? `$${p.stopLossPrice.toFixed(2)}` : '--'
                },
                takeProfit: {
                    value: p.takeProfitPrice,
                    willShow: !!(p.takeProfitPrice && p.takeProfitPrice > 0),
                    display: p.takeProfitPrice ? `$${p.takeProfitPrice.toFixed(2)}` : '--'
                }
            })),
            
            chartReadiness: {
                isWebViewLoaded: isWebViewLoadedRef.current,
                isChartReady,
                isWidgetReady,
                isTradingViewAPIReady: isTradingViewAPIReadyRef.current,
                isTimeframeChanging,
                hasPendingPositions
            }
        });
        
        // testChartAPI() can be called separately if needed
    }, [allUserPositions, isChartReady, isChartFullyReady, reduxPositions, walletAddress]);

    // ✅ REMOVED: clearAllOrderLines (not used since toolbar orders aren't implemented)

    // ✅ ENHANCED: Test chart API and force data sync functionality
    const testChartAPI = useCallback(() => {
        if (webViewRef.current && isChartReady) {
            console.log('🧪 [TEST] Testing chart API and position line functionality');
            webViewRef.current.postMessage(JSON.stringify({
                type: 'TEST_CHART_API',
                payload: {}
            }));
            
            // ✅ ENHANCED: Force data sync test
            setTimeout(() => {
                console.log('🧪 [TEST] FORCING COMPREHENSIVE DATA SYNC');
                
                // Get fresh Redux state
                const currentState = store.getState();
                const freshPositions = walletAddress ? currentState.perpsPositions.positions[walletAddress] || [] : [];
                
                console.log('🧪 [TEST] Fresh Redux data analysis:', {
                    freshPositionCount: freshPositions.length,
                    freshPositions: freshPositions.map(p => ({
                        marketIndex: p.marketIndex,
                        market: p.market,
                        reduxSL: p.stopLossPrice,
                        reduxTP: p.takeProfitPrice,
                        // Get fresh combined data
                        combinedSL: walletAddress ? selectCombinedTPSLForMarket(currentState, walletAddress, p.marketIndex)?.stopLossPrice : null,
                        combinedTP: walletAddress ? selectCombinedTPSLForMarket(currentState, walletAddress, p.marketIndex)?.takeProfitPrice : null
                    }))
                });
                
                // Force chart update with fresh data
                const testPositions = allUserPositions.filter((p): p is PositionData => p !== null);
                if (testPositions.length > 0) {
                    console.log('🧪 [TEST] FORCING chart update with current positions:', testPositions.length);
                    sendPositionsToChart(testPositions, 'manual_test_force_sync');
                } else {
                    console.log('🧪 [TEST] No positions available, sending empty array to clear chart');
                    sendPositionsToChart([], 'manual_test_clear_all');
                }
            }, 1000);
        }
    }, [isChartReady, allUserPositions, sendPositionsToChart, walletAddress]);



    // ✅ ENHANCED: Smart position sending with retry mechanism and proper readiness detection
    const debouncedSendPositions = React.useCallback(
        debounce((positions: PositionData[], reason: string = 'debounced_update') => {
            sendPositionsToChart(positions, reason);
        }, 300), // 300ms debounce to prevent rapid sends
        [sendPositionsToChart, isChartFullyReady]
    );

    // ✅ ENHANCED POSITION EFFECT: Track both count and content changes + TP/SL execution detection
    const positionCountRef = useRef(0);
    const lastPositionSignatureRef = useRef('');
    const previousPositionsRef = useRef<PositionData[]>([]);
    
    // ✅ CRITICAL FIX: Track raw Redux positions to detect TP/SL executions
    const previousRawPositionsRef = useRef<any[]>([]);
    
    React.useEffect(() => {
        const currentPositionCount = allUserPositions.length;
        const previousPositionCount = positionCountRef.current;
        const previousPositions = previousPositionsRef.current;
        
        // Create signature from position data (including TPSL)
        const currentPositionSignature = allUserPositions.map(p => 
            `${p.id}:${p.stopLossPrice || 'null'}:${p.takeProfitPrice || 'null'}`
        ).join('|');
        const previousPositionSignature = lastPositionSignatureRef.current;
        
        // ✅ CRITICAL FIX: Use comprehensive position detection including closing positions
        const previousAllPositions = previousPositionsRef.current;
        const currentAllPositionsForDetection = allPositionsForRemovalDetection;
        
        // Detect positions that were completely removed (including TP/SL executions)
        const removedPositions = previousAllPositions.filter(prevPos => 
            !currentAllPositionsForDetection.some(currentPos => currentPos.id === prevPos.id)
        );
        
        // ✅ ENHANCED: Immediately remove chart lines for any removed positions (including TP/SL executions)
        if (removedPositions.length > 0 && isChartReady && webViewRef.current) {
            console.log('🧹 [POSITION REMOVAL] Detected removed positions (including TP/SL executions):', {
                removedCount: removedPositions.length,
                removedPositions: removedPositions.map(p => ({ id: p.id, market: p.symbol, side: p.side })),
                reason: 'position_execution_or_close'
            });
            
            removedPositions.forEach(removedPos => {
                const marketIndex = parseInt(removedPos.id.replace('position-', ''), 10);
                if (!isNaN(marketIndex)) {
                    console.log(`🗑️ [POSITION REMOVAL] Removing chart lines for ${removedPos.id}`);
                    
                    // Send immediate removal command
                    webViewRef.current!.postMessage(JSON.stringify({
                        type: 'REMOVE_POSITION_LINES',
                        payload: { positionId: removedPos.id },
                        reason: 'position_removal_detected',
                        timestamp: Date.now(),
                        forceClear: true,
                        immediate: true
                    }));
                    
                    // ✅ ADDITIONAL: Send a follow-up comprehensive clear for this specific position
                    setTimeout(() => {
                        if (webViewRef.current) {
                            console.log(`🧹 [POSITION REMOVAL] Follow-up clear for ${removedPos.id}`);
                            webViewRef.current.postMessage(JSON.stringify({
                                type: 'NUCLEAR_CLEAR_POSITION',
                                payload: { positionId: removedPos.id, marketIndex },
                                reason: 'tpsl_execution_cleanup',
                                timestamp: Date.now(),
                                forceClear: true
                            }));
                        }
                    }, 100);
                }
            });
        }
        
        // Trigger on count change OR content change
        const hasCountChanged = currentPositionCount !== previousPositionCount;
        const hasContentChanged = currentPositionSignature !== previousPositionSignature;
        
        if (hasCountChanged || hasContentChanged) {
            positionCountRef.current = currentPositionCount;
            lastPositionSignatureRef.current = currentPositionSignature;
            previousPositionsRef.current = [...allUserPositions]; // Store current positions for next comparison
            
            console.log('📊 [CHART DATA CHANGE] Position data changed, updating chart with detailed analysis:', {
                previousCount: previousPositionCount,
                currentCount: currentPositionCount,
                hasCountChanged,
                hasContentChanged,
                change: currentPositionCount - previousPositionCount,
                reason: hasCountChanged 
                    ? (currentPositionCount > previousPositionCount ? 'position_added' : 'position_removed')
                    : 'tpsl_changed',
                
                // ✅ ENHANCED: Show detailed signature comparison
                signatures: {
                    previous: previousPositionSignature,
                    current: currentPositionSignature,
                    differs: currentPositionSignature !== previousPositionSignature
                },
                
                // ✅ CRITICAL: Show detailed position analysis
                positionAnalysis: allUserPositions.map(p => ({
                    id: p.id,
                    market: p.symbol,
                    entryPrice: p.entryPrice,
                    side: p.side,
                    
                    // ✅ DETAILED TP/SL ANALYSIS
                    tpsl: {
                        sl: {
                            value: p.stopLossPrice,
                            display: p.stopLossPrice ? `$${p.stopLossPrice.toFixed(2)}` : '--',
                            willShowOnChart: !!(p.stopLossPrice && p.stopLossPrice > 0),
                            type: typeof p.stopLossPrice,
                            isNull: p.stopLossPrice === null
                        },
                        tp: {
                            value: p.takeProfitPrice,
                            display: p.takeProfitPrice ? `$${p.takeProfitPrice.toFixed(2)}` : '--',
                            willShowOnChart: !!(p.takeProfitPrice && p.takeProfitPrice > 0),
                            type: typeof p.takeProfitPrice,
                            isNull: p.takeProfitPrice === null
                        }
                    }
                })),
                
                // ✅ SUMMARY: What should be visible
                expectedChartLines: {
                    totalPositions: currentPositionCount,
                    totalSLLines: allUserPositions.filter(p => p.stopLossPrice && p.stopLossPrice > 0).length,
                    totalTPLines: allUserPositions.filter(p => p.takeProfitPrice && p.takeProfitPrice > 0).length
                }
            });

            if (isChartFullyReady() && webViewRef.current) {
                if (currentPositionCount === 0) {
                    // All positions closed - comprehensive chart clearing (including TP/SL executions)
                    console.log('🧹 [CHART DATA CHANGE] All positions closed, performing comprehensive chart clearing');
                    
                    // ✅ ENHANCED: Send multiple clear commands to ensure complete removal
                    sendPositionsToChart([], 'all_positions_closed');
                    
                    // ✅ IMMEDIATE: Send nuclear clear for any positions that might have been closed via TP/SL
                    if (previousPositionCount > 0) {
                        console.log('🚨 [CHART DATA CHANGE] Position count dropped from', previousPositionCount, 'to 0 - likely TP/SL execution');
                        
                        setTimeout(() => {\n                            if (webViewRef.current) {\n                                console.log('🚨 [TP/SL EXECUTION] Sending immediate nuclear clear for TP/SL execution');\n                                webViewRef.current.postMessage(JSON.stringify({\n                                    type: 'NUCLEAR_CLEAR_ALL',\n                                    payload: {},\n                                    reason: 'tpsl_execution_comprehensive_clear',\n                                    timestamp: Date.now(),\n                                    forceClear: true\n                                }));\n                            }\n                        }, 50);\n                    }\n                    \n                    // ✅ ADDITIONAL: Send specific clear command for any persistent lines\n                    setTimeout(() => {\n                        if (webViewRef.current) {\n                            console.log('🧹 [ADDITIONAL CLEAR] Sending secondary clear command for persistent lines');\n                            webViewRef.current.postMessage(JSON.stringify({\n                                type: 'CLEAR_ALL_LINES',\n                                payload: {},\n                                reason: 'secondary_clear_after_position_close',\n                                timestamp: Date.now(),\n                                forceClear: true\n                            }));\n                        }\n                    }, 150);\n                    \n                    // ✅ NUCLEAR: Final clear command in case lines still persist\n                    setTimeout(() => {\n                        if (webViewRef.current) {\n                            console.log('🚨 [NUCLEAR CLEAR] Sending final nuclear clear command for any remaining lines');\n                            webViewRef.current.postMessage(JSON.stringify({\n                                type: 'NUCLEAR_CLEAR_ALL',\n                                payload: {},\n                                reason: 'nuclear_clear_persistent_lines',\n                                timestamp: Date.now(),\n                                forceClear: true\n                            }));\n                        }\n                    }, 500);"
                } else {
                    // Positions added or changed - update chart
                    console.log('📊 [CHART DATA CHANGE] Sending updated positions to chart');
                    sendPositionsToChart(allUserPositions, hasCountChanged ? 'position_count_changed' : 'position_content_changed');
                }
            } else {
                console.log('⏳ [CHART DATA CHANGE] Chart not ready, will retry when ready');
            }
        } else {
            // Update references even if no changes to track removals
            previousPositionsRef.current = [...allUserPositions];
        }
        
        // ✅ CRITICAL: Always update all position references for TP/SL detection
        previousRawPositionsRef.current = [...reduxPositions];
        
        // ✅ NEW: Update comprehensive position tracking for removal detection
        if (hasCountChanged || hasContentChanged || removedPositions.length > 0) {
            // Use comprehensive position list for tracking (includes closing positions)
            previousPositionsRef.current = [...currentAllPositionsForDetection];
        } else {
            // ✅ CRITICAL: Always update tracking even if no UI changes to catch TP/SL executions
            previousPositionsRef.current = [...currentAllPositionsForDetection];
        }
        
    }, [allUserPositions, allPositionsForRemovalDetection, reduxPositions, isChartFullyReady, sendPositionsToChart, isChartReady]);

    // ✅ NEW: Effect to retry pending positions when chart becomes ready
    React.useEffect(() => {
        if (isChartFullyReady() && hasPendingPositions) {
            retryPendingPositions();
        }
    }, [isChartFullyReady, hasPendingPositions, retryPendingPositions]);

    // ✅ REMOVED: TPSL changes are now handled in the main position effect above

    // ✅ CRITICAL: Only send positions when chart becomes ready for the FIRST time
    const chartReadyRef = useRef(false);
    React.useEffect(() => {
        if (isChartFullyReady() && !chartReadyRef.current) {
            chartReadyRef.current = true;
            
            console.log('📊 [CHART READY] Chart is ready, sending initial positions if any exist');

            // ✅ CRITICAL: Always send current positions when chart is ready
            // This ensures positions are visible immediately after chart loads
            const validPositions = allUserPositions;
            if (validPositions.length > 0) {
                console.log('📊 [CHART READY] Sending', validPositions.length, 'positions to chart');
                sendPositionsToChart(validPositions, 'chart_ready_initial_sync');
            } else {
                console.log('📊 [CHART READY] No positions to send');
            }
        }
    }, [isChartFullyReady]); // Only depend on chart readiness

    // ✅ DISABLED: This was also causing excessive updates
    // React.useEffect(() => {
    //     // Late arriving positions will be handled by manual triggers only
    // }, []);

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

    // ✅ ENHANCED: Handle position removal when positions change to closing state + comprehensive TP/SL cleanup
    const previousPositionStatesRef = useRef<Map<number, boolean>>(new Map());
    const previousReduxPositionCountRef = useRef(0);

    useEffect(() => {
        if (!isChartReady || !webViewRef.current) return;

        // Track which positions just changed to closing state
        const currentPositionStates = new Map<number, boolean>();
        const newlyClosingPositions: number[] = [];
        const currentReduxPositionCount = reduxPositions.length;
        const previousReduxPositionCount = previousReduxPositionCountRef.current;

        reduxPositions.forEach(pos => {
            const isClosing = (pos as any).isClosing || pos.isClosingOptimistically;
            const wasClosing = previousPositionStatesRef.current.get(pos.marketIndex) || false;

            currentPositionStates.set(pos.marketIndex, isClosing);

            // If position just changed to closing state, remove it immediately
            if (isClosing && !wasClosing) {
                newlyClosingPositions.push(pos.marketIndex);
            }
        });

        // ✅ CRITICAL FIX: Detect when Redux position count drops to zero (TP/SL execution)
        if (previousReduxPositionCount > 0 && currentReduxPositionCount === 0) {
            console.log('😨 [TP/SL EXECUTION] All positions removed from Redux - triggering comprehensive chart clear');
            
            // Send comprehensive clear for all position lines
            webViewRef.current.postMessage(JSON.stringify({
                type: 'NUCLEAR_CLEAR_ALL',
                payload: {},
                reason: 'all_positions_removed_tpsl_execution',
                timestamp: Date.now(),
                forceClear: true
            }));
            
            // Also send individual removal commands for any tracked positions
            setTimeout(() => {
                if (webViewRef.current) {
                    console.log('🧹 [TP/SL EXECUTION] Sending individual removal commands as backup');
                    
                    // Send nuclear clear for all possible position IDs based on previous Redux state
                    previousAllPositions.forEach(prevPos => {
                        const positionId = prevPos.id;
                        const marketIndex = parseInt(positionId.replace('position-', ''), 10);
                        if (!isNaN(marketIndex)) {
                            webViewRef.current!.postMessage(JSON.stringify({
                                type: 'NUCLEAR_CLEAR_POSITION',
                                payload: { positionId, marketIndex },
                                reason: 'tpsl_execution_individual_cleanup',
                                timestamp: Date.now(),
                                forceClear: true
                            }));
                        }
                    });
                }
            }, 50);
        }

        // ✅ ENHANCED: Immediate removal for newly closing positions with comprehensive clearing
        if (newlyClosingPositions.length > 0) {
            console.log('🧹 [CLOSING POSITIONS] Detected newly closing positions, removing from chart:', newlyClosingPositions);
            
            newlyClosingPositions.forEach(marketIndex => {
                const positionId = `position-${marketIndex}`;
                
                // Send immediate removal command
                webViewRef.current!.postMessage(JSON.stringify({
                    type: 'REMOVE_POSITION_LINES',
                    payload: { positionId },
                    reason: 'position_newly_closing',
                    timestamp: Date.now(),
                    forceClear: true
                }));
                
                console.log(`🗑️ [CLOSING POSITIONS] Sent removal command for position ${marketIndex}`);
            });
            
            // ✅ ENHANCED: Also send comprehensive clear if all positions are closing
            const totalClosingPositions = reduxPositions.filter(pos => 
                (pos as any).isClosing || pos.isClosingOptimistically
            ).length;
            
            if (totalClosingPositions === reduxPositions.length) {
                console.log('🧹 [CLOSING POSITIONS] All positions are closing, sending comprehensive clear');
                
                setTimeout(() => {
                    if (webViewRef.current) {
                        webViewRef.current.postMessage(JSON.stringify({
                            type: 'CLEAR_ALL_LINES',
                            payload: {},
                            reason: 'all_positions_closing',
                            timestamp: Date.now(),
                            forceClear: true
                        }));
                    }
                }, 100);
            }
        }

        // Update the references for next comparison
        previousPositionStatesRef.current = currentPositionStates;
        previousReduxPositionCountRef.current = currentReduxPositionCount;

    }, [reduxPositions, isChartReady]);

    // ✅ FIXED: Separate PnL updates from position filtering to prevent stale PnL
    const sendPnLUpdatesForAllPositions = useCallback((positions: Position[]) => {
        if (!isChartReady || !webViewRef.current) {
            return;
        }

        // ✅ FIXED: Process ALL Redux positions for PnL updates across all markets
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
                    symbol: `${reduxPosition.market}-PERP`, // Consistent formatting for cross-market display
                    pnlPercentage: reduxPosition.pnlPercentage,
                    pnlColor: getProfitColor(reduxPosition.pnlValue)
                };
                return positionData;
            });
            // ✅ REMOVED: Symbol filtering - now updates PnL for ALL positions across ALL markets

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
                }

                previousPnLRef.current[positionKey] = currentPnL;
            }
        });

    }, [isChartReady, getProfitColor]); // ✅ REMOVED: symbol dependency for cross-market PnL updates

    // ✅ DISABLED: PnL updates were also causing excessive chart updates
    // React.useEffect(() => {
    //     // PnL updates will be included automatically when positions are sent
    //     // No need for separate PnL-only updates that were interfering
    // }, []);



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
        // ✅ NEW: Manual debugging and sync methods
        forceSyncChartData,
        clearAllChartLines,
        debugChartState,
    }), [
        changeSymbol,
        changeTimeframe,
        addPositionLines,
        removePositionLines,
        testChartAPI,
        removePositionImmediately,
        rollbackPositionRemoval,
        updatePositionPnL,
        forceSyncChartData,
        clearAllChartLines,
        debugChartState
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
                        
                        console.log('🚀 [POSITION CLOSE] Initiating position close with immediate chart clearing:', {
                            marketIndex: pendingClose.marketIndex,
                            positionId: `position-${pendingClose.marketIndex}`
                        });
                        
                        // ✅ ENHANCED: Comprehensive immediate removal 
                        removePositionImmediately(pendingClose.marketIndex);
                        
                        // ✅ ADDITIONAL: Send comprehensive clear in case this was the last position
                        setTimeout(() => {
                            if (webViewRef.current) {
                                console.log('🧹 [POSITION CLOSE] Sending additional clear commands');
                                clearAllChartLines();
                            }
                        }, 100);
                        
                        const result = await onPositionClose(pendingClose.marketIndex, pendingClose.position);
                        
                        if (!result?.success) {
                            console.log('❌ [POSITION CLOSE] Position close failed, rolling back chart changes');
                            // Rollback chart changes
                            if (pendingClose.position) {
                                rollbackPositionRemoval(pendingClose.marketIndex, pendingClose.position);
                            }
                        } else {
                            console.log('✅ [POSITION CLOSE] Position close successful, refreshing positions');
                            if (walletAddress) {
                                dispatch(fetchUserPositions({ walletAddress, forceRefresh: true, source: 'manual' }));
                            }
                        }
                    } catch (err: any) {
                        console.error('❌ [POSITION CLOSE] Error during position close:', err);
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