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
import BN from 'bn.js';
import styles from './styles';
import COLORS from '@/assets/colors';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { fetchTokenPrice } from '@/modules/data-module/services/tokenService';
import CustomToast from '@/shared/components/CustomToast';
import ShimmerText from '@/shared/components/ShimmerText';
import { parseSimulationError, getOperationMessages } from '../../utils/errorParsing';
import { Z_INDEX_LAYERS } from '@/shared/config/zIndexLayers';
import { useAppSelector } from '@/shared/hooks';
import { selectIsDriftServiceReady } from '@/shared/state/perpsPositions/selectors';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import {
  usdcToLamports,
  lamportsToUsdc,
  formatBNForDisplay,
  parseUserInputToLamports,
  parseUserInputToTokenBaseUnits,
  toTokenBaseUnits,
  fromTokenBaseUnits
} from '@/shared/utils/precisionMath';
import { UnifiedButton } from '@/shared/components/UnifiedButton';
import { ButtonVariant, ButtonStateConfig } from '@/shared/components/UnifiedButton/types';
import { Easing } from 'react-native';

import { PublicKey } from '@solana/web3.js';
import { useDispatch } from 'react-redux';
import { clearNotification, enableTransactionNotifications, suppressTransactionNotifications } from '@/shared/state/notification/reducer';
import { useToast } from '@/shared/contexts/ToastContext';

// Custom state machine for deposit button
const depositStates: ButtonStateConfig[] = [
  {
    id: 'idle',
    text: 'Deposit',
    duration: 0,
    hapticFeedback: false,
    style: {
      animation: 'fade',
      direction: 'none',
      easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
    }
  },
  {
    id: 'idle_create_account',
    text: 'Create Account & Deposit',
    duration: 0,
    hapticFeedback: false,
    style: {
      animation: 'fade',
      direction: 'none',
      easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
    }
  },
  {
    id: 'initiating',
    text: 'Initiating Deposit...',
    duration: 1000,
    hapticFeedback: true,
    style: {
      animation: 'slide',
      direction: 'up',
      easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
    }
  },
  {
    id: 'processing',
    text: 'Processing Deposit...',
    duration: 1500,
    hapticFeedback: true,
    style: {
      animation: 'slide',
      direction: 'up',
      easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
    }
  },
  {
    id: 'confirming',
    text: 'Confirming Transaction...',
    duration: 1800,
    hapticFeedback: false,
    style: {
      animation: 'slide',
      direction: 'up',
      easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
    }
  },
  {
    id: 'finalizing',
    text: 'Finalizing Deposit...',
    duration: 1200,
    hapticFeedback: false,
    style: {
      animation: 'slide',
      direction: 'up',
      easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
    }
  },
  {
    id: 'complete',
    text: 'Deposit Complete ✓',
    duration: 800,
    hapticFeedback: true,
    style: {
      animation: 'scale',
      direction: 'none',
      easing: Easing.bezier(0.68, -0.55, 0.265, 1.55)
    }
  }
];

interface DepositModalProps {
  visible: boolean;
  onClose: () => void;
  hasUserAccount: boolean;
  onDeposit: (amount: string | BN, token: TokenInfo) => Promise<boolean>; // ✅ NEW: Support both string and BN
  isProcessingDeposit: boolean;
  depositStateDescription?: string | null;
  clearDepositState?: () => void;
  selectedToken: TokenInfo;
  onSelectToken: (token: TokenInfo) => void;
  onOpenTokenSelection: () => void;
  walletBalances: Record<string, { balance: string; usdValue: number }>;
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

const DepositModal: React.FC<DepositModalProps> = ({
  visible,
  onClose,
  hasUserAccount,
  onDeposit,
  isProcessingDeposit,
  depositStateDescription,
  clearDepositState,
  selectedToken,
  onOpenTokenSelection,
  walletBalances,
  tokenImages,
  tokenPrices,
}) => {
  const dispatch = useDispatch();
  const { showToast: showGlobalToast } = useToast();
  const [depositAmount, setDepositAmount] = useState('');

  // ✅ NEW: Track precise BN amount for USDC and other tokens
  const [depositAmountBN, setDepositAmountBN] = useState<BN>(new BN(0));
  const [amountValidationError, setAmountValidationError] = useState<string | null>(null);

  // Toast state
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastIsError, setToastIsError] = useState(false);
  const [toastIsSuccess, setToastIsSuccess] = useState(false);
  const [toastShowLoading, setToastShowLoading] = useState(false);

  // Real-time price fetching state
  const [dynamicTokenPrices, setDynamicTokenPrices] = useState<Record<string, number>>({});
  const [fetchingPrice, setFetchingPrice] = useState(false);

  // Ref to track if component is mounted
  const isMountedRef = useRef(true);

  // Check if drift service is ready
  const isDriftServiceReadyRedux = useAppSelector(selectIsDriftServiceReady);
  const isDriftServiceReadyDirect = unifiedDriftManager.isReady();
  const isDriftServiceReady = isDriftServiceReadyRedux || isDriftServiceReadyDirect;

  // Cleanup when component unmounts or modal closes
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Reset state when modal visibility changes
  useEffect(() => {
    if (!visible) {
      hideToast();
      setDepositAmount('');
      setDepositAmountBN(new BN(0)); // ✅ NEW: Reset BN amount
      setAmountValidationError(null); // ✅ NEW: Clear validation errors
    } else {
      // Reset mounted ref when modal opens
      isMountedRef.current = true;

      // ✅ NEW: Debug wallet balances when modal opens
      const balanceStr = walletBalances[selectedToken.symbol]?.balance || '0';
      const parsedBalance = parseFloat(balanceStr);
      console.log('🔍 DepositModal opened - Debug walletBalances:', {
        allBalances: walletBalances,
        selectedToken: selectedToken.symbol,
        selectedTokenBalance: walletBalances[selectedToken.symbol],
        currentBalance: parsedBalance
      });
    }
  }, [visible, walletBalances, selectedToken]);

  // Safe setTimeout that checks if component is mounted
  const safeSetTimeout = useCallback((callback: () => void, delay: number) => {
    const timeoutId = setTimeout(() => {
      if (isMountedRef.current) {
        callback();
      }
    }, delay);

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

  const handleKeypadPress = useCallback((key: string) => {
    console.log('🔢 Keypad button clicked!', { key, isProcessingDeposit });
    if (isProcessingDeposit) {
      console.log('⚠️ Keypad blocked - deposit in progress');
      return; // Prevent input during operation
    }

    let newAmount = '';
    if (key === 'backspace') {
      newAmount = depositAmount.slice(0, -1);
    } else if (key === '.') {
      newAmount = depositAmount.includes('.') ? depositAmount : depositAmount + key;
    } else {
      // If current value is '0' and user types a non-decimal digit, replace it
      if (depositAmount === '0' && key !== '.') {
        newAmount = key;
      } else {
        // For all other cases, just append
        newAmount = depositAmount + key;
      }
    }

    // ✅ NEW: Update both string and BN amounts with validation
    const { baseUnits, isValid, error } = parseUserInputToTokenBaseUnits(newAmount, selectedToken.decimals);
    setDepositAmount(newAmount);
    setDepositAmountBN(baseUnits);
    setAmountValidationError(isValid ? null : error || null);
  }, [depositAmount, selectedToken.decimals]);

  const handleMinimumAmount = () => {
    if (isProcessingDeposit) return; // Prevent changes during operation

    // ✅ NEW: Set both string and BN amounts for $15 minimum
    const minAmountStr = '15';
    const { baseUnits } = parseUserInputToTokenBaseUnits(minAmountStr, selectedToken.decimals);
    setDepositAmount(minAmountStr);
    setDepositAmountBN(baseUnits);
    setAmountValidationError(null);
  };

  // Function to format the deposit amount for better UI display
  const formatDepositAmount = useCallback((amount: string): string => {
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
      const formattedAmount = formatDepositAmount(amount);
      const length = formattedAmount.length;

      if (length <= 6) return 72; // Normal size for short numbers
      else if (length <= 8) return 60; // Smaller for medium numbers
      else if (length <= 10) return 48; // Even smaller for longer numbers
      else return 36; // Very small for very long numbers
    },
    [formatDepositAmount],
  );

  const handleMaxAmount = () => {
    console.log('🚀 MAX button clicked!', { isProcessingDeposit });
    if (isProcessingDeposit) {
      console.log('⚠️ MAX button blocked - deposit in progress');
      return; // Prevent changes during operation
    }

    // ✅ NEW: For USDC, use full balance; for others, apply smart buffers
    const balance = getCurrentBalance();

    console.log('🔍 MAX button debug:', {
      token: selectedToken.symbol,
      rawBalance: walletBalances[selectedToken.symbol]?.balance,
      parsedBalance: balance,
      hasPositiveBalance: balance > 0
    });

    if (balance > 0) {
      let adjustedBalance = balance;
      const isUSDC = selectedToken.symbol === 'USDC';

      if (selectedToken.symbol === 'SOL' || selectedToken.symbol === 'Solana') {
        // ✅ Only SOL needs buffer for transaction fees
        adjustedBalance = Math.max(0, balance - 0.015);
        console.log('✅ SOL MAX: Applied 0.015 SOL buffer for gas fees');
      } else {
        // ✅ NEW: All other tokens (USDC, SEND, etc.) use full balance without buffer
        adjustedBalance = balance;
        console.log('✅ Non-SOL token MAX: Using full balance without buffer:', {
          token: selectedToken.symbol,
          balance: balance
        });
      }

      // Only proceed if we have a positive adjusted balance
      if (adjustedBalance > 0) {
        // ✅ NEW: Set both string and BN amounts with precise conversion
        const rawInput = adjustedBalance.toString();

        // ✅ FIX: Truncate to correct decimal places to avoid validation failure
        const inputForConversion = parseFloat(rawInput).toFixed(selectedToken.decimals);

        console.log('🔍 MAX BN conversion debug:', {
          adjustedBalance,
          rawInput,
          inputForConversion,
          selectedTokenDecimals: selectedToken.decimals,
          token: selectedToken.symbol
        });

        const { baseUnits, isValid, error } = parseUserInputToTokenBaseUnits(inputForConversion, selectedToken.decimals);

        console.log('🔍 MAX BN conversion result:', {
          baseUnits: baseUnits.toString(),
          isValid,
          error,
          isZero: baseUnits.isZero()
        });

        // Format the amount appropriately based on size
        let formattedAmount: string;
        if (adjustedBalance < 0.001) {
          formattedAmount = adjustedBalance.toFixed(8); // Very small amounts need more precision
        } else if (adjustedBalance < 1) {
          formattedAmount = adjustedBalance.toFixed(6); // Small amounts
        } else if (adjustedBalance < 100) {
          formattedAmount = adjustedBalance.toFixed(4); // Medium amounts
        } else if (adjustedBalance < 1000) {
          formattedAmount = adjustedBalance.toFixed(2); // Large amounts
        } else {
          formattedAmount = Math.floor(adjustedBalance).toString(); // Very large amounts, no decimals
        }

        setDepositAmount(formattedAmount);
        setDepositAmountBN(baseUnits);
        setAmountValidationError(null);

        console.log('✅ MAX button set amount:', {
          token: selectedToken.symbol,
          isUSDC,
          originalBalance: balance,
          adjustedBalance: adjustedBalance,
          formattedAmount: formattedAmount,
          bnAmount: baseUnits.toString()
        });
      } else {
        console.log('❌ Adjusted balance is zero or negative after buffer');
        showToast(`Insufficient ${selectedToken.symbol} balance for fees`, true, false, false);
      }
    } else {
      console.log('❌ No balance available for MAX button');
      showToast(`No ${selectedToken.symbol} balance available`, true, false, false);
    }
  };

  const handlePercentageAmount = (percentage: number) => {
    console.log('🚀 Percentage button clicked!', { percentage, isProcessingDeposit });
    if (isProcessingDeposit) {
      console.log('⚠️ Percentage button blocked - deposit in progress');
      return; // Prevent changes during operation
    }

    const balance = getCurrentBalance();
    let adjustedBalance = balance;
    const isUSDC = selectedToken.symbol === 'USDC';

    console.log('🔍 Percentage button debug:', {
      percentage,
      token: selectedToken.symbol,
      rawBalance: walletBalances[selectedToken.symbol]?.balance,
      parsedBalance: balance,
      isUSDC
    });

    // ✅ NEW: Only SOL needs buffer; all other tokens use full balance (same logic as MAX button)
    if (selectedToken.symbol === 'SOL' || selectedToken.symbol === 'Solana') {
      // Only SOL needs buffer for transaction fees
      adjustedBalance = Math.max(0, balance - 0.015);
    } else {
      // All other tokens (USDC, SEND, etc.) use full balance without buffer
      adjustedBalance = balance;
    }

    const percentageAmount = adjustedBalance * percentage;

    console.log('🔍 Percentage calculation:', {
      adjustedBalance,
      percentage,
      percentageAmount,
      willUpdateState: percentageAmount > 0
    });

    if (percentageAmount > 0) {
      // ✅ NEW: Set both string and BN amounts with precise conversion
      const rawInput = percentageAmount.toString();

      // ✅ FIX: Truncate to correct decimal places to avoid validation failure
      const inputForConversion = parseFloat(rawInput).toFixed(selectedToken.decimals);

      console.log('🔍 BN conversion debug:', {
        percentageAmount,
        rawInput,
        inputForConversion,
        inputType: typeof inputForConversion,
        inputLength: inputForConversion.length,
        hasExponent: inputForConversion.includes('e'),
        selectedTokenDecimals: selectedToken.decimals,
        token: selectedToken.symbol
      });

      const { baseUnits, isValid, error } = parseUserInputToTokenBaseUnits(inputForConversion, selectedToken.decimals);

      console.log('🔍 BN conversion result:', {
        baseUnits: baseUnits.toString(),
        isValid,
        error,
        isZero: baseUnits.isZero()
      });

      // Format the amount appropriately based on size
      let formattedAmount: string;
      if (percentageAmount < 0.001) {
        formattedAmount = percentageAmount.toFixed(8); // Very small amounts need more precision
      } else if (percentageAmount < 1) {
        formattedAmount = percentageAmount.toFixed(6); // Small amounts
      } else if (percentageAmount < 100) {
        formattedAmount = percentageAmount.toFixed(4); // Medium amounts
      } else if (percentageAmount < 1000) {
        formattedAmount = percentageAmount.toFixed(2); // Large amounts
      } else {
        formattedAmount = Math.floor(percentageAmount).toString(); // Very large amounts, no decimals
      }

      console.log('✅ Percentage button setting amount:', {
        formattedAmount,
        bnAmount: baseUnits.toString()
      });

      setDepositAmount(formattedAmount);
      setDepositAmountBN(baseUnits);
      setAmountValidationError(null);
    } else {
      console.log('❌ Percentage amount is zero or negative, not updating state');
      // ✅ NEW: Show helpful toast when no balance available
      showToast(`No ${selectedToken.symbol} balance available`, true, false, false);
    }
  };

  const handleClearAmount = () => {
    if (isProcessingDeposit) return; // Prevent changes during operation
    setDepositAmount('');
    setDepositAmountBN(new BN(0)); // ✅ NEW: Also clear BN amount
    setAmountValidationError(null); // ✅ NEW: Clear validation errors
  };

  // Fetch token price if not available in tokenPrices prop
  const fetchTokenPriceIfNeeded = useCallback(async (token: TokenInfo) => {
    // If price is already available in props or dynamic state, don't fetch
    const propsPrice = tokenPrices[token.symbol];
    const dynamicPrice = dynamicTokenPrices[token.symbol];

    if (propsPrice > 0 || dynamicPrice > 0 || fetchingPrice) {
      return;
    }

    console.log(`[DepositModal] Fetching real-time price for ${token.symbol} using Birdeye API`);
    setFetchingPrice(true);

    try {
      const price = await fetchTokenPrice(token);
      if (price && price > 0) {
        console.log(`[DepositModal] ✅ Fetched ${token.symbol} price: $${price}`);
        setDynamicTokenPrices(prev => ({
          ...prev,
          [token.symbol]: price
        }));
      } else {
        console.warn(`[DepositModal] ⚠️ Could not fetch price for ${token.symbol}`);
      }
    } catch (error) {
      console.error(`[DepositModal] ❌ Error fetching ${token.symbol} price:`, error);
    } finally {
      setFetchingPrice(false);
    }
  }, [tokenPrices, dynamicTokenPrices, fetchingPrice]);

  // Fetch price when token changes or modal opens
  useEffect(() => {
    if (visible && selectedToken) {
      fetchTokenPriceIfNeeded(selectedToken);
    }
  }, [visible, selectedToken, fetchTokenPriceIfNeeded]);

  // Function to get the current token price (from props or dynamic fetch)
  const getCurrentTokenPrice = useCallback((token: TokenInfo): number => {
    const propsPrice = tokenPrices[token.symbol] || 0;
    const dynamicPrice = dynamicTokenPrices[token.symbol] || 0;
    return propsPrice > 0 ? propsPrice : dynamicPrice;
  }, [tokenPrices, dynamicTokenPrices]);

  // ✅ NEW: Enhanced USD value calculation with real-time validation
  const calculateUsdValue = useCallback(async (amount?: number, token?: TokenInfo, validatePrice = false) => {
    const inputAmount = amount || parseFloat(depositAmount) || 0;
    const targetToken = token || selectedToken;
    const uiPrice = getCurrentTokenPrice(targetToken);

    if (!validatePrice) {
      return inputAmount * uiPrice;
    }

    // ✅ REMOVED: Real-time price validation - not needed, adds complexity and delay

    return inputAmount * uiPrice;
  }, [depositAmount, selectedToken, getCurrentTokenPrice]);

  // Simple USD value calculation for display
  const getDisplayUsdValue = () => {
    const amount = parseFloat(depositAmount) || 0;
    const price = getCurrentTokenPrice(selectedToken);
    return amount * price;
  };

  // Check if the current amount meets the $15 minimum requirement
  const meetsMinimumRequirement = () => {
    const usdValue = getDisplayUsdValue();
    const minRequired = getMinimumUsdRequired();
    const tolerance = 0.01;
    const meetsRequirement = usdValue >= (minRequired - tolerance);

    console.log('🔍 Minimum requirement check:', {
      depositAmount,
      usdValue,
      minRequired,
      tolerance,
      threshold: minRequired - tolerance,
      meetsRequirement
    });

    return meetsRequirement;
  };

  // Get the minimum USD required (with buffer for non-USDC tokens)
  const getMinimumUsdRequired = () => {
    return 15;
  };

  // ✅ NEW: Check if user has sufficient balance using precise BN comparison
  const hasSufficientBalance = () => {
    if (depositAmountBN.isZero()) return true;

    const balanceStr = walletBalances[selectedToken.symbol]?.balance || '0';
    const { baseUnits: balanceBN } = parseUserInputToTokenBaseUnits(balanceStr, selectedToken.decimals);

    return depositAmountBN.lte(balanceBN);
  };

  // Get the current wallet balance for selected token
  const getCurrentBalance = () => {
    const balanceStr = walletBalances[selectedToken.symbol]?.balance || '0';
    const parsedBalance = parseFloat(balanceStr);

    console.log('🔍 getCurrentBalance debug:', {
      token: selectedToken.symbol,
      rawBalanceStr: balanceStr,
      parsedBalance: parsedBalance,
      isNaN: isNaN(parsedBalance)
    });

    return parsedBalance;
  };

  // Format USD value for display
  const formatUsdValue = (value: number) => {
    return value < 0.01 ? '$0.00' : `$${value.toFixed(2)}`;
  };

  // Check if we're still loading the price for the current token
  const isLoadingTokenPrice = fetchingPrice && getCurrentTokenPrice(selectedToken) === 0;

  const navigation = useNavigation();

  const handleDeposit = async () => {
    console.log('💰 DEPOSIT button clicked!', { isProcessingDeposit, toastShowLoading });
    if (isProcessingDeposit || toastShowLoading) {
      console.log('⚠️ Deposit already in progress, ignoring request');
      return; // Prevent multiple simultaneous deposits
    }

    // ✅ NEW: Enhanced validation using BN amounts
    if (amountValidationError) {
      console.log('❌ Validation failed: Invalid amount format:', amountValidationError);
      showToast(amountValidationError, true, false, false);
      return;
    }

    if (depositAmountBN.isZero()) {
      console.log('❌ Validation failed: Amount is zero');
      showToast('Please enter a valid amount', true, false, false);
      return;
    }

    // Check minimum USD value requirement for all tokens
    if (!meetsMinimumRequirement()) {
      const requiredAmount = getMinimumUsdRequired();
      const currentAmount = getDisplayUsdValue();
      console.log('❌ Validation failed: Amount below minimum requirement');

      const minAmount = getMinimumUsdRequired();
      showToast(`Minimum deposit amount is $${minAmount}.00 USD`, true, false, false);
      return;
    }

    // ✅ REMOVED: Price validation - not needed, proceed directly with deposit

    // Check if user has sufficient balance
    if (!hasSufficientBalance()) {
      console.log('❌ Validation failed: Insufficient balance');
      showToast(`Insufficient balance. You have ${getCurrentBalance().toFixed(6)} ${selectedToken.symbol}`, true, false, false);
      return;
    }

    console.log('✅ All validations passed, starting deposit operation');
    const messages = getOperationMessages('deposit');

    try {
      // Suppress global TransactionNotification during deposit flow
      dispatch(clearNotification());
      dispatch(suppressTransactionNotifications());
      console.log('🚀 Starting deposit process...');

      // Show loading toast
      hideToast();
      safeSetTimeout(() => {
        if (isMountedRef.current) {
          showToast(messages.processing, false, true, false);
          console.log('📱 Loading toast should be visible now');
        }
      }, 100);

      console.log('🔄 Calling onDeposit function...');

      // ✅ NEW: Pass BN amount for USDC, string amount for other tokens
      const isUSDC = selectedToken.symbol === 'USDC';
      const amountToPass = isUSDC ? depositAmountBN : depositAmount;

      console.log('💰 Deposit details:', {
        token: selectedToken.symbol,
        isUSDC,
        stringAmount: depositAmount,
        bnAmount: depositAmountBN.toString(),
        passingBN: isUSDC
      });

      const success = await onDeposit(amountToPass, selectedToken);
      console.log('📤 onDeposit completed with success value:', success);

      if (!isMountedRef.current) {
        console.log('⚠️ Component unmounted during deposit');
        return;
      }

      if (success === true) {
        console.log('✅ SUCCESS PATH: Showing success immediately');

        // Close modal and navigate first so toast is not occluded by Modal
        hideToast();
        safeSetTimeout(() => {
          if (isMountedRef.current) {
            console.log('🏠 Closing modal immediately and navigating home');
            handleClose();
            // Navigate back to wallet screen after successful deposit
            navigation.dispatch(
              CommonActions.navigate({
                name: 'MainTabs',
                params: {
                  screen: 'Home',
                },
              })
            );
          }
        }, 200);

        // Show global success toast after closing modal (do NOT guard on isMounted)
        setTimeout(() => {
          console.log('🎉 Displaying GLOBAL success toast');
          showGlobalToast(messages.success, false, true);
        }, 400);

        // Re-enable TransactionNotification shortly after showing success toast
        safeSetTimeout(() => {
          dispatch(enableTransactionNotifications());
        }, 1000);
      } else {
        console.log('❌ FAILURE PATH: success value is not true, value:', success);
        hideToast();
        safeSetTimeout(() => {
          if (isMountedRef.current) {
            console.log('🚨 Displaying failure toast');
            showToast(messages.failed, true, false, false);
          }
        }, 200);
        // Re-enable notifications after showing failure toast
        safeSetTimeout(() => {
          dispatch(enableTransactionNotifications());
        }, 1000);
      }
    } catch (error) {
      console.error('❌ EXCEPTION PATH: Deposit error in modal:', error);

      if (!isMountedRef.current) {
        console.log('⚠️ Component unmounted during error handling');
        return;
      }

      // Show parsed error
      hideToast();
      safeSetTimeout(() => {
        if (isMountedRef.current) {
          const errorMessage = parseSimulationError(error, 'deposit');
          console.log('🎯 Parsed error message:', errorMessage);
          showToast(errorMessage, true, false, false);
        }
      }, 200);
      // Re-enable notifications after error toast
      safeSetTimeout(() => {
        dispatch(enableTransactionNotifications());
      }, 1000);
    }
  };

  const handleClose = () => {
    // Only allow closing if no operation is in progress
    if (isProcessingDeposit) {
      console.log('⚠️ Cannot close modal while operation is in progress');
      return;
    }

    setDepositAmount('');
    hideToast();

    // ✅ NEW: Clear deposit flow state when modal closes
    if (clearDepositState) {
      clearDepositState();
    }

    onClose();
  };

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
            <Text style={styles.headerTitle}>Deposit Into Pluto Perps</Text>
            <View style={{ width: 40 }} />
          </View>

          {/* Amount and Token Display */}
          <View style={styles.amountSection}>
            <View style={styles.amountContainer}>
              <Text
                style={[
                  styles.amountNumber,
                  { fontSize: getAmountFontSize(depositAmount) },
                ]}>
                {formatDepositAmount(depositAmount)}
              </Text>
              <Text style={styles.tokenSymbol}>
                {selectedToken.symbol}
              </Text>
            </View>

            {/* USD Conversion Display */}
            <Text style={[
              styles.balanceText,
              { marginBottom: 8, fontSize: 18 },
              !meetsMinimumRequirement() && depositAmount && { color: COLORS.errorRed }
            ]}>
              {formatUsdValue(getDisplayUsdValue())}
            </Text>

            {/* Balance Display */}
            <Text style={styles.balanceText}>
              Balance: {walletBalances[selectedToken.symbol]?.balance || '0.00 ' + selectedToken.symbol}
            </Text>

            {/* Token Selector */}
            <TouchableOpacity
              style={styles.tokenSelector}
              onPress={onOpenTokenSelection}
            >
              <TokenIcon
                tokenName={selectedToken.symbol}
                size={24}
                style={{ marginRight: 8 }}
                tokenImages={tokenImages}
              />
              <Text style={styles.tokenSelectorText}>
                {selectedToken.symbol}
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
              {!hasUserAccount && (
                <Text style={styles.feeNotice}>
                  ~0.035 SOL reclaimable deposit needed for account creation
                </Text>
              )}

              {!hasSufficientBalance() && depositAmount ? (
                <TouchableOpacity
                  style={[styles.minimumButton, { opacity: 0.7 }]}
                  disabled={true}
                >
                  <Text style={styles.minimumButtonText}>
                    Insufficient Balance
                  </Text>
                </TouchableOpacity>
              ) : !meetsMinimumRequirement() && depositAmount ? (
                <TouchableOpacity
                  style={styles.minimumButton}
                  onPress={() => {
                    // Set amount that meets the minimum requirement
                    const price = getCurrentTokenPrice(selectedToken);
                    if (price > 0) {
                      const targetUsd = getMinimumUsdRequired();
                      const amountForTargetUsd = (targetUsd / price).toFixed(6);
                      setDepositAmount(amountForTargetUsd);
                    }
                  }}
                >
                  <Text style={styles.minimumButtonText}>
                    Minimum $15.00
                  </Text>
                </TouchableOpacity>
              ) : (
                <UnifiedButton
                  variant={ButtonVariant.MINIMAL}
                  title={!hasUserAccount ? `Create Account & Deposit` : `Deposit`}
                  onPress={handleDeposit}
                  disabled={isProcessingDeposit || toastShowLoading || isLoadingTokenPrice || !isDriftServiceReady || !depositAmount || !meetsMinimumRequirement() || !hasSufficientBalance()}
                  loading={isProcessingDeposit || toastShowLoading}
                  loadingTextColor={COLORS.backgroundHomeScreen}
                  loadingText={isLoadingTokenPrice ? 'Loading Price...' : !isDriftServiceReady ? 'Initializing Service...' : depositStateDescription || 'Processing deposit...'}
                  useShimmerText={false}
                  style={styles.depositActionButton}
                  textStyle={{ color: COLORS.backgroundHomeScreen }}
                  gradientColors={['#63D4FF', '#63D4FF']}
                  stateMachine={true}
                  customStates={depositStates}
                  animationConfig={{
                    enableStateMachine: true,
                    textTransitions: true,
                    buttonPulse: true,
                    scaleOnPress: true
                  }}
                  hapticFeedback={true}
                />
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
          zIndex: Z_INDEX_LAYERS.TOAST_NOTIFICATIONS,
          pointerEvents: toastVisible ? 'auto' : 'none', // Allow interaction when toast is visible
        }}>
          <CustomToast
            isVisible={toastVisible}
            message={toastMessage}
            isError={toastIsError}
            isSuccess={toastIsSuccess}
            onHide={hideToast}
            autoHide={!toastShowLoading} // Don't auto-hide when loading
          />
        </View>
      </View>
    </Modal>
  );
};

export default DepositModal; 