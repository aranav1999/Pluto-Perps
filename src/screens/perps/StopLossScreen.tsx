import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Alert,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import {
  PanGestureHandler,
  PanGestureHandlerGestureEvent,
  TapGestureHandler,
} from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedGestureHandler,
  runOnJS,
  useDerivedValue,
  withTiming,
  withSpring,
  withSequence,
  withDelay,
} from 'react-native-reanimated';
import { ReText } from 'react-native-redash';

import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import { AppHeader } from '@/core/shared-ui';
import CustomToast from '@/shared/components/CustomToast';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import { showErrorNotification } from '@/shared/state/notification/reducer';
import { fetchUserPositions } from '@/shared/state/perpsPositions/reducer';
import { BN } from '@drift-labs/sdk';

const { height: screenHeight, width: screenWidth } = Dimensions.get('window');
const CHART_HEIGHT = screenHeight * 0.55;
const DEFAULT_PRICE_RANGE_FACTOR = 0.04; // 4% above and below current price
const PRICE_SCALE_WIDTH = 80;

interface StopLossScreenParams {
  marketIndex: number;
  currentPrice: number;
  entryPrice?: number;
  positionSize: number; // Keep for backward compatibility
  positionSizePrecise?: BN; // ✅ PRECISION FIX: Precise BN amount
  isLong: boolean;
  symbol: string;
  existingStopLoss?: number | null;
  existingTakeProfit?: number | null;
  onPricesSet?: (stopLoss: number | null, takeProfit: number | null) => void;
  isFromLeverageDrawer?: boolean;
  liquidationPrice?: number;
}

const DashedLine = () => {
  return (
    <View style={{ height: 1, width: '100%', flexDirection: 'row' }}>
      {Array.from({ length: 40 }).map((_, i) => (
        <View
          key={i}
          style={{
            width: 5,
            height: 1,
            backgroundColor:
              i % 2 === 0 ? 'rgba(255,255,255,0.5)' : 'transparent',
            marginRight: 5,
          }}
        />
      ))}
    </View>
  );
};

export default function StopLossScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const dispatch = useAppDispatch();
  const walletAddress = useSelector((state: RootState) => state.auth.address);
  const {
    marketIndex,
    currentPrice,
    entryPrice,
    positionSize,
    positionSizePrecise, // ✅ PRECISION FIX: Get precise BN amount
    isLong,
    symbol,
    existingStopLoss,
    existingTakeProfit,
    onPricesSet,
    isFromLeverageDrawer,
    liquidationPrice,
  } = (route.params as StopLossScreenParams) || {};

  // Use entry price if available, otherwise fall back to current price
  const referencePrice = entryPrice || currentPrice;

  const { driftService } = useDrift();
  const [isProcessing, setIsProcessing] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [priceRangeFactor, setPriceRangeFactor] = useState(DEFAULT_PRICE_RANGE_FACTOR);

  // Ensure symmetric range around entry price for perfect centering
  const priceRange = referencePrice * priceRangeFactor;
  const maxPrice = referencePrice + priceRange;
  const minPrice = referencePrice - priceRange;

  // Calculate exact center Y position for constraints and entry line
  const centerY = CHART_HEIGHT / 2;

  const priceToY = useCallback(
    (price: number) => {
      'worklet';
      // Force entry price to be exactly at center
      if (Math.abs(price - referencePrice) < 0.0001) {
        return centerY;
      }
      const y =
        CHART_HEIGHT -
        ((price - minPrice) / (maxPrice - minPrice)) * CHART_HEIGHT;
      return Math.max(0, Math.min(CHART_HEIGHT, y));
    },
    [minPrice, maxPrice, referencePrice, centerY],
  );

  const yToPrice = (y: number) => {
    'worklet';
    // Force center Y to return exactly the entry price
    if (Math.abs(y - centerY) < 0.1) {
      return referencePrice;
    }
    return (
      ((CHART_HEIGHT - y) / CHART_HEIGHT) * (maxPrice - minPrice) + minPrice
    );
  };

  const [stopLossPrice, setStopLossPrice] = useState<number | null>(
    existingStopLoss || null,
  );
  const [takeProfitPrice, setTakeProfitPrice] = useState<number | null>(
    existingTakeProfit || null,
  );

  const defaultStopLossPrice = useMemo(() => {
    // Set default stop loss relative to current price to respect new constraints
    const baseFactor = isLong ? 0.985 : 1.015; // 1.5% away from current price
    return currentPrice * baseFactor;
  }, [currentPrice, isLong]);
  const defaultTakeProfitPrice = useMemo(
    () => referencePrice * (isLong ? 1.015 : 0.985),
    [referencePrice, isLong],
  );

  const stopLossY = useSharedValue(
    priceToY(existingStopLoss || defaultStopLossPrice),
  );
  const takeProfitY = useSharedValue(
    priceToY(existingTakeProfit || defaultTakeProfitPrice),
  );

  const entryPriceY = useMemo(
    () => priceToY(referencePrice), // This will now return centerY due to our override
    [referencePrice, priceToY],
  );

  const currentPriceY = useMemo(
    () => priceToY(currentPrice),
    [currentPrice, priceToY],
  );

  const liquidationPriceY = useMemo(
    () => liquidationPrice ? priceToY(liquidationPrice) : null,
    [liquidationPrice, priceToY],
  );

  // Update shared values when zoom changes
  useEffect(() => {
    stopLossY.value = withTiming(priceToY(stopLossPrice || defaultStopLossPrice));
    takeProfitY.value = withTiming(priceToY(takeProfitPrice || defaultTakeProfitPrice));
  }, [priceRangeFactor, stopLossPrice, takeProfitPrice, defaultStopLossPrice, defaultTakeProfitPrice, priceToY]);

  const updateStopLoss = (price: number) => {
    setStopLossPrice(price);
  };
  const updateTakeProfit = (price: number) => {
    setTakeProfitPrice(price);
  };

  const zoomIn = () => {
    setPriceRangeFactor(prev => Math.max(0.01, prev * 0.7)); // Zoom in by 30%
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const zoomOut = () => {
    setPriceRangeFactor(prev => Math.min(0.2, prev * 1.4)); // Zoom out by 40%
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  type GestureContext = { startY: number };
  const createPanGestureHandler = (
    yValue: Animated.SharedValue<number>,
    priceUpdater: (price: number) => void,
    minY?: number,
    maxY?: number,
  ) => {
    return useAnimatedGestureHandler<
      PanGestureHandlerGestureEvent,
      GestureContext
    >({
      onStart: (_, ctx) => {
        ctx.startY = yValue.value;
        runOnJS(Haptics.impactAsync)(Haptics.ImpactFeedbackStyle.Light);
      },
      onActive: (event, ctx) => {
        const newY = ctx.startY + event.translationY;
        const constrainedY = Math.max(
          minY ?? 0, 
          Math.min(maxY ?? CHART_HEIGHT, newY)
        );
        yValue.value = constrainedY;
      },
      onEnd: () => {
        const newPrice = yToPrice(yValue.value);
        runOnJS(priceUpdater)(newPrice);
        runOnJS(Haptics.impactAsync)(Haptics.ImpactFeedbackStyle.Medium);
      },
    });
  };

  const clearStopLoss = () => {
    setStopLossPrice(null);
    // Reset to default position based on current price
    stopLossY.value = withTiming(priceToY(defaultStopLossPrice));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const clearTakeProfit = () => {
    setTakeProfitPrice(null);
    takeProfitY.value = withTiming(priceToY(defaultTakeProfitPrice));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  // Calculate constraints for gesture handlers
  // ✅ NEW CONSTRAINT LOGIC: Stop Loss can cross entry price but NOT current price
  const getStopLossConstraints = () => {
    if (isLong) {
      // For LONG positions: SL can go below entry price but can't go above current price
      const minY = currentPriceY; // Can't go above current price (higher Y = lower price)
      const maxY = liquidationPriceY !== null ? Math.min(CHART_HEIGHT, liquidationPriceY) : CHART_HEIGHT; // Can't go below liquidation price
      return { minY, maxY };
    } else {
      // For SHORT positions: SL can go above entry price but can't go below current price
      const minY = liquidationPriceY !== null ? Math.max(0, liquidationPriceY) : 0; // Can't go above liquidation price  
      const maxY = currentPriceY; // Can't go below current price (lower Y = higher price)
      return { minY, maxY };
    }
  };

  const getTakeProfitConstraints = () => {
    if (isLong) {
      const minY = 0; // Can go anywhere above entry price
      const maxY = entryPriceY; // Can't go below entry price
      return { minY, maxY };
    } else {
      const minY = liquidationPriceY !== null ? Math.max(0, liquidationPriceY) : entryPriceY; // Can't go above liquidation price
      const maxY = CHART_HEIGHT; // Can go anywhere below entry price
      return { minY, maxY };
    }
  };

  const stopLossConstraints = getStopLossConstraints();
  const takeProfitConstraints = getTakeProfitConstraints();

  const stopLossGestureHandler = createPanGestureHandler(
    stopLossY,
    updateStopLoss,
    stopLossConstraints.minY,
    stopLossConstraints.maxY,
  );
  const takeProfitGestureHandler = createPanGestureHandler(
    takeProfitY,
    updateTakeProfit,
    takeProfitConstraints.minY,
    takeProfitConstraints.maxY,
  );

  const derivedStopLossPrice = useDerivedValue(() => yToPrice(stopLossY.value));
  const derivedTakeProfitPrice = useDerivedValue(() =>
    yToPrice(takeProfitY.value),
  );

  const handleDone = async () => {
    // If called from LeverageDrawer, just return the values via callback
    if (isFromLeverageDrawer && onPricesSet) {
      onPricesSet(stopLossPrice, takeProfitPrice);
      navigation.goBack();
      return;
    }

    // Check if user is intentionally removing existing TPSL orders vs just canceling
    const hasExistingOrders = existingStopLoss || existingTakeProfit;
    const isRemovingOrders = hasExistingOrders && (!stopLossPrice && !takeProfitPrice);
    
    // If no new prices AND no existing orders to remove, just go back
    if (!stopLossPrice && !takeProfitPrice && !hasExistingOrders) {
      navigation.goBack();
      return;
    }

    try {
      setIsProcessing(true);
      
      // Use the same readiness check as the reducer - check unifiedDriftManager directly
      const driftService = unifiedDriftManager.isReady() 
        ? await unifiedDriftManager.waitForDriftService() 
        : null;

      if (!driftService) {
        throw new Error('Drift service not available');
      }

      // ✅ PRECISION FIX: Use precise BN amount if available, fallback to number
      const precisePositionSize = positionSizePrecise || positionSize;
      
      console.log('🔢 PRECISION DEBUG: Using position size for TPSL:', {
        positionSizePrecise: positionSizePrecise?.toString(),
        positionSizeNumber: positionSize,
        usingPrecise: !!positionSizePrecise,
        preciseAmount: typeof precisePositionSize === 'object' ? precisePositionSize.toString() : precisePositionSize
      });

      // ✅ OPTIMIZED: Use atomic TPSL update for maximum performance (75% faster)
      const results = await driftService.updateStopLossAndTakeProfitAtomic(
        marketIndex,
        precisePositionSize, // ✅ Use precise BN amount
        stopLossPrice || undefined,
        takeProfitPrice || undefined,
        'market',
      );

      console.log('✅ ATOMIC TPSL update completed:', results);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // Check if operation was successful
      if (!results.success) {
        throw new Error(results.error || 'Unknown error in TPSL update');
      }

      // ✅ IMMEDIATE CHART UPDATE: Force position refresh and wait for completion
      console.log('🔄 StopLossScreen: Triggering immediate position refresh for chart update');
      if (walletAddress) {
        const refreshPromise = dispatch(fetchUserPositions({ 
          walletAddress, 
          forceRefresh: true, 
          source: 'manual' 
        }));
        
        // ✅ CRITICAL FIX: Wait for Redux update before calling callback
        // This ensures chart gets updated position data WITH TP/SL prices
        refreshPromise.then(() => {
          console.log('📤 StopLossScreen: Redux updated, now calling onPricesSet for chart update');
          if (onPricesSet) {
            onPricesSet(stopLossPrice, takeProfitPrice);
          }
        }).catch((error) => {
          console.error('❌ Position refresh failed, calling callback anyway:', error);
          if (onPricesSet) {
            onPricesSet(stopLossPrice, takeProfitPrice);
          }
        });
      } else if (onPricesSet) {
        // No wallet address, call callback immediately
        onPricesSet(stopLossPrice, takeProfitPrice);
      }

      // Generate appropriate success message based on the action
      let successMessage = '';
      
      if (isRemovingOrders) {
        // User is removing existing orders - generate single consolidated message
        const removedItems = [];
        if (existingStopLoss && !stopLossPrice) {
          removedItems.push('SL');
        }
        if (existingTakeProfit && !takeProfitPrice) {
          removedItems.push('TP');
        }
        successMessage = `${removedItems.join(' & ')} removed from your ${isLong ? 'LONG' : 'SHORT'} ${symbol} position`;
      } else {
        // User is updating/placing orders - check for ACTUAL price changes, not just placed orders
        const orderTypes = [];
        let action = '';
        
        // Check if stop loss ACTUALLY changed (not just placed)
        const stopLossChanged = results.stopLossPlaced && (
          !existingStopLoss || // New SL being placed
          Math.abs((existingStopLoss || 0) - (stopLossPrice || 0)) > 0.0001 // Price changed significantly
        );
        
        // Check if take profit ACTUALLY changed (not just placed)  
        const takeProfitChanged = results.takeProfitPlaced && (
          !existingTakeProfit || // New TP being placed
          Math.abs((existingTakeProfit || 0) - (takeProfitPrice || 0)) > 0.0001 // Price changed significantly
        );
        
        // Only add to notification if there was an actual change
        if (stopLossChanged) {
          orderTypes.push('SL');
        }
        if (takeProfitChanged) {
          orderTypes.push('TP');
        }
        
        // Determine action based on what happened
        const hasExistingOrders = existingStopLoss || existingTakeProfit;
        if (hasExistingOrders && orderTypes.length > 0) {
          action = 'updated';
        } else if (orderTypes.length > 0) {
          action = 'placed';
        }
        
        // Only show notification if something actually changed
        if (orderTypes.length > 0) {
          successMessage = `${orderTypes.join(' & ')} ${action} for your ${isLong ? 'LONG' : 'SHORT'} ${symbol} position`;
        } else {
          // No actual changes - show a generic success message
          successMessage = `Orders processed for your ${isLong ? 'LONG' : 'SHORT'} ${symbol} position`;
        }
      }

      // Show enhanced toast notification with performance info
      setToastMessage(successMessage);
      setToastVisible(true);

      // Navigate back after toast is shown (callback already called above for immediate chart update)
      setTimeout(() => {
        navigation.goBack();
      }, 2000);
    } catch (error) {
      console.error('Error updating TPSL orders:', error);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

      let errorMessage = 'Failed to update TPSL orders';
      if (error instanceof Error) {
        errorMessage = error.message;
      }

      // Show error toast notification
      dispatch(showErrorNotification({
        message: errorMessage
      }));
    } finally {
      setIsProcessing(false);
    }
  };

  const getPercentageFromEntry_worklet = (price: number) => {
    'worklet';
    if (!referencePrice) return '';
    const percentage = ((price - referencePrice) / referencePrice) * 100;
    return `${percentage > 0 ? '+' : ''}${percentage.toFixed(2)}%`;
  };

  const priceScale = useMemo(() => {
    const prices = [];
    const numLabels = 10;
    const priceStep = (maxPrice - minPrice) / (numLabels - 1);
    for (let i = 0; i < numLabels; i++) {
      prices.push(maxPrice - i * priceStep);
    }
    return prices;
  }, [maxPrice, minPrice]);

  const renderHeader = () => (
    <AppHeader
      leftComponent={
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Icons.ArrowLeft width={24} height={24} color={COLORS.white} />
        </TouchableOpacity>
      }
      title={`${isLong ? 'LONG' : 'SHORT'} ${symbol}`}
      showBackButton={false}
      rightComponent={<View />}
      style={{ paddingTop: 40 }}
    />
  );

  const ZoomControls = () => (
    <View style={styles.zoomControls}>
      <TouchableOpacity onPress={zoomOut} style={styles.zoomButton}>
        <Text style={styles.zoomButtonText}>−</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={zoomIn} style={styles.zoomButton}>
        <Text style={styles.zoomButtonText}>+</Text>
      </TouchableOpacity>
    </View>
  );

  const DraggableLine = ({
    y,
    gestureHandler,
    color,
    label,
    derivedPrice,
    onClear,
  }: any) => {
    const animatedStyle = useAnimatedStyle(() => ({
      transform: [{ translateY: y.value }],
    }));

    const animatedPriceText = useDerivedValue(() => {
      'worklet';
      return `$${derivedPrice.value.toFixed(4)}`;
    });

    const animatedPercentageText = useDerivedValue(() => {
      'worklet';
      return getPercentageFromEntry_worklet(derivedPrice.value);
    });

    return (
      <PanGestureHandler onGestureEvent={gestureHandler}>
        <Animated.View style={[styles.draggableContainer, animatedStyle]}>
          <View style={styles.line}>
            <View style={[styles.labelPill, { backgroundColor: color }]}>
              <TapGestureHandler onActivated={onClear}>
                <View style={styles.pillClearButton}>
                  <Icons.CloseIcon size={12} color={COLORS.white} />
                </View>
              </TapGestureHandler>
              <Text style={styles.pillLabel}>{label}: </Text>
              <ReText
                text={animatedPercentageText}
                style={styles.pillPercentage}
              />
            </View>

            <View style={styles.dashedLineContainer}>
              <DashedLine />
            </View>

            <View style={[styles.pricePill, { backgroundColor: color }]}>
              <ReText text={animatedPriceText} style={styles.pricePillText} />
            </View>
          </View>
        </Animated.View>
      </PanGestureHandler>
    );
  };

  const EntryLine = () => (
    <View style={[styles.draggableContainer, { top: entryPriceY - 16, zIndex: -1 }]}>
      <View style={styles.line}>
        <View
          style={[
            styles.labelPill,
            { backgroundColor: 'rgba(136, 142, 158, 0.9)' },
          ]}
        >
          <Text style={styles.pillLabel}>Entry Price</Text>
        </View>

        <View style={styles.dashedLineContainer}>
          <DashedLine />
        </View>

        <View
          style={[
            styles.pricePill,
            { backgroundColor: 'rgba(136, 142, 158, 0.9)' },
          ]}
        >
          <Text style={styles.pricePillText}>${referencePrice.toFixed(4)}</Text>
        </View>
      </View>
    </View>
  );

  const CurrentPriceLine = () => (
    <View style={[styles.minimalLineContainer, { top: currentPriceY }]}>
      <View style={[styles.minimalLine, { backgroundColor: COLORS.brandPrimary + '80' }]} />
      <View style={styles.minimalLabel}>
        <Text style={[styles.minimalLabelText, { color: COLORS.brandPrimary }]}>
          Current ${currentPrice.toFixed(2)}
        </Text>
      </View>
    </View>
  );

  const LiquidationPriceLine = () => {
    if (!liquidationPrice || liquidationPriceY === null) return null;
    
    return (
      <View style={[styles.minimalLineContainer, { top: liquidationPriceY }]}>
        <View style={[styles.minimalLine, { backgroundColor: COLORS.errorRed + '80' }]} />
        <View style={styles.minimalLabel}>
          <Text style={[styles.minimalLabelText, { color: COLORS.errorRed }]}>
            Liquidation ${liquidationPrice.toFixed(2)}
          </Text>
        </View>
      </View>
    );
  };

  const takeProfitZoneStyle = useAnimatedStyle(() => {
    const height = takeProfitPrice !== null 
      ? (isLong ? entryPriceY - takeProfitY.value : takeProfitY.value - entryPriceY)
      : 0;
    return {
      position: 'absolute',
      top: isLong ? takeProfitY.value : entryPriceY,
      width: '100%',
      height: height > 0 ? height : 0,
      backgroundColor: 'rgba(46, 189, 107, 0.15)', // Always green for take profit
      zIndex: -2,
    };
  });

  const stopLossZoneStyle = useAnimatedStyle(() => {
    const height = stopLossPrice !== null 
      ? (isLong ? stopLossY.value - entryPriceY : entryPriceY - stopLossY.value)
      : 0;
    return {
      position: 'absolute',
      top: isLong ? entryPriceY : stopLossY.value,
      width: '100%',
      height: height > 0 ? height : 0,
      backgroundColor: 'rgba(239, 68, 68, 0.15)', // Always red for stop loss
      zIndex: -2,
    };
  });

  const TAKE_PROFIT_COLOR = 'rgba(26, 67, 54, 0.85)';
  const STOP_LOSS_COLOR = 'rgba(93, 34, 42, 0.85)';
  const TAKE_PROFIT_TEXT_COLOR = '#2EBD6B';
  const STOP_LOSS_TEXT_COLOR = '#EF4444';

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <CustomToast
        message={toastMessage}
        isVisible={toastVisible}
        onHide={() => setToastVisible(false)}
      />
      {renderHeader()}
      <View style={styles.content}>
        <View style={styles.priceScaleContainer}>
          {priceScale.map((price, index) => (
            <Text key={index} style={styles.priceScaleLabel}>
              ${price.toFixed(2)}
            </Text>
          ))}
        </View>
        <View style={styles.chartContainer}>
          <View style={styles.gridContainer}>
            {priceScale.map((_, index) => (
              <View key={index} style={styles.gridLine} />
            ))}
          </View>

          <Animated.View style={takeProfitZoneStyle} />
          <Animated.View style={stopLossZoneStyle} />

          <EntryLine />
          <CurrentPriceLine />
          <LiquidationPriceLine />

          <DraggableLine
            y={takeProfitY}
            gestureHandler={takeProfitGestureHandler}
            color={TAKE_PROFIT_COLOR}
            label="Take Profit"
            derivedPrice={derivedTakeProfitPrice}
            onClear={clearTakeProfit}
          />
          <DraggableLine
            y={stopLossY}
            gestureHandler={stopLossGestureHandler}
            color={STOP_LOSS_COLOR}
            label="Stop Loss"
            derivedPrice={derivedStopLossPrice}
            onClear={clearStopLoss}
          />
        </View>
      </View>

      <View style={styles.bottomSection}>
        {/* Clean Header with Entry Price & Zoom */}
        <View style={styles.cleanHeader}>
          <View style={styles.entryPriceContainer}>
            <Text style={styles.entryLabel}>Entry Price</Text>
            <Text style={styles.entryValue}>${referencePrice.toFixed(4)}</Text>
          </View>
          <View style={styles.zoomSection}>
            <Text style={styles.zoomLabel}>Scale</Text>
            <ZoomControls />
          </View>
        </View>

        {/* Elegant SL/TP Cards Row */}
        <View style={styles.elegantCardsRow}>
          {isLong ? (
            <>
              {/* Stop Loss Card (Left for Long) */}
              <View style={[styles.elegantCard, { borderColor: STOP_LOSS_TEXT_COLOR }]}>
                <View style={styles.cardHeader}>
                  <View style={[styles.elegantIcon, { backgroundColor: STOP_LOSS_COLOR }]}>
                    <Text style={styles.elegantIconText}>SL</Text>
                  </View>
                  <Text style={styles.cardLabel}>Stop Loss</Text>
                </View>
                <View style={styles.cardContent}>
                  <Text style={[styles.elegantPrice, { color: STOP_LOSS_TEXT_COLOR }]}>
                    {stopLossPrice !== null ? `$${stopLossPrice.toFixed(4)}` : 'Not set'}
                  </Text>
                  {stopLossPrice !== null && (
                    <Text style={styles.elegantPercent}>
                      {((stopLossPrice - referencePrice) / referencePrice * 100).toFixed(2)}%
                    </Text>
                  )}
                </View>
                {stopLossPrice !== null && (
                  <TouchableOpacity onPress={clearStopLoss} style={styles.elegantClearButton}>
                    <Icons.CloseIcon size={12} color={COLORS.greyMid} />
                  </TouchableOpacity>
                )}
              </View>

              {/* Take Profit Card (Right for Long) */}
              <View style={[styles.elegantCard, { borderColor: TAKE_PROFIT_TEXT_COLOR }]}>
                <View style={styles.cardHeader}>
                  <View style={[styles.elegantIcon, { backgroundColor: TAKE_PROFIT_COLOR }]}>
                    <Text style={styles.elegantIconText}>TP</Text>
                  </View>
                  <Text style={styles.cardLabel}>Take Profit</Text>
                </View>
                <View style={styles.cardContent}>
                  <Text style={[styles.elegantPrice, { color: TAKE_PROFIT_TEXT_COLOR }]}>
                    {takeProfitPrice !== null ? `$${takeProfitPrice.toFixed(4)}` : 'Not set'}
                  </Text>
                  {takeProfitPrice !== null && (
                    <Text style={styles.elegantPercent}>
                      {((takeProfitPrice - referencePrice) / referencePrice * 100).toFixed(2)}%
                    </Text>
                  )}
                </View>
                {takeProfitPrice !== null && (
                  <TouchableOpacity onPress={clearTakeProfit} style={styles.elegantClearButton}>
                    <Icons.CloseIcon size={12} color={COLORS.greyMid} />
                  </TouchableOpacity>
                )}
              </View>
            </>
          ) : (
            <>
              {/* Take Profit Card (Left for Short - profits when price goes down) */}
              <View style={[styles.elegantCard, { borderColor: TAKE_PROFIT_TEXT_COLOR }]}>
                <View style={styles.cardHeader}>
                  <View style={[styles.elegantIcon, { backgroundColor: TAKE_PROFIT_COLOR }]}>
                    <Text style={styles.elegantIconText}>TP</Text>
                  </View>
                  <Text style={styles.cardLabel}>Take Profit</Text>
                </View>
                <View style={styles.cardContent}>
                  <Text style={[styles.elegantPrice, { color: TAKE_PROFIT_TEXT_COLOR }]}>
                    {takeProfitPrice !== null ? `$${takeProfitPrice.toFixed(4)}` : 'Not set'}
                  </Text>
                  {takeProfitPrice !== null && (
                    <Text style={styles.elegantPercent}>
                      {((takeProfitPrice - referencePrice) / referencePrice * 100).toFixed(2)}%
                    </Text>
                  )}
                </View>
                {takeProfitPrice !== null && (
                  <TouchableOpacity onPress={clearTakeProfit} style={styles.elegantClearButton}>
                    <Icons.CloseIcon size={12} color={COLORS.greyMid} />
                  </TouchableOpacity>
                )}
              </View>

              {/* Stop Loss Card (Right for Short - losses when price goes up) */}
              <View style={[styles.elegantCard, { borderColor: STOP_LOSS_TEXT_COLOR }]}>
                <View style={styles.cardHeader}>
                  <View style={[styles.elegantIcon, { backgroundColor: STOP_LOSS_COLOR }]}>
                    <Text style={styles.elegantIconText}>SL</Text>
                  </View>
                  <Text style={styles.cardLabel}>Stop Loss</Text>
                </View>
                <View style={styles.cardContent}>
                  <Text style={[styles.elegantPrice, { color: STOP_LOSS_TEXT_COLOR }]}>
                    {stopLossPrice !== null ? `$${stopLossPrice.toFixed(4)}` : 'Not set'}
                  </Text>
                  {stopLossPrice !== null && (
                    <Text style={styles.elegantPercent}>
                      {((stopLossPrice - referencePrice) / referencePrice * 100).toFixed(2)}%
                    </Text>
                  )}
                </View>
                {stopLossPrice !== null && (
                  <TouchableOpacity onPress={clearStopLoss} style={styles.elegantClearButton}>
                    <Icons.CloseIcon size={12} color={COLORS.greyMid} />
                  </TouchableOpacity>
                )}
              </View>
            </>
          )}
        </View>

        {/* Elegant Done Button */}
        <TouchableOpacity
          style={[styles.elegantDoneButton, isProcessing && styles.doneButtonDisabled]}
          onPress={handleDone}
          disabled={isProcessing}
        >
          {isProcessing ? (
            <ActivityIndicator color={COLORS.brandPrimary} size="small" />
          ) : (
            <Text style={styles.elegantDoneButtonText}>Confirm</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  backButton: {
    padding: 8,
  },
  content: {
    flex: 1,
    position: 'relative',
    marginTop: 80, // Increased to account for header height
    paddingTop: 20,
  },
  chartContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    height: CHART_HEIGHT,
  },
  gridContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '100%',
    justifyContent: 'space-between',
    zIndex: -3,
    paddingRight: PRICE_SCALE_WIDTH,
  },
  gridLine: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  priceScaleContainer: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: PRICE_SCALE_WIDTH,
    height: CHART_HEIGHT,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingLeft: 8,
  },
  priceScaleLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
  },
  draggableContainer: {
    position: 'absolute',
    width: '100%',
    height: 32,
    justifyContent: 'center',
    top: -16,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  labelPill: {
    borderRadius: 16,
    paddingLeft: 8,
    paddingRight: 12,
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 16,
  },
  pillClearButton: {
    padding: 4,
    marginRight: 4,
  },
  pillLabel: {
    color: COLORS.white,
    fontWeight: '600',
    fontSize: TYPOGRAPHY.size.sm,
  },
  pillPercentage: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: '600',
  },
  dashedLineContainer: {
    flex: 1,
    marginHorizontal: 8,
    overflow: 'hidden',
  },
  pricePill: {
    borderRadius: 16,
    paddingHorizontal: 12,
    height: 32,
    justifyContent: 'center',
    marginRight: 16,
  },
  pricePillText: {
    color: COLORS.white,
    fontWeight: '600',
    fontSize: TYPOGRAPHY.size.sm,
  },
  bottomSection: {
    padding: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderColor: COLORS.borderDarkColor,
    backgroundColor: COLORS.background,
  },
  cleanHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  entryPriceContainer: {
    alignItems: 'flex-start',
  },
  entryLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: '500',
    marginBottom: 2,
  },
  entryValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  zoomSection: {
    alignItems: 'flex-end',
  },
  zoomLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: '500',
    marginBottom: 4,
  },
  elegantCardsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  elegantCard: {
    flex: 1,
    backgroundColor: COLORS.lightBackground,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  elegantIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  elegantIconText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xxs,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  cardLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: '500',
    flex: 1,
  },
  cardContent: {
    marginBottom: 4,
  },
  elegantPrice: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    marginBottom: 2,
  },
  elegantPercent: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: '500',
  },
  elegantClearButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.borderDarkColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  elegantDoneButton: {
    borderRadius: 12,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brandPrimaryLight,
    borderWidth: 1,
    borderColor: COLORS.brandPrimaryBorder,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  doneButtonDisabled: {
    opacity: 0.5,
  },
  elegantDoneButtonText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.brandPrimary,
  },
  toastContainer: {
    position: 'absolute',
    top: 60,
    left: 20,
    right: 20,
    zIndex: 1000,
  },
  toastContent: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(26, 67, 54, 0.95)',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
    borderWidth: 1,
    borderColor: 'rgba(46, 189, 107, 0.3)',
  },
  toastIconContainer: {
    marginRight: 12,
  },
  toastText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    flex: 1,
  },
  zoomControls: {
    flexDirection: 'row',
    gap: 6,
  },
  zoomButton: {
    width: 32,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.lightBackground,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    lineHeight: 16,
  },
  minimalLineContainer: {
    position: 'absolute',
    width: '100%',
    height: 1,
    zIndex: -2,
  },
  minimalLine: {
    width: '100%',
    height: 1,
  },
  minimalLabel: {
    position: 'absolute',
    right: PRICE_SCALE_WIDTH + 8,
    top: -8,
    backgroundColor: COLORS.background + 'E6', // 90% opacity background
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  minimalLabelText: {
    fontSize: TYPOGRAPHY.size.xxs,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
});
