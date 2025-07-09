import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import COLORS from '@/assets/colors';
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
  onClosePosition: (marketIndex: number) => void;
  onEditStopLoss: (position: Position) => void;
}

const Positions: React.FC<PositionsProps> = ({
  positions,
  isLoadingPositions,
  onClosePosition,
  onEditStopLoss,
}) => {
  return (
    <View style={styles.positionsSection}>
      <Text style={styles.positionsSectionTitle}>Your Open Positions</Text>

      {isLoadingPositions ? (
        <View style={styles.positionsLoading}>
          <ActivityIndicator color={COLORS.brandPrimary} />
          <Text style={styles.positionsLoadingText}>Loading positions...</Text>
        </View>
      ) : positions.length === 0 ? (
        <View style={styles.noPositions}>
          <Text style={styles.noPositionsText}>No open positions</Text>
        </View>
      ) : (
        positions.map((position, index) => (
          <View key={`${position.marketIndex}-${index}`} style={styles.positionCard}>
            {/* Position Header */}
            <View style={styles.positionHeader}>
              <View style={styles.positionHeaderLeft}>
                <View style={[
                  styles.positionDirectionBadge,
                  { backgroundColor: position.direction === 'LONG' ? '#34C759' : '#FF3B30' }
                ]}>
                  <Text style={styles.positionDirectionText}>{position.direction}</Text>
                </View>
                {/* Trending line icon for LONG positions */}
                {position.direction === 'LONG' && (
                  <View style={styles.trendIcon}>
                    <Text style={styles.trendIconText}>📈</Text>
                  </View>
                )}
                <View style={styles.positionLeverageBadge}>
                  <Text style={styles.positionLeverageText}>{position.leverage}x</Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.closePositionButton}
                onPress={() => onClosePosition(position.marketIndex)}
              >
                <Text style={styles.closePositionButtonText}>Close Position</Text>
              </TouchableOpacity>
            </View>

            {/* Position Details Grid */}
            <View style={styles.positionDetailsGrid}>
              <View style={styles.positionDetailRow}>
                <Text style={styles.positionDetailLabel}>Collateral</Text>
                <Text style={styles.positionDetailValue}>${position.collateral.toFixed(2)}</Text>
              </View>

              <View style={styles.positionDetailRow}>
                <Text style={styles.positionDetailLabel}>Entry Price</Text>
                <Text style={styles.positionDetailValue}>${position.entryPrice.toFixed(3)}</Text>
              </View>

              <View style={styles.positionDetailRow}>
                <Text style={styles.positionDetailLabel}>Est. Net PnL</Text>
                <Text style={[
                  styles.positionDetailValue,
                  { color: position.pnlValue >= 0 ? '#34C759' : '#FF3B30' }
                ]}>
                  {position.pnlValue >= 0 ? '+' : ''}${position.pnlValue.toFixed(2)} ({position.pnlPercentage.toFixed(2)}%)
                </Text>
              </View>

              <View style={styles.positionDetailRow}>
                <Text style={styles.positionDetailLabel}>Take Profit</Text>
                <View style={styles.positionDetailWithIcon}>
                  <Text style={styles.positionDetailValue}>
                    {position.takeProfitPrice ? `$${position.takeProfitPrice.toFixed(3)}` : '—'}
                  </Text>
                  <TouchableOpacity
                    style={styles.editButton}
                    onPress={() => onEditStopLoss(position)}
                  >
                    <Text style={styles.editButtonText}>Edit</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.positionDetailRow}>
                <Text style={styles.positionDetailLabel}>Stop Loss</Text>
                <View style={styles.positionDetailWithIcon}>
                  <Text style={styles.positionDetailValue}>
                    {position.stopLossPrice ? `$${position.stopLossPrice.toFixed(3)}` : '—'}
                  </Text>
                  <TouchableOpacity
                    style={styles.editButton}
                    onPress={() => onEditStopLoss(position)}
                  >
                    <Text style={styles.editButtonText}>Edit</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.positionDetailRow}>
                <Text style={styles.positionDetailLabel}>Liquidation price</Text>
                <Text style={styles.positionDetailValue}>
                  {position.liquidationPrice > 0 ? `$${position.liquidationPrice.toFixed(3)}` : '—'}
                </Text>
              </View>
            </View>
          </View>
        ))
      )}
    </View>
  );
};

export default Positions; 