import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Animated } from 'react-native';
import { useTranslation } from 'react-i18next';
import LottieView from 'lottie-react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

import { SwipeableTokenItem } from '../SwipeableTokenItem';
import { BalanceSection } from './BalanceSection';
import { PerpPositionCard } from './PerpPositionCard';
import { PnLSummaryModal } from './PnLSummaryModal';
import { styles } from '../HomeScreen.styles';
import dogWakingAnimation from '@/assets/animation/dog-waking.json';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { BirdeyeToken } from '@/shared/state/portfolio/reducer';
import { usePerpsPositions } from '@/screens/perps/hooks/usePerpsPositions';
import { usePerpsData } from '@/screens/perps/hooks/usePerpsData';
import { HoldingsListShimmer, PerpsCashShimmer } from '@/shared/components';
import { CashSection } from './CashSection';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { selectPnLModalState, selectShouldShowPnLModalForWallet, hidePnLModal } from '@/shared/state/perpsPositions';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { positionPollingManager } from '@/shared/services/positionPollingManager';
import { PollingState } from '@/shared/state/perpsPositions/pollingTypes';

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
  const [containerWidth, setContainerWidth] = useState(0);
  const CONTAINER_PADDING = 6; // 3px padding on each side of tabContainer

  // ✅ NEW: Get wallet address and PnL modal state from Redux
  const walletAddress = useAppSelector(state => state.auth.address);
  const pnlModalState = useAppSelector(selectPnLModalState);
  const shouldShowPnLModal = useAppSelector(state => 
    walletAddress ? selectShouldShowPnLModalForWallet(state, walletAddress) : false
  );

  // Get drift service state from Redux to determine if drift is initializing
  const isDriftInitializing = useAppSelector(state => state.portfolio.perpBalanceLoading);

  // Check drift service readiness from Redux state
  const driftServiceReadyRedux = useAppSelector(state => state.perpsPositions.isDriftServiceReady);
  const driftServiceReady = driftServiceReadyRedux;

  // ✅ CONSERVATIVE APPROACH: Only trust Redux state for account status
  // This prevents the "Create Account" button from disappearing incorrectly
  // when drift service is available but user doesn't actually have an account

  // Get balance refresh functions
  const { refreshPerpBalanceOnly } = useBalanceRefresh();

  // Get markets data for positions - memoized to prevent unnecessary re-renders
  const { markets } = usePerpsData();

  // Memoize markets to prevent unnecessary re-renders from object recreation
  const stableMarkets = useMemo(() => markets, [markets]);

  // Only initialize positions hook if drift service is ready and we're on perps tab
  const shouldInitializePositions = activeTab === 'perps' && driftServiceReady && !isDriftInitializing;

  // ✅ NEW: Use the enhanced perps positions hook with polling state
  const { 
    positions, 
    isLoadingPositions, 
    fetchUserPositions,
    realPositionCount,
    pollingState 
  } = usePerpsPositions();

  // Determine if we should show skeleton for perps tab
  // ✅ FIXED: Don't show skeleton during close verification - let position cards show their own shimmers
  const showPerpsTabSkeleton = activeTab === 'perps' && (isDriftInitializing || !driftServiceReady) && pollingState !== PollingState.CLOSE_VERIFICATION;

  // ✅ FIXED: Debounced PnL modal handling to prevent proxy errors
  useEffect(() => {
    // ✅ Add safety checks and debouncing
    const timer = setTimeout(() => {
      try {
        if (shouldShowPnLModal && activeTab === 'perps' && pnlModalState?.successMessage) {
          // Show success toast when modal becomes visible
          showToast(pnlModalState.successMessage, false, false, true);
          console.log('🎉 Holdings: PnL modal visible via Redux, showing success toast:', pnlModalState.successMessage);
        }
      } catch (error) {
        console.warn('⚠️ Error handling PnL modal state:', error);
      }
    }, 100); // Small debounce to prevent rapid state changes

    return () => clearTimeout(timer);
  }, [shouldShowPnLModal, activeTab, pnlModalState?.successMessage, showToast]);

  // ✅ NEW: Simple Redux-based modal close handler
  const handlePnLModalClose = () => {
    if (walletAddress) {
      dispatch(hidePnLModal({ walletAddress }));
      console.log('🎯 Holdings: PnL modal closed by user via Redux action');
    }
  };

  const fetchPositionsWrapper = useCallback(async (forceRefresh: boolean) => {
    try {
      // ✅ FIXED: Pass forceRefresh parameter to fetch fresh data
      await fetchUserPositions(forceRefresh);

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
  }, [fetchUserPositions]);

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

    if (!fetchUserPositions) {
      console.log('⏭️ Holdings: No fetchUserPositions function, skipping refresh');
      return;
    }

    console.log(`🔄 Holdings: Manual refresh triggered (forcing fresh data)`);

    try {
      await fetchUserPositions(true); // ✅ FIXED: Force refresh for manual action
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
  }, [walletAddress, fetchUserPositions, hasDriftUserAccount, driftServiceReady, isDriftInitializing]);

  // ✅ REMOVED: Auto-refresh monitoring and polling state effects
  // All automatic refreshing is now handled by PositionPollingManager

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

  // Memoize the animated style calculation
  const animatedStyle = useMemo(() => ({
    transform: [{ translateX: slideAnim }],
    width: containerWidth > 0 ? (containerWidth - CONTAINER_PADDING) / 2 : 0,
  }), [slideAnim, containerWidth]);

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
        <View style={styles.tokensContainer}>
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
      <View style={styles.noPositionsContainer}>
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
      <View style={styles.perpsContent}>
        {/* Cash Section */}
        <CashSection
          isDriftLoading={isDriftLoading}
          driftAvailableCollateral={driftAvailableCollateral}
          driftUtilizedCollateral={driftUtilizedCollateral}
          driftUnrealizedProfit={driftUnrealizedProfit}
          formatUsd={formatUsd}
          getProfitColor={getProfitColor}
          getProfitPrefix={getProfitPrefix}
          onPress={onCashPress}
        />

        {/* Account Creation or Positions Section */}
        {walletAddress && (
          !hasDriftUserAccount && driftServiceReady ? (
            // Show Create Account section when no account exists
            <View style={styles.noAccountContainer}>
              <Text style={styles.noAccountText}>
                Start trading perps
              </Text>
              <TouchableOpacity
                style={[
                  styles.minimalDepositButton,
                  isCreatingAccount && styles.loadingButton,
                  solBalance < 0.035 && styles.disabledButton
                ]}
                onPress={solBalance >= 0.035 ? onCreateAccount : undefined}
                activeOpacity={0.7}
                disabled={isCreatingAccount || solBalance < 0.035}
              >
                {isCreatingAccount ? (
                  <>
                    <ActivityIndicator size="small" color={COLORS.white} />
                    <Text style={styles.minimalDepositButtonText}>
                      {accountCreationStep || 'Creating Account...'}
                    </Text>
                  </>
                ) : solBalance < 0.035 ? (
                  <>
                    <Icons.AddFundsIcon width={16} height={16} color={COLORS.greyMid} />
                    <Text style={[styles.minimalDepositButtonText, { color: COLORS.greyMid }]}>
                      Need 0.035 SOL for Account
                    </Text>
                  </>
                ) : (
                  <>
                    <Icons.AddFundsIcon width={16} height={16} color={COLORS.brandPrimary} />
                    <Text style={styles.minimalDepositButtonText}>Create Account</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          ) : hasDriftUserAccount ? (
            // Show Open Positions section only when account exists
            <View style={[styles.positionsSection, { backgroundColor: 'transparent' }]}>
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

              <View style={{ marginTop: 16 }}>
                {perpsPositionsContent}
              </View>
            </View>
          ) : null
        )}
      </View>
    );
  }, [showPerpsTabSkeleton, isDriftLoading, driftAvailableCollateral, driftUtilizedCollateral, driftUnrealizedProfit, formatUsd, getProfitColor, getProfitPrefix, onCashPress, walletAddress, hasDriftUserAccount, driftServiceReady, isCreatingAccount, onCreateAccount, accountCreationStep, solBalance, handleRefreshPositions, isLoadingPositions, perpsPositionsContent]);

  return (
    <View style={styles.additionalTokensSection}>
      {/* Tab Navigation */}
      <View
        style={styles.tabContainer}
        onLayout={handleLayout}
      >
        <BlurView intensity={10} style={styles.buttonBlurView} />
        <Animated.View style={[styles.activeTab, animatedStyle]} />
        <TouchableOpacity
          style={styles.tab}
          onPress={() => setActiveTab('holdings')}
        >
          <Text style={[
            styles.tabText,
            activeTab === 'holdings' && styles.activeTabText
          ]}>
            Spot Wallet
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.tab}
          onPress={() => setActiveTab('perps')}
        >
          <Text style={[
            styles.tabText,
            activeTab === 'perps' && styles.activeTabText
          ]}>
            Open Positions
          </Text>
        </TouchableOpacity>
      </View>

      {/* Balance Section - Only show when not showing perps skeleton */}
      {!showPerpsTabSkeleton && (
        <BalanceSection
          activeTab={activeTab}
          spotBalance={spotBalance}
          perpBalance={perpBalance}
          availableCollateral={driftAvailableCollateral}
          isLoading={balanceSectionLoading}
          onTransferToSpot={onTransferToSpot}
          // NEW: Smart conditional props based on account status
          hasDriftUserAccount={hasDriftUserAccount}
          onTransferToPerps={hasDriftUserAccount ? onDriftDeposit : undefined}
          onCreateAccount={!hasDriftUserAccount ? onCreateAccount : undefined}
          isCreatingAccount={isCreatingAccount}
          accountCreationStep={accountCreationStep}
          solBalance={solBalance}
          driftServiceReady={driftServiceReady}
        />
      )}

      {/* Holdings Tab Content */}
      {activeTab === 'holdings' && holdingsContent}

      {/* Perps Tab Content */}
      {activeTab === 'perps' && perpsTabContent}

      {/* ✅ NEW: Redux-based PnL Summary Modal */}
      <PnLSummaryModal
        isVisible={shouldShowPnLModal && activeTab === 'perps'}
        position={pnlModalState.positionData}
        onClose={handlePnLModalClose}
        formatUsd={formatUsd}
        getProfitColor={getProfitColor}
        getProfitPrefix={getProfitPrefix}
      />
    </View>
  );
});

Holdings.displayName = 'Holdings'; 