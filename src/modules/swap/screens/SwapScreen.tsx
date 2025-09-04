import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  Clipboard,
  Linking,
  ScrollView,
  Image,
  Animated,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEmbeddedSolanaWallet } from '@privy-io/expo';
import { Connection, clusterApiUrl, Transaction, VersionedTransaction } from '@solana/web3.js';
import { useAnalytics } from '@/shared/services/analyticsService';
import { useTranslation } from 'react-i18next';
import COLORS from '@/assets/colors';
import { Ionicons } from '@expo/vector-icons';

import { styles } from './SwapScreen.styles';
import SelectTokenModal from '../components/SelectTokenModal';
import SelectPortfolioTokenModal from '../components/SelectPortfolioTokenModal';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';
import { AppHeader } from '@/core/shared-ui';
import Icons from '@/assets/svgs';
import { HELIUS_STAKED_URL, CLUSTER } from '@env';
import { ENDPOINTS } from '@/shared/config/constants';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';
import { TokenInfo } from '@/modules/data-module';
import { swapBalanceService } from '@/shared/services/swapBalanceService';

// Import our new components and hook
import {
  TokenRow,
  Keypad,
  androidStyles,
  SwapDetailsDrawer,
  AnimatedNumber,
  formatDisplayNumber
} from '@/modules/swap/components/SwapComponents';
import { SwipeToConfirmSlider } from '@/modules/swap/components/SwipeToConfirmSlider';
import { useSwapLogic, SwapRouteParams } from '@/modules/swap/hooks/useSwapLogic';

// Define types for navigation and route
type SwapScreenRouteProp = RouteProp<RootStackParamList, 'SwapScreen'>;
type SwapScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'SwapScreen'>;



export default function SwapScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<SwapScreenNavigationProp>();
  const route = useRoute<SwapScreenRouteProp>();
  const { publicKey: userPublicKey, connected, signTransaction } = useWallet();
  const analytics = useAnalytics();

  // Use Privy's embedded Solana wallet for signing
  const { wallets } = useEmbeddedSolanaWallet();

  // Get portfolio tokens from Redux state for the SelectPortfolioTokenModal
  const portfolioState = useAppSelector((state) => state.portfolio);
  const portfolio = portfolioState.birdeyeData;

  // Add balance refresh hook
  const { refreshAllData } = useBalanceRefresh();

  // Create connection for signTransaction
  const connection = new Connection(
    HELIUS_STAKED_URL || ENDPOINTS.helius || clusterApiUrl(CLUSTER as any),
    'confirmed'
  );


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

  // Track screen view when component mounts - debounced to prevent spam
  const hasTrackedMount = useRef(false);
  useEffect(() => {
    if (!hasTrackedMount.current) {
      analytics.trackSwapScreenOpened({
        user_wallet: userPublicKey?.toBase58(),
        screen_name: 'SwapScreen',
      });
      hasTrackedMount.current = true;
    }
  }, [analytics, userPublicKey]);

  // State for slider reset trigger
  const [resetTrigger, setResetTrigger] = useState(0);

  // Separate state for portfolio token modal
  const [showPortfolioTokenModal, setShowPortfolioTokenModal] = useState(false);

  // State for swap details drawer
  const [showSwapDetailsDrawer, setShowSwapDetailsDrawer] = useState(false);

  // Animation for insufficient balance warning
  const insufficientBalanceAnimation = useRef(new Animated.Value(0)).current;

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
    setInputValue,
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
  } = useSwapLogic(
    routeParams as SwapRouteParams,
    userPublicKey,
    connected,
    signTransaction,
    navigation,
    analytics,
    portfolio, // Pass portfolio data for token balances
    useCallback(async (signature: string, inputToken: TokenInfo, outputToken: TokenInfo, inputAmount: string, outputAmount: string) => {
      console.log('[SwapScreen] Swap successful, triggering balance refresh', {
        signature,
        inputToken: inputToken.symbol,
        outputToken: outputToken.symbol,
        inputAmount,
        outputAmount
      });

      // ✅ IMMEDIATE CACHE UPDATE: Update balance cache with estimated new balances
      try {
        const inputAmountNum = parseFloat(inputAmount);
        const outputAmountNum = parseFloat(outputAmount) / Math.pow(10, outputToken.decimals);
        
        // Get current balances and update them
        const currentInputBalance = swapBalanceService.getTokenBalance(inputToken) || 0;
        const currentOutputBalance = swapBalanceService.getTokenBalance(outputToken) || 0;
        
        const newInputBalance = Math.max(0, currentInputBalance - inputAmountNum);
        const newOutputBalance = currentOutputBalance + outputAmountNum;
        
        // Update cache immediately
        swapBalanceService.updateTokenBalance(inputToken, newInputBalance);
        swapBalanceService.updateTokenBalance(outputToken, newOutputBalance);
        
        console.log('[SwapScreen] ⚡ Updated balance cache immediately:', {
          inputToken: inputToken.symbol,
          inputBalance: `${currentInputBalance} → ${newInputBalance}`,
          outputToken: outputToken.symbol,  
          outputBalance: `${currentOutputBalance} → ${newOutputBalance}`
        });
      } catch (cacheError) {
        console.error('[SwapScreen] Error updating balance cache:', cacheError);
      }

      // Wait a moment for the transaction to be processed on-chain
      setTimeout(async () => {
        try {
          console.log('[SwapScreen] Refreshing balances after successful swap');
          await refreshAllData();
          console.log('[SwapScreen] Balance refresh completed');
        } catch (error) {
          console.error('[SwapScreen] Error refreshing balances after swap:', error);
        }
      }, 2000); // Wait 2 seconds for transaction to be processed
    }, [refreshAllData])
  );

  // Fallback tokens for automatic switching
  const SOL_TOKEN = {
    address: 'So11111111111111111111111111111111111111112',
    symbol: 'SOL',
    name: 'Solana',
    logoURI: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
    decimals: 9,
  };

  const USDC_TOKEN = {
    address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    symbol: 'USDC',
    name: 'USD Coin',
    logoURI: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/logo.png',
    decimals: 6,
  };

  // Function to get the best fallback token
  const getFallbackToken = useCallback((selectedToken: any, currentInputToken: any, currentOutputToken: any) => {
    // If the selected token is SOL, fallback to USDC
    if (selectedToken.address === SOL_TOKEN.address) {
      return USDC_TOKEN;
    }
    
    // If the selected token is USDC, fallback to SOL
    if (selectedToken.address === USDC_TOKEN.address) {
      return SOL_TOKEN;
    }
    
    // For any other token, prefer SOL first, then USDC
    if (currentInputToken?.address !== SOL_TOKEN.address && currentOutputToken?.address !== SOL_TOKEN.address) {
      return SOL_TOKEN;
    }
    
    return USDC_TOKEN;
  }, []);

  // Wrapper function to handle token selection from both modals
  const handleTokenSelectionWrapper = useCallback((token: any) => {
    // Close both modals
    setShowPortfolioTokenModal(false);
    setShowSelectTokenModal(false);

    // Check if the selected token is the same as the other field
    const isSelectingInput = selectingWhichSide === 'input';
    const otherToken = isSelectingInput ? outputToken : inputToken;

    console.log('[SwapScreen] Token selection validation:', {
      selectingSide: selectingWhichSide,
      selectedToken: token.symbol,
      otherToken: otherToken?.symbol,
      selectedAddress: token.address,
      otherAddress: otherToken?.address,
      isSameToken: otherToken && token.address === otherToken.address
    });

    if (otherToken && token.address === otherToken.address) {
      // Automatically switch the other token to a fallback instead of showing error
      const fallbackToken = getFallbackToken(token, inputToken, outputToken);
      
      console.log('[SwapScreen] Same token detected, automatically switching other token to:', fallbackToken.symbol);
      
      // First, set the selected token
      handleTokenSelected(token);
      
      // Then, switch the other token to fallback after a small delay to ensure state updates
      setTimeout(() => {
        // Switch to the opposite side and select the fallback token
        const originalSide = selectingWhichSide;
        const oppositeSide = isSelectingInput ? 'output' : 'input';
        
        // Temporarily switch to the opposite side
        setSelectingWhichSide(oppositeSide);
        
        // Select the fallback token on the opposite side  
        setTimeout(() => {
          handleTokenSelected(fallbackToken);
          
          // Restore the original selecting side
          setTimeout(() => {
            setSelectingWhichSide(originalSide);
          }, 50);
        }, 50);
      }, 100);

      return;
    }

    console.log('[SwapScreen] Token selection validated, proceeding with selection');
    // Call the original handler if validation passes
    handleTokenSelected(token);
  }, [handleTokenSelected, setShowSelectTokenModal, setSelectingWhichSide, selectingWhichSide, inputToken, outputToken, getFallbackToken]);

  // Reset slider when swap completes successfully
  useEffect(() => {
    console.log('[SwapScreen] Reset useEffect - loading:', loading, 'resultMsg:', resultMsg, 'solscanTxSig:', solscanTxSig);

    // Check for completion based on multiple indicators
    const isSwapComplete = !loading && (
      (resultMsg && (resultMsg.includes('successful') || resultMsg.includes('complete'))) ||
      solscanTxSig // If we have a transaction signature, the swap completed
    );

    if (isSwapComplete) {
      console.log('[SwapScreen] Swap detected as complete, triggering slider reset in 2 seconds');
      // Wait a moment for user to see the completion, then reset slider
      const timer = setTimeout(() => {
        console.log('[SwapScreen] Executing slider reset');
        setResetTrigger(prev => prev + 1);
        // Note: Input field is automatically reset in useSwapLogic when swap succeeds
      }, 2000); // Reset after 2 seconds

      return () => clearTimeout(timer);
    }
  }, [loading, resultMsg, solscanTxSig]);

  // Fallback balance refresh mechanism - triggers when swap completes successfully
  useEffect(() => {
    // Check for successful swap completion
    const isSwapSuccessful = !loading && (
      (resultMsg && (resultMsg.includes('successful') || resultMsg.includes('complete'))) ||
      solscanTxSig
    );

    if (isSwapSuccessful) {
      console.log('[SwapScreen] Fallback: Swap successful detected, triggering balance refresh');

      // Wait a moment for the transaction to be processed on-chain
      const timer = setTimeout(async () => {
        try {
          console.log('[SwapScreen] Fallback: Refreshing balances after successful swap');
          await refreshAllData();
          console.log('[SwapScreen] Fallback: Balance refresh completed');
        } catch (error) {
          console.error('[SwapScreen] Fallback: Error refreshing balances after swap:', error);
        }
      }, 3000); // Wait 3 seconds for transaction to be processed

      return () => clearTimeout(timer);
    }
  }, [loading, resultMsg, solscanTxSig, refreshAllData]);

  // Animate insufficient balance warning
  useEffect(() => {
    Animated.timing(insufficientBalanceAnimation, {
      toValue: hasInsufficientBalance ? 1 : 0,
      duration: 300,
      useNativeDriver: false, // We're animating opacity and potentially height
    }).start();
  }, [hasInsufficientBalance, insufficientBalanceAnimation]);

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

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{flex: 1}}>
      <>
        {Platform.OS === 'android' && (
          <View style={androidStyles.statusBarPlaceholder} />
        )}
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
          <StatusBar barStyle="light-content" />

          <AppHeader
            title={t('swap.title')}
            showBackButton={route.params?.showBackButton || false}
            showWalletCircle={!route.params?.showBackButton}
            onBackPress={handleBack}
            showDefaultRightIcons={false}
            style={
              Platform.OS === 'android'
                ? androidStyles.headerContainer
                : undefined
            }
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
              {/* Restructured Swap Container */}
              <View style={[styles.swapContainer, {marginHorizontal: -20}]}>
                {/* Combined Input Token and Amount Block */}
                <View style={styles.combinedInputBlock}>
                  {/* Token Selector Section */}
                  <TouchableOpacity
                    style={styles.tokenSelectorSection}
                    onPress={() => {
                      // Only allow token selection if not already loading
                      if (pendingTokenOps.input || pendingTokenOps.output)
                        return;
                      setSelectingWhichSide('input');
                      setShowPortfolioTokenModal(true);
                    }}>
                    {inputToken?.logoURI ? (
                      <Image
                        source={{uri: inputToken.logoURI}}
                        style={styles.tokenIcon}
                      />
                    ) : (
                      <View
                        style={[
                          styles.tokenIcon,
                          {
                            backgroundColor: COLORS.lighterBackground,
                            justifyContent: 'center',
                            alignItems: 'center',
                          },
                        ]}>
                        <Text
                          style={{
                            color: COLORS.white,
                            fontWeight: 'bold',
                            fontSize: 10,
                          }}>
                          {inputToken?.symbol?.charAt(0) || '?'}
                        </Text>
                      </View>
                    )}
                    <View style={styles.tokenInfo}>
                      <View style={styles.tokenSymbolRow}>
                        <Text
                          style={styles.tokenSymbol}
                          numberOfLines={1}
                          ellipsizeMode="tail">
                          {inputToken?.symbol || t('common.select')}
                        </Text>
                        <Ionicons
                          name="chevron-down"
                          size={16}
                          color={COLORS.greyMid}
                        />
                      </View>
                      <Text
                        style={styles.tokenBalance}
                        numberOfLines={1}
                        ellipsizeMode="tail">
                        {currentBalance !== null && inputToken
                          ? `${formatDisplayNumber(currentBalance)} ${inputToken.symbol}`
                          : t('swap.loading')}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {/* Centered Amount Input Section */}
                  <View style={styles.insideAmountShowingSection}>
                    <AnimatedNumber
                      value={`${inputValue || '0'}`}
                      style={[
                        styles.insideAmountValue,
                        hasInsufficientBalance && {color: COLORS.errorRed},
                      ]}
                      animationDuration={500}
                    />
                    <AnimatedNumber
                      value={calculateUsdValue(inputValue, currentTokenPrice)}
                      style={[
                        styles.insideAmountFiat,
                        hasInsufficientBalance && {
                          color: COLORS.errorRed + '80',
                        },
                      ]}
                      animationDuration={500}
                    />

                    {/* Subtle Insufficient Balance Warning */}
                    <Animated.View
                      style={[
                        styles.subtleInsufficientWarning,
                        {
                          opacity: insufficientBalanceAnimation,
                          maxHeight: insufficientBalanceAnimation.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0, 30], // Reduced height
                          }),
                          marginTop: insufficientBalanceAnimation.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0, 4], // Reduced margin
                          }),
                        },
                      ]}>
                      <Ionicons
                        name="warning-outline"
                        size={12}
                        color={COLORS.errorRed}
                      />
                      <Text style={styles.subtleInsufficientText}>
                        Insufficient Funds
                      </Text>
                    </Animated.View>
                  </View>
                </View>

                {/* Swap Button - Positioned between blocks */}
                <TouchableOpacity
                  style={styles.swapIcon}
                  onPress={handleSwapTokens}>
                  <Icons.SwapIcon
                    width={28}
                    height={28}
                  />
                </TouchableOpacity>

                {/* Output Token Block - Enhanced TokenRow with rate section */}
                <View>
                  <TokenRow
                    token={outputToken}
                    balance={null}
                    isInput={false}
                    value={estimatedOutputAmount || '0'}
                    fiatValue={outputTokenUsdValue}
                    onPress={() => {
                      // Only allow token selection if not already loading
                      if (pendingTokenOps.input || pendingTokenOps.output)
                        return;
                      setSelectingWhichSide('output');
                      setShowSelectTokenModal(true);
                    }}
                    isLoading={
                      !outputToken
                    }
                    isCalculatingOutput={
                      isCalculatingOutput || 
                      pendingTokenOps.output ||
                      (parseFloat(inputValue) > 0 && !estimatedOutputAmount)
                    }
                    showCooldown={isInCooldown}
                    onCooldownComplete={handleCooldownComplete}
                    hasInsufficientBalance={hasInsufficientBalance}
                    showRateSection={true}
                    conversionRate={conversionRate}
                    onRatePress={() => setShowSwapDetailsDrawer(true)}
                  />
                </View>
              </View>
            </ScrollView>

            {/* Fixed Swipe to Confirm Slider */}
            <SwipeToConfirmSlider
              onSwipeComplete={handleSwap}
              disabled={!isSwapButtonEnabled()}
              loading={loading}
              text={
                !connected ? t('swap.connectWalletToSwap') : 'Swipe to Swap'
              }
              completedText={t('swap.swapping')}
              resetTrigger={resetTrigger}
              resultMsg={resultMsg}
              errorMsg={errorMsg}
              style={[
                styles.swipeSliderContainer,
                {
                  position: 'absolute',
                  left: 20,
                  right: 20,
                },
              ]}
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
            disabledToken={
              selectingWhichSide === 'output' ? inputToken : outputToken
            }
          />

          {/* Portfolio Token Selection Modal */}
          <SelectPortfolioTokenModal
            visible={showPortfolioTokenModal}
            onClose={() => setShowPortfolioTokenModal(false)}
            onTokenSelected={handleTokenSelectionWrapper}
            disabledToken={
              selectingWhichSide === 'output' ? inputToken : outputToken
            }
          />

          {/* Swap Details Drawer */}
          <SwapDetailsDrawer
            visible={showSwapDetailsDrawer}
            onClose={() => setShowSwapDetailsDrawer(false)}
            conversionRate={conversionRate}
            solscanTxSig={solscanTxSig}
            onViewTransaction={viewTransaction}
            inputToken={inputToken}
            outputToken={outputToken}
          />
        </SafeAreaView>
      </>
    </KeyboardAvoidingView>
  );
} 