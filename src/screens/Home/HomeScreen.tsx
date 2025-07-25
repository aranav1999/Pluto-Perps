import React, { useCallback, useState, useEffect, useRef } from 'react';
import { SafeAreaView, View, Text, ScrollView, RefreshControl, Animated, Alert, Dimensions } from 'react-native';
import { useNavigation, CommonActions, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import LottieView from 'lottie-react-native';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '@/core/shared-ui';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import { store } from '@/shared/state/store';
import TransferBalanceButton from '@/core/profile/components/transfer-balance-button/transferBalanceButton';
import QRCodeModal from '@/components/QRCodeModal';
import COLORS from '@/assets/colors';
import { styles } from './HomeScreen.styles';
import { ManageTokensDrawer } from './ManageTokensDrawer';
import TokenDetailsSheet from '@/core/shared-ui/TrendingTokenDetails/TokenDetailsSheet';
import SelectPortfolioTokenModal from '@/modules/swap/components/SelectPortfolioTokenModal';
import { useFundSolanaWallet } from '@privy-io/expo';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';
import { fetchAllPortfolioData, toggleAndSaveTokenVisibility, setPerpBalance, setPerpBalanceLoading, invalidatePortfolioCache, refreshPerpBalance } from '@/shared/state/portfolio/reducer';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';
import dogWakingAnimation from '@/assets/animation/dog-waking.json';
import { SwipeableTokenItem } from './SwipeableTokenItem';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { BackgroundEffects, Holdings, HeaderActions, BalanceSection, CashDetailsDrawer } from './components';
import { fetchUserPositions } from '@/shared/state/perpsPositions';
import { driftBalanceCache } from '@/shared/services/driftBalanceCache';
import { NetWorthShimmer, BalanceLoadingIndicator } from '@/shared/components';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';
import CustomToast from '@/shared/components/CustomToast';
import { usePerpsPositions } from '@/screens/perps/hooks/usePerpsPositions';
import { PnLSummaryModal } from './components/PnLSummaryModal';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

type HomeScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'HomeScreen'>;

export default function HomeScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigation = useNavigation<HomeScreenNavigationProp>();
  const walletAddress = useAppSelector((state) => state.auth.address);
  const { refreshAllData } = useBalanceRefresh(); // Add comprehensive refresh hook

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

  // State for cash details drawer
  const [isCashDrawerVisible, setIsCashDrawerVisible] = useState(false);

  // Toast state
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastIsError, setToastIsError] = useState(false);
  const [toastShowLoading, setToastShowLoading] = useState(false);
  const [toastIsSuccess, setToastIsSuccess] = useState(false);

  // Drift service initialization completion state
  const [perpLoadingCompleted, setPerpLoadingCompleted] = useState(false);
  const [wasPerpLoading, setWasPerpLoading] = useState(false);
  const [hasShownCompletion, setHasShownCompletion] = useState(false);
  
  // Track if this is initial app startup (first time loading) vs subsequent refreshes
  const [isInitialAppLoad, setIsInitialAppLoad] = useState(true);

  // Toast functions to pass down to components
  const showToast = useCallback((message: string, isError: boolean = false, showLoading: boolean = false, isSuccess: boolean = false) => {
    setToastMessage(message);
    setToastIsError(isError);
    setToastShowLoading(showLoading);
    setToastIsSuccess(isSuccess);
    setToastVisible(true);
  }, []);

  const hideToast = useCallback(() => {
    setToastVisible(false);
    setToastShowLoading(false);
  }, []);

  // Drift-related state
  const [driftAvailableCollateral, setDriftAvailableCollateral] = useState<number>(0);
  const [driftUtilizedCollateral, setDriftUtilizedCollateral] = useState<number>(0);
  const [driftUnrealizedProfit, setDriftUnrealizedProfit] = useState<number>(0);
  const [isDriftLoading, setIsDriftLoading] = useState(true);
  // ✅ REMOVED: hasDriftUserAccount local state - now using Redux hasPerpUserAccount directly

  // Closing position state management (similar to PerpsScreen)
  const [closingPositionInfo, setClosingPositionInfo] = useState<{
    marketIndex: number;
    status: 'closing' | 'processing' | 'finalizing' | 'updating';
  } | null>(null);
  const closingPositionPollingRef = useRef<NodeJS.Timeout | null>(null);

  // PnL Summary Modal state - completely independent of existing logic
  const [pnlModalVisible, setPnlModalVisible] = useState(false);
  const [closedPositionData, setClosedPositionData] = useState<any>(null);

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

  // Perps positions hook for closing positions
  const { handleClosePosition: handleClosePositionHook, positions } = usePerpsPositions();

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

  // Loading state - show loading if either API is loading and we don't have initialized data
  const loading = (heliusLoading || birdeyeLoading || perpBalanceLoading) && !isInitialized;

  // ✅ Watch for portfolio cache invalidation to trigger refresh
  useEffect(() => {
    // If cache was invalidated (lastUpdated is null and we're not initialized), 
    // and we have a wallet address, trigger a refresh
    if (!portfolioState.isInitialized &&
      !portfolioState.lastUpdated &&
      walletAddress &&
      !loading) {
      console.log('🔄 HomeScreen: Portfolio cache invalidated, refreshing balances');
      dispatch(fetchAllPortfolioData(walletAddress));
    }
  }, [portfolioState.isInitialized, portfolioState.lastUpdated, walletAddress, loading, dispatch]);

  // Note: Removed cached balance clearing effect - using Redux state directly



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

  // Error state - show error only if both APIs failed
  const error = heliusError && birdeyeError;

  // Calculate SOL value
  const solValue = solBalance * solPrice;

  // Calculate spot wallet value (SOL + tokens from birdeye, excluding perp) - memoized for stability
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

  // Note: Removed cached balance states - now using Redux as single source of truth

  // Note: Removed cached balance initialization effects - using Redux state directly

  // Track initial perps loading completion for smooth animation transition
  React.useEffect(() => {
    if (perpBalanceLoading && isInitialAppLoad && spotWalletValue > 0) {
      setWasPerpLoading(true);
      setPerpLoadingCompleted(false);
      setHasShownCompletion(false);
    } else if (wasPerpLoading && !perpBalanceLoading && hasPerpUserAccount && !hasShownCompletion && isInitialAppLoad) {
      // Initial perps loading just completed successfully - only show once
      setPerpLoadingCompleted(true);
      setHasShownCompletion(true);
      // Mark that initial app load is complete
      setIsInitialAppLoad(false);
      // Don't reset automatically - let the animation component handle it
    }
  }, [perpBalanceLoading, isInitialAppLoad, hasPerpUserAccount, spotWalletValue, wasPerpLoading, hasShownCompletion]);

  // Mark initial app load as complete when any meaningful data loading finishes
  React.useEffect(() => {
    if (isInitialAppLoad && isInitialized && !loading) {
      // Give some time for perps loading to potentially start, then mark as complete
      const timer = setTimeout(() => {
        if (!perpBalanceLoading) {
          console.log('📱 Initial app load completed (no active perps loading)');
          setIsInitialAppLoad(false);
        }
      }, 2000); // Wait 2 seconds for perps loading to potentially start
      
      return () => clearTimeout(timer);
    }
  }, [isInitialAppLoad, isInitialized, loading, perpBalanceLoading]);

  // ✅ Use Redux values directly as single source of truth with safeguards
  const stableSpotBalance = typeof spotWalletValue === 'number' ? spotWalletValue : 0;
  const stablePerpBalance = typeof perpBalance === 'number' ? perpBalance : 0;

  // ✅ Smart loading state - show loading during initial data fetch or when values are genuinely loading
  // Only show loading if we're initialized but still fetching data and have no meaningful balance data
  const balanceSectionIsLoading = (loading || perpBalanceLoading) && isInitialized && stableSpotBalance === 0 && stablePerpBalance === 0;

  // Use memoized stable portfolio data
  const displayTotalValue = stablePortfolioData.totalValue;

  // ✅ Smart loading for net worth - show shimmer during initial load when no data exists
  // Add safeguard to ensure we have meaningful total value before hiding shimmer
  const showNetWorthShimmer = loading && (displayTotalValue === 0 || displayTotalValue === null || displayTotalValue === undefined) && isInitialized;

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

  // Auto-fetch all data on component mount and wallet change
  useEffect(() => {
    if (walletAddress && !isInitialized) {
      console.log('🚀 Auto-fetching all portfolio data for wallet:', walletAddress);
      // Use the comprehensive refresh hook which includes spot and perp data
      refreshAllData();
    }
  }, [dispatch, walletAddress, isInitialized, refreshAllData]);

  // Sync UI with drift data when perp balance is available from Redux
  useEffect(() => {
    // Use perp balance as available collateral (simplified - unified drift manager handles the details)
    setDriftAvailableCollateral(perpBalance || 0);
    setDriftUtilizedCollateral(0); // This would need to be calculated if needed
    setDriftUnrealizedProfit(0); // This would need to be calculated if needed
    // ✅ REMOVED: setHasDriftUserAccount - now using Redux hasPerpUserAccount directly

    // Only consider drift loading if we don't have any perp data and it's actually loading
    const isDriftActuallyLoading = perpBalanceLoading && perpBalance === 0 && !hasPerpUserAccount;
    setIsDriftLoading(isDriftActuallyLoading);
  }, [hasPerpUserAccount, perpBalanceLoading, perpBalance]); // Depend on perp balance changes

  // ✅ Enhanced onRefresh to include both spot and perp data
  const onRefresh = useCallback(async () => {
    if (walletAddress) {
      console.log('🔄 HomeScreen: Comprehensive manual refresh triggered (spot + perp data)');

      // Use the comprehensive refresh that includes both spot and perp data
      await refreshAllData();
    }
  }, [refreshAllData, walletAddress]);

  // Note: Removed cached balance update effects - using Redux state directly

  // Smooth transition animation when loading state changes
  useEffect(() => {
    // Show loading animations during initial data load when no portfolio data exists
    // Add safeguards for edge cases during app startup
    const shouldShowLoadingAnimation = loading && isInitialized && (displayTotalValue === 0 || displayTotalValue === null || displayTotalValue === undefined);

    if (shouldShowLoadingAnimation) {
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
  }, [loading, isInitialized, displayTotalValue, dogAnimationOpacity, netWorthOpacity, netWorthScale, holdingsSectionOpacity]);

  // Smooth entrance animation for holdings section - always show for both empty and populated wallets
  useEffect(() => {
    // Show holdings section when not loading and we have initialized data
    if (!loading && isInitialized && portfolioTokensCount >= 0) {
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
  }, [portfolioTokensCount, loading, isInitialized, holdingsSectionOpacity, holdingsSectionTranslateY]);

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
      console.warn('No wallet address available for funding');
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
      // Log error instead of showing disruptive alert
      if (!error.message?.includes('cancelled') && !error.message?.includes('canceled')) {
        console.warn('Funding failed:', error.message || 'Failed to open funding flow');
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
    if (isNaN(value) || value === null || value === undefined) return '$0.00';
    return `$${Math.abs(value).toFixed(2)}`;
  };

  const getProfitColor = (value: number): string => {
    if (isNaN(value) || value === null || value === undefined) return COLORS.greyMid;
    if (value > 0) return '#34C759';
    if (value < 0) return '#FF453A'; // Brighter red for better visibility
    return COLORS.greyMid;
  };

  const getProfitPrefix = (value: number): string => {
    if (isNaN(value) || value === null || value === undefined) return '';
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
      console.warn('Navigation to Perps failed - user should tap the Perps tab (♾️) at the bottom to access the deposit screen');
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
      console.warn('Navigation to Perps failed - user should tap the Perps tab (♾️) at the bottom to access the withdraw screen');
    }
  };

  const handleCashPress = () => {
    setIsCashDrawerVisible(true);
  };

  const handlePricesUpdated = (marketIndex: number, stopLoss: number | null, takeProfit: number | null) => {
    console.log('Position prices updated:', { marketIndex, stopLoss, takeProfit });
    // Refresh positions to show updated prices with a small delay to allow API to update
    console.log('Refreshing positions in HomeScreen after price update with delay...');
    // Add 2 second delay to allow API to reflect new trigger orders
    setTimeout(() => {
      console.log('Executing delayed position refresh in HomeScreen');
      if (walletAddress) {
        dispatch(fetchUserPositions({ walletAddress, forceRefresh: true }));
      }
    }, 2000);
  };

  // Comprehensive position closing handler with state management and polling
  const handleClosePosition = async (marketIndex: number, positionData?: any): Promise<{ success: boolean; message?: string }> => {
    console.log('🟡 HomeScreen handleClosePosition called with:', { 
      marketIndex, 
      hasPositionData: !!positionData,
      positionMarket: positionData?.market,
      positionPnL: positionData?.pnlValue 
    });

    // 🎯 ZERO-DISRUPTION: Use position data passed from component or fallback to finding it
    let positionToClose = positionData;
    if (!positionToClose) {
      try {
        console.log('🔍 DEBUG: No position data passed, searching in positions array:', positions?.length, positions?.map(p => ({ marketIndex: p.marketIndex, market: p.market })));
        positionToClose = positions.find(p => p.marketIndex === marketIndex);
      } catch (error) {
        console.warn('⚠️ Failed to find position data for PnL modal (non-critical):', error);
      }
    }
    console.log('📊 Position data for PnL modal:', {
      marketIndex,
      found: !!positionToClose,
      market: positionToClose?.market,
      pnlValue: positionToClose?.pnlValue,
      pnlPercentage: positionToClose?.pnlPercentage,
      source: positionData ? 'passed-from-component' : 'found-in-array'
    });

    try {
      // Clear any existing polling to prevent conflicts
      if (closingPositionPollingRef.current) {
        clearTimeout(closingPositionPollingRef.current);
        closingPositionPollingRef.current = null;
      }

      // Set initial closing status
      setClosingPositionInfo({
        marketIndex,
        status: 'closing'
      });

      // Call the actual close position function
      console.log('🟡 Calling handleClosePositionHook with marketIndex:', marketIndex);
      const result = await handleClosePositionHook(marketIndex);
      console.log('🟡 handleClosePositionHook result:', result);

      if (result.success) {
        // Update status to processing
        setClosingPositionInfo({
          marketIndex,
          status: 'processing'
        });

        // Start polling to check for position removal
        let pollAttempts = 0;
        const maxPollAttempts = 40; // 120 seconds total (40 * 3 second intervals)

        const pollForPositionRemoval = async () => {
          pollAttempts++;
          console.log(`🔍 HomeScreen: Polling attempt ${pollAttempts} for position removal...`);

          try {
            // Update status based on polling progress (3-second intervals)
            if (pollAttempts <= 5) {
              setClosingPositionInfo({
                marketIndex,
                status: 'processing'
              });
            } else if (pollAttempts <= 20) {
              setClosingPositionInfo({
                marketIndex,
                status: 'finalizing'
              });
            } else {
              setClosingPositionInfo({
                marketIndex,
                status: 'updating'
              });
            }

            // Check positions from Redux state with proper async handling
            if (walletAddress) {
              try {
                // Use force refresh to ensure we get fresh data
                console.log(`🔍 HomeScreen: Fetching fresh positions (attempt ${pollAttempts})...`);
                const result = await dispatch(fetchUserPositions({ walletAddress, forceRefresh: true }));

                // Add a small delay to ensure state has updated
                await new Promise(resolve => setTimeout(resolve, 500));

                // Get current state to check if position is removed
                const currentState = store.getState();
                const currentPositions = currentState.perpsPositions.positions[walletAddress] || [];

                console.log(`🔍 HomeScreen: Current positions count: ${currentPositions.length}`);
                console.log(`🔍 HomeScreen: Looking for marketIndex: ${marketIndex}`);
                console.log(`🔍 HomeScreen: Current positions:`, currentPositions.map(p => ({ marketIndex: p.marketIndex, direction: p.direction })));

                // Check if position is no longer in the list
                const positionStillExists = currentPositions.some(
                  (pos: any) => pos.marketIndex === marketIndex
                );

                console.log(`🔍 HomeScreen: Position still exists: ${positionStillExists}`);

                if (!positionStillExists) {
                  console.log('✅ HomeScreen: Position successfully removed from state, refreshing balance');
                  setClosingPositionInfo(null);

                  // Clear polling timeout
                  if (closingPositionPollingRef.current) {
                    clearTimeout(closingPositionPollingRef.current);
                    closingPositionPollingRef.current = null;
                  }

                  // ✅ CRITICAL: Refresh balance after position closure is confirmed
                  try {
                    console.log('💰 Refreshing balance after confirmed position closure');
                    await refreshAllData(); // This will refresh all balances including perp balance
                    console.log('✅ Balance refreshed after position closure');
                  } catch (error) {
                    console.warn('⚠️ Balance refresh failed after position closure:', error);
                    // Don't fail the whole flow if balance refresh fails
                  }

                  // 🎯 ZERO-DISRUPTION: Show PnL modal if position data was captured
                  try {
                    if (positionToClose) {
                      console.log('🎉 Showing PnL summary modal for closed position:', {
                        market: positionToClose.market,
                        pnlValue: positionToClose.pnlValue,
                        pnlPercentage: positionToClose.pnlPercentage
                      });
                      setClosedPositionData(positionToClose);
                      setPnlModalVisible(true);
                    } else {
                      console.warn('⚠️ No position data available for PnL modal');
                    }
                  } catch (error) {
                    console.warn('⚠️ Failed to show PnL modal (non-critical):', error);
                  }

                  showToast('Position closed successfully', false, false, true);
                  return;
                }
              } catch (error) {
                console.error('❌ HomeScreen: Error fetching positions during polling:', error);
                // Don't return on error, continue polling
              }
            }

            // Continue polling if position still exists and we haven't exceeded max attempts
            if (pollAttempts < maxPollAttempts) {
              closingPositionPollingRef.current = setTimeout(pollForPositionRemoval, 3000); // 3 second intervals
            } else {
              console.log('⚠️ HomeScreen: Polling timeout reached, but position may still be closing');
              setClosingPositionInfo(null);
              showToast('Position closing status timeout - check your positions', false, false, false);
            }
          } catch (error) {
            console.error('❌ HomeScreen: Error during position removal polling:', error);

            // Continue polling on error unless we've exceeded max attempts
            if (pollAttempts < maxPollAttempts) {
              console.log(`⚠️ HomeScreen: Retrying after error (attempt ${pollAttempts}/${maxPollAttempts})`);
              closingPositionPollingRef.current = setTimeout(pollForPositionRemoval, 3000);
            } else {
              console.log('❌ HomeScreen: Max polling attempts reached with errors');
              setClosingPositionInfo(null);
              showToast('Error checking position status - please check manually', true, false, false);
            }
          }
        };

        // Start polling after a short delay
        closingPositionPollingRef.current = setTimeout(pollForPositionRemoval, 2000);

        return { success: true, message: 'Position closing initiated' };
      } else {
        // Handle failure
        setClosingPositionInfo(null);
        showToast(result.message || 'Failed to close position', true, false, false);
        return result;
      }
    } catch (error) {
      console.error('❌ HomeScreen: Error in handleClosePosition:', error);
      setClosingPositionInfo(null);
      showToast(error instanceof Error ? error.message : 'Failed to close position', true, false, false);
      return { success: false, message: 'Failed to close position' };
    }
  };

  // Helper function to get closing status for a specific position
  const getClosingStatusForPosition = (marketIndex: number) => {
    return closingPositionInfo?.marketIndex === marketIndex ? closingPositionInfo.status : undefined;
  };

  // Function to dismiss closing status manually
  const handleDismissClosingStatus = () => {
    if (closingPositionPollingRef.current) {
      clearTimeout(closingPositionPollingRef.current);
      closingPositionPollingRef.current = null;
    }
    setClosingPositionInfo(null);
  };

  // Function to refresh closing status (tap to refresh)
  const handleRefreshClosingStatus = async () => {
    if (closingPositionInfo && walletAddress) {
      console.log('🔄 HomeScreen: Manual refresh of closing status');
      await dispatch(fetchUserPositions({ walletAddress, forceRefresh: true }));
    }
  };

  // Add focus effect to automatically refresh positions when returning to screen
  useFocusEffect(
    useCallback(() => {
      if (walletAddress && activeHoldingsTab === 'perps') {
        console.log('🔄 HomeScreen focused - refreshing positions automatically');
        dispatch(fetchUserPositions({ walletAddress, forceRefresh: false }));
      }
    }, [dispatch, walletAddress, activeHoldingsTab])
  );

  // Cleanup effect to clear polling timeout when component unmounts
  useEffect(() => {
    return () => {
      if (closingPositionPollingRef.current) {
        clearTimeout(closingPositionPollingRef.current);
        closingPositionPollingRef.current = null;
      }
    };
  }, []);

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

              {/* Container for smooth transition between shimmer and net worth value */}
              <View style={{ height: 70, justifyContent: 'center', alignItems: 'center', marginVertical: 0 }}>
                {/* Shimmer - shows when truly loading with no cached data */}
                {showNetWorthShimmer ? (
                  <NetWorthShimmer />
                ) : (
                  <>
                    {/* Dog Animation - shows during loading if we have some data */}
                    <Animated.View
                      style={{
                        position: 'absolute',
                        opacity: dogAnimationOpacity,
                      }}
                      pointerEvents={loading && !showNetWorthShimmer ? 'auto' : 'none'}
                    >
                      <LottieView
                        source={dogWakingAnimation}
                        autoPlay={loading && !showNetWorthShimmer}
                        loop={loading && !showNetWorthShimmer}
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
                  </>
                )}
              </View>

              {/* Fixed height container for loading indicator to prevent layout shifts */}
              <View style={{ height: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 12 }}>
                <BalanceLoadingIndicator
                  show={(perpBalanceLoading && isInitialAppLoad && !showNetWorthShimmer && (spotWalletValue > 0 || stableSpotBalance > 0)) || perpLoadingCompleted}
                  message={"setting up your perps account"}
                  isComplete={perpLoadingCompleted}
                  onComplete={() => {
                    console.log('Initial perps account setup animation completed!');
                    // Reset the completion state immediately since animation is truly done
                    setPerpLoadingCompleted(false);
                    setWasPerpLoading(false);
                  }}
                />
              </View>
            </View>

            {/* Send, Receive, and Deposit Buttons */}
            <View style={{ marginTop: -12 }}>
              <HeaderActions
                onSend={handleSendPress}
                onReceive={handleReceivePress}
                onDeposit={handleDeposit}
              />
            </View>

            {/* Holdings Section with Tabs */}
            <Animated.View
              style={[
                {
                  opacity: holdingsSectionOpacity,
                  transform: [{ translateY: holdingsSectionTranslateY }],
                  marginTop: 36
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
                hasDriftUserAccount={hasPerpUserAccount}
                driftAvailableCollateral={driftAvailableCollateral}
                driftUtilizedCollateral={driftUtilizedCollateral}
                driftUnrealizedProfit={driftUnrealizedProfit}
                onDriftDeposit={handleDriftDeposit}
                onTransferToSpot={handleTransferToSpot}
                onCashPress={handleCashPress}
                formatUsd={formatUsd}
                getProfitColor={getProfitColor}
                getProfitPrefix={getProfitPrefix}
                onPricesUpdated={handlePricesUpdated}
                showToast={showToast}
                hideToast={hideToast}
                // BalanceSection props - use stable cached values
                spotBalance={stableSpotBalance}
                perpBalance={stablePerpBalance}
                balanceSectionLoading={balanceSectionIsLoading}
                // Position closing props
                onClosePosition={handleClosePosition}
                getClosingStatusForPosition={getClosingStatusForPosition}
                onDismissClosingStatus={handleDismissClosingStatus}
                onRefreshClosingStatus={handleRefreshClosingStatus}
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

      {/* Cash Details Drawer */}
      <CashDetailsDrawer
        visible={isCashDrawerVisible}
        onClose={() => setIsCashDrawerVisible(false)}
        isDriftLoading={isDriftLoading}
        driftAvailableCollateral={driftAvailableCollateral}
        driftUtilizedCollateral={driftUtilizedCollateral}
        driftUnrealizedProfit={driftUnrealizedProfit}
        formatUsd={formatUsd}
        getProfitColor={getProfitColor}
        getProfitPrefix={getProfitPrefix}
      />

      {/* Custom Toast */}
      <CustomToast
        message={toastMessage}
        isVisible={toastVisible}
        isError={toastIsError}
        isSuccess={toastIsSuccess}
        onHide={hideToast}
        showLoading={toastShowLoading}
        autoHide={!toastShowLoading} // Don't auto-hide when loading
      />

      {/* 🎯 ZERO-DISRUPTION: PnL Summary Modal - completely independent */}
      <PnLSummaryModal
        isVisible={pnlModalVisible}
        position={closedPositionData}
        onClose={() => {
          setPnlModalVisible(false);
          setClosedPositionData(null);
        }}
        formatUsd={formatUsd}
        getProfitColor={getProfitColor}
        getProfitPrefix={getProfitPrefix}
      />
    </View>
  );
}