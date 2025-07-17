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
import OrderStatusIndicator from '../OrderStatusIndicator';
import styles from './styles';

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
}

interface PositionsProps {
  positions: Position[];
  isLoadingPositions: boolean;
  onClosePosition: (marketIndex: number) => Promise<{ success: boolean; message?: string }>;
  onEditStopLoss: (position: Position) => void;
  onRefresh: () => void;
  onPricesUpdated?: (marketIndex: number, stopLoss: number | null, takeProfit: number | null) => void;
  showToast: (message: string, isError?: boolean, showLoading?: boolean) => void;
  hideToast: () => void;
  fetchPositions?: (forceRefresh: boolean) => Promise<Position[] | undefined>;
  refreshPerpBalance?: () => Promise<void>;
  isWaitingForNewPosition?: boolean;
  pendingOrderInfo?: {
    marketSymbol: string;
    direction: 'LONG' | 'SHORT';
    amount: number;
    leverage: number;
    positionSize: number;
    estimatedLiquidationPrice: string;
    estimatedFees: string;
    currentPrice: number;
    marketIndex: number;
    status: 'placing' | 'filling' | 'processing' | 'finalizing';
  };
  closingPositionInfo?: {
    marketIndex: number;
    direction: 'LONG' | 'SHORT';
    marketSymbol: string;
    status: 'closing' | 'processing' | 'finalizing' | 'updating';
  };
  onDismissClosingStatus?: () => void;
  onRefreshClosingStatus?: () => Promise<void>;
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

// Pending Order Card Component - Styled exactly like confirmed positions
const PendingOrderCard: React.FC<{
  pendingOrderInfo: {
    marketSymbol: string;
    direction: 'LONG' | 'SHORT';
    amount: number;
    leverage: number;
    positionSize: number;
    estimatedLiquidationPrice: string;
    estimatedFees: string;
    currentPrice: number;
    marketIndex: number;
    status: 'placing' | 'filling' | 'processing' | 'finalizing';
  };
}> = ({ pendingOrderInfo }) => {
  const directionColor = pendingOrderInfo.direction === 'LONG' ? COLORS.successGreen : COLORS.errorRed;
  const ArrowIcon = pendingOrderInfo.direction === 'LONG' ? Icons.LongArrow : Icons.ShortArrow;
  const isLongPosition = pendingOrderInfo.direction === 'LONG';

  // Get token image using same logic as confirmed positions
  const tokenImageUri = getTokenImageUrl(pendingOrderInfo.marketSymbol);

  // Same gradient colors as confirmed positions
  const gradientColors: [string, string, ...string[]] = [
    'transparent',
    COLORS.brandPrimaryLight,
    COLORS.brandPrimaryMedium,
    COLORS.brandPrimaryLight,
    'transparent'
  ];

  return (
    <View style={styles.perpPositionCard}>
      <BlurView intensity={10} style={styles.buttonBlurView} />
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.perpPositionGradient}
      >
        {/* Header Row - Same structure as confirmed positions */}
        <View style={styles.perpPositionHeader}>
          <View style={styles.perpPositionHeaderLeft}>
            <View style={styles.perpPositionSymbolContainer}>
              {/* Token Image with stripes - Same as confirmed positions */}
              <View style={styles.perpTokenImageContainer}>
                {tokenImageUri ? (
                  <View style={styles.perpTokenImageWrapper}>
                    <Image
                      source={{ uri: tokenImageUri }}
                      style={styles.perpTokenImage}
                      onError={() => {
                        console.warn(`Failed to load image for ${pendingOrderInfo.marketSymbol}`);
                      }}
                    />
                    {/* Striped overlay */}
                    <View style={styles.perpTokenImageStripes}>
                      <View style={[styles.perpTokenStripe, { backgroundColor: directionColor }]} />
                      <View style={[styles.perpTokenStripe, { backgroundColor: directionColor }]} />
                      <View style={[styles.perpTokenStripe, { backgroundColor: directionColor }]} />
                    </View>
                  </View>
                ) : (
                  <View style={styles.perpTokenImagePlaceholder}>
                    <Text style={styles.perpTokenImageText}>
                      {pendingOrderInfo.marketSymbol.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
              </View>

              {/* Position Text - Same as confirmed positions */}
              <Text style={styles.perpPositionSymbol}>
                {pendingOrderInfo.marketSymbol} {pendingOrderInfo.direction}
              </Text>

              {/* Direction Arrow - Same as confirmed positions */}
              <ArrowIcon width={18} height={18} color={directionColor} />
            </View>
          </View>

          {/* Status instead of Close button */}
          <View style={styles.perpCloseButton}>
            <Text style={styles.perpCloseButtonText}>
              {pendingOrderInfo.leverage === 1.1 ? '1.1x' : `${pendingOrderInfo.leverage}x`} Leverage
            </Text>
          </View>
        </View>

        {/* Position Details Grid - Exact same fields as confirmed positions */}
        <View style={styles.perpPositionGrid}>
          {/* Row 1 */}
          <View style={styles.perpPositionRow}>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Collateral</Text>
              <Text style={styles.perpDetailValue}>${pendingOrderInfo.amount.toFixed(2)}</Text>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Entry Price</Text>
              <Text style={styles.perpDetailValue}>${pendingOrderInfo.currentPrice.toFixed(2)}</Text>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Est. Net PnL</Text>
              <Text style={styles.perpDetailValue}>--</Text>
            </View>
          </View>

          {/* Row 2 */}
          <View style={styles.perpPositionRow}>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Take Profit</Text>
              <Text style={styles.perpDetailValue}>--</Text>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Stop Loss</Text>
              <Text style={styles.perpDetailValue}>--</Text>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Liquidation price</Text>
              <Text style={styles.perpDetailValue}>${pendingOrderInfo.estimatedLiquidationPrice}</Text>
            </View>
          </View>
        </View>

        {/* Status Indicator at bottom */}
        <OrderStatusIndicator status={pendingOrderInfo.status} />
      </LinearGradient>
    </View>
  );
};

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
  pendingOrderInfo,
  closingPositionInfo,
  onDismissClosingStatus,
  onRefreshClosingStatus,
}) => {
  // 🔍 LOG: Positions data in Positions component
  console.log(`🔍 Positions.render - Positions data for UI:`, {
    positionsCount: positions.length,
    isLoadingPositions,
    isWaitingForNewPosition,
    positions: positions.map(pos => ({
      marketIndex: pos.marketIndex,
      market: pos.market,
      direction: pos.direction,
      pnlValue: pos.pnlValue,
      collateral: pos.collateral,
      leverage: pos.leverage
    })),
    pendingOrderInfo: pendingOrderInfo ? {
      marketIndex: pendingOrderInfo.marketIndex,
      direction: pendingOrderInfo.direction,
      status: pendingOrderInfo.status
    } : null,
    closingPositionInfo: closingPositionInfo ? {
      marketIndex: closingPositionInfo.marketIndex,
      direction: closingPositionInfo.direction,
      status: closingPositionInfo.status
    } : null,
    dataFlow: 'Redux state → Positions component → PerpPositionCard'
  });

  // Helper functions for PerpPositionCard
  const formatUsd = (value: number): string => {
    return `$${value.toFixed(2)}`;
  };

  const getProfitColor = (value: number): string => {
    if (value > 0) return COLORS.successGreen;
    if (value < 0) return COLORS.errorRed;
    return COLORS.greyMid;
  };

  const getProfitPrefix = (value: number): string => {
    return value >= 0 ? '+' : '';
  };

  const hasPositions = positions.length > 0;
  const showPendingPosition = isWaitingForNewPosition && pendingOrderInfo;

  return (
    <View style={styles.positionsSection}>
      <View style={styles.positionsSectionHeader}>
        <Text style={styles.positionsSectionTitle}>Your Open Positions</Text>
        <TouchableOpacity
          style={styles.refreshButton}
          onPress={onRefresh}
          disabled={isLoadingPositions}
        >
          <Text style={styles.refreshButtonText}>↻</Text>
        </TouchableOpacity>
      </View>

      {isLoadingPositions && !hasPositions && !showPendingPosition ? (
        <View style={styles.positionsLoading}>
          {/* Skeleton loading card */}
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
              {/* Header skeleton */}
              <View style={styles.perpPositionHeader}>
                <View style={styles.perpPositionHeaderLeft}>
                  <View style={styles.perpPositionSymbolContainer}>
                    {/* Token image skeleton */}
                    <View style={styles.perpTokenImageContainer}>
                      <Shimmer width={40} height={40} borderRadius={20} />
                    </View>
                    {/* Symbol text skeleton */}
                    <Shimmer width={80} height={16} borderRadius={8} style={{ marginLeft: 8 }} />
                    {/* Arrow skeleton */}
                    <Shimmer width={18} height={18} borderRadius={9} style={{ marginLeft: 8 }} />
                  </View>
                </View>
                {/* Leverage button skeleton */}
                <Shimmer width={70} height={28} borderRadius={14} />
              </View>

              {/* Position details grid skeleton */}
              <View style={styles.perpPositionGrid}>
                {/* Row 1 */}
                <View style={styles.perpPositionRow}>
                  <View style={styles.perpPositionDetail}>
                    <Shimmer width={60} height={12} borderRadius={6} style={{ marginBottom: 4 }} />
                    <Shimmer width={50} height={14} borderRadius={7} />
                  </View>
                  <View style={styles.perpPositionDetail}>
                    <Shimmer width={60} height={12} borderRadius={6} style={{ marginBottom: 4 }} />
                    <Shimmer width={55} height={14} borderRadius={7} />
                  </View>
                  <View style={styles.perpPositionDetail}>
                    <Shimmer width={60} height={12} borderRadius={6} style={{ marginBottom: 4 }} />
                    <Shimmer width={45} height={14} borderRadius={7} />
                  </View>
                </View>

                {/* Row 2 */}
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
        </View>
      ) : (
        <>
          {/* Show pending order at the top when waiting for new position */}
          {showPendingPosition && (
            <PendingOrderCard
              pendingOrderInfo={pendingOrderInfo}
            />
          )}

          {/* Existing positions */}
          {hasPositions ? (
            positions.map((position, index) => {
              // Check if this position is being closed
              const isPositionClosing = closingPositionInfo?.marketIndex === position.marketIndex &&
                closingPositionInfo?.direction === position.direction;

              return (
                <PerpPositionCard
                  key={`${position.marketIndex}-${position.direction}`}
                  position={position}
                  index={index}
                  isLast={index === positions.length - 1 && !showPendingPosition}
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
                />
              );
            })
          ) : !showPendingPosition ? (
            <View style={styles.noPositions}>
              <Text style={styles.noPositionsText}>No open positions</Text>
            </View>
          ) : null}
        </>
      )}
    </View>
  );
};

export default Positions; 