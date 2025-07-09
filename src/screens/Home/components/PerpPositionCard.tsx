import React from 'react';
import { View, Text, TouchableOpacity, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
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
  onClosePosition: (marketIndex: number) => void;
  formatUsd: (value: number) => string;
  getProfitColor: (value: number) => string;
  getProfitPrefix: (value: number) => string;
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

export const PerpPositionCard: React.FC<PerpPositionCardProps> = ({
  position,
  index,
  isLast,
  onClosePosition,
  formatUsd,
  getProfitColor,
  getProfitPrefix,
}) => {
  // Get static token image URL based on market symbol
  const tokenImageUri = getTokenImageUrl(position.market);
  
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
    <TouchableOpacity style={[styles.perpPositionCard, isLast && { marginBottom: 0 }]}>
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
            
            {/* Leverage Badge */}
            <View style={[
              styles.perpLeverageBadge,
              { backgroundColor: directionBackgroundColor }
            ]}>
              <Text style={[
                styles.perpLeverageText,
                { color: directionColor }
              ]}>
                {position.leverage}x
              </Text>
            </View>
          </View>
          
          {/* Close Position Button */}
          <TouchableOpacity 
            style={styles.perpCloseButton}
            onPress={() => onClosePosition(position.marketIndex)}
          >
            <Text style={styles.perpCloseButtonText}>Close Position</Text>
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
              <Text style={[
                styles.perpDetailValue,
                { color: getProfitColor(position.pnlValue) }
              ]}>
                {getProfitPrefix(position.pnlValue)}{formatUsd(Math.abs(position.pnlValue))} ({position.pnlPercentage.toFixed(2)}%)
              </Text>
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
                <TouchableOpacity style={styles.perpEditButton}>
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
                <TouchableOpacity style={styles.perpEditButton}>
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
    </TouchableOpacity>
  );
}; 