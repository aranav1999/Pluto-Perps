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
import { BalanceSection, BalanceSectionRef, BalanceSectionProps } from './BalanceSection';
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
import { HoldingsListShimmer, PerpsCashShimmer, Shimmer } from '@/shared/components';
import { UnifiedButton } from '@/shared/components/UnifiedButton';
import { ButtonVariant } from '@/shared/components/UnifiedButton/types';

import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';
import { usePerpsCoordinator } from '@/shared/hooks/usePerpsCoordinator';
import { useOptimizedPerpsState } from '@/shared/hooks/useOptimizedPerpsState';
import { useToast } from '@/shared/contexts/ToastContext';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { balanceRefreshCoordinator } from '@/shared/utils/balanceRefreshCoordinator';
// ✅ SIMPLIFIED: No complex polling states needed
import { fetchUserPositions } from '@/shared/state/perpsPositions';
import { selectIsDriftServiceReady, selectHasDriftUserAccount, selectServerDriftAccountStatus, selectShouldShowBalanceSection, selectDriftServiceStatus } from '@/shared/state/driftService/selectors';
import { fetchDriftAccountFromServer, updateServerAccountStatus } from '@/shared/state/driftService/reducer';
// TransactionNotification suppression removed - using CustomToast only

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
  // Cross margin modal handler
  onOpenCrossMarginModal?: () => void;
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
  // Cross margin modal handler
  onOpenCrossMarginModal,
  // ✅ NEW: Chart ref for immediate position removal
  chartRef,
}) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigation = useAppNavigation();
  const { showToast, hideToast } = useToast();

  // ✅ OPTIMIZED: Use optimized state hook instead of multiple selectors
  const perpsState = useOptimizedPerpsState({
    activeTab,
    spotBalance,
    perpBalance,
    balanceSectionLoading
  });

  // ✅ COORDINATED: Use unified coordinator instead of scattered useEffect hooks
  const perpsCoordinator = usePerpsCoordinator({
    walletAddress: perpsState.walletAddress,
    activeTab,
    driftServiceReady: perpsState.driftServiceReady,
    hasDriftUserAccount: perpsState.hasDriftUserAccount
  });
  // Animation states
  const slideAnim = useRef(new Animated.Value(0)).current;
  const holdingsOpacity = useRef(new Animated.Value(1)).current;
  const perpsOpacity = useRef(new Animated.Value(0)).current;
  const holdingsSlide = useRef(new Animated.Value(0)).current;
  const perpsSlide = useRef(new Animated.Value(20)).current;
  const [containerWidth, setContainerWidth] = useState(0);
  const CONTAINER_PADDING = 6;

  // BalanceSection animation states
  const balanceSectionOpacity = useRef(new Animated.Value(0.5)).current;
  const balanceSectionScale = useRef(new Animated.Value(0.95)).current;
  const balanceSectionRotateX = useRef(new Animated.Value(90)).current;
  const balanceSectionTranslateY = useRef(new Animated.Value(-10)).current;
  const holdingsContentTranslateY = useRef(new Animated.Value(0)).current;
  const [shouldShowBalanceSection, setShouldShowBalanceSection] = useState(false);

  // Gesture handling state
  const [isGestureActive, setIsGestureActive] = useState(false);
  const isTabSwitching = useRef(false);

  // Account creation state
  const [accountCreationState, setAccountCreationState] = useState({
    isCreating: false,
    step: 'idle' as 'idle' | 'validating' | 'creating' | 'verifying' | 'completed',
    error: null as string | null
  });

  // ✅ OPTIMIZED: Extract stable values from optimized state (removed loading states)
  const {
    walletAddress,
    driftServiceReady,
    hasDriftUserAccount: hasDriftUserAccountFromService,
    isDriftInitializing,
    showBalanceSection,
    positions,
    realPositionCount,
    isLoadingPositions,
    isPollingActive
  } = perpsState;

  // Get drift service status for mismatch detection
  const driftServiceStatus = useAppSelector(selectDriftServiceStatus);

  // Enhanced mismatch detection for subtle handling
  const hasAccountMismatch = useMemo(() => {
    return showBalanceSection && ( 
      (driftServiceReady && !hasDriftUserAccountFromService) || 
      (driftServiceStatus === 'error') || 
      (!driftServiceReady && !isDriftInitializing && driftServiceStatus !== 'initializing')
    );
  }, [showBalanceSection, driftServiceReady, hasDriftUserAccountFromService, driftServiceStatus, isDriftInitializing]);

  // Get balance refresh functions
  const { refreshPerpBalanceOnly } = useBalanceRefresh();

  // ✅ OPTIMIZED: Get positions hook with enhanced state
  const {
    handleClosePosition: handleClosePositionHook,
    fetchUserPositions: fetchUserPositionsFromHook
  } = usePerpsPositions();

  // ✅ REMOVED: All scattered useEffect hooks replaced by unified perpsCoordinator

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

  // ✅ OPTIMIZED: Simplified manual refresh using coordinator
  const handleRefreshPositions = useCallback(async () => {
    if (!walletAddress) return;

    console.log(`🔄 Holdings: Manual refresh requested`);

    // ✅ COORDINATED: Use balance refresh coordinator for manual refresh
    balanceRefreshCoordinator.requestRefresh(
      walletAddress,
      'manual_positions_refresh',
      'high', // High priority for user-initiated refresh
      async () => {
        await fetchUserPositionsFromHook(true, 'manual');
        if (positions && positions.length > 0) {
          const { simplePositionPoller } = require('@/shared/services/simplePositionPoller');
          simplePositionPoller.startPolling(walletAddress, positions.length);
        }
      }
    );
  }, [walletAddress, fetchUserPositionsFromHook, positions]);

  // ✅ REMOVED: Auto-refresh monitoring and polling state effects
  // All automatic refreshing is now handled by PositionPollingManager

  // ✅ REMOVED: Old scattered initialization effects - now handled by perpsCoordinator

  // ✅ OPTIMIZED: Keep focus effect for position refresh when returning to screen
  useFocusEffect(
    useCallback(() => {
      if (walletAddress && activeTab === 'perps' && driftServiceReady && hasDriftUserAccountFromService) {
        console.log('🔄 Holdings focused - refreshing positions automatically');
        dispatch(fetchUserPositions({ walletAddress, forceRefresh: false }));
      }
    }, [dispatch, walletAddress, activeTab, driftServiceReady, hasDriftUserAccountFromService])
  );

  // ✅ SIMPLIFIED: Basic polling status message 
  const getPollingStatusMessage = useCallback(() => {
    if (!hasDriftUserAccount || !driftServiceReady) return null;

    if (realPositionCount > 0) {
      return `Monitoring ${realPositionCount} position${realPositionCount > 1 ? 's' : ''} (100ms)`;
    }

    return null;
  }, [realPositionCount, hasDriftUserAccount, driftServiceReady]);

  // Silence unused variable warning - keeping for future UI enhancements
  void getPollingStatusMessage;

  // ✅ FIXED: Basic 100ms polling coordination (including optimistic positions)
  useEffect(() => {
    const totalPositionCount = positions?.length || 0;

    if (totalPositionCount > 0 && walletAddress) {
      const { simplePositionPoller } = require('@/shared/services/simplePositionPoller');
      console.log(`🚀 Holdings: Starting 100ms polling for ${totalPositionCount} positions (${realPositionCount} real, ${totalPositionCount - realPositionCount} optimistic)`);
      simplePositionPoller.startPolling(walletAddress, totalPositionCount);
    } else if (totalPositionCount === 0 && walletAddress) {
      const { simplePositionPoller } = require('@/shared/services/simplePositionPoller');
      console.log(`🛑 Holdings: Stopping 100ms polling (no positions)`);
      simplePositionPoller.stopPolling(walletAddress);
    }
  }, [positions?.length, realPositionCount, walletAddress]);

  // ✅ OPTIMIZED: BalanceSection animation trigger
  useEffect(() => {
    if (showBalanceSection && !shouldShowBalanceSection) {
      const timer = setTimeout(() => setShouldShowBalanceSection(true), 500);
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
              <Icons.manage width={16} height={16} />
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

  // ✅ REMOVED: Animation values for shimmer transitions no longer needed

  // ✅ NEW: Button text animation values for cross dissolve bottom-to-top sliding
  const buttonTextOpacity = useRef(new Animated.Value(1)).current;
  const buttonTextTranslateY = useRef(new Animated.Value(0)).current;
  const [currentButtonText, setCurrentButtonText] = useState(() => {
    // Initialize with correct text based on SOL balance
    return solBalance < 0.04 ? 'Insufficient SOL Balance' : 'Create Account';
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
      const defaultText = solBalance < 0.04 ? 'Insufficient SOL Balance' : 'Create Account';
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

      // TransactionNotification suppression removed - using CustomToast only
      console.log('🚀 Starting account creation process');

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
        // Get the active drift service with detailed validation
        const activeDriftService = unifiedDriftManager.getDriftService();
        console.log('🔍 Account creation - DriftService availability:', {
          driftService: !!activeDriftService,
          isReady: unifiedDriftManager.isReady(),
          status: unifiedDriftManager.getStatus()
        });
        
        if (!activeDriftService) {
          throw new Error('Trading service not available. Please wait for initialization to complete and try again.');
        }

        // Verify the service is properly initialized
        const driftClient = activeDriftService.getDriftClient();
        if (!driftClient) {
          throw new Error('Trading client not ready. Please try again in a few seconds.');
        }

        console.log('✅ DriftService validated for account creation');

        // Ensure lifecycle handlers are set up before account creation
        console.log('🔄 Ensuring lifecycle handlers are configured...');
        unifiedDriftManager.ensureLifecycleHandlers();

        // Set up callback for automatic coordination completion with timeout
        const coordinationPromise = new Promise<boolean>((resolve, reject) => {
          const callback = (success: boolean, error?: any) => {
            console.log('🔄 Account creation coordination callback triggered:', { success, error });
            unifiedDriftManager.removeAccountCreationCallback(callback);
            if (success) {
              resolve(true);
            } else {
              reject(error || new Error('Account creation coordination failed'));
            }
          };
          
          // Add timeout for coordination (30 seconds)
          const timeoutId = setTimeout(() => {
            console.warn('⚠️ Account creation coordination timeout after 30 seconds');
            unifiedDriftManager.removeAccountCreationCallback(callback);
            reject(new Error('Account creation coordination timeout. Your account may have been created but setup is incomplete. Please refresh the app.'));
          }, 30000);
          
          console.log('🔄 Setting up account creation coordination callback...');
          unifiedDriftManager.setAccountCreationCallback(callback);
          
          // Clear timeout if callback is triggered
          const originalCallback = callback;
          const wrappedCallback = (success: boolean, error?: any) => {
            clearTimeout(timeoutId);
            originalCallback(success, error);
          };
          unifiedDriftManager.removeAccountCreationCallback(callback);
          unifiedDriftManager.setAccountCreationCallback(wrappedCallback);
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

          // TransactionNotification removed - using CustomToast only
          console.log('✅ Account creation completed successfully');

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
          showToast('Trading account created successfully!', false, true);

          // Reset to normal state after success message
          setTimeout(() => {
            setAccountCreationState({ isCreating: false, step: 'idle', error: null });
            // Reset button text to default
            const defaultText = solBalance < 0.04 ? 'Insufficient SOL Balance' : 'Create Account';
            animateButtonTextTransition(defaultText);
          }, 2000);

          return true;
        } else {
          throw new Error('Account creation failed - no transaction signature returned');
        }
      } catch (serviceError) {
        // TransactionNotification removed - using CustomToast only
        console.log('⚠️ Service error during account creation');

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

      // TransactionNotification removed - using CustomToast only
      console.log('❌ Account creation error handled');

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
        const defaultText = solBalance < 0.04 ? 'Insufficient SOL Balance' : 'Create Account';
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

  // ✅ REMOVED: Animation functions for shimmer transitions no longer needed

  // ✅ REMOVED: Conflicting getButtonText system that was overriding cycling animation

  // ✅ OPTIMIZED: Break into smaller, stable memoized pieces
  const positionMetrics = useMemo(() => ({
    count: positions?.length || 0,
    hasPositions: positions && positions.length > 0,
    isEmpty: !positions || positions.length === 0
  }), [positions?.length]);

  // ✅ REMOVED: Loading states no longer needed for positions

  // ✅ NEW: Handle position card press for navigation to PerpsScreen
  const handlePositionCardPress = useCallback((market: string, marketIndex: number) => {
    console.log('🎯 Holdings: Position card pressed, navigating to PerpsScreen:', {
      market,
      marketIndex,
      timestamp: Date.now()
    });

    // Navigate to PerpsScreen with the specific market pre-selected
    (navigation as any).navigate('MainTabs', {
      screen: 'Perps',
      params: {
        preSelectedMarket: market,
        preSelectedMarketIndex: marketIndex
      }
    });

    console.log('✅ Holdings: Navigation called with params:', {
      preSelectedMarket: market,
      preSelectedMarketIndex: marketIndex
    });
  }, [navigation]);

  // ✅ STABLE: Position list rendering with minimal dependencies
  const positionCards = useMemo(() =>
    positions?.map((position: any, index: number) => (
      <PerpPositionCard
        key={`${position.marketIndex}-${position.direction}${position.isOptimistic ? `-opt-${position.optimisticId || Date.now()}` : '-real'}`}
        position={position}
        index={index}
        isLast={index === positions.length - 1}
        onClosePosition={(marketIndex) => onClosePosition(marketIndex, position)}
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
        isAutoRefreshing={isDriftInitializing}
        chartRef={chartRef}
        onCardPress={handlePositionCardPress}
      />
    )) || [],
    [positions, onClosePosition, formatUsd, getProfitColor, getProfitPrefix, onPricesUpdated, showToast, hideToast, fetchPositionsWrapper, refreshPerpBalanceOnly, getClosingStatusForPosition, onDismissClosingStatus, onRefreshClosingStatus, isDriftInitializing, chartRef, handlePositionCardPress]
  );

  // ✅ SIMPLIFIED: Final content assembly without loading shimmers
  const perpsPositionsContent = useMemo(() => {
    // ✅ REMOVED: No loading shimmers for positions

    if (positionMetrics.hasPositions) {
      return <View style={[styles.perpPositionCard, { flex: 1 }]}>{positionCards}</View>;
    }

    return (
      <View style={styles.noPositionsContainer}>
        <Image source={meanPluto} style={styles.noPositionsImage} />
        <Text style={styles.noPositionsTitle}>
          {driftAvailableCollateral === 0 ? "Perps Account Created" : "No open positions!"}
        </Text>
        {driftAvailableCollateral === 0 && (
          <Text style={{
            fontSize: TYPOGRAPHY.size.xxs,
            color: COLORS.greyMid,
            fontFamily: TYPOGRAPHY.fontFamily,
            fontWeight: TYPOGRAPHY.weights.regular,
            textAlign: 'center',
            marginTop: 4,
          }}>
            Deposit funds to start trading
          </Text>
        )}
        <UnifiedButton
          variant={ButtonVariant.PRIMARY}
          title={driftAvailableCollateral === 0 ? "Start Trading - Add Funds" : "Make a trade"}
          onPress={driftAvailableCollateral === 0 ? onDriftDeposit : handleMakeTrade}
          style={[driftAvailableCollateral === 0 && { marginTop: 8 }]}
          hapticFeedback={true}
        />
      </View>
    );
  }, [positionMetrics.hasPositions, positionCards, driftAvailableCollateral, onDriftDeposit, handleMakeTrade]);

  // Memoize the perps tab content
  const perpsTabContent = useMemo(() => {
    // ✅ REMOVED: No loading skeleton for perps tab

    return (
      <View style={[styles.perpsContent, { flex: 1 }]}>
        {/* Account Creation or Positions Section */}
        {walletAddress && (
          hasAccountMismatch ? (
            // ✅ PRIORITY: Show account mismatch message when server/service disagree
            <View style={styles.noPositionsCard}>
              <BlurView intensity={30} tint="dark" style={styles.noPositionsContainer}>
                <Image source={meanPluto} style={styles.noPositionsImage} />
                <Text style={styles.noPositionsTitle}>Account Connection Issue</Text>
                <Text style={[styles.createAccountDescription, { 
                  color: COLORS.greyMid, 
                  fontSize: TYPOGRAPHY.size.xs,
                  textAlign: 'center',
                  marginTop: 8,
                  lineHeight: TYPOGRAPHY.lineHeight.xs
                }]}>
                  We couldn't load your account. Please restart the app — don't worry, your funds are completely safe.
                </Text>
              </BlurView>
            </View>
          ) : !driftServiceReady ? (
            // Show shimmer while drift service is initializing (only when no account mismatch)
            <View style={[styles.noPositionsCard, { flex: 1 }]}>
              <BlurView intensity={20} tint="dark" style={[styles.noPositionsContainer, { flex: 1 }]}>
                <View style={{
                  justifyContent: 'center',
                  alignItems: 'center',
                  flex: 1,
                  gap: 16
                }}>
                  {/* Icon shimmer */}
                  <View style={{
                    width: 60,
                    height: 60,
                    borderRadius: 30,
                    backgroundColor: 'rgba(255, 255, 255, 0.06)',
                    overflow: 'hidden'
                  }}>
                    <Shimmer width={60} height={60} borderRadius={30} />
                  </View>

                  {/* Title shimmer */}
                  <View style={{ alignItems: 'center', gap: 8 }}>
                    <Shimmer width={140} height={16} borderRadius={8} />
                    <Shimmer width={180} height={12} borderRadius={6} />
                  </View>

                  {/* Button shimmer */}
                  <View style={{
                    width: 160,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: 'rgba(255, 255, 255, 0.06)',
                    overflow: 'hidden',
                    marginTop: 8
                  }}>
                    <Shimmer width={160} height={44} borderRadius={22} />
                  </View>
                </View>
              </BlurView>
            </View>
          ) : !hasDriftUserAccount ? (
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
                    { id: 'checking', text: 'Checking Requirements...', duration: 1500, hapticFeedback: true, style: { animation: 'slide', direction: 'up', easing: Easing.out(Easing.quad) } },
                    { id: 'preparing', text: 'Preparing Account...', duration: 1500, hapticFeedback: true, style: { animation: 'slide', direction: 'up', easing: Easing.out(Easing.quad) } },
                    { id: 'creating', text: 'Creating Account...', duration: 1800, hapticFeedback: true, style: { animation: 'slide', direction: 'up', easing: Easing.out(Easing.quad) } },
                    { id: 'finalizing', text: 'Finalizing Setup...', duration: 1200, hapticFeedback: false, style: { animation: 'slide', direction: 'up', easing: Easing.out(Easing.quad) } }
                  ]}
                  hapticFeedback={true}
                />
              </BlurView>
            </View>
          ) : hasDriftUserAccount ? (
            <View style={{ flex: 1, position: 'relative' }}>
              {/* ✅ REMOVED: No loading shimmers for positions section */}

              {/* ✅ CONTENT LAYER: Always visible content with no loading animations */}
              <View style={{ flex: 1 }}>
                {positions && positions.length > 0 ? (
                  // Show Open Positions section when there are positions
                  <View style={[styles.positionsSection, { backgroundColor: 'transparent', flex: 1 }]}>
                    <View style={styles.cashHeader}>
                      <Text style={styles.cashTitle}>Open Positions</Text>
                    </View>

                    <View style={{ marginTop: 16, flex: 1 }}>
                      {perpsPositionsContent}
                    </View>
                  </View>
                ) : (
                  // Show no positions content (account mismatch handled at top level)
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
                          marginBottom: 8,
                          lineHeight: TYPOGRAPHY.lineHeight.xs
                        }}>
                          Deposit funds to start trading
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
              </View>
            </View>
          ) : null
        )}
      </View>
    );
  }, [
    // ✅ OPTIMIZED: Minimal stable dependencies (removed loading states)
    walletAddress,
    hasDriftUserAccount,
    driftServiceReady,
    hasAccountMismatch, // ✅ NEW: Added for account mismatch detection
    positionMetrics.count, // Stable count only
    perpsPositionsContent, // Pre-optimized content
    driftAvailableCollateral,
  ]);

  return (
    <View style={styles.additionalTokensSection}>
      {/* Tab Navigation */}
      <View
        style={[styles.tabContainer, { position: 'relative' }]}
        onLayout={handleLayout}>
        <Animated.View style={[styles.activeTab, animatedStyle]}>
          {/* Left to Right Gradient Shine */}
          <LinearGradient
            colors={[
              'rgba(255, 255, 255, 0.15)',
              'rgba(255, 255, 255, 0.08)',
              'rgba(255, 255, 255, 0.03)',
              'rgba(255, 255, 255, 0.03)',
              'rgba(255, 255, 255, 0.08)',
              'rgba(255, 255, 255, 0.15)'
            ]}
            locations={[0, 0.2, 0.4, 0.6, 0.8, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.tabButtonFullShineGradient}
          />
        </Animated.View>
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
        <View style={{ flex: 1, position: 'relative' }}>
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
                onOpenCrossMarginModal={onOpenCrossMarginModal}
                isCreatingAccount={accountCreationState.isCreating}
                accountCreationStep={accountCreationState.step}
                solBalance={solBalance}
                driftServiceReady={driftServiceReady}
                hasAccountMismatch={hasAccountMismatch}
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
                    hasAccountMismatch={hasAccountMismatch}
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
                    hasAccountMismatch={hasAccountMismatch}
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