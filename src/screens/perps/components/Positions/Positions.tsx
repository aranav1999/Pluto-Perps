import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
} from 'react-native';
import COLORS from '@/assets/colors';
import { PerpPositionCard } from '@/screens/Home/components/PerpPositionCard';
import Icons from '@/assets/svgs';
import { Shimmer } from '@/shared/components';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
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
  };
}

// Pending Position Shimmer Component
const PendingPositionShimmer: React.FC<{
  marketSymbol: string;
  direction: 'LONG' | 'SHORT';
}> = ({ marketSymbol, direction }) => {
  const [shimmerOpacity] = React.useState(new Animated.Value(0));

  React.useEffect(() => {
    const shimmerAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerOpacity, {
          toValue: 0.4,
          duration: 1200,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerOpacity, {
          toValue: 0.1,
          duration: 1200,
          useNativeDriver: true,
        }),
      ])
    );

    shimmerAnimation.start();

    return () => {
      shimmerAnimation.stop();
    };
  }, []);

  const directionColor = direction === 'LONG' ? COLORS.successGreen : COLORS.errorRed;
  const ArrowIcon = direction === 'LONG' ? Icons.LongArrow : Icons.ShortArrow;

  return (
    <View style={[styles.pendingPositionCard]}>
      <BlurView intensity={10} style={styles.pendingPositionBlurView} />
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
        style={[styles.pendingPositionGradient, { opacity: 0.7 }]}
      >
        {/* Shimmer overlay */}
        <Animated.View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: COLORS.brandPrimary,
            opacity: shimmerOpacity,
            borderRadius: 16,
            zIndex: 1,
          }}
        />

        {/* Header Row */}
        <View style={styles.pendingPositionHeader}>
          <View style={styles.pendingPositionHeaderLeft}>
            <View style={styles.pendingPositionSymbolContainer}>
              {/* Token placeholder */}
              <View style={styles.pendingTokenImageContainer}>
                <Shimmer width={44} height={44} borderRadius={22} />
              </View>

              {/* Position Text */}
              <View style={styles.pendingPositionTextContainer}>
                <Text style={styles.pendingPositionSymbol}>
                  {marketSymbol} {direction}
                </Text>
                <Text style={styles.pendingPositionSubtext}>Processing order...</Text>
              </View>

              {/* Direction Arrow */}
              <ArrowIcon width={18} height={18} color={directionColor} />
            </View>
          </View>

          {/* Processing indicator */}
          <View style={styles.pendingProcessingIndicator}>
            <ActivityIndicator size="small" color={COLORS.brandPrimary} />
            <Text style={styles.pendingProcessingText}>Filling...</Text>
          </View>
        </View>

        {/* Shimmer Details Grid */}
        <View style={styles.pendingPositionGrid}>
          {/* Row 1 */}
          <View style={styles.pendingPositionRow}>
            <View style={styles.pendingPositionDetail}>
              <Text style={styles.pendingDetailLabel}>Collateral</Text>
              <Shimmer width={80} height={16} borderRadius={4} />
            </View>
            <View style={styles.pendingPositionDetail}>
              <Text style={styles.pendingDetailLabel}>Entry Price</Text>
              <Shimmer width={80} height={16} borderRadius={4} />
            </View>
            <View style={styles.pendingPositionDetail}>
              <Text style={styles.pendingDetailLabel}>Est. Net PnL</Text>
              <View style={styles.pendingPnlContainer}>
                <Shimmer width={90} height={16} borderRadius={4} style={{ marginBottom: 2 }} />
                <Shimmer width={60} height={12} borderRadius={3} />
              </View>
            </View>
          </View>

          {/* Row 2 */}
          <View style={styles.pendingPositionRow}>
            <View style={styles.pendingPositionDetail}>
              <Text style={styles.pendingDetailLabel}>Take Profit</Text>
              <Shimmer width={60} height={16} borderRadius={4} />
            </View>
            <View style={styles.pendingPositionDetail}>
              <Text style={styles.pendingDetailLabel}>Stop Loss</Text>
              <Shimmer width={60} height={16} borderRadius={4} />
            </View>
            <View style={styles.pendingPositionDetail}>
              <Text style={styles.pendingDetailLabel}>Liquidation price</Text>
              <Shimmer width={80} height={16} borderRadius={4} />
            </View>
          </View>
        </View>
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
}) => {
  // Helper functions for PerpPositionCard
  const formatUsd = (value: number): string => {
    return `$${value.toFixed(2)}`;
  };

  const getProfitColor = (value: number): string => {
    return value >= 0 ? COLORS.successGreen : COLORS.errorRed;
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
          <ActivityIndicator color={COLORS.brandPrimary} />
          <Text style={styles.positionsLoadingText}>Loading positions...</Text>
        </View>
      ) : (
        <>
          {/* Show pending position at the top when waiting for new position */}
          {showPendingPosition && (
            <PendingPositionShimmer
              marketSymbol={pendingOrderInfo.marketSymbol}
              direction={pendingOrderInfo.direction}
            />
          )}

          {/* Existing positions */}
          {hasPositions ? (
            positions.map((position, index) => (
              <PerpPositionCard
                key={`${position.marketIndex}-${index}`}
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
              />
            ))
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