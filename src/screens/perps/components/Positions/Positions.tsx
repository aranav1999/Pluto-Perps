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
import { UnifiedButton } from '@/shared/components/UnifiedButton';
import { ButtonVariant } from '@/shared/components/UnifiedButton/types';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import styles from './styles';
import { PollingState } from '@/shared/state/perpsPositions/pollingTypes';
import { getMarketImageUrl } from '@/shared/config/marketImages';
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
  baseAssetAmountPrecise: string;
  isOptimistic?: boolean;
  optimisticId?: string;
  optimisticTimestamp?: number;
  orderStatus?: 'placing' | 'filling' | 'processing' | 'confirmed';
}

interface PositionsProps {
  positions: Position[];
  isLoadingPositions: boolean;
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
  // ✅ SIMPLIFIED: Polling active state
  isPollingActive?: boolean;
  formatUsd: (value: number) => string;
  getProfitColor: (value: number) => string;
  getProfitPrefix: (value: number) => string;
  // ✅ NEW: Screen focus detection
  isScreenFocused?: boolean;
  // ✅ NEW: Drift service readiness to prevent loading flicker
  isDriftServiceReady?: boolean;
  // ✅ NEW: Account status for no account state
  hasUserAccount?: boolean;
  onNavigateToCreateAccount?: () => void;
  // ✅ NEW: Position card press handler for market selection
  onPositionCardPress?: (market: string, marketIndex: number) => void;
}

// ✅ UPDATED: Use dynamic S3 CDN image service instead of hardcoded mappings
const getTokenImageUrl = (tokenSymbol: string): string => {
  return getMarketImageUrl(tokenSymbol);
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
  // ✅ SIMPLIFIED: Polling active state
  isPollingActive = false,
  formatUsd,
  getProfitColor,
  getProfitPrefix,
  // ✅ NEW: Screen focus detection
  isScreenFocused = true,
  // ✅ NEW: Drift service readiness to prevent loading flicker
  isDriftServiceReady = true,
  // ✅ NEW: Account status for no account state
  hasUserAccount = true,
  onNavigateToCreateAccount,
  // ✅ NEW: Position card press handler for market selection
  onPositionCardPress,
}) => {
  // ✅ REMOVED: PnL modal state and handlers - only HomeScreen manages the modal now

  // ✅ REMOVED: Dual refresh monitoring - now handled by PositionPollingManager only
  // ✅ SIMPLIFIED: Manual refresh button behavior
  const handleManualRefresh = () => {
    console.log('🔄 Positions: Manual refresh requested');
    onRefresh(); // Just call the parent refresh function
  };

  // ✅ REMOVED: Helper functions now received as props

  const hasPositions = positions.length > 0;
  const hasOptimisticPositions = positions.some(pos => pos.isOptimistic);
  const hasOnlyOptimisticPositions = hasPositions && positions.every(pos => pos.isOptimistic);

  // ✅ REMOVED: No loading shimmers for positions section
  const showStableLoading = false; // Always false - no loading shimmers
  return (
    <View style={[styles.positionsSection, !hasUserAccount && styles.positionsSectionNoAccount]}>
      {/* Positions Header - Only show when user has account */}
      {hasUserAccount && (
        <View style={styles.positionsSectionHeader}>
          <Text style={styles.positionsSectionTitle}>Open Positions</Text>
          {/* <TouchableOpacity
            style={styles.refreshButton}
            onPress={handleManualRefresh}
            disabled={isManualRefreshLoading}
          >
            {isManualRefreshLoading ? (
              <ActivityIndicator size="small" color={COLORS.brandPrimary} />
            ) : (
              <Text style={{ color: COLORS.brandPrimary, fontSize: 18, fontWeight: '600' }}>↻</Text>
            )}
          </TouchableOpacity> */}
        </View>
      )}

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
                    onCardPress={onPositionCardPress}
                  />
                );
              })}
            </View>
          ) : (
            // ✅ STABLE UI: Show "No positions" or "No account" when no positions and not showing skeleton
            !showStableLoading ? (
              <View style={[styles.noPositionsContainer, !hasUserAccount && styles.noPositionsContainerNoAccount]}>
                <Image source={meanPluto} style={styles.noPositionsImage} />
                {hasUserAccount ? (
                  <Text style={styles.noPositionsTitle}>No open positions!</Text>
                ) : (
                  <>
                    <Text style={styles.noPositionsTitle}>No perp account detected</Text>
                    <Text style={[styles.noPositionsSubtitle, {
                      color: COLORS.greyMid,
                      fontSize: 14,
                      textAlign: 'center',
                      marginBottom: 16,
                      lineHeight: 20
                    }]}>
                      Create a perps account to start trading
                    </Text>
                    {onNavigateToCreateAccount && (
                      <UnifiedButton
                        variant={ButtonVariant.PRIMARY}
                        title="Create Account"
                        onPress={onNavigateToCreateAccount}
                        style={{ marginTop: 8 }}
                        hapticFeedback={true}
                      />
                    )}
                  </>
                )}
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