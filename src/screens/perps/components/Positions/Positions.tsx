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
import Icons from '@/assets/svgs';
import { Shimmer } from '@/shared/components';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import styles from './styles';
import { PollingState } from '@/shared/state/perpsPositions/pollingTypes';
import meanPluto from '@/assets/images/mean_pluto.png';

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
  // ✅ NEW: Manual loading state for refresh icon only
  isManualRefreshLoading?: boolean;
  onClosePosition: (marketIndex: number) => Promise<{ success: boolean; message?: string }>;
  onEditStopLoss: (position: Position) => void;
  onRefresh: () => void;
  onPricesUpdated?: (marketIndex: number, stopLoss: number | null, takeProfit: number | null) => void;
  showToast: (message: string, isError?: boolean, isSuccess?: boolean, marketLogo?: string) => void;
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
  // ✅ NEW: Drift service readiness to prevent loading flicker
  isDriftServiceReady?: boolean;
}

// Get token image URL - same as PerpPositionCard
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

// ✅ REMOVED: PendingOrderCard component - optimistic positions now handled in PerpPositionCard

const Positions: React.FC<PositionsProps> = ({
  positions,
  isLoadingPositions,
  // ✅ NEW: Manual loading state for refresh icon
  isManualRefreshLoading = false,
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
  // ✅ NEW: Drift service readiness to prevent loading flicker
  isDriftServiceReady = true,
}) => {
  // ✅ REMOVED: PnL modal state and handlers - only HomeScreen manages the modal now

  // ✅ REMOVED: Dual refresh monitoring - now handled by PositionPollingManager only
  // ✅ SIMPLIFIED: Manual refresh button behavior
  const handleManualRefresh = () => {
    console.log('🔄 Positions: Manual refresh requested');
    onRefresh(); // Just call the parent refresh function
  };

  // 🔍 LOG: Positions data in Positions component
  console.log(`🔍 Positions.render - Positions data for UI:`, {
    positionsCount: positions.length,
    isLoadingPositions,
    isManualRefreshLoading, // ✅ NEW: Manual refresh loading state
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
    dataFlow: 'Redux state → Positions component → PerpPositionCard (manual refresh isolated)'
  });

  // ✅ REMOVED: Helper functions now received as props

  const hasPositions = positions.length > 0;
  const hasOptimisticPositions = positions.some(pos => pos.isOptimistic);
  const hasOnlyOptimisticPositions = hasPositions && positions.every(pos => pos.isOptimistic);

  // ✅ FIXED: Only show skeleton for:
  // 1. Manual refresh when no positions
  // 2. Waiting for new position (optimistic flow)
  // 3. Initial load ONLY when drift service isn't ready yet (first time opening app)
  const showStableLoading = (isManualRefreshLoading && !hasPositions) ||
    (isWaitingForNewPosition && !hasPositions) ||
    (isLoadingPositions && !hasPositions && !isDriftServiceReady); // Initial load only
  // Background fetches with ready service = silent updates, no skeleton

  console.log('🔍 Positions loading state:', {
    hasPositions,
    hasOptimisticPositions,
    hasOnlyOptimisticPositions,
    isLoadingPositions: isLoadingPositions, // Global loading (background + manual)
    isManualRefreshLoading: isManualRefreshLoading, // Manual only
    isWaitingForNewPosition,
    isDriftServiceReady,
    showStableLoading,
    skeletonTrigger: showStableLoading ? 
      (isManualRefreshLoading ? 'manual_refresh' : 
       isWaitingForNewPosition ? 'new_position' : 'initial_load') : 'none'
  });

  return (
    <View style={styles.positionsSection}>
      {/* Positions Header */}
      <View style={styles.positionsSectionHeader}>
        <Text style={styles.positionsSectionTitle}>Positions</Text>
        <TouchableOpacity
          style={styles.refreshButton}
          onPress={handleManualRefresh}
          disabled={isManualRefreshLoading}
        >
          {isManualRefreshLoading ? (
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
            <View style={styles.positionsContainer}>
              {positions.map((position, index) => {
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
                    isAutoRefreshing={false} // No longer managed here
                  />
                );
              })}
            </View>
          ) : (
            // ✅ STABLE UI: Show "No positions" when no positions and not showing skeleton
            !showStableLoading ? (
              <View style={styles.noPositionsContainer}>
                <Image source={meanPluto} style={styles.noPositionsImage} />
                <Text style={styles.noPositionsTitle}>No open positions!</Text>
              </View>
            ) : null
          )}
        </>
      )}

      {/* ✅ REMOVED: Duplicate PnL Modal - only HomeScreen should render it to prevent conflicts */}
    </View>
  );
};

export default Positions; 