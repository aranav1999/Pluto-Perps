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
import { PnLSummaryModal } from './PnLSummaryModal';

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
  // ✅ NEW: Optimistic update support
  isOptimistic?: boolean;
  optimisticId?: string;
  optimisticTimestamp?: number;
  orderStatus?: 'placing' | 'filling' | 'processing' | 'confirmed';
}

interface PerpPositionCardProps {
  position: Position;
  index: number;
  isLast: boolean;
  onClosePosition: (marketIndex: number) => Promise<{ 
    success: boolean; 
    message?: string;
    positionFeedback?: {
      marketSymbol: string;
      marketIndex: number;
      direction: string;
      size: number;
      notionalValue: number;
      realizedPnl: number;
      currentPrice: number;
      collateral: number;
      pnlText: string;
      pnlColor: string;
      successMessage: string;
    };
  }>;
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

// ✅ FIXED: Component for showing optimistic values immediately (no shimmer for optimistic data)
const OptimisticValue: React.FC<{ 
  children: React.ReactNode; 
  isOptimistic: boolean; 
  width?: number;
  height?: number;
}> = ({ children, isOptimistic, width = 60, height = 16 }) => {
  // ✅ Show optimistic values immediately - don't shimmer them!
  // Optimistic positions should provide instant visual feedback
  return <>{children}</>;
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
  const [showPnLModal, setShowPnLModal] = useState(false);
  const [closedPositionData, setClosedPositionData] = useState<Position | null>(null);
  const { showToast: showGlobalToast } = useToast();

  // ✅ NEW: Extract optimistic state
  const isOptimistic = position.isOptimistic || false;
  const orderStatus = position.orderStatus;

  // ✅ NEW: Check both local and Redux closing states
  const isPositionClosing = isClosingPosition || (position as any).isClosing || false;

  // ✅ NEW: Monitor for position removal to show delayed celebration
  useEffect(() => {
    // Check if we have pending celebration data for this position
    const pendingData = (window as any).__pendingPnLModal;
    if (pendingData && pendingData.positionData && closingStatus === 'updating') {
      // ✅ FIX: Ensure celebration only happens once per position close
      const celebrationKey = `${pendingData.positionData.marketIndex}-${pendingData.positionData.direction}`;
      const lastCelebrationTime = (window as any).__lastCelebrationTimes?.[celebrationKey] || 0;
      const now = Date.now();
      
      // Only celebrate if it's been more than 5 seconds since last celebration for this position
      if (now - lastCelebrationTime < 5000) {
        console.log('⏭️ PerpPositionCard: Celebration too recent for this position, skipping');
        return;
      }
      
      // Mark celebration time
      if (!(window as any).__lastCelebrationTimes) {
        (window as any).__lastCelebrationTimes = {};
      }
      (window as any).__lastCelebrationTimes[celebrationKey] = now;
      
      // Position is confirmed closed, show celebration
      const { positionData, successMessage } = pendingData;
      
      // Show PnL modal
      setClosedPositionData(positionData);
      setShowPnLModal(true);
      
      // Show success toast
      showToast(successMessage, false, false, true);
      
      // Clear pending data but don't auto-clear the modal
      delete (window as any).__pendingPnLModal;
      
      console.log('🎉 Position confirmed closed - showing PnL modal and toast:', successMessage);
      
      // ✅ FIX: Force immediate position refresh to ensure UI updates
      if (fetchPositions) {
        console.log('🚀 Forcing position refresh to ensure UI updates after close');
        fetchPositions(true).catch(error => {
          console.warn('Failed to force refresh after position close:', error);
        });
      }
    }
  }, [closingStatus, showToast, fetchPositions]);

  // ✅ NEW: Handle PnL modal close - only close when user manually closes it
  const handlePnLModalClose = () => {
    setShowPnLModal(false);
    setClosedPositionData(null);
    
    // Clear celebration time tracking when modal is manually closed
    if (closedPositionData) {
      const celebrationKey = `${closedPositionData.marketIndex}-${closedPositionData.direction}`;
      if ((window as any).__lastCelebrationTimes) {
        delete (window as any).__lastCelebrationTimes[celebrationKey];
      }
    }
    
    console.log('🎯 PerpPositionCard: PnL modal closed by user');
  };

  // ✅ IMPROVED: Component for shimmer on auto-refresh (but respect optimistic positions)
  const ShimmerValue: React.FC<{ children: React.ReactNode; width?: number }> = ({ children, width = 60 }) => {
    // ✅ Don't shimmer optimistic positions - they should show immediately even during refresh
    if (isAutoRefreshing && !isOptimistic) {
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

    if (isPositionClosing) {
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
      
      // ✅ FIXED: Only show immediate loading feedback, delay celebration until confirmed
      if (result.success) {
        // Store position data for later PnL modal when position is confirmed removed
        if (result.positionFeedback) {
          const { realizedPnl } = result.positionFeedback;
          const positionForModal: Position = {
            ...position,
            pnlValue: realizedPnl,
            pnlPercentage: position.collateral > 0 ? (realizedPnl / position.collateral) * 100 : 0,
          };
          
          // Store for when position is actually removed from state
          (window as any).__pendingPnLModal = {
            positionData: positionForModal,
            successMessage: result.positionFeedback.successMessage
          };
        }
        
        // Don't show PnL modal or success toast yet - wait for confirmation
        console.log('🔄 Position close initiated, waiting for confirmation...');
      } else {
        // Show error immediately
        showToast(result.message || 'Failed to close position', true);
      }
    } catch (error) {
      console.error('❌ Error closing position:', error);
      showToast(error instanceof Error ? error.message : 'Failed to close position', true);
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
                  </View>
                ) : (
                  <View style={styles.perpTokenImagePlaceholder}>
                    <Text style={styles.perpTokenImageText}>
                      {position.market.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
              </View>

              {/* Position Text with NEW badge for optimistic positions */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.perpPositionSymbol}>
                  {position.market} {position.direction}
                </Text>
              </View>

              {/* Direction Arrow */}
              <ArrowIcon width={18} height={18} color={directionColor} />
            </View>

          </View>

          {/* Close Position Button */}
          <TouchableOpacity
            style={[
              styles.perpCloseButton,
              (isPositionClosing || isOptimistic) && { opacity: 0.7 }
            ]}
            onPress={handleClosePosition}
            disabled={isPositionClosing || isOptimistic}
          >
            {isPositionClosing || isOptimistic ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color={COLORS.brandPrimary} />
                <Text style={styles.perpCloseButtonText}>
                  {isOptimistic ? (
                    position.orderStatus === 'placing' ? 'Placing Order...' :
                    position.orderStatus === 'filling' ? 'Order Filling...' :
                    position.orderStatus === 'processing' ? 'Processing...' :
                    'Order Pending'
                  ) : (
                    closingStatus ? 'Processing...' : 'Closing...'
                  )}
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
                {/* ✅ Use OptimisticValue for PnL during optimistic updates */}
                <OptimisticValue isOptimistic={isOptimistic} width={140}>
                  <ShimmerValue width={140}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text
                        style={[
                          styles.perpDetailValue,
                          { color: getProfitColor(position.pnlValue) }
                        ]}
                        numberOfLines={1}
                      >
                        {getProfitPrefix(position.pnlValue)}{formatUsd(Math.abs(position.pnlValue))}
                      </Text>
                      <Text
                        style={[
                          styles.perpPnlPercentage,
                          { color: getProfitColor(position.pnlValue), marginLeft: 4 }
                        ]}
                        numberOfLines={1}
                      >
                        ({position.pnlPercentage.toFixed(2)}%)
                      </Text>
                    </View>
                  </ShimmerValue>
                </OptimisticValue>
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
                  disabled={isPositionClosing || isOptimistic}
                >
                  <Icons.EditIcon width={12} height={12} color={isOptimistic ? COLORS.greyMid : COLORS.brandPrimary} />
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
                  disabled={isPositionClosing || isOptimistic}
                >
                  <Icons.EditIcon width={12} height={12} color={isOptimistic ? COLORS.greyMid : COLORS.brandPrimary} />
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Liquidation price</Text>
              {/* ✅ Use OptimisticValue for liquidation price during optimistic updates */}
              <OptimisticValue isOptimistic={isOptimistic} width={70}>
                <ShimmerValue width={70}>
                  <Text style={styles.perpDetailValue}>{formatUsd(position.liquidationPrice)}</Text>
                </ShimmerValue>
              </OptimisticValue>
            </View>
          </View>
        </View>
      </LinearGradient>

      {/* ✅ NEW: PnL Summary Modal for position close celebration */}
      <PnLSummaryModal
        isVisible={showPnLModal}
        position={closedPositionData}
        onClose={handlePnLModalClose}
        formatUsd={formatUsd}
        getProfitColor={getProfitColor}
        getProfitPrefix={getProfitPrefix}
      />
    </View>
  );
}; 