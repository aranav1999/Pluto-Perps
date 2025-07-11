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
    PanResponder,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import ReanimatedAnimated, {
    useSharedValue,
    useAnimatedStyle,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import styles from './styles';
import { Ionicons } from '@expo/vector-icons';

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
    marketIndex?: number;
    freeCollateral?: number;
}

const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_HEIGHT = SCREEN_HEIGHT * 0.65;

// Custom Toast Component
const CustomToast = ({ message, isVisible, isError, onHide }: {
    message: string;
    isVisible: boolean;
    isError?: boolean;
    onHide: () => void;
}) => {
    const translateY = useSharedValue(-100);
    const opacity = useSharedValue(0);

    React.useEffect(() => {
        if (isVisible) {
            translateY.value = withSpring(0, {
                damping: 20,
                stiffness: 90,
            });
            opacity.value = withTiming(1, { duration: 300 });

            // Auto hide after 3 seconds
            setTimeout(() => {
                translateY.value = withSpring(-100, {
                    damping: 20,
                    stiffness: 90,
                });
                opacity.value = withTiming(0, { duration: 300 });
                setTimeout(onHide, 300);
            }, 3000);
        }
    }, [isVisible]);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: translateY.value }],
        opacity: opacity.value,
    }));

    if (!isVisible) return null;

    return (
        <ReanimatedAnimated.View style={[styles.toastContainer, animatedStyle]}>
            <View style={[
                styles.toastContent,
                {
                    backgroundColor: isError ? 'rgba(93, 34, 42, 0.95)' : 'rgba(26, 67, 54, 0.95)',
                    borderColor: isError ? 'rgba(239, 68, 68, 0.3)' : 'rgba(46, 189, 107, 0.3)',
                }
            ]}>
                <View style={styles.toastIconContainer}>
                    {isError ? (
                        <Icons.CloseIcon size={20} color="#EF4444" />
                    ) : (
                        <Icons.CheckIcon width={20} height={20} color={COLORS.successGreen} />
                    )}
                </View>
                <Text style={styles.toastText}>{message}</Text>
            </View>
        </ReanimatedAnimated.View>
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
}) => {
    const [leverage, setLeverage] = useState(10);
    const [stopLossPrice, setStopLossPrice] = useState<number | null>(null);
    const [takeProfitPrice, setTakeProfitPrice] = useState<number | null>(null);
    const [toastVisible, setToastVisible] = useState(false);
    const [toastMessage, setToastMessage] = useState('');
    const [toastIsError, setToastIsError] = useState(false);
    const translateY = useRef(new Animated.Value(DRAWER_HEIGHT)).current;
    const backdropOpacity = useRef(new Animated.Value(0)).current;
    const dragY = useRef(new Animated.Value(0)).current;
    const navigation = useNavigation();

    // Calculate order details
    const price = currentPrice || 154.54; // Use current price from chart or recent fallback

    // Debug logging
    console.log('Liquidation calculation:', {
        currentPrice,
        price,
        leverage,
        isLong,
        calculation: isLong ? `${price} * (1 - 1/${leverage}) = ${price * (1 - 1 / leverage)}` : `${price} * (1 + 1/${leverage}) = ${price * (1 + 1 / leverage)}`
    });

    // Position size is the total notional value (order amount * leverage)
    const positionSize = orderAmount * leverage;

    // Base asset amount is how much of the underlying asset we're trading
    // This should be calculated from the position size, not the order amount
    const baseAssetAmount = positionSize / price;

    // Liquidation price calculation for perpetual futures
    // Basic formula: For Long positions, liquidation occurs when price drops by (1/leverage)
    // For Short positions, liquidation occurs when price rises by (1/leverage)
    const estimatedLiquidationPrice = isLong
        ? (price * (1 - 1 / leverage)).toFixed(2)
        : (price * (1 + 1 / leverage)).toFixed(2);

    // Animate drawer
    useEffect(() => {
        if (visible) {
            // Reset drag position
            dragY.setValue(0);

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

    // Pan responder for drag to dismiss
    const panResponder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponder: (_, gestureState) => {
                return Math.abs(gestureState.dy) > 5;
            },
            onPanResponderMove: (_, gestureState) => {
                if (gestureState.dy > 0) {
                    dragY.setValue(gestureState.dy);
                }
            },
            onPanResponderRelease: (_, gestureState) => {
                if (gestureState.dy > 150 || gestureState.vy > 0.5) {
                    // Close drawer
                    Animated.parallel([
                        Animated.timing(translateY, {
                            toValue: DRAWER_HEIGHT,
                            duration: 200,
                            useNativeDriver: true,
                        }),
                        Animated.timing(backdropOpacity, {
                            toValue: 0,
                            duration: 200,
                            useNativeDriver: true,
                        }),
                    ]).start(() => {
                        onClose();
                        dragY.setValue(0);
                    });
                } else {
                    // Snap back
                    Animated.spring(dragY, {
                        toValue: 0,
                        useNativeDriver: true,
                    }).start();
                }
            },
        })
    ).current;

    const handleSliderTouch = (event: any) => {
        const { locationX } = event.nativeEvent;
        const sliderWidth = SCREEN_WIDTH - 80; // Account for padding

        // Adjust for the expanded touch area (subtract the left padding)
        const adjustedX = locationX - 10;

        // Clamp the touch position to slider bounds  
        const clampedX = Math.max(0, Math.min(sliderWidth, adjustedX));
        const percentage = clampedX / sliderWidth;

        // Changed range: 1.1x to 100x (range of 98.9)
        // Use more precise calculation for better responsiveness
        const preciseValue = percentage * 98.9 + 1.1;
        const newLeverage = Math.max(1.1, Math.min(100, Math.round(preciseValue * 10) / 10));

        // Always update for maximum responsiveness
        setLeverage(newLeverage);

        // Optional: Debug logging (can be removed in production)
        // console.log(`Touch: locationX=${locationX}, adjustedX=${adjustedX}, percentage=${percentage.toFixed(3)}, leverage=${newLeverage}`);
    };

    const renderLeverageSlider = () => {
        const sliderWidth = SCREEN_WIDTH - 80;
        // Updated main markers for 1.1x to 100x range
        const leverageMarks = [1.1, 25, 50, 75, 100];
        // Small markers centered between main ones
        const smallMarks = [
            (1.1 + 25) / 2,    // ~13.05 (between 1.1x and 25x)
            (25 + 50) / 2,     // 37.5 (between 25x and 50x)
            (50 + 75) / 2,     // 62.5 (between 50x and 75x)
            (75 + 100) / 2     // 87.5 (between 75x and 100x)
        ];

        const focusedIndex = leverageMarks.findIndex((mark, index) => {
            const nextMark = leverageMarks[index + 1];
            return leverage >= mark && (!nextMark || leverage < nextMark);
        });

        return (
            <View style={styles.leverageSliderContainer}>
                <Text style={styles.leverageTitle}>Set Leverage</Text>
                <Text style={styles.leverageValue}>{leverage}x</Text>

                <View style={styles.sliderWrapper}>
                    {/* Scale marks */}
                    <View style={styles.scaleContainer}>
                        {/* Small markers */}
                        {smallMarks.map((mark) => {
                            const position = ((mark - 1.1) / 98.9) * sliderWidth;
                            return (
                                <View
                                    key={`small-${mark}`}
                                    style={[
                                        styles.smallScaleMark,
                                        { left: position },
                                    ]}
                                >
                                    <View style={styles.smallScaleMarkLine} />
                                </View>
                            );
                        })}

                        {/* Main markers */}
                        {leverageMarks.map((mark, index) => {
                            const position = ((mark - 1.1) / 98.9) * sliderWidth;
                            const isFocused = index === focusedIndex;
                            const isCurrentValue = Math.abs(leverage - mark) <= 3;

                            // Calculate distance between thumb and marker for smooth opacity
                            const thumbPosition = ((leverage - 1.1) / 98.9) * sliderWidth;
                            const distance = Math.abs(position - thumbPosition);

                            // Smooth opacity transition: fade out when thumb gets close
                            // Full opacity when distance > 35px, fade to 0 when distance < 15px
                            const maxDistance = 35;
                            const minDistance = 15;
                            let textOpacity = 1;

                            if (distance < maxDistance) {
                                if (distance < minDistance) {
                                    textOpacity = 0;
                                } else {
                                    // Smooth transition between minDistance and maxDistance
                                    textOpacity = (distance - minDistance) / (maxDistance - minDistance);
                                }
                            }

                            // Always hide text when exactly on the marker to prevent overlap
                            if (Math.abs(leverage - mark) < 1) {
                                textOpacity = 0;
                            }

                            return (
                                <Animated.View
                                    key={mark}
                                    style={[
                                        styles.scaleMark,
                                        {
                                            left: position,
                                            transform: [{ scale: isFocused || isCurrentValue ? 1.3 : 1 }],
                                        },
                                    ]}
                                >
                                    <View
                                        style={[
                                            styles.scaleMarkLine,
                                            {
                                                height: isFocused || isCurrentValue ? 24 : 16,
                                                backgroundColor: isFocused || isCurrentValue
                                                    ? (isLong ? '#34C759' : '#FF3B30')
                                                    : 'rgba(255, 255, 255, 0.4)',
                                            },
                                        ]}
                                    />
                                    <Animated.Text
                                        style={[
                                            styles.scaleMarkLabel,
                                            {
                                                color: isFocused || isCurrentValue
                                                    ? COLORS.white
                                                    : 'rgba(255, 255, 255, 0.7)',
                                                fontSize: isFocused || isCurrentValue ? 14 : 12,
                                                fontWeight: isFocused || isCurrentValue ? '600' : '500',
                                                opacity: textOpacity,
                                            },
                                        ]}
                                    >
                                        {mark === 1.1 ? '1.1x' : `${mark}x`}
                                    </Animated.Text>
                                </Animated.View>
                            );
                        })}
                    </View>

                    {/* Slider track */}
                    <View style={styles.sliderTrack}>
                        {/* Active track */}
                        <View
                            style={[
                                styles.activeTrack,
                                {
                                    width: `${((leverage - 1.1) / 98.9) * 100}%`,
                                    backgroundColor: isLong ? '#34C759' : '#FF3B30',
                                },
                            ]}
                        />

                        {/* Slider thumb */}
                        <View
                            style={[
                                styles.sliderThumb,
                                {
                                    left: ((leverage - 1.1) / 98.9) * sliderWidth - 15,
                                    backgroundColor: isLong ? '#34C759' : '#FF3B30',
                                },
                            ]}
                        >
                            <View style={styles.thumbInner} />
                        </View>
                    </View>

                    {/* Touch area */}
                    <View
                        style={[styles.sliderTouchArea, { width: sliderWidth + 20 }]}
                        onStartShouldSetResponder={() => true}
                        onMoveShouldSetResponder={() => true}
                        onResponderGrant={handleSliderTouch}
                        onResponderMove={handleSliderTouch}
                        onResponderStart={handleSliderTouch}
                        onResponderEnd={() => { }}
                        hitSlop={{ top: 20, bottom: 20, left: 10, right: 10 }}
                    />
                </View>
            </View>
        );
    };

    const handlePlaceOrder = async () => {
        try {
            const result = await onPlaceOrder(leverage);

            if (result.success) {
                setToastMessage(result.message || `Successfully placed ${isLong ? 'long' : 'short'} order!`);
                setToastIsError(false);
                setToastVisible(true);

                // Close drawer after showing success toast
                setTimeout(() => {
                    onClose();
                }, 2000);
            } else {
                setToastMessage(result.message || 'Failed to place order');
                setToastIsError(true);
                setToastVisible(true);
            }
        } catch (error) {
            console.error('Order placement error:', error);
            setToastMessage(error instanceof Error ? error.message : 'Failed to place order');
            setToastIsError(true);
            setToastVisible(true);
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
            <CustomToast
                message={toastMessage}
                isVisible={toastVisible}
                isError={toastIsError}
                onHide={() => setToastVisible(false)}
            />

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
                {...panResponder.panHandlers}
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
                        <Text style={styles.orderSummaryTitle}>Order summary</Text>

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
                            <Text style={styles.summaryValue}>{leverage}x</Text>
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
                            <Text style={styles.summaryLabel}>Est. Liquidation Price</Text>
                            <Text style={styles.summaryValue}>${estimatedLiquidationPrice}</Text>
                        </View>

                        <View style={styles.summaryRow}>
                            <Text style={styles.summaryLabel}>Est. Fees</Text>
                            <Text style={styles.summaryValue}>0.1% (${(positionSize * 0.001).toFixed(2)})</Text>
                        </View>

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
                <TouchableOpacity
                    style={[
                        styles.placeOrderButton,
                        { backgroundColor: isLong ? '#34C759' : '#FF3B30' },
                        isProcessingOrder && { opacity: 0.7 }
                    ]}
                    onPress={handlePlaceOrder}
                    disabled={isProcessingOrder}
                >
                    {isProcessingOrder ? (
                        <ActivityIndicator color={COLORS.white} />
                    ) : (
                        <Text style={styles.placeOrderButtonText}>
                            Place {isLong ? 'Long' : 'Short'} Order
                        </Text>
                    )}
                </TouchableOpacity>
            </Animated.View>
        </Modal>
    );
};

export default LeverageDrawer; 