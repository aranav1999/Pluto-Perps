import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Animated, Easing } from 'react-native';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from '@react-navigation/native';
import LottieView from 'lottie-react-native';
import { BlurView } from 'expo-blur';

import { SwipeableTokenItem } from '../SwipeableTokenItem';
import { BalanceSection } from './BalanceSection';
import { PerpPositionCard } from './PerpPositionCard';
import { styles } from '../HomeScreen.styles';
import dogWakingAnimation from '@/assets/animation/dog-waking.json';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { BirdeyeToken } from '@/shared/state/portfolio/reducer';
import { usePerpsPositions } from '@/screens/perps/hooks/usePerpsPositions';
import { usePerpsData } from '@/screens/perps/hooks/usePerpsData';
import { HoldingsListShimmer, PerpsCashShimmer } from '@/shared/components';

import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { positionPollingManager } from '@/shared/services/positionPollingManager';
import { PollingState } from '@/shared/state/perpsPositions/pollingTypes';
import { fetchUserPositions } from '@/shared/state/perpsPositions';
import { selectIsDriftServiceReady, selectHasDriftUserAccount } from '@/shared/state/driftService/selectors';

interface VisibleToken extends BirdeyeToken {
  _stableKey: string;
}

interface HoldingsProps {
  activeTab: 'holdings' | 'perps';
  setActiveTab: (tab: 'holdings' | 'perps') => void;
  tokens: BirdeyeToken[];
  visibleTokens: VisibleToken[];
  onTokenPress: (token: any) => void;
  onManageTokens: () => void;
  isDriftLoading: boolean;
  hasDriftUserAccount: boolean;
  driftAvailableCollateral: number;
  driftUtilizedCollateral: number;
  driftUnrealizedProfit: number;
  onDriftDeposit: () => void;
  onTransferToSpot: () => void;
  onCashPress: () => void;
  formatUsd: (value: number) => string;
  getProfitColor: (value: number) => string;
  getProfitPrefix: (value: number) => string;
  onPricesUpdated?: (marketIndex: number, stopLoss: number | null, takeProfit: number | null) => void;
  showToast: (message: string, isError?: boolean, showLoading?: boolean, isSuccess?: boolean) => void;
  hideToast: () => void;
  // BalanceSection props
  spotBalance: number;
  perpBalance: number;
  balanceSectionLoading: boolean;
  // Position closing props
  onClosePosition: (marketIndex: number, positionData?: any) => Promise<{ success: boolean; message?: string }>;
  getClosingStatusForPosition: (marketIndex: number) => 'closing' | 'processing' | 'finalizing' | 'updating' | undefined;
  onDismissClosingStatus: () => void;
  onRefreshClosingStatus: () => Promise<void>;
  // NEW: Account creation props
  onCreateAccount: () => void;
  isCreatingAccount: boolean;
  accountCreationStep?: string;
  solBalance: number;
}

export const Holdings: React.FC<HoldingsProps> = React.memo(({
  activeTab,
  setActiveTab,
  tokens,
  visibleTokens,
  onTokenPress,
  onManageTokens,
  isDriftLoading,
  hasDriftUserAccount,
  driftAvailableCollateral,
  driftUtilizedCollateral,
  driftUnrealizedProfit,
  onDriftDeposit,
  onTransferToSpot,
  onCashPress,
  formatUsd,
  getProfitColor,
  getProfitPrefix,
  onPricesUpdated,
  showToast,
  hideToast,
  // BalanceSection props
  spotBalance,
  perpBalance,
  balanceSectionLoading,
  // Position closing props
  onClosePosition,
  getClosingStatusForPosition,
  onDismissClosingStatus,
  onRefreshClosingStatus,
  // NEW: Account creation props
  onCreateAccount,
  isCreatingAccount,
  accountCreationStep,
  solBalance,
}) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const slideAnim = useRef(new Animated.Value(0)).current;
  const holdingsOpacity = useRef(new Animated.Value(1)).current; // Opacity for holdings content
  const perpsOpacity = useRef(new Animated.Value(0)).current; // Opacity for perps content
  const holdingsSlide = useRef(new Animated.Value(0)).current; // Slight horizontal movement for holdings
  const perpsSlide = useRef(new Animated.Value(20)).current; // Reduced slide distance for perps (starts off-screen)
  const [containerWidth, setContainerWidth] = useState(0);
  const CONTAINER_PADDING = 6; // 3px padding on each side of tabContainer

  // Gesture handling state
  const [isGestureActive, setIsGestureActive] = useState(false);
  const isTabSwitching = useRef(false);

  // ✅ Get wallet address from Redux  
  const walletAddress = useAppSelector(state => state.auth.address);

  // Get drift service state from Redux to determine if drift is initializing
  const isDriftInitializing = useAppSelector(state => state.portfolio.perpBalanceLoading);

  // ✅ FIXED: Use proper drift service state selectors
  const driftServiceReady = useAppSelector(selectIsDriftServiceReady);
  const hasDriftUserAccountFromService = useAppSelector(selectHasDriftUserAccount);

  // ✅ CONSERVATIVE APPROACH: Only trust Redux state for account status
  // This prevents the "Create Account" button from disappearing incorrectly
  // when drift service is available but user doesn't actually have an account

  // Get balance refresh functions
  const { refreshPerpBalanceOnly, refreshAllData } = useBalanceRefresh();

  // Get markets data for positions - memoized to prevent unnecessary re-renders
  const { markets } = usePerpsData();

  // Memoize markets to prevent unnecessary re-renders from object recreation
  const stableMarkets = useMemo(() => markets, [markets]);

  // Get portfolio state for initialization checking
  const portfolioState = useAppSelector((state) => state.portfolio);
  const { isInitialized } = portfolioState;

  // Only initialize positions hook if drift service is ready and we're on perps tab
  const shouldInitializePositions = activeTab === 'perps' && driftServiceReady && !isDriftInitializing;

  // ✅ NEW: Use the enhanced perps positions hook with polling state
  const { 
    handleClosePosition: handleClosePositionHook, 
    positions,
    isLoadingPositions,
    fetchUserPositions: fetchUserPositionsFromHook,
    realPositionCount,
    pollingState,
    positionCount
  } = usePerpsPositions();

  // Determine if we should show skeleton for perps tab
  // ✅ FIXED: Don't show skeleton during close verification - let position cards show their own shimmers
  const showPerpsTabSkeleton = activeTab === 'perps' && (isDriftInitializing || !driftServiceReady) && pollingState !== PollingState.CLOSE_VERIFICATION;

  // ✅ REMOVED: PnL modal handling - now fully managed globally
  // The GlobalPnLModalManager handles all modal logic
  // This prevents any interference with the global modal state

  // ✅ REMOVED: PnL modal handlers - now fully managed by GlobalPnLModalManager

  const fetchPositionsWrapper = useCallback(async (forceRefresh: boolean) => {
    try {
      // ✅ FIXED: Pass forceRefresh parameter to fetch fresh data
      await fetchUserPositionsFromHook(forceRefresh);

      // A short delay to allow Redux state to propagate
      await new Promise(resolve => setTimeout(resolve, 500));

      // Get the fresh state directly from the store
      const { store } = require('@/shared/state/store');
      const state = store.getState();
      const walletAddress = state.auth.address;
      if (walletAddress) {
        return state.perpsPositions.positions[walletAddress] || [];
      }
      return [];
    } catch (error) {
      console.error('Error fetching positions in wrapper:', error);
      return undefined;
    }
  }, [fetchUserPositionsFromHook]);

  // ✅ FIXED: Simplified manual refresh with better debugging
  const handleRefreshPositions = useCallback(async () => {
    console.log(`🔄 Holdings: Manual refresh button pressed`, {
      hasDriftUserAccount,
      driftServiceReady,
      isDriftInitializing,
      walletAddress: walletAddress?.substring(0, 8)
    });

    // ✅ SIMPLIFIED: Only check essential conditions
    if (!walletAddress) {
      console.log('⏭️ Holdings: No wallet address, skipping refresh');
      return;
    }

    if (!fetchUserPositionsFromHook) {
      console.log('⏭️ Holdings: No fetchUserPositions function, skipping refresh');
      return;
    }

    console.log(`🔄 Holdings: Manual refresh triggered (forcing fresh data)`);

    try {
      await fetchUserPositionsFromHook(true); // ✅ FIXED: Force refresh for manual action
      console.log(`✅ Holdings: Manual refresh completed with fresh data`);

      // ✅ NEW: Ensure polling is active after refresh
      if (positions && positions.length > 0) {
        const { positionPollingManager } = require('@/shared/services/positionPollingManager');
        positionPollingManager.ensurePollingActive(walletAddress, positions.length);
        console.log(`🔄 Holdings: Ensured polling is active for ${positions.length} positions`);
      }
    } catch (error) {
      console.error(`❌ Holdings: Error during manual refresh:`, error);
    }
  }, [walletAddress, fetchUserPositionsFromHook, hasDriftUserAccount, driftServiceReady, isDriftInitializing]);

  // ✅ REMOVED: Auto-refresh monitoring and polling state effects
  // All automatic refreshing is now handled by PositionPollingManager

  // Auto-fetch all data on component mount and wallet change
  useEffect(() => {
    if (walletAddress && !isInitialized) {
      console.log('🚀 Holdings: Auto-fetching all portfolio data for wallet:', walletAddress);
      // Use the comprehensive refresh hook which includes spot and perp data
      refreshAllData();
    }
  }, [walletAddress, isInitialized, refreshAllData]);

  // Add focus effect to automatically refresh positions when returning to screen and on perps tab
  useFocusEffect(
    useCallback(() => {
      if (walletAddress && activeTab === 'perps') {
        console.log('🔄 Holdings focused - refreshing positions automatically');
        dispatch(fetchUserPositions({ walletAddress, forceRefresh: false }));
      }
    }, [dispatch, walletAddress, activeTab])
  );

  // ✅ NEW: Auto-fetch positions when drift service becomes ready and user is on perps tab
  useEffect(() => {
    const autoFetchAndStartPolling = async () => {
      if (walletAddress && 
          driftServiceReady && 
          hasDriftUserAccountFromService && 
          activeTab === 'perps' && 
          !isDriftInitializing) {
        console.log('🚀 Holdings: Drift service became ready, auto-fetching positions for perps tab');
        
        // Fetch positions first
        const resultAction = await dispatch(fetchUserPositions({ walletAddress, forceRefresh: true }));
        
        // ✅ CRITICAL FIX: Start polling after positions are loaded
        if (fetchUserPositions.fulfilled.match(resultAction)) {
          const positions = resultAction.payload.positions || [];
          const realPositionCount = positions.filter(pos => !pos.isOptimistic).length;
          
          console.log(`📊 Holdings: Auto-fetch completed, found ${realPositionCount} real positions`);
          
          if (realPositionCount > 0) {
            console.log(`🚀 Holdings: Auto-starting polling for ${realPositionCount} positions after auto-fetch`);
            const { positionPollingManager } = require('@/shared/services/positionPollingManager');
            positionPollingManager.ensurePollingActive(walletAddress, realPositionCount);
          } else {
            console.log('ℹ️ Holdings: No positions found after auto-fetch, polling not started');
          }
        }
      }
    };
    
    autoFetchAndStartPolling();
  }, [dispatch, walletAddress, driftServiceReady, hasDriftUserAccountFromService, activeTab, isDriftInitializing]);

  // ✅ NEW: Get polling status message for UI feedback
  const getPollingStatusMessage = useCallback(() => {
    if (!hasDriftUserAccount || !driftServiceReady) return null;

    switch (pollingState) {
      case PollingState.ORDER_VERIFICATION:
        return 'Verifying new order...';
      case PollingState.CLOSE_VERIFICATION:
        return 'Verifying position closure...';
      case PollingState.POSITION_MONITORING:
        return realPositionCount > 0 ? `Monitoring ${realPositionCount} position${realPositionCount > 1 ? 's' : ''}` : null;
      case PollingState.IDLE:
      default:
        return null;
    }
  }, [pollingState, realPositionCount, hasDriftUserAccount, driftServiceReady]);

  // ✅ NEW: Balance refresh coordination with polling manager
  useEffect(() => {
    if (activeTab === 'perps' && realPositionCount > 0) {
      // Only refresh balance when we have positions and are on perps tab
      // The position polling will handle position updates automatically
      console.log('💰 Coordinating balance refresh with position polling');
    }
  }, [activeTab, realPositionCount]);

  // Memoize the tab animation effect
  useEffect(() => {
    if (containerWidth > 0) {
      // Calculate available width inside the container (excluding padding)
      const availableWidth = containerWidth - CONTAINER_PADDING;
      const tabWidth = availableWidth / 2;
      const targetValue = activeTab === 'holdings' ? 0 : tabWidth;

      Animated.spring(slideAnim, {
        toValue: targetValue,
        useNativeDriver: true,
        tension: 70,
        friction: 12,
      }).start();
    }
  }, [activeTab, containerWidth, slideAnim]);

  // Cross-fade animation effect
  useEffect(() => {
    if (!isGestureActive) {
      // Set tab switching flag
      isTabSwitching.current = true;
      
      // Fast cross-fade with subtle slide between content
      if (activeTab === 'holdings') {
        // Fade in holdings, fade out perps with slight slide
        Animated.parallel([
          Animated.spring(holdingsOpacity, {
            toValue: 1,
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(perpsOpacity, {
            toValue: 0,
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(holdingsSlide, {
            toValue: 0,
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(perpsSlide, {
            toValue: 20, // Reduced slide distance
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
        ]).start(() => {
          isTabSwitching.current = false;
        });
      } else {
        // Fade in perps, fade out holdings with slight slide
        Animated.parallel([
          Animated.spring(holdingsOpacity, {
            toValue: 0,
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(perpsOpacity, {
            toValue: 1,
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(holdingsSlide, {
            toValue: -20, // Reduced slide distance
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(perpsSlide, {
            toValue: 0,
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
        ]).start(() => {
          isTabSwitching.current = false;
        });
      }
    }
  }, [activeTab, holdingsOpacity, perpsOpacity, holdingsSlide, perpsSlide, isGestureActive]);

  // Pan gesture handler for smooth cross-fade
  const onGestureEvent = useCallback((event: any) => {
    if (isTabSwitching.current) return;
    
    const { translationX } = event.nativeEvent;
    const swipeThreshold = 80; // Reduced for more responsive gestures
    
    // Calculate progress based on swipe direction and current tab
    // Note: activeOffsetX already ensures we only get gestures > 35px
    let progress = 0;
    
    if (activeTab === 'holdings') {
      // Swiping left (negative translationX) to go to perps
      if (translationX < 0) {
        progress = Math.min(1, Math.abs(translationX) / swipeThreshold);
      }
    } else {
      // Swiping right (positive translationX) to go to holdings
      if (translationX > 0) {
        progress = Math.min(1, Math.abs(translationX) / swipeThreshold);
      }
    }
    
    // ✅ REMOVED: Artificial damping for fast swipes - let gestures be natural and responsive
    
    // Smooth cross-fade with subtle slide based on progress
    if (activeTab === 'holdings') {
      // Transitioning from holdings to perps
      holdingsOpacity.setValue(1 - progress);
      perpsOpacity.setValue(progress);
      holdingsSlide.setValue(-progress * 15); // Reduced slide distance for smoother feel
      perpsSlide.setValue(20 - (progress * 20)); // Reduced slide distance
    } else {
      // Transitioning from perps to holdings
      perpsOpacity.setValue(1 - progress);
      holdingsOpacity.setValue(progress);
      perpsSlide.setValue(progress * 15); // Reduced slide distance for smoother feel
      holdingsSlide.setValue(-20 + (progress * 20)); // Reduced slide distance
    }
  }, [activeTab, holdingsOpacity, perpsOpacity, holdingsSlide, perpsSlide]);

  const onHandlerStateChange = useCallback((event: any) => {
    const { state, translationX, velocityX } = event.nativeEvent;
    
    if (state === State.BEGAN) {
      setIsGestureActive(true);
    } else if (state === State.END || state === State.CANCELLED || state === State.FAILED) {
      setIsGestureActive(false);
      
      // Note: activeOffsetX already ensures we only get substantial gestures > 35px
      
      // Determine which tab to switch to based on swipe direction and velocity
      const swipeThreshold = 50; // Reduced for more responsive switching
      const velocityThreshold = 800; // Higher velocity threshold for better fast-swipe detection
      const progressThreshold = 0.25; // Reduced to 25% for quicker switching
      
      let shouldSwitchTab = false;
      let newTab: 'holdings' | 'perps' = activeTab;
      
      // Calculate current progress
      const swipeDistance = 80; // Same as in onGestureEvent
      const currentProgress = Math.min(1, Math.abs(translationX) / swipeDistance);
      
      // Right swipe (positive translationX) - go to holdings
      if (translationX > swipeThreshold || velocityX > velocityThreshold || 
          (activeTab === 'perps' && translationX > 0 && currentProgress > progressThreshold)) {
        if (activeTab === 'perps') {
          shouldSwitchTab = true;
          newTab = 'holdings';
        }
      }
      // Left swipe (negative translationX) - go to perps
      else if (translationX < -swipeThreshold || velocityX < -velocityThreshold ||
               (activeTab === 'holdings' && translationX < 0 && currentProgress > progressThreshold)) {
        if (activeTab === 'holdings') {
          shouldSwitchTab = true;
          newTab = 'perps';
        }
      }
      
      if (shouldSwitchTab) {
        // Switch tab - cross-fade will be handled by useEffect
        setActiveTab(newTab);
      } else {
        // Quick restore to original state with smooth spring
        if (activeTab === 'holdings') {
          Animated.parallel([
            Animated.spring(holdingsOpacity, {
              toValue: 1,
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
            Animated.spring(perpsOpacity, {
              toValue: 0,
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
            Animated.spring(holdingsSlide, {
              toValue: 0,
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
            Animated.spring(perpsSlide, {
              toValue: 20,
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
          ]).start();
        } else {
          Animated.parallel([
            Animated.spring(perpsOpacity, {
              toValue: 1,
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
            Animated.spring(holdingsOpacity, {
              toValue: 0,
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
            Animated.spring(perpsSlide, {
              toValue: 0,
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
            Animated.spring(holdingsSlide, {
              toValue: -20,
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
          ]).start();
        }
      }
    }
  }, [activeTab, setActiveTab, holdingsOpacity, perpsOpacity, holdingsSlide, perpsSlide]);

  const panGestureHandler = useMemo(() => ({
    onGestureEvent,
    onHandlerStateChange,
  }), [onGestureEvent, onHandlerStateChange]);

  // Memoize the animated style calculation
  const animatedStyle = useMemo(() => ({
    transform: [{ translateX: slideAnim }],
    width: containerWidth > 0 ? (containerWidth - CONTAINER_PADDING) / 2 : 0,
  }), [slideAnim, containerWidth]);

  // Cross-fade animated styles with subtle slide
  const holdingsContentStyle = useMemo(() => ({
    opacity: holdingsOpacity,
    transform: [{ translateX: holdingsSlide }],
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: activeTab === 'holdings' ? 10 : 1, // Ensure active tab is on top
    pointerEvents: (activeTab === 'holdings' && !isGestureActive) ? 'auto' as const : 'none' as const, // Disable during gestures
  }), [holdingsOpacity, holdingsSlide, activeTab, isGestureActive]);

  const perpsContentStyle = useMemo(() => ({
    opacity: perpsOpacity,
    transform: [{ translateX: perpsSlide }],
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: activeTab === 'perps' ? 10 : 1, // Ensure active tab is on top
    pointerEvents: (activeTab === 'perps' && !isGestureActive) ? 'auto' as const : 'none' as const, // Disable during gestures
  }), [perpsOpacity, perpsSlide, activeTab, isGestureActive]);

  // Memoize the layout handler
  const handleLayout = useCallback((event: any) => {
    const newWidth = event.nativeEvent.layout.width;
    if (containerWidth !== newWidth) {
      setContainerWidth(newWidth);
    }
  }, [containerWidth]);

  // Memoize the holdings tab content
  const holdingsContent = useMemo(() => {
    if (balanceSectionLoading && (!tokens || tokens.length === 0)) {
      return <HoldingsListShimmer />;
    }

    if (tokens && tokens.length > 0) {
      return (
        <>
          <View style={styles.tokensContainer}>
            {visibleTokens.map((token, index) => (
              <SwipeableTokenItem
                key={token._stableKey || token.address || index}
                token={token}
                index={index}
                isLast={index === visibleTokens.length - 1}
                onTokenPress={onTokenPress}
              />
            ))}
            {/* Show message when all tokens are hidden */}
            {visibleTokens.length === 0 && (
              <View style={styles.hiddenTokensMessage}>
                <Text style={styles.hiddenTokensText}>
                  {t('home.hiddenTokensMessage')}
                </Text>
              </View>
            )}
          </View>

          {/* Manage Tokens Button - Always show when tokens exist in portfolio */}
          <TouchableOpacity
            style={styles.manageTokensButton}
            onPress={onManageTokens}
          >
            <View style={styles.manageTokensIcon}>
              <View style={styles.listIcon}>
                <View style={styles.listLine} />
                <View style={styles.listLine} />
                <View style={styles.listLine} />
              </View>
            </View>
            <Text style={styles.manageTokensText}>{t('home.manageTokens')}</Text>
          </TouchableOpacity>
        </>
      );
    }

    // Empty Wallet State
    return (
      <View style={styles.emptyWalletContainer}>
        {/* Subtle background glow effect */}
        <View style={styles.emptyWalletGlowContainer} />

        {/* Empty Wallet Dog Animation */}
        <View style={styles.emptyWalletImageContainer}>
          <LottieView
            source={dogWakingAnimation}
            autoPlay={true}
            loop={true}
            style={{ width: 120, height: 120 }}
          />
        </View>

        <Text style={styles.emptyWalletTitle}>{t('home.emptyWallet.title')}</Text>
        <Text style={styles.emptyWalletDescription}>
          {t('home.emptyWallet.description')}
        </Text>
      </View>
    );
  }, [balanceSectionLoading, tokens, visibleTokens, onTokenPress, onManageTokens, t]);

  // Memoize the perps positions content - only render when drift service is ready
  const perpsPositionsContent = useMemo(() => {
    // 🔍 LOG: Perps positions in Holdings component
    console.log(`🔍 Holdings.perpsPositionsContent - Perps tab data:`, {
      showPerpsTabSkeleton,
      isLoadingPositions,
      positionsCount: positions?.length || 0,
      positions: positions?.map(pos => ({
        marketIndex: pos.marketIndex,
        market: pos.market,
        direction: pos.direction,
        pnlValue: pos.pnlValue,
        collateral: pos.collateral
      })) || [],
      driftServiceReady,
      isDriftInitializing,
      dataFlow: 'Redux state → Holdings component → PerpPositionCard'
    });

    // Show skeleton during drift initialization
    if (showPerpsTabSkeleton) {
      return (
        <View style={styles.tokensContainer}>
          <PerpsCashShimmer />
          <HoldingsListShimmer />
        </View>
      );
    }

    // ✅ FIXED: Don't show shimmer when we have positions (optimistic or real) - let them show immediately  
    // Only show shimmer when truly loading with no position data at all
    if (isLoadingPositions && (!positions || positions.length === 0) && !isDriftInitializing) {
      return <HoldingsListShimmer />;
    }

    if (positions && positions.length > 0) {
      return (
        <View style={[styles.tokensContainer, { flex: 1 }]}>
          {positions.map((position: any, index: number) => (
            <PerpPositionCard
              key={`${position.marketIndex}-${position.direction}${position.isOptimistic ? `-opt-${position.optimisticId || Date.now()}` : '-real'}`}
              position={position}
              index={index}
              isLast={index === positions.length - 1}
              onClosePosition={(marketIndex) => {
                console.log('🟠 Holdings: onClosePosition called with marketIndex:', marketIndex, 'position:', position.market);
                return onClosePosition(marketIndex, position);
              }}
              formatUsd={formatUsd}
              getProfitColor={getProfitColor}
              getProfitPrefix={getProfitPrefix}
              onPricesUpdated={onPricesUpdated}
              showToast={showToast}
              hideToast={hideToast}
              positions={positions}
              fetchPositions={fetchPositionsWrapper}
              refreshPerpBalance={refreshPerpBalanceOnly}
              closingStatus={getClosingStatusForPosition(position.marketIndex)}
              onDismissClosingStatus={onDismissClosingStatus}
              onRefreshClosingStatus={onRefreshClosingStatus}
              isAutoRefreshing={isDriftInitializing} // Assuming isAutoRefreshing is true when drift is initializing
            />
          ))}
        </View>
      );
    }

    return (
      <View style={[styles.noPositionsContainer, { flex: 1, justifyContent: 'center' }]}>
        <Text style={styles.noPositionsText}>
          {isLoadingPositions ? 'Loading positions...' : 'No open positions. Start trading to see your positions here.'}
        </Text>
      </View>
    );
  }, [showPerpsTabSkeleton, isLoadingPositions, positions, onClosePosition, formatUsd, getProfitColor, getProfitPrefix, onPricesUpdated, showToast, hideToast, fetchPositionsWrapper, refreshPerpBalanceOnly, getClosingStatusForPosition, onDismissClosingStatus, onRefreshClosingStatus, isDriftInitializing]);

  // Memoize the perps tab content
  const perpsTabContent = useMemo(() => {
    // Show skeleton during drift initialization
    if (showPerpsTabSkeleton) {
      return (
        <View style={styles.perpsContent}>
          <PerpsCashShimmer />
          <HoldingsListShimmer />
        </View>
      );
    }

    return (
      <View style={[styles.perpsContent, { flex: 1 }]}>
        {/* Account Creation or Positions Section */}
        {walletAddress && (
          !hasDriftUserAccount && driftServiceReady ? (
            // Show Create Account section when no account exists - simplified since BalanceSection handles the button
            <View style={styles.noAccountContainer}>
              <Text style={styles.noAccountText}>
                Start trading perps
              </Text>
            </View>
          ) : hasDriftUserAccount ? (
            // Show Open Positions section only when account exists
            <View style={[styles.positionsSection, { backgroundColor: 'transparent', flex: 1 }]}>
              <View style={styles.cashHeader}>
                <Text style={styles.cashTitle}>Open Positions</Text>
                <TouchableOpacity
                  style={styles.refreshButton}
                  onPress={handleRefreshPositions}
                  disabled={isLoadingPositions}
                >
                  <Text style={[
                    styles.refreshButtonText,
                    { color: isLoadingPositions ? COLORS.greyMid : COLORS.brandPrimary }
                  ]}>
                    ↻
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={{ marginTop: 16, flex: 1 }}>
                {perpsPositionsContent}
              </View>
            </View>
          ) : null
        )}
      </View>
    );
  }, [showPerpsTabSkeleton, walletAddress, hasDriftUserAccount, driftServiceReady, handleRefreshPositions, isLoadingPositions, perpsPositionsContent]);

  return (
    <View style={styles.additionalTokensSection}>
      {/* Tab Navigation */}
      <View style={[styles.tabContainer, { position: 'relative' }]} onLayout={handleLayout}>
        <BlurView intensity={10} style={styles.buttonBlurView} />
        <Animated.View style={[styles.activeTab, animatedStyle]} />
        <TouchableOpacity
          style={styles.tab}
          onPress={() => setActiveTab('holdings')}>
          <Text
            style={[
              styles.tabText,
              activeTab === 'holdings' && styles.activeTabText,
            ]}>
            Spot Wallet
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.tab}
          onPress={() => setActiveTab('perps')}>
          <Text
            style={[
              styles.tabText,
              activeTab === 'perps' && styles.activeTabText,
            ]}>
            Open Positions
          </Text>
        </TouchableOpacity>
      </View>

      {/* Cross-fade Content Container with Gesture Support */}
      <PanGestureHandler
        onGestureEvent={panGestureHandler.onGestureEvent}
        onHandlerStateChange={panGestureHandler.onHandlerStateChange}
        activeOffsetX={[-25, 25]} // Reduced threshold for more responsive gestures
        failOffsetY={[-15, 15]} // Slightly increased for better vertical scroll tolerance
        shouldCancelWhenOutside={true}
        minPointers={1}
        maxPointers={1}
        avgTouches={false}
        enabled={true}
      >
        <View style={{flex: 1, position: 'relative'}}>
          {/* Holdings Tab Content - Cross-fade */}
          <Animated.View style={holdingsContentStyle}>
            {/* Holdings Balance Section */}
            <BalanceSection
              activeTab="holdings"
              spotBalance={spotBalance}
              perpBalance={perpBalance}
              availableCollateral={driftAvailableCollateral}
              isLoading={balanceSectionLoading}
              onTransferToSpot={onTransferToSpot}
              // Smart conditional props for holdings tab
              hasDriftUserAccount={hasDriftUserAccount}
              onTransferToPerps={
                hasDriftUserAccount ? onDriftDeposit : undefined
              }
              onCreateAccount={
                !hasDriftUserAccount ? onCreateAccount : undefined
              }
              isCreatingAccount={isCreatingAccount}
              accountCreationStep={accountCreationStep}
              solBalance={solBalance}
              driftServiceReady={driftServiceReady}
            />
            {/* Holdings Content */}
            {holdingsContent}
          </Animated.View>

          {/* Perps Tab Content - Cross-fade */}
          <Animated.View style={perpsContentStyle}>
            {/* Perps Balance Section */}
            <BalanceSection
              activeTab="perps"
              spotBalance={spotBalance}
              perpBalance={perpBalance}
              availableCollateral={driftAvailableCollateral}
              isLoading={balanceSectionLoading}
              onTransferToSpot={onTransferToSpot}
              // Smart conditional props for perps tab
              hasDriftUserAccount={hasDriftUserAccount}
              onTransferToPerps={
                hasDriftUserAccount ? onDriftDeposit : undefined
              }
              onCreateAccount={
                !hasDriftUserAccount ? onCreateAccount : undefined
              }
              isCreatingAccount={isCreatingAccount}
              accountCreationStep={accountCreationStep}
              solBalance={solBalance}
              driftServiceReady={driftServiceReady}
            />
            {/* Perps Content */}
            {perpsTabContent}
          </Animated.View>

          {/* Invisible content for height calculation - always render the visible tab's content */}
          <View style={{ opacity: 0, pointerEvents: 'none', position: 'relative', zIndex: -1 }}>
            {activeTab === 'holdings' ? (
              <>
                <BalanceSection
                  activeTab="holdings"
                  spotBalance={spotBalance}
                  perpBalance={perpBalance}
                  availableCollateral={driftAvailableCollateral}
                  isLoading={balanceSectionLoading}
                  onTransferToSpot={onTransferToSpot}
                  hasDriftUserAccount={hasDriftUserAccount}
                  onTransferToPerps={
                    hasDriftUserAccount ? onDriftDeposit : undefined
                  }
                  onCreateAccount={
                    !hasDriftUserAccount ? onCreateAccount : undefined
                  }
                  isCreatingAccount={isCreatingAccount}
                  accountCreationStep={accountCreationStep}
                  solBalance={solBalance}
                  driftServiceReady={driftServiceReady}
                />
                {holdingsContent}
              </>
            ) : (
              <>
                <BalanceSection
                  activeTab="perps"
                  spotBalance={spotBalance}
                  perpBalance={perpBalance}
                  availableCollateral={driftAvailableCollateral}
                  isLoading={balanceSectionLoading}
                  onTransferToSpot={onTransferToSpot}
                  hasDriftUserAccount={hasDriftUserAccount}
                  onTransferToPerps={
                    hasDriftUserAccount ? onDriftDeposit : undefined
                  }
                  onCreateAccount={
                    !hasDriftUserAccount ? onCreateAccount : undefined
                  }
                  isCreatingAccount={isCreatingAccount}
                  accountCreationStep={accountCreationStep}
                  solBalance={solBalance}
                  driftServiceReady={driftServiceReady}
                />
                {perpsTabContent}
              </>
            )}
          </View>
        </View>
      </PanGestureHandler>
    </View>
  );
});

Holdings.displayName = 'Holdings'; 