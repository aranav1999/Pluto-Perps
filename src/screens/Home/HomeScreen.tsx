import React, { useCallback, useState, useEffect, useRef } from 'react';
import { SafeAreaView, View, Text, ScrollView, RefreshControl, Animated, Alert, Dimensions } from 'react-native';
import { useNavigation, CommonActions } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import LottieView from 'lottie-react-native';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '@/core/shared-ui';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import TransferBalanceButton from '@/core/profile/components/transfer-balance-button/transferBalanceButton';
import QRCodeModal from '@/components/QRCodeModal';
import COLORS from '@/assets/colors';
import { styles } from './HomeScreen.styles';
import { ManageTokensDrawer } from './ManageTokensDrawer';
import TokenDetailsSheet from '@/core/shared-ui/TrendingTokenDetails/TokenDetailsSheet';
import SelectPortfolioTokenModal from '@/modules/swap/components/SelectPortfolioTokenModal';
import { useFundSolanaWallet } from '@privy-io/expo';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';
import { fetchAllPortfolioData, toggleAndSaveTokenVisibility, setPerpBalance, setPerpBalanceLoading } from '@/shared/state/portfolio/reducer';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';
import dogWakingAnimation from '@/assets/animation/dog-waking.json';
import { SwipeableTokenItem } from './SwipeableTokenItem';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { BackgroundEffects, Holdings, HeaderActions, BalanceSection } from './components';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

type HomeScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'HomeScreen'>;

export default function HomeScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigation = useNavigation<HomeScreenNavigationProp>();
  const walletAddress = useAppSelector((state) => state.auth.address);

  // State for manage tokens drawer
  const [isManageTokensVisible, setIsManageTokensVisible] = useState(false);

  // State for Send and Receive modals
  const [isSendModalVisible, setIsSendModalVisible] = useState(false);
  const [isReceiveModalVisible, setIsReceiveModalVisible] = useState(false);

  // New state for the token selection flow
  const [isTokenSelectionVisible, setIsTokenSelectionVisible] = useState(false);
  const [preselectedToken, setPreselectedToken] = useState<any>(null);

  // Ref to track pending operations and prevent race conditions
  const pendingOperationRef = useRef<NodeJS.Timeout | null>(null);

  // State for token details sheet
  const [selectedToken, setSelectedToken] = useState<any>(null);
  const [isTokenDetailsVisible, setIsTokenDetailsVisible] = useState(false);

  // State for holdings section tabs
  const [activeHoldingsTab, setActiveHoldingsTab] = useState<'holdings' | 'perps'>('holdings');

  // Drift-related state
  const [driftAvailableCollateral, setDriftAvailableCollateral] = useState<number>(0);
  const [driftUtilizedCollateral, setDriftUtilizedCollateral] = useState<number>(0);
  const [driftUnrealizedProfit, setDriftUnrealizedProfit] = useState<number>(0);
  const [isDriftLoading, setIsDriftLoading] = useState(true);
  const [hasDriftUserAccount, setHasDriftUserAccount] = useState(false);

  // Animation values for smooth transition
  const dogAnimationOpacity = useRef(new Animated.Value(1)).current;
  const netWorthOpacity = useRef(new Animated.Value(0)).current;
  const netWorthScale = useRef(new Animated.Value(0.8)).current;

  // Use the auth hook to get the logout function
  const { logout } = useAuth();

  // Privy Solana funding hook
  const { fundWallet } = useFundSolanaWallet();

  // Drift hook
  const { driftService, isInitializing: isDriftInitializing } = useDrift();

  // Get portfolio data from Redux state with memoized selectors
  const portfolioState = useAppSelector((state) => state.portfolio);
  const {
    heliusData,
    birdeyeData,
    hiddenTokens,
    heliusLoading,
    birdeyeLoading,
    heliusError,
    birdeyeError,
    totalPortfolioValue,
    solBalance,
    solPrice,
    perpBalance,
    perpBalanceLoading,
    hasPerpUserAccount,
    isInitialized
  } = portfolioState;

  // Memoized portfolio values to prevent unnecessary re-renders
  const stablePortfolioData = React.useMemo(() => ({
    totalValue: totalPortfolioValue, // Always use computed total that includes perp balance
    solBalance,
    solPrice,
    tokens: birdeyeData.tokens || []
  }), [totalPortfolioValue, birdeyeData.tokens, solBalance, solPrice]);

  // Filter visible tokens based on hiddenTokens - memoize to prevent re-renders with stable keys
  const visibleBirdeyeTokens = React.useMemo(() => {
    const tokens = stablePortfolioData.tokens?.filter(
      (token: any) => token && typeof token === 'object' && !hiddenTokens.includes(token.address)
    ) || [];

    // Add stable keys to prevent re-renders
    return tokens.map((token: any, index: number) => ({
      ...token,
      _stableKey: `${token.address}_${index}`,
      _stablePrice: token.priceInUSD,
      _stableBalance: token.balance
    }));
  }, [stablePortfolioData.tokens, hiddenTokens]);

  // Stable reference for portfolio tokens count to prevent unnecessary effects
  const portfolioTokensCount = stablePortfolioData.tokens?.length || 0;

  // Animation values for smooth entrance of holdings section
  const holdingsSectionOpacity = useRef(new Animated.Value(0)).current;
  const holdingsSectionTranslateY = useRef(new Animated.Value(30)).current;

  // Loading state - show loading if either API is loading and we don't have initialized data
  const loading = (heliusLoading || birdeyeLoading || perpBalanceLoading) && !isInitialized;

  // Error state - show error only if both APIs failed
  const error = heliusError && birdeyeError;

  // Calculate SOL value
  const solValue = solBalance * solPrice;

  // Calculate spot wallet value (SOL + tokens from birdeye, excluding perp)
  const spotWalletValue = React.useMemo(() => {
    // Exclude SOL from token values to avoid double-counting since Birdeye includes SOL as a token
    const tokenValue = birdeyeData.tokens?.reduce((total, token) => {
      // Skip SOL token to avoid double-counting
      if (token.symbol === 'SOL' || token.address === 'So11111111111111111111111111111111111111112') {
        return total;
      }
      return total + (token.balanceInUSD || 0);
    }, 0) || 0;
    return solValue + tokenValue;
  }, [solValue, birdeyeData.tokens]);

  // Use memoized stable portfolio data
  const displayTotalValue = stablePortfolioData.totalValue;

  // Animation value for 3D transform effect
  const screenAnimation = useRef(new Animated.Value(0)).current;

  // Animate screen when drawer opens/closes
  useEffect(() => {
    const shouldAnimate = isManageTokensVisible || isTokenDetailsVisible || isSendModalVisible || isReceiveModalVisible;
    Animated.spring(screenAnimation, {
      toValue: shouldAnimate ? 1 : 0,
      useNativeDriver: true,
      tension: 50,
      friction: 8,
    }).start();
  }, [isManageTokensVisible, isTokenDetailsVisible, isSendModalVisible, isReceiveModalVisible, screenAnimation]);

  // Transform styles for 3D effect
  const screenTransformStyle = {
    transform: [
      {
        scale: screenAnimation.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 0.95],
        }),
      },
      {
        translateY: screenAnimation.interpolate({
          inputRange: [0, 1],
          outputRange: [0, -20],
        }),
      },
    ],
    borderRadius: screenAnimation.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 16],
    }),
  };

  // Pull to refresh handler
  const onRefresh = useCallback(() => {
    if (walletAddress) {
      dispatch(fetchAllPortfolioData(walletAddress));
    }
  }, [dispatch, walletAddress]);

  // Auto-fetch portfolio data on component mount and wallet change - memoized dispatch
  const fetchPortfolioData = React.useCallback(() => {
    if (walletAddress && !isInitialized) {
      console.log('🚀 Auto-fetching portfolio data for wallet:', walletAddress);
      dispatch(fetchAllPortfolioData(walletAddress));
    }
  }, [dispatch, walletAddress, isInitialized]);

  useEffect(() => {
    fetchPortfolioData();
  }, [fetchPortfolioData]);

  // Load drift data effect - prioritize prefetched data
  useEffect(() => {
    const loadDriftData = async () => {
      // PRIORITY 1: If Redux already has the perp balance, don't reload
      if (perpBalance !== undefined && hasPerpUserAccount !== undefined && !perpBalanceLoading) {
        console.log('✅ HomeScreen: Using existing Redux perp balance:', perpBalance);
        setDriftAvailableCollateral(0); // We'll set these to 0 for now since prefetch doesn't include them
        setDriftUtilizedCollateral(0);
        setDriftUnrealizedProfit(0);
        setHasDriftUserAccount(hasPerpUserAccount);
        setIsDriftLoading(false);
        return;
      }

      // PRIORITY 2: Check for prefetched data
      const prefetchedData = dataPrefetchService.getPrefetchedData();
      if (prefetchedData.isReady && prefetchedData.driftBalance !== undefined && prefetchedData.hasUserAccount !== undefined) {
        console.log('✅ HomeScreen: Using prefetched Drift balance:', prefetchedData.driftBalance);
        dispatch(setPerpBalance({
          balance: prefetchedData.driftBalance,
          hasUserAccount: prefetchedData.hasUserAccount
        }));
        dispatch(setPerpBalanceLoading(false));

        // Set local state
        setDriftAvailableCollateral(prefetchedData.driftBalance); // Use balance as available collateral for now
        setDriftUtilizedCollateral(0);
        setDriftUnrealizedProfit(0);
        setHasDriftUserAccount(prefetchedData.hasUserAccount);
        setIsDriftLoading(false);

        // Refresh in background if we have drift service
        if (driftService && !isDriftInitializing) {
          console.log('🔄 HomeScreen: Refreshing Drift data in background');
          loadFreshDriftData();
        }
        return;
      }

      // PRIORITY 3: Load fresh data if nothing else is available
      if (isDriftInitializing) {
        dispatch(setPerpBalanceLoading(true));
        setIsDriftLoading(true);
        return;
      }

      if (!driftService) {
        dispatch(setPerpBalanceLoading(false));
        dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
        setDriftAvailableCollateral(0);
        setDriftUtilizedCollateral(0);
        setDriftUnrealizedProfit(0);
        setHasDriftUserAccount(false);
        setIsDriftLoading(false);
        return;
      }

      console.log('⚠️ HomeScreen: No prefetched data, loading fresh Drift data');
      await loadFreshDriftData();
    };

    const loadFreshDriftData = async () => {
      if (!driftService || isDriftInitializing) return;

      try {
        dispatch(setPerpBalanceLoading(true));
        setIsDriftLoading(true);

        // Check if user account exists
        const userExists = await driftService.hasUserAccount();

        if (userExists) {
          // Get financial data from drift
          const [
            totalCollateral,
            freeCollateral,
            marginRequirement,
            unrealizedPnl,
            unrealizedFundingPnl
          ] = await Promise.all([
            driftService.getTotalCollateral(),
            driftService.getFreeCollateral(),
            driftService.getMarginRequirement(),
            driftService.getUnrealizedPerpPnl(),
            driftService.getUnrealizedFundingPnl()
          ]);

          // Convert from BN to number (assuming USDC with 6 decimals)
          const totalCollateralUsd = totalCollateral.toNumber() / 1e6;
          const freeCollateralUsd = freeCollateral.toNumber() / 1e6;
          const marginRequirementUsd = marginRequirement.toNumber() / 1e6;
          const unrealizedPnlUsd = unrealizedPnl.toNumber() / 1e6;
          const unrealizedFundingPnlUsd = unrealizedFundingPnl.toNumber() / 1e6;

          // Use total collateral as the perp balance
          dispatch(setPerpBalance({ balance: totalCollateralUsd, hasUserAccount: true }));

          setDriftAvailableCollateral(freeCollateralUsd);
          setDriftUtilizedCollateral(marginRequirementUsd);
          setDriftUnrealizedProfit(unrealizedPnlUsd + unrealizedFundingPnlUsd);
          setHasDriftUserAccount(true);
        } else {
          dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
          setDriftAvailableCollateral(0);
          setDriftUtilizedCollateral(0);
          setDriftUnrealizedProfit(0);
          setHasDriftUserAccount(false);
        }
      } catch (error) {
        console.error('Error loading drift data:', error);
        dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
        setDriftAvailableCollateral(0);
        setDriftUtilizedCollateral(0);
        setDriftUnrealizedProfit(0);
        setHasDriftUserAccount(false);
      } finally {
        dispatch(setPerpBalanceLoading(false));
        setIsDriftLoading(false);
      }
    };

    loadDriftData();
  }, [driftService, isDriftInitializing, dispatch, perpBalance, hasPerpUserAccount, perpBalanceLoading]);

  // Smooth transition animation when loading state changes
  useEffect(() => {
    if (loading) {
      // Show dog animation, hide net worth and holdings
      Animated.parallel([
        Animated.timing(dogAnimationOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(netWorthOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(netWorthScale, {
          toValue: 0.8,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(holdingsSectionOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      // Hide dog animation, show net worth with smooth entrance
      Animated.sequence([
        Animated.timing(dogAnimationOpacity, {
          toValue: 0,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.delay(100),
        Animated.parallel([
          Animated.timing(netWorthOpacity, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.spring(netWorthScale, {
            toValue: 1,
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    }
  }, [loading, dogAnimationOpacity, netWorthOpacity, netWorthScale, holdingsSectionOpacity]);

  // Smooth entrance animation for holdings section when tokens are available
  useEffect(() => {
    if (portfolioTokensCount > 0 && !loading) {
      const timer = setTimeout(() => {
        Animated.parallel([
          Animated.timing(holdingsSectionOpacity, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.spring(holdingsSectionTranslateY, {
            toValue: 0,
            tension: 40,
            friction: 8,
            useNativeDriver: true,
          }),
        ]).start();
      }, 300); // Delay after net worth appears

      return () => clearTimeout(timer);
    }
  }, [portfolioTokensCount, loading, holdingsSectionOpacity, holdingsSectionTranslateY]);

  // Toggle token visibility using Redux
  const handleToggleToken = useCallback((tokenAddress: string) => {
    dispatch(toggleAndSaveTokenVisibility(tokenAddress));
  }, [dispatch]);

  // Handle logout
  const handleLogout = () => {
    logout();
  };

  // Handle Send button press - now opens token selection first
  const handleSendPress = () => {
    setIsTokenSelectionVisible(true);
  };

  // Handle token selection for send flow
  const handleSendTokenSelected = useCallback((token: any) => {
    console.log('🔄 Token selected for send:', token.symbol);

    // Clear any pending operations
    if (pendingOperationRef.current) {
      clearTimeout(pendingOperationRef.current);
    }

    setPreselectedToken(token);
    setIsTokenSelectionVisible(false);
    // Open transfer modal directly without setTimeout to avoid race conditions
    setIsSendModalVisible(true);
  }, []);

  // Handle close token selection modal
  const handleCloseTokenSelection = useCallback(() => {
    // Clear any pending operations
    if (pendingOperationRef.current) {
      clearTimeout(pendingOperationRef.current);
    }
    setIsTokenSelectionVisible(false);
    // Don't clear preselected token here - let it be cleared when transfer modal closes
  }, []);

  // Handle Receive button press
  const handleReceivePress = () => {
    setIsReceiveModalVisible(true);
  };

  // Handle deposit - directly open Privy's funding UI
  const handleDeposit = useCallback(async () => {
    if (!walletAddress) {
      Alert.alert('Error', 'No wallet address available');
      return;
    }

    try {
      console.log('Opening Privy funding UI for wallet:', walletAddress);

      await fundWallet({
        address: walletAddress,
        amount: '0.1', // Default amount, user can change in Privy's UI
      });

      console.log('Funding flow completed');
    } catch (error: any) {
      console.error('Funding error:', error);
      // Don't show alert for user cancellation
      if (!error.message?.includes('cancelled') && !error.message?.includes('canceled')) {
        Alert.alert(
          'Funding Error',
          error.message || 'Failed to open funding flow. Please try again.',
        );
      }
    }
  }, [walletAddress, fundWallet]);

  // Handle token press - open token details sheet - optimized with stable references
  const handleTokenPress = useCallback((token: any) => {
    console.log('Token pressed:', token.symbol, token);
    console.log('Token change24hPercent:', token.change24hPercent);

    // Special handling for SOL
    let tokenForDetails;
    if (token.symbol === 'SOL' ||
      token.address === 'So11111111111111111111111111111111111111112' ||
      token.address === 'So11111111111111111111111111111111111111111') {

      // Always use the standard SOL address
      tokenForDetails = {
        address: 'So11111111111111111111111111111111111111112',
        name: 'Solana',
        symbol: 'SOL',
        logoURI: token.logoURI || 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
        price: token.priceInUSD || solPrice || 0,
        priceChange24h: token.change24hPercent
      };

      console.log('SOL token details:', tokenForDetails);
    } else {
      // Convert token to the format expected by TokenDetailsSheet
      tokenForDetails = {
        address: token.address,
        name: token.name || token.symbol,
        symbol: token.symbol,
        logoURI: token.logoURI,
        price: token.priceInUSD || 0,
        priceChange24h: token.change24hPercent
      };
    }

    console.log('Token for details (mapped):', tokenForDetails);
    setSelectedToken(tokenForDetails);
    setIsTokenDetailsVisible(true);
  }, [solPrice]);

  // Handle close token details
  const handleCloseTokenDetails = useCallback(() => {
    setIsTokenDetailsVisible(false);
    // Clear selected token after animation completes
    setTimeout(() => {
      setSelectedToken(null);
    }, 300);
  }, []);

  // Helper functions for perps data
  const formatUsd = (value: number): string => {
    return `$${Math.abs(value).toFixed(2)}`;
  };

  const getProfitColor = (value: number): string => {
    if (value > 0) return '#34C759';
    if (value < 0) return '#FF3B30';
    return COLORS.greyMid;
  };

  const getProfitPrefix = (value: number): string => {
    if (value > 0) return '+';
    if (value < 0) return '-';
    return '';
  };

  const handleDriftDeposit = () => {
    // Navigate to MainTabs and then to Perps tab with openDeposit parameter
    console.log('Navigating to Perps tab with deposit modal...');

    try {
      // Navigate to MainTabs with Perps as the target screen and openDeposit parameter
      navigation.dispatch(
        CommonActions.navigate({
          name: 'MainTabs',
          params: {
            screen: 'Perps',
            params: {
              openDeposit: true,
            },
          },
        })
      );
    } catch (error) {
      console.error('Navigation error:', error);
      Alert.alert(
        'Navigate to Perps',
        'Please tap the Perps tab (♾️) at the bottom to access the deposit screen.',
        [{ text: 'OK' }]
      );
    }
  };

  const handleTransferToSpot = () => {
    // Navigate to MainTabs and then to Perps tab with openWithdraw parameter
    console.log('Navigating to Perps tab with withdraw modal...');

    try {
      // Navigate to MainTabs with Perps as the target screen and openWithdraw parameter
      navigation.dispatch(
        CommonActions.navigate({
          name: 'MainTabs',
          params: {
            screen: 'Perps',
            params: {
              openWithdraw: true,
            },
          },
        })
      );
    } catch (error) {
      console.error('Navigation error:', error);
      Alert.alert(
        'Navigate to Perps',
        'Please tap the Perps tab (♾️) at the bottom to access the withdraw screen.',
        [{ text: 'OK' }]
      );
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.background }}>
      <Animated.View style={[{ flex: 1, overflow: 'hidden' }, screenTransformStyle]}>
        <SafeAreaView style={styles.container}>
          <BackgroundEffects />

          <AppHeader
            showBackButton={false}
            showWalletCircle={true}
            showDefaultRightIcons={false}
          />

          <ScrollView
            style={styles.content}
            contentContainerStyle={styles.scrollContainer}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={onRefresh}
                tintColor={COLORS.white}
                colors={[COLORS.brandPrimary]}
              />
            }
          >
            {/* Net Worth Section */}
            <View style={styles.netWorthSection}>
              <Text style={styles.netWorthLabel}>{t('home.netWorth')}</Text>

              {/* Container for smooth transition between dog animation and net worth value */}
              <View style={{ height: 70, justifyContent: 'center', alignItems: 'center', marginVertical: 8 }}>
                {/* Dog Animation - shows during loading */}
                <Animated.View
                  style={{
                    position: 'absolute',
                    opacity: dogAnimationOpacity,
                  }}
                  pointerEvents={loading ? 'auto' : 'none'}
                >
                  <LottieView
                    source={dogWakingAnimation}
                    autoPlay={loading}
                    loop={loading}
                    style={{ width: 100, height: 100 }}
                  />
                </Animated.View>

                {/* Net Worth Value - shows after loading */}
                <Animated.View
                  style={{
                    position: 'absolute',
                    opacity: netWorthOpacity,
                    transform: [{ scale: netWorthScale }],
                  }}
                  pointerEvents={!loading ? 'auto' : 'none'}
                >
                  <Text style={styles.netWorthValue}>
                    ${displayTotalValue.toFixed(2)}
                  </Text>
                </Animated.View>
              </View>
            </View>

            {/* Send, Receive, and Deposit Buttons */}
            <HeaderActions
              onSend={handleSendPress}
              onReceive={handleReceivePress}
              onDeposit={handleDeposit}
            />

            {/* Holdings Section with Tabs */}
            <Animated.View
              style={[
                {
                  opacity: holdingsSectionOpacity,
                  transform: [{ translateY: holdingsSectionTranslateY }]
                }
              ]}
            >
              <Holdings
                activeTab={activeHoldingsTab}
                setActiveTab={setActiveHoldingsTab}
                tokens={stablePortfolioData.tokens}
                visibleTokens={visibleBirdeyeTokens}
                onTokenPress={handleTokenPress}
                onManageTokens={() => setIsManageTokensVisible(true)}
                isDriftLoading={isDriftLoading}
                hasDriftUserAccount={hasDriftUserAccount}
                driftAvailableCollateral={driftAvailableCollateral}
                driftUtilizedCollateral={driftUtilizedCollateral}
                driftUnrealizedProfit={driftUnrealizedProfit}
                onDriftDeposit={handleDriftDeposit}
                onTransferToSpot={handleTransferToSpot}
                formatUsd={formatUsd}
                getProfitColor={getProfitColor}
                getProfitPrefix={getProfitPrefix}
                // BalanceSection props
                spotBalance={spotWalletValue}
                perpBalance={perpBalance}
                balanceSectionLoading={loading || perpBalanceLoading}
              />
            </Animated.View>
          </ScrollView>
        </SafeAreaView>
      </Animated.View>

      {/* Manage Tokens Drawer */}
      <ManageTokensDrawer
        visible={isManageTokensVisible}
        onClose={() => setIsManageTokensVisible(false)}
        tokens={stablePortfolioData.tokens}
        hiddenTokens={new Set(hiddenTokens)}
        onToggleToken={handleToggleToken}
      />

      {/* Token Details Sheet */}
      {selectedToken && (
        <TokenDetailsSheet
          visible={isTokenDetailsVisible}
          onClose={handleCloseTokenDetails}
          token={selectedToken}
          sourceScreen="HomeScreen"
        />
      )}

      {/* Send Modal - Hidden button, modal only */}
      <TransferBalanceButton
        hideButton={true}
        showCustomWalletInput={true}
        buttonLabel={t('home.send')}
        externalModalVisible={isSendModalVisible}
        externalSetModalVisible={(visible) => {
          setIsSendModalVisible(visible);
          // Clear preselected token and reset all states when modal closes
          if (!visible) {
            setPreselectedToken(null);
            // Also ensure token selection modal is closed
            setIsTokenSelectionVisible(false);
          }
        }}
        preselectedToken={preselectedToken}
      />

      {/* Token Selection Modal for Send Flow */}
      <SelectPortfolioTokenModal
        visible={isTokenSelectionVisible}
        onClose={handleCloseTokenSelection}
        onTokenSelected={handleSendTokenSelected}
        portfolioTokens={stablePortfolioData.tokens || []}
      />

      {/* Receive Modal */}
      <QRCodeModal
        visible={isReceiveModalVisible}
        onClose={() => setIsReceiveModalVisible(false)}
        walletAddress={walletAddress || ''}
      />
    </View>
  );
}