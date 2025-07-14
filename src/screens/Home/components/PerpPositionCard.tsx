import React, { useState, useRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, Image, ActivityIndicator, Animated } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useNavigation } from '@react-navigation/native';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { styles } from '../HomeScreen.styles';
import { Shimmer } from '@/shared/components';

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
}) => {
  const navigation = useNavigation();
  const [isClosingPosition, setIsClosingPosition] = useState(false);
  const [isPollingForClosure, setIsPollingForClosure] = useState(false);

  // Get static token image URL based on market symbol
  const tokenImageUri = getTokenImageUrl(position.market);

  // Ref to track polling state
  const positionPollingRef = useRef<{
    interval: NodeJS.Timeout | null;
    targetMarketIndex: number;
  }>({
    interval: null,
    targetMarketIndex: 0,
  });

  // Shimmer animation
  const shimmerOpacity = useRef(new Animated.Value(0)).current;

  // Start shimmer animation when polling starts
  useEffect(() => {
    if (isPollingForClosure) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(shimmerOpacity, {
            toValue: 0.3,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(shimmerOpacity, {
            toValue: 0.1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      shimmerOpacity.setValue(0);
    }
  }, [isPollingForClosure]);

  // Cleanup polling on unmount
  useEffect(() => {
    return () => {
      if (positionPollingRef.current.interval) {
        clearInterval(positionPollingRef.current.interval);
      }
    };
  }, []);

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

  // Handler for closing position with toast and polling
  const handleClosePosition = async () => {
    if (isClosingPosition) return; // Prevent multiple clicks

    try {
      setIsClosingPosition(true);
      setIsPollingForClosure(true);
      
      // Show initial closing toast with loading
      showToast('Your position is being closed...', false, true);
      
      // Store target market index
      positionPollingRef.current.targetMarketIndex = position.marketIndex;
      
      const result = await onClosePosition(position.marketIndex);

      if (result.success) {
        // Start polling for position removal confirmation
        console.log('🔄 Starting position removal polling...');
        
        // Show processing toast with loading
        showToast('Processing your position closure...', false, true);
        
        let pollCount = 0;
        const maxPolls = 30; // Max 60 seconds (30 * 2 seconds)
        let positionClosed = false;
        
        // Clear any existing polling
        if (positionPollingRef.current.interval) {
          clearInterval(positionPollingRef.current.interval);
          positionPollingRef.current.interval = null;
        }
        
        // Start new polling
        positionPollingRef.current.interval = setInterval(async () => {
          // Early exit if position already confirmed closed
          if (positionClosed) {
            console.log('🛑 Position already confirmed closed, stopping polling');
            if (positionPollingRef.current.interval) {
              clearInterval(positionPollingRef.current.interval);
              positionPollingRef.current.interval = null;
            }
            return;
          }
          
          pollCount++;
          console.log(`📊 Polling attempt ${pollCount}: Checking position closure...`);
          
          try {
            // If we have fetchPositions callback, use it to check if position still exists
            if (fetchPositions) {
              const freshPositions = await fetchPositions(true);
              
              // Handle case where freshPositions might be undefined
              if (!freshPositions) {
                console.log('❌ No positions returned from fetch, continuing polling...');
                return;
              }
              
              console.log(`📊 Current positions: ${JSON.stringify(freshPositions.map(p => ({ marketIndex: p.marketIndex, direction: p.direction, baseAssetAmount: p.baseAssetAmount })))}`);
              console.log(`🔍 Looking for position: marketIndex=${position.marketIndex}, direction=${position.direction}`);
              
              // Check if our position still exists AND has meaningful base asset amount
              const positionStillExists = freshPositions.some(p => 
                p.marketIndex === position.marketIndex && 
                p.direction === position.direction &&
                Math.abs(p.baseAssetAmount) > 0.001 // Position is meaningfully open
              );
              
              console.log(`📊 Polling attempt ${pollCount}: Position exists = ${positionStillExists}`);
              
              if (!positionStillExists) {
                // Position confirmed closed!
                console.log('✅ Position closure confirmed! Setting positionClosed = true');
                positionClosed = true;
                
                // Clear interval immediately
                if (positionPollingRef.current.interval) {
                  clearInterval(positionPollingRef.current.interval);
                  positionPollingRef.current.interval = null;
                  console.log('🛑 Polling interval cleared');
                }
                
                // Refresh balance after position closure is confirmed
                console.log('🔄 Refreshing perp balance after position closure');
                if (refreshPerpBalance) {
                  try {
                    await refreshPerpBalance();
                  } catch (error) {
                    console.warn('Failed to refresh perp balance:', error);
                  }
                }
                
                // Stop polling shimmer
                setIsPollingForClosure(false);
                
                // Show success message with success state
                showToast('Position closed successfully!', false, false, true);
                
                // Auto-hide success toast after 3 seconds
                setTimeout(() => {
                  hideToast();
                }, 3000);
                
                return;
              }
              
              // Continue polling if position still exists
              console.log(`⏳ Position still exists, continuing polling (attempt ${pollCount}/${maxPolls})`);
              
            } else {
              // Fallback to timer-based approach if no fetch callback
              console.log(`⏳ Using timer-based fallback (attempt ${pollCount}/3)`);
              if (pollCount >= 3) {
                positionClosed = true;
                
                if (positionPollingRef.current.interval) {
                  clearInterval(positionPollingRef.current.interval);
                  positionPollingRef.current.interval = null;
                }
                
                console.log('✅ Position closure confirmed (timer-based)!');
                
                // Refresh balance after position closure is confirmed
                if (refreshPerpBalance) {
                  try {
                    await refreshPerpBalance();
                  } catch (error) {
                    console.warn('Failed to refresh perp balance:', error);
                  }
                }
                
                // Stop polling shimmer
                setIsPollingForClosure(false);
                
                // Show success message with success state
                showToast('Position closed successfully!', false, false, true);
                
                // Auto-hide success toast after 3 seconds
                setTimeout(() => {
                  hideToast();
                }, 3000);
                
                return;
              }
            }
            
            // Update progress toast every 6 seconds with loading
            if (pollCount % 3 === 0 && !positionClosed) {
              const messages = [
                'Finalizing position closure...',
                'Updating your portfolio...',
                'Almost done...'
              ];
              const messageIndex = Math.floor((pollCount / 3 - 1) % messages.length);
              showToast(messages[messageIndex], false, true);
            }
            
            // Safety timeout check
            if (pollCount >= maxPolls && !positionClosed) {
              console.warn('⚠️ Position closure polling timeout reached');
              
              // Mark as closed to prevent further polling
              positionClosed = true;
              
              if (positionPollingRef.current.interval) {
                clearInterval(positionPollingRef.current.interval);
                positionPollingRef.current.interval = null;
              }
              
              // Stop polling shimmer
              setIsPollingForClosure(false);
              
              // Show timeout message
              showToast('Position closed but confirmation pending. Please refresh.', false, false);
              
              setTimeout(() => {
                hideToast();
              }, 4000);
            }
          } catch (error) {
            console.error('❌ Error during position polling:', error);
            
            // Stop polling on error
            positionClosed = true;
            
            if (positionPollingRef.current.interval) {
              clearInterval(positionPollingRef.current.interval);
              positionPollingRef.current.interval = null;
            }
            
            // Stop polling shimmer
            setIsPollingForClosure(false);
            
            // Show error message
            showToast('Position closed but unable to confirm. Please check your positions.', true, false);
            
            setTimeout(() => {
              hideToast();
            }, 4000);
          }
        }, 2000); // Poll every 2 seconds
        
      } else {
        // Stop polling shimmer on error
        setIsPollingForClosure(false);
        
        // Show error message
        showToast(result.message || 'Failed to close position', true, false);
        setTimeout(() => {
          hideToast();
        }, 3000);
      }
    } catch (error) {
      console.error('❌ Error closing position:', error);
      
      // Stop polling shimmer on error
      setIsPollingForClosure(false);
      
      // Show error message
      showToast(error instanceof Error ? error.message : 'Failed to close position', true, false);
      setTimeout(() => {
        hideToast();
      }, 3000);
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
      <BlurView intensity={10} style={styles.buttonBlurView} />
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.perpPositionGradient, isPollingForClosure && { opacity: 0.7 }]}
      >
        {/* Shimmer overlay during polling */}
        {isPollingForClosure && (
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
        )}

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
              (isClosingPosition || isPollingForClosure) && { opacity: 0.7 }
            ]}
            onPress={handleClosePosition}
            disabled={isClosingPosition || isPollingForClosure}
          >
            {isClosingPosition || isPollingForClosure ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color={COLORS.brandPrimary} />
                <Text style={styles.perpCloseButtonText}>
                  {isPollingForClosure ? 'Processing...' : 'Closing...'}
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
              {isPollingForClosure ? (
                <Shimmer width={80} height={16} borderRadius={4} />
              ) : (
                <Text style={styles.perpDetailValue}>{formatUsd(position.collateral)}</Text>
              )}
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Entry Price</Text>
              {isPollingForClosure ? (
                <Shimmer width={80} height={16} borderRadius={4} />
              ) : (
                <Text style={styles.perpDetailValue}>{formatUsd(position.entryPrice)}</Text>
              )}
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Est. Net PnL</Text>
              {isPollingForClosure ? (
                <View style={styles.perpPnlContainer}>
                  <Shimmer width={90} height={16} borderRadius={4} style={{ marginBottom: 2 }} />
                  <Shimmer width={60} height={12} borderRadius={3} />
                </View>
              ) : (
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
              )}
            </View>
          </View>

          {/* Row 2 */}
          <View style={styles.perpPositionRow}>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Take Profit</Text>
              <View style={styles.perpEditableValue}>
                {isPollingForClosure ? (
                  <Shimmer width={60} height={16} borderRadius={4} />
                ) : (
                  <Text style={styles.perpDetailValue}>
                    {position.takeProfitPrice ? formatUsd(position.takeProfitPrice) : '--'}
                  </Text>
                )}
                <TouchableOpacity 
                  style={styles.perpEditButton} 
                  onPress={handleEditPrices}
                  disabled={isPollingForClosure}
                >
                  <Icons.EditIcon width={12} height={12} color={COLORS.brandPrimary} />
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Stop Loss</Text>
              <View style={styles.perpEditableValue}>
                {isPollingForClosure ? (
                  <Shimmer width={60} height={16} borderRadius={4} />
                ) : (
                  <Text style={styles.perpDetailValue}>
                    {position.stopLossPrice ? formatUsd(position.stopLossPrice) : '--'}
                  </Text>
                )}
                <TouchableOpacity 
                  style={styles.perpEditButton} 
                  onPress={handleEditPrices}
                  disabled={isPollingForClosure}
                >
                  <Icons.EditIcon width={12} height={12} color={COLORS.brandPrimary} />
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.perpPositionDetail}>
              <Text style={styles.perpDetailLabel}>Liquidation price</Text>
              {isPollingForClosure ? (
                <Shimmer width={80} height={16} borderRadius={4} />
              ) : (
                <Text style={styles.perpDetailValue}>{formatUsd(position.liquidationPrice)}</Text>
              )}
            </View>
          </View>
        </View>
      </LinearGradient>
    </View>
  );
}; 