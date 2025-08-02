import React, { useState, useEffect, useRef, forwardRef } from 'react';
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
import CloseIcon from '@/assets/svgs/CloseIcon';
import styles from './styles';
import { Ionicons } from '@expo/vector-icons';

interface TradeControlsProps {
  amount: string;
  value: number;
  balance: number;
  freeCollateral: number; // Add freeCollateral prop
  isLoadingBalance: boolean;
  hasInsufficientBalance: boolean;
  hasUserAccount: boolean; // Add to check if user has drift account
  onValueChange: (val: number) => void;
  onAmountChange: (amount: string) => void;
  onOpenCrossMarginModal: () => void;
  onDeposit: () => void; // Add deposit handler
}

// ✅ CONSERVATIVE ACCOUNT STATUS APPROACH
// This component uses the same robust logic as Holdings and other components
// to ensure "Create Account" button shows consistently when user has no perps account
// Key principle: Only trust Redux hasUserAccount state, not drift service availability
const TradeControls = forwardRef<View, TradeControlsProps>(({
  amount,
  value,
  balance,
  freeCollateral, // Add freeCollateral prop
  isLoadingBalance,
  hasInsufficientBalance,
  hasUserAccount, // Add hasUserAccount prop
  onValueChange,
  onAmountChange,
  onOpenCrossMarginModal,
  onDeposit, // Add onDeposit prop
}, ref) => {
  // Progressive loading messages
  const getLoadingMessage = () => {
    if (!hasUserAccount) {
      return 'Checking account';
    }
    return 'Syncing balance';
  };

  // ✅ CONSERVATIVE ACCOUNT STATUS LOGIC
  // Use the same conservative approach as other components
  // Only trust the hasUserAccount prop from Redux state
  const shouldShowCreateAccount = !hasUserAccount;
  const shouldShowDepositOnly = hasUserAccount && freeCollateral <= 0;
  const hasInsufficientButSomeBalance = hasUserAccount && freeCollateral > 0 && hasInsufficientBalance;

  const [isFocused, setIsFocused] = useState(false);
  const [activeQuickAction, setActiveQuickAction] = useState<'half' | 'max' | null>(null);
  const [buttonAnimations] = useState({
    half: new Animated.Value(1),
    max: new Animated.Value(1),
  });

  // Loading animations
  const shimmerAnimation = useRef(new Animated.Value(0)).current;
  const pulseAnimation = useRef(new Animated.Value(1)).current;
  const balanceEntryAnimation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isLoadingBalance) {
      // Reset balance entry animation when loading starts
      balanceEntryAnimation.setValue(0);
      // Professional shimmer animation
      const shimmer = Animated.loop(
        Animated.timing(shimmerAnimation, {
          toValue: 1,
          duration: 1800,
          useNativeDriver: true,
        })
      );

      // Pulse animation for sync dot
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnimation, {
            toValue: 0.6,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnimation, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      );

      shimmer.start();
      pulse.start();

      return () => {
        shimmer.stop();
        pulse.stop();
      };
    } else {
      // Balance loaded - animate entry
      shimmerAnimation.setValue(0);
      pulseAnimation.setValue(1);

      Animated.spring(balanceEntryAnimation, {
        toValue: 1,
        tension: 80,
        friction: 8,
        useNativeDriver: true,
      }).start();
    }
  }, [isLoadingBalance, shimmerAnimation, pulseAnimation]);

  const handleMaxPress = () => {
    animateButton('max');
    setActiveQuickAction('max');
    // Use freeCollateral for max amount calculation with 0.01 USDC buffer
    // Convert to cents to avoid floating point precision issues
    const freeCollateralCents = Math.round(freeCollateral * 100);
    const bufferCents = 1; // 0.01 USDC = 1 cent
    const maxWithBufferCents = Math.max(0, freeCollateralCents - bufferCents);
    const maxAmount = maxWithBufferCents / 100;

    onAmountChange(maxAmount.toFixed(2));
    // DON'T call onValueChange here - it would recalculate and override our buffered amount
    // The onAmountChange callback in usePerpsModals will handle percentage calculation
  };

  const handleHalfPress = () => {
    animateButton('half');
    setActiveQuickAction('half');
    // Use freeCollateral for half amount calculation instead of balance
    const halfBalance = freeCollateral * 0.5;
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
    const halfBalance = freeCollateral * 0.5; // Use freeCollateral instead of balance
    const halfRounded = parseFloat(halfBalance.toFixed(2));
    const halfAmount = parseFloat(Math.min(halfRounded, halfBalance).toFixed(2));

    const freeCollateralCents = Math.round(freeCollateral * 100);
    const bufferCents = 1; // 0.01 USDC = 1 cent
    const maxWithBufferCents = Math.max(0, freeCollateralCents - bufferCents);
    const maxAmount = parseFloat((maxWithBufferCents / 100).toFixed(2));

    if (numericAmount !== halfAmount && numericAmount !== maxAmount) {
      setActiveQuickAction(null);
    }
  };

  return (
    <View ref={ref} style={styles.controlsContainer}>
      {/* Compact Header */}
      <View style={styles.compactHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={styles.sectionTitle}>Place Order</Text>
          <TouchableOpacity onPress={onOpenCrossMarginModal} style={{ marginLeft: 8 }}>
            <Ionicons name="information-circle-outline" size={20} color={COLORS.greyMid} />
          </TouchableOpacity>
        </View>
        <View style={styles.balanceSection}>
          <Text style={styles.balanceLabel}>Available:</Text>
          <TouchableOpacity onPress={handleMaxPress} disabled={isLoadingBalance || shouldShowCreateAccount}>
            {isLoadingBalance ? (
              <View style={styles.shimmerContainer}>
                <View style={styles.shimmerBalance}>
                  <Text style={styles.shimmerText}>$</Text>
                  <View style={styles.shimmerContainer}>
                    <View style={styles.shimmerBase} />
                    <Animated.View style={[
                      styles.shimmerOverlay,
                      {
                        transform: [{
                          translateX: shimmerAnimation.interpolate({
                            inputRange: [0, 1],
                            outputRange: [-60, 60],
                          })
                        }],
                      },
                    ]} />
                  </View>
                </View>
              </View>
            ) : shouldShowCreateAccount ? (
              // ✅ Show clear state when no account exists
              <Animated.View style={{
                opacity: balanceEntryAnimation,
                transform: [{
                  scale: balanceEntryAnimation.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.9, 1],
                  })
                }]
              }}>
                <Text style={[styles.balanceAmount, { opacity: 0.6 }]}>
                  $0.00
                </Text>
              </Animated.View>
            ) : (
              <Animated.View style={{
                opacity: balanceEntryAnimation,
                transform: [{
                  scale: balanceEntryAnimation.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.9, 1],
                  })
                }]
              }}>
                <Text style={[
                  styles.balanceAmount,
                  freeCollateral > 0 && styles.balanceAmountClickable
                ]}>
                  ${freeCollateral.toFixed(2)}
                </Text>
              </Animated.View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Compact Input Row */}
      <View style={styles.inputRow}>
        <View style={styles.inputWrapper}>
          <View style={[
            styles.compactInputContainer,
            isFocused && styles.inputContainerFocused,
            hasInsufficientBalance && !isLoadingBalance && styles.inputContainerError // Don't show error during loading
          ]}>
            <Text style={styles.compactCurrencySymbol}>$</Text>
            <TextInput
              style={styles.compactAmountInput}
              value={amount}
              onChangeText={handleAmountChange}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder="0.00"
              placeholderTextColor={COLORS.greyMid}
              keyboardType="decimal-pad"
              keyboardAppearance="dark"
              editable={!isLoadingBalance}
              returnKeyType="done"
              selectTextOnFocus
              autoCorrect={false}
              spellCheck={false}
            />
            {amount && (
              <TouchableOpacity
                onPress={() => onAmountChange('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.clearButton}
              >
                <CloseIcon />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Inline Quick Actions */}
        <View style={styles.inlineQuickActions}>
          <Animated.View style={{ transform: [{ scale: buttonAnimations.half }] }}>
            {activeQuickAction === 'half' ? (
              <LinearGradient
                colors={[COLORS.brandPrimary, COLORS.brandPurple]}
                style={[styles.compactQuickButton, styles.activeQuickButton]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
              >
                <TouchableOpacity
                  style={styles.compactQuickButtonInner}
                  onPress={handleHalfPress}
                  disabled={isLoadingBalance || shouldShowCreateAccount || shouldShowDepositOnly}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.compactQuickText, styles.activeQuickText]}>50%</Text>
                </TouchableOpacity>
              </LinearGradient>
            ) : (
              <TouchableOpacity
                style={styles.compactQuickButton}
                onPress={handleHalfPress}
                disabled={isLoadingBalance || shouldShowCreateAccount || shouldShowDepositOnly}
                activeOpacity={0.7}
              >
                <Text style={styles.compactQuickText}>50%</Text>
              </TouchableOpacity>
            )}
          </Animated.View>

          <Animated.View style={{ transform: [{ scale: buttonAnimations.max }] }}>
            {activeQuickAction === 'max' ? (
              <LinearGradient
                colors={[COLORS.brandPrimary, COLORS.brandPurple]}
                style={[styles.compactQuickButton, styles.activeQuickButton]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
              >
                <TouchableOpacity
                  style={styles.compactQuickButtonInner}
                  onPress={handleMaxPress}
                  disabled={isLoadingBalance || shouldShowCreateAccount || shouldShowDepositOnly}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.compactQuickText, styles.activeQuickText]}>Max</Text>
                </TouchableOpacity>
              </LinearGradient>
            ) : (
              <TouchableOpacity
                style={styles.compactQuickButton}
                onPress={handleMaxPress}
                disabled={isLoadingBalance || shouldShowCreateAccount || shouldShowDepositOnly}
                activeOpacity={0.7}
              >
                <Text style={styles.compactQuickText}>Max</Text>
              </TouchableOpacity>
            )}
          </Animated.View>
        </View>
      </View>

      {/* Status Messages */}
      {isLoadingBalance ? (
        <View style={styles.statusMessage}>
          <View style={styles.syncingContainer}>
            <Animated.View style={[
              styles.syncingDot,
              {
                opacity: pulseAnimation,
                transform: [{ scale: pulseAnimation }],
              },
            ]} />
            <Text style={styles.syncingText}>{getLoadingMessage()}</Text>
          </View>
        </View>
      ) : hasInsufficientBalance ? (
        <View style={styles.statusMessage}>
          {/* Show deposit button when no account or no balance */}
          {shouldShowCreateAccount ? (
            <TouchableOpacity
              style={styles.depositButton}
              onPress={onDeposit}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={[COLORS.brandPrimary, COLORS.brandPurple]}
                style={styles.depositButtonGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
              >
                <Text style={styles.depositButtonText}>
                  + Create Account & Deposit
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          ) : shouldShowDepositOnly ? (
            <TouchableOpacity
              style={styles.depositButton}
              onPress={onDeposit}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={[COLORS.brandPrimary, COLORS.brandPurple]}
                style={styles.depositButtonGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
              >
                <Text style={styles.depositButtonText}>
                  + Deposit Funds
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          ) : hasInsufficientButSomeBalance ? (
            // ✅ User has account and some balance, but not enough for the entered amount
            <Animated.View style={styles.errorMessageContainer}>
              <Text style={styles.errorText}>Insufficient balance</Text>
            </Animated.View>
          ) : (
            // ✅ Fallback: Show generic insufficient balance (defensive programming)
            <Animated.View style={styles.errorMessageContainer}>
              <Text style={styles.errorText}>Insufficient balance</Text>
            </Animated.View>
          )}
        </View>
      ) : null}

      {!isLoadingBalance && !hasInsufficientBalance && (
        <View style={styles.statusMessage}>
          {shouldShowCreateAccount ? (
            // ✅ Guide user to create account
            <Text style={styles.placeholderText}>
              Create account to start trading
            </Text>
          ) : shouldShowDepositOnly ? (
            // ✅ Guide user to deposit funds
            <Text style={styles.placeholderText}>
              Deposit funds to start trading
            </Text>
          ) : amount ? (
            <Text style={styles.percentageText}>
              {Math.round(value)}% of available balance
            </Text>
          ) : (
            <Text style={styles.placeholderText}>
              Enter amount to trade
            </Text>
          )}
        </View>
      )}
    </View>
  );
});

TradeControls.displayName = 'TradeControls';

export default TradeControls; 