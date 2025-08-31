import React, { useState, useRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, Image, ActivityIndicator, Animated } from 'react-native';
import TokenImage from '@/shared/components/TokenImage';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useNavigation } from '@react-navigation/native';
import { BN } from '@drift-labs/sdk';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { styles } from '../HomeScreen.styles';
import { Shimmer } from '@/shared/components';
import { useToast } from '@/shared/contexts/ToastContext';
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useReduxHooks';
import {
  selectPositionClosingState,
  selectCombinedTPSLForMarket
} from '@/shared/state/perpsPositions/selectors';
import { PositionClosingState } from '@/shared/state/perpsPositions/pollingTypes';
import { markPositionAsClosing, rollbackPositionClose } from '@/shared/state/perpsPositions/reducer';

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
  // ✅ PRECISION FIX: Precise amount stored as string, converted to BN when needed
  baseAssetAmountPrecise: string;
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
  }>;
  formatUsd: (value: number) => string;
  getProfitColor: (value: number) => string;
  getProfitPrefix: (value: number) => string;
  onPricesUpdated?: (marketIndex: number, stopLoss: number | null, takeProfit: number | null, immediate?: boolean) => void;
  showToast: (message: string, isError?: boolean, isSuccess?: boolean, marketLogo?: string) => void;
  hideToast: () => void;
  positions?: Position[];
  fetchPositions?: (forceRefresh: boolean) => Promise<Position[] | undefined>;
  refreshPerpBalance?: () => Promise<void>;
  closingStatus?: 'closing' | 'processing' | 'finalizing' | 'updating';
  onDismissClosingStatus?: () => void;
  onRefreshClosingStatus?: () => Promise<void>;
  isAutoRefreshing?: boolean;
  // ✅ NEW: Chart ref for immediate position removal
  chartRef?: any;
  // ✅ NEW: Card press handler for navigation
  onCardPress?: (market: string, marketIndex: number) => void;
}

// Simple token image mapping - no API calls needed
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
  chartRef, // ✅ NEW: Chart ref for immediate position removal
  onCardPress, // ✅ NEW: Card press handler for navigation
}) => {
  const navigation = useNavigation();
  const dispatch = useAppDispatch(); // ✅ NEW: Redux dispatch for optimistic updates
  const walletAddress = useAppSelector((state) => state.auth.address);

  // ✅ FIXED: Get position closing state with error handling
  const positionClosingState = useAppSelector((state) => {
    try {
      return walletAddress && position?.marketIndex != null
        ? selectPositionClosingState(state, walletAddress, position.marketIndex)
        : null;
    } catch (error) {
      console.warn('⚠️ Error accessing position closing state in PerpPositionCard');
      return null;
    }
  });

  // ✅ NEW: Get combined TPSL data (optimistic + real) for immediate updates
  const combinedTPSLData = useAppSelector((state) => {
    try {
      return walletAddress && position?.marketIndex != null
        ? selectCombinedTPSLForMarket(state, walletAddress, position.marketIndex)
        : null;
    } catch (error) {
      console.warn('⚠️ Error accessing combined TPSL data in PerpPositionCard');
      return null;
    }
  });

  // ✅ SIMPLIFIED: Local state only for UI feedback during API call
  const [isApiCallInProgress, setIsApiCallInProgress] = useState(false);

  // ✅ NEW: Extract optimistic state
  const isOptimistic = position.isOptimistic || false;
  const orderStatus = position.orderStatus;

  // ✅ ENHANCED: Determine if position is in any closing state OR if it's an optimistic position being confirmed
  // ✅ FIXED: Don't consider newly opened positions as "closing"
  const isNewlyOpenedPosition = !isOptimistic && !positionClosingState;
  const isPositionClosing = isApiCallInProgress ||
    (positionClosingState && [
      PositionClosingState.INITIATING,
      PositionClosingState.PENDING,
      PositionClosingState.CONFIRMING
    ].includes(positionClosingState.state)) ||
    (!isNewlyOpenedPosition && !!closingStatus);

  // ✅ NEW: Check if this is an optimistic position that's being confirmed/merged
  const isOptimisticBeingConfirmed = isOptimistic && (
    orderStatus === 'filling' ||
    orderStatus === 'processing' ||
    orderStatus === 'confirmed'
  );

  // ✅ ENHANCED: Get appropriate status text including optimistic confirmation states and transaction confirmation
  const getStatusText = (): string => {
    if (isOptimistic) {
      switch (position.orderStatus) {
        case 'placing': return 'Placing Order...';
        case 'filling': return 'Confirming Order...';
        case 'processing': return 'Merging Position...';
        case 'confirmed': return 'Position Confirmed';
        default: return 'Order Pending';
      }
    }

    // ✅ FIXED: Check if this is a newly opened position that shouldn't show closing status
    // A position is considered "newly opened" if it's not optimistic and doesn't have a positionClosingState
    const isNewlyOpenedPosition = !isOptimistic && !positionClosingState;

    // ✅ ENHANCED: Better status messages for position closing with Swift API
    if (!isNewlyOpenedPosition && closingStatus) {
      switch (closingStatus) {
        case 'closing': return 'Closing via Swift...';
        case 'processing': return 'Processing Close...';
        case 'finalizing': return 'Finalizing Close...';
        // case 'updating': return 'Position Closed - Tap to Refresh';
        default: return 'Processing...';
      }
    }

    if (positionClosingState) {
      switch (positionClosingState.state) {
        case PositionClosingState.INITIATING: return 'Initiating Close...';
        case PositionClosingState.PENDING: return 'Processing Close...';
        case PositionClosingState.CONFIRMING: return 'Finalizing Close...';
        default: return 'Processing...';
      }
    }

    // Show different status during API call to indicate Swift API processing
    if (isApiCallInProgress) {
      return 'Closing Position...';
    }

    // ✅ FIXED: For newly opened positions, show "Close Position" instead of "Closing..."
    return isNewlyOpenedPosition ? 'Close Position' : 'Closing...';
  };

  // ✅ REMOVED: Complex PnL modal handling - now handled by PositionPollingManager
  // ✅ REMOVED: Complex state management - simplified to trigger-only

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
  // Handler for editing stop loss and take profit
  const handleEditPrices = () => {
    (navigation as any).navigate('StopLossScreen', {
      marketIndex: position.marketIndex,
      currentPrice: position.currentPrice,
      entryPrice: position.entryPrice,
      positionSize: position.baseAssetAmount, // Keep for backward compatibility
      positionSizePrecise: new BN(position.baseAssetAmountPrecise), // ✅ PRECISION FIX: Convert string to BN
      isLong: position.direction === 'LONG',
      symbol: position.market,
      existingStopLoss: position.stopLossPrice,
      existingTakeProfit: position.takeProfitPrice,
      liquidationPrice: position.liquidationPrice,
      onPricesSet: (stopLoss: number | null, takeProfit: number | null) => {
        console.log('🎯 Prices set in StopLossScreen with immediate flag:', { stopLoss, takeProfit });
        if (onPricesUpdated) {
          // ✅ IMMEDIATE TP/SL UPDATES: Pass immediate=true to bypass throttling
          onPricesUpdated(position.marketIndex, stopLoss, takeProfit, true);
        }
      },
    });
  };

  // ✅ ENHANCED: Multi-layer optimistic position close with rollback support
  const handleClosePosition = async () => {
    console.log('🚀 Optimistic position close initiated for market:', position.marketIndex);

    if (isPositionClosing) {
      console.log('🔴 Position already closing, ignoring click');
      return; // Prevent multiple clicks
    }

    // Generate unique ID for this close operation
    const closingOptimisticId = `close_${position.marketIndex}_${Date.now()}`;

    try {
      // ✅ PHASE 1: Immediate UX Feedback (0ms response)
      console.log('⚡ Phase 1: Immediate optimistic updates');

      // 1a. Mark position as closing in Redux (immediate UI state change)
      if (walletAddress) {
        dispatch(markPositionAsClosing({
          walletAddress,
          marketIndex: position.marketIndex,
          closingOptimisticId
        }));
        console.log('✅ Redux state marked as closing optimistically');
      }

      // 1b. Remove position from chart immediately (instant visual feedback)
      if (chartRef?.current?.removePositionImmediately) {
        chartRef.current.removePositionImmediately(position.marketIndex);
        console.log('✅ Chart position removed immediately');
      }

      // 1c. Set local loading state
      setIsApiCallInProgress(true);

      // ✅ PHASE 2: API Execution (100-500ms)
      console.log('⚡ Phase 2: API execution');
      const result = await onClosePosition(position.marketIndex);
      console.log('🔴 onClosePosition result:', result);

      if (result.success) {
        console.log('✅ Position close API call successful - polling will handle final confirmation');

        // Show success toast
        const closeMessage = `Closing ${position.direction.toLowerCase()} ${position.market}-perp${position.currentPrice && position.currentPrice > 0 ? ` at ~$${position.currentPrice.toFixed(2)}` : ''}`;
        const tokenImageUri = getTokenImageUrl(position.market);
        showToast(closeMessage, false, true, tokenImageUri);

        // ✅ Keep optimistic state - polling manager will clean up when confirmed
      } else {
        // ✅ PHASE 3: Error Rollback
        console.log('❌ API call failed, rolling back optimistic changes');
        await handleOptimisticRollback(closingOptimisticId, result.message || 'API call failed');
      }
    } catch (error) {
      console.error('❌ Error during optimistic position close:', error);

      // ✅ PHASE 3: Error Rollback
      const errorMessage = error instanceof Error ? error.message : 'Failed to close position';
      await handleOptimisticRollback(closingOptimisticId, errorMessage);
    } finally {
      setIsApiCallInProgress(false);
    }
  };

  // ✅ NEW: Comprehensive rollback mechanism
  const handleOptimisticRollback = async (closingOptimisticId: string, errorMessage: string) => {
    console.log('🔄 Rolling back optimistic position close:', { closingOptimisticId, errorMessage });

    try {
      // 1. Rollback Redux state
      if (walletAddress) {
        dispatch(rollbackPositionClose({
          walletAddress,
          marketIndex: position.marketIndex,
          closingOptimisticId,
          errorMessage
        }));
        console.log('✅ Redux state rollback completed');
      }

      // 2. Restore position on chart
      if (chartRef?.current?.rollbackPositionRemoval) {
        const positionData = {
          id: `position-${position.marketIndex}`,
          entryPrice: position.entryPrice,
          currentPrice: position.currentPrice,
          side: position.direction === 'LONG' ? 'long' as const : 'short' as const,
          size: position.baseAssetAmount,
          pnl: position.pnlValue,
          unrealizedPnl: position.pnlValue,
          symbol: position.market,
          pnlPercentage: position.pnlPercentage,
          stopLossPrice: position.stopLossPrice,
          takeProfitPrice: position.takeProfitPrice,
        };

        chartRef.current.rollbackPositionRemoval(position.marketIndex, positionData);
        console.log('✅ Chart position rollback completed');
      }

      // 3. Show error feedback
      showToast(errorMessage, true);

    } catch (rollbackError) {
      console.error('❌ Error during rollback:', rollbackError);
      showToast('Position close failed and rollback encountered issues', true);
    }
  };

  // ✅ NEW: Handle card press for navigation
  const handleCardPress = () => {
    if (onCardPress && !isPositionClosing && !isOptimisticBeingConfirmed) {
      onCardPress(position.market, position.marketIndex);
    }
  };

  // Dynamic values based on position direction
  const ArrowIcon = position.direction === 'LONG' ? Icons.LongArrow : Icons.ShortArrow;
  const isLongPosition = position.direction === 'LONG';
  const directionColor = isLongPosition ? COLORS.successGreen : COLORS.errorRed;

  // Dynamic gradient colors
  const gradientColors: [string, string, ...string[]] = [
    'transparent',
    COLORS.brandPrimaryLight,
    COLORS.brandPrimaryMedium,
    COLORS.brandPrimaryLight,
    'transparent'
  ];

  // Get static token image URL based on market symbol
  const tokenImageUri = getTokenImageUrl(position.market);

  return (
    <TouchableOpacity
      style={[styles.perpPositionCard, isLast && { marginBottom: 0 }]}
      onPress={handleCardPress}
      disabled={isPositionClosing || isOptimisticBeingConfirmed || !onCardPress}
      activeOpacity={0.8}
    >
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
                    <TokenImage
                      symbol={position.market}
                      size={32}
                      style={styles.perpTokenImage}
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

              {/* Position Text */}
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
          <View style={styles.perpCloseButton}>
            {/* ✅ ENHANCED: Show different states for optimistic positions */}
            {isOptimistic && orderStatus === 'placing' ? (
              // Initial placement - show shimmer
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Shimmer width={20} height={20} borderRadius={10} />
                <Shimmer width={80} height={16} borderRadius={8} />
              </View>
            ) : isOptimistic && isOptimisticBeingConfirmed ? (
              // Position is being confirmed/merged - show loading with status
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {/* <ActivityIndicator size="small" color={COLORS.brandPrimary} /> */}
                <Text style={styles.perpCloseButtonText}>
                  {getStatusText()}
                </Text>
              </View>
            ) : (
              // Normal position or confirmed optimistic position - show close button
              <TouchableOpacity
                style={[
                  { flex: 1, justifyContent: 'center', alignItems: 'center' },
                  (isPositionClosing || isOptimisticBeingConfirmed) && { opacity: 0.7 }
                ]}
                onPress={(e) => {
                  e?.stopPropagation();
                  handleClosePosition();
                }}
                disabled={isPositionClosing || isOptimisticBeingConfirmed}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={0.6}
              >
                {isPositionClosing ? (
                  <Shimmer
                    width={80}
                    height={16}
                    style={{ borderRadius: 4 }}
                  />
                ) : (
                  <Text style={styles.perpCloseButtonText}>Close Position</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Position Details Grid */}
        <View style={styles.perpPositionGrid}>
          {/* Row 1 */}
          <View style={styles.perpPositionRow}>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Position Size</Text>
              <ShimmerValue width={70}>
                <Text style={styles.perpDetailValue}>{formatUsd(position.notionalValue)}</Text>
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
                <ShimmerValue width={60}>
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
              </View>
            </View>
          </View>

          {/* Row 2 */}
          <View style={styles.perpPositionRow}>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Take Profit</Text>
              <View style={styles.perpEditableValue}>
                <ShimmerValue width={60}>
                  <Text style={[
                    styles.perpDetailValue,
                    // ✅ NEW: Visual indicator for optimistic updates
                    combinedTPSLData?.isOptimistic && { opacity: 0.8 }
                  ]}>
                    {(combinedTPSLData?.takeProfitPrice || position.takeProfitPrice) ?
                      formatUsd((combinedTPSLData?.takeProfitPrice || position.takeProfitPrice)!) : '--'}
                  </Text>
                </ShimmerValue>
                <TouchableOpacity
                  style={[styles.perpEditButton, { padding: 6 }]}
                  onPress={(e) => {
                    e?.stopPropagation();
                    handleEditPrices();
                  }}
                  disabled={isPositionClosing}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  activeOpacity={0.6}
                >
                  <Icons.EditIcon width={14} height={14} color={isPositionClosing ? COLORS.greyMid : COLORS.brandPrimary} />
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Stop Loss</Text>
              <View style={styles.perpEditableValue}>
                <ShimmerValue width={60}>
                  <Text style={[
                    styles.perpDetailValue,
                    // ✅ NEW: Visual indicator for optimistic updates
                    combinedTPSLData?.isOptimistic && { opacity: 0.8 }
                  ]}>
                    {(combinedTPSLData?.stopLossPrice || position.stopLossPrice) ?
                      formatUsd((combinedTPSLData?.stopLossPrice || position.stopLossPrice)!) : '--'}
                  </Text>
                </ShimmerValue>
                <TouchableOpacity
                  style={[styles.perpEditButton, { padding: 6 }]}
                  onPress={(e) => {
                    e?.stopPropagation();
                    handleEditPrices();
                  }}
                  disabled={isPositionClosing}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  activeOpacity={0.6}
                >
                  <Icons.EditIcon width={14} height={14} color={isPositionClosing ? COLORS.greyMid : COLORS.brandPrimary} />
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
      </LinearGradient>
    </TouchableOpacity>
  );
}; 