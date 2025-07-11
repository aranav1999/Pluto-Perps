import React, { useCallback, useState, useEffect, useRef } from 'react';
import { SafeAreaView, View, Text, ScrollView, RefreshControl, Animated, Alert, Dimensions } from 'react-native';
import { useNavigation, CommonActions, useFocusEffect } from '@react-navigation/native';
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
import { BackgroundEffects, Holdings, HeaderActions, BalanceSection, CashDetailsDrawer } from './components';
import { earlyDriftInitializer } from '@/shared/services/earlyDriftInitializer';
import { driftBalanceCache } from '@/shared/services/driftBalanceCache';
import { NetWorthShimmer } from '@/shared/components';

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

  // State for cash details drawer
  const [isCashDrawerVisible, setIsCashDrawerVisible] = useState(false);

  // Drift-related state
  const [driftAvailableCollateral, setDriftAvailableCollateral] = useState<number>(0);
  const [driftUtilizedCollateral, setDriftUtilizedCollateral] = useState<number>(0);
  const [driftUnrealizedProfit, setDriftUnrealizedProfit] = useState<number>(0);
  const [isDriftLoading, setIsDriftLoading] = useState(true);
  const [hasDriftUserAccount, setHasDriftUserAccount] = useState(false);

  // Store the positions refresh function
  const [refreshPositions, setRefreshPositions] = useState<(() => void) | null>(null);

  // Create a callback to receive the refresh function from Holdings
  const handleRefreshPositions = useCallback((refreshFunc: () => void) => {
    console.log('📥 HomeScreen: Received refresh function from Holdings:', typeof refreshFunc);
    setRefreshPositions(() => refreshFunc);
  }, []);

  // Create a stable wrapper function to avoid calling issues
  const refreshPositionsWrapper = useCallback(() => {
    try {
      if (refreshPositions && typeof refreshPositions === 'function') {
        console.log('🔄 Calling refreshPositions function');
        refreshPositions();
      } else {
        console.warn('refreshPositions is not available or not a function:', typeof refreshPositions);
      }
    } catch (error) {
      console.error('Error calling refreshPositions:', error);
    }
  }, [refreshPositions]);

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

  // ✅ Stable balance states that prioritize cached data
  const [cachedSpotBalance, setCachedSpotBalance] = useState<number>(0);
  const [cachedPerpBalance, setCachedPerpBalance] = useState<number>(0);
  const [hasLoadedFromCache, setHasLoadedFromCache] = useState<boolean>(false);

  // ✅ Initialize cached values on mount if data is already available
  React.useEffect(() => {
    if (spotWalletValue > 0 && cachedSpotBalance === 0) {
      setCachedSpotBalance(spotWalletValue);
      setHasLoadedFromCache(true);
    }
  }, []);

  React.useEffect(() => {
    if (perpBalance !== undefined && perpBalance > 0 && cachedPerpBalance === 0) {
      setCachedPerpBalance(perpBalance);
      setHasLoadedFromCache(true);
    }
  }, []);

  // ✅ Update cached balances when real data is available
  React.useEffect(() => {
    // Update cached spot balance when calculated value changes and cache to storage
    if (spotWalletValue > 0 || !isInitialized) {
      setCachedSpotBalance(spotWalletValue);

      // Cache to storage for future instant loading
      if (walletAddress && spotWalletValue > 0) {
        driftBalanceCache.storeSpotBalance(walletAddress, {
          balance: spotWalletValue,
          solBalance: solBalance,
          solPrice: solPrice
        }).catch(error => {
          console.warn('⚠️ Failed to cache spot balance:', error);
        });
      }
    }
  }, [spotWalletValue, isInitialized, walletAddress, solBalance, solPrice]);

  React.useEffect(() => {
    // Update cached perp balance when Redux state changes
    if (perpBalance !== undefined) {
      setCachedPerpBalance(perpBalance);
    }
  }, [perpBalance]);

  // ✅ Stable values for BalanceSection - always show cached data
  const stableSpotBalance = cachedSpotBalance > 0 ? cachedSpotBalance : spotWalletValue;
  const stablePerpBalance = cachedPerpBalance !== undefined ? cachedPerpBalance : perpBalance || 0;

  // ✅ Smart loading state - only show loading if we don't have any cached data
  const balanceSectionIsLoading = !hasLoadedFromCache && (loading || perpBalanceLoading) && stableSpotBalance === 0 && stablePerpBalance === 0;

  // Use memoized stable portfolio data
  const displayTotalValue = stablePortfolioData.totalValue;

  // ✅ Smart loading for net worth - only show shimmer if no cached data exists
  const showNetWorthShimmer = loading && displayTotalValue === 0 && !hasLoadedFromCache;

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

  // Load drift data effect - prioritize cached balance for instant display
  useEffect(() => {
    const loadDriftData = async () => {
      // ⚡ PRIORITY 0: Check for cached balances first for instant display
      if (walletAddress && (perpBalance === undefined || perpBalanceLoading)) {
        try {
          // Load cached perp balance
          const cachedBalance = await driftBalanceCache.getCachedBalance(walletAddress);
          if (cachedBalance) {
            console.log('⚡ HomeScreen: Using cached drift balance for instant display:', cachedBalance.balance);

            // Show cached data immediately
            dispatch(setPerpBalance({
              balance: cachedBalance.balance,
              hasUserAccount: cachedBalance.hasUserAccount
            }));
            setDriftAvailableCollateral(cachedBalance.freeCollateral);
            setDriftUtilizedCollateral(cachedBalance.marginRequirement);
            setDriftUnrealizedProfit(cachedBalance.unrealizedPnl + cachedBalance.unrealizedFundingPnl);
            setHasDriftUserAccount(cachedBalance.hasUserAccount);
            setIsDriftLoading(false);

            // ✅ Mark that we've loaded from cache so BalanceSection doesn't show loading
            setHasLoadedFromCache(true);

            console.log('✅ HomeScreen: Cached balance displayed, will refresh in background');
            // Continue to load fresh data in background without showing loading
            // The fresh data will update when ready
          }

          // Load cached spot balance for instant display
          const cachedSpotBalance = await driftBalanceCache.getCachedSpotBalance(walletAddress);
          if (cachedSpotBalance) {
            console.log('⚡ HomeScreen: Using cached spot balance for instant display:', cachedSpotBalance.balance);
            setCachedSpotBalance(cachedSpotBalance.balance);
            setHasLoadedFromCache(true);
          }
        } catch (error) {
          console.warn('⚠️ HomeScreen: Error loading cached balance:', error);
        }
      }

      // PRIORITY 1: If Redux already has the perp balance from early initialization, use it
      if (perpBalance !== undefined && hasPerpUserAccount !== undefined && !perpBalanceLoading) {
        console.log('✅ HomeScreen: Using existing Redux perp balance:', perpBalance);

        // Get additional balance data from early initializer if available
        const additionalData = earlyDriftInitializer.getAdditionalBalanceData();
        if (additionalData) {
          console.log('✅ HomeScreen: Using additional balance data from early initializer');
          setDriftAvailableCollateral(additionalData.freeCollateral || 0);
          setDriftUtilizedCollateral(additionalData.marginRequirement || 0);
          setDriftUnrealizedProfit((additionalData.unrealizedPnl || 0) + (additionalData.unrealizedFundingPnl || 0));
        } else {
          setDriftAvailableCollateral(0);
          setDriftUtilizedCollateral(0);
          setDriftUnrealizedProfit(0);
        }

        setHasDriftUserAccount(hasPerpUserAccount);
        setIsDriftLoading(false);
        setHasLoadedFromCache(true);
        return;
      }

      // PRIORITY 2: Check for early initialized drift service
      if (earlyDriftInitializer.isDriftServiceReady()) {
        console.log('✅ HomeScreen: Using early initialized Drift service');
        const additionalData = earlyDriftInitializer.getAdditionalBalanceData();

        if (additionalData) {
          console.log('✅ HomeScreen: Balance already loaded by early initializer');
          setDriftAvailableCollateral(additionalData.freeCollateral || 0);
          setDriftUtilizedCollateral(additionalData.marginRequirement || 0);
          setDriftUnrealizedProfit((additionalData.unrealizedPnl || 0) + (additionalData.unrealizedFundingPnl || 0));
          setHasDriftUserAccount(perpBalance > 0 || hasPerpUserAccount);
          setIsDriftLoading(false);
          setHasLoadedFromCache(true);
          return;
        } else {
          // Service is ready but balance not loaded yet, load it
          console.log('📊 HomeScreen: Loading balance from early initialized service');
          try {
            const earlyDriftService = await earlyDriftInitializer.getDriftService();
            if (earlyDriftService) {
              await loadFreshDriftDataFromService(earlyDriftService);
              return;
            }
          } catch (error) {
            console.warn('⚠️ HomeScreen: Error getting early drift service for balance load:', error);
          }
        }
      }

      // PRIORITY 3: Check if early initialization is in progress
      if (earlyDriftInitializer.isCurrentlyInitializing()) {
        console.log('⏳ HomeScreen: Waiting for early drift initialization to complete...');
        setIsDriftLoading(true);

        // Wait for early initialization to complete
        try {
          const earlyDriftService = await earlyDriftInitializer.getDriftService();
          if (earlyDriftService) {
            console.log('✅ HomeScreen: Early initialization completed, using service');
            const additionalData = earlyDriftInitializer.getAdditionalBalanceData();

            if (additionalData) {
              setDriftAvailableCollateral(additionalData.freeCollateral || 0);
              setDriftUtilizedCollateral(additionalData.marginRequirement || 0);
              setDriftUnrealizedProfit((additionalData.unrealizedPnl || 0) + (additionalData.unrealizedFundingPnl || 0));
              setHasDriftUserAccount(perpBalance > 0 || hasPerpUserAccount);
              setIsDriftLoading(false);
              setHasLoadedFromCache(true);
            } else {
              await loadFreshDriftDataFromService(earlyDriftService);
            }
            return;
          }
        } catch (error) {
          console.warn('⚠️ HomeScreen: Error waiting for early drift initialization:', error);
        }
      }

      // PRIORITY 4: Check for prefetched data as fallback
      const prefetchedData = dataPrefetchService.getPrefetchedData();
      if (prefetchedData.isReady && prefetchedData.driftBalance !== undefined && prefetchedData.hasUserAccount !== undefined) {
        console.log('✅ HomeScreen: Using prefetched Drift balance as fallback:', prefetchedData.driftBalance);
        dispatch(setPerpBalance({
          balance: prefetchedData.driftBalance,
          hasUserAccount: prefetchedData.hasUserAccount
        }));
        dispatch(setPerpBalanceLoading(false));

        setDriftAvailableCollateral(prefetchedData.driftBalance);
        setDriftUtilizedCollateral(0);
        setDriftUnrealizedProfit(0);
        setHasDriftUserAccount(prefetchedData.hasUserAccount);
        setIsDriftLoading(false);
        setHasLoadedFromCache(true);
        return;
      }

      // PRIORITY 5: Fallback to regular drift service
      if (isDriftInitializing) {
        dispatch(setPerpBalanceLoading(true));
        setIsDriftLoading(true);
        return;
      }

      if (!driftService) {
        console.log('❌ HomeScreen: No drift service available, setting zero balance');
        dispatch(setPerpBalanceLoading(false));
        dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
        setDriftAvailableCollateral(0);
        setDriftUtilizedCollateral(0);
        setDriftUnrealizedProfit(0);
        setHasDriftUserAccount(false);
        setIsDriftLoading(false);
        return;
      }

      console.log('⚠️ HomeScreen: Falling back to regular drift service');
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
        setHasLoadedFromCache(true);
      }
    };

    // ✅ Helper function to load data from any drift service
    const loadFreshDriftDataFromService = async (service: any) => {
      try {
        dispatch(setPerpBalanceLoading(true));
        setIsDriftLoading(true);

        const userExists = await service.hasUserAccount();

        if (userExists) {
          const [
            totalCollateral,
            freeCollateral,
            marginRequirement,
            unrealizedPnl,
            unrealizedFundingPnl
          ] = await Promise.all([
            service.getTotalCollateral(),
            service.getFreeCollateral(),
            service.getMarginRequirement(),
            service.getUnrealizedPerpPnl(),
            service.getUnrealizedFundingPnl()
          ]);

          const totalCollateralUsd = totalCollateral.toNumber() / 1e6;
          const freeCollateralUsd = freeCollateral.toNumber() / 1e6;
          const marginRequirementUsd = marginRequirement.toNumber() / 1e6;
          const unrealizedPnlUsd = unrealizedPnl.toNumber() / 1e6;
          const unrealizedFundingPnlUsd = unrealizedFundingPnl.toNumber() / 1e6;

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
        console.error('Error loading drift data from service:', error);
        dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
        setDriftAvailableCollateral(0);
        setDriftUtilizedCollateral(0);
        setDriftUnrealizedProfit(0);
        setHasDriftUserAccount(false);
      } finally {
        dispatch(setPerpBalanceLoading(false));
        setIsDriftLoading(false);
        setHasLoadedFromCache(true);
      }
    };

    loadDriftData();
  }, [driftService, isDriftInitializing, dispatch, perpBalance, hasPerpUserAccount, perpBalanceLoading, walletAddress]);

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
      refreshPositionsWrapper();
    }, 2000);
  };

  // Add focus effect to automatically refresh positions when returning to screen
  useFocusEffect(
    useCallback(() => {
      console.log('🔄 HomeScreen focused - refreshing positions automatically');
      refreshPositionsWrapper();
    }, [refreshPositionsWrapper])
  );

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
              <View style={{ height: 70, justifyContent: 'center', alignItems: 'center', marginVertical: 8 }}>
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
                onCashPress={handleCashPress}
                formatUsd={formatUsd}
                getProfitColor={getProfitColor}
                getProfitPrefix={getProfitPrefix}
                onPricesUpdated={handlePricesUpdated}
                onRefreshPositions={handleRefreshPositions}
                // BalanceSection props - use stable cached values
                spotBalance={stableSpotBalance}
                perpBalance={stablePerpBalance}
                balanceSectionLoading={balanceSectionIsLoading}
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
    </View>
  );
}