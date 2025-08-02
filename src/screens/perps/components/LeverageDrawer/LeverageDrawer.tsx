import React, { useState, useRef, useEffect } from 'react';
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
} from 'react-native-reanimated';
import COLORS from '../../../../assets/colors';
import Icons from '../../../../assets/svgs';
import styles from './styles';
import { Ionicons } from '@expo/vector-icons';
import { minOrderSizePrefetchService } from '../../../../shared/services/minOrderSizePrefetchService';
import { useAppSelector } from '../../../../shared/hooks';
import { useToast } from '../../../../shared/contexts/ToastContext';
import { PRICE_PRECISION, AMM_RESERVE_PRECISION } from '@drift-labs/sdk';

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

// Remove CustomToast component definition since it's no longer used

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

    // Enhanced button animation states
    const [currentStatusIndex, setCurrentStatusIndex] = useState(0);
    const [isAnimating, setIsAnimating] = useState(false);

    // Get wallet address from Redux
    const walletAddress = useAppSelector((state) => state.auth.address);

    // Add toast functionality
    const { showToast } = useToast();

    // Remove toast state - no longer needed
    const translateY = useRef(new Animated.Value(DRAWER_HEIGHT)).current;
    const backdropOpacity = useRef(new Animated.Value(0)).current;
    const navigation = useNavigation();
    const flatListRef = useRef<FlatList>(null);

    // Enhanced button animation refs
    const currentTextOpacity = useRef(new Animated.Value(1)).current;
    const currentTextTranslateY = useRef(new Animated.Value(0)).current;
    const nextTextOpacity = useRef(new Animated.Value(0)).current;
    const nextTextTranslateY = useRef(new Animated.Value(30)).current;
    const buttonScale = useRef(new Animated.Value(1)).current;

    // Swipe-down gesture handler
    const dragY = useRef(new Animated.Value(0)).current;
    const DRAG_THRESHOLD = 100; // Distance to drag before closing
    const previousLeverage = useRef(1.1);

    // Enhanced status messages for smooth animations
    const statusMessages = React.useMemo(() => [
        `Place ${isLong ? 'Long' : 'Short'} Order`, // Initial state
        'Confirming Order...',                       // Immediate feedback
        'Sending to Network...',                     // Technical progress
        'Filling Orders...',                         // Core action
        'Processing Position...',                    // Almost done
        'Check Your Positions...'                    // Final state
    ], [isLong]);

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

    // Enhanced liquidation price calculation using DriftService
    useEffect(() => {
        // Debounce the calculation to prevent excessive calls
        const timeoutId = setTimeout(async () => {
            if (!driftService || marketIndex === undefined || !visible) {
                setRealLiquidationPrice(null);
                setHasExistingPosition(false);
                setIsLoadingLiquidationPrice(false);
                return;
            }

            setIsLoadingLiquidationPrice(true);

            const calculateAccurateLiquidationPrice = async () => {
                try {
                    // First, check if user has an existing position for this market
                    const position = await driftService.getPerpPosition(marketIndex);

                    if (position && !position.baseAssetAmount.isZero()) {
                        // User has existing position - get real liquidation price
                        setHasExistingPosition(true);
                        console.log(`📊 LeverageDrawer: Found existing position for market ${marketIndex}, fetching real liquidation price...`);

                        const liqPrice = await driftService.getLiquidationPrice(marketIndex);
                        if (liqPrice !== null) {
                            console.log(`✅ LeverageDrawer: Real liquidation price: $${liqPrice.toFixed(4)}`);
                            setRealLiquidationPrice(liqPrice);
                        } else {
                            console.warn('⚠️ LeverageDrawer: DriftService returned null liquidation price');
                            setRealLiquidationPrice(null);
                        }
                    } else {
                        // No existing position - calculate estimated liquidation price for new position
                        setHasExistingPosition(false);
                        console.log(`📊 LeverageDrawer: No existing position for market ${marketIndex}, calculating estimated liquidation price...`);
                        console.log(`📊 LeverageDrawer: Calculation inputs - orderAmount: $${orderAmount}, leverage: ${leverage}x, currentPrice: $${currentPrice}, isLong: ${isLong}`);

                        const user = driftService.getUser();
                        if (await user.exists()) {
                            try {
                                // Calculate position parameters
                                const notionalValue = orderAmount * leverage;
                                const entryPrice = currentPrice || 154.54;
                                const baseAssetAmount = notionalValue / entryPrice;
                                const baseAssetAmountChange = isLong ? baseAssetAmount : -baseAssetAmount;

                                console.log(`📊 LeverageDrawer: Simulating position - Notional: $${notionalValue}, Base amount: ${baseAssetAmount}, Entry price: $${entryPrice}`);

                                // Use the DriftService method that uses the real SDK liquidationPrice()
                                const liquidationPrice = await driftService.getEstimatedLiquidationPriceForNewPosition(
                                    marketIndex,
                                    baseAssetAmountChange,
                                    entryPrice
                                );

                                if (liquidationPrice !== null && liquidationPrice > 0) {
                                    console.log(`✅ LeverageDrawer: Liquidation price from DriftService: $${liquidationPrice.toFixed(4)}`);
                                    setRealLiquidationPrice(liquidationPrice);
                                } else {
                                    console.warn(`⚠️ LeverageDrawer: DriftService returned invalid liquidation price: ${liquidationPrice}`);
                                    setRealLiquidationPrice(null);
                                }

                            } catch (error) {
                                console.warn('⚠️ LeverageDrawer: Error calling DriftService liquidation calculation:', error);
                                setRealLiquidationPrice(null);
                            }
                        } else {
                            // User account doesn't exist - can't calculate liquidation price
                            console.log('📊 LeverageDrawer: User account does not exist, cannot calculate liquidation price');
                            setRealLiquidationPrice(null);
                        }
                    }
                } catch (error) {
                    console.error('❌ LeverageDrawer: Error calculating liquidation price:', error);
                    console.log('📊 LeverageDrawer: Setting realLiquidationPrice to null - fallback will be used');
                    setRealLiquidationPrice(null);
                    setHasExistingPosition(false);
                } finally {
                    setIsLoadingLiquidationPrice(false);

                    // Debug: Log final state
                    console.log(`📊 LeverageDrawer: Final calculation state - isLoading: false, realLiquidationPrice: ${realLiquidationPrice}`);
                }
            };

            await calculateAccurateLiquidationPrice();
        }, 300); // 300ms debounce

        return () => {
            clearTimeout(timeoutId);
        };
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

    // Enhanced button animation system
    const animateToNextStatus = React.useCallback(() => {
        if (isAnimating) return;

        setIsAnimating(true);

        // Animate current text out (slide up and fade)
        const slideOut = Animated.parallel([
            Animated.timing(currentTextOpacity, {
                toValue: 0,
                duration: 300,
                easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
                useNativeDriver: true,
            }),
            Animated.timing(currentTextTranslateY, {
                toValue: -30,
                duration: 300,
                easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
                useNativeDriver: true,
            }),
        ]);

        // Animate new text in (slide up from below and fade in)
        const slideIn = Animated.parallel([
            Animated.timing(nextTextOpacity, {
                toValue: 1,
                duration: 300,
                easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
                useNativeDriver: true,
            }),
            Animated.timing(nextTextTranslateY, {
                toValue: 0,
                duration: 300,
                easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
                useNativeDriver: true,
            }),
        ]);

        // Subtle button pulse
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

        // Execute animations with a slight stagger
        slideOut.start(() => {
            // Update status index
            setCurrentStatusIndex(prev => {
                const nextIndex = (prev + 1) % statusMessages.length;
                return nextIndex === 0 ? 1 : nextIndex; // Skip the initial "Place Order" text
            });

            // Start slide in animation
            slideIn.start(() => {
                // Swap the animated values for next cycle
                currentTextOpacity.setValue(1);
                currentTextTranslateY.setValue(0);
                nextTextOpacity.setValue(0);
                nextTextTranslateY.setValue(30);

                setIsAnimating(false);
            });
        });

        // Execute button pulse
        buttonPulse.start();
    }, [isAnimating, currentTextOpacity, currentTextTranslateY, nextTextOpacity, nextTextTranslateY, buttonScale, statusMessages]);

    // Handle status cycling during order processing
    useEffect(() => {
        let intervalId: NodeJS.Timeout | null = null;

        if (isProcessingOrder) {
            // Start with index 1 (Confirming Order...)
            setCurrentStatusIndex(1);

            // Set up cycling animation every 2 seconds
            intervalId = setInterval(() => {
                animateToNextStatus();
            }, 2000);
        } else {
            // Reset to initial state when processing stops
            setCurrentStatusIndex(0);
            currentTextOpacity.setValue(1);
            currentTextTranslateY.setValue(0);
            nextTextOpacity.setValue(0);
            nextTextTranslateY.setValue(30);
            buttonScale.setValue(1);
            setIsAnimating(false);
        }

        // Cleanup interval on unmount or when isProcessingOrder changes
        return () => {
            if (intervalId) {
                clearInterval(intervalId);
            }
        };
    }, [isProcessingOrder, animateToNextStatus, currentTextOpacity, currentTextTranslateY, nextTextOpacity, nextTextTranslateY, buttonScale]);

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

    // Enhanced liquidation price calculation
    // Use real liquidation price if available, otherwise show calculating
    const getDisplayLiquidationPrice = () => {
        if (isLoadingLiquidationPrice) {
            return 'Calculating...';
        }

        if (realLiquidationPrice !== null && realLiquidationPrice > 0) {
            return realLiquidationPrice.toFixed(4);
        }

        // If we don't have a calculated price, show that it's still calculating
        return 'Calculating...';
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

                    // Ensure marketPrice is a valid number before calling toFixed
                    const validPrice = typeof marketPrice === 'number' && !isNaN(marketPrice) && marketPrice > 0;
                    const priceDisplay = validPrice ? ` at ~$${marketPrice.toFixed(2)}` : ' order placed';
                    const orderMessage = `${isLong ? 'Longed' : 'Shorted'} ${selectedMarketSymbol}-perp${priceDisplay}`;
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
                                <Text style={[
                                    styles.summaryValue,
                                    { color: isLoadingLiquidationPrice ? 'rgba(255, 255, 255, 0.6)' : 'white' }
                                ]}>
                                    {displayLiquidationPrice === 'Calculating...' ?
                                        displayLiquidationPrice :
                                        `$${displayLiquidationPrice}`
                                    }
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
                                    {isOrderSizeTooSmall && minOrderSizeText ? (
                                        <Text style={[styles.placeOrderButtonText, { fontSize: 14 }]}>
                                            {minOrderSizeText}
                                        </Text>
                                    ) : (
                                        <>
                                            {/* Current text layer */}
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
                                                {statusMessages[currentStatusIndex]}
                                            </Animated.Text>

                                            {/* Next text layer (for smooth transitions) */}
                                            {isProcessingOrder && (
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
                                                    {statusMessages[(currentStatusIndex + 1) % statusMessages.length] || statusMessages[1]}
                                                </Animated.Text>
                                            )}
                                        </>
                                    )}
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