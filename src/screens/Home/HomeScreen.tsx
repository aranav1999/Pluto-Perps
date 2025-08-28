import React, { useCallback, useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, RefreshControl, Animated, Alert, Dimensions, Modal, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, CommonActions, useFocusEffect, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import LottieView from 'lottie-react-native';
import { useTranslation } from 'react-i18next';
import BN from 'bn.js';
import { AppHeader } from '@/core/shared-ui';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import { store } from '@/shared/state/store';
import TransferBalanceButton from '@/core/profile/components/transfer-balance-button/transferBalanceButton';
import QRCodeModal from '@/components/QRCodeModal';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { styles } from './HomeScreen.styles';
import { ManageTokensDrawer } from './ManageTokensDrawer';
import TokenDetailsSheet from '@/core/shared-ui/TrendingTokenDetails/TokenDetailsSheet';
import SelectPortfolioTokenModal from '@/modules/swap/components/SelectPortfolioTokenModal';
import { useFundSolanaWallet } from '@privy-io/expo/ui';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';
import { fetchAllPortfolioData, toggleAndSaveTokenVisibility, setPerpBalance, setPerpBalanceLoading, invalidatePortfolioCache, refreshPerpBalance } from '@/shared/state/portfolio/reducer';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';
import dogWakingAnimation from '@/assets/animation/dog-waking.json';
import { SwipeableTokenItem } from './SwipeableTokenItem';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { BackgroundEffects, Holdings, HeaderActions, BalanceSection, CashDetailsDrawer } from './components';
import { fetchUserPositions, showPnLModal, selectPnLModalState, selectShouldShowPnLModalForWallet, hidePnLModal } from '@/shared/state/perpsPositions';
import DepositModal from '@/screens/perps/components/DepositModal';
import WithdrawModal from '@/screens/perps/components/WithdrawModal';
import TokenSelectionModal from '@/screens/perps/components/TokenSelectionModal';
import { driftBalanceCache } from '@/shared/services/driftBalanceCache';
import { NetWorthShimmer, BalanceLoadingIndicator } from '@/shared/components';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';
import { useToast } from '@/shared/contexts/ToastContext';
import { usePerpsPositions } from '@/screens/perps/hooks/usePerpsPositions';
import { usePerpsBalances } from '@/screens/perps/hooks/usePerpsBalances';
import { PnLSummaryModal } from './components/PnLSummaryModal';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { selectIsDriftServiceReady, selectHasDriftUserAccount, selectServerDriftAccountStatus } from '@/shared/state/driftService/selectors';
import { fetchDriftAccountFromServer } from '@/shared/state/driftService/reducer';
import { TOKEN_IMAGES } from '@/shared/config/tokenMaps';
import { browserSessionManager } from '@/shared/services/browserSessionManager';


const { height: SCREEN_HEIGHT } = Dimensions.get('window');

// Deposit tokens for modal
const DEPOSIT_TOKENS: TokenInfo[] = [
  {
    symbol: 'SOL',
    name: 'Solana',
    address: 'So11111111111111111111111111111111111111112',
    decimals: 9,
    logoURI: '',
  },
  {
    symbol: 'USDC',
    name: 'USDC',
    address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    decimals: 6,
    logoURI: '',
  },
  {
    symbol: 'SEND',
    name: 'Send',
    address: 'SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa',
    decimals: 6,
    logoURI: '',
  },
];

type HomeScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'HomeScreen'>;
type HomeScreenRouteProp = RouteProp<RootStackParamList, 'HomeScreen'>;

// Token image mapping - same as used in other components
const getTokenImageUrl = (tokenSymbol: string): string => {
  const tokenImages: Record<string, string> = {
    'BTC': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E/logo.png',
    'SOL': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
    'ETH': 'https://drift-public.s3.eu-central-1.amazonaws.com/assets/icons/markets/eth-v1.svg',
    'SUI': 'https://pbs.twimg.com/profile_images/1928528183466373120/4xpp6RSr_400x400.jpg',
    'WIF': 'https://dd.dexscreener.com/ds-data/tokens/solana/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm.png',
    'TAO': 'https://s2.coinmarketcap.com/static/img/coins/64x64/22974.png',
    'XRP': 'https://pbs.twimg.com/profile_images/1864533793945640960/7aJUzLpc_400x400.jpg',
    'BNB': 'https://drift-public.s3.eu-central-1.amazonaws.com/assets/icons/markets/bnb.svg',
    '1MBONK': 'https://arweave.net/hQiPZOsRZXGXBJd_82PhVdlM_hACsT_q6wqwf5cSY7I',
    'HYPE': 'https://pbs.twimg.com/profile_images/1646991609416806408/vKLEZxhh_400x400.png'
  };

  return tokenImages[tokenSymbol] || tokenImages['SOL']; // fallback to SOL
};

export default function HomeScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigation = useNavigation<HomeScreenNavigationProp>();
  const route = useRoute<HomeScreenRouteProp>();
  const walletAddress = useAppSelector((state) => state.auth.address);
  const isLoggedIn = useAppSelector((state) => state.auth.isLoggedIn);
  const { refreshAllData } = useBalanceRefresh(); // Add comprehensive refresh hook

  // State for manage tokens drawer
  const [isManageTokensVisible, setIsManageTokensVisible] = useState(false);

  // State for Send and Receive modals
  const [isSendModalVisible, setIsSendModalVisible] = useState(false);
  const [isReceiveModalVisible, setIsReceiveModalVisible] = useState(false);

  // New state for the token selection flow
  const [isTokenSelectionVisible, setIsTokenSelectionVisible] = useState(false);
  const [preselectedToken, setPreselectedToken] = useState<any>(null);

  // State for scanned recipient address from QR code
  const [scannedRecipientAddress, setScannedRecipientAddress] = useState<string>('');

  // Ref to track pending operations and prevent race conditions
  const pendingOperationRef = useRef<NodeJS.Timeout | null>(null);

  // State for token details sheet
  const [selectedToken, setSelectedToken] = useState<any>(null);
  const [isTokenDetailsVisible, setIsTokenDetailsVisible] = useState(false);
  // Guard against re-entrant opens causing repeated state updates
  const isOpeningTokenDetailsRef = useRef(false);

  // State for holdings section tabs
  const [activeHoldingsTab, setActiveHoldingsTab] = useState<'holdings' | 'perps'>('holdings');

  // State for cash details drawer
  const [isCashDrawerVisible, setIsCashDrawerVisible] = useState(false);

  // State for deposit and withdraw modals from BalanceSection
  const [isDepositModalVisible, setIsDepositModalVisible] = useState(false);
  const [isWithdrawModalVisible, setIsWithdrawModalVisible] = useState(false);
  
  // State for cross margin info modal
  const [isCrossMarginModalVisible, setIsCrossMarginModalVisible] = useState(false);

  // Account creation state (removed - now handled in Holdings component)

  // ✅ REMOVED: Local toast state - now using global ToastContext only

  // Drift service initialization completion state
  const [perpLoadingCompleted, setPerpLoadingCompleted] = useState(false);
  const [wasPerpLoading, setWasPerpLoading] = useState(false);
  const [hasShownCompletion, setHasShownCompletion] = useState(false);

  // Track if this is initial app startup (first time loading) vs subsequent refreshes
  const [isInitialAppLoad, setIsInitialAppLoad] = useState(true);



  // Account creation state
  const [accountCreationState, setAccountCreationState] = useState<{
    isCreating: boolean;
    step: 'idle' | 'validating' | 'creating' | 'verifying' | 'completed';
    error: string | null;
  }>({
    isCreating: false,
    step: 'idle',
    error: null,
  });

  // Get SOL balance from Redux
  const solBalance = useAppSelector(state => state.portfolio.solBalance) || 0;

  // Handle route parameters from QR scanner navigation
  useEffect(() => {
    const params = route.params as any;
    if (params?.openSendModal && params?.recipientAddress) {
      console.log('📱 HomeScreen: Received QR scan result, opening send modal with address:', params.recipientAddress);

      // Set the scanned address
      setScannedRecipientAddress(params.recipientAddress);

      // Open the send modal with a slight delay to ensure proper state initialization
      setTimeout(() => {
        setIsSendModalVisible(true);
      }, 100);

      // Clear the route parameters to prevent the modal from reopening on re-renders
      navigation.setParams({ openSendModal: undefined, recipientAddress: undefined } as any);
    }
  }, [route.params, navigation]);

  // ✅ USE GLOBAL TOAST: Import global toast context instead of local state
  const { showToast, hideToast } = useToast();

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

  // ✅ NEW: Redux-based PnL modal state
  const pnlModalState = useAppSelector(selectPnLModalState);
  const shouldShowPnLModal = useAppSelector(state =>
    walletAddress ? selectShouldShowPnLModalForWallet(state, walletAddress) : false
  );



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

  // Perps positions hook for closing positions (moved before useEffect hooks)
  const {
    handleClosePosition: handleClosePositionHook,
    positions,
    isPollingActive,
    positionCount,
    realPositionCount
  } = usePerpsPositions();

  // Perps balances hook for deposit/withdraw modals
  const {
    perpBalance: perpBalanceFromHook,
    perpBalanceRaw,
    freeCollateral,
    freeCollateralRaw,
    isProcessingDeposit,
    isProcessingWithdraw,
    handleDeposit: handleDriftDepositFromHook,
    handleWithdraw: handleWithdrawFromHook,
    actualSolBalance,
    actualUsdcBalance,
    actualSendBalance,
    solPrice: solPriceFromHook,
    usdcPrice,
    sendPrice,
    depositStateDescription,
    clearDepositState,
    withdrawStateDescription,
    clearWithdrawState
  } = usePerpsBalances();

  // State for token selection in deposit modal
  const [selectedDepositToken, setSelectedDepositToken] = useState<TokenInfo>({
    symbol: 'USDC',
    name: 'USDC',
    address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    decimals: 6,
    logoURI: '',
  });
  const [isTokenSelectionModalVisible, setIsTokenSelectionModalVisible] = useState(false);

  // ✅ Monitor position changes to clear closing status when position is truly closed
  useEffect(() => {
    if (closingPositionInfo && positions) {
      // Check if the position we're tracking is still in the positions array
      const positionStillExists = positions.some(pos =>
        pos.marketIndex === closingPositionInfo.marketIndex &&
        !pos.isOptimistic // Only consider real positions, not optimistic ones
      );

      if (!positionStillExists) {
        console.log('✅ HomeScreen: Position closed successfully, clearing closing status');
        setClosingPositionInfo(null);
      }
    }
  }, [positions, closingPositionInfo]);

  // ✅ NEW: Clear closing position info when a new position is opened
  useEffect(() => {
    if (positions && positions.length > 0) {
      // Check if there are any optimistic positions (newly opened positions)
      const hasOptimisticPositions = positions.some(pos => pos.isOptimistic);

      if (hasOptimisticPositions && closingPositionInfo) {
        console.log('✅ HomeScreen: New position opened, clearing old closing status');
        setClosingPositionInfo(null);
      }
    }
  }, [positions, closingPositionInfo]);

  // ✅ REMOVED: Old polling state tracking - now using Redux for PnL modal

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
    solPrice,
    perpBalance,
    perpBalanceLoading,
    hasPerpUserAccount,
    isInitialized
  } = portfolioState;

  // ✅ FIXED: Use proper drift service state selectors
  const driftServiceReady = useAppSelector(selectIsDriftServiceReady);
  const hasDriftUserAccountFromService = useAppSelector(selectHasDriftUserAccount);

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

  // ✅ SAFETY CHECK: Ensure portfolio data gets loaded even if auth reducer failed
  useEffect(() => {
    // Wait a bit after wallet address is available, then check if we need to force refresh
    if (walletAddress && isLoggedIn) {
      const timeoutId = setTimeout(() => {
        const state = store.getState();
        const portfolioState = state.portfolio;
        
        // If we've been logged in for 2 seconds but still have no portfolio data, force refresh
        if (!portfolioState.isInitialized && 
            !portfolioState.heliusLoading && 
            !portfolioState.birdeyeLoading &&
            portfolioState.lastUpdated === null) {
          console.log('🚨 HomeScreen: SAFETY CHECK - Force refreshing portfolio data after 2s delay');
          dispatch(fetchAllPortfolioData(walletAddress));
        }
      }, 2000);
      
      return () => clearTimeout(timeoutId);
    }
  }, [walletAddress, isLoggedIn, dispatch]);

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

  // ✅ FIXED: Calculate spot wallet value using ONLY Birdeye data (eliminates race condition)
  const spotWalletValue = React.useMemo(() => {
    if (birdeyeData.tokens?.length > 0) {
      // Use all tokens from Birdeye including SOL - single source of truth
      return birdeyeData.tokens.reduce((total, token) => {
        return total + (token.balanceInUSD || 0);
      }, 0);
    }
    // Fallback to SOL + tokens calculation when Birdeye data not available
    const tokenValue = birdeyeData.tokens?.reduce((total, token) => {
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

  // ✅ NEW: Fetch drift account status from server immediately when HomeScreen appears
  React.useEffect(() => {
    if (isInitialized && !loading && walletAddress) {
      console.log('🌐 HomeScreen: HomeScreen loaded, immediately fetching drift account status from server for:', walletAddress.substring(0, 8) + '...');
      dispatch(fetchDriftAccountFromServer(walletAddress));
    }
  }, [isInitialized, loading, walletAddress, dispatch]);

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
    // Use free collateral as available collateral - this is the actual withdrawable amount
    setDriftAvailableCollateral(freeCollateral || 0);
    setDriftUtilizedCollateral(0); // This would need to be calculated if needed
    setDriftUnrealizedProfit(0); // This would need to be calculated if needed
    // ✅ REMOVED: setHasDriftUserAccount - now using Redux hasPerpUserAccount directly

    // Only consider drift loading if we don't have any perp data and it's actually loading
    const isDriftActuallyLoading = perpBalanceLoading && perpBalance === 0 && !hasPerpUserAccount;
    setIsDriftLoading(isDriftActuallyLoading);
  }, [hasPerpUserAccount, perpBalanceLoading, perpBalance, freeCollateral]); // Depend on perp balance and free collateral changes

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

  // ✅ DEFENSIVE HOLDINGS RENDERING: Phase 4 - Enhanced animation trigger with fallbacks
  const componentMountTime = useRef(Date.now());
  
  useEffect(() => {
    // ✅ PRIMARY CONDITION: Standard initialization check
    const standardCondition = !loading && isInitialized && portfolioTokensCount >= 0;
    
    // ✅ FALLBACK CONDITION: Show Holdings after reasonable delay even if initialization seems stuck
    const fallbackCondition = !loading && walletAddress && !isInitialized;
    const timeSinceMount = Date.now() - componentMountTime.current;
    const shouldUseFallback = fallbackCondition && timeSinceMount > 3000; // 3 second fallback
    
    // ✅ EMERGENCY CONDITION: Always show Holdings after 10 seconds if user is logged in
    const emergencyCondition = walletAddress && timeSinceMount > 10000; // 10 second emergency fallback
    
    // ✅ IMMEDIATE CONDITION: If we have wallet address and no obvious loading, show immediately
    const immediateCondition = walletAddress && !loading && portfolioTokensCount === undefined;
    
    if (standardCondition || shouldUseFallback || emergencyCondition || immediateCondition) {
      const reason = immediateCondition ? 'immediate' : 
                     emergencyCondition ? 'emergency' : 
                     (shouldUseFallback ? 'fallback' : 'standard');
      console.log(`✅ HomeScreen: Showing Holdings section (${reason} condition)`, {
        loading,
        isInitialized,
        portfolioTokensCount,
        timeSinceMount: Math.round(timeSinceMount / 1000) + 's'
      });
      
      // ✅ CRITICAL FIX: Show immediately when standard condition is met (data is ready)
      const shouldShowImmediately = standardCondition || emergencyCondition || immediateCondition;
      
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
      }, shouldShowImmediately ? 0 : 300); // No delay when data is ready

      return () => clearTimeout(timer);
    }
  }, [
    portfolioTokensCount, 
    loading, 
    isInitialized, 
    walletAddress,
    holdingsSectionOpacity, 
    holdingsSectionTranslateY
  ]);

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

  // Handle cross margin info modal
  const openCrossMarginModal = useCallback(() => {
    setIsCrossMarginModalVisible(true);
  }, []);

  // Handle deposit - directly open Privy's funding UI with browser session management
  const handleDeposit = useCallback(async () => {
    if (!walletAddress) {
      console.warn('No wallet address available for funding');
      return;
    }

    // Check if we can start a funding session
    if (!browserSessionManager.canStartSession('funding')) {
      const status = browserSessionManager.getStatus();
      console.warn('Cannot start funding session due to conflicts:', status);
      showToast('Please close any open browsers and try again', true, false);
      return;
    }

    // Register the funding session
    const sessionId = `funding-${Date.now()}`;
    console.log('[HomeScreen] Attempting to register funding session:', sessionId);
    if (!browserSessionManager.registerSession(sessionId, 'funding', 'HomeScreen')) {
      console.warn('[HomeScreen] Failed to register funding session');
      showToast('Another process is using the browser. Please try again.', true, false);
      return;
    }
    console.log('[HomeScreen] Successfully registered funding session:', sessionId);

    try {
      console.log('Opening Privy funding UI for wallet:', walletAddress);

      // Add a small delay to ensure session is properly registered
      await new Promise(resolve => setTimeout(resolve, 100));

      const result = await fundWallet({
        address: walletAddress,
        amount: '0.1', // Default amount, user can change in Privy's UI
      });

      console.log('Funding flow completed successfully:', result);
      showToast('Funding completed successfully', false, true);
    } catch (error: any) {
      console.error('Funding error:', error);

      // Handle browser session conflicts specifically
      if (error.message?.includes('Another web browser is already open') ||
        error.message?.includes('openAuthSessionAsync')) {
        console.log('Browser conflict detected, attempting retry after delay...');

        // Show user-friendly message
        showToast('Please wait, preparing funding flow...', false, false);

        // Wait for any active browser sessions to close
        setTimeout(async () => {
          try {
            console.log('Retrying Privy funding flow...');
            await fundWallet({
              address: walletAddress,
              amount: '0.1',
            });
            console.log('Retry funding flow completed');
            showToast('Funding flow opened successfully', false, true);
          } catch (retryError: any) {
            console.error('Retry funding error:', retryError);
            if (!retryError.message?.includes('cancelled') && !retryError.message?.includes('canceled')) {
              showToast('Unable to open funding flow. Please try again in a moment.', true, false);
            }
          }
        }, 2000); // Wait 2 seconds for other browser sessions to close

        return; // Don't show the generic error message below
      }

      // Log error instead of showing disruptive alert for other errors
      if (!error.message?.includes('cancelled') && !error.message?.includes('canceled')) {
        console.warn('Funding failed:', error.message || 'Failed to open funding flow');
        showToast('Funding flow failed. Please try again.', true, false);
      }
    } finally {
      // Always unregister the session when done
      console.log('[HomeScreen] Unregistering funding session:', sessionId);
      browserSessionManager.unregisterSession(sessionId);
    }
  }, [walletAddress, fundWallet, showToast]);

  // Handle token press - open token details sheet - optimized with stable references
  const handleTokenPress = useCallback((token: any) => {
    // Prevent re-entrant presses from triggering multiple openings
    if (isOpeningTokenDetailsRef.current || isTokenDetailsVisible) {
      return;
    }
    isOpeningTokenDetailsRef.current = true;
    // Keep logs lightweight to avoid expensive serialization of large objects
    console.log('Token pressed:', token?.symbol, token?.address);
    console.log('Token change24hPercent:', token?.change24hPercent);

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

    // Release the guard shortly after scheduling the open
    setTimeout(() => {
      isOpeningTokenDetailsRef.current = false;
    }, 300);
  }, [solPrice, isTokenDetailsVisible]);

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
    if (value > 0) return COLORS.neonGreen;
    if (value < 0) return COLORS.neonRed;
    return COLORS.greyMid;
  };

  const getProfitPrefix = (value: number): string => {
    if (isNaN(value) || value === null || value === undefined) return '';
    if (value > 0) return '+';
    if (value < 0) return '-';
    return '';
  };

  const handleDriftDeposit = () => {
    // Open deposit modal directly on HomeScreen instead of navigating
    console.log('Opening deposit modal on HomeScreen...');
    setIsDepositModalVisible(true);
  };

  const handleTransferToSpot = () => {
    // Open withdraw modal directly on HomeScreen instead of navigating
    console.log('Opening withdraw modal on HomeScreen...');
    setIsWithdrawModalVisible(true);
  };

  // Account creation handlers (removed - now handled in Holdings component)

  // Account creation logic (moved to Holdings component)

  const handleCashPress = () => {
    setIsCashDrawerVisible(true);
  };

  // ✅ REMOVED: Old global variable logic - now using Redux for PnL modal

  const handlePricesUpdated = (marketIndex: number, stopLoss: number | null, takeProfit: number | null, immediate = false) => {
    console.log('Position prices updated:', { marketIndex, stopLoss, takeProfit, immediate });

    if (immediate) {
      // ✅ IMMEDIATE TP/SL UPDATES: No delay for immediate updates from StopLossScreen
      console.log('🎯 Executing immediate position refresh in HomeScreen (TP/SL update)');
      if (walletAddress) {
        dispatch(fetchUserPositions({ walletAddress, forceRefresh: true, source: 'manual' }));
      }
    } else {
      // Regular delayed refresh for other price updates
      console.log('Refreshing positions in HomeScreen after price update with delay...');
      // Add 2 second delay to allow API to reflect new trigger orders
      setTimeout(() => {
        console.log('Executing delayed position refresh in HomeScreen');
        if (walletAddress) {
          dispatch(fetchUserPositions({ walletAddress, forceRefresh: true, source: 'background' }));
        }
      }, 2000);
    }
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

      // Call the actual close position function (which now uses PositionPollingManager)
      console.log('🟡 Calling handleClosePositionHook with marketIndex:', marketIndex);
      const result = await handleClosePositionHook(marketIndex);
      console.log('🟡 handleClosePositionHook result:', result);

      if (result.success) {
        // ✅ FIXED: Don't show immediate PnL modal with inaccurate data
        // Instead, let the PositionPollingManager handle detection and show accurate celebration
        console.log('✅ HomeScreen: Position close initiated, celebration will be handled by polling detection');

        // ✅ NEW: Show immediate feedback toast instead of modal
        if (walletAddress && positionToClose) {
          const closeMessage = `Closing ${positionToClose.direction.toLowerCase()} ${positionToClose.market}-perp${positionToClose.currentPrice && positionToClose.currentPrice > 0 ? ` at ~$${positionToClose.currentPrice.toFixed(2)}` : ''}`;
          const tokenImageUri = getTokenImageUrl(positionToClose.market);
          showToast(closeMessage, false, true, tokenImageUri);
          console.log('🔄 HomeScreen: Showing immediate closing feedback toast');
        }

        // ✅ NEW: PositionPollingManager handles close verification automatically
        console.log('✅ HomeScreen: Position close verification handled by PositionPollingManager');

        // Set simple closing status - PositionPollingManager will handle position detection
        setClosingPositionInfo({
          marketIndex,
          status: 'processing'
        });

        // Clear any existing old polling (cleanup)
        if (closingPositionPollingRef.current) {
          clearTimeout(closingPositionPollingRef.current);
          closingPositionPollingRef.current = null;
        }

        return { success: true, message: 'Position closing initiated' };
      } else {
        // Handle failure
        setClosingPositionInfo(null);
        const tokenImageUri = positionToClose ? getTokenImageUrl(positionToClose.market) : undefined;
        showToast(result.message || 'Failed to close position', true, false, tokenImageUri);
        return result;
      }
    } catch (error) {
      console.error('❌ HomeScreen: Error in handleClosePosition:', error);
      setClosingPositionInfo(null);
      const tokenImageUri = positionToClose ? getTokenImageUrl(positionToClose.market) : undefined;
      showToast(error instanceof Error ? error.message : 'Failed to close position', true, false, tokenImageUri);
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
      await dispatch(fetchUserPositions({ walletAddress, forceRefresh: true, source: 'background' }));
    }
  };

  // Add focus effect to automatically refresh positions when returning to screen
  useFocusEffect(
    useCallback(() => {
      if (walletAddress && activeHoldingsTab === 'perps' && driftServiceReady && hasDriftUserAccountFromService) {
        console.log('🔄 HomeScreen focused - refreshing positions automatically');
        dispatch(fetchUserPositions({ walletAddress, forceRefresh: false }));
      }
    }, [dispatch, walletAddress, activeHoldingsTab, driftServiceReady, hasDriftUserAccountFromService])
  );

  // ✅ ENHANCED: Auto-fetch positions when drift service becomes ready and user is on perps tab
  useEffect(() => {
    const autoFetchAndStartPolling = async () => {
      if (walletAddress &&
        driftServiceReady &&
        hasDriftUserAccountFromService &&
        activeHoldingsTab === 'perps' &&
        !isDriftInitializing) {
        console.log('🚀 HomeScreen: Drift service became ready, auto-fetching positions for perps tab');

        // Fetch positions first
        const resultAction = await dispatch(fetchUserPositions({ walletAddress, forceRefresh: true, source: 'initial' }));

        // ✅ CRITICAL FIX: Start polling after positions are loaded
        if (fetchUserPositions.fulfilled.match(resultAction)) {
          const positions = resultAction.payload.positions || [];
          const realPositionCount = positions.filter((pos: any) => !pos.isOptimistic).length;

          console.log(`📊 HomeScreen: Auto-fetch completed, found ${realPositionCount} real positions`);

          const totalPositionCount = positions.length;
          if (totalPositionCount > 0) {
            console.log(`🚀 HomeScreen: Auto-starting 100ms polling for ${totalPositionCount} positions (${realPositionCount} real, ${totalPositionCount - realPositionCount} optimistic) after auto-fetch`);
            const { simplePositionPoller } = require('@/shared/services/simplePositionPoller');
            simplePositionPoller.startPolling(walletAddress, totalPositionCount);
          } else {
            console.log('ℹ️ HomeScreen: No positions found after auto-fetch, polling not started');
          }
        }
      }
    };

    autoFetchAndStartPolling();
  }, [dispatch, walletAddress, driftServiceReady, hasDriftUserAccountFromService, activeHoldingsTab, isDriftInitializing]);

  // ✅ NEW: Handle drift service ready transition while user is on perps tab (HomeScreen)
  const prevDriftServiceReadyHome = useRef(driftServiceReady);
  const prevIsDriftInitializingHome = useRef(isDriftInitializing);

  useEffect(() => {
    const wasInitializing = prevIsDriftInitializingHome.current;
    const wasServiceReady = prevDriftServiceReadyHome.current;

    // Detect when drift service just became ready and initialization completed
    const justBecameReady = !wasServiceReady && driftServiceReady && wasInitializing && !isDriftInitializing;

    if (justBecameReady && walletAddress && activeHoldingsTab === 'perps' && hasDriftUserAccountFromService) {
      console.log('🚀 HomeScreen: Detected drift service ready transition while on perps tab - triggering immediate position fetch');

      // Immediate fetch when service becomes ready while user is waiting on perps tab
      dispatch(fetchUserPositions({ walletAddress, forceRefresh: true, source: 'initial' })).then((resultAction) => {
        if (fetchUserPositions.fulfilled.match(resultAction)) {
          const positions = resultAction.payload.positions || [];
          const realPositionCount = positions.filter((pos: any) => !pos.isOptimistic).length;

          console.log(`📊 HomeScreen: Transition fetch completed, found ${realPositionCount} real positions`);

          const totalPositionCount = positions.length;
          if (totalPositionCount > 0) {
            console.log(`🚀 HomeScreen: Starting 100ms polling for ${totalPositionCount} positions (${realPositionCount} real, ${totalPositionCount - realPositionCount} optimistic) after transition`);
            const { simplePositionPoller } = require('@/shared/services/simplePositionPoller');
            simplePositionPoller.startPolling(walletAddress, totalPositionCount);
          }
        }
      });
    }

    // Update refs for next comparison
    prevDriftServiceReadyHome.current = driftServiceReady;
    prevIsDriftInitializingHome.current = isDriftInitializing;
  }, [driftServiceReady, isDriftInitializing, walletAddress, activeHoldingsTab, hasDriftUserAccountFromService, dispatch]);

  // Modal close handlers
  const handleCloseDepositModal = () => {
    setIsDepositModalVisible(false);
    if (clearDepositState) {
      clearDepositState();
    }
  };

  const handleCloseWithdrawModal = () => {
    setIsWithdrawModalVisible(false);
    if (clearWithdrawState) {
      clearWithdrawState();
    }
  };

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
    <View style={{ flex: 1, backgroundColor: COLORS.backgroundHomeScreen }}>
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <BackgroundEffects />

        <AppHeader
          showBackButton={false}
          showWalletCircle={true}
          showDefaultRightIcons={false}
          showQrScanner={true}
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
          }>
          {/* Net Worth Section */}
          <View style={styles.netWorthSection}>
            <Text style={styles.netWorthLabel}>{t('home.netWorth')}</Text>

            {/* Container for smooth transition between shimmer and net worth value */}
            <View
              style={{
                height: 70,
                justifyContent: 'center',
                alignItems: 'center',
                marginVertical: 0,
              }}>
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
                    pointerEvents={
                      loading && !showNetWorthShimmer ? 'auto' : 'none'
                    }>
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
                    pointerEvents={!loading ? 'auto' : 'none'}>
                    <Text style={styles.netWorthValue}>
                      ${displayTotalValue.toFixed(2)}
                    </Text>
                  </Animated.View>
                </>
              )}
            </View>

            {/* Fixed height container for loading indicator to prevent layout shifts */}
            <View
              style={{
                height: 20,
                justifyContent: 'center',
                alignItems: 'center',
                marginBottom: 12,
              }}>
              <BalanceLoadingIndicator
                show={
                  (perpBalanceLoading &&
                    isInitialAppLoad &&
                    !showNetWorthShimmer &&
                    (spotWalletValue > 0 || stableSpotBalance > 0)) ||
                  perpLoadingCompleted
                }
                message={'setting up your perps account'}
                isComplete={perpLoadingCompleted}
                onComplete={() => {
                  console.log(
                    'Initial perps account setup animation completed!',
                  );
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
                marginTop: 36,
              },
            ]}>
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
              // BalanceSection props - use stable cached values
              spotBalance={stableSpotBalance}
              perpBalance={stablePerpBalance}
              balanceSectionLoading={balanceSectionIsLoading}
              // Position closing props
              onClosePosition={handleClosePosition}
              getClosingStatusForPosition={getClosingStatusForPosition}
              onDismissClosingStatus={handleDismissClosingStatus}
              onRefreshClosingStatus={handleRefreshClosingStatus}
              // Account creation (now handled internally by Holdings)
              solBalance={solBalance}
              // Cross margin modal handler
              onOpenCrossMarginModal={openCrossMarginModal}
              // ✅ NEW: Pass chart ref for immediate position removal (null for HomeScreen since it doesn't have a chart)
              chartRef={null}
            />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>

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
        externalSetModalVisible={visible => {
          setIsSendModalVisible(visible);
          // Clear preselected token and reset all states when modal closes
          if (!visible) {
            setPreselectedToken(null);
            setScannedRecipientAddress('');
            // Also ensure token selection modal is closed
            setIsTokenSelectionVisible(false);
          }
        }}
        preselectedToken={preselectedToken}
        recipientAddress={scannedRecipientAddress}
        onTransferComplete={() => {
          // Refresh portfolio data when transfer completes
          console.log('🔄 HomeScreen: Transfer completed, refreshing portfolio data');
          if (walletAddress) {
            dispatch(fetchAllPortfolioData(walletAddress));
            // Also invalidate cache to ensure fresh data
            dispatch(invalidatePortfolioCache());
          }
        }}
      />

      {/* Token Selection Modal for Send Flow */}
      <SelectPortfolioTokenModal
        visible={isTokenSelectionVisible}
        onClose={handleCloseTokenSelection}
        onTokenSelected={handleSendTokenSelected}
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

      {/* Deposit Modal */}
      <DepositModal
        visible={isDepositModalVisible}
        onClose={handleCloseDepositModal}
        hasUserAccount={hasPerpUserAccount}
        onDeposit={async (amount: string | BN, token: TokenInfo) => {
          console.log('🎯 HomeScreen onDeposit called with:', {
            amount: BN.isBN(amount) ? `BN(${amount.toString()})` : amount,
            token: token.symbol,
          });

          // Handle both BN and string amounts
          let numericAmount: number;

          if (BN.isBN(amount)) {
            // For USDC: Convert BN lamports to decimal amount
            const { lamportsToUsdc } = require('@/shared/utils/precisionMath');
            numericAmount = parseFloat(lamportsToUsdc(amount));
            console.log('✅ BN amount converted to decimal:', {
              lamports: amount.toString(),
              decimal: numericAmount,
              token: token.symbol,
            });
          } else {
            // For other tokens: Parse string amount
            numericAmount = parseFloat(amount);
            if (isNaN(numericAmount)) {
              console.error('❌ Invalid string amount entered:', amount);
              throw new Error('Invalid amount entered.');
            }
            console.log('✅ String amount validated:', numericAmount);
          }

          console.log('🔄 Calling handleDriftDepositFromHook...');

          try {
            const result = await handleDriftDepositFromHook(numericAmount, token);
            console.log('📤 handleDriftDepositFromHook completed with result:', result);
            return result;
          } catch (error) {
            console.error('❌ HomeScreen onDeposit caught error:', error);
            throw error;
          }
        }}
        isProcessingDeposit={isProcessingDeposit}
        depositStateDescription={depositStateDescription}
        clearDepositState={clearDepositState}
        selectedToken={selectedDepositToken}
        onSelectToken={setSelectedDepositToken}
        onOpenTokenSelection={() => setIsTokenSelectionModalVisible(true)}
        tokenImages={TOKEN_IMAGES}
        tokenPrices={{
          SOL: solPriceFromHook || solPrice,
          USDC: usdcPrice,
          SEND: sendPrice,
        }}
      />

      {/* Token Selection Modal for Deposit */}
      <TokenSelectionModal
        visible={isTokenSelectionModalVisible}
        onClose={() => setIsTokenSelectionModalVisible(false)}
        onSelectToken={(token: TokenInfo) => {
          setSelectedDepositToken(token);
          setIsTokenSelectionModalVisible(false);
        }}
        walletBalances={{
          SOL: {
            balance: actualSolBalance.toString(),
            usdValue: actualSolBalance * (solPriceFromHook || solPrice),
          },
          USDC: {
            balance: actualUsdcBalance,
            usdValue: parseFloat(actualUsdcBalance) || 0,
          },
          SEND: {
            balance: actualSendBalance,
            usdValue: parseFloat(actualSendBalance) * sendPrice,
          },
        }}
        tokenImages={TOKEN_IMAGES}
        title="Choose Preferred Token"
        isWithdraw={false}
        tokenOptions={DEPOSIT_TOKENS}
      />

      {/* Withdraw Modal */}
      <WithdrawModal
        visible={isWithdrawModalVisible}
        onClose={handleCloseWithdrawModal}
        onWithdraw={async (amountLamports: BN) => {
          console.log(
            '🎯 HomeScreen onWithdraw called with precise lamports amount:',
            amountLamports.toString(),
          );

          const { lamportsToUsdc } = require('@/shared/utils/precisionMath');
          const decimalAmount = parseFloat(lamportsToUsdc(amountLamports));
          console.log('📊 Equivalent USDC amount:', decimalAmount);

          if (amountLamports.isZero()) {
            console.error('❌ Invalid amount: zero lamports');
            throw new Error('Invalid amount entered.');
          }

          console.log('🔄 Calling handleWithdrawFromHook for USDC...');

          try {
            const usdcToken: TokenInfo = {
              address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
              symbol: 'USDC',
              name: 'USDC',
              decimals: 6,
              logoURI: '',
            };
            const result = await handleWithdrawFromHook(amountLamports, usdcToken);
            console.log('📤 handleWithdrawFromHook completed with result:', result);
            return result;
          } catch (error) {
            console.error('❌ HomeScreen onWithdraw caught error:', error);
            throw error;
          }
        }}
        isProcessingWithdraw={isProcessingWithdraw}
        balance={perpBalanceFromHook || stablePerpBalance}
        balanceRaw={perpBalanceRaw}
        freeCollateral={freeCollateral}
        freeCollateralRaw={freeCollateralRaw}
        withdrawStateDescription={withdrawStateDescription}
        clearWithdrawState={clearWithdrawState}
      />

      {/* ✅ REMOVED: Local CustomToast - now using global MultiToastManager only */}

      {/* ✅ REMOVED: Local PnL modal instance - now handled globally */}
      {/* PnL modal is now managed by GlobalPnLModalManager to prevent multiple instances */}

      {/* Cross Margin Info Modal */}
      <Modal
        transparent={true}
        visible={isCrossMarginModalVisible}
        animationType="fade"
        onRequestClose={() => setIsCrossMarginModalVisible(false)}>
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 10,
          }}>
          <View
            style={{
              backgroundColor: COLORS.lightBackground,
              borderRadius: 20,
              margin: 20,
              maxWidth: 340,
              width: '90%',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 10 },
              shadowOpacity: 0.3,
              shadowRadius: 20,
              elevation: 20,
              borderWidth: 1,
              borderColor: COLORS.brandPrimaryBorder,
            }}>
            <LinearGradient
              colors={[
                'transparent',
                COLORS.brandPrimaryLight,
                COLORS.brandPrimaryMedium,
                COLORS.brandPrimaryLight,
                'transparent',
              ]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{
                borderRadius: 20,
                padding: 24,
                alignItems: 'center',
              }}>
              {/* Shield Icon */}
              <View
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 30,
                  backgroundColor: COLORS.brandPrimaryLight,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 12,
                }}>
                <Icons.GreenShield width={40} height={40} />
              </View>

              {/* Title */}
              <Text
                style={{
                  fontSize: 20,
                  fontWeight: 'bold',
                  marginBottom: 8,
                  textAlign: 'center',
                  color: COLORS.white,
                }}>
                Protected by Cross Margin
              </Text>

              {/* Description */}
              <Text
                style={{
                  fontSize: 14,
                  textAlign: 'center',
                  marginBottom: 24,
                  color: 'rgba(255, 255, 255, 0.8)',
                  lineHeight: 20,
                }}>
                Available wallet funds may support your positions to reduce
                liquidation risk.
              </Text>

              {/* Button */}
              <TouchableOpacity
                style={{
                  backgroundColor: COLORS.brandPrimary,
                  paddingHorizontal: 32,
                  paddingVertical: 14,
                  borderRadius: 12,
                  minWidth: 120,
                  alignItems: 'center',
                }}
                onPress={() => setIsCrossMarginModalVisible(false)}>
                <Text
                  style={{
                    color: COLORS.backgroundHomeScreen,
                    fontSize: 16,
                    fontWeight: '600',
                  }}>
                  Continue Trading
                </Text>
              </TouchableOpacity>
            </LinearGradient>
          </View>
        </View>
      </Modal>

      {/* Account Creation Drawer (removed - now handled in Holdings component) */}
    </View>
  );
}