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
    getMaxLeverage?: (marketIndex: number) => Promise<number>;
}

const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_HEIGHT = SCREEN_HEIGHT * 0.65;
const ITEM_WIDTH = 28;
const RULER_WIDTH = SCREEN_WIDTH;

const RulerTick = React.memo(({ item, index, scrollX, selectedLeverage }: { item: number; index: number; scrollX: ReanimatedAnimated.SharedValue<number>; selectedLeverage: number }) => {
    const isSelected = item === selectedLeverage;

    return (
        <View style={{ width: ITEM_WIDTH, alignItems: 'center', height: 70 }}>
            {/* Number above the line - hide if selected */}
            {!isSelected && (
                <Text style={{
                    position: 'absolute',
                    top: 10,
                    color: 'rgba(255, 255, 255, 0.7)',
                    fontSize: 14,
                    fontWeight: '500',
                    textAlign: 'center',
                }}>
                    {item === 1.1 ? '1.1x' : `${item}x`}
                </Text>
            )}

            {/* Vertical line */}
            <View style={{
                position: 'absolute',
                bottom: 5,
                width: 2,
                height: 25,
                backgroundColor: 'rgba(255, 255, 255, 0.4)',
                borderRadius: 1,
            }} />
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
}) => {
    const [leverage, setLeverage] = useState(1.1);
    const [stopLossPrice, setStopLossPrice] = useState<number | null>(null);
    const [takeProfitPrice, setTakeProfitPrice] = useState<number | null>(null);
    const [maxLeverage, setMaxLeverage] = useState<number>(100);
    const [isLoadingMaxLeverage, setIsLoadingMaxLeverage] = useState(false);
    // Remove toast state - no longer needed
    const translateY = useRef(new Animated.Value(DRAWER_HEIGHT)).current;
    const backdropOpacity = useRef(new Animated.Value(0)).current;
    const navigation = useNavigation();
    const flatListRef = useRef<FlatList>(null);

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
        if (validMaxLeverage !== maxLeverageInt && validMaxLeverage > maxLeverageInt) {
            values.push(Number(validMaxLeverage.toFixed(1)));
        }
        
        return values;
    }, [maxLeverage]);

    const scrollX = useSharedValue(0);

    // Fetch max leverage when drawer opens
    useEffect(() => {
        if (visible && marketIndex !== undefined && getMaxLeverage && !isLoadingMaxLeverage) {
            setIsLoadingMaxLeverage(true);
            getMaxLeverage(marketIndex)
                .then((fetchedMaxLeverage) => {
                    console.log(`Fetched max leverage: ${fetchedMaxLeverage}x for market ${marketIndex}`);
                    setMaxLeverage(fetchedMaxLeverage);
                })
                .catch((error) => {
                    console.error('Error fetching max leverage:', error);
                    setMaxLeverage(100); // Fallback to default
                })
                .finally(() => {
                    setIsLoadingMaxLeverage(false);
                });
        }
    }, [visible, marketIndex, getMaxLeverage, isLoadingMaxLeverage]);

    useEffect(() => {
        const initialIndex = leverageValues.findIndex(v => v === 1.1);
        if (initialIndex !== -1 && flatListRef.current && !isLoadingMaxLeverage) {
            const initialOffset = initialIndex * ITEM_WIDTH;
            scrollX.value = initialOffset;
            // Use a longer timeout to ensure FlatList is fully mounted
            setTimeout(() => {
                flatListRef.current?.scrollToOffset({ offset: initialOffset, animated: false });
            }, 100);
        }
    }, [leverageValues, scrollX, isLoadingMaxLeverage]);

    // Reset leverage to 1.1 when drawer opens
    useEffect(() => {
        if (visible && !isLoadingMaxLeverage) {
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
    }, [visible, leverageValues, scrollX, isLoadingMaxLeverage]);

    const handleScroll = (event: any) => {
        const offsetX = event.nativeEvent.contentOffset.x;
        scrollX.value = offsetX;

        // Calculate which leverage value is in the center
        const centerIndex = Math.round(offsetX / ITEM_WIDTH);
        // Ensure index is within bounds
        const clampedIndex = Math.min(leverageValues.length - 1, Math.max(0, centerIndex));
        const centerLeverage = leverageValues[clampedIndex];
        
        if (centerLeverage && centerLeverage !== leverage) {
            // Ensure leverage doesn't exceed maxLeverage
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
        const newIndex = Math.round(event.nativeEvent.contentOffset.x / ITEM_WIDTH);
        const clampedIndex = Math.min(leverageValues.length - 1, Math.max(0, newIndex));
        const newLeverage = leverageValues[clampedIndex];
        
        if (newLeverage && newLeverage !== leverage) {
            // Ensure leverage doesn't exceed maxLeverage
            const constrainedLeverage = Math.min(newLeverage, maxLeverage);
            setLeverage(constrainedLeverage);

            // Trigger subtle haptic feedback when leverage changes on momentum end
            if (constrainedLeverage !== previousLeverage.current) {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                previousLeverage.current = constrainedLeverage;
            }
        }
        
        // Ensure we snap to the correct position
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

    // Liquidation price calculation for perpetual futures
    // Basic formula: For Long positions, liquidation occurs when price drops by (1/leverage)
    // For Short positions, liquidation occurs when price rises by (1/leverage)
    const estimatedLiquidationPrice = isLong
        ? (price * (1 - 1 / leverage)).toFixed(2)
        : (price * (1 + 1 / leverage)).toFixed(2);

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
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                    <Text style={[
                        styles.leverageValue,
                        {
                            color: getLeverageColor(leverage)
                        }
                    ]}>
                        {leverage === 1.1 ? '1.1x' : `${leverage}x`}
                    </Text>
                    {isLoadingMaxLeverage && (
                        <ActivityIndicator 
                            size="small" 
                            color="rgba(255, 255, 255, 0.7)" 
                            style={{ marginLeft: 8 }}
                        />
                    )}
                </View>
                {!isLoadingMaxLeverage && (
                    <Text style={{
                        fontSize: 12,
                        color: 'rgba(255, 255, 255, 0.6)',
                        textAlign: 'center',
                        marginBottom: 10
                    }}>
                        Max: {maxLeverage.toFixed(1)}x
                    </Text>
                )}
                <View style={[styles.rulerContainer, { marginBottom: 10 }]}>
                    <FlatList
                        ref={flatListRef}
                        data={leverageValues}
                        renderItem={({ item, index }) => <RulerTick item={item} index={index} scrollX={scrollX} selectedLeverage={leverage} />}
                        keyExtractor={(item) => `tick-${item}`}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        onScroll={handleScroll}
                        onMomentumScrollEnd={handleMomentumScrollEnd}
                        scrollEventThrottle={16}
                        decelerationRate="normal"
                        contentContainerStyle={{
                            paddingHorizontal: (RULER_WIDTH / 2.2) - (ITEM_WIDTH / 2) + 2,
                        }}
                        removeClippedSubviews={false}
                        maxToRenderPerBatch={50}
                        windowSize={10}
                        bounces={false}
                        snapToInterval={ITEM_WIDTH}
                        snapToAlignment="center"
                        scrollEnabled={!isLoadingMaxLeverage}
                        getItemLayout={(data, index) => ({
                            length: ITEM_WIDTH,
                            offset: ITEM_WIDTH * index,
                            index,
                        })}
                        overScrollMode="never"
                    />
                    {/* Fixed center indicator line */}
                    <View
                        style={[
                            styles.centerMarker,
                            {
                                backgroundColor: isLong ? '#34C759' : '#FF3B30',
                                position: 'absolute',
                                left: RULER_WIDTH / 2.2,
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

        try {
            console.log('🟢 LeverageDrawer: Calling onPlaceOrder...');
            const result = await onPlaceOrder(leverage);
            console.log('🟢 LeverageDrawer: Order placement result:', result);
            console.log('🟢 LeverageDrawer: isProcessingOrder after result:', isProcessingOrder);

            if (result.success) {
                console.log('🟢 LeverageDrawer: Order successful, closing drawer immediately');
                // Close drawer immediately on success - no setTimeout needed
                onClose();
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
            </PanGestureHandler>
        </Modal>
    );
};

export default LeverageDrawer; 