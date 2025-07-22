import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useNavigation, CommonActions } from '@react-navigation/native';
import styles from './styles';
import COLORS from '@/assets/colors';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { formatUsdValue } from '@/modules/data-module/utils/tokenUtils';
import CustomToast from '@/shared/components/CustomToast';
import { parseSimulationError, getOperationMessages } from '../../utils/errorParsing';

interface WithdrawModalProps {
  visible: boolean;
  onClose: () => void;
  onWithdraw: (amount: string, token: TokenInfo) => Promise<boolean>;
  isProcessingWithdraw: boolean;
  selectedWithdrawToken: TokenInfo;
  onSelectWithdrawToken: (token: TokenInfo) => void;
  onOpenTokenSelection: () => void;
  balance: number;
  tokenImages: Record<string, any>;
  tokenPrices: Record<string, number>;
}

// Component for token icon with fallback colors
const TokenIcon = ({
  tokenName,
  size = 20,
  style,
  tokenImages
}: {
  tokenName: string;
  size?: number;
  style?: any;
  tokenImages: Record<string, any>;
}) => {
  const imageSource = tokenImages[tokenName];
  const fallbackColors = {
    'Solana': '#9945FF',
    'USDC': '#2775CA',
    'SEND': '#4A90E2',
    'Credit / Debit Card': '#666666',
  };

  if (imageSource) {
    // Determine if it's a local image (object) or remote URL (string)
    const source = typeof imageSource === 'string'
      ? { uri: imageSource }
      : imageSource;

    return (
      <View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }, style]}>
        <Image
          source={source}
          style={{ width: size, height: size }}
          resizeMode="cover"
        />
      </View>
    );
  }

  // Fallback to colored circle
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: fallbackColors[tokenName as keyof typeof fallbackColors] || '#666666',
        },
        style,
      ]}
    />
  );
};

const WithdrawModal: React.FC<WithdrawModalProps> = ({
  visible,
  onClose,
  onWithdraw,
  isProcessingWithdraw,
  selectedWithdrawToken,
  onSelectWithdrawToken,
  onOpenTokenSelection,
  balance,
  tokenImages,
  tokenPrices,
}) => {
  const [withdrawAmount, setWithdrawAmount] = useState('');

  // Toast state
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastIsError, setToastIsError] = useState(false);
  const [toastIsSuccess, setToastIsSuccess] = useState(false);
  const [toastShowLoading, setToastShowLoading] = useState(false);

  // Ref to track if component is mounted and operation is in progress
  const isMountedRef = useRef(true);
  const operationInProgressRef = useRef(false);
  const timeoutRefs = useRef<NodeJS.Timeout[]>([]);
  const loadingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  // Store the original balance when withdrawal starts to prevent validation issues during processing
  const originalBalanceRef = useRef<number>(balance);
  
  // Track if we've ever started a withdrawal in this session to prevent red flashing
  const hasStartedWithdrawalRef = useRef<boolean>(false);

  // Cleanup timeouts when component unmounts or modal closes
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      // Clear all pending timeouts
      timeoutRefs.current.forEach(clearTimeout);
      timeoutRefs.current = [];
      if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
      }
    };
  }, []);

  // Reset state when modal visibility changes
  useEffect(() => {
    if (!visible) {
      // Clear timeouts and reset state when modal closes
      timeoutRefs.current.forEach(clearTimeout);
      timeoutRefs.current = [];
      if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
      }
      operationInProgressRef.current = false;
      hideToast();
      setWithdrawAmount('');
      // Reset original balance reference and withdrawal tracking when modal closes
      originalBalanceRef.current = balance;
      hasStartedWithdrawalRef.current = false;
    } else {
      // Reset mounted ref and update original balance when modal opens
      isMountedRef.current = true;
      originalBalanceRef.current = balance;
    }
  }, [visible, balance]);

  // Update original balance reference when balance changes but only when not processing
  useEffect(() => {
    if (!operationInProgressRef.current && !isProcessingWithdraw && !toastShowLoading) {
      originalBalanceRef.current = balance;
    }
  }, [balance, isProcessingWithdraw, toastShowLoading]);

  // Safe setTimeout that tracks refs for cleanup
  const safeSetTimeout = useCallback((callback: () => void, delay: number) => {
    const timeoutId = setTimeout(() => {
      if (isMountedRef.current) {
        callback();
      }
      // Remove from tracking array
      timeoutRefs.current = timeoutRefs.current.filter(id => id !== timeoutId);
    }, delay);
    
    timeoutRefs.current.push(timeoutId);
    return timeoutId;
  }, []);

  const showToast = useCallback((message: string, isError: boolean = false, showLoading: boolean = false, isSuccess: boolean = false) => {
    if (!isMountedRef.current) return;
    
    console.log('🎯 showToast called with:', { message, isError, showLoading, isSuccess });
    setToastMessage(message);
    setToastIsError(isError);
    setToastShowLoading(showLoading);
    setToastIsSuccess(isSuccess);
    setToastVisible(true);
    console.log('🎯 Toast state should be updated now');
  }, []);

  const hideToast = useCallback(() => {
    if (!isMountedRef.current) return;
    
    console.log('🎯 hideToast called');
    setToastVisible(false);
    setToastShowLoading(false);
    setToastIsError(false);
    setToastIsSuccess(false);
  }, []);

  // Safety mechanism to clear loading states after maximum time
  const clearLoadingStatesAfterTimeout = useCallback(() => {
    if (loadingTimeoutRef.current) {
      clearTimeout(loadingTimeoutRef.current);
    }
    
    loadingTimeoutRef.current = setTimeout(() => {
      if (isMountedRef.current && (toastShowLoading || operationInProgressRef.current)) {
        console.log('⏰ Safety timeout: Force clearing all loading states');
        operationInProgressRef.current = false;
        hideToast();
        showToast('Operation completed. Please check your balance.', false, false, false);
      }
    }, 90000); // 90 second absolute maximum
  }, [toastShowLoading, hideToast, showToast]);

  // Function to calculate USD value
  const calculateUsdValue = useCallback((amount: string, price: number) => {
    if (!price || !amount || isNaN(parseFloat(amount))) {
      return '$0.00';
    }

    const numericAmount = parseFloat(amount);
    const usdValue = numericAmount * price;
    return formatUsdValue(numericAmount, price);
  }, []);

  // Function to get numeric USD value for validation
  const getUsdValue = useCallback((amount: string, price: number): number => {
    if (!price || !amount || isNaN(parseFloat(amount))) {
      return 0;
    }
    const numericAmount = parseFloat(amount);
    return numericAmount * price;
  }, []);

  // Get token price from props
  const tokenPrice = tokenPrices[selectedWithdrawToken.symbol] || 0;

  const handleKeypadPress = useCallback((key: string) => {
    if (operationInProgressRef.current) return; // Prevent input during operation
    
    let newAmount = '';
    if (key === 'backspace') {
      newAmount = withdrawAmount.slice(0, -1);
    } else if (key === '.') {
      newAmount = withdrawAmount.includes('.') ? withdrawAmount : withdrawAmount + key;
    } else {
      newAmount = (withdrawAmount === '0' && key !== '.') ? key : withdrawAmount + key;
    }
    
    setWithdrawAmount(newAmount);
  }, [withdrawAmount]);

  const handleMaxAmount = () => {
    if (operationInProgressRef.current) return; // Prevent changes during operation
    setWithdrawAmount(balance.toString());
  };

  const handlePercentageAmount = (percentage: number) => {
    if (operationInProgressRef.current) return;
    const amount = balance * percentage;
    setWithdrawAmount(amount.toString());
  };

  const handleClearAmount = () => {
    if (operationInProgressRef.current) return;
    setWithdrawAmount('');
  };

  const navigation = useNavigation();

  const handleWithdraw = async () => {
    if (isProcessingWithdraw || toastShowLoading || operationInProgressRef.current) {
      console.log('⚠️ Withdraw already in progress, ignoring request');
      return; // Prevent multiple simultaneous withdrawals
    }

    // Validate amount before starting
    const amount = parseFloat(withdrawAmount);
    if (isNaN(amount) || amount <= 0) {
      console.log('❌ Validation failed: Invalid amount');
      showToast('Please enter a valid amount', true, false, false);
      return;
    }

    // Check if USD equivalent exceeds balance (consistent with UI validation)
    const usdEquivalent = getUsdValue(withdrawAmount, tokenPrice);
    // Use current balance for pre-withdrawal validation (not frozen balance)
    if (usdEquivalent > balance) {
      console.log('❌ Validation failed: USD equivalent exceeds balance', { usdEquivalent, balance });
      showToast('Amount exceeds available balance', true, false, false);
      return;
    }

    console.log('✅ All validations passed, starting withdrawal operation');
    operationInProgressRef.current = true;
    // Mark that we've started a withdrawal to prevent red styling
    hasStartedWithdrawalRef.current = true;
    // Capture the current balance at the moment withdrawal starts
    originalBalanceRef.current = balance;
    const messages = getOperationMessages('withdraw');
    
    // Add timeout mechanism to prevent infinite loading
    const timeoutId = safeSetTimeout(() => {
      if (isMountedRef.current && operationInProgressRef.current) {
        console.log('⏰ Withdraw operation timeout - resetting loading state');
        operationInProgressRef.current = false;
        hideToast();
        showToast('Operation timed out. Please check your transaction and try again.', true, false, false);
      }
    }, 60000); // 60 second timeout
    
    // Activate safety mechanism for absolute maximum timeout
    clearLoadingStatesAfterTimeout();
    
    try {
      console.log('🚀 Starting withdrawal process...');
      
      // Clear any existing toast first, then show loading
      hideToast();
      safeSetTimeout(() => {
        if (isMountedRef.current && operationInProgressRef.current) {
          showToast(messages.processing, false, true, false);
          console.log('📱 Loading toast should be visible now');
        }
      }, 100); // Small delay to ensure state is cleared
      
      console.log('🔄 Calling onWithdraw function...');
      // Pass USD equivalent amount for proper withdrawal flow
      const success = await onWithdraw(usdEquivalent.toString(), selectedWithdrawToken);
      console.log('📤 onWithdraw completed with success value:', success);
      
      // Clear timeout since operation completed
      clearTimeout(timeoutId);
      
      // Check if component is still mounted and operation is still current
      if (!isMountedRef.current || !operationInProgressRef.current) {
        console.log('⚠️ Component unmounted or operation cancelled during withdrawal');
        return;
      }
      
      if (success === true) {
        console.log('✅ SUCCESS PATH: Showing success immediately');
        
        // Show success immediately - don't wait for balance refresh
        hideToast();
        safeSetTimeout(() => {
          if (isMountedRef.current) {
            console.log('🎉 Displaying success toast immediately');
            showToast(messages.success, false, false, true);
          }
        }, 200); // Ensure loading state is cleared before showing success
        
        // Close modal after showing success toast for adequate time
        safeSetTimeout(() => {
          if (isMountedRef.current) {
            console.log('🏠 Closing modal after success toast display and navigating home');
            handleClose();
            // Navigate back to wallet screen after successful withdrawal
            navigation.dispatch(
              CommonActions.navigate({
                name: 'MainTabs',
                params: {
                  screen: 'Home',
                },
              })
            );
          }
        }, 2000); // Give 1.8 seconds for user to see success toast (2000ms - 200ms delay)
      } else {
        console.log('❌ FAILURE PATH: success value is not true, value:', success);
        // Clear loading toast first, then show error toast
        hideToast();
        
        // Show error as local toast
        safeSetTimeout(() => {
          if (isMountedRef.current) {
            console.log('📱 Showing error toast for general failure');
            showToast(messages.failed, true, false, false);
          }
        }, 200);
        
        // Close the modal after showing error toast for adequate time
        safeSetTimeout(() => {
          if (isMountedRef.current) {
            handleClose();
          }
        }, 2500);
      }
    } catch (error) {
      console.error('❌ EXCEPTION PATH: Withdrawal error in modal:', error);
      
      // Clear timeout since operation completed (with error)
      clearTimeout(timeoutId);
      
      // Check if component is still mounted
      if (!isMountedRef.current || !operationInProgressRef.current) {
        console.log('⚠️ Component unmounted or operation cancelled during error handling');
        return;
      }
      
      // Clear loading toast first, then show parsed error
      hideToast();
      
      // Show error as local toast
      const errorMessage = parseSimulationError(error, 'withdraw');
      console.log('🎯 Parsed error message:', errorMessage);
      
      safeSetTimeout(() => {
        if (isMountedRef.current) {
          console.log('📱 Showing error toast for parsed error:', errorMessage);
          showToast(errorMessage, true, false, false);
        }
      }, 200);
      
      // Close the modal after showing error toast for adequate time
      safeSetTimeout(() => {
        if (isMountedRef.current) {
          handleClose();
        }
      }, 2500);
    } finally {
      console.log('🔚 Withdrawal operation finished, cleaning up');
      operationInProgressRef.current = false;
    }
  };

  const handleClose = () => {
    // Only allow closing if no operation is in progress
    if (operationInProgressRef.current) {
      console.log('⚠️ Cannot close modal while operation is in progress');
      return;
    }
    
    setWithdrawAmount('');
    hideToast();
    // Clear all timeouts
    timeoutRefs.current.forEach(clearTimeout);
    timeoutRefs.current = [];
    onClose();
  };

  // Updated validation logic to check USDC equivalent
  const withdrawAmountNum = parseFloat(withdrawAmount) || 0;
  const usdEquivalent = getUsdValue(withdrawAmount, tokenPrice);
  
  // Don't show insufficient balance errors when withdrawal is processing OR has ever started
  const isWithdrawInProgress = isProcessingWithdraw || toastShowLoading || operationInProgressRef.current || hasStartedWithdrawalRef.current;
  
  // Use original balance during processing to prevent validation issues when balance updates mid-withdrawal
  const balanceForValidation = isWithdrawInProgress ? originalBalanceRef.current : balance;
  
  // Consider valid during processing to show the processing button instead of error button
  const isValidAmount = (withdrawAmountNum > 0 && usdEquivalent <= balanceForValidation && usdEquivalent > 0) || isWithdrawInProgress;
  const exceedsBalance = withdrawAmountNum > 0 && usdEquivalent > balanceForValidation && !isWithdrawInProgress;

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={handleClose}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={handleClose} style={styles.backButton}>
              <Text style={styles.backButtonText}>←</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Withdraw From Pluto Perps</Text>
            <View style={{ width: 40 }} />
          </View>

          {/* Amount and Token Display */}
          <View style={styles.amountSection}>
            <View style={styles.amountContainer}>
              <Text style={styles.amountNumber}>
                {withdrawAmount || '0'}
              </Text>
              <Text style={styles.tokenSymbol}>
                {selectedWithdrawToken.symbol}
              </Text>
            </View>

            {/* USD Conversion Display */}
            <View style={styles.usdConversionContainer}>
              <Text style={[
                styles.usdConversionText,
                // Use the enhanced isWithdrawInProgress logic for consistent styling
                withdrawAmountNum > 0 && 
                usdEquivalent > balanceForValidation && 
                !isWithdrawInProgress && { color: COLORS.errorRed }
              ]}>
                {calculateUsdValue(withdrawAmount, tokenPrice)}
              </Text>
            </View>

            {/* Balance Display */}
            <Text style={styles.balanceText}>
              Available Balance: {(balance || 0).toFixed(2)} USDC
            </Text>

            {/* Token Selector */}
            <TouchableOpacity
              style={styles.tokenSelector}
              onPress={onOpenTokenSelection}
            >
              <TokenIcon
                tokenName={selectedWithdrawToken.symbol}
                size={24}
                style={{ marginRight: 8 }}
                tokenImages={tokenImages}
              />
              <Text style={styles.tokenSelectorText}>
                {selectedWithdrawToken.symbol}
              </Text>
              <Text style={styles.dropdownIcon}>▼</Text>
            </TouchableOpacity>
          </View>

          {/* Numeric Keypad */}
          <View style={styles.keypad}>
            <View style={styles.keypadRow}>
              <TouchableOpacity
                style={styles.keypadUtilityButton}
                onPress={handleMaxAmount}
              >
                <Text style={styles.keypadUtilityButtonText}>MAX</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('1')}
              >
                <Text style={styles.keypadText}>1</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('2')}
              >
                <Text style={styles.keypadText}>2</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('3')}
              >
                <Text style={styles.keypadText}>3</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.keypadRow}>
              <TouchableOpacity
                style={styles.keypadUtilityButton}
                onPress={() => handlePercentageAmount(0.75)}
              >
                <Text style={styles.keypadUtilityButtonText}>75%</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('4')}
              >
                <Text style={styles.keypadText}>4</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('5')}
              >
                <Text style={styles.keypadText}>5</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('6')}
              >
                <Text style={styles.keypadText}>6</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.keypadRow}>
              <TouchableOpacity
                style={styles.keypadUtilityButton}
                onPress={() => handlePercentageAmount(0.5)}
              >
                <Text style={styles.keypadUtilityButtonText}>50%</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('7')}
              >
                <Text style={styles.keypadText}>7</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('8')}
              >
                <Text style={styles.keypadText}>8</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('9')}
              >
                <Text style={styles.keypadText}>9</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.keypadRow}>
              <TouchableOpacity
                style={styles.keypadUtilityButton}
                onPress={handleClearAmount}
              >
                <Text style={styles.keypadUtilityButtonText}>CLR</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('.')}
              >
                <Text style={styles.keypadText}>.</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('0')}
              >
                <Text style={styles.keypadText}>0</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('backspace')}
              >
                <Text style={styles.keypadText}>←</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Action Button with Curve Effect */}
          <View style={styles.bottomSection}>
            <View style={styles.actionContainer}>
              {isValidAmount ? (
                <TouchableOpacity
                  style={[
                    styles.depositActionButton,
                    (isProcessingWithdraw || toastShowLoading) && { opacity: 0.7 }
                  ]}
                  onPress={handleWithdraw}
                  disabled={isProcessingWithdraw || toastShowLoading}
                >
                  {(isProcessingWithdraw || toastShowLoading) ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <Text style={styles.depositActionButtonText}>
                      Withdraw
                    </Text>
                  )}
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.minimumButton, { opacity: 0.5 }]}
                  disabled={true}
                >
                  <Text style={styles.minimumButtonText}>
                    {isWithdrawInProgress ? 'Processing Withdrawal...' :
                      withdrawAmountNum === 0 ? 'Enter Amount' :
                        exceedsBalance ? 'Insufficient Balance' :
                          !tokenPrice ? 'Loading Price...' : 'Enter Amount'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>

        {/* Custom Toast - Positioned inside Modal with high z-index */}
        <View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 99999,
          pointerEvents: toastVisible ? 'auto' : 'none', // Allow interaction when toast is visible
        }}>
          <CustomToast
            isVisible={toastVisible}
            message={toastMessage}
            isError={toastIsError}
            isSuccess={toastIsSuccess}
            showLoading={toastShowLoading}
            onHide={hideToast}
            autoHide={!toastShowLoading} // Don't auto-hide when loading
          />
        </View>
      </View>
    </Modal>
  );
};

export default WithdrawModal; 