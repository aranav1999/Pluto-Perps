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
import { useDispatch } from 'react-redux';
import BN from 'bn.js';
import styles from './styles';
import COLORS from '@/assets/colors';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { TOKEN_IMAGES } from '@/shared/config/tokenMaps';


import ShimmerText from '@/shared/components/ShimmerText';
import { parseSimulationError, getOperationMessages } from '../../utils/errorParsing';
// TransactionNotification suppression removed - using CustomToast only
import { useToast } from '@/shared/contexts/ToastContext';
import {
  usdcToLamports,
  lamportsToUsdc,
  formatBNForDisplay,
  parseUserInputToLamports,
  canWithdraw,
  adjustWithdrawalAmount,
  getMaxWithdrawable
} from '@/shared/utils/precisionMath';
import { SwipeToConfirmSlider } from '@/modules/swap/components/SwipeToConfirmSlider';

// ✅ NEW: Dynamic buffer calculation helpers
const getTokenVolatility = (tokenSymbol: string): number => {
  // Volatility estimates based on token type
  const volatilityMap: Record<string, number> = {
    'SOL': 0.03,    // 3% volatility
    'USDC': 0.005,  // 0.5% volatility
    'USDT': 0.005,  // 0.5% volatility
    'BTC': 0.04,    // 4% volatility
    'ETH': 0.04,    // 4% volatility
    'BONK': 0.08,   // 8% volatility for meme coins
    'PEPE': 0.08,   // 8% volatility for meme coins
    'SEND': 0.06,   // 6% volatility for SEND
    'WIF': 0.08,    // 8% volatility for meme coins
    'POPCAT': 0.08, // 8% volatility for meme coins
  };

  return volatilityMap[tokenSymbol] || 0.05; // Default 5% volatility
};

const calculateDynamicBufferPercent = (
  expectedAmount: number,
  tokenVolatility: number,
  swapSizeUsd: number,
  networkCongestion: number = 0.5
): number => {
  // Base buffer percentage (0.1% minimum)
  let bufferPercent = Math.max(0.001, expectedAmount * 0.00001);

  // Volatility adjustment (0-4% additional based on token)
  bufferPercent += Math.min(tokenVolatility * 0.02, 0.04);

  // Size adjustment (larger swaps have more slippage)
  if (swapSizeUsd > 10000) bufferPercent += 0.004;
  else if (swapSizeUsd > 5000) bufferPercent += 0.003;
  else if (swapSizeUsd > 1000) bufferPercent += 0.002;

  // Network congestion adjustment
  bufferPercent += networkCongestion * 0.002;

  // Cap the buffer at reasonable bounds (0.1% to 5%)
  return Math.max(0.001, Math.min(bufferPercent, 0.05));
};


interface WithdrawModalProps {
  visible: boolean;
  onClose: () => void;
  onWithdraw: (amountLamports: BN) => Promise<boolean>; // ✅ UPDATED: Now expects BN lamports
  isProcessingWithdraw: boolean;
  balance: number; // DEPRECATED: Use freeCollateral instead
  balanceRaw?: string; // DEPRECATED: Use freeCollateralRaw instead
  // ✅ NEW: Enhanced withdrawal flow state
  withdrawStateDescription?: string | null;
  clearWithdrawState?: () => void;
  // ✅ REQUIRED: Free collateral support - this is what will be displayed as available balance
  freeCollateral?: number; // Actual withdrawable amount (required for proper display)
  freeCollateralRaw?: string; // Raw BN as string for precise calculations (required for proper calculations)
}

// Component for token icon with fallback colors
const TokenIcon = ({
  tokenName,
  size = 20,
  style,
  tokenImages,
}: {
  tokenName: string;
  size?: number;
  style?: any;
  tokenImages: Record<string, string>;
}) => {
  const imageSource = tokenImages[tokenName];
  const fallbackColors = {
    Solana: '#9945FF',
    USDC: '#2775CA',
    SEND: '#4A90E2',
    'Credit / Debit Card': '#666666',
  };

  if (imageSource) {
    // Determine if it's a local image (object) or remote URL (string)
    const source = typeof imageSource === 'string' ? { uri: imageSource } : imageSource;

    return (
      <View style={[{ borderRadius: 40 / 2, overflow: 'hidden' }, style]}>
        <Image
          source={source}
          style={{ width: 40, height: 40 }}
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
          backgroundColor:
            fallbackColors[tokenName as keyof typeof fallbackColors] ||
            '#666666',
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
  balance,
  balanceRaw = '0', // ✅ NEW: Default to '0' if not provided
  // ✅ NEW: Enhanced withdrawal flow state
  withdrawStateDescription,
  clearWithdrawState,
  // ✅ NEW: Free collateral support
  freeCollateral,
  freeCollateralRaw,
}) => {
  const dispatch = useDispatch();
  const { showToast: showGlobalToast } = useToast();
  const [withdrawAmount, setWithdrawAmount] = useState('');

  // ✅ UPDATED: Always use free collateral as the display balance
  const getDisplayBalance = useCallback(() => {
    // Always use free collateral - this is the actual withdrawable amount
    return freeCollateral || 0;
  }, [freeCollateral]);

  const getBalanceRaw = useCallback(() => {
    // Always use free collateral raw - this is the actual withdrawable amount in precise format
    return freeCollateralRaw || '0';
  }, [freeCollateralRaw]);

  const getBalanceLabel = useCallback(() => {
    // Always show as "Available Balance" since we're now always showing free collateral
    return 'Available Balance';
  }, []);

  // ✅ NEW: Track precise BN amount internally
  const [withdrawAmountBN, setWithdrawAmountBN] = useState<BN>(new BN(0));
  const [amountValidationError, setAmountValidationError] = useState<string | null>(null);



  // Ref to track if component is mounted and operation is in progress
  const isMountedRef = useRef(true);
  const operationInProgressRef = useRef(false);
  const timeoutRefs = useRef<NodeJS.Timeout[]>([]);
  const loadingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Store the original balance when withdrawal starts to prevent validation issues during processing
  const originalBalanceRef = useRef<number>(getDisplayBalance());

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
      setWithdrawAmount('');
      setWithdrawAmountBN(new BN(0)); // ✅ NEW: Reset BN amount
      setAmountValidationError(null); // ✅ NEW: Clear validation errors
      // Reset original balance reference and withdrawal tracking when modal closes
      originalBalanceRef.current = getDisplayBalance();
      hasStartedWithdrawalRef.current = false;
    } else {
      // Reset mounted ref and update original balance when modal opens
      isMountedRef.current = true;
      originalBalanceRef.current = getDisplayBalance();
    }
  }, [visible, freeCollateral, getDisplayBalance]);

  // Update original balance reference when balance changes but only when not processing
  useEffect(() => {
    if (
      !operationInProgressRef.current &&
      !isProcessingWithdraw
    ) {
      originalBalanceRef.current = getDisplayBalance();
    }
  }, [freeCollateral, isProcessingWithdraw, getDisplayBalance]);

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



  // Safety mechanism to clear loading states after maximum time
  const clearLoadingStatesAfterTimeout = useCallback(() => {
    if (loadingTimeoutRef.current) {
      clearTimeout(loadingTimeoutRef.current);
    }

    loadingTimeoutRef.current = setTimeout(() => {
      if (isMountedRef.current && operationInProgressRef.current) {
        console.log('⏰ Safety timeout: Force clearing all loading states');
        operationInProgressRef.current = false;
        showGlobalToast('Operation completed. Please check your balance.');
      }
    }, 90000); // 90 second absolute maximum
  }, [showGlobalToast]);

  // For USDC withdrawals, amount is already USD value
  const calculateUsdValue = useCallback((amount: string) => {
    if (!amount || isNaN(parseFloat(amount))) {
      return '$0.00';
    }
    const numericAmount = parseFloat(amount);
    return `$${numericAmount.toFixed(2)}`;
  }, []);

  // For USDC withdrawals, amount is already in USD
  const getUsdValue = useCallback((amount: string): number => {
    if (!amount || isNaN(parseFloat(amount))) {
      return 0;
    }
    return parseFloat(amount);
  }, []);

  // Function to format the withdraw amount for better UI display
  const formatWithdrawAmount = useCallback((amount: string): string => {
    if (!amount) return '0';

    // Handle special cases for user input preservation
    if (amount === '.') return '0.';
    if (amount === '0') return '0';

    // If input starts with decimal point, add leading zero
    let formattedAmount = amount;
    if (amount.startsWith('.')) {
      formattedAmount = '0' + amount;
    }

    // Remove leading zeros except for the one before decimal point
    formattedAmount = formattedAmount.replace(/^0+(?=\d)/, '');
    if (formattedAmount.startsWith('.')) {
      formattedAmount = '0' + formattedAmount;
    }

    // Parse to check if it's a valid number
    const numericAmount = parseFloat(formattedAmount);
    if (isNaN(numericAmount)) return '0';

    // If the formatted amount is the same as user input (or very close), preserve user input
    // This prevents reformatting during active typing
    if (Math.abs(parseFloat(amount.startsWith('.') ? '0' + amount : amount) - numericAmount) < 0.0000001) {
      return formattedAmount;
    }

    // Only apply extensive formatting for calculated/final values
    // For very small amounts (< 0.001), show more decimals
    if (numericAmount < 0.001 && numericAmount > 0) {
      return numericAmount.toFixed(6);
    }
    // For small amounts (< 1), show 4 decimals
    else if (numericAmount < 1) {
      return numericAmount.toFixed(4);
    }
    // For medium amounts (< 100), show 2 decimals
    else if (numericAmount < 100) {
      return numericAmount.toFixed(2);
    }
    // For large amounts (< 1000), show 1 decimal
    else if (numericAmount < 1000) {
      return numericAmount.toFixed(1);
    }
    // For very large amounts, show no decimals
    else {
      return Math.floor(numericAmount).toLocaleString();
    }
  }, []);

  // Function to get dynamic font size based on amount length
  const getAmountFontSize = useCallback(
    (amount: string): number => {
      const formattedAmount = formatWithdrawAmount(amount);
      const length = formattedAmount.length;

      // More granular font scaling to prevent overflow
      if (length <= 4) return 72; // Normal size for very short numbers
      else if (length <= 6) return 64; // Slightly smaller for short numbers
      else if (length <= 8) return 56; // Medium size for medium numbers
      else if (length <= 10) return 48; // Smaller for longer numbers
      else if (length <= 12) return 40; // Even smaller for very long numbers
      else if (length <= 15) return 32; // Very small for extremely long numbers
      else return 24; // Minimum size for overflow prevention
    },
    [formatWithdrawAmount],
  );



  const handleKeypadPress = useCallback(
    (key: string) => {
      if (operationInProgressRef.current) return; // Prevent input during operation

      let newAmount = '';
      if (key === 'backspace') {
        newAmount = withdrawAmount.slice(0, -1);
      } else if (key === '.') {
        newAmount = withdrawAmount.includes('.') ? withdrawAmount : withdrawAmount + key;
      } else {
        // If current value is '0' and user types a non-decimal digit, replace it
        if (withdrawAmount === '0' && key !== '.') {
          newAmount = key;
        } else {
          // For all other cases, just append
          newAmount = withdrawAmount + key;
        }
      }

      // ✅ NEW: Prevent input that would cause UI overflow (max 18 characters)
      if (newAmount.length > 18) {
        console.log('⚠️ Input length limit reached, ignoring keypress');
        return;
      }

      // ✅ NEW: Additional check for formatted display length to prevent overflow
      const formattedLength = formatWithdrawAmount(newAmount).length;
      if (formattedLength > 20) {
        console.log('⚠️ Formatted display length limit reached, ignoring keypress');
        return;
      }

      // ✅ NEW: Update both string and BN amounts with validation
      const { lamports, isValid, error } = parseUserInputToLamports(newAmount);
      setWithdrawAmount(newAmount);
      setWithdrawAmountBN(lamports);
      setAmountValidationError(isValid ? null : error || null);
    },
    [withdrawAmount, formatWithdrawAmount],
  );

  const handleMaxAmount = () => {
    if (operationInProgressRef.current) return; // Prevent changes during operation

    // ✅ NEW: Use precise BN balance for max calculation (free collateral if available)
    const balanceBN = new BN(getBalanceRaw());
    const maxWithdrawableBN = getMaxWithdrawable(balanceBN, 1000); // Leave 0.001 USDC buffer
    const maxAmountStr = lamportsToUsdc(maxWithdrawableBN);

    setWithdrawAmount(maxAmountStr);
    setWithdrawAmountBN(maxWithdrawableBN);
    setAmountValidationError(null);
  };

  const handlePercentageAmount = (percentage: number) => {
    if (operationInProgressRef.current) return; // Prevent changes during operation

    // ✅ NEW: Use precise BN balance for percentage calculation (free collateral if available)
    const balanceBN = new BN(getBalanceRaw());
    const percentageBN = balanceBN.mul(new BN(Math.floor(percentage * 10000))).div(new BN(10000)); // Precise percentage
    const percentageAmountStr = lamportsToUsdc(percentageBN);

    setWithdrawAmount(percentageAmountStr);
    setWithdrawAmountBN(percentageBN);
    setAmountValidationError(null);
  };

  const handleClearAmount = () => {
    if (operationInProgressRef.current) return;
    setWithdrawAmount('');
    setWithdrawAmountBN(new BN(0)); // ✅ NEW: Clear BN amount
    setAmountValidationError(null); // ✅ NEW: Clear validation errors
  };

  const navigation = useNavigation();

  const handleWithdraw = async () => {
    if (isProcessingWithdraw || operationInProgressRef.current) {
      console.log('⚠️ Withdraw already in progress, ignoring request');
      return; // Prevent multiple simultaneous withdrawals
    }

    // ✅ NEW: Validate BN amount and check for validation errors
    if (amountValidationError) {
      console.log('❌ Validation failed: Invalid amount format:', amountValidationError);
      showGlobalToast(amountValidationError, true);
      return;
    }

    if (withdrawAmountBN.isZero()) {
      console.log('❌ Validation failed: Amount is zero');
      showGlobalToast('Please enter a valid amount', true);
      return;
    }

    // ✅ NEW: Check if amount exceeds balance using precise BN comparison (free collateral if available)
    const balanceBN = new BN(getBalanceRaw());
    if (!canWithdraw(withdrawAmountBN, balanceBN, 1000)) {
      console.log('❌ Validation failed: Amount exceeds balance', {
        requestedLamports: withdrawAmountBN.toString(),
        availableLamports: balanceBN.toString(),
        requestedUSD: lamportsToUsdc(withdrawAmountBN),
        availableUSD: lamportsToUsdc(balanceBN),
      });
      showGlobalToast('Amount exceeds available balance', true);
      return;
    }

    console.log('✅ All validations passed, starting withdrawal operation');
    operationInProgressRef.current = true;
    // Mark that we've started a withdrawal to prevent red styling
    hasStartedWithdrawalRef.current = true;
    // Capture the current balance at the moment withdrawal starts
    originalBalanceRef.current = getDisplayBalance();
    const messages = getOperationMessages('withdraw');

    // ✅ ENHANCED: Multiple timeout layers for different scenarios
    const timeouts: NodeJS.Timeout[] = [];

    // Primary timeout for normal operations
    const primaryTimeoutId = safeSetTimeout(() => {
      if (isMountedRef.current && operationInProgressRef.current) {
        console.log('⏰ Primary timeout (60s) - withdraw operation taking too long');
        operationInProgressRef.current = false;
        showGlobalToast('Operation timed out. Please check your transaction and try again.', true);
      }
    }, 60000); // 60 second timeout
    timeouts.push(primaryTimeoutId);

    // Backup timeout for stuck operations
    const backupTimeoutId = safeSetTimeout(() => {
      if (isMountedRef.current && operationInProgressRef.current) {
        console.log('⏰ Backup timeout (90s) - force clearing all withdraw states');
        operationInProgressRef.current = false;
        showGlobalToast('Operation completed. Please check your balance and transaction history.');
      }
    }, 90000); // 90 second backup timeout
    timeouts.push(backupTimeoutId);

    // Activate safety mechanism for absolute maximum timeout
    clearLoadingStatesAfterTimeout();

    try {
      console.log('🚀 Starting withdrawal process...');

      console.log('🔄 Calling onWithdraw function...');

      // ✅ ENHANCED: Wrap the withdraw call with additional error handling
      let success: boolean = false;
      try {
        // ✅ NEW: Pass precise BN lamports amount for withdrawal flow
        success = await onWithdraw(withdrawAmountBN);
        console.log('📤 onWithdraw completed with success value:', success);
      } catch (withdrawError) {
        console.error('❌ onWithdraw threw an error:', withdrawError);
        // Clear timeouts since operation completed (with error)
        timeouts.forEach(clearTimeout);

        // Check if component is still mounted
        if (!isMountedRef.current || !operationInProgressRef.current) {
          console.log('⚠️ Component unmounted or operation cancelled during error handling');
          return;
        }

        // Re-throw to be caught by outer catch block
        throw withdrawError;
      }

      // Clear timeouts since operation completed successfully
      timeouts.forEach(clearTimeout);

      // Check if component is still mounted and operation is still current
      if (!isMountedRef.current || !operationInProgressRef.current) {
        console.log('⚠️ Component unmounted or operation cancelled during withdrawal');
        return;
      }

      console.log('🔍 WithdrawModal: Operation completed, success value:', success, 'type:', typeof success);

      if (success === true) {
        console.log('✅ SUCCESS PATH: Showing success immediately');

        // Clear the operation in progress flag BEFORE showing success
        operationInProgressRef.current = false;

        // Close modal first so toast is not occluded by Modal
        safeSetTimeout(() => {
          if (isMountedRef.current) {
            console.log('🏠 Closing modal immediately');
            handleClose();
            // Only navigate if we're not already on Home screen
            const currentState = navigation.getState();
            const currentRoute = currentState?.routes?.[currentState?.index || 0];
            const isOnHomeScreen = currentRoute?.name === 'MainTabs' &&
              (currentRoute?.params as any)?.screen === 'Home';

            if (!isOnHomeScreen) {
              console.log('🏠 Navigating back to Home screen after successful withdrawal');
              navigation.dispatch(
                CommonActions.navigate({
                  name: 'MainTabs',
                  params: {
                    screen: 'Home',
                  },
                })
              );
            } else {
              console.log('🏠 Already on Home screen, no navigation needed');
            }
          }
        }, 200);

        // Show global success toast after closing modal (do NOT guard on isMounted)
        setTimeout(() => {
          console.log('🎉 Displaying GLOBAL success toast');
        }, 400);

        // TransactionNotification removed - using CustomToast only
      } else {
        console.log('❌ FAILURE PATH: success value is not true, value:', success);
      }
    } catch (error) {
      console.error('❌ EXCEPTION PATH: Withdraw error in modal:', error);

      // Clear timeouts since operation completed (with error)
      timeouts.forEach(clearTimeout);

      // Check if component is still mounted
      if (!isMountedRef.current || !operationInProgressRef.current) {
        console.log(
          '⚠️ Component unmounted or operation cancelled during error handling',
        );
        return;
      }

      // Show parsed error using global toast - only once after error
      const errorMessage = parseSimulationError(error, 'withdraw');
      console.log('🎯 Parsed error message:', errorMessage);
      showGlobalToast(errorMessage, true);
    } finally {
      console.log('🔚 Withdraw operation finished, cleaning up');
      operationInProgressRef.current = false;
      // Clean up any remaining timeouts
      timeouts.forEach(clearTimeout);
      // TransactionNotification removed - using CustomToast only
    }
  };

  const handleClose = () => {
    // Only allow closing if no operation is in progress
    if (operationInProgressRef.current) {
      console.log('⚠️ Cannot close modal while operation is in progress');
      return;
    }

    setWithdrawAmount('');
    // Clear all timeouts
    timeoutRefs.current.forEach(clearTimeout);
    timeoutRefs.current = [];

    // ✅ NEW: Clear withdrawal flow state when modal closes
    if (clearWithdrawState) {
      clearWithdrawState();
    }

    onClose();
  };

  // ✅ NEW: Updated validation logic using precise BN amounts (free collateral if available)
  const balanceBN = new BN(getBalanceRaw());
  const originalBalanceBN = new BN(getBalanceRaw()); // Could be enhanced to track original balance in BN format

  // Don't show insufficient balance errors when withdrawal is processing OR has ever started
  const isWithdrawInProgress =
    isProcessingWithdraw ||
    operationInProgressRef.current ||
    hasStartedWithdrawalRef.current;

  // Use precise BN comparison for validation
  const balanceForValidationBN = isWithdrawInProgress ? originalBalanceBN : balanceBN;

  // Consider valid during processing to show the processing button instead of error button
  const isValidAmount =
    (!withdrawAmountBN.isZero() &&
      !amountValidationError &&
      canWithdraw(withdrawAmountBN, balanceForValidationBN, 1000)) ||
    isWithdrawInProgress;

  const exceedsBalance =
    !withdrawAmountBN.isZero() &&
    !canWithdraw(withdrawAmountBN, balanceForValidationBN, 1000) &&
    !isWithdrawInProgress;

  // For USDC withdrawals, no price loading needed
  const isLoadingTokenPrice = false;

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={handleClose} style={styles.backButton}>
              <Text style={styles.backButtonText}>←</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Transfer to Spot</Text>
            <View style={{ width: 40 }} />
          </View>

          {/* Amount and Token Display */}
          <View style={styles.amountSection}>
            <View style={styles.amountContainer}>
              <Text
                style={[
                  styles.amountNumber,
                  { fontSize: getAmountFontSize(withdrawAmount) },
                ]}>
                {formatWithdrawAmount(withdrawAmount)}
              </Text>
              <Text style={styles.tokenSymbol}>USDC</Text>
            </View>

            {/* Balance Display */}
            <Text style={styles.balanceText}>
              {getBalanceLabel()}: ${getDisplayBalance().toFixed(2)} USDC
            </Text>

            {/* USDC Label */}
            <View style={styles.tokenSelector}>
              <TokenIcon
                tokenName="USDC"
                size={24}
                style={{ marginRight: 8 }}
                tokenImages={{ USDC: TOKEN_IMAGES.USDC }}
              />
              <Text style={styles.tokenSelectorText}>USDC</Text>
            </View>
          </View>

          {/* Slider above keypad (relative layout) */}
          <View style={styles.sliderContainer}>
            <View style={styles.swipeContainer}>
              <SwipeToConfirmSlider
                onSwipeComplete={handleWithdraw}
                disabled={
                  isProcessingWithdraw ||
                  !isValidAmount ||
                  isLoadingTokenPrice
                }
                loading={isProcessingWithdraw}
                text={
                  !withdrawAmount ? 
                    'Swipe to Withdraw' :
                  exceedsBalance ? 
                    'Insufficient Balance' :
                    'Swipe to Withdraw'
                }
                completedText="Processing Withdrawal..."
                resultMsg={withdrawStateDescription || ''}
                errorMsg={''}
                rollingStatuses={['Processing', 'Withdraw in Progress', 'Finalising']}
              />
            </View>
          </View>

          {/* Enhanced Numeric Keypad */}
          <View style={styles.keypad}>
            <View style={styles.keypadRow}>
              <TouchableOpacity
                style={styles.keypadUtilityButton}
                onPress={handleMaxAmount}>
                <Text style={styles.keypadUtilityButtonText}>MAX</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('1')}>
                <Text style={styles.keypadText}>1</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('2')}>
                <Text style={styles.keypadText}>2</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('3')}>
                <Text style={styles.keypadText}>3</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.keypadRow}>
              <TouchableOpacity
                style={styles.keypadUtilityButton}
                onPress={() => handlePercentageAmount(0.75)}>
                <Text style={styles.keypadUtilityButtonText}>75%</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('4')}>
                <Text style={styles.keypadText}>4</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('5')}>
                <Text style={styles.keypadText}>5</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('6')}>
                <Text style={styles.keypadText}>6</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.keypadRow}>
              <TouchableOpacity
                style={styles.keypadUtilityButton}
                onPress={() => handlePercentageAmount(0.5)}>
                <Text style={styles.keypadUtilityButtonText}>50%</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('7')}>
                <Text style={styles.keypadText}>7</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('8')}>
                <Text style={styles.keypadText}>8</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('9')}>
                <Text style={styles.keypadText}>9</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.keypadRow}>
              <TouchableOpacity
                style={styles.keypadUtilityButton}
                onPress={handleClearAmount}>
                <Text style={styles.keypadUtilityButtonText}>CLR</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('.')}>
                <Text style={styles.keypadText}>.</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('0')}>
                <Text style={styles.keypadText}>0</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('backspace')}>
                <Text style={styles.keypadText}>←</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* end slider above keypad */}
        </View>
      </View>
    </Modal>
  );
};

export default WithdrawModal; 