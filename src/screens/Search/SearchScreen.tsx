import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Image,
  ActivityIndicator,
  Platform,
  Animated,
  Dimensions,
  Vibration,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '@/core/shared-ui';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import {
  fetchTrendingTokens,
  searchTokensApi,
  searchTokensJupiterUltraApi,
  setSearchQuery,
  clearSearch,
  TrendingToken
} from '@/shared/state/searchTokens/reducer';
import { useTrendingTokensWebSocket } from '@/shared/hooks/useTrendingTokensWebSocket';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import TokenDetailsSheet from '@/core/shared-ui/TrendingTokenDetails/TokenDetailsSheet';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';

const { width } = Dimensions.get('window');

type SearchScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'SearchScreen'>;

// Skeleton Element Component
const SkeletonElement = ({ style }: { style: any }) => {
  const shimmerAnimatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const shimmerAnimation = Animated.loop(
      Animated.timing(shimmerAnimatedValue, {
        toValue: 1,
        duration: 1200,
        useNativeDriver: true,
      }),
    );
    shimmerAnimation.start();
    return () => shimmerAnimation.stop();
  }, [shimmerAnimatedValue]);

  const translateX = shimmerAnimatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [-width, width],
  });

  return (
    <View style={[styles.skeletonElement, style]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.shimmer,
          { transform: [{ translateX }] },
        ]}
      />
    </View>
  );
};

// Token Skeleton Component
const TokenSkeleton = ({ index }: { index: number }) => {
  const delay = index * 100;

  return (
    <Animated.View style={styles.tokenSkeletonRow}>
      {/* Ranking Column */}
      <View style={styles.rankingColumn}>
        <SkeletonElement style={styles.skeletonRanking} />
      </View>

      {/* Token Info Column */}
      <View style={styles.tokenInfoColumn}>
        <SkeletonElement style={styles.skeletonLogo} />
        <View style={styles.tokenDetails}>
          <SkeletonElement style={styles.skeletonSymbol} />
          <SkeletonElement style={styles.skeletonName} />
        </View>
      </View>

      {/* Liquidity Column */}
      <View style={styles.liquidityColumn}>
        <SkeletonElement style={styles.skeletonPrice} />
      </View>

      {/* Market Cap Column */}
      <View style={styles.marketCapColumn}>
        <SkeletonElement style={styles.skeletonPrice} />
      </View>
    </Animated.View>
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
    outputRange: [-32, 32],
  });

  return (
    <Animated.View style={[styles.tokenImageSkeleton, { opacity: pulseAnimatedValue }]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.tokenImageShimmer,
          { transform: [{ translateX }] },
        ]}
      />
    </Animated.View>
  );
};

// Combined token type for rendering
type DisplayToken = TrendingToken | TokenInfo;

// Type guard to check if token is a trending token
const isTrendingToken = (token: DisplayToken): token is TrendingToken => {
  return 'rank' in token;
};

type TokenItemProps = {
  item: DisplayToken;
  index: number;
  onPress: (token: DisplayToken) => void;
  onQuickBuy: (token: DisplayToken) => void;
  searchQuery: string;
  hasSearched: boolean;
};

const TokenItem = React.memo(({ item, index, onPress, onQuickBuy, searchQuery, hasSearched }: TokenItemProps) => {
  const { t } = useTranslation();
    const [imageLoaded, setImageLoaded] = useState(false);
    const [imageError, setImageError] = useState(false);
    const [isLoading, setIsLoading] = useState(true);

    // Animation values for smooth skeleton to image transition
    const skeletonOpacity = useRef(new Animated.Value(1)).current;
    const imageOpacity = useRef(new Animated.Value(0)).current;

    // Swipe gesture state
    const translateX = useRef(new Animated.Value(0)).current;
    const quickBuyOpacity = useRef(new Animated.Value(0)).current;
    const quickBuyScale = useRef(new Animated.Value(0.8)).current;
    const shimmerTranslateX = useRef(new Animated.Value(-200)).current;
    const [isSwipeActive, setIsSwipeActive] = useState(false);
    const [hasTriggeredVibration, setHasTriggeredVibration] = useState(false);

    const SWIPE_THRESHOLD = -80; // Threshold for triggering quick buy
    const ACTIVATION_THRESHOLD = -60; // Threshold for showing quick buy button

    // Reset states when item changes
    useEffect(() => {
      setImageLoaded(false);
      setImageError(false);
      setIsLoading(true);
      // Reset animation values for new images
      skeletonOpacity.setValue(1);
      imageOpacity.setValue(0);
    }, [item.logoURI, skeletonOpacity, imageOpacity]);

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

          // Show quick buy button when past activation threshold
          if (clampedTx <= ACTIVATION_THRESHOLD && !isSwipeActive) {
            setIsSwipeActive(true);
            Animated.parallel([
              Animated.timing(quickBuyOpacity, {
                toValue: 1,
                duration: 200,
                useNativeDriver: true,
              }),
              Animated.spring(quickBuyScale, {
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
              Animated.timing(quickBuyOpacity, {
                toValue: 0,
                duration: 150,
                useNativeDriver: true,
              }),
              Animated.spring(quickBuyScale, {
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
            if (Platform.OS === 'ios') {
              Vibration.vibrate();
            } else {
              Vibration.vibrate(50);
            }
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
        onQuickBuy(item);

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
            Animated.timing(quickBuyOpacity, {
              toValue: 0,
              duration: 200,
              useNativeDriver: true,
            }),
            Animated.spring(quickBuyScale, {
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
            Animated.timing(quickBuyOpacity, {
              toValue: 0,
              duration: 200,
              useNativeDriver: true,
            }),
            Animated.spring(quickBuyScale, {
              toValue: 0.8,
              tension: 100,
              friction: 8,
              useNativeDriver: true,
            }),
          ]).start();
        }
      }
    };

    // Get liquidity and market cap for display
    const liquidity = isTrendingToken(item) ? item.liquidity : item.liquidity;
    const marketCap = isTrendingToken(item) ? item.marketcap : item.marketCap;

    // Format large numbers with K, M, B suffixes
    const formatLargeNumber = (value?: number) => {
      if (!value || value <= 0) return 'N/A';

      if (value >= 1e9) {
      return `$${(value / 1e9).toFixed(2)}B`;
      } else if (value >= 1e6) {
      return `$${(value / 1e6).toFixed(2)}M`;
      } else if (value >= 1e3) {
      return `$${(value / 1e3).toFixed(2)}K`;
      } else {
      return `$${value.toFixed(2)}`;
      }
    };

    const formattedLiquidity = formatLargeNumber(liquidity);
    const formattedMarketCap = formatLargeNumber(marketCap);

    // Get ranking - use rank from trending token or index + 1
    const ranking = isTrendingToken(item) && item.rank ? item.rank : index + 1;

    // Medal configurations for top 3
    const getMedalConfig = (rank: number) => {
      switch (rank) {
        case 1:
          return {
            color: '#FFD700', // Gold
            gradientColors: ['rgba(255, 215, 0, 0.15)', 'rgba(255, 215, 0, 0.08)', 'rgba(255, 215, 0, 0.02)', 'transparent'] as const,
            borderColor: 'rgba(255, 215, 0, 0.15)',
            icon: '👑',
            shadow: 'rgba(255, 215, 0, 0.2)',
          };
        case 2:
          return {
            color: '#C0C0C0', // Silver
            gradientColors: ['rgba(192, 192, 192, 0.15)', 'rgba(192, 192, 192, 0.08)', 'rgba(192, 192, 192, 0.02)', 'transparent'] as const,
            borderColor: 'rgba(192, 192, 192, 0.15)',
            icon: '🥈',
            shadow: 'rgba(192, 192, 192, 0.2)',
          };
        case 3:
          return {
            color: '#CD7F32', // Bronze
            gradientColors: ['rgba(205, 127, 50, 0.15)', 'rgba(205, 127, 50, 0.08)', 'rgba(205, 127, 50, 0.02)', 'transparent'] as const,
            borderColor: 'rgba(205, 127, 50, 0.15)',
            icon: '🥉',
            shadow: 'rgba(205, 127, 50, 0.2)',
          };
        default:
          return null;
      }
    };

    const medalConfig = getMedalConfig(ranking);
  const shouldShowMedal = !!(medalConfig && !searchQuery.trim() && !hasSearched);

    const getValidImageUri = (uri?: string) => {
      if (!uri) return null;
      if (uri.startsWith('http://')) {
        uri = uri.replace('http://', 'https://');
      }
      return uri;
    };

    const handleImageLoad = () => {
      setImageLoaded(true);
      setIsLoading(false);
      console.log(`Image loaded successfully for ${item.symbol}`);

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
    };

    const handleImageError = (error: any) => {
      console.warn(`Failed to load image for ${item.symbol}:`, error?.nativeEvent?.error || 'Unknown error');
      setImageError(true);
      setIsLoading(false);

      // Fade out skeleton when error occurs
      Animated.timing(skeletonOpacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    };

    const validImageUri = item.logoURI ? getValidImageUri(item.logoURI) : null;

    return (
      <View style={styles.tokenRowContainer}>
        {/* Quick Buy Button - Only shows in the revealed area */}
        <Animated.View
          style={[
            styles.quickBuyButton,
            {
              opacity: quickBuyOpacity,
              transform: [{ scale: quickBuyScale }],
            }
          ]}
        >
          <View style={styles.quickBuyContainer}>
            <LinearGradient
              colors={['#00C851', '#00A843', '#007E33', '#005A24']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.quickBuyGradient}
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
              <Icons.RocketIcon width={20} height={20} color={COLORS.white} />
              <Text style={styles.quickBuyText}>{t('search.quickBuy')}</Text>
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
                styles.tokenRow,
                shouldShowMedal && {
                  borderLeftWidth: 2,
                borderLeftColor: medalConfig?.borderColor,
                shadowColor: medalConfig?.shadow,
                  shadowOffset: { width: 0, height: 1 },
                  shadowOpacity: 0.3,
                  shadowRadius: 2,
                  elevation: 2,
                  overflow: 'hidden',
                }
              ]}
              onPress={() => onPress(item)}
              activeOpacity={0.7}
            >
              {/* Gradient Background for Medal Tokens */}
              {shouldShowMedal && (
                <LinearGradient
                colors={medalConfig!.gradientColors}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.gradientBackground}
                />
              )}

              {/* Ranking Column */}
              <View style={styles.rankingColumn}>
                {shouldShowMedal ? (
                <View style={[styles.medalContainer, { borderColor: medalConfig!.borderColor }]}>
                  <Text style={styles.medalIcon}>{medalConfig!.icon}</Text>
                  <Text style={[styles.rankingText, { color: medalConfig!.color, fontWeight: '700' }]}>
                      {ranking}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.rankingText}>{ranking}</Text>
                )}
              </View>

              {/* Token Info Column */}
              <View style={styles.tokenInfoColumn}>
                <View style={[
                  styles.tokenLogoContainer,
                  shouldShowMedal && {
                    borderWidth: 1.5,
                  borderColor: medalConfig!.borderColor,
                  }
                ]}>
                  {validImageUri && !imageError ? (
                    <>
                      {/* Skeleton - shows initially and fades out when image loads */}
                      <Animated.View
                        style={[
                          styles.tokenLogoPlaceholder,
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
                            uri: validImageUri,
                            ...(Platform.OS === 'android' && {
                              cache: 'force-cache',
                              headers: {
                                'User-Agent': 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36',
                              },
                            }),
                          }}
                          style={styles.tokenLogo}
                          onLoad={handleImageLoad}
                          onError={handleImageError}
                          onLoadStart={() => setIsLoading(true)}
                          onLoadEnd={() => setIsLoading(false)}
                          resizeMode="cover"
                          {...(Platform.OS === 'android' && {
                            fadeDuration: 0,
                            progressiveRenderingEnabled: true,
                            borderRadius: 16,
                            timeout: 10000,
                          })}
                        />
                      </Animated.View>
                    </>
                  ) : (
                    <View style={styles.tokenLogoPlaceholder}>
                      <Text style={styles.tokenLogoText}>
                        {item.symbol?.[0]?.toUpperCase() || '?'}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.tokenDetails}>
                  <Text style={[
                    styles.tokenSymbol,
                  shouldShowMedal && { color: medalConfig!.color }
                  ]}>
                    {item.symbol}
                  </Text>
                  <Text style={styles.tokenName} numberOfLines={1}>{item.name}</Text>
                </View>
              </View>

              {/* Liquidity Column */}
              <View style={styles.liquidityColumn}>
                <Text style={[
                  styles.liquidityText,
                shouldShowMedal && { color: medalConfig!.color }
                ]}>
                  {formattedLiquidity}
                </Text>
              </View>

              {/* Market Cap Column */}
              <View style={styles.marketCapColumn}>
                <Text style={[
                  styles.marketCapText,
                shouldShowMedal && { color: medalConfig!.color }
                ]}>
                  {formattedMarketCap}
                </Text>
              </View>
            </TouchableOpacity>
          </Animated.View>
        </PanGestureHandler>
      </View>
    );
  });

  TokenItem.displayName = 'TokenItem';

export default function SearchScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigation = useNavigation<SearchScreenNavigationProp>();
  const {
    trendingTokens,
    trendingLoading,
    trendingError,
    searchResults,
    searchLoading,
    searchError,
    searchQuery,
    filteredTokens,
    isSearchingApi,
    hasSearched,
    webSocketStatus,
    isUsingWebSocket,
    lastWebSocketUpdate
  } = useAppSelector((state) => state.searchTokens);

  // Initialize WebSocket connection for real-time trending tokens
  const {
    isConnected: isWebSocketConnected,
    connectionStatus,
    connect: connectWebSocket,
    disconnect: disconnectWebSocket,
    forceReconnect,
    fallbackToRest
  } = useTrendingTokensWebSocket({
    autoConnect: true,
    enableFallbackToRest: true,
    fallbackDelay: 8000 // 8 seconds before falling back to REST API
  });

  const [selectedToken, setSelectedToken] = useState<DisplayToken | null>(null);
  const [showTokenDetails, setShowTokenDetails] = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const bgShimmerAnim = useRef(new Animated.Value(0)).current;
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Fade in animation on component mount
  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  // Trending section animations
  useEffect(() => {
    if (!searchQuery.trim() && trendingTokens.length > 0) {
      // Pulse animation for the trending icon
      const pulseAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.2,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      );

      // Shimmer animation for the badge
      const shimmerAnimation = Animated.loop(
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 2000,
          useNativeDriver: true,
        })
      );

      // Background shimmer animation
      const bgShimmerAnimation = Animated.loop(
        Animated.timing(bgShimmerAnim, {
          toValue: 1,
          duration: 3000,
          useNativeDriver: false, // Using false because we're animating background position
        })
      );

      pulseAnimation.start();
      shimmerAnimation.start();
      bgShimmerAnimation.start();

      return () => {
        pulseAnimation.stop();
        shimmerAnimation.stop();
        bgShimmerAnimation.stop();
      };
    }
  }, [searchQuery, trendingTokens.length, pulseAnim, shimmerAnim, bgShimmerAnim]);

  // Fetch trending tokens on component mount (fallback for when WebSocket is not used)
  useEffect(() => {
    // Only fetch via REST API if not using WebSocket and no tokens available
    if (!isUsingWebSocket && trendingTokens.length === 0 && !trendingLoading) {
      console.log('🔍 Fetching trending tokens from REST API (WebSocket not in use)...');
      dispatch(fetchTrendingTokens());
    }
  }, [dispatch, trendingTokens.length, isUsingWebSocket, trendingLoading]);

  // Handle API search when no local results are found
  useEffect(() => {
    if (isSearchingApi && searchQuery.trim()) {
      // Clear any existing timeout
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }

      // Debounce API search by 500ms
      searchTimeoutRef.current = setTimeout(async () => {
        console.log('🔍 No local results found, searching Birdeye API for:', searchQuery);

        // First try the regular Birdeye API search
        const birdeyeSearchAction = await dispatch(searchTokensApi(searchQuery));

        // If Birdeye search returns empty results, try Jupiter Ultra as fallback
        if (searchTokensApi.fulfilled.match(birdeyeSearchAction) && birdeyeSearchAction.payload.length === 0) {
          console.log('🔍 Birdeye API returned empty results, trying Jupiter Ultra as fallback for:', searchQuery);
          dispatch(searchTokensJupiterUltraApi(searchQuery));
        }
      }, 500);
    }

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [isSearchingApi, searchQuery, dispatch]);

  const handleSearchChange = useCallback((text: string) => {
    dispatch(setSearchQuery(text));
  }, [dispatch]);

  const handleClearSearch = useCallback(() => {
    dispatch(clearSearch());
  }, [dispatch]);

  const handleTokenPress = useCallback((token: DisplayToken) => {
    console.log('Token pressed:', token.symbol);
    setSelectedToken(token);
    setShowTokenDetails(true);
  }, []);

  const handleCloseTokenDetails = useCallback(() => {
    setShowTokenDetails(false);
    // Clear selected token after animation completes
    setTimeout(() => {
      setSelectedToken(null);
    }, 300);
  }, []);

  // Convert DisplayToken to TokenDetailsSheet compatible format
  const convertTokenForDetails = (token: DisplayToken) => {
    return {
      address: token.address,
      name: token.name,
      symbol: token.symbol,
      logoURI: token.logoURI,
      price: token.price || 0, // Ensure price is always a number
      priceChange24h: token.priceChange24h,
      liquidity: isTrendingToken(token) ? token.liquidity : token.liquidity,
      marketCap: isTrendingToken(token) ? token.marketcap : token.marketCap,
    };
  };

  // Token item component
  const handleQuickBuy = useCallback((token: DisplayToken) => {
    // Navigate via MainTabs → Swap so bottom nav remains
    // @ts-ignore - navigate to nested tab
    navigation.navigate('MainTabs', {
      screen: 'Swap',
      params: {
        outputToken: {
          address: token.address,
          symbol: token.symbol,
          name: token.name,
          logoURI: token.logoURI,
        },
        shouldInitialize: true,
        showBackButton: false,
      },
    });
  }, [navigation]);

  const renderTokenItem = useCallback(({ item, index }: { item: DisplayToken; index: number }) => (
    <TokenItem
      item={item}
      index={index}
      onPress={handleTokenPress}
      onQuickBuy={handleQuickBuy}
      searchQuery={searchQuery}
      hasSearched={hasSearched}
    />
  ), [handleTokenPress, handleQuickBuy, searchQuery, hasSearched]);

  // moved above with useCallback for stability

  const renderEmptyState = () => {
    if (trendingLoading) {
      return (
        <View style={styles.skeletonContainer}>
          {Array.from({ length: 6 }, (_, index) => (
            <TokenSkeleton key={index} index={index} />
          ))}
        </View>
      );
    }

    if (searchLoading) {
      return (
        <View style={styles.skeletonContainer}>
          {Array.from({ length: 8 }, (_, index) => (
            <TokenSkeleton key={index} index={index} />
          ))}
        </View>
      );
    }

    if (trendingError || searchError) {
      return (
        <View style={styles.emptyContainer}>
          <Icons.MagnifyingGlass width={48} height={48} color={COLORS.greyMid} />
          <Text style={styles.emptyStateTitle}>
            {trendingError ? t('search.failedToLoadTrending') : t('search.searchFailed')}
          </Text>
          <Text style={styles.emptyStateSubtitle}>
            {trendingError || searchError}
          </Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={async () => {
              if (trendingError) {
                // If we're using WebSocket, try reconnecting first, otherwise use REST API
                if (isUsingWebSocket) {
                  forceReconnect();
                } else {
                  dispatch(fetchTrendingTokens());
                }
              } else if (searchQuery.trim()) {
                // Try Birdeye API first, then Jupiter Ultra as fallback
                const birdeyeSearchAction = await dispatch(searchTokensApi(searchQuery));
                if (searchTokensApi.fulfilled.match(birdeyeSearchAction) && birdeyeSearchAction.payload.length === 0) {
                  console.log('🔍 Retry: Birdeye API returned empty results, trying Jupiter Ultra as fallback');
                  dispatch(searchTokensJupiterUltraApi(searchQuery));
                }
              }
            }}
          >
            <Text style={styles.retryButtonText}>{t('common.tryAgain')}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <Icons.MagnifyingGlass width={48} height={48} color={COLORS.greyMid} />
        <Text style={styles.emptyStateTitle}>
          {searchQuery.length > 0 ? t('search.noTokensFound') : t('search.searchSolanaTokens')}
        </Text>
        <Text style={styles.emptyStateSubtitle}>
          {searchQuery.length > 0
            ? t('search.noTokensDescription')
            : t('search.searchSolanaDescription')
          }
        </Text>
      </View>
    );
  };

  // Connection status indicator
  const renderConnectionStatus = () => {
    if (!isUsingWebSocket) return null;

    const getStatusConfig = () => {
      switch (webSocketStatus) {
        case 'connected':
          return {
            color: '#00C851',
            text: t('search.connectionStatus.live'),
            icon: '●',
            pulse: true
          };
        case 'connecting':
          return {
            color: '#FF6B35',
            text: t('search.connectionStatus.connecting'),
            icon: '●',
            pulse: true
          };
        case 'reconnecting':
          return {
            color: '#FF6B35',
            text: t('search.connectionStatus.reconnecting'),
            icon: '●',
            pulse: true
          };
        case 'failed':
        case 'stale':
          return {
            color: '#FF4444',
            text: t('search.connectionStatus.disconnected'),
            icon: '●',
            pulse: false
          };
        default:
          return {
            color: '#666',
            text: t('search.connectionStatus.offline'),
            icon: '●',
            pulse: false
          };
      }
    };

    const statusConfig = getStatusConfig();

    return (
      <View style={styles.connectionIndicator}>
        <Animated.View style={[
          styles.statusDot,
          { backgroundColor: statusConfig.color },
          statusConfig.pulse && {
            opacity: pulseAnim.interpolate({
              inputRange: [1, 1.2],
              outputRange: [0.7, 1],
            }),
          }
        ]} />
        <Text style={[styles.statusText, { color: statusConfig.color }]}>
          {statusConfig.text}
        </Text>
        {webSocketStatus === 'failed' && (
          <TouchableOpacity
            style={styles.retryButton}
            onPress={forceReconnect}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={[styles.statusText, { fontSize: 10 }]}>↻</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderSearchStatus = () => {
    if (!hasSearched || !searchQuery.trim()) return null;

    const localResults = filteredTokens.filter(token => !isSearchingApi);
    const hasLocalResults = localResults.length > 0 && !isSearchingApi;

    if (hasLocalResults) {
      const plural = filteredTokens.length === 1 ? '' : 's';
      return (
        <Text style={styles.searchStatusText}>
          {t('search.foundTrendingTokens', { count: filteredTokens.length, plural })}
        </Text>
      );
    }

    if (isSearchingApi && searchLoading) {
      return (
        <Text style={styles.searchStatusText}>
          {t('search.searchingAllTokens')}
        </Text>
      );
    }

    if (isSearchingApi && !searchLoading && searchResults.length > 0) {
      const plural = searchResults.length === 1 ? '' : 's';
      return (
        <Text style={styles.searchStatusText}>
          {t('search.foundSearchResults', { count: searchResults.length, plural })}
        </Text>
      );
    }

    return null;
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <AppHeader
        title={t('search.title')}
        showBackButton={false}
        showWalletCircle={true}
        showDefaultRightIcons={false}
      />

      <Animated.View style={[styles.content, { opacity: fadeAnim }]}>


        {/* Search Status */}
        {renderSearchStatus()}

        {/* Trending Tokens Section Header */}
        {!searchQuery.trim() && !trendingLoading && !trendingError && trendingTokens.length > 0 && (
          <Animated.View style={styles.trendingSection}>
            {/* Clean Gradient Background */}
            <LinearGradient
              colors={[
                'rgba(255, 107, 53, 0.08)',
                'rgba(255, 107, 53, 0.04)',
                'rgba(255, 107, 53, 0.02)',
                'transparent'
              ]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.trendingGradientBg}
            />

            {/* Subtle Shimmer overlay */}
            <Animated.View
              style={[
                styles.shimmerOverlay,
                {
                  transform: [
                    {
                      translateX: bgShimmerAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [-width, width],
                      }),
                    },
                  ],
                },
              ]}
            />

            <View style={styles.trendingContent}>
              <View style={styles.trendingHeader}>
                <View style={styles.trendingTitleContainer}>
                  <Animated.View
                    style={[
                      styles.trendingIconContainer,
                      { transform: [{ scale: pulseAnim }] }
                    ]}
                  >
                    <Icons.RocketIcon width={20} height={20} color={COLORS.white} />
                  </Animated.View>
                  <Text style={styles.trendingTitle}>{t('search.trendingNow')}</Text>
                </View>
              </View>
              <Text style={styles.trendingSubtitle}>
                {t('search.trendingSubtitle')}
              </Text>
            </View>
          </Animated.View>
        )}

        {/* Table Header */}
        {filteredTokens.length > 0 && (
          <View style={styles.tableHeader}>
            <View style={styles.rankingColumn}>
              <Text style={styles.tableHeaderText}>{t('search.tableHeaders.rank')}</Text>
            </View>
            <View style={[styles.tokenInfoColumn, { paddingRight: 0 }]}>
              <Text style={styles.tableHeaderText}>{t('search.tableHeaders.token')}</Text>
            </View>
            <View style={styles.liquidityColumn}>
              <Text style={styles.tableHeaderText}>{t('search.tableHeaders.liquidity')}</Text>
            </View>
            <View style={styles.marketCapColumn}>
              <Text style={styles.tableHeaderText}>{t('search.tableHeaders.marketCap')}</Text>
            </View>
          </View>
        )}

        {/* Token List */}
        {filteredTokens.length > 0 ? (
          <View style={styles.tableContainer}>
            <FlatList
              data={filteredTokens}
              renderItem={renderTokenItem}
              keyExtractor={(item) => item.address}
              contentContainerStyle={styles.listContainer}
              showsVerticalScrollIndicator={false}
              removeClippedSubviews={Platform.OS === 'android'}
              maxToRenderPerBatch={15}
              updateCellsBatchingPeriod={50}
              initialNumToRender={10}
              windowSize={21}
              ItemSeparatorComponent={null}
              style={styles.tableList}
            />
          </View>
        ) : (
          renderEmptyState()
        )}
      </Animated.View>

      {/* Token Details Sheet */}
      {selectedToken && (
        <TokenDetailsSheet
          visible={showTokenDetails}
          onClose={handleCloseTokenDetails}
          token={convertTokenForDetails(selectedToken)}
          sourceScreen="SearchScreen"
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 50, // Increased padding to prevent overlap with header/trending section
  },

  resultsHeader: {
    paddingBottom: 8,
  },
  resultsCount: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  listContainer: {
    paddingBottom: 20,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 60,
  },
  loader: {
    marginBottom: 10,
  },
  loaderText: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    textAlign: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 80,
    paddingHorizontal: 30,
  },
  emptyStateTitle: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    marginTop: 16,
    textAlign: 'center',
  },
  emptyStateSubtitle: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.md,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 22,
  },
  emptyText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
    textAlign: 'center',
  },
  emptySubText: {
    marginTop: 8,
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    textAlign: 'center',
  },
  // Table Styles
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingLeft: 2,
    paddingRight: 10,
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  tableHeaderText: {
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.greyMid,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  // Token Row Styles
  tokenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingLeft: 2,
    paddingRight: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
    borderRadius: 8,
    marginBottom: 2,
    position: 'relative',
    backgroundColor: COLORS.background,
    zIndex: 1,
  },
  gradientBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 0,
  },
  rankingColumn: {
    flex: 0.3,
    alignItems: 'center',
    paddingRight: 4,
    minWidth: 25,
    zIndex: 1,
  },
  rankingText: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.greyMid,
  },
  medalContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
    paddingHorizontal: 4,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    minWidth: 24,
  },
  medalIcon: {
    fontSize: 10,
    marginBottom: 1,
  },
  tokenInfoColumn: {
    flex: 3.2,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  tokenLogoContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.darkerBackground,
    overflow: 'hidden',
    flexShrink: 0,
  },
  tokenLogo: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  tokenLogoPlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.darkerBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tokenLogoText: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.greyMid,
  },
  tokenDetails: {
    marginLeft: 12,
    flex: 1,
    minWidth: 0,
  },
  tokenSymbol: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
    marginBottom: 2,
  },
  tokenName: {
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.greyMid,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  liquidityColumn: {
    flex: 0.65,
    alignItems: 'flex-end',
    paddingRight: 2,
    minWidth: 60,
  },
  liquidityText: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
  },
  marketCapColumn: {
    flex: 0.65,
    alignItems: 'flex-end',
    minWidth: 60,
  },
  marketCapText: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
  },
  searchStatusInline: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  searchStatusText: {
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.greyMid,
    marginBottom: 8,
  },
  retryButton: {
    padding: 12,
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 8,
    marginTop: 16,
  },
  retryButtonText: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
    textAlign: 'center',
  },
  trendingSection: {
    marginBottom: 12,
    paddingHorizontal: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 53, 0.15)',
    overflow: 'hidden',
    position: 'relative',
  },
  shimmerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: width * 0.3,
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    transform: [{ skewX: '-15deg' }],
  },
  trendingContent: {
    padding: 12,
    zIndex: 1,
  },
  trendingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  trendingTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  trendingIconContainer: {
    marginRight: 8,
  },
  trendingTitle: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
  },
  trendingSubtitle: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  tableContainer: {
    flex: 1,
  },
  tableList: {
    flex: 1,
  },
  trendingGradientBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 0,
  },
  skeletonElement: {
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 4,
    overflow: 'hidden',
  },
  shimmer: {
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
  },
  tokenSkeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingLeft: 2,
    paddingRight: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
    borderRadius: 8,
    marginBottom: 2,
  },
  skeletonRanking: {
    width: 20,
    height: 16,
  },
  skeletonLogo: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  skeletonSymbol: {
    width: 60,
    height: 16,
    marginBottom: 4,
  },
  skeletonName: {
    width: 80,
    height: 12,
  },
  skeletonPrice: {
    width: 50,
    height: 16,
  },
  skeletonContainer: {
    flex: 1,
    paddingTop: 20,
  },
  tokenRowContainer: {
    position: 'relative',
  },
  quickBuyButton: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 120,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 0,
  },
  quickBuyContainer: {
    width: 100,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 16,
    shadowColor: '#00C851',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
  quickBuyGradient: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 16,
    flexDirection: 'row',
    paddingHorizontal: 8,
    position: 'relative',
    overflow: 'hidden',
  },
  quickBuyText: {
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
    marginLeft: 6,
    textShadowColor: 'rgba(0, 0, 0, 0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  tokenImageSkeleton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.lighterBackground,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
  },
  tokenImageShimmer: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
  },
  // Connection status styles
  connectionIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 4,
  },
  statusText: {
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
}); 