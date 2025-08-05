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
import styles from './styles';
import COLORS from '@/assets/colors';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { fetchTokenPrice } from '@/modules/data-module/services/tokenService';
import { formatUsdValue } from '@/modules/data-module/utils/tokenUtils';
import CustomToast from '@/shared/components/CustomToast';
import ShimmerText from '@/shared/components/ShimmerText';
import { parseSimulationError, getOperationMessages } from '../../utils/errorParsing';
import { Z_INDEX_LAYERS } from '@/shared/config/zIndexLayers';
import { showErrorNotification, showSuccessNotification } from '@/shared/state/notification/reducer';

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
  onWithdraw: (amount: string, token: TokenInfo) => Promise<boolean>;
  isProcessingWithdraw: boolean;
  selectedWithdrawToken: TokenInfo;
  onSelectWithdrawToken: (token: TokenInfo) => void;
  onOpenTokenSelection: () => void;
  balance: number;
  tokenImages: Record<string, string>;
  tokenPrices: Record<string, number>;
  // ✅ NEW: Enhanced withdrawal flow state
  withdrawStateDescription?: string | null;
  clearWithdrawState?: () => void;
  // ✅ NEW: Token-specific balances for proper display
  tokenBalances?: {
    SOL: number;
    USDC: number;
    SEND: number;
  };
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
      <View
        style={[
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            overflow: 'hidden',
          },
          style,
        ]}>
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
  selectedWithdrawToken,
  onSelectWithdrawToken,
  onOpenTokenSelection,
  balance,
  tokenImages,
  tokenPrices,
  // ✅ NEW: Enhanced withdrawal flow state
  withdrawStateDescription,
  clearWithdrawState,
  // ✅ NEW: Token-specific balances for proper display
  tokenBalances,
}) => {
  const dispatch = useDispatch();
  const [withdrawAmount, setWithdrawAmount] = useState('');

  // Toast state
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastIsError, setToastIsError] = useState(false);
  const [toastIsSuccess, setToastIsSuccess] = useState(false);
  const [toastShowLoading, setToastShowLoading] = useState(false);

  // Real-time price fetching state
  const [dynamicTokenPrices, setDynamicTokenPrices] = useState<Record<string, number>>({});
  const [fetchingPrice, setFetchingPrice] = useState(false);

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
    if (
      !operationInProgressRef.current &&
      !isProcessingWithdraw &&
      !toastShowLoading
    ) {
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

  const showToast = useCallback(
    (
      message: string,
      isError: boolean = false,
      showLoading: boolean = false,
      isSuccess: boolean = false,
    ) => {
      if (!isMountedRef.current) return;

      console.log('🎯 showToast called with:', {
        message,
        isError,
        showLoading,
        isSuccess,
      });
      setToastMessage(message);
      setToastIsError(isError);
      setToastShowLoading(showLoading);
      setToastIsSuccess(isSuccess);
      setToastVisible(true);
      console.log('🎯 Toast state should be updated now');
    },
    [],
  );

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
      if (
        isMountedRef.current &&
        (toastShowLoading || operationInProgressRef.current)
      ) {
        console.log('⏰ Safety timeout: Force clearing all loading states');
        operationInProgressRef.current = false;
        hideToast();
        showToast(
          'Operation completed. Please check your balance.',
          false,
          false,
          false,
        );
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

      if (length <= 6) return 72; // Normal size for short numbers
      else if (length <= 8) return 60; // Smaller for medium numbers
      else if (length <= 10) return 48; // Even smaller for longer numbers
      else return 36; // Very small for very long numbers
    },
    [formatWithdrawAmount],
  );

  // Fetch token price if not available in tokenPrices prop
  const fetchTokenPriceIfNeeded = useCallback(async (token: TokenInfo) => {
    // If price is already available in props or dynamic state, don't fetch
    const propsPrice = tokenPrices[token.symbol];
    const dynamicPrice = dynamicTokenPrices[token.symbol];

    if (propsPrice > 0 || dynamicPrice > 0 || fetchingPrice) {
      return;
    }

    console.log(`[WithdrawModal] Fetching real-time price for ${token.symbol} using Birdeye API`);
    setFetchingPrice(true);

    try {
      const price = await fetchTokenPrice(token);
      if (price && price > 0) {
        console.log(`[WithdrawModal] ✅ Fetched ${token.symbol} price: $${price}`);
        setDynamicTokenPrices(prev => ({
          ...prev,
          [token.symbol]: price
        }));
      } else {
        console.warn(`[WithdrawModal] ⚠️ Could not fetch price for ${token.symbol}`);
      }
    } catch (error) {
      console.error(`[WithdrawModal] ❌ Error fetching ${token.symbol} price:`, error);
    } finally {
      setFetchingPrice(false);
    }
  }, [tokenPrices, dynamicTokenPrices, fetchingPrice]);

  // Fetch price when token changes or modal opens
  useEffect(() => {
    if (visible && selectedWithdrawToken) {
      fetchTokenPriceIfNeeded(selectedWithdrawToken);
    }
  }, [visible, selectedWithdrawToken, fetchTokenPriceIfNeeded]);

  // Function to get the current token price (from props or dynamic fetch)
  const getCurrentTokenPrice = useCallback((token: TokenInfo): number => {
    const propsPrice = tokenPrices[token.symbol] || 0;
    const dynamicPrice = dynamicTokenPrices[token.symbol] || 0;
    return propsPrice > 0 ? propsPrice : dynamicPrice;
  }, [tokenPrices, dynamicTokenPrices]);

  // Get token price from props or dynamic fetch
  const tokenPrice = getCurrentTokenPrice(selectedWithdrawToken);

  // Function to get the appropriate balance for the selected token
  const getTokenBalance = useCallback((): { balance: number; symbol: string } => {
    const symbol = selectedWithdrawToken.symbol;

    // For USDC withdrawals from perps, use the perps balance
    if (symbol === 'USDC') {
      return { balance, symbol: 'USDC' };
    }

    // For other tokens, use wallet balances if available
    if (tokenBalances) {
      switch (symbol) {
        case 'SOL':
        case 'Solana':
          return { balance: tokenBalances.SOL, symbol: 'SOL' };
        case 'SEND':
          return { balance: tokenBalances.SEND, symbol: 'SEND' };
        default:
          // Fallback to USDC balance for unknown tokens
          return { balance, symbol: 'USDC' };
      }
    }

    // Fallback to original balance (USDC equivalent)
    return { balance, symbol: 'USDC' };
  }, [selectedWithdrawToken.symbol, balance, tokenBalances]);

  const handleKeypadPress = useCallback(
    (key: string) => {
      if (operationInProgressRef.current) return; // Prevent input during operation

      if (key === 'backspace') {
        setWithdrawAmount(prev => prev.slice(0, -1));
      } else if (key === '.') {
        setWithdrawAmount(prev => prev.includes('.') ? prev : prev + key);
      } else {
        setWithdrawAmount(prev => {
          // If current value is '0' and user types a non-decimal digit, replace it
          if (prev === '0' && key !== '.') {
            return key;
          }
          // For all other cases, just append
          return prev + key;
        });
      }
    },
    [],
  );

  const handleMaxAmount = () => {
    if (operationInProgressRef.current) return; // Prevent changes during operation

    const USDC_ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

    if (selectedWithdrawToken.address === USDC_ADDRESS) {
      // For USDC, max is simply the balance since we're withdrawing USDC directly
      setWithdrawAmount(balance.toString());
    } else {
      // For other tokens (like SEND/SOL), calculate max token amount that can be obtained
      // with available USDC balance. The flow will be:
      // 1. User sees max token amount they can get (e.g., 58.17 SEND)
      // 2. System calculates USD equivalent (e.g., 58.17 * SEND_price = $11.75 USDC)
      // 3. System withdraws that USDC amount from Perps
      // 4. System swaps USDC to SEND and sends SEND to user's wallet
      if (tokenPrice > 0) {
        const maxTokenAmount = balance / tokenPrice;
        // ✅ NEW: Use dynamic buffer calculation instead of hardcoded 0.5%
        const swapSizeUsd = balance; // USDC amount being swapped
        const tokenVolatility = getTokenVolatility(selectedWithdrawToken.symbol);
        const dynamicBufferPercent = calculateDynamicBufferPercent(
          maxTokenAmount,
          tokenVolatility,
          swapSizeUsd,
          0.5 // Medium network congestion
        );
        const adjustedAmount = maxTokenAmount * (1 - dynamicBufferPercent);

        // Format the amount appropriately based on size
        let formattedAmount: string;
        if (adjustedAmount < 0.001) {
          formattedAmount = adjustedAmount.toFixed(8); // Very small amounts need more precision
        } else if (adjustedAmount < 1) {
          formattedAmount = adjustedAmount.toFixed(6); // Small amounts
        } else if (adjustedAmount < 100) {
          formattedAmount = adjustedAmount.toFixed(4); // Medium amounts
        } else if (adjustedAmount < 1000) {
          formattedAmount = adjustedAmount.toFixed(2); // Large amounts
        } else {
          formattedAmount = Math.floor(adjustedAmount).toString(); // Very large amounts, no decimals
        }

        setWithdrawAmount(formattedAmount);
      } else {
        // If no price available and not currently fetching, try to fetch it
        if (!fetchingPrice) {
          console.log(`[WithdrawModal] No price available for ${selectedWithdrawToken.symbol}, attempting to fetch...`);
          fetchTokenPriceIfNeeded(selectedWithdrawToken);
        }

        // For now, fallback to showing USDC amount (existing behavior)
        console.warn(
          'No token price available for MAX calculation, using USDC amount',
        );
        setWithdrawAmount(balance.toString());
      }
    }
  };

  const handlePercentageAmount = (percentage: number) => {
    if (operationInProgressRef.current) return; // Prevent changes during operation

    const USDC_ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
    const percentageOfBalance = balance * percentage;

    if (selectedWithdrawToken.address === USDC_ADDRESS) {
      // For USDC, percentage amount is simply the percentage of USDC balance
      setWithdrawAmount(percentageOfBalance.toString());
    } else {
      // For other tokens (like SEND/SOL), calculate token amount that can be obtained
      // with the percentage of available USDC balance
      if (tokenPrice > 0) {
        const tokenAmountFromPercentage = percentageOfBalance / tokenPrice;
        // ✅ NEW: Use dynamic buffer calculation instead of hardcoded 0.5%
        const swapSizeUsd = percentageOfBalance; // USDC amount being swapped
        const tokenVolatility = getTokenVolatility(selectedWithdrawToken.symbol);
        const dynamicBufferPercent = calculateDynamicBufferPercent(
          tokenAmountFromPercentage,
          tokenVolatility,
          swapSizeUsd,
          0.5 // Medium network congestion
        );
        const adjustedAmount = tokenAmountFromPercentage * (1 - dynamicBufferPercent);

        // Format the amount appropriately based on size
        let formattedAmount: string;
        if (adjustedAmount < 0.001) {
          formattedAmount = adjustedAmount.toFixed(8); // Very small amounts need more precision
        } else if (adjustedAmount < 1) {
          formattedAmount = adjustedAmount.toFixed(6); // Small amounts
        } else if (adjustedAmount < 100) {
          formattedAmount = adjustedAmount.toFixed(4); // Medium amounts
        } else if (adjustedAmount < 1000) {
          formattedAmount = adjustedAmount.toFixed(2); // Large amounts
        } else {
          formattedAmount = Math.floor(adjustedAmount).toString(); // Very large amounts, no decimals
        }

        setWithdrawAmount(formattedAmount);
      } else {
        // If no price available and not currently fetching, try to fetch it
        if (!fetchingPrice) {
          console.log(`[WithdrawModal] No price available for ${selectedWithdrawToken.symbol}, attempting to fetch...`);
          fetchTokenPriceIfNeeded(selectedWithdrawToken);
        }

        // For now, fallback to showing USDC amount (existing behavior)
        console.warn(
          `No token price available for ${percentage * 100}% calculation, using USDC amount`,
        );
        setWithdrawAmount(percentageOfBalance.toString());
      }
    }
  };

  const handleClearAmount = () => {
    if (operationInProgressRef.current) return;
    setWithdrawAmount('');
  };

  const navigation = useNavigation();

  const handleWithdraw = async () => {
    if (
      isProcessingWithdraw ||
      toastShowLoading ||
      operationInProgressRef.current
    ) {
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
      console.log('❌ Validation failed: USD equivalent exceeds balance', {
        usdEquivalent,
        balance,
      });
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

    // ✅ ENHANCED: Multiple timeout layers for different scenarios
    const timeouts: NodeJS.Timeout[] = [];

    // Primary timeout for normal operations
    const primaryTimeoutId = safeSetTimeout(() => {
      if (isMountedRef.current && operationInProgressRef.current) {
        console.log('⏰ Primary timeout (60s) - withdraw operation taking too long');
        operationInProgressRef.current = false;
        hideToast();
        showToast('Operation timed out. Please check your transaction and try again.', true, false, false);
      }
    }, 60000); // 60 second timeout
    timeouts.push(primaryTimeoutId);

    // Backup timeout for stuck operations
    const backupTimeoutId = safeSetTimeout(() => {
      if (isMountedRef.current && (operationInProgressRef.current || toastShowLoading)) {
        console.log('⏰ Backup timeout (90s) - force clearing all withdraw states');
        operationInProgressRef.current = false;
        hideToast();
        showToast('Operation completed. Please check your balance and transaction history.', false, false, false);
      }
    }, 90000); // 90 second backup timeout
    timeouts.push(backupTimeoutId);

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

      // ✅ ENHANCED: Wrap the withdraw call with additional error handling
      let success: boolean = false;
      try {
        // Pass USD equivalent amount for proper withdrawal flow
        success = await onWithdraw(
          usdEquivalent.toString(),
          selectedWithdrawToken,
        );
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

        // Show success immediately - don't wait for balance refresh
        hideToast();
        safeSetTimeout(() => {
          if (isMountedRef.current) {
            console.log('🎉 Displaying success toast immediately');
            showToast(messages.success, false, false, true);
          }
        }, 200); // Ensure loading state is cleared before showing success

        // Close modal immediately and navigate - no delay
        safeSetTimeout(() => {
          if (isMountedRef.current) {
            console.log('🏠 Closing modal immediately and navigating home');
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
        }, 500); // Very brief delay just to show success toast, then close immediately
      } else {
        console.log('❌ FAILURE PATH: success value is not true, value:', success);
        // Clear loading toast first, then show error
        hideToast();
        safeSetTimeout(() => {
          if (isMountedRef.current && operationInProgressRef.current) {
            console.log('🚨 Displaying failure toast');
            showToast(messages.failed, true, false, false);
          }
        }, 200);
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

      // Clear loading toast first, then show parsed error
      hideToast();

      // Add delay to ensure loading state is cleared
      safeSetTimeout(() => {
        if (isMountedRef.current && operationInProgressRef.current) {
          const errorMessage = parseSimulationError(error, 'withdraw');
          console.log('🎯 Parsed error message:', errorMessage);
          console.log('📱 About to show error toast with message:', errorMessage);
          showToast(errorMessage, true, false, false);
          console.log('📱 Error toast should be visible now');
        }
      }, 200);
    } finally {
      console.log('🔚 Withdraw operation finished, cleaning up');
      operationInProgressRef.current = false;
      // Clean up any remaining timeouts
      timeouts.forEach(clearTimeout);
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

    // ✅ NEW: Clear withdrawal flow state when modal closes
    if (clearWithdrawState) {
      clearWithdrawState();
    }

    onClose();
  };

  // Updated validation logic to check USDC equivalent
  const withdrawAmountNum = parseFloat(withdrawAmount) || 0;
  const usdEquivalent = getUsdValue(withdrawAmount, tokenPrice);

  // Don't show insufficient balance errors when withdrawal is processing OR has ever started
  const isWithdrawInProgress =
    isProcessingWithdraw ||
    toastShowLoading ||
    operationInProgressRef.current ||
    hasStartedWithdrawalRef.current;

  // Use original balance during processing to prevent validation issues when balance updates mid-withdrawal
  const balanceForValidation = isWithdrawInProgress
    ? originalBalanceRef.current
    : balance;

  // Consider valid during processing to show the processing button instead of error button
  const isValidAmount =
    (withdrawAmountNum > 0 &&
      usdEquivalent <= balanceForValidation &&
      usdEquivalent > 0) ||
    isWithdrawInProgress;
  const exceedsBalance =
    withdrawAmountNum > 0 &&
    usdEquivalent > balanceForValidation &&
    !isWithdrawInProgress;

  // Check if we're still loading the price for the current token
  const isLoadingTokenPrice = fetchingPrice && tokenPrice === 0;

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
              <Text style={styles.tokenSymbol}>
                {selectedWithdrawToken.symbol}
              </Text>
            </View>

            {/* USD Conversion Display */}
            <View style={styles.usdConversionContainer}>
              <Text
                style={[
                  styles.usdConversionText,
                  // Use the enhanced isWithdrawInProgress logic for consistent styling
                  withdrawAmountNum > 0 &&
                  usdEquivalent > balanceForValidation &&
                  !isWithdrawInProgress && { color: COLORS.errorRed },
                ]}>
                {calculateUsdValue(withdrawAmount, tokenPrice)}
              </Text>
            </View>

            {/* Balance Display */}
            <Text style={styles.balanceText}>
              Available Balance: {(() => {
                const { balance: tokenBalance, symbol } = getTokenBalance();
                return `${(tokenBalance || 0).toFixed(symbol === 'USDC' ? 2 : 6)} ${symbol}`;
              })()}
            </Text>

            {/* Token Selector */}
            <TouchableOpacity
              style={styles.tokenSelector}
              onPress={onOpenTokenSelection}>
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

          {/* Action Button with Curve Effect */}
          <View style={styles.bottomSection}>
            <View style={styles.actionContainer}>
              {isValidAmount && !isLoadingTokenPrice ? (
                <TouchableOpacity
                  style={[
                    styles.depositActionButton,
                    (isProcessingWithdraw || toastShowLoading) && {
                      opacity: 0.7,
                    },
                  ]}
                  onPress={handleWithdraw}
                  disabled={isProcessingWithdraw || toastShowLoading}>
                  {isProcessingWithdraw || toastShowLoading ? (
                    <ShimmerText
                      text={withdrawStateDescription || 'Processing withdrawal...'}
                      isActive={true}
                      style={[styles.depositActionButtonText, { fontSize: 14 }]}
                    />
                  ) : (
                    <Text style={styles.depositActionButtonText}>Withdraw</Text>
                  )}
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.minimumButton, { opacity: 0.5 }]}
                  disabled={true}>
                  <Text style={styles.minimumButtonText}>
                    {isWithdrawInProgress || withdrawStateDescription
                      ? withdrawStateDescription || 'Processing Withdrawal...'
                      : withdrawAmountNum === 0
                        ? 'Enter Amount'
                        : exceedsBalance
                          ? 'Insufficient Balance'
                          : isLoadingTokenPrice
                            ? 'Loading Price...'
                            : 'Enter Amount'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>

        {/* Custom Toast - Positioned inside Modal with high z-index */}
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: Z_INDEX_LAYERS.TOAST_NOTIFICATIONS,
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