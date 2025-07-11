import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Image, Alert, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useNavigation } from '@react-navigation/native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { styles } from '../HomeScreen.styles';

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
}

// Simple token image mapping - no API calls needed
const getTokenImageUrl = (tokenSymbol: string): string => {
  const tokenImages: Record<string, string> = {
    'SOL': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
    'BTC': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E/logo.png',
    'ETH': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/2FPyTwcZLUg1MDrwsyoP4D6s1tM7hAkHYRjkNb5w6Pxk/logo.png',
    'USDC': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/logo.png',
    'WIF': 'https://dd.dexscreener.com/ds-data/tokens/solana/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm.png',
    'BONK': 'https://arweave.net/hQiPZOsRZXGXBJd_82PhVdlM_hACsT_q6wqwf5cSY7I',
    'JUP': 'https://static.jup.ag/jup/icon.png',
    'JTO': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL/logo.png',
    'RAY': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R/logo.png',
    'POPCAT': 'https://dd.dexscreener.com/ds-data/tokens/solana/7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr.png'
  };

  return tokenImages[tokenSymbol] || tokenImages['SOL']; // fallback to SOL
};

// Custom Toast Component
const CustomToast = ({ message, isVisible, isError, onHide }: {
  message: string;
  isVisible: boolean;
  isError?: boolean;
  onHide: () => void;
}) => {
  const translateY = useSharedValue(-100);
  const opacity = useSharedValue(0);

  React.useEffect(() => {
    if (isVisible) {
      translateY.value = withSpring(0, {
        damping: 20,
        stiffness: 90,
      });
      opacity.value = withTiming(1, { duration: 300 });

      // Auto hide after 3 seconds
      setTimeout(() => {
        translateY.value = withSpring(-100, {
          damping: 20,
          stiffness: 90,
        });
        opacity.value = withTiming(0, { duration: 300 });
        setTimeout(onHide, 300);
      }, 3000);
    }
  }, [isVisible]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  if (!isVisible) return null;

  return (
    <Animated.View style={[styles.toastContainer, animatedStyle]}>
      <View style={[
        styles.toastContent,
        {
          backgroundColor: isError ? 'rgba(93, 34, 42, 0.95)' : 'rgba(26, 67, 54, 0.95)',
          borderColor: isError ? 'rgba(239, 68, 68, 0.3)' : 'rgba(46, 189, 107, 0.3)',
        }
      ]}>
        <View style={styles.toastIconContainer}>
          {isError ? (
            <Icons.CloseIcon size={20} color="#EF4444" />
          ) : (
            <Icons.CheckIcon width={20} height={20} color={COLORS.successGreen} />
          )}
        </View>
        <Text style={styles.toastText}>{message}</Text>
      </View>
    </Animated.View>
  );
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
}) => {
  const navigation = useNavigation();
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastIsError, setToastIsError] = useState(false);
  const [isClosingPosition, setIsClosingPosition] = useState(false);

  // Get static token image URL based on market symbol
  const tokenImageUri = getTokenImageUrl(position.market);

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

  // Handler for closing position with toast
  const handleClosePosition = async () => {
    if (isClosingPosition) return; // Prevent multiple clicks

    try {
      setIsClosingPosition(true);
      const result = await onClosePosition(position.marketIndex);

      if (result.success) {
        setToastMessage(result.message || 'Position closed successfully!');
        setToastIsError(false);
        setToastVisible(true);
      } else {
        setToastMessage(result.message || 'Failed to close position');
        setToastIsError(true);
        setToastVisible(true);
      }
    } catch (error) {
      console.error('Error closing position:', error);
      setToastMessage(error instanceof Error ? error.message : 'Failed to close position');
      setToastIsError(true);
      setToastVisible(true);
    } finally {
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
      <CustomToast
        message={toastMessage}
        isVisible={toastVisible}
        isError={toastIsError}
        onHide={() => setToastVisible(false)}
      />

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
            style={[styles.perpCloseButton, isClosingPosition && { opacity: 0.7 }]}
            onPress={handleClosePosition}
            disabled={isClosingPosition}
          >
            {isClosingPosition ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color={COLORS.brandPrimary} />
                <Text style={styles.perpCloseButtonText}>Closing...</Text>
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
              <Text style={styles.perpDetailValue}>{formatUsd(position.collateral)}</Text>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Entry Price</Text>
              <Text style={styles.perpDetailValue}>{formatUsd(position.entryPrice)}</Text>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Est. Net PnL</Text>
              <View style={styles.perpPnlContainer}>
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
                    { color: getProfitColor(position.pnlValue) }
                  ]}
                  numberOfLines={1}
                >
                  ({position.pnlPercentage.toFixed(2)}%)
                </Text>
              </View>
            </View>
          </View>

          {/* Row 2 */}
          <View style={styles.perpPositionRow}>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Take Profit</Text>
              <View style={styles.perpEditableValue}>
                <Text style={styles.perpDetailValue}>
                  {position.takeProfitPrice ? formatUsd(position.takeProfitPrice) : '--'}
                </Text>
                <TouchableOpacity style={styles.perpEditButton} onPress={handleEditPrices}>
                  <Icons.EditIcon width={12} height={12} color={COLORS.brandPrimary} />
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Stop Loss</Text>
              <View style={styles.perpEditableValue}>
                <Text style={styles.perpDetailValue}>
                  {position.stopLossPrice ? formatUsd(position.stopLossPrice) : '--'}
                </Text>
                <TouchableOpacity style={styles.perpEditButton} onPress={handleEditPrices}>
                  <Icons.EditIcon width={12} height={12} color={COLORS.brandPrimary} />
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Liquidation price</Text>
              <Text style={styles.perpDetailValue}>{formatUsd(position.liquidationPrice)}</Text>
            </View>
          </View>
        </View>
      </LinearGradient>
    </View>
  );
}; 