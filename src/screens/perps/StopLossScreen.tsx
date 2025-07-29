import React, { useState, useCallback, useMemo } from 'react';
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
import { showErrorNotification } from '@/shared/state/notification/reducer';

const { height: screenHeight, width: screenWidth } = Dimensions.get('window');
const CHART_HEIGHT = screenHeight * 0.55;
const PRICE_RANGE_FACTOR = 0.15; // 15% above and below current price
const PRICE_SCALE_WIDTH = 80;

interface StopLossScreenParams {
  marketIndex: number;
  currentPrice: number;
  positionSize: number;
  isLong: boolean;
  symbol: string;
  existingStopLoss?: number | null;
  existingTakeProfit?: number | null;
  onPricesSet?: (stopLoss: number | null, takeProfit: number | null) => void;
  isFromLeverageDrawer?: boolean;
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
  const {
    marketIndex,
    currentPrice,
    positionSize,
    isLong,
    symbol,
    existingStopLoss,
    existingTakeProfit,
    onPricesSet,
    isFromLeverageDrawer,
  } = (route.params as StopLossScreenParams) || {};

  const { driftService } = useDrift();
  const [isProcessing, setIsProcessing] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const maxPrice = currentPrice * (1 + PRICE_RANGE_FACTOR);
  const minPrice = currentPrice * (1 - PRICE_RANGE_FACTOR);

  const priceToY = useCallback(
    (price: number) => {
      'worklet';
      const y =
        CHART_HEIGHT -
        ((price - minPrice) / (maxPrice - minPrice)) * CHART_HEIGHT;
      return Math.max(0, Math.min(CHART_HEIGHT, y));
    },
    [minPrice, maxPrice],
  );

  const yToPrice = (y: number) => {
    'worklet';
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

  const defaultStopLossPrice = useMemo(
    () => currentPrice * (isLong ? 0.95 : 1.05),
    [currentPrice, isLong],
  );
  const defaultTakeProfitPrice = useMemo(
    () => currentPrice * (isLong ? 1.05 : 0.95),
    [currentPrice, isLong],
  );

  const stopLossY = useSharedValue(
    priceToY(existingStopLoss || defaultStopLossPrice),
  );
  const takeProfitY = useSharedValue(
    priceToY(existingTakeProfit || defaultTakeProfitPrice),
  );

  const marketPriceY = useMemo(
    () => priceToY(currentPrice),
    [currentPrice, priceToY],
  );

  const updateStopLoss = (price: number) => {
    setStopLossPrice(price);
  };
  const updateTakeProfit = (price: number) => {
    setTakeProfitPrice(price);
  };

  type GestureContext = { startY: number };
  const createPanGestureHandler = (
    yValue: Animated.SharedValue<number>,
    priceUpdater: (price: number) => void,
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
        yValue.value = Math.max(0, Math.min(CHART_HEIGHT, newY));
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
    stopLossY.value = withTiming(priceToY(defaultStopLossPrice));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const clearTakeProfit = () => {
    setTakeProfitPrice(null);
    takeProfitY.value = withTiming(priceToY(defaultTakeProfitPrice));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const stopLossGestureHandler = createPanGestureHandler(
    stopLossY,
    updateStopLoss,
  );
  const takeProfitGestureHandler = createPanGestureHandler(
    takeProfitY,
    updateTakeProfit,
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

      // ✅ OPTIMIZED: Use atomic TPSL update for maximum performance (75% faster)
      const results = await driftService.updateStopLossAndTakeProfitAtomic(
        marketIndex,
        positionSize,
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

      // Generate appropriate success message based on the action
      let successMessage = '';
      
      if (isRemovingOrders) {
        // User is removing existing orders
        successMessage = `Removed existing TPSL orders (cancelled ${results.cancelledOrders})`;
      } else {
        // User is updating/placing orders
        const orderTypes = [];
        if (results.stopLossPlaced) orderTypes.push('stop loss');
        if (results.takeProfitPlaced) orderTypes.push('take profit');

        if (results.cancelledOrders > 0) {
          successMessage = `⚡ Updated ${orderTypes.join(' and ')} order(s) in ONE transaction (cancelled ${results.cancelledOrders} existing)`;
        } else {
          successMessage = `⚡ Successfully placed ${orderTypes.join(' and ')} order(s) in ONE transaction`;
        }
      }

      // Show enhanced toast notification with performance info
      setToastMessage(successMessage);
      setToastVisible(true);

      // Call the callback to refresh positions before navigating back
      if (onPricesSet) {
        console.log('Calling onPricesSet after successful order placement');
        onPricesSet(stopLossPrice, takeProfitPrice);
      }

      // Navigate back after toast is shown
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

  const getPercentageFromCurrent_worklet = (price: number) => {
    'worklet';
    if (!currentPrice) return '';
    const percentage = ((price - currentPrice) / currentPrice) * 100;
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
      return getPercentageFromCurrent_worklet(derivedPrice.value);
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

  const MarketLine = () => (
    <View style={[styles.draggableContainer, { top: marketPriceY, zIndex: -1 }]}>
      <View style={styles.line}>
        <View
          style={[
            styles.labelPill,
            { backgroundColor: 'rgba(136, 142, 158, 0.9)' },
          ]}
        >
          <Text style={styles.pillLabel}>Market Price</Text>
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
          <Text style={styles.pricePillText}>${currentPrice.toFixed(4)}</Text>
        </View>
      </View>
    </View>
  );

  const takeProfitZoneStyle = useAnimatedStyle(() => {
    const height =
      takeProfitPrice !== null ? marketPriceY - takeProfitY.value : 0;
    return {
      position: 'absolute',
      top: takeProfitY.value,
      width: '100%',
      height: height > 0 ? height : 0,
      backgroundColor: isLong
        ? 'rgba(46, 189, 107, 0.15)'
        : 'rgba(239, 68, 68, 0.15)',
      zIndex: -2,
    };
  });

  const stopLossZoneStyle = useAnimatedStyle(() => {
    const height =
      stopLossPrice !== null ? stopLossY.value - marketPriceY : 0;
    return {
      position: 'absolute',
      top: marketPriceY,
      width: '100%',
      height: height > 0 ? height : 0,
      backgroundColor: isLong
        ? 'rgba(239, 68, 68, 0.15)'
        : 'rgba(46, 189, 107, 0.15)',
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

          <MarketLine />

          <DraggableLine
            y={takeProfitY}
            gestureHandler={takeProfitGestureHandler}
            color={isLong ? TAKE_PROFIT_COLOR : STOP_LOSS_COLOR}
            label="Take Profit"
            derivedPrice={derivedTakeProfitPrice}
            onClear={clearTakeProfit}
          />
          <DraggableLine
            y={stopLossY}
            gestureHandler={stopLossGestureHandler}
            color={isLong ? STOP_LOSS_COLOR : TAKE_PROFIT_COLOR}
            label="Stop Loss"
            derivedPrice={derivedStopLossPrice}
            onClear={clearStopLoss}
          />
        </View>
      </View>

      <View style={styles.bottomSection}>
        <View style={styles.summaryContainer}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Stop Loss</Text>
            <View style={styles.summaryValueContainer}>
              <Text
                style={[
                  styles.summaryValue,
                  { color: isLong ? STOP_LOSS_TEXT_COLOR : TAKE_PROFIT_TEXT_COLOR },
                ]}
              >
                {stopLossPrice !== null
                  ? `$${stopLossPrice.toFixed(2)}`
                  : 'Not set'}
              </Text>
              {stopLossPrice !== null && (
                <TouchableOpacity
                  onPress={clearStopLoss}
                  style={styles.clearButton}
                >
                  <Icons.CloseIcon size={16} color={COLORS.greyMid} />
                </TouchableOpacity>
              )}
            </View>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Take Profit</Text>
            <View style={styles.summaryValueContainer}>
              <Text
                style={[
                  styles.summaryValue,
                  { color: isLong ? TAKE_PROFIT_TEXT_COLOR : STOP_LOSS_TEXT_COLOR },
                ]}
              >
                {takeProfitPrice !== null
                  ? `$${takeProfitPrice.toFixed(2)}`
                  : 'Not set'}
              </Text>
              {takeProfitPrice !== null && (
                <TouchableOpacity
                  onPress={clearTakeProfit}
                  style={styles.clearButton}
                >
                  <Icons.CloseIcon size={16} color={COLORS.greyMid} />
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
        <TouchableOpacity
          style={[styles.doneButton, isProcessing && styles.doneButtonDisabled]}
          onPress={handleDone}
          disabled={isProcessing}
        >
          {isProcessing ? (
            <ActivityIndicator color="#4DD0E1" size="small" />
          ) : (
            <Text style={styles.doneButtonText}>Done</Text>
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
    marginTop: 20,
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
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    backgroundColor: COLORS.background,
  },
  summaryContainer: {
    marginBottom: 20,
    // backgroundColor: COLORS.brandTertiary,
    borderRadius: 12,
    padding: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  summaryLabel: {
    color: COLORS.greyLight,
    fontSize: TYPOGRAPHY.size.md,
  },
  summaryValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryValue: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: 'bold',
  },
  clearButton: {
    padding: 4,
    marginLeft: 12,
  },
  doneButton: {
    borderRadius: 12,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(77, 208, 225, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(77, 208, 225, 0.3)',
  },
  doneButtonDisabled: {
    opacity: 0.5,
  },
  doneButtonText: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: '#4DD0E1',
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
});
