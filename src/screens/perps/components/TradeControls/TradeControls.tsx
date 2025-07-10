import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  Animated,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import styles from './styles';

interface TradeControlsProps {
  amount: string;
  value: number;
  balance: number;
  isLoadingBalance: boolean;
  hasInsufficientBalance: boolean;
  onValueChange: (val: number) => void;
  onAmountChange: (amount: string) => void;
  onLongPress: () => void;
  onShortPress: () => void;
}

const TradeControls: React.FC<TradeControlsProps> = ({
  amount,
  value,
  balance,
  isLoadingBalance,
  hasInsufficientBalance,
  onValueChange,
  onAmountChange,
  onLongPress,
  onShortPress,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [activeQuickAction, setActiveQuickAction] = useState<'half' | 'max' | null>(null);
  const [buttonAnimations] = useState({
    half: new Animated.Value(1),
    max: new Animated.Value(1),
  });
  
  const handleMaxPress = () => {
    animateButton('max');
    setActiveQuickAction('max');
    // Ensure the max amount never exceeds the actual balance due to rounding
    const roundedAmount = parseFloat(balance.toFixed(2));
    const maxAmount = Math.min(roundedAmount, balance).toFixed(2);
    onAmountChange(maxAmount);
    onValueChange(100);
  };

  const handleHalfPress = () => {
    animateButton('half');
    setActiveQuickAction('half');
    // Ensure the half amount never exceeds half the actual balance due to rounding
    const halfBalance = balance * 0.5;
    const roundedAmount = parseFloat(halfBalance.toFixed(2));
    const halfAmount = Math.min(roundedAmount, halfBalance).toFixed(2);
    onAmountChange(halfAmount);
    onValueChange(50);
  };

  const animateButton = (buttonType: 'half' | 'max') => {
    const animation = buttonAnimations[buttonType];
    Animated.sequence([
      Animated.timing(animation, {
        toValue: 0.95,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(animation, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const formatAmount = (inputAmount: string) => {
    // Remove any non-numeric characters except decimal point
    const cleaned = inputAmount.replace(/[^0-9.]/g, '');
    
    // Ensure only one decimal point
    const parts = cleaned.split('.');
    if (parts.length > 2) {
      return parts[0] + '.' + parts.slice(1).join('');
    }
    
    // Limit decimal places to 2
    if (parts[1] && parts[1].length > 2) {
      return parts[0] + '.' + parts[1].substring(0, 2);
    }
    
    return cleaned;
  };

  const handleAmountChange = (text: string) => {
    const formattedText = formatAmount(text);
    onAmountChange(formattedText);
    
    // Don't call onValueChange here - it creates a feedback loop!
    // The onAmountChange callback in usePerpsModals already handles percentage updates
    
    // Clear active quick action if the amount doesn't match presets (using same precision-safe calculation)
    const numericAmount = parseFloat(formattedText) || 0;
    const halfBalance = balance * 0.5;
    const halfRounded = parseFloat(halfBalance.toFixed(2));
    const halfAmount = parseFloat(Math.min(halfRounded, halfBalance).toFixed(2));
    
    const maxRounded = parseFloat(balance.toFixed(2));
    const maxAmount = parseFloat(Math.min(maxRounded, balance).toFixed(2));
    
    if (numericAmount !== halfAmount && numericAmount !== maxAmount) {
      setActiveQuickAction(null);
    }
  };

  return (
    <View style={styles.controlsContainer}>
      {/* Place Order Header with Available Balance */}
      <View style={styles.placeOrderHeader}>
        <View style={styles.headerLeftSection}>
          <Text style={styles.placeOrderTitle}>Place Order</Text>
        </View>
        <View style={styles.headerRightSection}>
          <Text style={styles.availableBalanceLabel}>💰 Available</Text>
          <TouchableOpacity onPress={handleMaxPress} disabled={isLoadingBalance}>
            <Text style={[
              styles.availableBalanceValue,
              balance > 0 && styles.balanceValueClickable
            ]}>
              ${isLoadingBalance ? '0.00' : balance.toFixed(2)}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Input Section with Quick Actions */}
      <View style={styles.inputSection}>
        <View style={styles.inputLabelContainer}>
          <Text style={styles.inputLabel}>Amount</Text>
          <View style={styles.quickActionButtons}>
            <Animated.View style={{ transform: [{ scale: buttonAnimations.half }] }}>
              {activeQuickAction === 'half' ? (
                <LinearGradient
                  colors={[COLORS.brandPrimary, COLORS.brandPurple]}
                  style={[styles.quickActionButton, styles.activeQuickActionButton]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  <TouchableOpacity 
                    style={styles.quickActionButtonInner}
                    onPress={handleHalfPress}
                    disabled={isLoadingBalance || balance <= 0}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.quickActionText, styles.activeQuickActionText]}>50%</Text>
                  </TouchableOpacity>
                </LinearGradient>
              ) : (
                <TouchableOpacity 
                  style={styles.quickActionButton}
                  onPress={handleHalfPress}
                  disabled={isLoadingBalance || balance <= 0}
                  activeOpacity={0.7}
                >
                  <Text style={styles.quickActionText}>50%</Text>
                </TouchableOpacity>
              )}
            </Animated.View>
            
            <Animated.View style={{ transform: [{ scale: buttonAnimations.max }] }}>
              {activeQuickAction === 'max' ? (
                <LinearGradient
                  colors={[COLORS.brandPrimary, COLORS.brandPurple]}
                  style={[styles.quickActionButton, styles.activeQuickActionButton]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  <TouchableOpacity 
                    style={styles.quickActionButtonInner}
                    onPress={handleMaxPress}
                    disabled={isLoadingBalance || balance <= 0}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.quickActionText, styles.activeQuickActionText]}>Max</Text>
                  </TouchableOpacity>
                </LinearGradient>
              ) : (
                <TouchableOpacity 
                  style={styles.quickActionButton}
                  onPress={handleMaxPress}
                  disabled={isLoadingBalance || balance <= 0}
                  activeOpacity={0.7}
                >
                  <Text style={styles.quickActionText}>Max</Text>
                </TouchableOpacity>
              )}
            </Animated.View>
          </View>
        </View>
        
        <View style={[
          styles.inputContainer,
          isFocused && styles.inputContainerFocused,
          hasInsufficientBalance && styles.inputContainerError
        ]}>
          <Text style={styles.currencySymbol}>$</Text>
          <TextInput
            style={styles.amountInput}
            value={amount}
            onChangeText={handleAmountChange}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder="0.00"
            placeholderTextColor={COLORS.greyMid}
            keyboardType="decimal-pad"
            editable={!isLoadingBalance}
            returnKeyType="done"
            selectTextOnFocus
            autoCorrect={false}
            spellCheck={false}
          />
          {amount && (
            <TouchableOpacity 
              onPress={() => onAmountChange('')}
              style={styles.clearButton}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.clearButtonText}>×</Text>
            </TouchableOpacity>
          )}
        </View>
        
        {hasInsufficientBalance && (
          <Animated.View style={styles.errorContainer}>
            <Text style={styles.errorText}>💡 Insufficient balance</Text>
          </Animated.View>
        )}
        
        {amount && !hasInsufficientBalance && (
          <View style={styles.percentageIndicator}>
            <Text style={styles.percentageText}>
              {Math.round(value)}% of available balance
            </Text>
          </View>
        )}
      </View>

      {/* Spacer to push Long/Short buttons down and create space for scrolling */}
      <View style={styles.contentSpacer} />

      {/* Bottom padding to ensure content doesn't hide behind fixed buttons */}
      <View style={styles.bottomPadding} />

      {/* Fixed Action Buttons */}
      <View style={styles.fixedActionButtonsWrapper}>
        <View style={styles.fixedActionButtonsContainer}>
          <TouchableOpacity
            style={[
              styles.actionButton, 
              styles.longButton,
              (!amount || parseFloat(amount) <= 0 || isLoadingBalance) && styles.actionButtonDisabled
            ]}
            onPress={onLongPress}
            disabled={!amount || parseFloat(amount) <= 0 || isLoadingBalance}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={['#34C759', '#28A745']}
              style={styles.actionButtonGradient}
            >
              <Text style={styles.actionButtonText}>🚀 Long</Text>
            </LinearGradient>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[
              styles.actionButton, 
              styles.shortButton,
              (!amount || parseFloat(amount) <= 0 || isLoadingBalance) && styles.actionButtonDisabled
            ]}
            onPress={onShortPress}
            disabled={!amount || parseFloat(amount) <= 0 || isLoadingBalance}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={['#FF3B30', '#DC2626']}
              style={styles.actionButtonGradient}
            >
              <Text style={styles.actionButtonText}>📉 Short</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

export default TradeControls; 