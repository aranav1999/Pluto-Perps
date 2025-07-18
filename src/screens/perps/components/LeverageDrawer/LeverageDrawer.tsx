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
    selectedMarket,
    driftService,
}) => {
    // Debug props on every render
    console.log(`🚀 LeverageDrawer Props Debug for ${selectedMarketSymbol}:`, {
        visible,
        selectedMarketSymbol,
        marketIndex,
        currentPrice,
        orderAmount,
        hasSelectedMarket: !!selectedMarket,
        hasDriftService: !!driftService,
        selectedMarketType: selectedMarket?.constructor?.name,
        selectedMarketKeys: selectedMarket ? Object.keys(selectedMarket).slice(0, 5) : []
    });
    const [leverage, setLeverage] = useState(1.1);
    const [stopLossPrice, setStopLossPrice] = useState<number | null>(null);
    const [takeProfitPrice, setTakeProfitPrice] = useState<number | null>(null);
    const [maxLeverage, setMaxLeverage] = useState<number>(100);
    const [isLoadingMaxLeverage, setIsLoadingMaxLeverage] = useState(false);
    const [minOrderSize, setMinOrderSize] = useState<number | null>(null);
    const [minOrderSizeUsd, setMinOrderSizeUsd] = useState<number | null>(null);
    const [loadingText, setLoadingText] = useState('filling orders...');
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

        console.log(`📊 LeverageDrawer: Generated leverage values for max ${validMaxLeverage}x:`, values);
        return values;
    }, [maxLeverage]);

    const scrollX = useSharedValue(0);

    // Robust max leverage fetching with retry logic
    useEffect(() => {
        if (!visible || marketIndex === undefined || !getMaxLeverage || isLoadingMaxLeverage) {
            return;
        }

        let retryCount = 0;
        const maxRetries = 3;
        const retryDelay = 1000; // 1 second

        const fetchMaxLeverageWithRetry = async () => {
            setIsLoadingMaxLeverage(true);
            console.log(`📊 LeverageDrawer: Fetching max leverage for market ${marketIndex}... (attempt ${retryCount + 1}/${maxRetries + 1})`);

            try {
                const fetchedMaxLeverage = await getMaxLeverage(marketIndex);
                if (fetchedMaxLeverage && fetchedMaxLeverage > 0) {
                    console.log(`✅ LeverageDrawer: Successfully fetched max leverage: ${fetchedMaxLeverage}x for market ${marketIndex}`);
                    setMaxLeverage(fetchedMaxLeverage);
                    setIsLoadingMaxLeverage(false);
                    return;
                }
                throw new Error(`Invalid max leverage value: ${fetchedMaxLeverage}`);
            } catch (error) {
                console.error(`❌ LeverageDrawer: Error fetching max leverage (attempt ${retryCount + 1}):`, error);

                if (retryCount < maxRetries) {
                    retryCount++;
                    console.log(`🔄 LeverageDrawer: Retrying max leverage fetch in ${retryDelay}ms...`);
                    setTimeout(fetchMaxLeverageWithRetry, retryDelay);
                } else {
                    console.warn(`❌ LeverageDrawer: Max retries reached for max leverage. Using fallback value.`);
                    setMaxLeverage(100); // Fallback to default
                    setIsLoadingMaxLeverage(false);
                }
            }
        };

        // Small delay to ensure dependencies are stable
        const timeoutId = setTimeout(fetchMaxLeverageWithRetry, 100);
        return () => clearTimeout(timeoutId);
    }, [visible, marketIndex, getMaxLeverage]);

    // Reset and constrain leverage when maxLeverage changes
    useEffect(() => {
        if (!isLoadingMaxLeverage && maxLeverage > 0) {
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
    }, [maxLeverage, isLoadingMaxLeverage, leverageValues, scrollX]);

    // Robust minOrderSize fetching with retry logic
    useEffect(() => {
        console.log(`🔍 MinOrderSize Effect Triggered:`, {
            visible,
            hasDriftService: !!driftService,
            hasSelectedMarket: !!selectedMarket,
            currentPrice,
            marketIndex,
            selectedMarketSymbol
        });

        if (!visible || !driftService || !selectedMarket || marketIndex === undefined) {
            console.log(`🔍 MinOrderSize: Clearing values - missing dependencies`);
            setMinOrderSize(null);
            setMinOrderSizeUsd(null);
            return;
        }

        let retryCount = 0;
        const maxRetries = 3;
        const retryDelay = 500; // 500ms delay between retries

        const fetchMinOrderSizeWithRetry = async () => {
            console.log(`🔍 MinOrderSize: Fetching for ${selectedMarketSymbol}... (attempt ${retryCount + 1}/${maxRetries + 1})`);

            try {
                // Wait a bit for services to be ready
                await new Promise(resolve => setTimeout(resolve, 50));

                const perpMarketAccount = driftService.getPerpMarketAccount(marketIndex);
                console.log(`🔍 PerpMarketAccount for ${selectedMarketSymbol}:`, {
                    exists: !!perpMarketAccount,
                    hasAmm: !!perpMarketAccount?.amm,
                    hasMinOrderSize: !!perpMarketAccount?.amm?.minOrderSize
                });

                // Get current price - use same logic as PerpsHeader
                let priceToUse = currentPrice;
                if (!priceToUse && selectedMarket?.last_price) {
                    priceToUse = parseFloat(selectedMarket.last_price);
                    console.log(`🔍 Using market price fallback for ${selectedMarketSymbol}: $${priceToUse}`);
                }

                console.log(`🔍 Price Resolution for ${selectedMarketSymbol}:`, {
                    currentPriceProp: currentPrice,
                    marketLastPrice: selectedMarket?.last_price,
                    priceToUse,
                    priceSource: currentPrice ? 'chart' : 'market_data'
                });

                if (!perpMarketAccount?.amm?.minOrderSize) {
                    throw new Error(`No perpMarketAccount or minOrderSize found for market ${marketIndex}`);
                }

                if (!priceToUse || priceToUse <= 0) {
                    throw new Error(`Invalid price: ${priceToUse} for ${selectedMarketSymbol}`);
                }

                const minOrderSizeRaw = perpMarketAccount.amm.minOrderSize;
                const minOrderSizeInMarketUnits = minOrderSizeRaw.toNumber() / 1e9;
                const minOrderSizeInUsd = minOrderSizeInMarketUnits * priceToUse;

                if (minOrderSizeInMarketUnits <= 0 || minOrderSizeInUsd <= 0) {
                    throw new Error(`Invalid calculated values: marketUnits=${minOrderSizeInMarketUnits}, usd=${minOrderSizeInUsd}`);
                }

                console.log(`✅ MinOrderSize: Successfully calculated for ${selectedMarketSymbol}:`, {
                    marketIndex,
                    raw: minOrderSizeRaw.toString(),
                    rawAsNumber: minOrderSizeRaw.toNumber(),
                    marketUnits: minOrderSizeInMarketUnits,
                    priceUsed: priceToUse,
                    calculatedUsd: minOrderSizeInUsd,
                    priceSource: currentPrice ? 'chart' : 'market_data'
                });

                setMinOrderSize(minOrderSizeInMarketUnits);
                setMinOrderSizeUsd(minOrderSizeInUsd);

            } catch (error) {
                console.error(`❌ MinOrderSize: Error for ${selectedMarketSymbol} (attempt ${retryCount + 1}):`, error);

                if (retryCount < maxRetries) {
                    retryCount++;
                    console.log(`🔄 MinOrderSize: Retrying in ${retryDelay}ms...`);
                    setTimeout(fetchMinOrderSizeWithRetry, retryDelay);
                } else {
                    console.warn(`❌ MinOrderSize: Max retries reached for ${selectedMarketSymbol}. Clearing values.`);
                    setMinOrderSize(null);
                    setMinOrderSizeUsd(null);
                }
            }
        };

        // Debounce rapid changes with a small delay
        const timeoutId = setTimeout(fetchMinOrderSizeWithRetry, 100);
        return () => clearTimeout(timeoutId);
    }, [visible, driftService, selectedMarket, marketIndex, currentPrice, selectedMarketSymbol]);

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

    // Handle alternating loading text during order processing
    useEffect(() => {
        let intervalId: NodeJS.Timeout | null = null;

        if (isProcessingOrder) {
            // Reset to first text when processing starts
            setLoadingText('filling orders...');

            // Set up alternating text every 2 seconds
            intervalId = setInterval(() => {
                setLoadingText(prev =>
                    prev === 'filling orders...' ? 'check your positions...' : 'filling orders...'
                );
            }, 2000);
        } else {
            // Reset text when processing stops
            setLoadingText('filling orders...');
        }

        // Cleanup interval on unmount or when isProcessingOrder changes
        return () => {
            if (intervalId) {
                clearInterval(intervalId);
            }
        };
    }, [isProcessingOrder]);

    // Reset leverage to 1.1 when drawer opens
    useEffect(() => {
        if (visible && !isLoadingMaxLeverage) {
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
    }, [visible, leverageValues, scrollX, isLoadingMaxLeverage]);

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

    // Liquidation price calculation for perpetual futures
    // Basic formula: For Long positions, liquidation occurs when price drops by (1/leverage)
    // For Short positions, liquidation occurs when price rises by (1/leverage)
    const estimatedLiquidationPrice = isLong
        ? (price * (1 - 1 / leverage)).toFixed(2)
        : (price * (1 + 1 / leverage)).toFixed(2);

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

    // Enhanced debug validation status
    console.log(`🔍 VALIDATION DEBUG for ${selectedMarketSymbol}:`, {
        orderAmount: `$${orderAmount}`,
        leverage: `${leverage}x`,
        positionSize: `$${positionSize.toFixed(2)}`,
        minOrderSize: minOrderSize ? `${minOrderSize} ${selectedMarketSymbol}` : 'null',
        minOrderSizeUsd: minOrderSizeUsd ? `$${minOrderSizeUsd.toFixed(2)}` : 'null',
        currentPrice: `$${currentPrice}`,
        isOrderSizeTooSmall,
        validationReady: minOrderSizeUsd !== null,
        comparisonResult: minOrderSizeUsd !== null ? `${positionSize} < ${minOrderSizeUsd} = ${positionSize < minOrderSizeUsd}` : 'no comparison',
        selectedMarketSymbol,
        marketIndex
    });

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
                                <Text style={styles.summaryLabel}>Est. Liquidation Price</Text>
                                <Text style={styles.summaryValue}>${estimatedLiquidationPrice}</Text>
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
                    <TouchableOpacity
                        style={[
                            styles.placeOrderButton,
                            { backgroundColor: isLong ? '#34C759' : '#FF3B30' },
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
                        {isProcessingOrder ? (
                            <Text style={styles.placeOrderButtonText}>
                                {loadingText}
                            </Text>
                        ) : isOrderSizeTooSmall && minOrderSizeText ? (
                            <Text style={[styles.placeOrderButtonText, { fontSize: 14 }]}>
                                {minOrderSizeText}
                            </Text>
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