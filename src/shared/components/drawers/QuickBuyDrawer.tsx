import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { BaseDrawer } from './BaseDrawer';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { selectQuickBuyAmount, setQuickBuyAmount, QUICK_BUY_PRESET_AMOUNTS, QuickBuyPresetAmount } from '@/shared/state/quickBuy';

interface QuickBuyDrawerProps {
  visible: boolean;
  onClose: () => void;
}

export const QuickBuyDrawer: React.FC<QuickBuyDrawerProps> = ({
  visible,
  onClose,
}) => {
  const dispatch = useAppDispatch();
  const currentAmount = useAppSelector(selectQuickBuyAmount);
  const [customAmount, setCustomAmount] = useState(currentAmount === 0 ? '0' : currentAmount.toString());

  // Reset customAmount when drawer opens and currentAmount is 0
  useEffect(() => {
    if (visible && currentAmount === 0) {
      setCustomAmount('0');
    } else if (visible && currentAmount > 0) {
      setCustomAmount(currentAmount.toString());
    }
  }, [visible, currentAmount]);

  const handlePresetSelect = (amount: QuickBuyPresetAmount) => {
    setCustomAmount(amount.toString());
  };

  const handleAmountChange = (value: string) => {
    // Only allow numbers and decimal point
    const cleanValue = value.replace(/[^0-9.]/g, '');
    // Prevent multiple decimal points
    const parts = cleanValue.split('.');
    if (parts.length > 2) {
      return;
    }
    setCustomAmount(cleanValue);
  };

  const handleIncrement = () => {
    const current = parseFloat(customAmount) || 0;
    const newAmount = Math.round((current + 0.1) * 10) / 10;
    setCustomAmount(newAmount.toString());
  };

  const handleDecrement = () => {
    const current = parseFloat(customAmount);
    const safeCurrent = isNaN(current) ? 0 : current;
    const newAmount = Math.max(0, Math.round((safeCurrent - 0.1) * 10) / 10);
    setCustomAmount(newAmount.toString());
  };

  const handleConfirm = () => {
    const parsed = parseFloat(customAmount);
    const amount = isNaN(parsed) || parsed < 0 ? 0 : parsed;
    dispatch(setQuickBuyAmount(amount));
    onClose();
  };

  const isPresetActive = (preset: QuickBuyPresetAmount) => {
    return parseFloat(customAmount) === preset;
  };

  return (
    <BaseDrawer
      visible={visible}
      onClose={onClose}
      title="Quick Buy"
      height={'auto'}
      avoidKeyboard={true}>
      <KeyboardAvoidingView 
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'position' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? -50 : 0}
      >
        {/* Amount Input Section */}
        <View style={styles.amountSection}>
          <View style={styles.inputContainer}>
            <View style={styles.amountRow}>
              <TouchableOpacity
                style={styles.decrementButton}
                onPress={handleDecrement}
                activeOpacity={0.7}>
                <Text style={styles.buttonText}>−</Text>
              </TouchableOpacity>

              <View style={styles.inputWrapper}>
                <Text style={styles.amountLabel}>Amount</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    style={styles.amountInput}
                    value={customAmount}
                    onChangeText={handleAmountChange}
                    keyboardType="decimal-pad"
                    keyboardAppearance="dark"
                    placeholder="0.1"
                    placeholderTextColor={COLORS.greyMid}
                    textAlign="center"
                    returnKeyType="done"
                    returnKeyLabel="Confirm"
                    selectTextOnFocus={true}
                    onSubmitEditing={handleConfirm}
                  />
                  <Text style={styles.solText}>SOL</Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.incrementButton}
                onPress={handleIncrement}
                activeOpacity={0.7}>
                <Text style={styles.buttonText}>+</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Preset Buttons */}
        <View style={styles.presetContainer}>
          {QUICK_BUY_PRESET_AMOUNTS.map(amount => (
            <TouchableOpacity
              key={amount}
              style={[
                styles.presetButton,
                isPresetActive(amount) && styles.presetButtonActive,
              ]}
              onPress={() => handlePresetSelect(amount)}
              activeOpacity={0.7}>
              <View style={styles.presetButtonContent}>
                {isPresetActive(amount) && (
                  <Icons.Lightning
                    width={16}
                    height={16}
                    color={COLORS.brandPrimary}
                  />
                )}
                <Text
                  style={[
                    styles.presetButtonText,
                    isPresetActive(amount) && styles.presetButtonTextActive,
                  ]}>
                  {amount} SOL
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Confirm Button */}
        <TouchableOpacity
          style={styles.confirmButton}
          onPress={handleConfirm}
          activeOpacity={0.8}>
          <Text style={styles.confirmButtonText}>Confirm Amount</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </BaseDrawer>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 20,
    paddingBottom: 10,
  },
  amountSection: {
    marginBottom: 15,
  },
  amountLabel: {
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.greyMid,
    textAlign: 'center',
    marginBottom: 4,
  },
  inputContainer: {
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    alignItems: 'center',
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  decrementButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.borderDarkColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  incrementButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.borderDarkColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 20,
    fontWeight: TYPOGRAPHY.weights.regular,
    color: COLORS.white,
  },
  inputWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 16,
    position: 'relative',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountInput: {
    fontSize: TYPOGRAPHY.size.xxl,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
    textAlign: 'center',
    minWidth: 60,
    backgroundColor: 'transparent',
  },
  solText: {
    fontSize: TYPOGRAPHY.size.xl,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
  },
  presetContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 50,
    marginTop: 10,
  },
  presetButton: {
    flex: 1,
    minWidth: '22%',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: COLORS.darkerBackground,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetButtonActive: {
    backgroundColor: COLORS.lighterBackground,
    borderColor: COLORS.brandPrimary,
    borderWidth: 0.5,
  },
  presetButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  presetButtonText: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
    textAlign: 'center',
  },
  presetButtonTextActive: {
    color: COLORS.brandPrimary,
    fontSize: TYPOGRAPHY.size.xs,
  },
  confirmButton: {
    backgroundColor: 'rgba(173, 255, 2, 0.1)',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  confirmButtonText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.neonGreen,
  },
});

export default QuickBuyDrawer;