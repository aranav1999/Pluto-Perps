import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Image,
} from 'react-native';
import COLORS from '@/assets/colors';
import { PerpPositionCard } from '@/screens/Home/components/PerpPositionCard';
import { PnLSummaryModal } from '@/screens/Home/components/PnLSummaryModal';
import Icons from '@/assets/svgs';
import { Shimmer } from '@/shared/components';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import styles from './styles';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { selectPnLModalState, selectShouldShowPnLModalForWallet, hidePnLModal } from '@/shared/state/perpsPositions';
import { PollingState } from '@/shared/state/perpsPositions/pollingTypes';

interface Position {
  marketIndex: number;
  market: string;
  direction: 'LONG' | 'SHORT';
  leverage: number;
  collateral: number;
  entryPrice: number;
  currentPrice: number;
  pnlValue: number;
  pnlPercentage: number;
  takeProfitPrice: number | null;
  stopLossPrice: number | null;
  liquidationPrice: number;
  baseAssetAmount: number;
  notionalValue: number;
  // ✅ Enhanced optimistic position support
  isOptimistic?: boolean;
  optimisticId?: string;
  optimisticTimestamp?: number;
  orderStatus?: 'placing' | 'filling' | 'processing' | 'confirmed';
}

interface PositionsProps {
  positions: Position[];
  isLoadingPositions: boolean;
  onClosePosition: (marketIndex: number) => Promise<{ success: boolean; message?: string }>;
  onEditStopLoss: (position: Position) => void;
  onRefresh: () => void;
  onPricesUpdated?: (marketIndex: number, stopLoss: number | null, takeProfit: number | null) => void;
  showToast: (message: string, isError?: boolean, showLoading?: boolean, isSuccess?: boolean) => void;
  hideToast: () => void;
  fetchPositions?: (forceRefresh: boolean) => Promise<Position[] | undefined>;
  refreshPerpBalance?: () => Promise<void>;
  isWaitingForNewPosition?: boolean;
  // ✅ REMOVED: pendingOrderInfo - now handled via optimistic positions in Redux
  closingPositionInfo?: {
    marketIndex: number;
    direction: 'LONG' | 'SHORT';
    marketSymbol: string;
    status: 'closing' | 'processing' | 'finalizing' | 'updating';
  };
  onDismissClosingStatus?: () => void;
  onRefreshClosingStatus?: () => Promise<void>;
  // ✅ NEW: Polling state for PnL modal timing
  pollingState?: string;
  formatUsd: (value: number) => string;
  getProfitColor: (value: number) => string;
  getProfitPrefix: (value: number) => string;
  // ✅ NEW: Screen focus detection
  isScreenFocused?: boolean;
}

// Get token image URL - same as PerpPositionCard
const getTokenImageUrl = (tokenSymbol: string): string => {
  const tokenImages: Record<string, string> = {
    'BTC': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E/logo.png',
    'SOL': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
    'ETH': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/2FPyTwcZLUg1MDrwsyoP4D6s1tM7hAkHYRjkNb5w6Pxk/logo.png',
    'SUI': 'https://pbs.twimg.com/profile_images/1928528183466373120/4xpp6RSr_400x400.jpg',
    'WIF': 'https://dd.dexscreener.com/ds-data/tokens/solana/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm.png',
    'TAO': 'https://s2.coinmarketcap.com/static/img/coins/64x64/22974.png',
    'XRP': 'https://pbs.twimg.com/profile_images/1864533793945640960/7aJUzLpc_400x400.jpg',
    'BNB': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9gP2kCy3wA1ctvYWQk75guqXuHfrEomqydHLtcTCqiLa/logo.png',
    '1MBONK': 'https://arweave.net/hQiPZOsRZXGXBJd_82PhVdlM_hACsT_q6wqwf5cSY7I',
    'HYPE': 'https://pbs.twimg.com/profile_images/1646991609416806408/vKLEZxhh_400x400.png'
  };

  return tokenImages[tokenSymbol] || tokenImages['SOL']; // fallback to SOL
};

// ✅ REMOVED: PendingOrderCard component - optimistic positions now handled in PerpPositionCard

const Positions: React.FC<PositionsProps> = ({
  positions,
  isLoadingPositions,
  onClosePosition,
  onEditStopLoss,
  onRefresh,
  onPricesUpdated,
  showToast,
  hideToast,
  fetchPositions,
  refreshPerpBalance,
  isWaitingForNewPosition = false,
  // ✅ REMOVED: pendingOrderInfo - now handled via optimistic positions in Redux
  closingPositionInfo,
  onDismissClosingStatus,
  onRefreshClosingStatus,
  // ✅ NEW: Polling state and modal props
  pollingState = 'idle',
  formatUsd,
  getProfitColor,
  getProfitPrefix,
  // ✅ NEW: Screen focus detection
  isScreenFocused = true,
}) => {
  // ✅ NEW: Get wallet address and PnL modal state from Redux
  const dispatch = useAppDispatch();
  const walletAddress = useAppSelector(state => state.auth.address);
  
  // ✅ NEW: State for auto-refresh to match Holdings component behavior
  const [isAutoRefreshing, setIsAutoRefreshing] = React.useState(false);
  const pnlModalState = useAppSelector(selectPnLModalState);
  const shouldShowPnLModal = useAppSelector(state => 
    walletAddress ? selectShouldShowPnLModalForWallet(state, walletAddress) : false
  );

  // ✅ NEW: Simple Redux-based PnL modal with automatic toast
  React.useEffect(() => {
    if (shouldShowPnLModal && isScreenFocused && pnlModalState.successMessage) {
      // Show success toast when modal becomes visible
      showToast(pnlModalState.successMessage, false, false, true);
      console.log('🎉 Positions: PnL modal visible via Redux, showing success toast:', pnlModalState.successMessage);
    }
  }, [shouldShowPnLModal, isScreenFocused, pnlModalState.successMessage, showToast]);

  // ✅ NEW: Simple Redux-based modal close handler
  const handlePnLModalClose = () => {
    if (walletAddress) {
      dispatch(hidePnLModal({ walletAddress }));
      console.log('🎯 Positions: PnL modal closed by user via Redux action');
    }
  };

  // ✅ NEW: Monitor polling state and trigger auto-refresh to match Holdings behavior
  React.useEffect(() => {
    console.log('🔄 Positions polling state monitoring:', {
      pollingState,
      totalPositions: positions?.length || 0
    });

    // ✅ Match Holdings behavior: trigger auto-refresh during close verification
    if (pollingState === PollingState.CLOSE_VERIFICATION) {
      const lastRefreshTime = (window as any).__lastCloseVerificationRefreshPositions || 0;
      const now = Date.now();
      
      // Only refresh if it's been more than 2 seconds since last refresh
      if (now - lastRefreshTime > 2000) {
        console.log('🚀 Positions: Close verification in progress, ensuring fresh data (debounced)');
        (window as any).__lastCloseVerificationRefreshPositions = now;
        
        setIsAutoRefreshing(true);
        
        // Trigger refresh similar to Holdings
        onRefresh();
      } else {
        console.log('⏭️ Positions: Skipping refresh - too recent (debounced)');
      }
    }

    // Clear debounce when not in close verification
    if (pollingState !== PollingState.CLOSE_VERIFICATION) {
      delete (window as any).__lastCloseVerificationRefreshPositions;
      // ✅ FIXED: Reset auto-refresh when polling ends, not on a timer
      setIsAutoRefreshing(false);
    }
  }, [pollingState, positions?.length, onRefresh]);

  // 🔍 LOG: Positions data in Positions component
  console.log(`🔍 Positions.render - Positions data for UI:`, {
    positionsCount: positions.length,
    isLoadingPositions,
    isWaitingForNewPosition,
    showToastType: typeof showToast,
    showToastDefined: !!showToast,
    positions: positions.map(pos => ({
      marketIndex: pos.marketIndex,
      market: pos.market,
      direction: pos.direction,
      pnlValue: pos.pnlValue,
      collateral: pos.collateral,
      leverage: pos.leverage
    })),
    // ✅ REMOVED: pendingOrderInfo - now handled via optimistic positions in Redux
    closingPositionInfo: closingPositionInfo ? {
      marketIndex: closingPositionInfo.marketIndex,
      direction: closingPositionInfo.direction,
      status: closingPositionInfo.status
    } : null,
    dataFlow: 'Redux state → Positions component → PerpPositionCard'
  });

  // ✅ REMOVED: Helper functions now received as props

  const hasPositions = positions.length > 0;
  const hasOptimisticPositions = positions.some(pos => pos.isOptimistic);
  const hasOnlyOptimisticPositions = hasPositions && positions.every(pos => pos.isOptimistic);
  
  // ✅ FIXED: Only show loading when truly no positions exist - let optimistic positions show immediately
  const showStableLoading = (isLoadingPositions && !hasPositions) || 
                           (isWaitingForNewPosition && !hasPositions);
  // Removed: || hasOnlyOptimisticPositions - this was hiding optimistic positions!
  
  console.log('🔍 Positions loading state:', {
    hasPositions,
    hasOptimisticPositions,
    hasOnlyOptimisticPositions,
    isLoadingPositions,
    isWaitingForNewPosition,
    showStableLoading
  });

      return (
    <View style={styles.positionsSection}>
      {/* Positions Header */}
      <View style={styles.positionsSectionHeader}>
        <Text style={styles.positionsSectionTitle}>Positions</Text>
        <TouchableOpacity
          style={styles.refreshButton}
          onPress={onRefresh}
          disabled={isLoadingPositions}
        >
          {isLoadingPositions ? (
            <ActivityIndicator size="small" color={COLORS.brandPrimary} />
          ) : (
            <Text style={{ color: COLORS.brandPrimary, fontSize: 18, fontWeight: '600' }}>↻</Text>
          )}
        </TouchableOpacity>
      </View>

      {showStableLoading ? (
        // ✅ STABLE LOADING: Show consistent loading state during optimistic lifecycle
        <View style={styles.perpPositionCard}>
          <BlurView intensity={10} style={styles.buttonBlurView} />
          <LinearGradient
            colors={[
              'transparent',
              COLORS.brandPrimaryLight,
              COLORS.brandPrimaryMedium,
              COLORS.brandPrimaryLight,
              'transparent'
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.perpPositionGradient}
          >
            <View style={styles.perpPositionHeader}>
              <View style={styles.perpPositionHeaderLeft}>
                <View style={styles.perpPositionSymbolContainer}>
                  <Shimmer width={40} height={40} borderRadius={20} />
                  <View style={{ marginLeft: 12 }}>
                    <Shimmer width={80} height={16} borderRadius={8} style={{ marginBottom: 4 }} />
                    <Shimmer width={60} height={12} borderRadius={6} />
                  </View>
                </View>
              </View>
              <Shimmer width={100} height={32} borderRadius={16} />
            </View>

            <View style={styles.perpPositionGrid}>
              <View style={styles.perpPositionRow}>
                <View style={styles.perpPositionDetail}>
                  <Shimmer width={60} height={12} borderRadius={6} style={{ marginBottom: 4 }} />
                  <Shimmer width={35} height={14} borderRadius={7} />
                </View>
                <View style={styles.perpPositionDetail}>
                  <Shimmer width={60} height={12} borderRadius={6} style={{ marginBottom: 4 }} />
                  <Shimmer width={35} height={14} borderRadius={7} />
                </View>
                <View style={styles.perpPositionDetail}>
                  <Shimmer width={60} height={12} borderRadius={6} style={{ marginBottom: 4 }} />
                  <Shimmer width={35} height={14} borderRadius={7} />
                </View>
              </View>
              <View style={styles.perpPositionRow}>
                <View style={styles.perpPositionDetail}>
                  <Shimmer width={60} height={12} borderRadius={6} style={{ marginBottom: 4 }} />
                  <Shimmer width={35} height={14} borderRadius={7} />
                </View>
                <View style={styles.perpPositionDetail}>
                  <Shimmer width={60} height={12} borderRadius={6} style={{ marginBottom: 4 }} />
                  <Shimmer width={35} height={14} borderRadius={7} />
                </View>
                <View style={styles.perpPositionDetail}>
                  <Shimmer width={60} height={12} borderRadius={6} style={{ marginBottom: 4 }} />
                  <Shimmer width={60} height={14} borderRadius={7} />
                </View>
              </View>
            </View>
          </LinearGradient>
        </View>
      ) : (
        <>
          {/* ✅ SIMPLIFIED: All positions (including optimistic) come from Redux positions array */}
          {hasPositions ? (
            positions.map((position, index) => {
              // Check if this position is being closed
              const isPositionClosing = closingPositionInfo?.marketIndex === position.marketIndex &&
                closingPositionInfo?.direction === position.direction;

              return (
                <PerpPositionCard
                  key={`${position.marketIndex}-${position.direction}${position.isOptimistic ? `-opt-${position.optimisticId || Date.now()}` : '-real'}`}
                  position={position}
                  index={index}
                  isLast={index === positions.length - 1}
                  onClosePosition={onClosePosition}
                  formatUsd={formatUsd}
                  getProfitColor={getProfitColor}
                  getProfitPrefix={getProfitPrefix}
                  onPricesUpdated={onPricesUpdated}
                  showToast={showToast}
                  hideToast={hideToast}
                  positions={positions}
                  fetchPositions={fetchPositions}
                  refreshPerpBalance={refreshPerpBalance}
                  closingStatus={isPositionClosing ? closingPositionInfo?.status : undefined}
                  onDismissClosingStatus={onDismissClosingStatus}
                  onRefreshClosingStatus={onRefreshClosingStatus}
                  isAutoRefreshing={isAutoRefreshing}
                />
              );
            })
          ) : (
            // ✅ STABLE UI: Only show "No positions" when truly no positions and not loading
            !isLoadingPositions && !isWaitingForNewPosition ? (
              <View style={styles.noPositions}>
                <Text style={styles.noPositionsText}>No open positions</Text>
              </View>
            ) : null
          )}
        </>
      )}

      {/* ✅ NEW: Redux-based PnL Summary Modal */}
      <PnLSummaryModal
        isVisible={shouldShowPnLModal && isScreenFocused}
        position={pnlModalState.positionData}
        onClose={handlePnLModalClose}
        formatUsd={formatUsd}
        getProfitColor={getProfitColor}
        getProfitPrefix={getProfitPrefix}
      />
    </View>
  );
};

export default Positions; 