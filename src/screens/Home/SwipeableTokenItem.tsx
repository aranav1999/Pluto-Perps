import React, { useCallback, useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Image, Animated, Platform, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import ImageColors from 'react-native-image-colors';
import IsolatedTokenGraph from '@/core/shared-ui/SmallTokenGraph/IsolatedTokenGraph';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { styles } from './HomeScreen.styles';
import { formatPrice, formatTokenAmount, formatUsdValue } from './HomeScreenUtils';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';

type HomeScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'HomeScreen'>;

// PriceText component to handle subscript notation
const PriceText: React.FC<{ price: number; style?: any; isBalance?: boolean }> = ({ price, style, isBalance = false }) => {
  // Use appropriate formatting based on whether it's a price or balance
  const formattedPrice = isBalance ? formatUsdValue(price) : formatPrice(price);
  const priceChars = formattedPrice.split('');

  // Determine which character index should be subscript (only for prices, not balances)
  const getSubscriptIndex = (): number => {
    if (isBalance) return -1; // No subscript for balances

    // Check if the format is "0.0{number}{digits}"
    if (priceChars.length >= 4 &&
      priceChars[0] === '0' &&
      priceChars[1] === '.' &&
      priceChars[2] === '0' &&
      /\d/.test(priceChars[3])) {
      // The digit at index 3 should be subscript if it's >= 3 (indicating leading zeros count)
      const digit = parseInt(priceChars[3]);
      if (digit >= 3) {
        return 3;
      }
    }
    return -1;
  };

  const subscriptIndex = getSubscriptIndex();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
      {priceChars.map((char, index) => {
        // Check if this is the subscript digit
        if (index === subscriptIndex) {
          return (
            <Text
              key={`subscript-${index}`}
              style={[
                style,
                {
                  fontSize: style?.fontSize ? style.fontSize * 0.6 : 10,
                  lineHeight: style?.fontSize ? style.fontSize * 0.8 : 12,
                  marginBottom: style?.fontSize ? style.fontSize * 0.2 : 2,
                }
              ]}
            >
              {char}
            </Text>
          );
        } else {
          return (
            <Text key={`char-${index}`} style={style}>
              {char}
            </Text>
          );
        }
      })}
    </View>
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
  isLast: boolean;
  onTokenPress: (token: any) => void;
}

// SwipeableTokenItem component with optimized re-render prevention
export const SwipeableTokenItem = React.memo(({ token, index, isLast, onTokenPress }: SwipeableTokenItemProps) => {
  const navigation = useNavigation<HomeScreenNavigationProp>();

  // Swipe gesture state
  const translateX = useRef(new Animated.Value(0)).current;
  const quickSellOpacity = useRef(new Animated.Value(0)).current;
  const quickSellScale = useRef(new Animated.Value(0.8)).current;
  const shimmerTranslateX = useRef(new Animated.Value(-200)).current;
  const [isSwipeActive, setIsSwipeActive] = useState(false);
  const [hasTriggeredVibration, setHasTriggeredVibration] = useState(false);

  // Image and gradient state - initialize with loaded state for better UX
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [dominantColors, setDominantColors] = useState<[string, string, ...string[]]>([
    'transparent',
    'rgba(255, 255, 255, 0.02)',
    'rgba(255, 255, 255, 0.04)',
    'rgba(255, 255, 255, 0.02)',
    'transparent'
  ]);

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

  // Extract dominant colors from token image - optimized
  const extractImageColors = useCallback(async (imageUri: string) => {
    try {
      console.log(`[SwipeableTokenItem] Extracting colors for ${stableTokenData.symbol}:`, imageUri);

      const result = await ImageColors.getColors(imageUri, {
        fallback: '#FFFFFF',
        cache: true,
        key: imageUri,
      });

      let primaryColor = '#FFFFFF';
      let secondaryColor = '#FFFFFF';

      if (Platform.OS === 'android') {
        const androidResult = result as any;
        primaryColor = androidResult.dominant || '#FFFFFF';
        secondaryColor = androidResult.vibrant || androidResult.dominant || '#FFFFFF';
      } else {
        const iosResult = result as any;
        primaryColor = iosResult.primary || '#FFFFFF';
        secondaryColor = iosResult.secondary || iosResult.primary || '#FFFFFF';
      }

      console.log(`[SwipeableTokenItem] Colors for ${stableTokenData.symbol}:`, { primaryColor, secondaryColor });

      // Create more subtle gradient colors centered in the card
      const gradientColors: [string, string, ...string[]] = [
        'transparent', // Fully transparent at edges
        `${primaryColor}08`, // Very subtle at 3.1% opacity
        `${primaryColor}12`, // Slightly more visible at 7% opacity in center
        `${secondaryColor}08`, // Back to subtle at 3.1% opacity
        'transparent' // Fade to transparent at other edge
      ];

      // Update colors
      setDominantColors(gradientColors);
    } catch (error) {
      console.warn(`[SwipeableTokenItem] Failed to extract colors for ${stableTokenData.symbol}:`, error);
      // Keep default gradient on error
    }
  }, [stableTokenData.symbol]);

  // Extract colors when token image is available - optimized to reduce re-renders
  useEffect(() => {
    if (stableTokenData.logoURI && !imageError) {
      let imageUrl = stableTokenData.logoURI;

      // Ensure HTTPS for better compatibility
      if (imageUrl.startsWith('http://')) {
        imageUrl = imageUrl.replace('http://', 'https://');
      }

      extractImageColors(imageUrl);
    }
  }, [stableTokenData.logoURI, imageError, extractImageColors]); // Added extractImageColors dependency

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

      // If swiped past threshold, navigate to swap screen
      if (tx <= SWIPE_THRESHOLD) {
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
            },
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
            style={[
              styles.tokenItem,
              isLast && styles.lastTokenItem
            ]}
            // Disable press while swipe is active to avoid conflicting actions
            onPress={() => {
              if (!isSwipeActive) {
                onTokenPress(token);
              }
            }}
            disabled={isSwipeActive}
            activeOpacity={0.7}
          >
            {/* Dynamic Gradient Background */}
            <LinearGradient
              colors={dominantColors}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.tokenGradientBackground}
            />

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
                      { color: stableTokenData.change24hPercent >= 0 ? COLORS.brandPrimary : '#FF5252' }
                    ]}>
                      {stableTokenData.change24hPercent >= 0 ? '+' : ''}{stableTokenData.change24hPercent.toFixed(2)}%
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
                {formatTokenAmount(stableTokenData.balance)} {stableTokenData.symbol || 'TOKEN'}
              </Text>
            </View>

            {/* Abstract Separator */}
            {!isLast && (
              <View style={styles.tokenSeparator} />
            )}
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
    prevProps.index === nextProps.index &&
    prevProps.isLast === nextProps.isLast
  );
});

SwipeableTokenItem.displayName = 'SwipeableTokenItem'; 