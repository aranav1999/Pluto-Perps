import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  TouchableOpacity,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  Clipboard,
  Linking,
  ScrollView,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEmbeddedSolanaWallet } from '@privy-io/expo';
import { Connection, clusterApiUrl, Transaction, VersionedTransaction } from '@solana/web3.js';
import { useAnalytics } from '@/shared/services/analyticsService';
import { useTranslation } from 'react-i18next';

import { styles } from './SwapScreen.styles';
import SelectTokenModal from '../components/SelectTokenModal';
import SelectPortfolioTokenModal from '../components/SelectPortfolioTokenModal';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';
import { AppHeader } from '@/core/shared-ui';
import Icons from '@/assets/svgs';
import { HELIUS_STAKED_URL, CLUSTER } from '@env';
import { ENDPOINTS } from '@/shared/config/constants';
import { useBirdeyePortfolio } from '@/modules/data-module/hooks/useBirdeyePortfolio';

// Import our new components and hook
import {
  TokenRow,
  SwapInfo,
  StatusDisplay,
  Keypad,
  androidStyles,
  SwapDetailsDropdown,
  InsufficientBalanceWarning
} from '@/modules/swap/components/SwapComponents';
import { SwipeToConfirmSlider } from '@/modules/swap/components/SwipeToConfirmSlider';
import { useSwapLogic, SwapRouteParams } from '@/modules/swap/hooks/useSwapLogic';
import { SwapProvider } from '@/modules/swap/services/tradeService';

// Define types for navigation and route
type SwapScreenRouteProp = RouteProp<RootStackParamList, 'SwapScreen'>;
type SwapScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'SwapScreen'>;



export default function SwapScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<SwapScreenNavigationProp>();
  const route = useRoute<SwapScreenRouteProp>();
  const { publicKey: userPublicKey, connected } = useWallet();
  const analytics = useAnalytics();

  // Use Privy's embedded Solana wallet for signing
  const { wallets } = useEmbeddedSolanaWallet();

  // Fetch portfolio tokens for the SelectPortfolioTokenModal
  const { portfolio } = useBirdeyePortfolio(userPublicKey?.toBase58());

  // Create connection for signTransaction
  const connection = new Connection(
    HELIUS_STAKED_URL || ENDPOINTS.helius || clusterApiUrl(CLUSTER as any),
    'confirmed'
  );

  // Create signTransaction function that matches the expected interface using Privy's embedded wallet
  const privySignTransaction = async ({ transaction, connection }: { transaction: Transaction | VersionedTransaction; connection: Connection }) => {
    if (!wallets || wallets.length === 0) {
      throw new Error('No Privy embedded wallet available');
    }

    const wallet = wallets[0];
    const provider = await wallet.getProvider();

    if (!provider) {
      throw new Error('Failed to get wallet provider');
    }

    console.log('[SwapScreen] Signing transaction with Privy embedded wallet');

    // Use the provider's request method to sign the transaction
    const result = await provider.request({
      method: 'signTransaction',
      params: {
        transaction,
      },
    });

    // Return the signed transaction from the result
    return result.signedTransaction;
  };

  // Scroll control refs and state
  const scrollViewRef = useRef<ScrollView>(null);
  const topThreshold = 0; // Minimum scroll position (can't scroll above this)
  const [contentHeight, setContentHeight] = useState(0);
  const [scrollViewHeight, setScrollViewHeight] = useState(0);

  // Get parameters from route if they exist
  const routeParams = route.params || {};
  const showBackButton = route.params?.showBackButton || false;

  // Handle back button press
  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      console.log('Already at root level of navigation, cannot go back');
    }
  };

  // Track screen view when component mounts
  useEffect(() => {
    analytics.trackSwapScreenOpened({
      user_wallet: userPublicKey?.toBase58(),
      screen_name: 'SwapScreen',
    });
  }, [analytics, userPublicKey]);

  // State for slider reset trigger
  const [resetTrigger, setResetTrigger] = useState(0);

  // Separate state for portfolio token modal
  const [showPortfolioTokenModal, setShowPortfolioTokenModal] = useState(false);

  // Use our custom hook for swap logic with Jupiter as default provider
  const {
    // Token data
    inputToken,
    outputToken,
    currentBalance,
    currentTokenPrice,

    // UI state
    inputValue,
    estimatedOutputAmount,
    outputTokenUsdValue,
    showSelectTokenModal,
    selectingWhichSide,
    loading,
    resultMsg,
    errorMsg,
    solscanTxSig,

    // Computed values
    conversionRate,

    // State updaters
    setShowSelectTokenModal,
    setSelectingWhichSide,

    // Action handlers
    handleTokenSelected,
    handleMaxButtonClick,
    handleKeyPress,
    handleSwap,
    viewTransaction,
    calculateUsdValue,
    isSwapButtonEnabled,
    pendingTokenOps,
    handleSwapTokens,
    isCalculatingOutput,
    isInCooldown,
    handleCooldownComplete,
    hasInsufficientBalance,
  } = useSwapLogic(routeParams as SwapRouteParams, userPublicKey, connected, privySignTransaction, navigation, analytics);

  // Wrapper function to handle token selection from both modals
  const handleTokenSelectionWrapper = useCallback((token: any) => {
    // Close both modals
    setShowPortfolioTokenModal(false);
    setShowSelectTokenModal(false);

    // Call the original handler
    handleTokenSelected(token);
  }, [handleTokenSelected, setShowSelectTokenModal]);

  // Reset slider when swap completes successfully
  useEffect(() => {
    console.log('[SwapScreen] Reset useEffect - loading:', loading, 'resultMsg:', resultMsg, 'solscanTxSig:', solscanTxSig);

    // Check for completion based on multiple indicators
    const isSwapComplete = !loading && (
      (resultMsg && (resultMsg.includes('successful') || resultMsg.includes('complete'))) ||
      solscanTxSig // If we have a transaction signature, the swap completed
    );

    if (isSwapComplete) {
      console.log('[SwapScreen] Swap detected as complete, triggering reset in 2 seconds');
      // Wait a moment for user to see the completion, then reset
      const timer = setTimeout(() => {
        console.log('[SwapScreen] Executing slider reset');
        setResetTrigger(prev => prev + 1);
      }, 2000); // Reset after 2 seconds

      return () => clearTimeout(timer);
    }
  }, [loading, resultMsg, solscanTxSig]);

  // Handle scroll boundaries - prevent scrolling beyond content limits
  const handleScroll = (event: any) => {
    const { contentOffset } = event.nativeEvent;

    // Calculate maximum scroll position (content height - scroll view height)
    const maxScrollY = Math.max(0, contentHeight - scrollViewHeight);

    // Prevent scrolling above the top
    if (contentOffset.y < topThreshold) {
      scrollViewRef.current?.scrollTo({
        y: topThreshold,
        animated: false,
      });
    }
    // Prevent scrolling beyond the bottom of content
    else if (contentOffset.y > maxScrollY) {
      scrollViewRef.current?.scrollTo({
        y: maxScrollY,
        animated: false,
      });
    }
  };

  // Handle content size change
  const handleContentSizeChange = (contentWidth: number, contentHeight: number) => {
    setContentHeight(contentHeight);
  };

  // Handle scroll view layout
  const handleScrollViewLayout = (event: any) => {
    const { height } = event.nativeEvent.layout;
    setScrollViewHeight(height);
  };

  // Handle paste from clipboard for transaction signatures
  const handlePasteFromClipboard = async () => {
    try {
      const text = await Clipboard.getString();
      if (text) {
        // You can handle this if needed
      }
    } catch (error) {
      console.error('Failed to paste from clipboard:', error);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1 }}
    >
      <>
        {Platform.OS === 'android' && <View style={androidStyles.statusBarPlaceholder} />}
        <SafeAreaView style={styles.container}>
          <StatusBar barStyle="light-content" />

          <AppHeader
            title={t('swap.title')}
            showBackButton={route.params?.showBackButton || false}
            showWalletCircle={!route.params?.showBackButton}
            onBackPress={handleBack}
            showDefaultRightIcons={false}
            style={Platform.OS === 'android' ? androidStyles.headerContainer : undefined}
          />

          <View style={styles.mainContainer}>
            {/* Scrollable Content Area */}
            <ScrollView
              ref={scrollViewRef}
              style={styles.scrollViewContainer}
              contentContainerStyle={styles.scrollableContent}
              onScroll={handleScroll}
              onContentSizeChange={handleContentSizeChange}
              onLayout={handleScrollViewLayout}
              scrollEventThrottle={16} // Smooth scroll handling
              showsVerticalScrollIndicator={false}
              bounces={false} // Disable bounce effect to prevent over-scrolling
              overScrollMode="never" // Android: prevent over-scroll glow
            >
              {/* Swap Container with Input and Output */}
              <View style={[styles.swapContainer, { marginHorizontal: -20 }]}>
                {/* Input Token (From) */}
                <View>
                  <TokenRow
                    token={inputToken}
                    balance={currentBalance}
                    isInput={true}
                    value={inputValue}
                    fiatValue={calculateUsdValue(inputValue, currentTokenPrice)}
                    onPress={() => {
                      // Only allow token selection if not already loading
                      if (pendingTokenOps.input || pendingTokenOps.output) return;
                      setSelectingWhichSide('input');
                      setShowPortfolioTokenModal(true);
                    }}
                    connected={connected}
                    isLoading={pendingTokenOps.input || !inputToken || currentBalance === null || currentTokenPrice === null}
                    hasInsufficientBalance={hasInsufficientBalance}
                  />
                </View>

                {/* Swap Button - Positioned to overlap both cards */}
                <TouchableOpacity
                  style={styles.swapIcon}
                  onPress={handleSwapTokens}
                >
                  <Icons.SwapIcon width={36} height={36} style={{ transform: [{ rotate: '90deg' }] }} />
                </TouchableOpacity>

                {/* Output Token (To) */}
                <View>
                  <TokenRow
                    token={outputToken}
                    balance={null}
                    isInput={false}
                    value={estimatedOutputAmount || '0'}
                    fiatValue={outputTokenUsdValue}
                    onPress={() => {
                      // Only allow token selection if not already loading
                      if (pendingTokenOps.input || pendingTokenOps.output) return;
                      setSelectingWhichSide('output');
                      setShowSelectTokenModal(true);
                    }}
                    isLoading={pendingTokenOps.output || !outputToken || (parseFloat(inputValue) > 0 && !estimatedOutputAmount)}
                    isCalculatingOutput={isCalculatingOutput}
                    showCooldown={isInCooldown}
                    onCooldownComplete={handleCooldownComplete}
                    hasInsufficientBalance={hasInsufficientBalance}
                  />
                </View>
              </View>

              {/* Enhanced Insufficient Balance Warning */}
              <View style={{ marginHorizontal: 20 }}>
                <InsufficientBalanceWarning
                  inputToken={inputToken}
                  currentBalance={currentBalance}
                  inputValue={inputValue}
                />
              </View>

              {/* Swap Details Dropdown */}
              <View style={{ marginHorizontal: 20 }}>
                <SwapDetailsDropdown
                  conversionRate={conversionRate}
                  solscanTxSig={solscanTxSig}
                  onViewTransaction={viewTransaction}
                  inputToken={inputToken}
                  outputToken={outputToken}
                  loading={loading}
                />

                {/* Status Messages */}
                <StatusDisplay
                  loading={loading}
                  resultMsg={resultMsg}
                  errorMsg={errorMsg}
                />
              </View>
            </ScrollView>

            {/* Fixed Swipe to Confirm Slider */}
            <SwipeToConfirmSlider
              onSwipeComplete={handleSwap}
              disabled={!isSwapButtonEnabled()}
              loading={loading}
              text={!connected ? t('swap.connectWalletToSwap') : 'Swipe to Swap'}
              completedText={t('swap.swapping')}
              resetTrigger={resetTrigger}
              style={{
                position: 'absolute',
                bottom: 280,
                left: 20,
                right: 20,
                marginBottom: 20,
              }}
            />

            {/* Fixed Enhanced Keypad */}
            <Keypad
              onKeyPress={handleKeyPress}
              currentBalance={currentBalance}
              connected={connected}
              inputToken={inputToken}
            />
          </View>

          {/* Token Selection Modal */}
          <SelectTokenModal
            visible={showSelectTokenModal}
            onClose={() => setShowSelectTokenModal(false)}
            onTokenSelected={handleTokenSelectionWrapper}
          />

          {/* Portfolio Token Selection Modal */}
          <SelectPortfolioTokenModal
            visible={showPortfolioTokenModal}
            onClose={() => setShowPortfolioTokenModal(false)}
            onTokenSelected={handleTokenSelectionWrapper}
            portfolioTokens={portfolio.tokens}
          />
        </SafeAreaView>
      </>
    </KeyboardAvoidingView>
  );
} 