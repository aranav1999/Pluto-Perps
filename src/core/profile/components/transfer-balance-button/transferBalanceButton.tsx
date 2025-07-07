import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  TextInput,
  Alert,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
  Animated,
  Keyboard,
} from 'react-native';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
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
import {
  showSuccessNotification,
  showErrorNotification,
} from '@/shared/state/notification/reducer';
import { CLUSTER, HELIUS_STAKED_URL } from '@env';
import { TransactionService } from '@/modules/wallet-providers/services/transaction/transactionService';
import { TokenInfo, fetchTokenBalance, DEFAULT_SOL_TOKEN } from '@/modules/data-module';
import SelectPortfolioTokenModal from '@/modules/swap/components/SelectPortfolioTokenModal';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { ENDPOINTS } from '@/shared/config/constants';
import { useAnalytics } from '@/shared/services/analyticsService';

// Import enhanced UI components from SwapComponents
import {
  StatusDisplay,
  Shimmer,
  CircularCountdown
} from '@/modules/swap/components/SwapComponents';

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
}) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const analytics = useAnalytics();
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

  // Animation refs for gesture handling
  const translateY = useRef(new Animated.Value(0)).current;
  const keypadOpacity = useRef(new Animated.Value(1)).current;
  const keypadTranslateY = useRef(new Animated.Value(0)).current;

  // Debug: Log current selected token whenever it changes
  useEffect(() => {
    console.log('[TransferBalanceButton] Selected token changed to:', selectedToken?.symbol);
  }, [selectedToken]);

  const modalRef = useRef<View | null>(null);

  const currentProvider = useAppSelector(state => state.auth.provider);
  const transactionState = useAppSelector(state => state.transaction);

  // Get portfolio tokens from Redux state for portfolio-based token search
  const portfolioTokens = useAppSelector(state => state.portfolio.birdeyeData.tokens);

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

      if (!showCustomWalletInput) {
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
        console.log('🔄 [TransferBalanceButton] Preselected token set:', convertedToken.symbol);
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
      // Reset animation when modal closes
      translateY.setValue(0);
      // Also reset states when modal closes
      setErrorMsg('');
      setResultMsg('');
      setLoading(false);
      setKeyboardVisible(false);
      // Reset selected token to default when modal closes and no preselected token
      if (!preselectedToken) {
        setSelectedToken(DEFAULT_SOL_TOKEN);
      }
    }
  }, [sendModalVisible, recipientAddress, showCustomWalletInput, translateY, preselectedToken]);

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
  }, [analytics, selectedToken, address]); // Remove dependencies that cause stale closures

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

      // Dispatch success notification
      console.log('[TransferBalanceButton] Dispatching success notification');
      dispatch(showSuccessNotification({
        message: `Successfully sent ${parsedAmount} ${selectedToken.symbol} to recipient`,
        signature: signature
      }));
      console.log('[TransferBalanceButton] Success notification dispatched');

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

      // Dispatch error notification
      console.log('[TransferBalanceButton] Dispatching error notification');
      dispatch(showErrorNotification({
        message: err.message || 'Transaction failed. Please try again.'
      }));
      console.log('[TransferBalanceButton] Error notification dispatched');

      TransactionService.showError(err);

      setTimeout(() => {
        setErrorMsg('');
      }, 5000);
    }
  };

  // Use refs to prevent re-rendering loops
  const fetchingRef = useRef(false);
  const lastFetchRef = useRef<{ wallet: string | null; token: TokenInfo | null }>({ wallet: null, token: null });

  // Manual fetch for specific cases (like MAX button)
  const fetchTokenBalanceData = async () => {
    if (!wallet || !selectedToken || fetchingRef.current) {
      return;
    }

    try {
      fetchingRef.current = true;
      setLoadingTokenData(true);

      const addr = (wallet as any).address || (wallet as any).publicKey;
      if (!addr) {
        console.error('No wallet address available');
        return;
      }

      const walletAddrString = typeof addr === 'string' ? addr : addr.toString();
      const publicKey = typeof addr === 'string'
        ? new PublicKey(addr)
        : addr;

      const balance = await fetchTokenBalance(publicKey, selectedToken);
      setCurrentBalance(balance);

      // For price, we can use the price from token info if available
      if (selectedToken.price !== undefined) {
        setCurrentTokenPrice(selectedToken.price);
      }

      // Update last fetch reference
      lastFetchRef.current = { wallet: walletAddrString, token: selectedToken };

    } catch (error) {
      console.error('Error fetching token balance:', error);
      setCurrentBalance(0);
    } finally {
      setLoadingTokenData(false);
      fetchingRef.current = false;
    }
  };

  const fetchMaxBalance = async () => {
    console.log('[TransferBalanceButton] MAX clicked for token:', selectedToken?.symbol);

    // Track MAX button usage
    analytics.trackButtonPress('transfer_max_button', 'TransferBalance', {
      token_symbol: selectedToken?.symbol,
      current_amount: amountSol,
      user_wallet: address,
    });

    if (!wallet || !selectedToken) {
      Alert.alert(t('common.error'), t('transfer.noTokenSelected'));
      return;
    }

    try {
      setFetchingBalance(true);

      // Get fresh balance
      const addr = (wallet as any).address || (wallet as any).publicKey;
      if (!addr) {
        Alert.alert(t('common.error'), t('transfer.noRecipientAddress'));
        setFetchingBalance(false);
        return;
      }

      const publicKey = typeof addr === 'string' ? new PublicKey(addr) : addr;
      const freshBalance = await fetchTokenBalance(publicKey, selectedToken);

      console.log('[TransferBalanceButton] MAX balance for', selectedToken.symbol, ':', freshBalance);

      if (!freshBalance || freshBalance <= 0) {
        Alert.alert(t('transfer.insufficientBalance'), t('transfer.notEnoughTokens', { symbol: selectedToken.symbol }));
        setFetchingBalance(false);
        return;
      }

      // Update the current balance state with fresh data
      setCurrentBalance(freshBalance);

      // For SOL, reserve some for fees
      let maxTransferAmount = freshBalance;
      if (selectedToken.symbol === 'SOL' ||
        selectedToken.address === 'So11111111111111111111111111111111111111112') {
        maxTransferAmount = Math.max(0, freshBalance - 0.001); // Reserve 0.001 SOL for fees
      }

      if (maxTransferAmount <= 0) {
        Alert.alert(t('transfer.insufficientBalance'), t('transfer.notEnoughAfterFees', { symbol: selectedToken.symbol }));
        setFetchingBalance(false);
        return;
      }

      const formattedAmount = maxTransferAmount.toFixed(Math.min(9, maxTransferAmount.toString().split('.')[1]?.length || 9));
      setAmountSol(formattedAmount);

      setFetchingBalance(false);
    } catch (error) {
      console.error('[TransferBalanceButton] Error setting max balance:', error);
      Alert.alert(t('common.error'), t('transfer.failedToSetMax'));
      setFetchingBalance(false);
    }
  };

  // Memoize wallet address to prevent unnecessary re-renders
  const walletAddress = useMemo(() => {
    if (!wallet) return null;
    const addr = (wallet as any).address || (wallet as any).publicKey;
    if (!addr) return null;
    return typeof addr === 'string' ? addr : addr.toString();
  }, [wallet]);

  // Fetch token balance when selected token or wallet address changes
  useEffect(() => {
    if (!selectedToken || !walletAddress || fetchingRef.current) {
      return;
    }

    // Prevent duplicate fetches for the same wallet/token combination
    const lastFetch = lastFetchRef.current;
    if (lastFetch.wallet === walletAddress &&
      lastFetch.token?.address === selectedToken.address) {
      return;
    }

    const fetchBalance = async () => {
      try {
        fetchingRef.current = true;
        setLoadingTokenData(true);

        const publicKey = typeof walletAddress === 'string'
          ? new PublicKey(walletAddress)
          : walletAddress;

        const balance = await fetchTokenBalance(publicKey, selectedToken);
        setCurrentBalance(balance);

        // For price, we can use the price from token info if available
        if (selectedToken.price !== undefined) {
          setCurrentTokenPrice(selectedToken.price);
        }

        // Update last fetch reference
        lastFetchRef.current = { wallet: walletAddress, token: selectedToken };

      } catch (error) {
        console.error('[TransferBalanceButton] Error fetching token balance:', error);
        setCurrentBalance(0);
      } finally {
        setLoadingTokenData(false);
        fetchingRef.current = false;
      }
    };

    fetchBalance();
  }, [selectedToken?.address, walletAddress]); // Only depend on token address and wallet address

  const showSendToWalletButton =
    (currentProvider === 'privy' ||
      currentProvider === 'mwa') && !showOnlyTransferButton;

  // Gesture handlers for swipe down to close
  const onGestureEvent = (event: any) => {
    const { translationY: gestureTranslationY } = event.nativeEvent;

    // Clamp the translation to only allow downward movement (positive values)
    const clampedTranslationY = Math.max(0, gestureTranslationY);

    // Set the clamped value to prevent the drawer from going above the bottom
    translateY.setValue(clampedTranslationY);
  };

  const onHandlerStateChange = (event: any) => {
    if (event.nativeEvent.oldState === State.ACTIVE) {
      const { translationY: gestureTranslationY, velocityY } = event.nativeEvent;

      // Only handle downward gestures since we're clamping upward movement
      // If gesture is minimal or upward, spring back to bottom position
      if (gestureTranslationY <= 0) {
        Animated.spring(translateY, {
          toValue: 0,
          tension: 80,
          friction: 10,
          useNativeDriver: true,
        }).start();
        return;
      }

      // For significant downward swipes, close the modal
      if (gestureTranslationY > 100 || velocityY > 500) {
        // Animate out before closing
        Animated.timing(translateY, {
          toValue: 300,
          duration: 200,
          useNativeDriver: true,
        }).start(() => {
          setSendModalVisible(false);
        });
      } else {
        // Spring back to anchored position at bottom (translateY: 0)
        Animated.spring(translateY, {
          toValue: 0,
          tension: 80,
          friction: 10,
          useNativeDriver: true,
        }).start();
      }
    }
  };

  const handleBackdropPress = () => {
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
      // Handle percentage buttons
      if (currentBalance !== null) {
        const percentage = parseInt(key.replace('%', '')) / 100;
        const amount = (currentBalance * percentage).toString();
        setAmountSol(amount);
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
  }, [amountSol, currentBalance, fetchMaxBalance]);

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

      <Modal
        animationType="slide"
        transparent={true}
        visible={sendModalVisible}
        onRequestClose={() => setSendModalVisible(false)}>

        {/* Backdrop */}
        <TouchableOpacity
          style={modalOverlayStyles.backdropTouchable}
          activeOpacity={1}
          onPress={handleBackdropPress}
        />

        <View style={modalOverlayStyles.overlay}>
          <PanGestureHandler
            onGestureEvent={onGestureEvent}
            onHandlerStateChange={onHandlerStateChange}
            shouldCancelWhenOutside={false}
          >
            <Animated.View
              style={[
                modalOverlayStyles.drawerContainer,
                {
                  transform: [{ translateY }],
                }
              ]}
              ref={modalRef}
            >
              <View style={modalOverlayStyles.dragHandle} />

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={modalOverlayStyles.scrollContent}
                bounces={false}
                scrollEventThrottle={16}
              >
                <Text style={modalOverlayStyles.title}>{t('transfer.sendToken', { symbol: selectedToken.symbol })}</Text>

                {/* Token Selection Row */}
                <TouchableOpacity
                  style={modalOverlayStyles.tokenRow}
                  onPress={() => setShowSelectTokenModal(true)}
                >
                  {selectedToken.logoURI ? (
                    <Image source={{ uri: selectedToken.logoURI }} style={modalOverlayStyles.tokenIcon} />
                  ) : (
                    <View style={[modalOverlayStyles.tokenIcon, { backgroundColor: COLORS.lighterBackground, justifyContent: 'center', alignItems: 'center' }]}>
                      <Text style={{ color: COLORS.white, fontWeight: 'bold', fontSize: 10 }}>
                        {selectedToken.symbol?.charAt(0) || '?'}
                      </Text>
                    </View>
                  )}
                  <View style={modalOverlayStyles.tokenInfo}>
                    <Text style={modalOverlayStyles.tokenSymbol} numberOfLines={1} ellipsizeMode="tail">
                      {selectedToken.symbol}
                    </Text>
                    {loadingTokenData ? (
                      <Shimmer width={120} height={14} borderRadius={8} style={{ marginTop: 4 }} />
                    ) : currentBalance !== null ? (
                      <Text style={modalOverlayStyles.tokenBalance} numberOfLines={1} ellipsizeMode="tail">
                        {t('common.balance')}: {currentBalance.toFixed(4)} {selectedToken.symbol}
                      </Text>
                    ) : null}
                    {loadingTokenData && (
                      <Text style={modalOverlayStyles.tokenBalance}>{t('transfer.loadingBalance')}</Text>
                    )}
                  </View>
                  <View style={modalOverlayStyles.changeTokenButton}>
                    <Text style={modalOverlayStyles.changeTokenText}>{t('transfer.change')}</Text>
                  </View>
                </TouchableOpacity>

                {showCustomWalletInput && (
                  <View style={modalOverlayStyles.inputContainer}>
                    <Text style={modalOverlayStyles.label}>{t('transfer.recipientAddress')}</Text>
                    <View style={modalOverlayStyles.walletInputContainer}>
                      <TextInput
                        style={[modalOverlayStyles.walletInput, walletAddressError ? modalOverlayStyles.inputError : null]}
                        value={customWalletAddress}
                        onChangeText={handleWalletAddressChange}
                        placeholder={t('transfer.enterAddress')}
                        placeholderTextColor={COLORS.greyMid}
                        multiline={false}
                        numberOfLines={1}
                        keyboardAppearance="dark"
                      />
                      <TouchableOpacity style={modalOverlayStyles.pasteButton} onPress={handlePasteAddress}>
                        <Text style={modalOverlayStyles.pasteButtonText}>{t('transfer.paste')}</Text>
                      </TouchableOpacity>
                    </View>
                    {walletAddressError ? (
                      <Text style={modalOverlayStyles.errorText}>{walletAddressError}</Text>
                    ) : null}
                  </View>
                )}

                <View style={modalOverlayStyles.inputContainer}>
                  <Text style={modalOverlayStyles.label}>{t('common.amount')} ({selectedToken.symbol})</Text>

                  <View style={modalOverlayStyles.amountDisplayContainer}>
                    <Text style={modalOverlayStyles.amountDisplay}>
                      {amountSol || '0'}
                    </Text>
                  </View>
                </View>

                {/* Enhanced Status Display */}
                <StatusDisplay
                  loading={loading}
                  resultMsg={resultMsg}
                  errorMsg={errorMsg}
                />

                <View style={modalOverlayStyles.buttonRow}>
                  <TouchableOpacity
                    style={[
                      modalOverlayStyles.modalButton,
                      { backgroundColor: COLORS.lightBackground },
                    ]}
                    onPress={() => {
                      // Track modal closed via cancel button
                      analytics.trackModalClosed('TransferBalance', {
                        close_method: 'cancel_button',
                        had_amount: !!amountSol,
                        had_recipient: !!(showCustomWalletInput ? customWalletAddress : recipientAddress),
                        selected_token: selectedToken?.symbol,
                        user_wallet: address,
                      });
                      setSendModalVisible(false);
                    }}
                    disabled={loading}>
                    <Text style={modalOverlayStyles.modalButtonText}>{t('common.cancel')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      modalOverlayStyles.modalButton,
                      {
                        backgroundColor: 'transparent',
                        borderColor: '#4ECDC4',
                        borderWidth: 1
                      },
                      loading && { opacity: 0.5 },
                    ]}
                    onPress={handleSendTransaction}
                    disabled={loading || !!errorMsg}>
                    {loading ? (
                      <ActivityIndicator size="small" color="#4ECDC4" />
                    ) : (
                      <Text style={[modalOverlayStyles.modalButtonText, { color: '#4ECDC4' }]}>{t('common.send')}</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </ScrollView>

              {/* Custom Keypad Component for Modal with smooth transitions */}
              <Animated.View
                style={[
                  modalOverlayStyles.keypadContainer,
                  {
                    opacity: keypadOpacity,
                    transform: [{ translateY: keypadTranslateY }],
                  }
                ]}
              >
                <View style={modalOverlayStyles.keypadRow}>
                  {/* Left side - percentage and action buttons */}
                  <TouchableOpacity
                    style={[
                      modalOverlayStyles.keypadActionButton,
                      (currentBalance === null || currentBalance <= 0) && modalOverlayStyles.keypadActionButtonDisabled
                    ]}
                    onPress={() => handleKeyPress('max')}
                    disabled={currentBalance === null || currentBalance <= 0}
                  >
                    <Text style={[
                      modalOverlayStyles.keypadActionButtonText,
                      (currentBalance === null || currentBalance <= 0) && modalOverlayStyles.keypadActionButtonTextDisabled
                    ]}>
                      MAX
                    </Text>
                  </TouchableOpacity>

                  {/* Right side - number buttons */}
                  <TouchableOpacity style={modalOverlayStyles.keypadButton} onPress={() => handleKeyPress('1')}>
                    <Text style={modalOverlayStyles.keypadButtonText}>1</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={modalOverlayStyles.keypadButton} onPress={() => handleKeyPress('2')}>
                    <Text style={modalOverlayStyles.keypadButtonText}>2</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={modalOverlayStyles.keypadButton} onPress={() => handleKeyPress('3')}>
                    <Text style={modalOverlayStyles.keypadButtonText}>3</Text>
                  </TouchableOpacity>
                </View>

                <View style={modalOverlayStyles.keypadRow}>
                  <TouchableOpacity
                    style={[
                      modalOverlayStyles.keypadActionButton,
                      (currentBalance === null || currentBalance <= 0) && modalOverlayStyles.keypadActionButtonDisabled
                    ]}
                    onPress={() => handleKeyPress('75%')}
                    disabled={currentBalance === null || currentBalance <= 0}
                  >
                    <Text style={[
                      modalOverlayStyles.keypadActionButtonText,
                      (currentBalance === null || currentBalance <= 0) && modalOverlayStyles.keypadActionButtonTextDisabled
                    ]}>
                      75%
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={modalOverlayStyles.keypadButton} onPress={() => handleKeyPress('4')}>
                    <Text style={modalOverlayStyles.keypadButtonText}>4</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={modalOverlayStyles.keypadButton} onPress={() => handleKeyPress('5')}>
                    <Text style={modalOverlayStyles.keypadButtonText}>5</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={modalOverlayStyles.keypadButton} onPress={() => handleKeyPress('6')}>
                    <Text style={modalOverlayStyles.keypadButtonText}>6</Text>
                  </TouchableOpacity>
                </View>

                <View style={modalOverlayStyles.keypadRow}>
                  <TouchableOpacity
                    style={[
                      modalOverlayStyles.keypadActionButton,
                      (currentBalance === null || currentBalance <= 0) && modalOverlayStyles.keypadActionButtonDisabled
                    ]}
                    onPress={() => handleKeyPress('50%')}
                    disabled={currentBalance === null || currentBalance <= 0}
                  >
                    <Text style={[
                      modalOverlayStyles.keypadActionButtonText,
                      (currentBalance === null || currentBalance <= 0) && modalOverlayStyles.keypadActionButtonTextDisabled
                    ]}>
                      50%
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={modalOverlayStyles.keypadButton} onPress={() => handleKeyPress('7')}>
                    <Text style={modalOverlayStyles.keypadButtonText}>7</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={modalOverlayStyles.keypadButton} onPress={() => handleKeyPress('8')}>
                    <Text style={modalOverlayStyles.keypadButtonText}>8</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={modalOverlayStyles.keypadButton} onPress={() => handleKeyPress('9')}>
                    <Text style={modalOverlayStyles.keypadButtonText}>9</Text>
                  </TouchableOpacity>
                </View>

                <View style={modalOverlayStyles.keypadRow}>
                  <TouchableOpacity style={modalOverlayStyles.keypadActionButton} onPress={() => handleKeyPress('clear')}>
                    <Text style={modalOverlayStyles.keypadActionButtonText}>CLR</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={modalOverlayStyles.keypadButton} onPress={() => handleKeyPress('.')}>
                    <Text style={modalOverlayStyles.keypadButtonText}>.</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={modalOverlayStyles.keypadButton} onPress={() => handleKeyPress('0')}>
                    <Text style={modalOverlayStyles.keypadButtonText}>0</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={modalOverlayStyles.keypadButton} onPress={() => handleKeyPress('delete')}>
                    <Text style={modalOverlayStyles.keypadButtonText}>⌫</Text>
                  </TouchableOpacity>
                </View>
              </Animated.View>
            </Animated.View>
          </PanGestureHandler>
        </View>
      </Modal>

      {/* Token Selection Modal */}
      <SelectPortfolioTokenModal
        visible={showSelectTokenModal}
        onClose={() => setShowSelectTokenModal(false)}
        onTokenSelected={handleTokenSelected}
        portfolioTokens={portfolioTokens || []}
      />
    </View>
  );
};

export default TransferBalanceButton;
