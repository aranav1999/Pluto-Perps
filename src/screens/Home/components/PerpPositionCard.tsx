import React, { useState, useRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, Image, ActivityIndicator, Animated } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useNavigation } from '@react-navigation/native';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { styles } from '../HomeScreen.styles';
import { Shimmer } from '@/shared/components';
import { useToast } from '@/shared/contexts/ToastContext';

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

interface PerpPositionCardProps {
  position: Position;
  index: number;
  isLast: boolean;
  onClosePosition: (marketIndex: number) => Promise<{ success: boolean; message?: string }>;
  formatUsd: (value: number) => string;
  getProfitColor: (value: number) => string;
  getProfitPrefix: (value: number) => string;
  onPricesUpdated?: (marketIndex: number, stopLoss: number | null, takeProfit: number | null) => void;
  showToast: (message: string, isError?: boolean, showLoading?: boolean, isSuccess?: boolean) => void;
  hideToast: () => void;
  positions?: Position[];
  fetchPositions?: (forceRefresh: boolean) => Promise<Position[] | undefined>;
  refreshPerpBalance?: () => Promise<void>;
  closingStatus?: 'closing' | 'processing' | 'finalizing' | 'updating';
  onDismissClosingStatus?: () => void;
  onRefreshClosingStatus?: () => Promise<void>;
  isAutoRefreshing?: boolean;
}

// Simple token image mapping - no API calls needed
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

export const PerpPositionCard: React.FC<PerpPositionCardProps> = ({
  position,
  index,
  isLast,
  onClosePosition,
  formatUsd,
  getProfitColor,
  getProfitPrefix,
  onPricesUpdated,
  showToast,
  hideToast,
  fetchPositions,
  refreshPerpBalance,
  closingStatus,
  onDismissClosingStatus,
  onRefreshClosingStatus,
  isAutoRefreshing = false,
}) => {
  const navigation = useNavigation();
  const [isClosingPosition, setIsClosingPosition] = useState(false);
  const { showToast: showGlobalToast } = useToast();

  // Component for shimmer on auto-refresh
  const ShimmerValue: React.FC<{ children: React.ReactNode; width?: number }> = ({ children, width = 60 }) => {
    if (isAutoRefreshing) {
      return (
        <Shimmer
          width={width}
          height={16}
          style={{ borderRadius: 4 }}
        />
      );
    }
    return <>{children}</>;
  };

  // 🔍 LOG: Position data being rendered in UI
  console.log(`🔍 PerpPositionCard.render - Position data for UI display:`, {
    marketIndex: position.marketIndex,
    market: position.market,
    direction: position.direction,
    leverage: position.leverage,
    collateral: position.collateral,
    entryPrice: position.entryPrice,
    currentPrice: position.currentPrice,
    pnlValue: position.pnlValue,
    pnlPercentage: position.pnlPercentage,
    takeProfitPrice: position.takeProfitPrice,
    stopLossPrice: position.stopLossPrice,
    liquidationPrice: position.liquidationPrice,
    baseAssetAmount: position.baseAssetAmount,
    notionalValue: position.notionalValue,
    dataFlow: 'Redux state → UI component',
    formattedValues: {
      collateralFormatted: formatUsd(position.collateral),
      entryPriceFormatted: formatUsd(position.entryPrice),
      pnlValueFormatted: `${getProfitPrefix(position.pnlValue)}${formatUsd(Math.abs(position.pnlValue))}`,
      pnlPercentageFormatted: `${position.pnlPercentage.toFixed(2)}%`,
      liquidationPriceFormatted: formatUsd(position.liquidationPrice),
      takeProfitFormatted: position.takeProfitPrice ? formatUsd(position.takeProfitPrice) : '--',
      stopLossFormatted: position.stopLossPrice ? formatUsd(position.stopLossPrice) : '--'
    }
  });

  // Animation for status section
  const statusAnimationHeight = useRef(new Animated.Value(0)).current;
  const statusAnimationOpacity = useRef(new Animated.Value(0)).current;

  // Animate status section based on closingStatus
  useEffect(() => {
    if (closingStatus) {
      // Expand and show status
      Animated.parallel([
        Animated.timing(statusAnimationHeight, {
          toValue: 44, // Reduced height for sleeker look
          duration: 300,
          useNativeDriver: false,
        }),
        Animated.timing(statusAnimationOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: false,
        }),
      ]).start();
    } else {
      // Collapse and hide status
      Animated.parallel([
        Animated.timing(statusAnimationHeight, {
          toValue: 0,
          duration: 300,
          useNativeDriver: false,
        }),
        Animated.timing(statusAnimationOpacity, {
          toValue: 0,
          duration: 300,
          useNativeDriver: false,
        }),
      ]).start();
    }
  }, [closingStatus, statusAnimationHeight, statusAnimationOpacity]);

  // Get static token image URL based on market symbol
  const tokenImageUri = getTokenImageUrl(position.market);

  // Helper functions for status indicator (matching PositionClosingIndicator logic)
  const getStatusText = () => {
    if (!closingStatus) return '';
    switch (closingStatus) {
      case 'closing':
        return 'Your position is being closed...';
      case 'processing':
        return 'Processing your position closure...';
      case 'finalizing':
        return 'Finalizing position closure...';
      case 'updating':
        return 'Position closed - Tap to refresh';
      default:
        return 'Processing...';
    }
  };

  const isUpdating = closingStatus === 'updating';


  // Handler for editing stop loss and take profit
  const handleEditPrices = () => {
    (navigation as any).navigate('StopLossScreen', {
      marketIndex: position.marketIndex,
      currentPrice: position.currentPrice,
      positionSize: position.baseAssetAmount,
      isLong: position.direction === 'LONG',
      symbol: position.market,
      existingStopLoss: position.stopLossPrice,
      existingTakeProfit: position.takeProfitPrice,
      onPricesSet: (stopLoss: number | null, takeProfit: number | null) => {
        console.log('Prices set in StopLossScreen:', { stopLoss, takeProfit });
        if (onPricesUpdated) {
          onPricesUpdated(position.marketIndex, stopLoss, takeProfit);
        }
      },
    });
  };

  // Simplified handler for closing position (polling handled at parent level)
  const handleClosePosition = async () => {
    console.log('🔴 Close button pressed for market:', position.marketIndex);

    if (isClosingPosition) {
      console.log('🔴 Already closing position, returning early');
      return; // Prevent multiple clicks
    }

    try {
      console.log('🔴 Setting closing position state to true');
      setIsClosingPosition(true);

      console.log('🔴 Calling onClosePosition with marketIndex:', position.marketIndex);
      // Call parent close position handler (which manages state and polling)
      const result = await onClosePosition(position.marketIndex);
      console.log('🔴 onClosePosition result:', result);
    } catch (error) {
      console.error('❌ Error closing position:', error);
      showGlobalToast(error instanceof Error ? error.message : 'Failed to close position', true);
    } finally {
      console.log('🔴 Setting closing position state to false');
      setIsClosingPosition(false);
    }
  };

  // Dynamic values based on position direction
  const ArrowIcon = position.direction === 'LONG' ? Icons.LongArrow : Icons.ShortArrow;
  const isLongPosition = position.direction === 'LONG';
  const directionColor = isLongPosition ? COLORS.successGreen : COLORS.errorRed;
  const directionBackgroundColor = isLongPosition ? COLORS.successGreenLight : `${COLORS.errorRed}15`;

  // Dynamic gradient colors
  const gradientColors: [string, string, ...string[]] = [
    'transparent',
    COLORS.brandPrimaryLight,
    COLORS.brandPrimaryMedium,
    COLORS.brandPrimaryLight,
    'transparent'
  ];

  return (
    <View style={[styles.perpPositionCard, isLast && { marginBottom: 0 }]}>
      <BlurView intensity={10} style={styles.buttonBlurView} />
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.perpPositionGradient}
      >


        {/* Header Row */}
        <View style={styles.perpPositionHeader}>
          <View style={styles.perpPositionHeaderLeft}>
            <View style={styles.perpPositionSymbolContainer}>
              {/* Token Image with striped background */}
              <View style={styles.perpTokenImageContainer}>
                {tokenImageUri ? (
                  <View style={styles.perpTokenImageWrapper}>
                    <Image
                      source={{ uri: tokenImageUri }}
                      style={styles.perpTokenImage}
                      onError={() => {
                        console.warn(`Failed to load image for ${position.market}`);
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
                      {position.market.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
              </View>

              {/* Position Text */}
              <Text style={styles.perpPositionSymbol}>
                {position.market} {position.direction}
              </Text>

              {/* Direction Arrow */}
              <ArrowIcon width={18} height={18} color={directionColor} />
            </View>

          </View>

          {/* Close Position Button */}
          <TouchableOpacity
            style={[
              styles.perpCloseButton,
              (isClosingPosition || closingStatus) && { opacity: 0.7 }
            ]}
            onPress={handleClosePosition}
            disabled={isClosingPosition || !!closingStatus}
          >
            {isClosingPosition || closingStatus ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color={COLORS.brandPrimary} />
                <Text style={styles.perpCloseButtonText}>
                  {closingStatus ? 'Processing...' : 'Closing...'}
                </Text>
              </View>
            ) : (
              <Text style={styles.perpCloseButtonText}>Close Position</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Position Details Grid */}
        <View style={styles.perpPositionGrid}>
          {/* Row 1 */}
          <View style={styles.perpPositionRow}>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Collateral</Text>
              <ShimmerValue width={70}>
                <Text style={styles.perpDetailValue}>{formatUsd(position.collateral)}</Text>
              </ShimmerValue>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Entry Price</Text>
              <ShimmerValue width={70}>
                <Text style={styles.perpDetailValue}>{formatUsd(position.entryPrice)}</Text>
              </ShimmerValue>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Est. Net PnL</Text>
              <View style={styles.perpPnlContainer}>
                <ShimmerValue width={80}>
                  <Text
                    style={[
                      styles.perpDetailValue,
                      { color: getProfitColor(position.pnlValue) }
                    ]}
                    numberOfLines={1}
                  >
                    {getProfitPrefix(position.pnlValue)}{formatUsd(Math.abs(position.pnlValue))}
                  </Text>
                </ShimmerValue>
                <ShimmerValue width={60}>
                  <Text
                    style={[
                      styles.perpPnlPercentage,
                      { color: getProfitColor(position.pnlValue) }
                    ]}
                    numberOfLines={1}
                  >
                    ({position.pnlPercentage.toFixed(2)}%)
                  </Text>
                </ShimmerValue>
              </View>
            </View>
          </View>

          {/* Row 2 */}
          <View style={styles.perpPositionRow}>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Take Profit</Text>
              <View style={styles.perpEditableValue}>
                <ShimmerValue width={60}>
                  <Text style={styles.perpDetailValue}>
                    {position.takeProfitPrice ? formatUsd(position.takeProfitPrice) : '--'}
                  </Text>
                </ShimmerValue>
                <TouchableOpacity
                  style={styles.perpEditButton}
                  onPress={handleEditPrices}
                  disabled={!!closingStatus}
                >
                  <Icons.EditIcon width={12} height={12} color={COLORS.brandPrimary} />
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Stop Loss</Text>
              <View style={styles.perpEditableValue}>
                <ShimmerValue width={60}>
                  <Text style={styles.perpDetailValue}>
                    {position.stopLossPrice ? formatUsd(position.stopLossPrice) : '--'}
                  </Text>
                </ShimmerValue>
                <TouchableOpacity
                  style={styles.perpEditButton}
                  onPress={handleEditPrices}
                  disabled={!!closingStatus}
                >
                  <Icons.EditIcon width={12} height={12} color={COLORS.brandPrimary} />
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Liquidation price</Text>
              <ShimmerValue width={70}>
                <Text style={styles.perpDetailValue}>{formatUsd(position.liquidationPrice)}</Text>
              </ShimmerValue>
            </View>
          </View>
        </View>

        {/* Animated Status Section - integrated into card */}
        <Animated.View
          style={{
            height: statusAnimationHeight,
            opacity: statusAnimationOpacity,
            overflow: 'hidden',
          }}
        >
          <TouchableOpacity
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.03)',
              borderTopWidth: 0.5,
              borderTopColor: 'rgba(255, 255, 255, 0.08)',
              paddingHorizontal: 16,
              paddingVertical: 10,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: isUpdating ? 'space-between' : 'center',
              minHeight: 44,
            }}
            onPress={isUpdating ? onRefreshClosingStatus : undefined}
            disabled={!isUpdating}
            activeOpacity={isUpdating ? 0.7 : 1}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <ActivityIndicator size="small" color={COLORS.brandPrimary} />
              <Text style={{
                color: COLORS.brandPrimary,
                fontSize: 13,
                fontWeight: '500',
                letterSpacing: 0.2,
              }}>
                {getStatusText()}
              </Text>
            </View>

            {isUpdating && (
              <TouchableOpacity
                onPress={onDismissClosingStatus}
                style={{
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                  borderRadius: 4,
                  backgroundColor: 'rgba(255, 255, 255, 0.05)',
                }}
              >
                <Text style={{
                  color: 'rgba(255, 255, 255, 0.7)',
                  fontSize: 11,
                  fontWeight: '500',
                }}>
                  Dismiss
                </Text>
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        </Animated.View>
      </LinearGradient>
    </View>
  );
}; 