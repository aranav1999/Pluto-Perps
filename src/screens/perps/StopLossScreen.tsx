import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Alert,
  Keyboard,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';

import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import { AppHeader } from '@/core/shared-ui';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';

const { width: screenWidth } = Dimensions.get('window');

interface StopLossScreenParams {
  marketIndex: number;
  currentPrice: number;
  positionSize: number;
  isLong: boolean;
  symbol: string;
  existingStopLoss?: number | null;
  existingTakeProfit?: number | null;
}

export default function StopLossScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const params = route.params as StopLossScreenParams;
  
  const { driftService } = useDrift();

  // Screen parameters
  const {
    marketIndex,
    currentPrice,
    positionSize,
    isLong,
    symbol,
    existingStopLoss,
    existingTakeProfit,
  } = params || {};

  // State for stop loss and take profit inputs
  const [stopLossPrice, setStopLossPrice] = useState(
    existingStopLoss && existingStopLoss > 0 ? existingStopLoss.toString() : ''
  );
  const [takeProfitPrice, setTakeProfitPrice] = useState(
    existingTakeProfit && existingTakeProfit > 0 ? existingTakeProfit.toString() : ''
  );
  
  // Loading states
  const [isProcessing, setIsProcessing] = useState(false);

  // Validation state
  const [stopLossError, setStopLossError] = useState('');
  const [takeProfitError, setTakeProfitError] = useState('');

  // Validate stop loss price
  const validateStopLoss = useCallback((price: string) => {
    if (!price) {
      setStopLossError('');
      return true;
    }

    const numPrice = parseFloat(price);
    if (isNaN(numPrice) || numPrice <= 0) {
      setStopLossError('Invalid price');
      return false;
    }

    // For LONG positions, stop loss should be below current price
    // For SHORT positions, stop loss should be above current price
    if (isLong && numPrice >= currentPrice) {
      setStopLossError('Stop loss must be below current price for LONG positions');
      return false;
    }

    if (!isLong && numPrice <= currentPrice) {
      setStopLossError('Stop loss must be above current price for SHORT positions');
      return false;
    }

    setStopLossError('');
    return true;
  }, [isLong, currentPrice]);

  // Validate take profit price
  const validateTakeProfit = useCallback((price: string) => {
    if (!price) {
      setTakeProfitError('');
      return true;
    }

    const numPrice = parseFloat(price);
    if (isNaN(numPrice) || numPrice <= 0) {
      setTakeProfitError('Invalid price');
      return false;
    }

    // For LONG positions, take profit should be above current price
    // For SHORT positions, take profit should be below current price
    if (isLong && numPrice <= currentPrice) {
      setTakeProfitError('Take profit must be above current price for LONG positions');
      return false;
    }

    if (!isLong && numPrice >= currentPrice) {
      setTakeProfitError('Take profit must be below current price for SHORT positions');
      return false;
    }

    setTakeProfitError('');
    return true;
  }, [isLong, currentPrice]);

  // Handle stop loss input change
  const handleStopLossChange = (text: string) => {
    setStopLossPrice(text);
    validateStopLoss(text);
  };

  // Handle take profit input change
  const handleTakeProfitChange = (text: string) => {
    setTakeProfitPrice(text);
    validateTakeProfit(text);
  };

  // Clear stop loss
  const clearStopLoss = () => {
    setStopLossPrice('');
    setStopLossError('');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  // Clear take profit
  const clearTakeProfit = () => {
    setTakeProfitPrice('');
    setTakeProfitError('');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };



  // Handle Done button press
  const handleDone = async () => {
    Keyboard.dismiss();
    
    // Validate both inputs
    const stopLossValid = validateStopLoss(stopLossPrice);
    const takeProfitValid = validateTakeProfit(takeProfitPrice);

    if (!stopLossValid || !takeProfitValid) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    if (!stopLossPrice && !takeProfitPrice) {
      // No orders to place, just go back
      navigation.goBack();
      return;
    }

    try {
      setIsProcessing(true);

      if (!driftService) {
        throw new Error('Drift service not available');
      }

      // Use the combined method to place both orders
      const stopLoss = stopLossPrice ? parseFloat(stopLossPrice) : undefined;
      const takeProfit = takeProfitPrice ? parseFloat(takeProfitPrice) : undefined;

      console.log(`Placing trigger orders: stopLoss=${stopLoss}, takeProfit=${takeProfit} for ${positionSize} ${symbol}`);

      const results = await driftService.placeStopLossAndTakeProfit(
        marketIndex,
        positionSize,
        stopLoss,
        takeProfit,
        'market' // Use market orders for trigger orders
      );

      console.log('Trigger orders placed successfully:', results);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // Success - show confirmation and go back
      const orderCount = (results.stopLossSignature ? 1 : 0) + (results.takeProfitSignature ? 1 : 0);
      const orderTypes = [];
      if (results.stopLossSignature) orderTypes.push('stop loss');
      if (results.takeProfitSignature) orderTypes.push('take profit');
      
      Alert.alert(
        'Orders Placed',
        `Successfully placed ${orderTypes.join(' and ')} order${orderCount > 1 ? 's' : ''}.`,
        [
          {
            text: 'OK',
            onPress: () => navigation.goBack(),
          }
        ]
      );

    } catch (error) {
      console.error('Error placing trigger orders:', error);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(
        'Error',
        error instanceof Error ? error.message : 'Failed to place orders. Please try again.',
        [{ text: 'OK' }]
      );
    } finally {
      setIsProcessing(false);
    }
  };

  // Calculate percentage from current price
  const getPercentageFromCurrent = (price: string) => {
    if (!price || !currentPrice) return '';
    const numPrice = parseFloat(price);
    if (isNaN(numPrice)) return '';
    
    const percentage = ((numPrice - currentPrice) / currentPrice) * 100;
    return `${percentage > 0 ? '+' : ''}${percentage.toFixed(2)}%`;
  };

  // Header component
  const renderHeader = () => (
    <AppHeader
      leftComponent={
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icons.ArrowLeft width={24} height={24} color={COLORS.white} />
        </TouchableOpacity>
      }
      title={`${isLong ? 'LONG' : 'SHORT'} ${symbol}`}
      showBackButton={false}
      showQrScanner={false}
    />
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" backgroundColor="transparent" translucent />
      
      {renderHeader()}

      <View style={styles.content}>
        {/* Current market price display */}
        <View style={styles.priceSection}>
          <Text style={styles.priceLabel}>Market Price</Text>
          <Text style={styles.priceValue}>${currentPrice?.toFixed(4) || '---'}</Text>
        </View>

        {/* Stop Loss Section */}
        <View style={styles.inputSection}>
          <Text style={styles.inputLabel}>Stop Loss</Text>
          <View style={styles.inputContainer}>
            <TextInput
              style={[styles.textInput, stopLossError ? styles.inputError : null]}
              value={stopLossPrice}
              onChangeText={handleStopLossChange}
              placeholder="Enter price"
              placeholderTextColor={COLORS.greyMid}
              keyboardType="numeric"
              returnKeyType="done"
              onSubmitEditing={Keyboard.dismiss}
            />
            {stopLossPrice ? (
              <TouchableOpacity onPress={clearStopLoss} style={styles.clearButton}>
                <Icons.CloseIcon size={20} color={COLORS.greyMid} />
              </TouchableOpacity>
            ) : null}
          </View>
          {stopLossError ? (
            <Text style={styles.errorText}>{stopLossError}</Text>
          ) : stopLossPrice ? (
            <Text style={styles.percentageText}>
              {getPercentageFromCurrent(stopLossPrice)}
            </Text>
          ) : null}
        </View>

        {/* Take Profit Section */}
        <View style={styles.inputSection}>
          <Text style={styles.inputLabel}>Take Profit</Text>
          <View style={styles.inputContainer}>
            <TextInput
              style={[styles.textInput, takeProfitError ? styles.inputError : null]}
              value={takeProfitPrice}
              onChangeText={handleTakeProfitChange}
              placeholder="Enter price"
              placeholderTextColor={COLORS.greyMid}
              keyboardType="numeric"
              returnKeyType="done"
              onSubmitEditing={Keyboard.dismiss}
            />
            {takeProfitPrice ? (
              <TouchableOpacity onPress={clearTakeProfit} style={styles.clearButton}>
                <Icons.CloseIcon size={20} color={COLORS.greyMid} />
              </TouchableOpacity>
            ) : null}
          </View>
          {takeProfitError ? (
            <Text style={styles.errorText}>{takeProfitError}</Text>
          ) : takeProfitPrice ? (
            <Text style={styles.percentageText}>
              {getPercentageFromCurrent(takeProfitPrice)}
            </Text>
          ) : null}
        </View>

        {/* Position Info */}
        <View style={styles.infoSection}>
          <Text style={styles.infoText}>
            Position: {isLong ? 'LONG' : 'SHORT'} {positionSize} {symbol}
          </Text>
        </View>
      </View>

      {/* Done Button */}
      <View style={styles.bottomSection}>
        <TouchableOpacity
          style={[
            styles.doneButton,
            isProcessing && styles.doneButtonDisabled
          ]}
          onPress={handleDone}
          disabled={isProcessing}
        >
          {isProcessing ? (
            <ActivityIndicator color={COLORS.background} size="small" />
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
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  backButton: {
    padding: 8,
  },
  priceSection: {
    alignItems: 'center',
    paddingVertical: 30,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
    marginBottom: 30,
  },
  priceLabel: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    marginBottom: 8,
  },
  priceValue: {
    fontSize: TYPOGRAPHY.size.xxl,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
  },
  inputSection: {
    marginBottom: 30,
  },
  inputLabel: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
    marginBottom: 15,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  textInput: {
    flex: 1,
    fontSize: TYPOGRAPHY.size.lg,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  inputError: {
    borderColor: COLORS.errorRed,
  },
  clearButton: {
    padding: 8,
    marginLeft: 8,
  },
  errorText: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.errorRed,
    marginTop: 8,
  },
  percentageText: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    marginTop: 8,
  },
  infoSection: {
    padding: 16,
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 8,
    marginTop: 20,
  },
  infoText: {
    fontSize: TYPOGRAPHY.size.md,
    color: COLORS.greyMid,
    textAlign: 'center',
  },
  bottomSection: {
    padding: 20,
    paddingBottom: 40,
  },
  doneButton: {
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 25,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.brandPrimary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  doneButtonDisabled: {
    backgroundColor: COLORS.greyMid,
    shadowOpacity: 0,
    elevation: 0,
  },
  doneButtonText: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.background,
  },
});
