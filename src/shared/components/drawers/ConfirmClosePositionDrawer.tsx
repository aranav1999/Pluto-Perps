import React, { useMemo } from 'react';
import { View, Text, Image, TouchableOpacity, ActivityIndicator } from 'react-native';
import { BaseDrawer } from './BaseDrawer';
import styles from './ConfirmClosePositionDrawer.styles';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { getTokenImageUrl } from '@/shared/config/tokenMaps';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { selectPositionByMarketIndex } from '@/shared/state/perpsPositions/selectors';

export type ConfirmClosePositionData = {
  symbol?: string;
  side: 'long' | 'short';
  size: number;
  entryPrice: number;
  currentPrice: number;
  pnl?: number;
  pnlPercentage?: number;
};

type Props = {
  visible: boolean;
  position?: ConfirmClosePositionData;
  marketIndex?: number;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
};

const formatNumber = (n?: number, digits = 2) => {
  if (n === undefined || n === null || isNaN(n)) return '—';
  return Number(n).toFixed(digits);
};

const getProfitColor = (value?: number) => {
  if (value === undefined || value === null || isNaN(value)) return COLORS.greyMid;
  return value >= 0 ? COLORS.neonGreen : COLORS.neonRed;
};

export const ConfirmClosePositionDrawer: React.FC<Props> = ({
  visible,
  position,
  marketIndex,
  onConfirm,
  onCancel,
  loading = false,
}) => {
  const walletAddress = useAppSelector(state => state.auth.address);
  const reduxPosition = useAppSelector(state => (
    walletAddress && marketIndex != null
      ? selectPositionByMarketIndex(state, walletAddress, marketIndex)
      : null
  ));

  const mergedData = useMemo(() => {
    if (reduxPosition) {
      return {
        symbol: reduxPosition.market,
        side: reduxPosition.direction === 'LONG' ? 'long' as const : 'short' as const,
        size: reduxPosition.baseAssetAmount,
        entryPrice: reduxPosition.entryPrice,
        currentPrice: reduxPosition.currentPrice,
        pnl: reduxPosition.pnlValue,
        pnlPercentage: reduxPosition.pnlPercentage,
      } as ConfirmClosePositionData;
    }
    return position;
  }, [reduxPosition, position]);

  const marketSymbol = (mergedData?.symbol || 'SOL').replace('DRIFT:', '').replace('-PERP', '');
  const tokenIcon = getTokenImageUrl(marketSymbol);
  const sideColor = mergedData?.side === 'long' ? COLORS.neonGreen : COLORS.neonRed;

  return (
    <BaseDrawer
      visible={visible}
      onClose={onCancel}
      title="Close Position"
      allowBackdropClose={!loading}
      allowDragToClose={!loading}
      showHandle
      contentStyle={{ paddingHorizontal: 6 }}
      height={'auto'}
    >
      <View style={styles.container}>

        <View style={styles.card}>
          {/* Market */}
          <View style={styles.row}>
            <Text style={styles.label}>Market</Text>
            <View style={styles.marketInfo}>
              <Image source={{ uri: tokenIcon }} style={styles.marketIcon} />
              <Text style={styles.value}>{marketSymbol}</Text>
            </View>
          </View>

          {/* Side */}
          <View style={styles.row}>
            <Text style={styles.label}>Side</Text>
            <View style={styles.sideContainer}>
              {mergedData?.side === 'long' ? (
                <Icons.LongArrow />
              ) : (
                <Icons.ShortArrow />
              )}
              <Text style={[styles.value, { color: sideColor }]}>
                {(mergedData?.side || 'long').toUpperCase()}
              </Text>
            </View>
          </View>

          {/* Size */}
          <View style={styles.row}>
            <Text style={styles.label}>Size</Text>
            <Text style={styles.value}>
              {formatNumber(mergedData?.size, 6)} {marketSymbol}
            </Text>
          </View>

          {/* Entry Price */}
          <View style={styles.row}>
            <Text style={styles.label}>Entry Price</Text>
            <Text style={styles.value}>${formatNumber(mergedData?.entryPrice, 2)}</Text>
          </View>

          {/* Current Price */}
          <View style={styles.row}>
            <Text style={styles.label}>Current Price</Text>
            <Text style={styles.value}>${formatNumber(mergedData?.currentPrice, 2)}</Text>
          </View>

          {/* Net PnL */}
          <View style={styles.row}>
            <Text style={styles.label}>Net PnL</Text>
            <Text style={[styles.value, { color: getProfitColor(mergedData?.pnl) }]}>
              {mergedData?.pnl !== undefined && mergedData?.pnl !== null && mergedData?.pnl >= 0 ? '+' : ''}
              ${formatNumber(mergedData?.pnl, 2)}
              {mergedData?.pnlPercentage !== undefined && mergedData?.pnlPercentage !== null && (
                <Text style={{ color: getProfitColor(mergedData?.pnl) }}>
                  {' '}
                  ({mergedData?.pnlPercentage! >= 0 ? '+' : ''}
                  {formatNumber(mergedData?.pnlPercentage, 1)}%)
                </Text>
              )}
            </Text>
          </View>
        </View>

        <Text style={styles.disclaimer}>This will close the full position at market.</Text>

        <View style={styles.buttons}>
          <TouchableOpacity
            style={[styles.btn, styles.btnCancel]}
            onPress={onCancel}
            disabled={loading}
            activeOpacity={0.8}
          >
            <Text style={styles.btnText}>Cancel</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btn, styles.btnConfirm]}
            onPress={onConfirm}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.btnText}>Confirm</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </BaseDrawer>
  );
};

export default ConfirmClosePositionDrawer;


