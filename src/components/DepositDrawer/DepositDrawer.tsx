import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  Animated,
  Dimensions,
  Alert,
  TextInput,
  ActivityIndicator,
  SafeAreaView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useFundSolanaWallet } from '@privy-io/expo';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { CreditCardIcon, ApplePayIcon, GooglePayIcon } from '@/assets/svgs/payment-icons';

const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');

interface DepositDrawerProps {
  visible: boolean;
  onClose: () => void;
}

export const DepositDrawer: React.FC<DepositDrawerProps> = ({
  visible,
  onClose,
}) => {
  const [amount, setAmount] = useState('0.1');
  const [isLoading, setIsLoading] = useState(false);
  
  // Animation values
  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  
  console.log('DepositDrawer render - visible:', visible);
  
  // Get wallet address from Redux state
  const walletAddress = useAppSelector((state) => state.auth.address);
  
  // Initialize Privy Solana funding hook (correct hook for Solana)
  const { fundWallet } = useFundSolanaWallet();

  // Predefined amount options
  const amountOptions = ['0.1', '0.25', '0.5', '1.0'];

  // Animation effects
  useEffect(() => {
    if (visible) {
      // Show drawer
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          tension: 50,
          friction: 8,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      // Hide drawer
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: SCREEN_HEIGHT,
          duration: 250,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  const handleFundWallet = useCallback(async () => {
    if (!walletAddress) {
      Alert.alert('Error', 'No wallet address available');
      return;
    }

    if (!amount || parseFloat(amount) <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount');
      return;
    }

    try {
      setIsLoading(true);
      
      console.log('Attempting to fund Solana wallet with:', {
        address: walletAddress,
        amount: amount,
      });
      
      // Use correct Solana funding parameters as per Privy docs
      await fundWallet({
        address: walletAddress,
        amount: amount, // SOL amount as string
      });

      // Success feedback
      Alert.alert(
        'Funding Initiated',
        `Funding request for ${amount} SOL has been initiated. Please complete the payment process.`,
        [{ text: 'OK', onPress: onClose }]
      );
    } catch (error: any) {
      console.error('Solana funding error details:', {
        error: error.message,
        stack: error.stack,
        walletAddress,
        amount
      });
      
      Alert.alert(
        'Funding Failed',
        error.message || 'Failed to initiate funding. Please try again.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [walletAddress, amount, fundWallet, onClose]);

  const handleAmountSelect = useCallback((selectedAmount: string) => {
    setAmount(selectedAmount);
  }, []);

  const handleBackdropPress = useCallback(() => {
    onClose();
  }, [onClose]);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="none"
      onRequestClose={onClose}
      presentationStyle="overFullScreen"
      statusBarTranslucent
    >
      <KeyboardAvoidingView 
        style={styles.container} 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Animated.View 
          style={[
            styles.backdrop,
            {
              opacity: backdropOpacity,
            }
          ]}
        >
          <TouchableOpacity 
            style={styles.backdropTouchable}
            activeOpacity={1} 
            onPress={handleBackdropPress}
          />
        </Animated.View>
        
        <Animated.View 
          style={[
            styles.drawer,
            {
              transform: [{ translateY }],
            }
          ]}
        >
          <SafeAreaView style={styles.safeArea}>
            {/* Drag Handle */}
            <View style={styles.handleContainer}>
              <View style={styles.handle} />
            </View>

            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.title}>Deposit SOL</Text>
              <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                <Icons.cross width={20} height={20} color={COLORS.greyMid} />
              </TouchableOpacity>
            </View>

            {/* Content ScrollView */}
            <View style={styles.content}>
              {/* Wallet Address */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Destination Wallet</Text>
                <View style={styles.addressContainer}>
                  <Text style={styles.address} numberOfLines={1} ellipsizeMode="middle">
                    {walletAddress}
                  </Text>
                </View>
              </View>

              {/* Amount Selection */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Amount (SOL)</Text>
                
                {/* Quick Amount Buttons */}
                <View style={styles.amountButtonsContainer}>
                  {amountOptions.map((optionAmount) => (
                    <TouchableOpacity
                      key={optionAmount}
                      style={[
                        styles.amountButton,
                        amount === optionAmount && styles.amountButtonSelected,
                      ]}
                      onPress={() => handleAmountSelect(optionAmount)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.amountButtonText,
                          amount === optionAmount && styles.amountButtonTextSelected,
                        ]}
                      >
                        {optionAmount}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Custom Amount Input */}
                <View style={styles.customAmountContainer}>
                  <Text style={styles.customAmountLabel}>Custom Amount</Text>
                  <TextInput
                    style={styles.amountInput}
                    value={amount}
                    onChangeText={setAmount}
                    placeholder="0.0"
                    placeholderTextColor={COLORS.greyMid}
                    keyboardType="decimal-pad"
                    maxLength={10}
                    returnKeyType="done"
                  />
                </View>
              </View>

              {/* Payment Methods Info */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Payment Methods</Text>
                <View style={styles.paymentMethodsContainer}>
                  <View style={styles.paymentMethod}>
                    <View style={styles.paymentMethodIcon}>
                      <ApplePayIcon size={24} color={COLORS.white} />
                    </View>
                    <Text style={styles.paymentMethodText}>Apple Pay</Text>
                  </View>
                  <View style={styles.paymentMethod}>
                    <View style={styles.paymentMethodIcon}>
                      <GooglePayIcon size={24} color={COLORS.white} />
                    </View>
                    <Text style={styles.paymentMethodText}>Google Pay</Text>
                  </View>
                  <View style={styles.paymentMethod}>
                    <View style={styles.paymentMethodIcon}>
                      <CreditCardIcon size={24} color={COLORS.white} />
                    </View>
                    <Text style={styles.paymentMethodText}>Debit Card</Text>
                  </View>
                </View>
              </View>

              {/* Deposit Button */}
              <View style={styles.buttonContainer}>
                <TouchableOpacity
                  style={[
                    styles.depositButton,
                    (!walletAddress || !amount || parseFloat(amount) <= 0 || isLoading) && 
                    styles.depositButtonDisabled,
                  ]}
                  onPress={handleFundWallet}
                  disabled={!walletAddress || !amount || parseFloat(amount) <= 0 || isLoading}
                  activeOpacity={0.8}
                >
                  {isLoading ? (
                    <ActivityIndicator color={COLORS.white} size="small" />
                  ) : (
                    <>
                      <Icons.SolanaDot width={20} height={20} color={COLORS.white} />
                      <Text style={styles.depositButtonText}>
                        Deposit {amount} SOL
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>

              {/* Disclaimer */}
              <Text style={styles.disclaimer}>
                Funding is powered by Privy. Transaction fees may apply. 
                Funds will appear in your wallet after payment confirmation.
              </Text>
            </View>
          </SafeAreaView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  backdropTouchable: {
    flex: 1,
  },
  drawer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: SCREEN_HEIGHT * 0.9,
    minHeight: SCREEN_HEIGHT * 0.6,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: -3,
    },
    shadowOpacity: 0.29,
    shadowRadius: 4.65,
    elevation: 7,
  },
  safeArea: {
    flex: 1,
  },
  handleContainer: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 8,
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: COLORS.greyMid,
    borderRadius: 2,
    opacity: 0.7,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.white,
    flex: 1,
    textAlign: 'center',
  },
  closeButton: {
    position: 'absolute',
    right: 24,
    padding: 8,
    borderRadius: 20,
    backgroundColor: COLORS.lightBackground,
  },
  content: {
    flex: 1,
    paddingBottom: 20,
  },
  section: {
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.white,
    marginBottom: 16,
  },
  addressContainer: {
    backgroundColor: COLORS.lightBackground,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  address: {
    fontSize: 14,
    color: COLORS.greyMid,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  amountButtonsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  amountButton: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: COLORS.lightBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    minWidth: 70,
    alignItems: 'center',
  },
  amountButtonSelected: {
    backgroundColor: COLORS.brandPrimary,
    borderColor: COLORS.brandPrimary,
  },
  amountButtonText: {
    fontSize: 14,
    color: COLORS.greyMid,
    fontWeight: '600',
  },
  amountButtonTextSelected: {
    color: COLORS.white,
  },
  customAmountContainer: {
    marginTop: 8,
  },
  customAmountLabel: {
    fontSize: 14,
    color: COLORS.greyMid,
    marginBottom: 12,
    fontWeight: '500',
  },
  amountInput: {
    backgroundColor: COLORS.lightBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 16,
    color: COLORS.white,
    fontWeight: '500',
  },
  paymentMethodsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    gap: 16,
  },
  paymentMethod: {
    alignItems: 'center',
    flex: 1,
    paddingVertical: 16,
    paddingHorizontal: 8,
    backgroundColor: COLORS.lightBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  paymentMethodIcon: {
    marginBottom: 8,
  },
  paymentMethodText: {
    fontSize: 12,
    color: COLORS.greyMid,
    textAlign: 'center',
    fontWeight: '500',
  },
  buttonContainer: {
    paddingHorizontal: 24,
    paddingTop: 8,
  },
  depositButton: {
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 18,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  depositButtonDisabled: {
    backgroundColor: COLORS.greyMid,
    opacity: 0.6,
    shadowOpacity: 0,
    elevation: 0,
  },
  depositButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.white,
    letterSpacing: 0.5,
  },
  disclaimer: {
    fontSize: 12,
    color: COLORS.greyMid,
    textAlign: 'center',
    paddingHorizontal: 24,
    paddingTop: 20,
    lineHeight: 16,
    fontWeight: '400',
  },
}); 