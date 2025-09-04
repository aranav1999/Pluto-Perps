import React, { useCallback, useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Image, Animated, Platform, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import IsolatedTokenGraph from '@/core/shared-ui/SmallTokenGraph/IsolatedTokenGraph';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { styles } from './HomeScreen.styles';
import { formatPrice, formatUsdValue } from './HomeScreenUtils';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';

type HomeScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'HomeScreen'>;

// Helper function to format price with subscript notation for small values (same as TokenDetailsSheet)
const formatPriceWithSubscript = (price: number): string => {
  if (price >= 0.01) {
    return price.toLocaleString('en-US', { 
      minimumFractionDigits: 2, 
      maximumFractionDigits: price > 1 ? 2 : 4
    });
  }
  
  if (price > 0 && price < 0.01) {
    const str = price.toString();
    const match = str.match(/^0\.0*(\d+)/);
    if (match) {
      const decimalPart = str.split('.')[1];
      if (!decimalPart) return price.toFixed(6);
      const leadingZeros = decimalPart.match(/^0*/)?.[0]?.length || 0;
      const significantDigits = match[1];
      
      const subscriptMap: { [key: string]: string } = {
        '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
        '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉'
      };
      
      if (leadingZeros > 2) {
        const subscriptZeros = leadingZeros.toString().split('').map(d => subscriptMap[d]).join('');
        const displayDigits = significantDigits.substring(0, 4); // Show up to 4 significant digits
        return `0.0${subscriptZeros}${displayDigits}`;
      }
    }
  }
  
  return price.toFixed(6);
};

// PriceText component to handle subscript notation
const PriceText: React.FC<{ price: number; style?: any; isBalance?: boolean }> = ({ price, style, isBalance = false }) => {
  // Use appropriate formatting based on whether it's a price or balance
  const formattedPrice = isBalance ? formatUsdValue(price) : formatPriceWithSubscript(price);
  
  return (
    <Text style={style}>
      {formattedPrice}
    </Text>
  );
};

// Token Image Skeleton Component
const TokenImageSkeleton = () => {
  const shimmerAnimatedValue = useRef(new Animated.Value(0)).current;
  const pulseAnimatedValue = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    const shimmerAnimation = Animated.loop(
      Animated.timing(shimmerAnimatedValue, {
        toValue: 1,
        duration: 1500,
        useNativeDriver: true,
      }),
    );

    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnimatedValue, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnimatedValue, {
          toValue: 0.6,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    );

    shimmerAnimation.start();
    pulseAnimation.start();

    return () => {
      shimmerAnimation.stop();
      pulseAnimation.stop();
    };
  }, [shimmerAnimatedValue, pulseAnimatedValue]);

  const translateX = shimmerAnimatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [-40, 40],
  });

  return (
    <Animated.View style={[styles.homeTokenImageSkeleton, { opacity: pulseAnimatedValue }]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.homeTokenImageShimmer,
          { transform: [{ translateX }] },
        ]}
      />
    </Animated.View>
  );
};

interface SwipeableTokenItemProps {
  token: any;
  index: number;
  onTokenPress: (token: any) => void;
}

// SwipeableTokenItem component with optimized re-render prevention
export const SwipeableTokenItem = React.memo(({ token, index, onTokenPress }: SwipeableTokenItemProps) => {
  const navigation = useNavigation<HomeScreenNavigationProp>();

  // Swipe gesture state
  const translateX = useRef(new Animated.Value(0)).current;
  const quickSellOpacity = useRef(new Animated.Value(0)).current;
  const quickSellScale = useRef(new Animated.Value(0.8)).current;
  const shimmerTranslateX = useRef(new Animated.Value(-200)).current;
  const [isSwipeActive, setIsSwipeActive] = useState(false);
  const [hasTriggeredVibration, setHasTriggeredVibration] = useState(false);

  // Image state - initialize with loaded state for better UX
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  // Animation values for smooth skeleton to image transition
  const skeletonOpacity = useRef(new Animated.Value(1)).current;
  const imageOpacity = useRef(new Animated.Value(0)).current;

  // Normalize token address for proper price history lookup - stable reference
  const tokenAddress = React.useMemo(() => {
    // Handle SOL token variants
    if (token.symbol === 'SOL' ||
      token.address === 'So11111111111111111111111111111111111111112' ||
      token.address === 'native' ||
      token.address === 'solana') {
      return 'So11111111111111111111111111111111111111112';
    }
    return token.address;
  }, [token._stableKey, token.address]); // Use stable key instead of symbol

  // Stable token data to prevent unnecessary re-renders
  const stableTokenData = React.useMemo(() => ({
    symbol: token.symbol,
    logoURI: token.logoURI,
    name: token.name,
    priceInUSD: token._stablePrice || token.priceInUSD,
    balance: token._stableBalance || token.balance,
    balanceInUSD: token.balanceInUSD,
    change24hPercent: token.change24hPercent
  }), [token._stableKey, token.symbol, token.logoURI, token.name, token._stablePrice, token._stableBalance, token.balanceInUSD, token.change24hPercent]);

  const SWIPE_THRESHOLD = -80; // Threshold for triggering quick sell
  const ACTIVATION_THRESHOLD = -60; // Threshold for showing quick sell button


  // Reset animation values when token changes - optimized
  useEffect(() => {
    setImageLoaded(false);
    setImageError(false);
    skeletonOpacity.setValue(1);
    imageOpacity.setValue(0);
  }, [stableTokenData.logoURI, skeletonOpacity, imageOpacity]); // Use stable data

  const handleImageLoad = useCallback(() => {
    setImageLoaded(true);
    console.log(`[SwipeableTokenItem] Image loaded successfully for ${stableTokenData.symbol}`);

    // Smooth transition from skeleton to image
    Animated.parallel([
      Animated.timing(skeletonOpacity, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(imageOpacity, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start();
  }, [stableTokenData.symbol, skeletonOpacity, imageOpacity]);

  const handleImageError = useCallback((error: any) => {
    console.warn(`[SwipeableTokenItem] Failed to load image for ${stableTokenData.symbol}:`, error?.nativeEvent?.error || 'Unknown error');
    setImageError(true);

    // Fade out skeleton when error occurs
    Animated.timing(skeletonOpacity, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [stableTokenData.symbol, skeletonOpacity]);

  // Handle swipe gesture
  const onGestureEvent = Animated.event(
    [{ nativeEvent: { translationX: translateX } }],
    {
      useNativeDriver: false,
      listener: (event: any) => {
        const { translationX: tx } = event.nativeEvent;

        // Only allow left swipe (negative values)
        if (tx > 0) {
          translateX.setValue(0);
          return;
        }

        // Clamp the translation to prevent over-swiping
        const clampedTx = Math.max(tx, -120);
        translateX.setValue(clampedTx);

        // Show quick sell button when past activation threshold
        if (clampedTx <= ACTIVATION_THRESHOLD && !isSwipeActive) {
          setIsSwipeActive(true);
          Animated.parallel([
            Animated.timing(quickSellOpacity, {
              toValue: 1,
              duration: 200,
              useNativeDriver: true,
            }),
            Animated.spring(quickSellScale, {
              toValue: 1,
              tension: 100,
              friction: 8,
              useNativeDriver: true,
            }),
          ]).start();

          // Start shimmer animation
          shimmerTranslateX.setValue(-200);
          Animated.timing(shimmerTranslateX, {
            toValue: 200,
            duration: 800,
            useNativeDriver: true,
          }).start();
        } else if (clampedTx > ACTIVATION_THRESHOLD && isSwipeActive) {
          setIsSwipeActive(false);
          Animated.parallel([
            Animated.timing(quickSellOpacity, {
              toValue: 0,
              duration: 150,
              useNativeDriver: true,
            }),
            Animated.spring(quickSellScale, {
              toValue: 0.8,
              tension: 100,
              friction: 8,
              useNativeDriver: true,
            }),
          ]).start();
        }

        // Trigger vibration when reaching threshold
        if (clampedTx <= SWIPE_THRESHOLD && !hasTriggeredVibration) {
          setHasTriggeredVibration(true);
          // Medium haptic feedback for swipe to sell
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        } else if (clampedTx > SWIPE_THRESHOLD) {
          setHasTriggeredVibration(false);
        }
      }
    }
  );

  const onHandlerStateChange = (event: any) => {
    if (event.nativeEvent.oldState === State.ACTIVE) {
      const { translationX: tx } = event.nativeEvent;

      // If swiped past threshold, navigate to swap screen with SOL as output token
      if (tx <= SWIPE_THRESHOLD) {
        // Determine output token: if input is SOL, use USDC; otherwise use SOL
        const isSolToken = token.address === 'So11111111111111111111111111111111111111112' || 
                          stableTokenData.symbol === 'SOL';
        
        const outputToken = isSolToken ? {
          address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
          symbol: 'USDC',
          name: 'USD Coin',
          logoURI: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/logo.png',
        } : {
          address: 'So11111111111111111111111111111111111111112',
          symbol: 'SOL',
          name: 'Solana',
          logoURI: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
        };

        // Calculate max sellable amount (use full balance for non-SOL tokens, reserve fees for SOL)
        let maxAmount = stableTokenData.balance;
        
        // For SOL, leave a small buffer for transaction fees
        if (isSolToken) {
          const feeBuffer = Math.max(0.01, stableTokenData.balance * 0.001); // At least 0.01 SOL or 0.1% of balance
          maxAmount = Math.max(0, stableTokenData.balance - feeBuffer);
        }
        
        // Navigate to MainTabs → Swap to keep bottom navigation visible
        // @ts-ignore - navigate to nested tab
        navigation.navigate('MainTabs', {
          screen: 'Swap',
          params: {
            inputToken: {
              address: token.address,
              symbol: stableTokenData.symbol,
              name: stableTokenData.name || stableTokenData.symbol,
              logoURI: stableTokenData.logoURI,
              decimals: token.decimals || 9,
            },
            outputToken,
            inputAmount: maxAmount.toString(), // Pre-fill with max sellable amount
            shouldInitialize: true,
            showBackButton: false,
          },
        });

        // Reset the swipe state
        setIsSwipeActive(false);
        setHasTriggeredVibration(false);
        shimmerTranslateX.setValue(-200);
        Animated.timing(translateX, {
          toValue: 0,
          duration: 300,
          useNativeDriver: false,
        }).start();
        Animated.parallel([
          Animated.timing(quickSellOpacity, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
          }),
          Animated.spring(quickSellScale, {
            toValue: 0.8,
            tension: 100,
            friction: 8,
            useNativeDriver: true,
          }),
        ]).start();
      } else {
        // Spring back to original position
        setIsSwipeActive(false);
        setHasTriggeredVibration(false);
        shimmerTranslateX.setValue(-200);
        Animated.spring(translateX, {
          toValue: 0,
          tension: 100,
          friction: 8,
          useNativeDriver: false,
        }).start();
        Animated.parallel([
          Animated.timing(quickSellOpacity, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
          }),
          Animated.spring(quickSellScale, {
            toValue: 0.8,
            tension: 100,
            friction: 8,
            useNativeDriver: true,
          }),
        ]).start();
      }
    }
  };

  return (
    <View style={styles.tokenRowContainer}>
      {/* Quick Sell Button - Only shows in the revealed area */}
      <Animated.View
        style={[
          styles.quickSellButton,
          {
            opacity: quickSellOpacity,
            transform: [{ scale: quickSellScale }],
          }
        ]}
      >
        <View style={styles.quickSellContainer}>
          <LinearGradient
            colors={['#FF4081', '#E91E63', '#AD1457', '#880E4F']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.quickSellGradient}
          >
            {/* Shimmer overlay effect */}
            <Animated.View
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                transform: [{ translateX: shimmerTranslateX }],
              }}
            >
              <LinearGradient
                colors={['transparent', 'rgba(255, 255, 255, 0.4)', 'transparent']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{
                  width: 100,
                  height: '100%',
                  transform: [{ skewX: '-20deg' }],
                }}
              />
            </Animated.View>
            <Icons.SendIdle width={18} height={18} color={COLORS.white} />
            <Text style={styles.quickSellText}>Quick Sell</Text>
          </LinearGradient>
        </View>
      </Animated.View>

      {/* Main Token Row with Swipe Gesture */}
      <PanGestureHandler
        onGestureEvent={onGestureEvent}
        onHandlerStateChange={onHandlerStateChange}
        activeOffsetX={[-10, 10]}
        failOffsetY={[-5, 5]}
      >
        <Animated.View
          style={[
            {
              transform: [{ translateX }],
            }
          ]}
        >
          <TouchableOpacity
            style={styles.tokenItem}
            // Disable press while swipe is active to avoid conflicting actions
            onPress={() => {
              if (!isSwipeActive) {
                onTokenPress(token);
              }
            }}
            disabled={isSwipeActive}
            activeOpacity={0.7}
          >

            <View style={styles.tokenLeft}>
              <View style={styles.tokenIconContainer}>
                {stableTokenData.logoURI && !imageError ? (
                  <>
                    {/* Skeleton - shows initially and fades out when image loads */}
                    <Animated.View
                      style={[
                        styles.tokenIconPlaceholder,
                        {
                          position: 'absolute',
                          zIndex: 1,
                          opacity: skeletonOpacity
                        }
                      ]}
                      pointerEvents="none"
                    >
                      <TokenImageSkeleton />
                    </Animated.View>

                    {/* Actual Image - fades in when loaded */}
                    <Animated.View
                      style={{
                        opacity: imageOpacity,
                      }}
                    >
                      <Image
                        source={{
                          uri: stableTokenData.logoURI,
                          ...(Platform.OS === 'android' && {
                            cache: 'force-cache',
                            headers: {
                              'User-Agent': 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36',
                            },
                          }),
                        }}
                        style={styles.tokenIcon}
                        onLoad={handleImageLoad}
                        onError={handleImageError}
                        resizeMode="cover"
                      />
                    </Animated.View>
                  </>
                ) : (
                  <View style={styles.tokenIconPlaceholder}>
                    <Text style={styles.tokenIconText}>
                      {(stableTokenData.symbol && typeof stableTokenData.symbol === 'string') ? stableTokenData.symbol.charAt(0).toUpperCase() : '?'}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.tokenInfo}>
                <View style={styles.tokenNameRow}>
                  <Text style={styles.tokenName}>
                    {stableTokenData.symbol || 'Unknown Token'}
                  </Text>
                </View>
                <View style={styles.tokenPriceRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                    <Text style={styles.tokenPrice}>$</Text>
                    <PriceText price={stableTokenData.priceInUSD || 0} style={styles.tokenPrice} />
                  </View>
                  {stableTokenData.change24hPercent !== null && stableTokenData.change24hPercent !== undefined && (
                    <Text style={[
                      styles.tokenChange,
                      { color: stableTokenData.change24hPercent >= 0 ? COLORS.neonGreen : COLORS.neonRed }
                    ]}>
                      {stableTokenData.change24hPercent >= 0 ? '▲' : '▼'} {Math.abs(stableTokenData.change24hPercent).toFixed(2)}%
                    </Text>
                  )}
                </View>
              </View>
            </View>

            {/* Background Price Graph - isolated component that manages its own state */}
            <View style={styles.tokenBackgroundGraph}>
              <IsolatedTokenGraph
                tokenAddress={tokenAddress}
                width="100%"
                height={30}
                delayMs={2000 + (index * 500)} // Stagger graph loading
              />
            </View>

            <View style={styles.tokenRight}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                <Text style={styles.tokenValue}>$</Text>
                <PriceText price={stableTokenData.balanceInUSD || 0} style={styles.tokenValue} isBalance />
              </View>
              <Text style={styles.tokenAmount}>
                {typeof stableTokenData.balance === 'number' ? stableTokenData.balance.toFixed(4) : parseFloat(stableTokenData.balance || '0').toFixed(4)} 
              </Text>
            </View>

          </TouchableOpacity>
        </Animated.View>
      </PanGestureHandler>
    </View>
  );
}, (prevProps, nextProps) => {
  // Only re-render if critical token data changes
  return (
    prevProps.token._stableKey === nextProps.token._stableKey &&
    prevProps.token._stablePrice === nextProps.token._stablePrice &&
    prevProps.token._stableBalance === nextProps.token._stableBalance &&
    prevProps.token.balanceInUSD === nextProps.token.balanceInUSD &&
    prevProps.token.change24hPercent === nextProps.token.change24hPercent &&
    prevProps.index === nextProps.index
  );
});

SwipeableTokenItem.displayName = 'SwipeableTokenItem'; 