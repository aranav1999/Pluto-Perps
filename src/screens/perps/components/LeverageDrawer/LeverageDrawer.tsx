import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    Modal,
    Animated,
    Dimensions,
    ActivityIndicator,
    TouchableWithoutFeedback,
    FlatList,
    Easing,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import ReanimatedAnimated, {
    useSharedValue,
    useAnimatedStyle,
    withSpring,
    withTiming,
    interpolate,
    Extrapolate,
    runOnJS,
} from 'react-native-reanimated';
import COLORS from '../../../../assets/colors';
import Icons from '../../../../assets/svgs';
import styles from './styles';
import { Ionicons } from '@expo/vector-icons';
import { minOrderSizePrefetchService } from '../../../../shared/services/minOrderSizePrefetchService';
import { useAppSelector } from '../../../../shared/hooks';
import { useToast } from '../../../../shared/contexts/ToastContext';
import { PRICE_PRECISION, AMM_RESERVE_PRECISION } from '@drift-labs/sdk';
// Removed SmartLiquidationService - using direct SDK calls instead

// Token image mapping - same as PerpPositionCard
const getTokenImageUrl = (tokenSymbol: string): string => {
    const tokenImages: Record<string, string> = {
        'BTC': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E/logo.png',
        'SOL': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
        'ETH': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/2FPyTwcZLUg1MDrwsyoP4D6s1tM7hAkHYRjkNb5w6Pxk/logo.png',
        'SUI': 'https://pbs.twimg.com/profile_images/1928528183466373120/4xpp6RSr_400x400.jpg',
        'WIF': 'https://dd.dexscreener.com/ds-data/tokens/solana/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm.png',
        'TAO': 'https://s2.coinmarketcap.com/static/img/coins/64x64/22974.png',
        'XRP': 'https://pbs.twimg.com/profile_images/1864533793945640960/7aJUzLpc_400x400.jpg',
        'BNB': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9gP2kCy3wA1ctvYWQk75guqXuHfrEomqydHLtcTCqiLa/logo.png',
        '1MBONK': 'https://arweave.net/hQiPZOsRZXGXBJd_82PhVdlM_hACsT_q6wqwf5cSY7I',
        'HYPE': 'https://pbs.twimg.com/profile_images/1646991609416806408/vKLEZxhh_400x400.png'
    };

    return tokenImages[tokenSymbol] || tokenImages['SOL']; // fallback to SOL
};

// Enhanced Button State Machine Types
interface ButtonState {
    id: string;
    text: string;
    duration: number;
    hapticFeedback: boolean;
    style: {
        animation: 'slide' | 'fade' | 'scale' | 'pulse';
        direction: 'up' | 'down' | 'none';
        easing: (value: number) => number;
    };
}

type ButtonStateName = 'idle' | 'confirming' | 'filling' | 'processing' | 'complete';

interface LeverageDrawerProps {
    visible: boolean;
    onClose: () => void;
    onReopen?: () => void;
    isLong: boolean;
    selectedMarketSymbol: string;
    orderAmount: number;
    onPlaceOrder: (leverage: number) => Promise<{ success: boolean; message?: string }>;
    isProcessingOrder: boolean;
    currentPrice?: number;
    marketIndex: number; // Make required instead of optional
    freeCollateral?: number;
    getMaxLeverage: (marketIndex: number) => Promise<number>; // Make required instead of optional
    selectedMarket?: any; // Add selectedMarket to access minOrderSize
    driftService?: any; // Add driftService to access perpMarketAccount
}

const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_HEIGHT = SCREEN_HEIGHT * 0.88;
const ITEM_WIDTH = 28;
const RULER_WIDTH = SCREEN_WIDTH;

const RulerTick = React.memo(({ item, index, scrollX, selectedLeverage }: { item: number; index: number; scrollX: ReanimatedAnimated.SharedValue<number>; selectedLeverage: number }) => {
    const isSelected = item === selectedLeverage;

    const animatedLineStyle = useAnimatedStyle(() => {
        // Calculate the distance of the tick from the current center of the ruler
        const position = index * ITEM_WIDTH;
        const distance = Math.abs(position - scrollX.value);

        // Define parameters for a more subtle dome effect
        const MAX_HEIGHT = 35; // Reduced from 45 for a subtler peak
        const NORMAL_HEIGHT = 25; // Default height remains the same
        const DOME_WIDTH = ITEM_WIDTH * 3; // Reduced from 6 to create a sharper, more aggressive curve

        let height = NORMAL_HEIGHT;

        if (distance < DOME_WIDTH) {
            // Use a cosine function for a smooth curve
            // progress = 0 at center, 1 at edge of dome
            const progress = distance / DOME_WIDTH;
            // domeFactor = 1 at center, 0 at edge
            const domeFactor = Math.cos(progress * (Math.PI / 2));
            // Apply the dome factor to the height
            height = NORMAL_HEIGHT + (MAX_HEIGHT - NORMAL_HEIGHT) * domeFactor;
        }

        return {
            height: withSpring(height, { damping: 20, stiffness: 120 }), // Softer spring for smoother transitions
        };
    });

    const animatedTextStyle = useAnimatedStyle(() => {
        // We recalculate the height here to determine the text's vertical position.
        // This is a common pattern in reanimated when two different components' styles
        // depend on the same animated value.
        const position = index * ITEM_WIDTH;
        const distance = Math.abs(position - scrollX.value);

        const MAX_HEIGHT = 35;
        const NORMAL_HEIGHT = 25;
        const DOME_WIDTH = ITEM_WIDTH * 3; // Reduced from 6 to create a sharper, more aggressive curve

        let height = NORMAL_HEIGHT;

        if (distance < DOME_WIDTH) {
            const progress = distance / DOME_WIDTH;
            const domeFactor = Math.cos(progress * (Math.PI / 2));
            height = NORMAL_HEIGHT + (MAX_HEIGHT - NORMAL_HEIGHT) * domeFactor;
        }

        // Adjust the 'top' position of the text based on the line's height
        const heightDifference = height - NORMAL_HEIGHT;
        const newTop = 10 - heightDifference; // Start at top: 10 and move upwards

        return {
            top: withSpring(newTop, { damping: 20, stiffness: 120 }),
        };
    });

    return (
        <View style={{ width: ITEM_WIDTH, alignItems: 'center', height: 70 }}>
            {/* Number above the line - hide if selected */}
            {!isSelected && (
                <ReanimatedAnimated.Text style={[
                    {
                        position: 'absolute',
                        color: 'rgba(255, 255, 255, 0.7)',
                        fontSize: 14,
                        fontWeight: '500',
                        textAlign: 'center',
                    },
                    animatedTextStyle,
                ]}>
                    {item === 1.1 ? '1.1' : `${item}`}
                </ReanimatedAnimated.Text>
            )}

            {/* Vertical line with animated height */}
            <ReanimatedAnimated.View style={[
                {
                    position: 'absolute',
                    bottom: 5,
                    width: 2,
                    backgroundColor: 'rgba(255, 255, 255, 0.4)',
                    borderRadius: 1,
                },
                animatedLineStyle,
            ]} />
        </View>
    );
});

// Enhanced Button Animation Hook with State Machine
const useButtonStateMachine = (isLong: boolean, isProcessingOrder: boolean) => {
    const [currentState, setCurrentState] = useState<ButtonStateName>('idle');
    const [isTransitioning, setIsTransitioning] = useState(false);
    const sequenceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const transitionTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    // Define state machine with predictable transitions
    const stateMachine = useMemo((): Record<ButtonStateName, ButtonState> => ({
        idle: {
            id: 'idle',
            text: `Place ${isLong ? 'Long' : 'Short'} Order`,
            duration: 0,
            hapticFeedback: false,
            style: {
                animation: 'fade',
                direction: 'none',
                easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
            }
        },
        confirming: {
            id: 'confirming',
            text: 'Confirming Order...',
            duration: 1800,
            hapticFeedback: true,
            style: {
                animation: 'slide',
                direction: 'up',
                easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
            }
        },
        filling: {
            id: 'filling',
            text: 'Filling Orders...',
            duration: 1600,
            hapticFeedback: true,
            style: {
                animation: 'slide',
                direction: 'up',
                easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
            }
        },
        processing: {
            id: 'processing',
            text: 'Processing Position...',
            duration: 1400,
            hapticFeedback: false,
            style: {
                animation: 'slide',
                direction: 'up',
                easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
            }
        },
        complete: {
            id: 'complete',
            text: 'Check Your Positions...',
            duration: 800,
            hapticFeedback: true,
            style: {
                animation: 'scale',
                direction: 'none',
                easing: Easing.bezier(0.68, -0.55, 0.265, 1.55)
            }
        }
    }), [isLong]);

    // State progression sequence
    const stateSequence: ButtonStateName[] = ['confirming', 'filling', 'processing', 'complete'];

    // Cleanup function
    const cleanup = useCallback(() => {
        if (sequenceTimeoutRef.current) {
            clearTimeout(sequenceTimeoutRef.current);
            sequenceTimeoutRef.current = null;
        }
        if (transitionTimeoutRef.current) {
            clearTimeout(transitionTimeoutRef.current);
            transitionTimeoutRef.current = null;
        }
    }, []);

    // Start processing sequence
    const startProcessingSequence = useCallback(() => {
        cleanup();
        setCurrentState('confirming');

        let currentIndex = 0;

        const progressToNextState = () => {
            if (currentIndex < stateSequence.length - 1) {
                currentIndex++;
                const nextState = stateSequence[currentIndex];
                const currentStateData = stateMachine[stateSequence[currentIndex - 1]];

                // Set transition flag
                setIsTransitioning(true);

                // Trigger haptic feedback if required
                if (currentStateData.hapticFeedback) {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }

                // Transition to next state
                transitionTimeoutRef.current = setTimeout(() => {
                    setCurrentState(nextState);
                    setIsTransitioning(false);
                }, 200); // Brief transition time

                // Schedule next progression
                const nextStateData = stateMachine[nextState];
                sequenceTimeoutRef.current = setTimeout(progressToNextState, nextStateData.duration);
            }
        };

        // Start the sequence after initial state duration
        const initialState = stateMachine['confirming'];
        sequenceTimeoutRef.current = setTimeout(progressToNextState, initialState.duration);
    }, [stateMachine, stateSequence, cleanup]);

    // Reset to idle state
    const resetToIdle = useCallback(() => {
        cleanup();
        setIsTransitioning(false);
        setCurrentState('idle');
    }, [cleanup]);

    // Effect to handle processing state changes
    useEffect(() => {
        if (isProcessingOrder && currentState === 'idle') {
            startProcessingSequence();
        } else if (!isProcessingOrder && currentState !== 'idle') {
            resetToIdle();
        }
    }, [isProcessingOrder, currentState, startProcessingSequence, resetToIdle]);

    // Cleanup on unmount
    useEffect(() => {
        return cleanup;
    }, [cleanup]);

    return {
        currentState,
        stateMachine,
        isTransitioning,
        getCurrentStateData: () => stateMachine[currentState],
        getNextStateData: () => {
            const currentIndex = stateSequence.indexOf(currentState);
            const nextIndex = currentIndex + 1;
            if (nextIndex < stateSequence.length) {
                return stateMachine[stateSequence[nextIndex]];
            }
            return null;
        }
    };
};

// Enhanced Animated Button Text Component
const AnimatedButtonText: React.FC<{
    currentStateData: ButtonState;
    nextStateData: ButtonState | null;
    isTransitioning: boolean;
    isOrderSizeTooSmall: boolean;
    minOrderSizeText: string | null;
}> = ({ currentStateData, nextStateData, isTransitioning, isOrderSizeTooSmall, minOrderSizeText }) => {
    // Animation values - always mounted for smooth transitions
    const currentTextOpacity = useRef(new Animated.Value(1)).current;
    const currentTextTranslateY = useRef(new Animated.Value(0)).current;
    const nextTextOpacity = useRef(new Animated.Value(0)).current;
    const nextTextTranslateY = useRef(new Animated.Value(30)).current;

    // Handle text transitions
    useEffect(() => {
        if (isTransitioning && nextStateData) {
            // Animate current text out
            const slideOut = Animated.parallel([
                Animated.timing(currentTextOpacity, {
                    toValue: 0,
                    duration: 250,
                    easing: currentStateData.style.easing,
                    useNativeDriver: true,
                }),
                Animated.timing(currentTextTranslateY, {
                    toValue: currentStateData.style.direction === 'up' ? -30 : 30,
                    duration: 250,
                    easing: currentStateData.style.easing,
                    useNativeDriver: true,
                }),
            ]);

            // Animate new text in
            const slideIn = Animated.parallel([
                Animated.timing(nextTextOpacity, {
                    toValue: 1,
                    duration: 250,
                    easing: nextStateData.style.easing,
                    useNativeDriver: true,
                }),
                Animated.timing(nextTextTranslateY, {
                    toValue: 0,
                    duration: 250,
                    easing: nextStateData.style.easing,
                    useNativeDriver: true,
                }),
            ]);

            // Execute transition
            slideOut.start(() => {
                slideIn.start(() => {
                    // Reset values for next transition
                    currentTextOpacity.setValue(1);
                    currentTextTranslateY.setValue(0);
                    nextTextOpacity.setValue(0);
                    nextTextTranslateY.setValue(30);
                });
            });
        }
    }, [isTransitioning, currentStateData, nextStateData, currentTextOpacity, currentTextTranslateY, nextTextOpacity, nextTextTranslateY]);

    // Reset animations when not transitioning
    useEffect(() => {
        if (!isTransitioning) {
            currentTextOpacity.setValue(1);
            currentTextTranslateY.setValue(0);
            nextTextOpacity.setValue(0);
            nextTextTranslateY.setValue(30);
        }
    }, [isTransitioning, currentTextOpacity, currentTextTranslateY, nextTextOpacity, nextTextTranslateY]);

    if (isOrderSizeTooSmall && minOrderSizeText) {
        return (
            <Text style={[styles.placeOrderButtonText, { fontSize: 14 }]}>
                {minOrderSizeText}
            </Text>
        );
    }

    return (
        <View style={styles.buttonTextContainer}>
            {/* Current text layer - always mounted */}
            <Animated.Text
                style={[
                    styles.placeOrderButtonText,
                    styles.animatedButtonText,
                    {
                        opacity: currentTextOpacity,
                        transform: [{ translateY: currentTextTranslateY }],
                    },
                ]}
            >
                {currentStateData.text}
            </Animated.Text>

            {/* Next text layer - always mounted, only visible during transitions */}
            <Animated.Text
                style={[
                    styles.placeOrderButtonText,
                    styles.animatedButtonText,
                    styles.nextButtonText,
                    {
                        opacity: nextTextOpacity,
                        transform: [{ translateY: nextTextTranslateY }],
                    },
                ]}
            >
                {nextStateData?.text || ''}
            </Animated.Text>
        </View>
    );
};

const LeverageDrawer: React.FC<LeverageDrawerProps> = ({
    visible,
    onClose,
    onReopen,
    isLong,
    selectedMarketSymbol,
    orderAmount,
    onPlaceOrder,
    isProcessingOrder,
    currentPrice,
    marketIndex,
    freeCollateral = 0,
    getMaxLeverage,
    selectedMarket,
    driftService,
}) => {
    const [leverage, setLeverage] = useState(1.1);
    const [stopLossPrice, setStopLossPrice] = useState<number | null>(null);
    const [takeProfitPrice, setTakeProfitPrice] = useState<number | null>(null);
    const [maxLeverage, setMaxLeverage] = useState<number>(100);
    const [minOrderSize, setMinOrderSize] = useState<number | null>(null);
    const [minOrderSizeUsd, setMinOrderSizeUsd] = useState<number | null>(null);
    const [realLiquidationPrice, setRealLiquidationPrice] = useState<number | null>(null);
    const [hasExistingPosition, setHasExistingPosition] = useState(false);
    const [isLoadingLiquidationPrice, setIsLoadingLiquidationPrice] = useState(false);

    // Simplified liquidation price state
    const [liquidationPrice, setLiquidationPrice] = useState<number | null>(null);
    const [liquidationDisplayText, setLiquidationDisplayText] = useState<string>('$0.00');

    // Get wallet address from Redux
    const walletAddress = useAppSelector((state) => state.auth.address);

    // Add toast functionality
    const { showToast } = useToast();

    // Enhanced button state management
    const buttonStateMachine = useButtonStateMachine(isLong, isProcessingOrder);

    const translateY = useRef(new Animated.Value(DRAWER_HEIGHT)).current;
    const backdropOpacity = useRef(new Animated.Value(0)).current;
    const navigation = useNavigation();
    const flatListRef = useRef<FlatList>(null);

    // Enhanced button animation with state machine
    const buttonScale = useRef(new Animated.Value(1)).current;

    // Swipe-down gesture handler
    const dragY = useRef(new Animated.Value(0)).current;
    const DRAG_THRESHOLD = 100; // Distance to drag before closing
    const previousLeverage = useRef(1.1);

    const leverageValues = React.useMemo(() => {
        // Ensure maxLeverage is at least 1.1
        const validMaxLeverage = Math.max(1.1, maxLeverage);

        // Create array from 1.1 to validMaxLeverage
        const values = [1.1];

        // Add integer values from 2 to floor(validMaxLeverage)
        const maxLeverageInt = Math.floor(validMaxLeverage);
        for (let i = 2; i <= maxLeverageInt; i++) {
            values.push(i);
        }

        // If maxLeverage is not an integer and greater than the last integer, add it
        const roundedMaxLeverage = Number(validMaxLeverage.toFixed(1));
        if (validMaxLeverage !== maxLeverageInt && validMaxLeverage > maxLeverageInt && !values.includes(roundedMaxLeverage)) {
            values.push(roundedMaxLeverage);
        }

        // Remove duplicates and sort (safety measure)
        const uniqueValues = [...new Set(values)].sort((a, b) => a - b);

        return uniqueValues;
    }, [maxLeverage]);

    const scrollX = useSharedValue(0);

    // Fast max leverage fetching from cache
    useEffect(() => {
        if (!visible || marketIndex === undefined || !getMaxLeverage) {
            return;
        }

        const fetchMaxLeverage = async () => {
            console.log(`📊 LeverageDrawer: Fetching max leverage for market ${marketIndex} from cache...`);

            try {
                const fetchedMaxLeverage = await getMaxLeverage(marketIndex);
                if (fetchedMaxLeverage && fetchedMaxLeverage > 0) {
                    console.log(`✅ LeverageDrawer: Got max leverage: ${fetchedMaxLeverage}x for market ${marketIndex}`);
                    setMaxLeverage(fetchedMaxLeverage);
                } else {
                    console.warn(`⚠️ Invalid max leverage value: ${fetchedMaxLeverage}, using fallback`);
                    setMaxLeverage(100); // Fallback to default
                }
            } catch (error) {
                console.error(`❌ LeverageDrawer: Error fetching max leverage:`, error);
                setMaxLeverage(100); // Fallback to default
            }
        };

        fetchMaxLeverage();
    }, [visible, marketIndex, getMaxLeverage]);

    // Reset and constrain leverage when maxLeverage changes
    useEffect(() => {
        if (maxLeverage > 0) {
            // If current leverage exceeds new max leverage, reset to 1.1
            if (leverage > maxLeverage) {
                console.log(`📊 LeverageDrawer: Current leverage ${leverage}x exceeds new max ${maxLeverage}x, resetting to 1.1x`);
                setLeverage(1.1);
                previousLeverage.current = 1.1;

                // Reset slider position
                const resetIndex = leverageValues.findIndex(v => v === 1.1);
                if (resetIndex !== -1 && flatListRef.current) {
                    const resetOffset = resetIndex * ITEM_WIDTH;
                    scrollX.value = resetOffset;
                    setTimeout(() => {
                        flatListRef.current?.scrollToOffset({ offset: resetOffset, animated: true });
                    }, 100);
                }
            }
        }
    }, [maxLeverage, leverageValues, scrollX]);

    // Fast min order size fetching from cache
    useEffect(() => {
        if (!visible || !walletAddress || marketIndex === undefined) {
            console.log(`🔍 MinOrderSize: Clearing values - missing dependencies`);
            setMinOrderSize(null);
            setMinOrderSizeUsd(null);
            return;
        }

        const fetchMinOrderSize = async () => {
            console.log(`📊 LeverageDrawer: Fetching min order size for market ${marketIndex} from cache...`);

            try {
                const result = await minOrderSizePrefetchService.getMinOrderSize(
                    walletAddress,
                    marketIndex,
                    selectedMarket,
                    currentPrice
                );

                if (result) {
                    console.log(`✅ LeverageDrawer: Got min order size for ${selectedMarketSymbol}: ${result.minOrderSize} units ($${result.minOrderSizeUsd.toFixed(2)})`);
                    setMinOrderSize(result.minOrderSize);
                    setMinOrderSizeUsd(result.minOrderSizeUsd);
                } else {
                    console.warn(`⚠️ No min order size data available for ${selectedMarketSymbol}`);
                    setMinOrderSize(null);
                    setMinOrderSizeUsd(null);
                }
            } catch (error) {
                console.error(`❌ LeverageDrawer: Error fetching min order size:`, error);
                setMinOrderSize(null);
                setMinOrderSizeUsd(null);
            }
        };

        fetchMinOrderSize();
    }, [visible, walletAddress, marketIndex, selectedMarket, currentPrice, selectedMarketSymbol]);

    // Proper liquidation price calculation using Drift SDK
    useEffect(() => {
        const calculateLiquidationPrice = async () => {
            if (!visible || marketIndex === undefined) {
                return;
            }

            console.log('🎯 LeverageDrawer: Calculating liquidation price with Drift SDK', {
                leverage,
                marketIndex,
                isLong,
                orderAmount
            });

            try {
                // Get fresh current price from drift service
                let price = currentPrice;
                if (driftService && driftService.getDriftClient()) {
                    try {
                        const oracleData = driftService.getDriftClient().getOracleDataForPerpMarket(marketIndex);
                        if (oracleData?.price) {
                            price = oracleData.price.toNumber() / 1e6; // Convert from price precision
                            console.log('📊 Using fresh oracle price:', price);
                        }
                    } catch (error) {
                        console.warn('⚠️ Could not get fresh oracle price, using currentPrice');
                    }
                }
                
                // Fallback to prop or default
                if (!price || price <= 0) {
                    price = currentPrice || 154.54;
                    console.log('📊 Using fallback price:', price);
                }

                let calculatedLiquidationPrice: number | null = null;

                // Check if user has existing position first
                let hasPosition = false;
                if (driftService && await driftService.getUser().exists()) {
                    const position = await driftService.getPerpPosition(marketIndex);
                    hasPosition = position && !position.baseAssetAmount.isZero();
                    setHasExistingPosition(hasPosition);

                    if (hasPosition) {
                        // For existing positions, use actual liquidation price from position
                        try {
                            calculatedLiquidationPrice = await driftService.getLiquidationPrice(marketIndex);
                            console.log('📊 Existing position liquidation price from SDK:', calculatedLiquidationPrice);
                        } catch (error) {
                            console.warn('⚠️ SDK error for existing position:', error);
                            calculatedLiquidationPrice = null;
                        }
                    } else {
                        // For new positions, estimate liquidation price
                        try {
                            // orderAmount is in USDC (quote asset), so it's the collateral amount
                            // notionalValue = collateral * leverage
                            const notionalValue = orderAmount * leverage;
                            // baseAssetAmount = notional value in USD / price per unit
                            const baseAssetAmount = notionalValue / price;
                            const baseAssetAmountChange = isLong ? baseAssetAmount : -baseAssetAmount;

                            console.log('🔍 Liquidation calculation params (CORRECTED):', {
                                orderAmount: `${orderAmount} USDC (collateral)`,
                                leverage: `${leverage}x`,
                                price: `$${price}`,
                                notionalValue: `$${notionalValue} (collateral * leverage)`,
                                baseAssetAmount: `${baseAssetAmount} units`,
                                baseAssetAmountChange: `${baseAssetAmountChange} (${isLong ? 'positive for long' : 'negative for short'})`,
                                isLong
                            });

                            calculatedLiquidationPrice = await driftService.getEstimatedLiquidationPriceForNewPosition(
                                marketIndex,
                                baseAssetAmountChange,
                                price
                            );
                            console.log('📊 New position estimated liquidation price from SDK:', calculatedLiquidationPrice);
                        } catch (error) {
                            console.warn('⚠️ SDK error for new position estimation:', error);
                            calculatedLiquidationPrice = null;
                        }
                    }
                }

                // If we got a valid liquidation price from SDK, validate and use it
                if (calculatedLiquidationPrice && calculatedLiquidationPrice > 0 && isFinite(calculatedLiquidationPrice)) {
                    // Validate that the liquidation price makes sense for the position direction
                    const isValidForLong = isLong && calculatedLiquidationPrice < price;
                    const isValidForShort = !isLong && calculatedLiquidationPrice > price;
                    
                    // Additional validation: liquidation price should be reasonable distance from current price
                    const priceDistance = Math.abs(calculatedLiquidationPrice - price) / price;
                    const isReasonableDistance = priceDistance >= 0.005; // At least 0.5% away from current price
                    
                    if ((isValidForLong || isValidForShort) && isReasonableDistance) {
                        setLiquidationPrice(calculatedLiquidationPrice);
                        setLiquidationDisplayText(`$${calculatedLiquidationPrice.toFixed(2)}`);
                        setRealLiquidationPrice(calculatedLiquidationPrice);
                        console.log('✅ Using validated SDK liquidation price:', {
                            sdkPrice: calculatedLiquidationPrice,
                            currentPrice: price,
                            isLong,
                            priceDistance: `${(priceDistance * 100).toFixed(2)}%`
                        });
                    } else {
                        // SDK price doesn't make sense, use mathematical fallback based on leverage
                        let fallbackPrice;
                        if (leverage <= 5) {
                            // Low leverage: 5% buffer
                            fallbackPrice = isLong ? price * 0.95 : price * 1.05;
                        } else if (leverage <= 20) {
                            // Medium leverage: 2% buffer  
                            fallbackPrice = isLong ? price * 0.98 : price * 1.02;
                        } else {
                            // High leverage: 1% buffer (very close to current price)
                            fallbackPrice = isLong ? price * 0.99 : price * 1.01;
                        }
                        
                        setLiquidationPrice(fallbackPrice);
                        setLiquidationDisplayText(`$${fallbackPrice.toFixed(2)}`);
                        setRealLiquidationPrice(fallbackPrice);
                        console.warn('⚠️ SDK price invalid, using leverage-based fallback:', {
                            sdkPrice: calculatedLiquidationPrice,
                            fallbackPrice,
                            isLong,
                            currentPrice: price,
                            leverage,
                            reason: !isReasonableDistance ? 'too close to current price' : 'wrong direction'
                        });
                    }
                } else {
                    // Use leverage-based fallback when SDK fails
                    let fallbackPrice;
                    if (leverage <= 5) {
                        fallbackPrice = isLong ? price * 0.95 : price * 1.05;
                    } else if (leverage <= 20) {
                        fallbackPrice = isLong ? price * 0.98 : price * 1.02;
                    } else {
                        fallbackPrice = isLong ? price * 0.99 : price * 1.01;
                    }
                    
                    setLiquidationPrice(fallbackPrice);
                    setLiquidationDisplayText(`$${fallbackPrice.toFixed(2)}`);
                    setRealLiquidationPrice(fallbackPrice);
                    console.log('📊 Using leverage-based fallback liquidation price:', {
                        fallbackPrice,
                        leverage,
                        isLong,
                        currentPrice: price
                    });
                }

                setIsLoadingLiquidationPrice(false);

            } catch (error) {
                console.error('❌ LeverageDrawer: Error calculating liquidation price:', error);

                // Ultimate fallback: use fresh price with leverage-based buffer
                let fallbackPrice;
                try {
                    // Try to get fresh price even in error case
                    let errorPrice = currentPrice;
                    if (driftService && driftService.getDriftClient()) {
                        const oracleData = driftService.getDriftClient().getOracleDataForPerpMarket(marketIndex);
                        if (oracleData?.price) {
                            errorPrice = oracleData.price.toNumber() / 1e6;
                        }
                    }
                    errorPrice = errorPrice || currentPrice || 154.54;
                    
                    // Use leverage-based buffer
                    if (leverage <= 5) {
                        fallbackPrice = isLong ? errorPrice * 0.95 : errorPrice * 1.05;
                    } else if (leverage <= 20) {
                        fallbackPrice = isLong ? errorPrice * 0.98 : errorPrice * 1.02;
                    } else {
                        fallbackPrice = isLong ? errorPrice * 0.99 : errorPrice * 1.01;
                    }
                } catch (priceError) {
                    const defaultPrice = currentPrice || 154.54;
                    if (leverage <= 5) {
                        fallbackPrice = isLong ? defaultPrice * 0.95 : defaultPrice * 1.05;
                    } else if (leverage <= 20) {
                        fallbackPrice = isLong ? defaultPrice * 0.98 : defaultPrice * 1.02;
                    } else {
                        fallbackPrice = isLong ? defaultPrice * 0.99 : defaultPrice * 1.01;
                    }
                }
                
                setLiquidationPrice(fallbackPrice);
                setLiquidationDisplayText(`$${fallbackPrice.toFixed(2)}`);
                setRealLiquidationPrice(fallbackPrice);
                setIsLoadingLiquidationPrice(false);
                console.log('❌ Error fallback liquidation price (current price +/- 2%):', fallbackPrice);
            }
        };

        calculateLiquidationPrice();
    }, [driftService, marketIndex, leverage, orderAmount, isLong, currentPrice, visible]);

    useEffect(() => {
        const initialIndex = leverageValues.findIndex(v => v === 1.1);
        if (initialIndex !== -1 && flatListRef.current) {
            const initialOffset = initialIndex * ITEM_WIDTH;
            scrollX.value = initialOffset;
            // Use a longer timeout to ensure FlatList is fully mounted
            setTimeout(() => {
                flatListRef.current?.scrollToOffset({ offset: initialOffset, animated: false });
            }, 100);
        }
    }, [leverageValues, scrollX]);

    // Enhanced button pulse animation for state transitions
    const animateButtonPulse = React.useCallback(() => {
        // Subtle button pulse on state transitions
        const buttonPulse = Animated.sequence([
            Animated.timing(buttonScale, {
                toValue: 0.98,
                duration: 150,
                easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
                useNativeDriver: true,
            }),
            Animated.timing(buttonScale, {
                toValue: 1,
                duration: 150,
                easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
                useNativeDriver: true,
            }),
        ]);

        buttonPulse.start();
    }, [buttonScale]);

    // Enhanced pulse animation when transitioning states
    useEffect(() => {
        if (buttonStateMachine.isTransitioning) {
            animateButtonPulse();
        }
    }, [buttonStateMachine.isTransitioning, animateButtonPulse]);

    // Reset leverage to 1.1 when drawer opens
    useEffect(() => {
        if (visible) {
            console.log('📊 LeverageDrawer: Resetting leverage to 1.1x on drawer open');
            setLeverage(1.1);
            previousLeverage.current = 1.1; // Reset previous leverage tracking
            const resetIndex = leverageValues.findIndex(v => v === 1.1);
            if (resetIndex !== -1 && flatListRef.current) {
                const resetOffset = resetIndex * ITEM_WIDTH;
                scrollX.value = resetOffset;
                // Reset the slider position to leverage 1.1
                setTimeout(() => {
                    flatListRef.current?.scrollToOffset({ offset: resetOffset, animated: false });
                }, 100);
            }
        }
    }, [visible, leverageValues, scrollX]);

    const handleScroll = (event: any) => {
        const offsetX = event.nativeEvent.contentOffset.x;
        scrollX.value = offsetX;

        // Calculate which leverage value is in the center
        const centerIndex = Math.round(offsetX / ITEM_WIDTH);
        // Ensure index is within bounds of leverageValues array
        const clampedIndex = Math.min(leverageValues.length - 1, Math.max(0, centerIndex));
        const centerLeverage = leverageValues[clampedIndex];

        if (centerLeverage && centerLeverage !== leverage) {
            // Additional constraint to ensure leverage doesn't exceed maxLeverage
            const constrainedLeverage = Math.min(centerLeverage, maxLeverage);
            setLeverage(constrainedLeverage);

            // Trigger subtle haptic feedback when leverage changes
            if (constrainedLeverage !== previousLeverage.current) {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                previousLeverage.current = constrainedLeverage;
            }
        }
    };

    const handleMomentumScrollEnd = (event: any) => {
        const offsetX = event.nativeEvent.contentOffset.x;
        const newIndex = Math.round(offsetX / ITEM_WIDTH);
        // Ensure index is within bounds of leverageValues array
        const clampedIndex = Math.min(leverageValues.length - 1, Math.max(0, newIndex));
        const newLeverage = leverageValues[clampedIndex];

        if (newLeverage) {
            // Additional constraint to ensure leverage doesn't exceed maxLeverage
            const constrainedLeverage = Math.min(newLeverage, maxLeverage);
            setLeverage(constrainedLeverage);

            // Trigger subtle haptic feedback when leverage changes on momentum end
            if (constrainedLeverage !== previousLeverage.current) {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                previousLeverage.current = constrainedLeverage;
            }
        }

        // Ensure we snap to the correct position within bounds
        if (flatListRef.current) {
            const correctOffset = clampedIndex * ITEM_WIDTH;
            flatListRef.current.scrollToOffset({ offset: correctOffset, animated: true });
        }
    };

    // Swipe-down gesture handlers
    const onGestureEvent = (event: any) => {
        const { translationY } = event.nativeEvent;
        // Only allow downward dragging (positive values)
        if (translationY > 0) {
            dragY.setValue(translationY);
        }
    };

    const onHandlerStateChange = (event: any) => {
        if (event.nativeEvent.oldState === State.ACTIVE) {
            const { translationY, velocityY } = event.nativeEvent;

            // If dragged down enough or has sufficient velocity, close the drawer
            if (translationY > DRAG_THRESHOLD || velocityY > 1000) {
                handleCloseDrawer();
            } else {
                // Snap back to original position
                Animated.spring(dragY, {
                    toValue: 0,
                    tension: 100,
                    friction: 8,
                    useNativeDriver: true,
                }).start();
            }
        }
    };

    const handleCloseDrawer = () => {
        // Reset drag position and close drawer
        dragY.setValue(0);
        onClose();
    };

    // Calculate leverage color based on value
    const getLeverageColor = (leverageValue: number) => {
        // Normalize leverage to 0-1 range (1.1 to 100)
        const normalizedLeverage = Math.min(Math.max((leverageValue - 1.1) / (100 - 1.1), 0), 1);

        if (normalizedLeverage <= 0.33) {
            // White to Yellow (0-33%)
            const progress = normalizedLeverage / 0.33;
            const red = 255;
            const green = 255;
            const blue = Math.round(255 * (1 - progress));
            return `rgb(${red}, ${green}, ${blue})`;
        } else if (normalizedLeverage <= 0.66) {
            // Yellow to Orange (33-66%)
            const progress = (normalizedLeverage - 0.33) / 0.33;
            const red = 255;
            const green = Math.round(255 * (1 - progress * 0.35)); // Slightly reduce green
            const blue = 0;
            return `rgb(${red}, ${green}, ${blue})`;
        } else {
            // Orange to Red (66-100%)
            const progress = (normalizedLeverage - 0.66) / 0.34;
            const red = 255;
            const green = Math.round(165 * (1 - progress)); // Orange green (165) to 0
            const blue = 0;
            return `rgb(${red}, ${green}, ${blue})`;
        }
    };

    // Calculate order details
    const price = currentPrice || 154.54; // Use current price from chart or recent fallback

    // Position size is the total notional value (order amount * leverage)
    const positionSize = orderAmount * leverage;

    // Base asset amount is how much of the underlying asset we're trading
    // This should be calculated from the position size, not the order amount
    const baseAssetAmount = positionSize / price;

    // Simple liquidation price display
    const getDisplayLiquidationPrice = () => {
        if (liquidationPrice !== null && liquidationPrice > 0) {
            return liquidationPrice.toFixed(2);
        }

        // Simple fallback: current price +/- 2% based on position direction
        const price = currentPrice || 154.54;
        const fallbackPrice = isLong ? price * 0.98 : price * 1.02;
        return fallbackPrice.toFixed(2);
    };

    const displayLiquidationPrice = getDisplayLiquidationPrice();

    // Minimum order size validation
    const isOrderSizeTooSmall = minOrderSizeUsd !== null && positionSize < minOrderSizeUsd;

    // Format minOrderSize for display (handle small decimals properly)
    const formatMinOrderSize = (value: number): string => {
        if (value >= 1) {
            return value.toString(); // For values like 1 HYPE
        } else if (value >= 0.001) {
            return value.toFixed(3); // For values like 0.010 SOL
        } else {
            return value.toFixed(6); // For very small values like 0.000100 BTC
        }
    };

    const minOrderSizeText = minOrderSize !== null
        ? `Order size must be at least ${formatMinOrderSize(minOrderSize)} ${selectedMarketSymbol}`
        : null;

    // Animate drawer
    useEffect(() => {
        if (visible) {
            Animated.parallel([
                Animated.timing(translateY, {
                    toValue: 0,
                    duration: 300,
                    useNativeDriver: true,
                }),
                Animated.timing(backdropOpacity, {
                    toValue: 1,
                    duration: 300,
                    useNativeDriver: true,
                }),
            ]).start();
        } else {
            Animated.parallel([
                Animated.timing(translateY, {
                    toValue: DRAWER_HEIGHT,
                    duration: 300,
                    useNativeDriver: true,
                }),
                Animated.timing(backdropOpacity, {
                    toValue: 0,
                    duration: 300,
                    useNativeDriver: true,
                }),
            ]).start();
        }
    }, [visible, translateY, backdropOpacity]);

    // Navigation handlers
    const handlePricesSet = (newStopLoss: number | null, newTakeProfit: number | null) => {
        console.log('Prices set from StopLossScreen:', { newStopLoss, newTakeProfit });
        setStopLossPrice(newStopLoss);
        setTakeProfitPrice(newTakeProfit);

        // Reopen the drawer after setting prices
        if (onReopen) {
            setTimeout(() => {
                onReopen();
            }, 100);
        }
    };

    const handleEditStopLoss = () => {
        console.log('handleEditStopLoss called with:', {
            marketIndex,
            currentPrice,
            orderAmount,
            isLong,
            selectedMarketSymbol,
            stopLossPrice,
            takeProfitPrice
        });

        if (marketIndex === undefined || marketIndex === null) {
            console.warn('Missing marketIndex for navigation:', { marketIndex });
            return;
        }

        // Use fallback price if currentPrice is not available yet
        const priceToUse = currentPrice || 200; // Fallback to a reasonable default
        console.log('Using price for navigation:', { originalPrice: currentPrice, priceToUse });

        try {
            console.log('Attempting to navigate to StopLossScreen...');

            // Close the drawer before navigation
            onClose();

            (navigation as any).navigate('StopLossScreen', {
                marketIndex,
                currentPrice: priceToUse,
                positionSize: orderAmount,
                isLong,
                symbol: selectedMarketSymbol,
                existingStopLoss: stopLossPrice,
                existingTakeProfit: takeProfitPrice,
                onPricesSet: handlePricesSet,
                isFromLeverageDrawer: true,
            });
            console.log('Navigation call completed successfully');
        } catch (error) {
            console.error('Navigation error:', error);
        }
    };

    const handleEditTakeProfit = () => {
        console.log('handleEditTakeProfit called with:', {
            marketIndex,
            currentPrice,
            orderAmount,
            isLong,
            selectedMarketSymbol,
            stopLossPrice,
            takeProfitPrice
        });

        if (marketIndex === undefined || marketIndex === null) {
            console.warn('Missing marketIndex for navigation:', { marketIndex });
            return;
        }

        // Use fallback price if currentPrice is not available yet
        const priceToUse = currentPrice || 200; // Fallback to a reasonable default
        console.log('Using price for navigation:', { originalPrice: currentPrice, priceToUse });

        try {
            console.log('Attempting to navigate to StopLossScreen...');

            // Close the drawer before navigation
            onClose();

            (navigation as any).navigate('StopLossScreen', {
                marketIndex,
                currentPrice: priceToUse,
                positionSize: orderAmount,
                isLong,
                symbol: selectedMarketSymbol,
                existingStopLoss: stopLossPrice,
                existingTakeProfit: takeProfitPrice,
                onPricesSet: handlePricesSet,
                isFromLeverageDrawer: true,
            });
            console.log('Navigation call completed successfully');
        } catch (error) {
            console.error('Navigation error:', error);
        }
    };

    const renderLeverageSlider = () => {
        return (
            <View style={styles.leverageSliderContainer}>
                <Text style={styles.leverageTitle}>Leverage</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 10, position: 'relative' }}>
                    <Text style={[
                        styles.leverageValue,
                        {
                            color: getLeverageColor(leverage)
                        }
                    ]}>
                        {leverage === 1.1 ? '1.1x' : `${leverage}x`}
                    </Text>
                    {/* <Text style={{
                        fontSize: 16,
                        color: 'rgba(255, 255, 255, 0.6)',
                        position: 'absolute',
                        right: 90,
                        lineHeight: 20,
                    }}>
                        / {maxLeverage.toFixed(1)}x
                    </Text> */}
                </View>
                <View style={[styles.rulerContainer, { marginBottom: 10 }]}>
                    <FlatList
                        ref={flatListRef}
                        data={leverageValues}
                        renderItem={({ item, index }) => <RulerTick item={item} index={index} scrollX={scrollX} selectedLeverage={leverage} />}
                        keyExtractor={(item, index) => `tick-${item}-${index}`}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        onScroll={handleScroll}
                        onMomentumScrollEnd={handleMomentumScrollEnd}
                        scrollEventThrottle={16}
                        decelerationRate="normal"
                        contentContainerStyle={{
                            paddingHorizontal: (RULER_WIDTH / 2) - ITEM_WIDTH,
                        }}
                        removeClippedSubviews={false}
                        maxToRenderPerBatch={50}
                        windowSize={10}
                        bounces={false}
                        snapToInterval={ITEM_WIDTH}
                        snapToAlignment="center"
                        scrollEnabled={true}
                        getItemLayout={(data, index) => ({
                            length: ITEM_WIDTH,
                            offset: ITEM_WIDTH * index,
                            index,
                        })}
                        overScrollMode="never"
                        // Additional props to prevent scrolling beyond content
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    />
                    {/* Fixed center indicator line */}
                    <View
                        style={[
                            styles.centerMarker,
                            {
                                backgroundColor: isLong ? '#34C759' : '#FF3B30',
                                position: 'absolute',
                                left: (RULER_WIDTH / 2) - (ITEM_WIDTH / 2) - 1, // Perfectly align with ruler tick to the left
                                bottom: 13,
                                width: 2,
                                height: 70,
                                borderRadius: 1,
                            }
                        ]}
                        pointerEvents="none"
                    />
                </View>
            </View>
        );
    };

    const handlePlaceOrder = async () => {
        console.log('🟢 LeverageDrawer: Starting order placement with leverage:', leverage);
        console.log('🟢 LeverageDrawer: isProcessingOrder at start:', isProcessingOrder);

        // Safety check: Prevent orders below minimum size
        if (isOrderSizeTooSmall) {
            console.log('❌ LeverageDrawer: Order blocked - position size below minimum');
            console.log(`❌ Position: $${positionSize.toFixed(2)}, Min Required: $${minOrderSizeUsd?.toFixed(2)}`);
            return;
        }

        // Safety check: Prevent processing if already processing
        if (isProcessingOrder) {
            console.log('❌ LeverageDrawer: Order blocked - already processing');
            return;
        }

        // Safety check: Validate sufficient collateral
        if (freeCollateral && orderAmount > freeCollateral) {
            console.log('❌ LeverageDrawer: Order blocked - insufficient collateral');
            console.log(`❌ Order Amount: $${orderAmount.toFixed(2)}, Free Collateral: $${freeCollateral.toFixed(2)}`);

            // Throw user-friendly error message that will be caught by outer try-catch
            const errorMessage = `Insufficient funds. You need $${orderAmount.toFixed(2)} but only have $${freeCollateral.toFixed(2)} available. Try reducing your order amount or depositing more funds.`;
            throw new Error(errorMessage);
        }

        try {
            console.log('🟢 LeverageDrawer: Calling onPlaceOrder...');
            const result = await onPlaceOrder(leverage);
            console.log('🟢 LeverageDrawer: Order placement result:', result);
            console.log('🟢 LeverageDrawer: isProcessingOrder after result:', isProcessingOrder);

            if (result.success) {
                console.log('🟢 LeverageDrawer: Order successful, closing drawer first then showing toast');

                // Close drawer immediately
                onClose();

                // Show success toast with order details and market logo after drawer closes to avoid conflicts
                setTimeout(() => {
                    // Try to get price from currentPrice or selectedMarket as fallback
                    const marketPrice = currentPrice || selectedMarket?.price || selectedMarket?.last_price;
                    console.log('🔍 Toast price debug:', {
                        currentPrice,
                        selectedMarketPrice: selectedMarket?.price,
                        selectedMarketLastPrice: selectedMarket?.last_price,
                        finalMarketPrice: marketPrice
                    });

                    // Create the desired message format: "SOL-Perp Long Order Placed" or "SOL-Perp Short Order Placed"
                    const orderMessage = `${selectedMarketSymbol}-Perp ${isLong ? 'Long' : 'Short'} Order Placed`;
                    const tokenImageUri = getTokenImageUrl(selectedMarketSymbol);
                    showToast(orderMessage, false, true, tokenImageUri);
                }, 300); // 300ms delay to ensure drawer closing animation completes

                // ✅ Navigation is now handled by parent PerpsScreen via scrollToPositionsWithFeedback
                // The optimistic position will be visible immediately and the screen will auto-scroll
                console.log('🟢 LeverageDrawer: Order successful, parent will handle navigation');
            } else {
                console.log('🟢 LeverageDrawer: Order failed, keeping drawer open');
                // Keep drawer open on failure so user can retry
            }
        } catch (error) {
            console.error('🟢 LeverageDrawer: Order placement error:', error);
            console.log('🟢 LeverageDrawer: isProcessingOrder after error:', isProcessingOrder);
            // Keep drawer open on error so user can retry
        }
    };

    if (!visible) return null;

    return (
        <Modal
            transparent
            visible={visible}
            onRequestClose={onClose}
            animationType="none"
        >
            {/* Remove CustomToast component - no longer needed */}

            {/* Backdrop */}
            <TouchableWithoutFeedback onPress={onClose}>
                <Animated.View
                    style={[
                        styles.backdrop,
                        { opacity: backdropOpacity },
                    ]}
                />
            </TouchableWithoutFeedback>

            {/* Drawer */}
            <PanGestureHandler
                onGestureEvent={onGestureEvent}
                onHandlerStateChange={onHandlerStateChange}
                activeOffsetY={10}
                failOffsetX={[-10, 10]}
            >
                <Animated.View
                    style={[
                        styles.drawer,
                        {
                            transform: [
                                { translateY },
                                { translateY: dragY },
                            ],
                        },
                    ]}
                >
                    {/* Drag handle */}
                    <View style={styles.dragHandle} />

                    {/* Main Content */}
                    <View style={styles.mainContent}>
                        {/* Header */}
                        <View style={styles.header}>
                            <View style={styles.headerLeft}>
                                <View style={[
                                    styles.directionBadge,
                                    { backgroundColor: isLong ? '#34C759' : '#FF3B30' }
                                ]}>
                                    <Text style={styles.directionBadgeText}>
                                        {isLong ? 'L' : 'S'}
                                    </Text>
                                </View>
                                <Text style={styles.headerTitle}>
                                    {isLong ? 'Long' : 'Short'} {selectedMarketSymbol}
                                </Text>
                            </View>
                            <View style={styles.headerRight}>
                                <Text style={styles.availableLabel}>Available</Text>
                                <Text style={styles.availableValue}>${freeCollateral.toFixed(2)}</Text>
                                {/* Remove temporary debug button - issue is fixed */}
                            </View>
                        </View>

                        {/* Leverage Slider */}
                        {renderLeverageSlider()}

                        {/* Order Summary */}
                        <View style={styles.orderSummary}>
                            <View style={styles.orderSummaryHeader}>
                                <Text style={styles.orderSummaryTitle}>Order summary</Text>
                            </View>

                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Market</Text>
                                <Text style={styles.summaryValue}>{selectedMarketSymbol}-PERP</Text>
                            </View>

                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Direction</Text>
                                <Text style={[
                                    styles.summaryValue,
                                    { color: isLong ? '#34C759' : '#FF3B30' }
                                ]}>
                                    {isLong ? 'Long' : 'Short'}
                                </Text>
                            </View>

                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Leverage</Text>
                                <Text style={styles.summaryValue}>{leverage === 1.1 ? '1.1x' : `${leverage}x`}</Text>
                            </View>

                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Order Amount</Text>
                                <Text style={styles.summaryValue}>${orderAmount.toFixed(2)}</Text>
                            </View>

                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Position Size</Text>
                                <Text style={styles.summaryValue}>${positionSize.toFixed(2)}</Text>
                            </View>

                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>
                                    {hasExistingPosition ? 'Liquidation Price' : 'Est. Liquidation Price'}
                                </Text>
                                <Text style={styles.summaryValue}>
                                    {liquidationDisplayText}
                                </Text>
                            </View>

                            <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Est. Fees</Text>
                                <Text style={styles.summaryValue}>0.1% (${(positionSize * 0.001).toFixed(2)})</Text>
                            </View>

                            {/* Minimum order size validation info */}
                            {minOrderSize !== null && (
                                <View style={styles.summaryRow}>
                                    <Text style={styles.summaryLabel}>Min Order Size</Text>
                                    <Text style={[
                                        styles.summaryValue,
                                        { color: isOrderSizeTooSmall ? '#FF3B30' : '#34C759' }
                                    ]}>
                                        {formatMinOrderSize(minOrderSize)} {selectedMarketSymbol} (${minOrderSizeUsd?.toFixed(2)})
                                    </Text>
                                </View>
                            )}

                            {/* <View style={styles.summaryRowWithIcon}>
                                <Text style={styles.summaryLabel}>Stop Loss</Text>
                                <View style={styles.summaryValueWithIcon}>
                                    <Text style={styles.summaryValue}>
                                        {stopLossPrice ? `$${stopLossPrice.toFixed(2)}` : '-'}
                                    </Text>
                                    <TouchableOpacity
                                        style={styles.editIcon}
                                        onPress={() => {
                                            console.log('Stop Loss pencil icon pressed');
                                            handleEditStopLoss();
                                        }}
                                    >
                                        <Icons.EditIcon width={16} height={16} color="rgba(255, 255, 255, 0.6)" />
                                    </TouchableOpacity>
                                </View>
                            </View>

                            <View style={styles.summaryRowWithIconLast}>
                                <Text style={styles.summaryLabel}>Take Profit</Text>
                                <View style={styles.summaryValueWithIcon}>
                                    <Text style={styles.summaryValue}>
                                        {takeProfitPrice ? `$${takeProfitPrice.toFixed(2)}` : '-'}
                                    </Text>
                                    <TouchableOpacity
                                        style={styles.editIcon}
                                        onPress={() => {
                                            console.log('Take Profit pencil icon pressed');
                                            handleEditTakeProfit();
                                        }}
                                    >
                                        <Icons.EditIcon width={16} height={16} color="rgba(255, 255, 255, 0.6)" />
                                    </TouchableOpacity>
                                </View>
                            </View> */}
                        </View>
                    </View>

                    {/* Spacer to push button down */}
                    <View style={styles.spacer} />

                    {/* Place Order Button - Fixed at bottom */}
                    <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                        <TouchableOpacity
                            style={[
                                styles.placeOrderButton,
                                (isProcessingOrder || isOrderSizeTooSmall) && { opacity: 0.7 }
                            ]}
                            onPress={() => {
                                console.log(`🔴 Button Press Debug:`, {
                                    isProcessingOrder,
                                    isOrderSizeTooSmall,
                                    disabled: isProcessingOrder || isOrderSizeTooSmall,
                                    positionSize,
                                    minOrderSizeUsd,
                                    canProceed: !isProcessingOrder && !isOrderSizeTooSmall
                                });
                                handlePlaceOrder();
                            }}
                            disabled={isProcessingOrder || isOrderSizeTooSmall}
                        >
                            <LinearGradient
                                colors={
                                    isLong
                                        ? ['#22c55e', '#16a34a', '#15803d'] // Sophisticated green gradient
                                        : ['#ef4444', '#dc2626', '#b91c1c'] // Sophisticated red gradient
                                }
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={styles.placeOrderButtonGradient}
                            >
                                <View style={styles.buttonTextContainer}>
                                    <AnimatedButtonText
                                        currentStateData={buttonStateMachine.getCurrentStateData()}
                                        nextStateData={buttonStateMachine.getNextStateData()}
                                        isTransitioning={buttonStateMachine.isTransitioning}
                                        isOrderSizeTooSmall={isOrderSizeTooSmall}
                                        minOrderSizeText={minOrderSizeText}
                                    />
                                </View>
                            </LinearGradient>
                        </TouchableOpacity>
                    </Animated.View>
                </Animated.View>
            </PanGestureHandler>
        </Modal>
    );
};

export default LeverageDrawer; 