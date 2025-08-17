import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Animated, Easing, Image } from 'react-native';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from '@react-navigation/native';
import LottieView from 'lottie-react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';

import { SwipeableTokenItem } from '../SwipeableTokenItem';
import { BalanceSection, BalanceSectionRef } from './BalanceSection';
import { PerpPositionCard } from './PerpPositionCard';
import { styles } from '../HomeScreen.styles';
import dogWakingAnimation from '@/assets/animation/dog-waking.json';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import meanPluto from '@/assets/images/mean_pluto.png';
import { BirdeyeToken } from '@/shared/state/portfolio/reducer';
import { usePerpsPositions } from '@/screens/perps/hooks/usePerpsPositions';
import { usePerpsData } from '@/screens/perps/hooks/usePerpsData';
import { HoldingsListShimmer, PerpsCashShimmer } from '@/shared/components';
import { UnifiedButton } from '@/shared/components/UnifiedButton';
import { ButtonVariant } from '@/shared/components/UnifiedButton/types';

import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { positionPollingManager } from '@/shared/services/positionPollingManager';
import { PollingState } from '@/shared/state/perpsPositions/pollingTypes';
import { fetchUserPositions } from '@/shared/state/perpsPositions';
import { selectIsDriftServiceReady, selectHasDriftUserAccount, selectServerDriftAccountStatus, selectShouldShowBalanceSection } from '@/shared/state/driftService/selectors';
import { fetchDriftAccountFromServer, updateServerAccountStatus } from '@/shared/state/driftService/reducer';
import { suppressTransactionNotifications, enableTransactionNotifications } from '@/shared/state/notification/reducer';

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
  onPricesUpdated?: (marketIndex: number, stopLoss: number | null, takeProfit: number | null, immediate?: boolean) => void;
  showToast: (message: string, isError?: boolean, isSuccess?: boolean, marketLogo?: string) => void;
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
  // Account creation props (now only solBalance needed for validation)
  solBalance: number;
  // ✅ NEW: Chart ref for immediate position removal
  chartRef?: any;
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
  // Account creation props (now only solBalance needed for validation)
  solBalance,
  // ✅ NEW: Chart ref for immediate position removal
  chartRef,
}) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigation = useAppNavigation();
  const slideAnim = useRef(new Animated.Value(0)).current;
  const holdingsOpacity = useRef(new Animated.Value(1)).current; // Opacity for holdings content
  const perpsOpacity = useRef(new Animated.Value(0)).current; // Opacity for perps content
  const holdingsSlide = useRef(new Animated.Value(0)).current; // Slight horizontal movement for holdings
  const perpsSlide = useRef(new Animated.Value(20)).current; // Reduced slide distance for perps (starts off-screen)
  const [containerWidth, setContainerWidth] = useState(0);
  const CONTAINER_PADDING = 6; // 3px padding on each side of tabContainer

  // NEW: BalanceSection animation states
  const balanceSectionOpacity = useRef(new Animated.Value(0.5)).current; // Start with more opacity to show content clearly
  const balanceSectionScale = useRef(new Animated.Value(0.95)).current;
  const balanceSectionRotateX = useRef(new Animated.Value(90)).current; // Vertical flip from outward (+90° to 0°)
  const balanceSectionTranslateY = useRef(new Animated.Value(-10)).current;
  const holdingsContentTranslateY = useRef(new Animated.Value(0)).current;

  // Removed: BalanceSection tab switching animations - now handled internally by BalanceSection

  const [shouldShowBalanceSection, setShouldShowBalanceSection] = useState(false);

  // Gesture handling state
  const [isGestureActive, setIsGestureActive] = useState(false);
  const isTabSwitching = useRef(false);

  // NEW: Internal account creation state
  const [accountCreationState, setAccountCreationState] = useState({
    isCreating: false,
    step: 'idle' as 'idle' | 'validating' | 'creating' | 'verifying' | 'completed',
    error: null as string | null
  });

  // ✅ Get wallet address from Redux  
  const walletAddress = useAppSelector(state => state.auth.address);

  // Get drift service state from Redux to determine if drift is initializing
  const isDriftInitializing = useAppSelector(state => state.portfolio.perpBalanceLoading);

  // ✅ FIXED: Use proper drift service state selectors
  const driftServiceReady = useAppSelector(selectIsDriftServiceReady);
  const hasDriftUserAccountFromService = useAppSelector(selectHasDriftUserAccount);
  
  // ✅ NEW: Get server-side account status (source of truth for UI)
  const serverHasAccount = useAppSelector(selectServerDriftAccountStatus);

  // ✅ CENTRALIZED: BalanceSection visibility based ONLY on server API response
  // This ensures BalanceSection only appears when our server confirms account existence
  const showBalanceSection = useAppSelector(selectShouldShowBalanceSection);

  // Get balance refresh functions
  const { refreshPerpBalanceOnly, refreshAllData } = useBalanceRefresh();

  // Get markets data for positions - memoized to prevent unnecessary re-renders
  const { markets } = usePerpsData();

  // Memoize markets to prevent unnecessary re-renders from object recreation
  const stableMarkets = useMemo(() => markets, [markets]);

  // Get portfolio state for initialization checking
  const portfolioState = useAppSelector((state) => state.portfolio);
  const { isInitialized } = portfolioState;

  // ✅ ENHANCED: Always initialize positions hook - let it handle readiness internally
  const shouldInitializePositions = true; // Always initialize, let hook handle readiness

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

  // ✅ UPDATED: Only show skeleton during initial drift initialization, not for service readiness
  // BalanceSection should appear regardless of drift service status (it handles its own loading)
  const showPerpsTabSkeleton = activeTab === 'perps' && isDriftInitializing;

  // Show loading shimmer during initial fetch, but not during active polling
  const showPositionsLoadingShimmer = activeTab === 'perps' &&
    driftServiceReady &&
    hasDriftUserAccountFromService &&
    pollingState === PollingState.IDLE; // Only show shimmer when not actively polling

  // ✅ REMOVED: PnL modal handling - now fully managed globally
  // The GlobalPnLModalManager handles all modal logic
  // This prevents any interference with the global modal state

  // ✅ REMOVED: PnL modal handlers - now fully managed by GlobalPnLModalManager

  // ✅ NEW: Auto-initialization effect for perps data when perps tab is viewed
  // This ensures consistent behavior whether user navigates directly to PerpsScreen or via Holdings
  useEffect(() => {
    if (activeTab === 'perps' && walletAddress) {
      console.log('🚀 Holdings: Perps tab activated, ensuring comprehensive data refresh');
      refreshAllData().catch((error) => {
        console.warn('⚠️ Holdings: Comprehensive data refresh failed:', error);
        // Don't throw - let component continue functioning
      });
    }
  }, [activeTab, walletAddress, refreshAllData]);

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
      await fetchUserPositionsFromHook(true, 'manual'); // ✅ NEW: Manual source for refresh icon isolation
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
      if (walletAddress && activeTab === 'perps' && driftServiceReady && hasDriftUserAccountFromService) {
        console.log('🔄 Holdings focused - refreshing positions automatically');
        dispatch(fetchUserPositions({ walletAddress, forceRefresh: false }));
      }
    }, [dispatch, walletAddress, activeTab, driftServiceReady, hasDriftUserAccountFromService])
  );

  // Simple: Fetch positions immediately when drift service becomes ready (regardless of tab)
  useEffect(() => {
    if (walletAddress && driftServiceReady) {
      console.log('🚀 Holdings: Drift service ready - fetching positions immediately');
      dispatch(fetchUserPositions({ walletAddress, forceRefresh: true, source: 'initial' }));
    }
  }, [dispatch, walletAddress, driftServiceReady]);

  // ✅ NEW: Get polling status message for UI feedback (reserved for future use)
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

  // Silence unused variable warning - keeping for future UI enhancements
  void getPollingStatusMessage;

  // ✅ NEW: Balance refresh coordination with polling manager
  useEffect(() => {
    if (activeTab === 'perps' && realPositionCount > 0) {
      // Only refresh balance when we have positions and are on perps tab
      // The position polling will handle position updates automatically
      console.log('💰 Coordinating balance refresh with position polling');
    }
  }, [activeTab, realPositionCount]);

  // NEW: BalanceSection entrance animation trigger with 500ms delay
  useEffect(() => {
    if (showBalanceSection && !shouldShowBalanceSection) {
      // Account just became available - trigger entrance animation with 500ms delay
      const timer = setTimeout(() => {
        setShouldShowBalanceSection(true);
      }, 500); // 500ms delay for smoother user experience

      return () => clearTimeout(timer);
    }
  }, [showBalanceSection, shouldShowBalanceSection]);

  // NEW: BalanceSection entrance animation with smooth vertical half-flip effect
  useEffect(() => {
    if (showBalanceSection && shouldShowBalanceSection) {
      // Synchronized animation: balance section unfolds as holdings slide down
      Animated.parallel([
        // Holdings content slides down to make space
        Animated.timing(holdingsContentTranslateY, {
          toValue: 80, // Height of BalanceSection + margin
          duration: 600,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),

        // Balance section unfolds from top with vertical half-flip
        Animated.sequence([
          // Small delay to start unfolding slightly after holdings begin moving
          Animated.delay(100),
          Animated.parallel([
            // Smooth opacity fade-in
            Animated.timing(balanceSectionOpacity, {
              toValue: 1,
              duration: 500,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            // Gentle scale animation
            Animated.timing(balanceSectionScale, {
              toValue: 1,
              duration: 600,
              easing: Easing.out(Easing.back(1.1)),
              useNativeDriver: true,
            }),
            // Vertical half-flip (unfold from top)
            Animated.timing(balanceSectionRotateX, {
              toValue: 0,
              duration: 600,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            // Y-translation for smooth entrance
            Animated.timing(balanceSectionTranslateY, {
              toValue: 0,
              duration: 500,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ])
        ])
      ]).start();
    } else if (!showBalanceSection && shouldShowBalanceSection) {
      // Account was removed - trigger smooth exit animation
      Animated.parallel([
        // Balance section folds back up
        Animated.timing(balanceSectionOpacity, {
          toValue: 0,
          duration: 300,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(balanceSectionScale, {
          toValue: 0.95,
          duration: 400,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(balanceSectionRotateX, {
          toValue: 90,
          duration: 400,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(balanceSectionTranslateY, {
          toValue: -10,
          duration: 300,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        // Holdings content moves back up
        Animated.timing(holdingsContentTranslateY, {
          toValue: 0,
          duration: 400,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => {
        setShouldShowBalanceSection(false);
        // Reset to initial state for next animation
        balanceSectionOpacity.setValue(0.5);
        balanceSectionRotateX.setValue(90);
        balanceSectionScale.setValue(0.95);
        balanceSectionTranslateY.setValue(-10);
      });
    }
  }, [showBalanceSection, shouldShowBalanceSection, balanceSectionOpacity, balanceSectionScale, balanceSectionRotateX, balanceSectionTranslateY, holdingsContentTranslateY]);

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
          // BalanceSection animations are now handled internally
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
          // BalanceSection animations are now handled internally
        ]).start(() => {
          isTabSwitching.current = false;
        });
      }
    }
  }, [activeTab, holdingsOpacity, perpsOpacity, holdingsSlide, perpsSlide, shouldShowBalanceSection, isGestureActive]);

  // NEW: Track gesture progress for BalanceSection
  const [gestureProgress, setGestureProgress] = useState(0);
  const balanceSectionRef = useRef<BalanceSectionRef>(null);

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

    // Update gesture progress for BalanceSection (fallback)
    setGestureProgress(progress);

    // NEW: Direct update to BalanceSection for maximum responsiveness
    if (balanceSectionRef.current) {
      balanceSectionRef.current.updateGesture(progress, activeTab);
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
      setGestureProgress(0); // Reset gesture progress

      // Note: activeOffsetX already ensures we only get substantial gestures > 35px

      // Determine which tab to switch to based on swipe direction and velocity
      const swipeThreshold = 50; // Reduced for more responsive switching
      const velocityThreshold = 400; // Higher velocity threshold for better fast-swipe detection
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
        // Add haptic feedback for gesture-based tab switching
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
            // BalanceSection restore animations are now handled internally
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
            // BalanceSection restore animations are now handled internally
          ]).start();
        }
      }
    }
  }, [activeTab, setActiveTab, holdingsOpacity, perpsOpacity, holdingsSlide, perpsSlide, shouldShowBalanceSection]);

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
    transform: [
      { translateX: holdingsSlide },
      // FIXED: Always apply balance section spacing for holdings since balance section appears on both tabs
      { translateY: shouldShowBalanceSection ? holdingsContentTranslateY : 0 }
    ],
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: activeTab === 'holdings' ? 10 : 1, // Ensure active tab is on top
    pointerEvents: (activeTab === 'holdings' && !isGestureActive) ? 'auto' as const : 'none' as const, // Disable during gestures
  }), [holdingsOpacity, holdingsSlide, holdingsContentTranslateY, activeTab, isGestureActive, shouldShowBalanceSection]);

  // NEW: BalanceSection animated style with vertical half-flip effect
  const balanceSectionStyle = useMemo(() => ({
    opacity: balanceSectionOpacity, // Entrance/exit opacity only - tab switching handled internally
    backgroundColor: 'transparent', // Maintain transparent background during animation
    transformOrigin: 'top center', // Flip from top edge
    backfaceVisibility: 'hidden' as const, // Hide back face during rotation
    transform: [
      { perspective: 1000 }, // Add perspective for 3D depth
      { scale: balanceSectionScale },
      {
        rotateX: balanceSectionRotateX.interpolate({
          inputRange: [0, 90],
          outputRange: ['0deg', '90deg']
        })
      },
      { translateY: balanceSectionTranslateY }
    ],
  }), [balanceSectionOpacity, balanceSectionScale, balanceSectionRotateX, balanceSectionTranslateY]);

  const perpsContentStyle = useMemo(() => ({
    opacity: perpsOpacity,
    transform: [
      { translateX: perpsSlide },
      // FIXED: Apply balance section spacing when balance section is visible (affects both tabs)
      { translateY: shouldShowBalanceSection ? holdingsContentTranslateY : 0 }
    ],
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: activeTab === 'perps' ? 10 : 1, // Ensure active tab is on top
    pointerEvents: (activeTab === 'perps' && !isGestureActive) ? 'auto' as const : 'none' as const, // Disable during gestures
  }), [perpsOpacity, perpsSlide, holdingsContentTranslateY, activeTab, isGestureActive, shouldShowBalanceSection]);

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

  const handleMakeTrade = useCallback(() => {
    // @ts-ignore - Perps tab exists but not in type definition
    navigation.navigate('MainTabs', { screen: 'Perps' });
  }, [navigation]);

  // ✅ NEW: Animation values for smooth transitions
  const shimmerOpacity = useRef(new Animated.Value(1)).current;
  const contentOpacity = useRef(new Animated.Value(0)).current;
  const contentScale = useRef(new Animated.Value(0.95)).current;

  // ✅ NEW: Button text animation values for cross dissolve bottom-to-top sliding
  const buttonTextOpacity = useRef(new Animated.Value(1)).current;
  const buttonTextTranslateY = useRef(new Animated.Value(0)).current;
  const [currentButtonText, setCurrentButtonText] = useState(() => {
    // Initialize with correct text based on SOL balance
    return solBalance < 0.04 ? 'Insufficient SOL balance' : 'Create Account';
  });

  // ✅ NEW: Account creation loading animation (ONLY triggered when button is pressed)
  // This cycles through different status messages every 1500ms during account creation
  const [isShowingLoadingAnimation, setIsShowingLoadingAnimation] = useState(false);
  const loadingAnimationTimer = useRef<NodeJS.Timeout | null>(null);
  const messageIndexRef = useRef(0); // ✅ FIXED: Use ref to persist message index across interval calls

  // ✅ NEW: Smooth text transition with slower slide-up and text change during slide
  const animateButtonTextTransition = useCallback((newText: string) => {
    console.log('🔄 Animating text transition from:', currentButtonText, 'to:', newText);

    // ✅ FIXED: Always animate during loading, even if text seems the same
    // This ensures the cycling animation works properly
    if (currentButtonText === newText && !accountCreationState.isCreating) {
      console.log('🔄 Skipping animation - same text and not creating account:', newText);
      return;
    }

    // Phase 1: Slow slide up with fade out (300ms - faster for better cycling)
    Animated.parallel([
      Animated.timing(buttonTextOpacity, {
        toValue: 0,
        duration: 300,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(buttonTextTranslateY, {
        toValue: -12,
        duration: 350,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      // Change text at the peak of the slide-up motion
      setCurrentButtonText(newText);
      buttonTextTranslateY.setValue(12); // Start from below

      // Phase 2: Slide down with fade in (350ms - faster for better cycling)
      Animated.parallel([
        Animated.timing(buttonTextOpacity, {
          toValue: 1,
          duration: 350,
          easing: Easing.out(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(buttonTextTranslateY, {
          toValue: 0,
          duration: 300,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => {
        console.log('✅ Text transition completed for:', newText);
      });
    });
  }, [currentButtonText, buttonTextOpacity, buttonTextTranslateY, accountCreationState.isCreating]);

  // ✅ NEW: Handle SOL balance changes for button text (only when not creating account)
  useEffect(() => {
    if (!accountCreationState.isCreating) {
      const defaultText = solBalance < 0.04 ? 'Insufficient SOL balance' : 'Create Account';
      if (currentButtonText !== defaultText) {
        animateButtonTextTransition(defaultText);
      }
    }
  }, [solBalance, accountCreationState.isCreating, currentButtonText, animateButtonTextTransition]);

  // ✅ NEW: Cleanup timer on unmount and state changes
  useEffect(() => {
    return () => {
      if (loadingAnimationTimer.current) {
        console.log('🧹 Cleanup: Clearing loading animation timer');
        clearInterval(loadingAnimationTimer.current);
        loadingAnimationTimer.current = null;
      }
    };
  }, []);

  // ✅ NEW: Clear timer when not creating account anymore
  useEffect(() => {
    if (!accountCreationState.isCreating && loadingAnimationTimer.current) {
      console.log('🧹 Account creation stopped: Clearing loading animation timer');
      clearInterval(loadingAnimationTimer.current);
      loadingAnimationTimer.current = null;
      setIsShowingLoadingAnimation(false);
    }
  }, [accountCreationState.isCreating]);

  // ✅ NEW: Account creation handler with smooth loading animation
  const handleCreateAccountDirectly = useCallback(async (): Promise<boolean> => {
    try {
      // Validate SOL balance first
      if (solBalance < 0.035) {
        return false;
      }

      // ✅ NEW: Suppress transaction notifications during account creation
      dispatch(suppressTransactionNotifications());
      console.log('🔕 Suppressed transaction notifications for account creation');

      // Start loading animation with cycling status messages
      setIsShowingLoadingAnimation(true);
      setAccountCreationState({ isCreating: true, step: 'creating', error: null });

      console.log('🚀 Starting account creation with text cycling animation...');

      const loadingMessages = [
        'Checking Requirements...',
        'Preparing Account...',
        'Initializing Wallet...',
        'Creating Account...',
        'Signing Transaction...',
        'Broadcasting to Network...',
        'Confirming on Blockchain...',
        'Finalizing Setup...'
      ];

      // ✅ FIXED: Reset and use ref to persist message index
      messageIndexRef.current = 0;
      
      // Start with first message
      animateButtonTextTransition(loadingMessages[messageIndexRef.current]);
      console.log('🔄 Starting with message:', loadingMessages[messageIndexRef.current]);
      
      // ✅ FIXED: Use ref to ensure message index persists across interval calls
      loadingAnimationTimer.current = setInterval(() => {
        messageIndexRef.current = (messageIndexRef.current + 1) % loadingMessages.length;
        const currentMessage = loadingMessages[messageIndexRef.current];
        console.log('🔄 INTERVAL TICK - Cycling to message #' + messageIndexRef.current + ':', currentMessage);
        console.log('🔄 Current state - isCreating:', accountCreationState.isCreating, 'isShowingLoading:', isShowingLoadingAnimation);
        animateButtonTextTransition(currentMessage);
      }, 1500); // Reduced to 1.5s for better visibility

      try {
        // Get the active drift service
        const activeDriftService = unifiedDriftManager.getDriftService();
        if (!activeDriftService) {
          throw new Error('Trading service not available. Please try again.');
        }

        // Set up callback for automatic coordination completion
        const coordinationPromise = new Promise<boolean>((resolve, reject) => {
          const callback = (success: boolean, error?: any) => {
            unifiedDriftManager.removeAccountCreationCallback(callback);
            if (success) {
              resolve(true);
            } else {
              reject(error || new Error('Account creation coordination failed'));
            }
          };
          unifiedDriftManager.setAccountCreationCallback(callback);
        });

        // Create the account using drift service (this will trigger automatic coordination)
        const accountResult = await activeDriftService.initializeUserAccount();
        console.log('✅ Account creation result:', accountResult);

        if (accountResult?.userAccountTxSig) {
          // Keep cycling animation running until coordination completes
          console.log('🔄 Account created, waiting for coordination...');
          
          // Wait for automatic coordination instead of manual refresh
          await coordinationPromise;
          console.log('✅ Coordination completed');

          // NOW stop the cycling animation
          console.log('✅ Success: Stopping text cycling animation');
          if (loadingAnimationTimer.current) {
            clearInterval(loadingAnimationTimer.current);
            loadingAnimationTimer.current = null;
          }
          setIsShowingLoadingAnimation(false);

          // Success
          animateButtonTextTransition('Account Created! ✅');
          setAccountCreationState({ isCreating: false, step: 'completed', error: null });
          
          // ✅ NEW: Re-enable transaction notifications after successful account creation
          dispatch(enableTransactionNotifications());
          console.log('🔔 Re-enabled transaction notifications after successful account creation');
          
          // ✅ NEW: Immediate optimistic update for instant BalanceSection animation
          if (walletAddress) {
            console.log('✨ Holdings: Account created successfully, triggering immediate BalanceSection animation...');
            // 1. Optimistic update for instant UI feedback
            dispatch(updateServerAccountStatus({ hasAccount: true, walletAddress }));
            
            // 2. Confirm with server (in background)
            console.log('🌐 Holdings: Confirming account status with server...');
            dispatch(fetchDriftAccountFromServer(walletAddress));
          }

          // Show success toast (only CustomToast will be shown, no TransactionNotification)
          showToast('Trading account created successfully! You can now deposit and trade.', false, true);

          // Reset to normal state after success message
          setTimeout(() => {
            setAccountCreationState({ isCreating: false, step: 'idle', error: null });
            // Reset button text to default
            const defaultText = solBalance < 0.04 ? 'Insufficient SOL balance' : 'Create Account';
            animateButtonTextTransition(defaultText);
          }, 2000);

          return true;
        } else {
          throw new Error('Account creation failed - no transaction signature returned');
        }
      } catch (serviceError) {
        // ✅ NEW: Re-enable transaction notifications after service error
        dispatch(enableTransactionNotifications());
        console.log('🔔 Re-enabled transaction notifications after service error');
        
        // Make sure timer is stopped before throwing
        console.log('❌ Service error: Stopping text cycling animation');
        if (loadingAnimationTimer.current) {
          clearInterval(loadingAnimationTimer.current);
          loadingAnimationTimer.current = null;
        }
        throw serviceError;
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      
      // ✅ NEW: Re-enable transaction notifications after error
      dispatch(enableTransactionNotifications());
      console.log('🔔 Re-enabled transaction notifications after account creation error');
      
      // Stop loading animation
      console.log('❌ Error occurred: Stopping text cycling animation');
      setIsShowingLoadingAnimation(false);
      if (loadingAnimationTimer.current) {
        clearInterval(loadingAnimationTimer.current);
        loadingAnimationTimer.current = null;
      }
      
      // Animate to error state first
      animateButtonTextTransition('Error - Try Again');
      
      setAccountCreationState({
        isCreating: false,
        step: 'idle',
        error: errorMessage
      });
      
      // Reset to normal state after showing error
      setTimeout(() => {
        setAccountCreationState({ isCreating: false, step: 'idle', error: null });
        // Reset button text to default
        const defaultText = solBalance < 0.04 ? 'Insufficient SOL balance' : 'Create Account';
        animateButtonTextTransition(defaultText);
      }, 3000);

      // Smart error handling with toast
      if (errorMessage.includes('insufficient')) {
        showToast('Insufficient SOL for account creation. You need 0.035 SOL (refundable).', true);
      } else if (errorMessage.includes('network')) {
        showToast('Network error. Please check your connection and try again.', true);
      } else if (errorMessage.includes('coordination')) {
        showToast('Account created but setup incomplete. Please refresh the app.', true);
      } else {
        showToast(`Account creation failed: ${errorMessage}`, true);
      }

      return false;
    }
  }, [solBalance, showToast, animateButtonTextTransition, dispatch, walletAddress]);

  // ✅ NEW: Animation function for smooth transitions
  const animateTransition = useCallback((showContent: boolean) => {
    const duration = 300;
    const easing = Easing.out(Easing.cubic);

    if (showContent) {
      // Fade out shimmer and fade in content
      Animated.parallel([
        Animated.timing(shimmerOpacity, {
          toValue: 0,
          duration: duration * 0.6, // Shimmer fades out faster
          easing,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(duration * 0.3), // Start content animation slightly after shimmer starts fading
          Animated.parallel([
            Animated.timing(contentOpacity, {
              toValue: 1,
              duration: duration * 0.8,
              easing,
              useNativeDriver: true,
            }),
            Animated.timing(contentScale, {
              toValue: 1,
              duration: duration * 0.8,
              easing,
              useNativeDriver: true,
            }),
          ]),
        ]),
      ]).start();
    } else {
      // Show shimmer, hide content
      Animated.parallel([
        Animated.timing(shimmerOpacity, {
          toValue: 1,
          duration: duration * 0.5,
          easing,
          useNativeDriver: true,
        }),
        Animated.timing(contentOpacity, {
          toValue: 0,
          duration: duration * 0.3,
          easing,
          useNativeDriver: true,
        }),
        Animated.timing(contentScale, {
          toValue: 0.95,
          duration: duration * 0.3,
          easing,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [shimmerOpacity, contentOpacity, contentScale]);

  // ✅ NEW: Trigger animations based on loading state, but not during polling
  useEffect(() => {
    const shouldShowContent = (!isLoadingPositions || pollingState !== PollingState.IDLE) && hasDriftUserAccount && driftServiceReady;
    animateTransition(shouldShowContent);
  }, [isLoadingPositions, hasDriftUserAccount, driftServiceReady, pollingState, animateTransition]);

  // ✅ REMOVED: Conflicting getButtonText system that was overriding cycling animation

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

    // ✅ ENHANCED: Show shimmer during manual refresh or initial fetch, but not during polling
    if (showPositionsLoadingShimmer && (!positions || positions.length === 0) && pollingState === PollingState.IDLE) {
      return <HoldingsListShimmer />;
    }

    if (positions && positions.length > 0) {
      return (
        <View style={[styles.perpPositionCard, { flex: 1 }]}>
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
              chartRef={chartRef} // ✅ NEW: Pass chart ref for immediate position removal
            />
          ))}
        </View>
      );
    }

    // ✅ ENHANCED: Better handling of loading vs empty states, but not during polling
    if (showPositionsLoadingShimmer && pollingState === PollingState.IDLE) {
      return <HoldingsListShimmer />;
    }

    return (
      <View style={styles.noPositionsContainer}>
        <Image source={meanPluto} style={styles.noPositionsImage} />
        <Text style={styles.noPositionsTitle}>
          {driftAvailableCollateral === 0 ? "Perps Account Created" : "No open positions!"}
        </Text>
        {driftAvailableCollateral === 0 && (
          <Text style={{
            fontSize: TYPOGRAPHY.size.xs,
            color: COLORS.greyMid,
            fontFamily: TYPOGRAPHY.fontFamily,
            fontWeight: TYPOGRAPHY.weights.regular,
            textAlign: 'center',
            marginHorizontal: 20,
            marginTop: 4,
            lineHeight: TYPOGRAPHY.lineHeight.xs
          }}>
            Deposit funds into perps account to start trading
          </Text>
        )}
        <UnifiedButton
          variant={ButtonVariant.PRIMARY}
          title={driftAvailableCollateral === 0 ? "Start Trading - Add Funds" : "Make a trade"}
          onPress={driftAvailableCollateral === 0 ? onDriftDeposit : handleMakeTrade}
          style={[
            driftAvailableCollateral === 0 && { marginTop: 8, width: '100%'}
          ]}
          hapticFeedback={true}
        />
      </View>
    );
  }, [showPerpsTabSkeleton, isLoadingPositions, positions, onClosePosition, formatUsd, getProfitColor, getProfitPrefix, onPricesUpdated, showToast, hideToast, fetchPositionsWrapper, refreshPerpBalanceOnly, getClosingStatusForPosition, onDismissClosingStatus, onRefreshClosingStatus, isDriftInitializing, handleMakeTrade, driftAvailableCollateral, onDriftDeposit]);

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
            // Show Create Account section when no account exists - styled like no positions card
            <View style={styles.noPositionsCard}>
              <BlurView intensity={20} tint="dark" style={styles.createAccountContainer}>
                <View style={styles.createAccountIcon}>
                  <Icons.walletIcon width={32} height={32} color={COLORS.brandPrimary} />
                </View>
                <Text style={styles.createAccountTitle}>Create Perps Account</Text>
                <Text style={styles.createAccountDescription}>
                  A reclaimable fee of ~0.04 SOL is{'\n'}deducted for account creation.
                </Text>
                <View style={styles.solBalanceInfo}>
                  <Text style={styles.solBalanceLabel}>Your SOL balance: </Text>
                  <Text style={styles.solBalanceValue}>{solBalance.toFixed(3)} SOL</Text>
                </View>
                <UnifiedButton
                  variant={ButtonVariant.FINANCIAL}
                  title={currentButtonText}
                  onPress={handleCreateAccountDirectly}
                  disabled={accountCreationState.isCreating || solBalance < 0.04}
                  loading={accountCreationState.isCreating}
                  stateMachine={true}
                  animationConfig={{
                    enableStateMachine: true,
                    textTransitions: true,
                    buttonPulse: true,
                    scaleOnPress: true
                  }}
                  customStates={[
                    { id: 'checking', text: 'Checking Requirements...', duration: 1500, hapticFeedback: true, style: { animation: 'slide', direction: 'up', easing: Easing.out(Easing.quad) }},
                    { id: 'preparing', text: 'Preparing Account...', duration: 1500, hapticFeedback: true, style: { animation: 'slide', direction: 'up', easing: Easing.out(Easing.quad) }},
                    { id: 'creating', text: 'Creating Account...', duration: 1800, hapticFeedback: true, style: { animation: 'slide', direction: 'up', easing: Easing.out(Easing.quad) }},
                    { id: 'finalizing', text: 'Finalizing Setup...', duration: 1200, hapticFeedback: false, style: { animation: 'slide', direction: 'up', easing: Easing.out(Easing.quad) }}
                  ]}
                  hapticFeedback={true}
                />
              </BlurView>
            </View>
          ) : hasDriftUserAccount ? (
            <View style={{ flex: 1, position: 'relative' }}>
              {/* ✅ SHIMMER LAYER: Always render but animate opacity, hide during polling */}
              <Animated.View
                style={[
                  {
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    opacity: shimmerOpacity,
                    zIndex: isLoadingPositions && (!positions || positions.length === 0) && pollingState === PollingState.IDLE ? 2 : 0,
                  }
                ]}
                pointerEvents={isLoadingPositions && (!positions || positions.length === 0) && pollingState === PollingState.IDLE ? 'auto' : 'none'}
              >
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
                    <HoldingsListShimmer />
                  </View>
                </View>
              </Animated.View>

              {/* ✅ CONTENT LAYER: Animated content that appears when loading completes or during polling */}
              <Animated.View
                style={[
                  {
                    flex: 1,
                    opacity: contentOpacity,
                    transform: [{ scale: contentScale }],
                    zIndex: (!isLoadingPositions || pollingState !== PollingState.IDLE) ? 2 : 0,
                  }
                ]}
                pointerEvents={(!isLoadingPositions || pollingState !== PollingState.IDLE) ? 'auto' : 'none'}
              >
                {positions && positions.length > 0 ? (
                  // Show Open Positions section when there are positions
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
                ) : (
                  // Show "No open positions" card when not loading and there are no positions
                  <View style={styles.noPositionsCard}>
                    <BlurView intensity={30} tint="dark" style={styles.noPositionsContainer}>
                      <Image source={meanPluto} style={styles.noPositionsImage} />
                      <Text style={styles.noPositionsTitle}>
                        {driftAvailableCollateral === 0 ? "Perps Account Created" : "No open positions!"}
                      </Text>
                      {driftAvailableCollateral === 0 && (
                        <Text style={{
                          fontSize: TYPOGRAPHY.size.xs,
                          color: COLORS.greyMid,
                          fontFamily: TYPOGRAPHY.fontFamily,
                          fontWeight: TYPOGRAPHY.weights.regular,
                          textAlign: 'center',
                          marginHorizontal: 20,
                          marginTop: 4,
                          marginBottom: 8,
                          lineHeight: TYPOGRAPHY.lineHeight.xs
                        }}>
                          Deposit funds into perps account to start trading
                        </Text>
                      )}
                      <UnifiedButton
                        variant={ButtonVariant.PRIMARY}
                        title={driftAvailableCollateral === 0 ? "Start Trading - Add Funds" : "Make a trade"}
                        onPress={driftAvailableCollateral === 0 ? onDriftDeposit : handleMakeTrade}
                        style={[
                          driftAvailableCollateral === 0 && { marginTop: 8 }
                        ]}
                        hapticFeedback={true}
                      />
                    </BlurView>
                  </View>
                )}
              </Animated.View>
            </View>
          ) : null
        )}
      </View>
    );
  }, [showPerpsTabSkeleton, walletAddress, hasDriftUserAccount, driftServiceReady, isLoadingPositions, positions, handleRefreshPositions, perpsPositionsContent, handleMakeTrade, shimmerOpacity, contentOpacity, contentScale, driftAvailableCollateral, onDriftDeposit]);

  return (
    <View style={styles.additionalTokensSection}>
      {/* Tab Navigation */}
      <View
        style={[styles.tabContainer, {position: 'relative'}]}
        onLayout={handleLayout}>
        <Animated.View style={[styles.activeTab, animatedStyle]} />
        <TouchableOpacity
          style={styles.tab}
          onPress={() => {
            if (activeTab !== 'holdings') {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }
            setActiveTab('holdings');
          }}>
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
          onPress={() => {
            if (activeTab !== 'perps') {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }
            setActiveTab('perps');
          }}>
          <Text
            style={[
              styles.tabText,
              activeTab === 'perps' && styles.activeTabText,
            ]}>
            Perps Account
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
        enabled={true}>
        <View style={{flex: 1, position: 'relative'}}>
          {/* Conditional BalanceSection - Only when user has drift account */}
          {shouldShowBalanceSection && (
            <Animated.View
              style={[
                {
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  zIndex: 20,
                  backgroundColor: 'transparent', // Ensure no white background from container
                  overflow: 'hidden' as const, // Clip any white edges during rotation
                },
                balanceSectionStyle,
              ]}>
              <BalanceSection
                ref={balanceSectionRef}
                activeTab={activeTab}
                spotBalance={spotBalance}
                perpBalance={perpBalance}
                availableCollateral={driftAvailableCollateral}
                isLoading={balanceSectionLoading}
                onTransferToSpot={onTransferToSpot}
                // Smart conditional props
                hasDriftUserAccount={hasDriftUserAccount}
                onTransferToPerps={
                  hasDriftUserAccount ? onDriftDeposit : undefined
                }
                onCreateAccount={
                  !hasDriftUserAccount ? handleCreateAccountDirectly : undefined
                }
                isCreatingAccount={accountCreationState.isCreating}
                accountCreationStep={accountCreationState.step}
                solBalance={solBalance}
                driftServiceReady={driftServiceReady}
                // NEW: Gesture support props
                isGestureActive={isGestureActive}
                gestureProgress={gestureProgress}
              />
            </Animated.View>
          )}

          {/* Holdings Tab Content - Cross-fade */}
          <Animated.View style={holdingsContentStyle}>
            {/* Holdings Content */}
            {holdingsContent}
          </Animated.View>

          {/* Perps Tab Content - Cross-fade */}
          <Animated.View style={perpsContentStyle}>
            {/* Perps Content */}
            {perpsTabContent}
          </Animated.View>

          {/* Invisible content for height calculation - always render the visible tab's content */}
          <View
            style={{
              opacity: 0,
              pointerEvents: 'none',
              position: 'relative',
              zIndex: -1,
            }}>
            {activeTab === 'holdings' ? (
              <>
                {shouldShowBalanceSection && (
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
                      !hasDriftUserAccount ? handleCreateAccountDirectly : undefined
                    }
                    isCreatingAccount={accountCreationState.isCreating}
                    accountCreationStep={accountCreationState.step}
                    solBalance={solBalance}
                    driftServiceReady={driftServiceReady}
                    isGestureActive={false}
                    gestureProgress={0}
                  />
                )}
                {holdingsContent}
              </>
            ) : (
              <>
                {shouldShowBalanceSection && (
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
                      !hasDriftUserAccount ? handleCreateAccountDirectly : undefined
                    }
                    isCreatingAccount={accountCreationState.isCreating}
                    accountCreationStep={accountCreationState.step}
                    solBalance={solBalance}
                    driftServiceReady={driftServiceReady}
                    isGestureActive={false}
                    gestureProgress={0}
                  />
                )}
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