import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Alert,
  ActivityIndicator,
  Platform,
  Image,
  Animated,
  Keyboard,
} from 'react-native';
import { BaseDrawer } from '@/shared/components/drawers';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import { styles, modalOverlayStyles } from './transferBalanceButton.style';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { Cluster, Connection, clusterApiUrl, PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js';
import {
  sendSOL,
  sendToken,
  COMMISSION_PERCENTAGE,
} from '@/shared/services/transactions';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import {
  setSelectedFeeTier as setFeeTier,
  setTransactionMode as setMode
} from '@/shared/state/transaction/reducer';
import { useToast } from '@/shared/contexts/ToastContext';
import { CLUSTER, HELIUS_STAKED_URL } from '@env';
import { TransactionService } from '@/modules/wallet-providers/services/transaction/transactionService';
import { TokenInfo, fetchTokenBalance, DEFAULT_SOL_TOKEN } from '@/modules/data-module';
import SelectPortfolioTokenModal from '@/modules/swap/components/SelectPortfolioTokenModal';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import { ENDPOINTS } from '@/shared/config/constants';
import { useAnalytics } from '@/shared/services/analyticsService';
import { selectPortfolioTokens, selectSolBalance, selectSolPrice, selectBirdeyeLoading } from '@/shared/state/portfolio/selectors';

// Import enhanced UI components from SwapComponents
import {
  Shimmer,
  CircularCountdown
} from '@/modules/swap/components/SwapComponents';
import { SwipeToConfirmSlider } from '@/modules/swap/components/SwipeToConfirmSlider';

export interface TransferBalanceButtonProps {
  amIFollowing?: boolean;
  areTheyFollowingMe?: boolean;
  onPressFollow?: () => void;
  onPressUnfollow?: () => void;
  onSendToWallet?: () => void;
  recipientAddress?: string;
  showOnlyTransferButton?: boolean;
  showCustomWalletInput?: boolean;
  buttonLabel?: string;
  externalModalVisible?: boolean;
  externalSetModalVisible?: (visible: boolean) => void;
  hideButton?: boolean; // Hide the button completely, only show modal
  preselectedToken?: any; // Portfolio token that should be preselected when modal opens
  onTransferComplete?: () => void; // Callback when transfer completes successfully
}

const TransferBalanceButton: React.FC<TransferBalanceButtonProps> = ({
  amIFollowing = false,
  areTheyFollowingMe = false,
  onPressFollow = () => { },
  onPressUnfollow = () => { },
  onSendToWallet,
  recipientAddress = '',
  showOnlyTransferButton = false,
  showCustomWalletInput = false,
  buttonLabel = 'Send to Wallet',
  externalModalVisible,
  externalSetModalVisible,
  hideButton = false,
  preselectedToken,
  onTransferComplete,
}) => {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const dispatch = useAppDispatch();
  const analytics = useAnalytics();
  const { showToast } = useToast();
  const [sendModalVisible, setSendModalVisible] = useState(false);
  const [selectedMode, setSelectedMode] = useState<'jito' | 'priority' | null>('jito');
  const [selectedFeeTier, setSelectedFeeTier] = useState<
    'low' | 'medium' | 'high' | 'very-high'
  >('low');
  const [amountSol, setAmountSol] = useState('');
  const [transactionStatus, setTransactionStatus] = useState<string | null>(
    null,
  );
  const [customWalletAddress, setCustomWalletAddress] = useState(recipientAddress);
  const [walletAddressError, setWalletAddressError] = useState('');
  const [fetchingBalance, setFetchingBalance] = useState(false);

  // Enhanced state management for better UX
  const [loading, setLoading] = useState(false);
  const [resultMsg, setResultMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [currentStage, setCurrentStage] = useState<'preparation' | 'signing' | 'complete'>('preparation');

  // Token-related state
  const [selectedToken, setSelectedToken] = useState<TokenInfo>(() => {
    console.log('[TransferBalanceButton] Initializing with DEFAULT_SOL_TOKEN:', DEFAULT_SOL_TOKEN.symbol);
    return DEFAULT_SOL_TOKEN;
  });
  const [currentBalance, setCurrentBalance] = useState<number | null>(null);
  const [currentTokenPrice, setCurrentTokenPrice] = useState<number | null>(null);
  const [showSelectTokenModal, setShowSelectTokenModal] = useState(false);
  const [loadingTokenData, setLoadingTokenData] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [resetSlider, setResetSlider] = useState(0);
  const [balanceNotification, setBalanceNotification] = useState<{ type: 'error' | 'warning' | 'info', message: string } | null>(null);

  // Animation refs for keypad
  const keypadOpacity = useRef(new Animated.Value(1)).current;
  const keypadTranslateY = useRef(new Animated.Value(0)).current;

  // Helper function to show balance notifications
  const showBalanceNotification = useCallback((type: 'error' | 'warning' | 'info', message: string) => {
    setBalanceNotification({ type, message });
    // Auto-hide after 3 seconds
    setTimeout(() => {
      setBalanceNotification(null);
    }, 3000);
  }, []);

  const currentProvider = useAppSelector(state => state.auth.provider);
  const transactionState = useAppSelector(state => state.transaction);

  // Get portfolio data from Redux state using selectors
  const portfolioTokens = useAppSelector(selectPortfolioTokens);
  const solBalance = useAppSelector(selectSolBalance);
  const solPrice = useAppSelector(selectSolPrice);
  const portfolioLoading = useAppSelector(selectBirdeyeLoading);

  // Get current token price and balance from portfolio state
  const getCurrentTokenData = useCallback((token: TokenInfo): { price: number; balance: number | null } => {
    if (!token) return { price: 0, balance: null };

    // For SOL, use SOL price and balance from Redux state
    if (token.symbol === 'SOL' || token.address === 'So11111111111111111111111111111111111111112') {
      return {
        price: solPrice || 0,
        balance: solBalance || 0
      };
    }

    // For other tokens, try to find price and balance from portfolio data
    const portfolioToken = portfolioTokens?.find(t =>
      t.address === token.address || t.symbol === token.symbol
    );

    if (portfolioToken) {
      return {
        price: portfolioToken.priceInUSD || 0,
        balance: parseFloat(portfolioToken.balance || '0')
      };
    }

    // Fallback to token.price if available, no balance data
    return {
      price: token.price || 0,
      balance: null
    };
  }, [solPrice, solBalance, portfolioTokens]);

  // Update current token price and balance whenever selected token or portfolio data changes
  useEffect(() => {
    if (selectedToken) {
      const { price, balance } = getCurrentTokenData(selectedToken);
      setCurrentTokenPrice(price);
      setCurrentBalance(balance);
      console.log('[TransferBalanceButton] Token data updated:', selectedToken.symbol, '= price:', price, 'balance:', balance);
    }
  }, [selectedToken, getCurrentTokenData]);

  const { wallet, address, isMWA } = useWallet();

  useEffect(() => {
    if (externalModalVisible !== undefined && externalModalVisible !== sendModalVisible) {
      setSendModalVisible(externalModalVisible);
    }
  }, [externalModalVisible]);

  useEffect(() => {
    if (externalSetModalVisible) {
      externalSetModalVisible(sendModalVisible);
    }
  }, [sendModalVisible]); // Only depend on sendModalVisible, not the callback

  useEffect(() => {
    if (sendModalVisible) {
      // Reset all status states when modal opens
      setErrorMsg('');
      setResultMsg('');
      setLoading(false);
      setCurrentStage('preparation');
      setWalletAddressError('');
      setBalanceNotification(null);

      if (!showCustomWalletInput) {
        setCustomWalletAddress(recipientAddress);
      } else if (!customWalletAddress && recipientAddress) {
        // If we have a recipient address (like from QR scan), use it for custom input
        setCustomWalletAddress(recipientAddress);
      } else if (!customWalletAddress) {
        setCustomWalletAddress('');
      }

      if (preselectedToken) {
        // Convert portfolio token to TokenInfo format
        const convertedToken: TokenInfo = {
          address: preselectedToken.address,
          symbol: preselectedToken.symbol,
          name: preselectedToken.name || preselectedToken.symbol,
          decimals: preselectedToken.decimals || 9,
          logoURI: preselectedToken.logoURI || '',
          price: preselectedToken.priceInUSD || preselectedToken.price || 0,
          priceChange24h: preselectedToken.change24hPercent || preselectedToken.priceChange24h || 0,
        };
        setSelectedToken(convertedToken);

        // Set price and balance for preselected token immediately
        const { price, balance } = getCurrentTokenData(convertedToken);
        setCurrentTokenPrice(price);
        setCurrentBalance(balance);
        console.log('🔄 [TransferBalanceButton] Preselected token set:', convertedToken.symbol, 'price:', price, 'balance:', balance);
      }

      // Add keyboard listeners when modal opens
      const keyboardDidShowListener = Keyboard.addListener(
        'keyboardDidShow',
        () => {
          setKeyboardVisible(true);
          // Animate keypad out
          Animated.parallel([
            Animated.timing(keypadOpacity, {
              toValue: 0,
              duration: 200,
              useNativeDriver: true,
            }),
            Animated.timing(keypadTranslateY, {
              toValue: 50,
              duration: 200,
              useNativeDriver: true,
            }),
          ]).start();
        }
      );
      const keyboardDidHideListener = Keyboard.addListener(
        'keyboardDidHide',
        () => {
          // Animate keypad back in with smooth transition
          Animated.parallel([
            Animated.timing(keypadOpacity, {
              toValue: 1,
              duration: 300,
              useNativeDriver: true,
            }),
            Animated.timing(keypadTranslateY, {
              toValue: 0,
              duration: 300,
              useNativeDriver: true,
            }),
          ]).start(() => {
            setKeyboardVisible(false);
          });
        }
      );

      return () => {
        keyboardDidShowListener.remove();
        keyboardDidHideListener.remove();
      };
    } else {
      // Reset states when modal closes
      setErrorMsg('');
      setResultMsg('');
      setLoading(false);
      setKeyboardVisible(false);
      setBalanceNotification(null);
      // Reset selected token to default when modal closes and no preselected token
      if (!preselectedToken) {
        setSelectedToken(DEFAULT_SOL_TOKEN);
      }
    }
  }, [sendModalVisible, recipientAddress, showCustomWalletInput, preselectedToken, getCurrentTokenData]);

  // Update custom wallet address when recipientAddress prop changes (e.g., from QR scan)
  useEffect(() => {
    if (recipientAddress && showCustomWalletInput && sendModalVisible) {
      console.log('🔄 [TransferBalanceButton] Updating custom wallet address from prop:', recipientAddress);
      setCustomWalletAddress(recipientAddress);
      setWalletAddressError(''); // Clear any validation errors
    }
  }, [recipientAddress, showCustomWalletInput, sendModalVisible]);

  let followLabel = t('transfer.follow');
  if (amIFollowing) {
    followLabel = t('transfer.following');
  } else if (!amIFollowing && areTheyFollowingMe) {
    followLabel = t('transfer.followBack');
  }

  const handlePressFollowButton = () => {
    if (amIFollowing) {
      onPressUnfollow();
    } else {
      onPressFollow();
    }
  };

  const validateSolanaAddress = (address: string): boolean => {
    try {
      if (!address || address.trim() === '') return false;

      new PublicKey(address);
      return true;
    } catch (error) {
      return false;
    }
  };

  const handlePressSendToWallet = () => {
    // Track transfer modal opened
    analytics.trackModalOpened('TransferBalance', {
      button_label: buttonLabel,
      has_recipient: !!recipientAddress,
      show_custom_input: showCustomWalletInput,
    });

    if (!showCustomWalletInput && !recipientAddress) {
      Alert.alert(t('common.error'), t('transfer.noRecipientAddress'));
      return;
    }

    if (onSendToWallet) {
      onSendToWallet();
    }

    setSendModalVisible(true);
  };

  const handleWalletAddressChange = (text: string) => {
    setCustomWalletAddress(text);
    setWalletAddressError('');
  };

  const handlePasteAddress = async () => {
    try {
      const clipboardText = await Clipboard.getStringAsync();
      if (clipboardText) {
        // Track paste address action
        analytics.trackButtonPress('paste_address', 'TransferBalance', {
          has_address: !!clipboardText,
          user_wallet: address,
        });

        setCustomWalletAddress(clipboardText);
        setWalletAddressError('');
      }
    } catch (error) {
      console.error(t('transfer.clipboardError'), error);
    }
  };

  // Handle token selection
  const handleTokenSelected = useCallback((token: TokenInfo) => {
    console.log('[TransferBalanceButton] Token selected:', token.symbol);

    // Track token selection for transfer
    analytics.trackEvent('transfer_token_selected', {
      token_symbol: token.symbol,
      token_address: token.address,
      previous_token: selectedToken?.symbol,
      user_wallet: address,
    });

    setSelectedToken(token);
    setShowSelectTokenModal(false);
    setAmountSol(''); // Reset amount when token changes
    setCurrentBalance(null); // Reset balance when token changes

    // Immediately update token price and balance for the newly selected token
    const { price, balance } = getCurrentTokenData(token);
    setCurrentTokenPrice(price);
    setCurrentBalance(balance);
    console.log('[TransferBalanceButton] Token selected, data set:', token.symbol, '= price:', price, 'balance:', balance);
  }, [analytics, selectedToken, address, getCurrentTokenData]);

  const handleSendTransaction = async () => {
    const startTime = Date.now();

    try {
      const finalRecipientAddress = showCustomWalletInput ? customWalletAddress : recipientAddress;

      // Track transfer attempt
      analytics.trackEvent('transfer_attempt', {
        token_symbol: selectedToken?.symbol,
        token_address: selectedToken?.address,
        amount: amountSol,
        recipient_provided: !!finalRecipientAddress,
        custom_wallet_input: showCustomWalletInput,
        user_wallet: address,
      });

      if (!validateSolanaAddress(finalRecipientAddress)) {
        analytics.trackEvent('transfer_validation_error', {
          error_type: 'invalid_address',
          token_symbol: selectedToken?.symbol,
          user_wallet: address,
        });
        setWalletAddressError(t('transfer.invalidAddress'));
        return;
      }

      if (!finalRecipientAddress || !amountSol) {
        analytics.trackEvent('transfer_validation_error', {
          error_type: 'missing_fields',
          has_address: !!finalRecipientAddress,
          has_amount: !!amountSol,
          token_symbol: selectedToken?.symbol,
          user_wallet: address,
        });
        Alert.alert(t('common.error'), t('transfer.provideAddressAndAmount'));
        return;
      }

      const parsedAmount = parseFloat(amountSol);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        analytics.trackEvent('transfer_validation_error', {
          error_type: 'invalid_amount',
          amount_input: amountSol,
          token_symbol: selectedToken?.symbol,
          user_wallet: address,
        });
        Alert.alert(t('common.error'), t('transfer.invalidAmount', { symbol: selectedToken.symbol }));
        return;
      }

      if (!wallet) {
        analytics.trackEvent('transfer_validation_error', {
          error_type: 'wallet_not_connected',
          token_symbol: selectedToken?.symbol,
          user_wallet: address,
        });
        Alert.alert(t('common.error'), t('transfer.walletNotConnected'));
        return;
      }

      if (!selectedToken) {
        analytics.trackEvent('transfer_validation_error', {
          error_type: 'no_token_selected',
          user_wallet: address,
        });
        Alert.alert(t('common.error'), t('transfer.noTokenSelected'));
        return;
      }

      // Reset status states
      setErrorMsg('');
      setResultMsg('');
      setLoading(true);
      setCurrentStage('preparation');

      // Always use jito mode
      dispatch(setMode('jito'));

      const rpcUrl =
        HELIUS_STAKED_URL ||
        ENDPOINTS.helius ||
        clusterApiUrl(CLUSTER as Cluster);
      const connection = new Connection(rpcUrl, 'confirmed');

      setTransactionStatus(t('transfer.preparingTransaction'));

      const signature = await sendToken({
        wallet,
        recipientAddress: finalRecipientAddress,
        amount: parsedAmount,
        tokenInfo: selectedToken,
        connection,
        onStatusUpdate: status => {
          if (!status.startsWith('Error:')) {
            console.log(`[TransferBalanceButton] ${status}`);
            setResultMsg(status);

            // Update stage based on status
            if (status.includes('Preparing') || status.includes('Getting') || status.includes('Fetching')) {
              setCurrentStage('preparation');
            } else if (status.includes('approve') || status.includes('sign') || status.includes('Executing') || status.includes('Processing')) {
              setCurrentStage('signing');
            } else if (status.includes('success') || status.includes('complete')) {
              setCurrentStage('complete');
            }
          } else {
            setResultMsg(t('transfer.preparingTransaction'));
            setCurrentStage('signing');
          }
        },
      });

      console.log(`[TransferBalanceButton] sendToken returned signature: ${signature}`);

      const endTime = Date.now();
      const duration = endTime - startTime;

      // Track successful transfer
      analytics.trackEvent('transfer_success', {
        token_symbol: selectedToken.symbol,
        token_address: selectedToken.address,
        amount: parsedAmount,
        recipient_address: finalRecipientAddress,
        transaction_signature: signature,
        duration_ms: duration,
        custom_wallet_input: showCustomWalletInput,
        user_wallet: address,
        current_balance: currentBalance,
      });

      // Show success message
      setResultMsg('Transfer Complete! 🎉');
      setCurrentStage('complete');
      setLoading(false);

      // Show success notification
      console.log('[TransferBalanceButton] Showing success notification');
      showToast(
        `Successfully sent ${parsedAmount} ${selectedToken.symbol} to recipient`,
        false, // isError
        true   // isSuccess
      );
      console.log('[TransferBalanceButton] Success notification dispatched');

      // Call the completion callback to refresh parent component
      if (onTransferComplete) {
        console.log('[TransferBalanceButton] Calling onTransferComplete callback');
        onTransferComplete();
      }

      setTimeout(() => {
        setSendModalVisible(false);
        setAmountSol('');
        setResultMsg('');
        setLoading(false);
        if (showCustomWalletInput) {
          setCustomWalletAddress('');
        }
      }, 3000);
    } catch (err: any) {
      console.error('Error during transaction initiation:', err);

      const endTime = Date.now();
      const duration = endTime - startTime;

      // Track transfer failure
      analytics.trackEvent('transfer_error', {
        token_symbol: selectedToken?.symbol,
        token_address: selectedToken?.address,
        amount: amountSol,
        error_message: err.message || 'Unknown error',
        error_code: err.code,
        duration_ms: duration,
        custom_wallet_input: showCustomWalletInput,
        user_wallet: address,
      });

      setLoading(false);
      setResultMsg('');
      setErrorMsg(err.message || 'Transaction failed. Please try again.');

      // Show error notification
      console.log('[TransferBalanceButton] Showing error notification');
      showToast(
        err.message || 'Transaction failed. Please try again.',
        true,  // isError
        false  // isSuccess
      );
      console.log('[TransferBalanceButton] Error notification shown');

      TransactionService.showError(err);

      setTimeout(() => {
        setErrorMsg('');
      }, 5000);
    }
  };

  // Get fresh balance from portfolio state for MAX button
  const getTokenBalanceFromPortfolio = useCallback((token: TokenInfo): number => {
    const { balance } = getCurrentTokenData(token);
    return balance || 0;
  }, [getCurrentTokenData]);

  const fetchMaxBalance = useCallback(() => {
    console.log('[TransferBalanceButton] MAX clicked for token:', selectedToken?.symbol);

    // Track MAX button usage
    analytics.trackButtonPress('transfer_max_button', 'TransferBalance', {
      token_symbol: selectedToken?.symbol,
      current_amount: amountSol,
      user_wallet: address,
    });

    if (!selectedToken) {
      showBalanceNotification('error', 'No token selected');
      return;
    }

    try {
      setFetchingBalance(true);

      // Get balance from portfolio state
      const portfolioBalance = getTokenBalanceFromPortfolio(selectedToken);

      console.log('[TransferBalanceButton] MAX balance for', selectedToken.symbol, ':', portfolioBalance);

      if (!portfolioBalance || portfolioBalance <= 0) {
        showBalanceNotification('error', `No ${selectedToken.symbol} balance available`);
        setFetchingBalance(false);
        return;
      }

      // Update the current balance state
      setCurrentBalance(portfolioBalance);

      // For SOL, calculate precise lamport-based max transfer amount
      let maxTransferAmount = portfolioBalance;
      if (selectedToken.symbol === 'SOL' || selectedToken.address === 'So11111111111111111111111111111111111111112') {
        // Convert to lamports for precise calculation
        const balanceInLamports = Math.floor(portfolioBalance * LAMPORTS_PER_SOL);

        // Reserve adequate buffer for transaction fees
        // Solana transactions typically cost 5000-15000 lamports, so reserve 0.001 SOL to be safe
        const estimatedFeeLamports = 1_000_000; // 0.001 SOL - safe buffer for transfers

        // Calculate max transfer amount
        const maxTransferLamports = Math.max(0, balanceInLamports - estimatedFeeLamports);

        if (maxTransferLamports <= 0) {
          // If balance is too low even for minimal fee, show actual balance info
          showBalanceNotification('warning', `Balance too low for transfer (${portfolioBalance.toFixed(9)} SOL available, need ~0.001 SOL for fees)`);
          setFetchingBalance(false);
          return;
        }

        // Convert back to SOL with full precision
        maxTransferAmount = maxTransferLamports / LAMPORTS_PER_SOL;

        // Show actual max amount with realistic fee info
        const feeAmount = estimatedFeeLamports / LAMPORTS_PER_SOL;
        console.log(`[TransferBalanceButton] SOL MAX: Balance=${portfolioBalance}, MaxTransfer=${maxTransferAmount}, Fee=${feeAmount}`);
      } else {
        // For non-SOL tokens, use full balance
        maxTransferAmount = portfolioBalance;
      }

      if (maxTransferAmount <= 0) {
        showBalanceNotification('warning', `Insufficient ${selectedToken.symbol} balance after fees`);
        setFetchingBalance(false);
        return;
      }

      // Format with proper precision - don't round unnecessarily
      let formattedAmount: string;
      if (selectedToken.symbol === 'SOL') {
        // For SOL, keep up to 9 decimal places (lamport precision)
        formattedAmount = maxTransferAmount.toFixed(9).replace(/\.?0+$/, '');
      } else {
        // For other tokens, use their decimals or up to 9
        const decimals = selectedToken.decimals || 9;
        formattedAmount = maxTransferAmount.toFixed(decimals).replace(/\.?0+$/, '');
      }

      setAmountSol(formattedAmount);

      setFetchingBalance(false);
    } catch (error) {
      console.error('[TransferBalanceButton] Error setting max balance:', error);
      showBalanceNotification('error', 'Failed to set MAX amount');
      setFetchingBalance(false);
    }
  }, [selectedToken, analytics, amountSol, address, t, getTokenBalanceFromPortfolio, showBalanceNotification]);

  // Update loading state based on portfolio loading state
  useEffect(() => {
    setLoadingTokenData(portfolioLoading);
  }, [portfolioLoading]);

  const showSendToWalletButton =
    (currentProvider === 'privy' ||
      currentProvider === 'mwa') && !showOnlyTransferButton;

  const handleModalClose = () => {
    // Track modal closed via backdrop
    analytics.trackModalClosed('TransferBalance', {
      close_method: 'backdrop',
      had_amount: !!amountSol,
      had_recipient: !!(showCustomWalletInput ? customWalletAddress : recipientAddress),
      selected_token: selectedToken?.symbol,
      user_wallet: address,
    });

    setSendModalVisible(false);
  };

  // Handle keypad input for amount
  const handleKeyPress = useCallback((key: string) => {
    if (key === 'clear') {
      setAmountSol('');
    } else if (key === 'delete') {
      setAmountSol(prev => prev.slice(0, -1));
    } else if (key === 'max') {
      fetchMaxBalance();
    } else if (key.includes('%')) {
      // Handle percentage buttons using portfolio balance
      if (selectedToken) {
        const balance = getTokenBalanceFromPortfolio(selectedToken);

        if (balance > 0) {
          let effectiveBalance = balance;

          // For SOL, subtract adequate fee buffer from balance before calculating percentage
          if (selectedToken.symbol === 'SOL' || selectedToken.address === 'So11111111111111111111111111111111111111112') {
            const safeFee = 1_000_000 / LAMPORTS_PER_SOL; // 0.001 SOL
            effectiveBalance = Math.max(0, balance - safeFee);
          }

          if (effectiveBalance > 0) {
            const percentage = parseInt(key.replace('%', '')) / 100;
            const amount = (effectiveBalance * percentage).toString();
            setAmountSol(amount);
          } else {
            showBalanceNotification('warning', `Balance too low for ${key} transfer after fees`);
          }
        } else {
          console.warn('[TransferBalanceButton] No balance available for percentage calculation');
        }
      }
    } else if (key === '.') {
      // Only add decimal point if there isn't one already
      if (!amountSol.includes('.')) {
        setAmountSol(prev => prev + key);
      }
    } else {
      // Handle number input
      setAmountSol(prev => {
        // Prevent multiple leading zeros
        if (prev === '0' && key !== '.') {
          return key;
        }
        return prev + key;
      });
    }
  }, [amountSol, selectedToken, getTokenBalanceFromPortfolio, fetchMaxBalance]);

  // Helper function to determine if slider should be enabled and get status
  const getSliderStatus = useMemo(() => {
    console.log('[TransferBalanceButton] getSliderStatus check - amountSol:', amountSol, 'loading:', loading, 'showCustomWalletInput:', showCustomWalletInput, 'customWalletAddress:', customWalletAddress, 'recipientAddress:', recipientAddress, 'currentBalance:', currentBalance);

    // Must have an amount greater than 0
    if (!amountSol || amountSol === '0' || parseFloat(amountSol) <= 0 || isNaN(parseFloat(amountSol))) {
      console.log('[TransferBalanceButton] Slider disabled: no amount or amount <= 0');
      return { enabled: false, text: 'Swipe to Send' };
    }

    // Must not be loading
    if (loading) {
      console.log('[TransferBalanceButton] Slider disabled: loading');
      return { enabled: false, text: 'Sending...' };
    }

    // Check recipient address requirements
    if (showCustomWalletInput) {
      // Custom wallet input is shown, need valid address
      if (!customWalletAddress) {
        console.log('[TransferBalanceButton] Slider disabled: no custom wallet address');
        return { enabled: false, text: 'Swipe to Send' };
      }
      // Validate the address format regardless of walletAddressError state
      if (!validateSolanaAddress(customWalletAddress)) {
        console.log('[TransferBalanceButton] Slider disabled: invalid custom wallet address format');
        return { enabled: false, text: 'Swipe to Send' };
      }
    } else {
      // Using fixed recipient address
      if (!recipientAddress) {
        console.log('[TransferBalanceButton] Slider disabled: no recipient address');
        return { enabled: false, text: 'Swipe to Send' };
      }
      // Validate the fixed recipient address format
      if (!validateSolanaAddress(recipientAddress)) {
        console.log('[TransferBalanceButton] Slider disabled: invalid recipient address format');
        return { enabled: false, text: 'Swipe to Send' };
      }
    }

    // Check if we have sufficient balance
    if (currentBalance !== null) {
      const requestedAmount = parseFloat(amountSol);
      let availableBalance = currentBalance;

      // For SOL, reserve adequate amount for fees
      if (selectedToken.symbol === 'SOL' || selectedToken.address === 'So11111111111111111111111111111111111111112') {
        // Use same fee buffer as MAX calculation: 1,000,000 lamports = 0.001 SOL
        const safeFee = 1_000_000 / LAMPORTS_PER_SOL; // 0.001 SOL
        availableBalance = Math.max(0, currentBalance - safeFee);
      }

      if (requestedAmount > availableBalance) {
        console.log('[TransferBalanceButton] Slider disabled: insufficient balance', requestedAmount, '>', availableBalance);
        return { enabled: false, text: 'Insufficient Balance' };
      }
    }

    console.log('[TransferBalanceButton] Slider enabled');
    return { enabled: true, text: 'Swipe to Send' };
  }, [amountSol, loading, showCustomWalletInput, customWalletAddress, recipientAddress, currentBalance, selectedToken]);

  // Extract values for backward compatibility
  const isSliderEnabled = getSliderStatus.enabled;
  const sliderText = getSliderStatus.text;

  return (
    <View style={styles.container}>
      {!showOnlyTransferButton && !hideButton && (
        <TouchableOpacity style={styles.btn} onPress={handlePressFollowButton}>
          <Text style={styles.text}>{followLabel}</Text>
        </TouchableOpacity>
      )}

      {(showSendToWalletButton || showOnlyTransferButton) && !hideButton && (
        <TouchableOpacity
          style={[styles.btn, showOnlyTransferButton && styles.fullWidthBtn]}
          onPress={handlePressSendToWallet}
        >
          <Text style={styles.text}>{buttonLabel}</Text>
        </TouchableOpacity>
      )}

      <BaseDrawer
        visible={sendModalVisible}
        onClose={handleModalClose}
        title={`Send ${selectedToken.symbol}`}
        avoidKeyboard={!keyboardVisible}
        allowDragToClose={true}
        allowBackdropClose={true}
        contentStyle={{ paddingHorizontal: 16, paddingBottom: 380 }}
      >
        {/* First Section: Token Selection + Amount */}
        <View style={modalOverlayStyles.topSection}>
          {/* Compact Token Selection Dropdown - now opens token selection modal */}
          <TouchableOpacity
            style={modalOverlayStyles.compactTokenDropdown}
            onPress={() => setShowSelectTokenModal(true)}
          >
            {/* Token Logo */}
            {selectedToken.logoURI ? (
              <Image source={{ uri: selectedToken.logoURI }} style={modalOverlayStyles.compactTokenIcon} />
            ) : (
              <View style={[modalOverlayStyles.compactTokenIcon, modalOverlayStyles.compactTokenIconPlaceholder]}>
                <Text style={modalOverlayStyles.compactTokenIconText}>
                  {selectedToken.symbol?.charAt(0) || '?'}
                </Text>
              </View>
            )}

            {/* Token Info and Arrow */}
            <View style={modalOverlayStyles.compactTokenInfo}>
              <View style={modalOverlayStyles.compactTokenNameRow}>
                <View style={modalOverlayStyles.compactTokenSymbolRow}>
                  <Text style={modalOverlayStyles.compactTokenSymbol} numberOfLines={1}>
                    {selectedToken.symbol}
                  </Text>
                  <View style={modalOverlayStyles.compactTokenArrow}>
                    <Icons.ArrowDownIcon width={12} height={12} color={COLORS.white} />
                  </View>
                </View>
              </View>
              {loadingTokenData ? (
                <Shimmer width={80} height={12} borderRadius={6} />
              ) : currentBalance !== null ? (
                <Text style={modalOverlayStyles.compactTokenBalance} numberOfLines={1}>
                  {currentBalance.toFixed(4)} {selectedToken.symbol}
                </Text>
              ) : null}
            </View>
          </TouchableOpacity>

          {/* Amount Input Field */}
          <View style={modalOverlayStyles.compactAmountSection}>
            <View style={modalOverlayStyles.compactAmountInputContainer}>
              <View style={modalOverlayStyles.compactAmountRow}>
                <Text style={modalOverlayStyles.compactAmountLabel}>Amount</Text>
                {currentTokenPrice && amountSol ? (
                  <Text style={modalOverlayStyles.compactUsdEquivalent}>
                    ≈ ${(() => {
                      const amount = Number(amountSol);
                      const usdValue = amount * currentTokenPrice;
                      return (isNaN(usdValue) || !isFinite(usdValue)) ? '0.00' : usdValue.toFixed(2);
                    })()}
                  </Text>
                ) : null}
              </View>
              <Text style={modalOverlayStyles.compactAmountInputDisplay} numberOfLines={1} adjustsFontSizeToFit>
                {amountSol || '0'}
              </Text>
            </View>
          </View>
        </View>

        {/* Balance Notification */}
        {balanceNotification && (
          <View style={[
            modalOverlayStyles.balanceNotification,
            modalOverlayStyles[`balanceNotification${balanceNotification.type.charAt(0).toUpperCase() + balanceNotification.type.slice(1)}`]
          ]}>
            <Text style={modalOverlayStyles.balanceNotificationText}>
              {balanceNotification.message}
            </Text>
          </View>
        )}

        {/* Second Section: Recipient Address */}
        {showCustomWalletInput && (
          <View style={modalOverlayStyles.addressSection}>
            {/* <Text style={modalOverlayStyles.addressLabel}>To: Enter address</Text> */}
            {customWalletAddress ? (
              <View style={modalOverlayStyles.addressDisplayContainer}>
                <Text style={modalOverlayStyles.addressDisplayText} numberOfLines={1} ellipsizeMode="middle">
                  {customWalletAddress}
                </Text>
                <TouchableOpacity onPress={() => setCustomWalletAddress('')} style={modalOverlayStyles.addressClearButton}>
                  <Icons.CloseIcon size={12} color={COLORS.white} />
                </TouchableOpacity>
              </View>
            ) : (
              <View style={modalOverlayStyles.addressInputContainer}>
                <TextInput
                  style={[modalOverlayStyles.addressInput, walletAddressError ? modalOverlayStyles.inputError : null]}
                  value={customWalletAddress}
                  onChangeText={handleWalletAddressChange}
                  placeholder="To: Enter address"
                  placeholderTextColor={COLORS.greyMid}
                  multiline={false}
                  numberOfLines={1}
                  keyboardAppearance="dark"
                />
                <View style={modalOverlayStyles.addressButtons}>
                  <TouchableOpacity style={modalOverlayStyles.addressActionButton} onPress={handlePasteAddress}>
                    <Icons.ClipboardAlt width={24} height={24} color={COLORS.white} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={modalOverlayStyles.addressActionButton}
                    onPress={() => {
                      // Navigate to QR scanner
                      setSendModalVisible(false);
                      // @ts-ignore
                      navigation.navigate('QrScannerScreen', {
                        onScanComplete: (scannedData: string) => {
                          // Validate if it's a Solana address
                          const isValidSolanaAddress = (address: string): boolean => {
                            try {
                              if (address.length < 32 || address.length > 44) return false;
                              const base58Regex = /^[1-9A-HJ-NP-Za-km-z]+$/;
                              return base58Regex.test(address);
                            } catch {
                              return false;
                            }
                          };

                          if (isValidSolanaAddress(scannedData.trim())) {
                            // Navigate to HomeScreen with send modal open and address filled
                            // @ts-ignore
                            navigation.navigate('MainTabs', {
                              screen: 'Home',
                              params: {
                                openSendModal: true,
                                recipientAddress: scannedData.trim()
                              }
                            });
                          } else {
                            // Show error for invalid address
                            Alert.alert('Invalid QR Code', 'Please scan a valid Solana wallet address.');
                            // Go back to the transfer modal
                            setSendModalVisible(true);
                          }
                        }
                      });
                    }}
                  >
                    <Icons.QRScannerIcon width={20} height={20} color={COLORS.white} />
                  </TouchableOpacity>
                </View>
              </View>
            )}
            {walletAddressError ? (
              <Text style={modalOverlayStyles.errorText}>{walletAddressError}</Text>
            ) : null}
          </View>
        )}


        {/* Custom Keypad Component matching the design */}
        <Animated.View
          style={[
            modalOverlayStyles.newKeypadContainer,
            {
              opacity: keypadOpacity,
              transform: [{ translateY: keypadTranslateY }],
            }
          ]}
        >
          {/* Swipe to Send Slider - positioned just above keyboard */}
          <View style={modalOverlayStyles.sliderContainer}>
            <SwipeToConfirmSlider
              onSwipeComplete={handleSendTransaction}
              disabled={!isSliderEnabled}
              loading={loading}
              text={sliderText}
              completedText="Sending..."
              resetTrigger={resetSlider}
              resultMsg={resultMsg}
              errorMsg={errorMsg}
            />
          </View>

          <View style={modalOverlayStyles.newKeypadRow}>
            {/* Left side - percentage and action buttons */}
            <TouchableOpacity
              style={[
                modalOverlayStyles.newKeypadActionButton,
                (!wallet || !selectedToken || loadingTokenData) && modalOverlayStyles.newKeypadActionButtonDisabled
              ]}
              onPress={() => handleKeyPress('max')}
              disabled={!wallet || !selectedToken || loadingTokenData}
            >
              <Text style={[
                modalOverlayStyles.newKeypadActionButtonText,
                (!wallet || !selectedToken || loadingTokenData) && modalOverlayStyles.newKeypadActionButtonTextDisabled
              ]}>
                MAX
              </Text>
            </TouchableOpacity>

            {/* Right side - number buttons */}
            <TouchableOpacity style={modalOverlayStyles.newKeypadButton} onPress={() => handleKeyPress('1')}>
              <Text style={modalOverlayStyles.newKeypadButtonText}>1</Text>
            </TouchableOpacity>
            <TouchableOpacity style={modalOverlayStyles.newKeypadButton} onPress={() => handleKeyPress('2')}>
              <Text style={modalOverlayStyles.newKeypadButtonText}>2</Text>
            </TouchableOpacity>
            <TouchableOpacity style={modalOverlayStyles.newKeypadButton} onPress={() => handleKeyPress('3')}>
              <Text style={modalOverlayStyles.newKeypadButtonText}>3</Text>
            </TouchableOpacity>
          </View>

          <View style={modalOverlayStyles.newKeypadRow}>
            <TouchableOpacity
              style={[
                modalOverlayStyles.newKeypadActionButton,
                (!wallet || !selectedToken || loadingTokenData) && modalOverlayStyles.newKeypadActionButtonDisabled
              ]}
              onPress={() => handleKeyPress('75%')}
              disabled={!wallet || !selectedToken || loadingTokenData}
            >
              <Text style={[
                modalOverlayStyles.newKeypadActionButtonText,
                (!wallet || !selectedToken || loadingTokenData) && modalOverlayStyles.newKeypadActionButtonTextDisabled
              ]}>
                75%
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={modalOverlayStyles.newKeypadButton} onPress={() => handleKeyPress('4')}>
              <Text style={modalOverlayStyles.newKeypadButtonText}>4</Text>
            </TouchableOpacity>
            <TouchableOpacity style={modalOverlayStyles.newKeypadButton} onPress={() => handleKeyPress('5')}>
              <Text style={modalOverlayStyles.newKeypadButtonText}>5</Text>
            </TouchableOpacity>
            <TouchableOpacity style={modalOverlayStyles.newKeypadButton} onPress={() => handleKeyPress('6')}>
              <Text style={modalOverlayStyles.newKeypadButtonText}>6</Text>
            </TouchableOpacity>
          </View>

          <View style={modalOverlayStyles.newKeypadRow}>
            <TouchableOpacity
              style={[
                modalOverlayStyles.newKeypadActionButton,
                (!wallet || !selectedToken || loadingTokenData) && modalOverlayStyles.newKeypadActionButtonDisabled
              ]}
              onPress={() => handleKeyPress('50%')}
              disabled={!wallet || !selectedToken || loadingTokenData}
            >
              <Text style={[
                modalOverlayStyles.newKeypadActionButtonText,
                (!wallet || !selectedToken || loadingTokenData) && modalOverlayStyles.newKeypadActionButtonTextDisabled
              ]}>
                50%
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={modalOverlayStyles.newKeypadButton} onPress={() => handleKeyPress('7')}>
              <Text style={modalOverlayStyles.newKeypadButtonText}>7</Text>
            </TouchableOpacity>
            <TouchableOpacity style={modalOverlayStyles.newKeypadButton} onPress={() => handleKeyPress('8')}>
              <Text style={modalOverlayStyles.newKeypadButtonText}>8</Text>
            </TouchableOpacity>
            <TouchableOpacity style={modalOverlayStyles.newKeypadButton} onPress={() => handleKeyPress('9')}>
              <Text style={modalOverlayStyles.newKeypadButtonText}>9</Text>
            </TouchableOpacity>
          </View>

          <View style={modalOverlayStyles.newKeypadRow}>
            <TouchableOpacity style={modalOverlayStyles.newKeypadActionButton} onPress={() => handleKeyPress('clear')}>
              <Text style={modalOverlayStyles.newKeypadActionButtonText}>CLR</Text>
            </TouchableOpacity>

            <TouchableOpacity style={modalOverlayStyles.newKeypadButton} onPress={() => handleKeyPress('.')}>
              <Text style={modalOverlayStyles.newKeypadButtonText}>.</Text>
            </TouchableOpacity>
            <TouchableOpacity style={modalOverlayStyles.newKeypadButton} onPress={() => handleKeyPress('0')}>
              <Text style={modalOverlayStyles.newKeypadButtonText}>0</Text>
            </TouchableOpacity>
            <TouchableOpacity style={modalOverlayStyles.newKeypadButton} onPress={() => handleKeyPress('delete')}>
              <Icons.BackspaceIcon size={20} color={COLORS.white} />
            </TouchableOpacity>
          </View>
        </Animated.View>
      </BaseDrawer>

      {/* Token Selection Modal */}
      <SelectPortfolioTokenModal
        visible={showSelectTokenModal}
        onClose={() => setShowSelectTokenModal(false)}
        onTokenSelected={handleTokenSelected}
      />
    </View>
  );
};

export default TransferBalanceButton;
