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
} from 'react-native';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import * as Clipboard from 'expo-clipboard';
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
import { CLUSTER, HELIUS_STAKED_URL } from '@env';
import { TransactionService } from '@/modules/wallet-providers/services/transaction/transactionService';
import { TokenInfo, fetchTokenBalance, DEFAULT_SOL_TOKEN } from '@/modules/data-module';
import SelectPortfolioTokenModal from '@/modules/swap/components/SelectPortfolioTokenModal';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { ENDPOINTS } from '@/shared/config/constants';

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
}) => {
  const dispatch = useAppDispatch();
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

  // Token-related state
  const [selectedToken, setSelectedToken] = useState<TokenInfo>(() => {
    console.log('[TransferBalanceButton] Initializing with DEFAULT_SOL_TOKEN:', DEFAULT_SOL_TOKEN.symbol);
    return DEFAULT_SOL_TOKEN;
  });
  const [currentBalance, setCurrentBalance] = useState<number | null>(null);
  const [currentTokenPrice, setCurrentTokenPrice] = useState<number | null>(null);
  const [showSelectTokenModal, setShowSelectTokenModal] = useState(false);
  const [loadingTokenData, setLoadingTokenData] = useState(false);

  // Animation refs for gesture handling
  const translateY = useRef(new Animated.Value(0)).current;

  // Debug: Log current selected token whenever it changes
  useEffect(() => {
    console.log('[TransferBalanceButton] Selected token changed to:', selectedToken?.symbol);
  }, [selectedToken]);

  const modalRef = useRef<View | null>(null);
  const keyboardAvoidingRef = useRef<KeyboardAvoidingView | null>(null);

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
  }, [sendModalVisible, externalSetModalVisible]);

  useEffect(() => {
    if (sendModalVisible) {
      setTransactionStatus(null);
      setWalletAddressError('');

      if (!showCustomWalletInput) {
        setCustomWalletAddress(recipientAddress);
      } else if (!customWalletAddress) {
        setCustomWalletAddress('');
      }
    } else {
      // Reset animation when modal closes
      translateY.setValue(0);
    }
  }, [sendModalVisible, recipientAddress, showCustomWalletInput, translateY]);

  let followLabel = 'Follow';
  if (amIFollowing) {
    followLabel = 'Following';
  } else if (!amIFollowing && areTheyFollowingMe) {
    followLabel = 'Follow Back';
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
    if (!showCustomWalletInput && !recipientAddress) {
      Alert.alert('Error', 'No recipient address available');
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
        setCustomWalletAddress(clipboardText);
        setWalletAddressError('');
      }
    } catch (error) {
      console.error('Error pasting from clipboard:', error);
    }
  };

  // Handle token selection
  const handleTokenSelected = useCallback((token: TokenInfo) => {
    console.log('[TransferBalanceButton] Token selected:', token.symbol);

    setSelectedToken(token);
    setShowSelectTokenModal(false);
    setAmountSol(''); // Reset amount when token changes
    setCurrentBalance(null); // Reset balance when token changes
  }, []); // Remove dependencies that cause stale closures

  const handleSendTransaction = async () => {
    try {
      const finalRecipientAddress = showCustomWalletInput ? customWalletAddress : recipientAddress;

      if (!validateSolanaAddress(finalRecipientAddress)) {
        setWalletAddressError('Please enter a valid Solana wallet address');
        return;
      }

      if (!finalRecipientAddress || !amountSol) {
        Alert.alert('Error', 'Please provide recipient address and amount.');
        return;
      }

      const parsedAmount = parseFloat(amountSol);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        Alert.alert('Error', `Invalid ${selectedToken.symbol} amount.`);
        return;
      }

      if (!wallet) {
        Alert.alert('Error', 'Wallet not connected');
        return;
      }

      if (!selectedToken) {
        Alert.alert('Error', 'No token selected');
        return;
      }

      // Always use jito mode
      dispatch(setMode('jito'));

      const rpcUrl =
        HELIUS_STAKED_URL ||
        ENDPOINTS.helius ||
        clusterApiUrl(CLUSTER as Cluster);
      const connection = new Connection(rpcUrl, 'confirmed');

      setTransactionStatus('Preparing transaction...');

      const signature = await sendToken({
        wallet,
        recipientAddress: finalRecipientAddress,
        amount: parsedAmount,
        tokenInfo: selectedToken,
        connection,
        onStatusUpdate: status => {
          if (!status.startsWith('Error:')) {
            console.log(`[TransferBalanceButton] ${status}`);
            setTransactionStatus(status);
          } else {
            setTransactionStatus('Processing transaction...');
          }
        },
      });

      console.log(`[TransferBalanceButton] sendToken returned signature: ${signature}`);

      setTimeout(() => {
        setSendModalVisible(false);
        setAmountSol('');
        setTransactionStatus(null);
        if (showCustomWalletInput) {
          setCustomWalletAddress('');
        }
      }, 3000);
    } catch (err: any) {
      console.error('Error during transaction initiation:', err);

      setTransactionStatus('Transaction failed');

      TransactionService.showError(err);

      setTimeout(() => {
        setSendModalVisible(false);
        setAmountSol('');
        setTransactionStatus(null);
      }, 2000);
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

    if (!wallet || !selectedToken) {
      Alert.alert('Error', 'Wallet or token not available');
      return;
    }

    try {
      setFetchingBalance(true);

      // Get fresh balance
      const addr = (wallet as any).address || (wallet as any).publicKey;
      if (!addr) {
        Alert.alert('Error', 'No wallet address available');
        setFetchingBalance(false);
        return;
      }

      const publicKey = typeof addr === 'string' ? new PublicKey(addr) : addr;
      const freshBalance = await fetchTokenBalance(publicKey, selectedToken);

      console.log('[TransferBalanceButton] MAX balance for', selectedToken.symbol, ':', freshBalance);

      if (!freshBalance || freshBalance <= 0) {
        Alert.alert('Insufficient Balance', `Your wallet does not have enough ${selectedToken.symbol} to transfer.`);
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
        Alert.alert('Insufficient Balance', `Your wallet does not have enough ${selectedToken.symbol} to transfer after fees.`);
        setFetchingBalance(false);
        return;
      }

      const formattedAmount = maxTransferAmount.toFixed(Math.min(9, maxTransferAmount.toString().split('.')[1]?.length || 9));
      setAmountSol(formattedAmount);

      setFetchingBalance(false);
    } catch (error) {
      console.error('[TransferBalanceButton] Error setting max balance:', error);
      Alert.alert('Error', 'Failed to set max balance. Please try again.');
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
    setSendModalVisible(false);
  };

  return (
    <View style={styles.container}>
      {!showOnlyTransferButton && (
        <TouchableOpacity style={styles.btn} onPress={handlePressFollowButton}>
          <Text style={styles.text}>{followLabel}</Text>
        </TouchableOpacity>
      )}

      {(showSendToWalletButton || showOnlyTransferButton) && (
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

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={modalOverlayStyles.overlay}
          keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
          ref={keyboardAvoidingRef}
          pointerEvents="box-none"
        >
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
                <Text style={modalOverlayStyles.title}>Send {selectedToken.symbol}</Text>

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
                    {currentBalance !== null && (
                      <Text style={modalOverlayStyles.tokenBalance} numberOfLines={1} ellipsizeMode="tail">
                        Balance: {currentBalance.toFixed(6)} {selectedToken.symbol}
                      </Text>
                    )}
                    {loadingTokenData && (
                      <Text style={modalOverlayStyles.tokenBalance}>Loading balance...</Text>
                    )}
                  </View>
                  <View style={modalOverlayStyles.changeTokenButton}>
                    <Text style={modalOverlayStyles.changeTokenText}>Change</Text>
                  </View>
                </TouchableOpacity>

                {showCustomWalletInput && (
                  <View style={modalOverlayStyles.inputContainer}>
                    <Text style={modalOverlayStyles.label}>Recipient Wallet Address</Text>
                    <View style={modalOverlayStyles.walletInputContainer}>
                      <TextInput
                        style={[modalOverlayStyles.walletInput, walletAddressError ? modalOverlayStyles.inputError : null]}
                        value={customWalletAddress}
                        onChangeText={handleWalletAddressChange}
                        placeholder="Enter Solana wallet address"
                        placeholderTextColor={COLORS.greyMid}
                        multiline={false}
                        numberOfLines={1}
                        keyboardAppearance="dark"
                      />
                      <TouchableOpacity style={modalOverlayStyles.pasteButton} onPress={handlePasteAddress}>
                        <Text style={modalOverlayStyles.pasteButtonText}>Paste</Text>
                      </TouchableOpacity>
                    </View>
                    {walletAddressError ? (
                      <Text style={modalOverlayStyles.errorText}>{walletAddressError}</Text>
                    ) : null}
                  </View>
                )}

                <View style={modalOverlayStyles.inputContainer}>
                  <View style={modalOverlayStyles.amountLabelRow}>
                    <Text style={modalOverlayStyles.label}>Amount ({selectedToken.symbol})</Text>
                    <TouchableOpacity
                      style={modalOverlayStyles.maxButton}
                      onPress={fetchMaxBalance}
                      disabled={fetchingBalance}
                    >
                      {fetchingBalance ? (
                        <ActivityIndicator size="small" color={COLORS.white} />
                      ) : (
                        <Text style={modalOverlayStyles.maxButtonText}>MAX</Text>
                      )}
                    </TouchableOpacity>
                  </View>

                  {selectedToken.symbol === 'SOL' && (
                    <View style={modalOverlayStyles.presetButtonsRow}>
                      <TouchableOpacity
                        style={modalOverlayStyles.presetButton}
                        onPress={() => setAmountSol('1')}>
                        <Text style={modalOverlayStyles.presetButtonText}>
                          1 SOL
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={modalOverlayStyles.presetButton}
                        onPress={() => setAmountSol('5')}>
                        <Text style={modalOverlayStyles.presetButtonText}>
                          5 SOL
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={modalOverlayStyles.presetButton}
                        onPress={() => setAmountSol('10')}>
                        <Text style={modalOverlayStyles.presetButtonText}>
                          10 SOL
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  <View style={modalOverlayStyles.amountControlContainer}>
                    <TouchableOpacity
                      style={modalOverlayStyles.controlButton}
                      onPress={() => {
                        const currentVal = parseFloat(amountSol) || 0;
                        if (currentVal > 0) {
                          setAmountSol((currentVal - 1).toString());
                        }
                      }}>
                      <Text style={modalOverlayStyles.controlButtonText}>−</Text>
                    </TouchableOpacity>

                    <TextInput
                      style={modalOverlayStyles.amountInput}
                      value={amountSol}
                      onChangeText={setAmountSol}
                      keyboardType="numeric"
                      placeholder="0"
                      placeholderTextColor={COLORS.textHint}
                      textAlign="center"
                      keyboardAppearance="dark"
                    />

                    <TouchableOpacity
                      style={modalOverlayStyles.controlButton}
                      onPress={() => {
                        const currentVal = parseFloat(amountSol) || 0;
                        setAmountSol((currentVal + 1).toString());
                      }}>
                      <Text style={modalOverlayStyles.controlButtonText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {transactionStatus && (
                  <View style={modalOverlayStyles.statusContainer}>
                    <Text style={modalOverlayStyles.statusText}>
                      {transactionStatus}
                    </Text>
                  </View>
                )}

                <View style={modalOverlayStyles.buttonRow}>
                  <TouchableOpacity
                    style={[
                      modalOverlayStyles.modalButton,
                      { backgroundColor: COLORS.lightBackground },
                    ]}
                    onPress={() => setSendModalVisible(false)}
                    disabled={
                      !!transactionStatus && !transactionStatus.includes('Error')
                    }>
                    <Text style={modalOverlayStyles.modalButtonText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      modalOverlayStyles.modalButton,
                      {
                        backgroundColor: 'transparent',
                        borderColor: '#4ECDC4',
                        borderWidth: 1
                      },
                      !!transactionStatus && { opacity: 0.5 },
                    ]}
                    onPress={handleSendTransaction}
                    disabled={!!transactionStatus}>
                    <Text style={[modalOverlayStyles.modalButtonText, { color: '#4ECDC4' }]}>Send</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </Animated.View>
          </PanGestureHandler>
        </KeyboardAvoidingView>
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
