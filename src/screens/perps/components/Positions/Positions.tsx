import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import COLORS from '@/assets/colors';
import { PerpPositionCard } from '@/screens/Home/components/PerpPositionCard';
import Icons from '@/assets/svgs';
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
  showToast: (message: string, isError?: boolean) => void;
  hideToast: () => void;
}

const Positions: React.FC<PositionsProps> = ({
  positions,
  isLoadingPositions,
  onClosePosition,
  onEditStopLoss,
  onRefresh,
  onPricesUpdated,
  showToast,
  hideToast,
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
          <PerpPositionCard
            key={`${position.marketIndex}-${index}`}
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
          />
        ))
      )}
    </View>
  );
};

export default Positions; 