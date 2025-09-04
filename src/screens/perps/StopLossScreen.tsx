import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Alert,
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
import { UnifiedButton } from '@/shared/components/UnifiedButton/UnifiedButton';
import { ButtonVariant, ButtonSize } from '@/shared/components/UnifiedButton/types';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import { fetchUserPositions } from '@/shared/state/perpsPositions/reducer';
import { useToast } from '@/shared/contexts/ToastContext';
import { BN } from '@drift-labs/sdk';

const { height: screenHeight, width: screenWidth } = Dimensions.get('window');
const CHART_HEIGHT = screenHeight * 0.55;
const DEFAULT_PRICE_RANGE_FACTOR = 0.04; // 4% above and below current price
// Dynamic width will be calculated based on price length
// Ensure sliders remain visible above bottom section
const BOTTOM_MARGIN = 40; // Space to keep sliders visible above bottom section
const MAX_SLIDER_Y = CHART_HEIGHT - BOTTOM_MARGIN;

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
  const { showToast } = useToast();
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
    Math.min(MAX_SLIDER_Y, priceToY(existingStopLoss || defaultStopLossPrice)),
  );
  const takeProfitY = useSharedValue(
    Math.min(MAX_SLIDER_Y, priceToY(existingTakeProfit || defaultTakeProfitPrice)),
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
    stopLossY.value = withTiming(Math.min(MAX_SLIDER_Y, priceToY(stopLossPrice || defaultStopLossPrice)));
    takeProfitY.value = withTiming(Math.min(MAX_SLIDER_Y, priceToY(takeProfitPrice || defaultTakeProfitPrice)));
  }, [priceRangeFactor, stopLossPrice, takeProfitPrice, defaultStopLossPrice, defaultTakeProfitPrice, priceToY]);

  const updateStopLoss = (price: number) => {
    setStopLossPrice(price);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };
  const updateTakeProfit = (price: number) => {
    setTakeProfitPrice(price);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const zoomIn = () => {
    setPriceRangeFactor(prev => Math.max(0.002, prev * 0.7)); // Zoom in by 30%, allow up to 0.2% range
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
    stopLossY.value = withTiming(Math.min(MAX_SLIDER_Y, priceToY(defaultStopLossPrice)));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const clearTakeProfit = () => {
    setTakeProfitPrice(null);
    takeProfitY.value = withTiming(Math.min(MAX_SLIDER_Y, priceToY(defaultTakeProfitPrice)));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  // Calculate constraints for gesture handlers
  // ✅ NEW CONSTRAINT LOGIC: Stop Loss can cross entry price but NOT current price
  const getStopLossConstraints = () => {
    if (isLong) {
      // For LONG positions: SL can go below entry price but can't go above current price
      const minY = currentPriceY; // Can't go above current price (higher Y = lower price)
      const maxY = liquidationPriceY !== null 
        ? Math.min(MAX_SLIDER_Y, liquidationPriceY) 
        : MAX_SLIDER_Y; // Can't go below liquidation price or bottom section
      return { minY, maxY };
    } else {
      // For SHORT positions: SL can go above entry price but can't go below current price
      const minY = liquidationPriceY !== null ? Math.max(0, liquidationPriceY) : 0; // Can't go above liquidation price  
      const maxY = Math.min(MAX_SLIDER_Y, currentPriceY); // Can't go below current price or bottom section
      return { minY, maxY };
    }
  };

  const getTakeProfitConstraints = () => {
    if (isLong) {
      // For LONG: TP should be above entry price AND above current price
      const minY = 0; // Can go to top of chart
      const maxY = Math.min(entryPriceY, currentPriceY); // Can't go below entry price OR current price
      return { minY, maxY };
    } else {
      // For SHORT: TP should be below entry price AND below current price
      const minY = Math.max(
        currentPriceY, // Can't go above current price
        liquidationPriceY !== null ? liquidationPriceY : entryPriceY // Can't go above liquidation price
      );
      const maxY = MAX_SLIDER_Y; // Can't go below bottom section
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
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      navigation.goBack();
      return;
    }

    // Check if user is intentionally removing existing TPSL orders vs just canceling
    const hasExistingOrders = existingStopLoss || existingTakeProfit;
    const isRemovingOrders = hasExistingOrders && (!stopLossPrice && !takeProfitPrice);
    
    // If no new prices AND no existing orders to remove, just go back
    if (!stopLossPrice && !takeProfitPrice && !hasExistingOrders) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      navigation.goBack();
      return;
    }

    // ✅ NEW: Generate optimistic ID in outer scope for error handling
    const optimisticId = `tpsl_${marketIndex}_${Date.now()}`;
    
    try {
      setIsProcessing(true);
      
      // ✅ NEW: Optimistic TPSL update for immediate UI feedback
      if (walletAddress) {
        const { addOptimisticTPSL } = require('@/shared/state/perpsPositions');
        dispatch(addOptimisticTPSL({
          walletAddress,
          marketIndex,
          stopLossPrice: stopLossPrice || undefined,
          takeProfitPrice: takeProfitPrice || undefined,
          optimisticId
        }));
        console.log(`⚡ Added optimistic TPSL update for immediate UI feedback`);
        
        // ✅ IMMEDIATE CALLBACK: Call onPricesSet immediately for instant UI updates
        if (onPricesSet) {
          onPricesSet(stopLossPrice, takeProfitPrice);
          console.log(`⚡ Called onPricesSet immediately with optimistic data:`, {
            stopLossPrice,
            takeProfitPrice,
            marketIndex,
            timestamp: Date.now()
          });
        }
      }
      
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

      // ✅ CRITICAL FIX: Delay optimistic confirmation to keep optimistic state during propagation
      if (walletAddress) {
        setTimeout(() => {
          const { confirmOptimisticTPSL } = require('@/shared/state/perpsPositions');
          dispatch(confirmOptimisticTPSL({
            walletAddress,
            marketIndex,
            optimisticId,
            success: true
          }));
          console.log(`✅ Confirmed optimistic TPSL update ${optimisticId} (delayed for propagation)`);
        }, 1500); // 1.5 second delay to keep optimistic state during blockchain propagation
      }

      // ✅ ENHANCED: Dual-track updates - immediate callback + background refresh
      if (walletAddress) {
        // ✅ CRITICAL FIX: Longer delay for background refresh to allow blockchain propagation
        setTimeout(async () => {
          try {
            console.log('🔄 StopLossScreen: Background TPSL cache refresh (delayed for propagation)...');
            
            // Fetch fresh TPSL orders in background
            const { fetchTPSLOrders } = require('@/shared/state/perpsPositions');
            const tpslResultAction = await dispatch(fetchTPSLOrders({ 
              walletAddress, 
              forceRefresh: true 
            }));
            
            if (fetchTPSLOrders.fulfilled.match(tpslResultAction)) {
              console.log('✅ Background TPSL orders refresh completed');
              
              // Optional: trigger positions refresh to ensure full integration
              dispatch(fetchUserPositions({ 
                walletAddress, 
                forceRefresh: true, 
                source: 'background' 
              }));
            }
          } catch (error) {
            console.warn('⚠️ Background TPSL refresh failed (non-critical):', error);
          }
        }, 3000); // 3 second delay to ensure blockchain propagation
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
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      // ✅ CRITICAL UX FIX: Navigate back IMMEDIATELY after TPSL order confirmed
      // Don't wait - user expects instant feedback after successful API call
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      navigation.goBack();
    } catch (error) {
      console.error('Error updating TPSL orders:', error);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

      // ✅ NEW: Rollback optimistic TPSL update on error
      if (walletAddress && optimisticId) {
        const { confirmOptimisticTPSL } = require('@/shared/state/perpsPositions');
        dispatch(confirmOptimisticTPSL({
          walletAddress,
          marketIndex,
          optimisticId,
          success: false,
          errorMessage: error instanceof Error ? error.message : 'Unknown error'
        }));
        console.log(`❌ Rolled back optimistic TPSL update ${optimisticId}`);
      }

      let errorMessage = 'Failed to update TPSL orders';
      if (error instanceof Error) {
        errorMessage = error.message;
      }

      // Show error toast notification
      showToast(errorMessage, true, false);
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

  // Calculate dynamic width based on the longest price string
  const priceScaleWidth = useMemo(() => {
    const longestPrice = Math.max(...priceScale.map(price => 
      `$${price.toFixed(2)}`.length
    ));
    // Base width + character width * number of characters + padding
    return Math.max(60, longestPrice * 8 + 16);
  }, [priceScale]);

  const renderHeader = () => (
    <AppHeader
      title='Set TP/SL'
      showBackButton={true}
      style={{ paddingTop: 20 }}
    />
  );



  interface DraggableLineProps {
    y: Animated.SharedValue<number>;
    gestureHandler: any;
    color: string;
    label: string;
    derivedPrice: Animated.DerivedValue<number>;
    onClear: () => void;
    isSet: boolean;
  }

  const DraggableLine = ({
    y,
    gestureHandler,
    color,
    label,
    derivedPrice,
    onClear,
    isSet,
  }: DraggableLineProps) => {
    const animatedStyle = useAnimatedStyle(() => ({
      transform: [{ translateY: y.value }],
    }));

    const animatedPriceText = useDerivedValue(() => {
      'worklet';
      return isSet ? `$${derivedPrice.value.toFixed(4)}` : 'Set Value';
    });

    const animatedPercentageText = useDerivedValue(() => {
      'worklet';
      return isSet ? getPercentageFromEntry_worklet(derivedPrice.value) : '';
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
    <View
      style={[styles.draggableContainer, {top: entryPriceY - 16, zIndex: -1}]}>
      <View style={styles.line}>
        <View style={[styles.labelPill, {backgroundColor: COLORS.greyDark}]}>
          <Text style={styles.pillLabel}>Entry Price</Text>
        </View>

        <View style={styles.dashedLineContainer}>
          <DashedLine />
        </View>

        <View style={[styles.pricePill, {backgroundColor: COLORS.greyDark}]}>
          <Text style={styles.pricePillText}>${referencePrice.toFixed(4)}</Text>
        </View>
      </View>
    </View>
  );

  const CurrentPriceLine = () => (
    <View style={[styles.minimalLineContainer, { top: currentPriceY }]}>
      <View style={[styles.minimalLine, { backgroundColor: COLORS.brandPrimary + '80' }]} />
      <View style={[styles.minimalLabel, { right: priceScaleWidth + 8 }]}>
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
        <View style={[styles.minimalLabel, { right: priceScaleWidth + 8 }]}>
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
      backgroundColor: 'background: rgba(173, 255, 2, 0.1)',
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
      backgroundColor: 'background: rgba(255, 52, 31, 0.1)',
      zIndex: -2,
    };
  });

  const TAKE_PROFIT_COLOR = 'background: rgba(55, 100, 22, 1)';
  const STOP_LOSS_COLOR = 'background: rgba(68, 9, 23, 1)';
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
        <View style={[styles.priceScaleContainer, { width: priceScaleWidth }]}>
          {priceScale.map((price, index) => (
            <Text key={index} style={styles.priceScaleLabel}>
              ${price.toFixed(2)}
            </Text>
          ))}
        </View>
        <View style={styles.chartContainer}>
          <View style={[styles.gridContainer, { paddingRight: priceScaleWidth }]}>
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
            isSet={takeProfitPrice !== null}
          />
          <DraggableLine
            y={stopLossY}
            gestureHandler={stopLossGestureHandler}
            color={STOP_LOSS_COLOR}
            label="Stop Loss"
            derivedPrice={derivedStopLossPrice}
            onClear={clearStopLoss}
            isSet={stopLossPrice !== null}
          />
        </View>
      </View>

      <View style={styles.bottomSection}>
        {/* Scale Container - Matches card design */}
        <View style={styles.scaleContainer}>
          <TouchableOpacity onPress={zoomOut} style={styles.scaleButton}>
            <Text style={styles.scaleButtonText}>−</Text>
          </TouchableOpacity>
          <Text style={styles.scaleLabel}>Scale</Text>
          <TouchableOpacity onPress={zoomIn} style={styles.scaleButton}>
            <Text style={styles.scaleButtonText}>+</Text>
          </TouchableOpacity>
        </View>

        {/* SL/TP Cards Row - Left Aligned with Dynamic Values */}
        <View style={styles.cardsRow}>
          {/* Take Profit Card (Always Left) */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Take Profit</Text>
            <Text style={styles.setValue}>
              {takeProfitPrice !== null ? `$${takeProfitPrice.toFixed(4)}` : 'Set Value'}
            </Text>
          </View>

          {/* Stop Loss Card (Always Right) */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Stop Loss</Text>
            <Text style={styles.setValue}>
              {stopLossPrice !== null ? `$${stopLossPrice.toFixed(4)}` : 'Set Value'}
            </Text>
          </View>
        </View>

        {/* Unified Confirm Button with Animation */}
        <UnifiedButton
          variant={ButtonVariant.MINIMAL}
          size={ButtonSize.LARGE}
          onPress={handleDone}
          disabled={isProcessing}
          loading={isProcessing}
          title="Confirm"
          loadingText="Processing Orders..."
          stateMachine={true}
          animationConfig={{
            textTransitions: true,
            buttonPulse: true,
            scaleOnPress: true,
          }}
          stateSequence={[
            { 
              id: 'confirm', 
              text: "Confirm", 
              duration: 0, 
              hapticFeedback: true, 
              style: { 
                animation: "fade", 
                direction: "up", 
                easing: (value: number) => 1 - Math.pow(1 - value, 3) // easeOut cubic
              } 
            },
            { 
              id: 'processing', 
              text: "Processing...", 
              duration: 1000, 
              hapticFeedback: true, 
              style: { 
                animation: "slide", 
                direction: "up", 
                easing: (value: number) => 1 - Math.pow(1 - value, 3) // easeOut cubic
              } 
            },
            { 
              id: 'setting', 
              text: "Setting Orders...", 
              duration: 1500, 
              hapticFeedback: true, 
              style: { 
                animation: "slide", 
                direction: "up", 
                easing: (value: number) => 1 - Math.pow(1 - value, 3) // easeOut cubic
              } 
            },
            { 
              id: 'updating', 
              text: "Updating Positions...", 
              duration: 800, 
              hapticFeedback: true, 
              style: { 
                animation: "slide", 
                direction: "up", 
                easing: (value: number) => 1 - Math.pow(1 - value, 3) // easeOut cubic
              } 
            },
            { 
              id: 'complete', 
              text: "Complete!", 
              duration: 500, 
              hapticFeedback: true, 
              style: { 
                animation: "slide", 
                direction: "up", 
                easing: (value: number) => 1 - Math.pow(1 - value, 3) // easeOut cubic
              } 
            }
          ]}
          gradientColors={['#ADFF02', '#ADFF02']} // Bright lime green to match design
          style={styles.elegantDoneButton}
          textStyle={styles.elegantDoneButtonText}
          hapticFeedback={true}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.backgroundSearchScreen,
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
  },
  gridLine: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  priceScaleContainer: {
    position: 'absolute',
    top: 0,
    right: 0,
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
    paddingHorizontal: 10,
    paddingTop: 16,
    borderTopWidth: 1,
    borderColor: COLORS.borderDarkColor,
    backgroundColor: COLORS.backgroundSearchScreen,
  },
  scaleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgBlueLight,
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    minHeight: 60,
  },
  scaleLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: '500',
    textAlign: 'center',
    flex: 1,
  },
  scaleButton: {
    width: 32,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.lightBackground,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    lineHeight: 16,
  },
  cardsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  card: {
    flex: 1,
    backgroundColor: COLORS.bgBlueLight,
    borderRadius: 12,
    padding: 12,
    alignItems: 'flex-start', // Left aligned
    justifyContent: 'center',
    minHeight: 60, // Reduced height
  },
  cardTitle: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: '500',
    marginBottom: 8,
    textAlign: 'left', // Left aligned
  },
  setValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    textAlign: 'left', // Left aligned
  },
  elegantDoneButton: {
    borderRadius: 12,
    height: 56, // Increased height
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ADFF02', // Bright lime green to match the image
    marginTop: 4,
  },
  doneButtonDisabled: {
    opacity: 0.5,
  },
  elegantDoneButtonText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.background, // Dark text on bright green background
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
