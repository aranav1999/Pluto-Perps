import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import LottieView from 'lottie-react-native';
// Gesture handler no longer needed for swipe-to-buy on rows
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
import {
  selectWatchlistForSearch,
  selectWatchlistDataLoading,
  selectWatchlistDataError,
  selectIsWatchlistEmpty,
  selectWatchlistDataStatus
} from '@/shared/state/watchlist/selectors';
import { fetchWatchlistWithTokenData, refreshWatchlistTokenData } from '@/shared/state/watchlist/actions';
import { useTrendingTokensWebSocket } from '@/shared/hooks/useTrendingTokensWebSocket';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import TokenDetailsSheet from '@/core/shared-ui/TrendingTokenDetails/TokenDetailsSheet';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';
import { FontAwesome } from '@expo/vector-icons';
import { QuickBuyDrawer } from '@/shared/components/drawers/QuickBuyDrawer';
import { selectQuickBuyAmount } from '@/shared/state/quickBuy';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { TradeService } from '@/modules/swap/services/tradeService';
import { useAnalytics } from '@/shared/services/analyticsService';
import { TransactionService } from '@/modules/wallet-providers/services/transaction/transactionService';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';
import boltAnimation from '@/assets/animation/bolt.json';

const { width } = Dimensions.get('window');

// SOL token definition for swaps
const SOL_TOKEN: TokenInfo = {
  address: 'So11111111111111111111111111111111111111112',
  symbol: 'SOL',
  name: 'Solana',
  decimals: 9,
  logoURI: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
};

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
      {/* Token Image Column */}
      <View style={styles.hashColumn}>
        <SkeletonElement style={styles.skeletonLogo} />
      </View>

      {/* Token Info Column */}
      <View style={styles.tokenInfoColumn}>
        <View style={styles.tokenDetails}>
          <SkeletonElement style={styles.skeletonSymbol} />
          <SkeletonElement style={styles.skeletonName} />
        </View>
      </View>

      {/* Price Column */}
      <View style={styles.priceColumn}>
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
  isSwapping: boolean;
};

const TokenItem = React.memo(({ item, index, onPress, onQuickBuy, searchQuery, hasSearched, isSwapping }: TokenItemProps) => {
  const { t } = useTranslation();
    const [imageLoaded, setImageLoaded] = useState(false);
    const [imageError, setImageError] = useState(false);
    const [isLoading, setIsLoading] = useState(true);

    // Animation values for smooth skeleton to image transition
    const skeletonOpacity = useRef(new Animated.Value(1)).current;
    const imageOpacity = useRef(new Animated.Value(0)).current;

    // Static quick-action button (no swipe)

    // Reset states when item changes
    useEffect(() => {
      setImageLoaded(false);
      setImageError(false);
      setIsLoading(true);
      // Reset animation values for new images
      skeletonOpacity.setValue(1);
      imageOpacity.setValue(0);
    }, [item.logoURI, skeletonOpacity, imageOpacity]);

    // no-op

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

    const formattedMarketCap = formatLargeNumber(marketCap);
    const price = item.price ?? 0;
    const priceChange = typeof item.priceChange24h === 'number' ? item.priceChange24h : 0;
    const isPriceUp = priceChange >= 0;
    const formattedPrice = (() => {
      if (!price || price <= 0) return '$0.00';
      if (price < 1) return `$${price.toFixed(4)}`;
      if (price < 100) return `$${price.toFixed(2)}`;
      return `$${Math.round(price).toLocaleString()}`;
    })();

    // Ranking/medals removed per new design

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
        <TouchableOpacity
          style={[
            styles.tokenRow
          ]}
          onPress={() => onPress(item)}
          activeOpacity={0.7}
        >
              {/* Token Image Column */}
              <View style={styles.hashColumn}>
                 <View style={styles.tokenLogoContainer}>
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
              </View>

              {/* Token Info Column */}
              <View style={styles.tokenInfoColumn}>
                <View style={styles.tokenDetails}>
                  <View style={styles.tokenSymbolRow}>
                    <Text style={styles.tokenSymbol}>
                      {item.symbol}
                    </Text>
                    <Icons.BlueCheck width={14} height={14} />
                  </View>
                  <Text style={styles.tokenAgeText}>9mo</Text>
                </View>
              </View>

              {/* Price Column */}
              <View style={styles.priceColumn}>
                <Text style={styles.priceText}>
                  {formattedPrice}
                </Text>
                <Text style={[styles.percentText, { color: isPriceUp ? COLORS.neonGreen : COLORS.neonRed }]}>
                  {isPriceUp ? '▲' : '▼'} {Math.abs(priceChange).toFixed(0)}%
                </Text>
              </View>

              {/* Market Cap Column */}
              <View style={styles.marketCapColumn}>
                <Text style={styles.marketCapText}>
                  {formattedMarketCap}
                </Text>
                <Text style={[styles.percentText, { color: isPriceUp ? COLORS.neonGreen : COLORS.neonRed }]}>
                  {isPriceUp ? '▲' : '▼'} {Math.abs(priceChange).toFixed(0)}%
                </Text>
              </View>
              <TouchableOpacity 
                style={styles.rowActionButton} 
                onPress={() => onQuickBuy(item)} 
                activeOpacity={0.8}
                disabled={isSwapping}
              >
                {isSwapping ? (
                    <LottieView
                      source={boltAnimation}
                      autoPlay
                      loop
                      style={styles.buttonBoltAnimation}
                    />
                ) : (
                  <Icons.Lightning width={16} height={16} color={COLORS.white}/>
                )}
              </TouchableOpacity>
            </TouchableOpacity>
      </View>
    );
  });

  TokenItem.displayName = 'TokenItem';

export default function SearchScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigation = useNavigation<SearchScreenNavigationProp>();
  const { publicKey: userPublicKey, connected, signTransaction } = useWallet();
  const analytics = useAnalytics();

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

  // Watchlist data
  const watchlistTokens = useAppSelector(selectWatchlistForSearch);
  const watchlistDataLoading = useAppSelector(selectWatchlistDataLoading);
  const watchlistDataError = useAppSelector(selectWatchlistDataError);
  const isWatchlistEmpty = useAppSelector(selectIsWatchlistEmpty);
  const watchlistDataStatus = useAppSelector(selectWatchlistDataStatus);

  // State for filter selection
  const [selectedFilter, setSelectedFilter] = useState<'trending' | 'watchlist'>('trending');
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);
  
  // Animation values for dropdown
  const dropdownScale = useRef(new Animated.Value(0)).current;
  const dropdownOpacity = useRef(new Animated.Value(0)).current;
  const chevronRotation = useRef(new Animated.Value(0)).current;

  // Computed tokens based on selected filter
  const displayTokens = useMemo(() => {
    if (searchQuery.trim()) {
      // When searching, always show search results regardless of filter
      return filteredTokens;
    }
    
    if (selectedFilter === 'watchlist') {
      return watchlistTokens;
    }
    
    return filteredTokens; // trending tokens
  }, [selectedFilter, filteredTokens, watchlistTokens, searchQuery]);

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
  const [showQuickBuyDrawer, setShowQuickBuyDrawer] = useState(false);
  const [swappingTokens, setSwappingTokens] = useState<Set<string>>(new Set());
  const quickBuyAmount = useAppSelector(selectQuickBuyAmount);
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

  // Initialize dropdown animations
  useEffect(() => {
    dropdownScale.setValue(0);
    dropdownOpacity.setValue(0);
    chevronRotation.setValue(0);
  }, [dropdownScale, dropdownOpacity, chevronRotation]);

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

  // Use balance refresh hook
  const { refreshAllData } = useBalanceRefresh();

  // Direct swap execution for quick buy
  const handleQuickBuy = useCallback(async (token: DisplayToken) => {
    if (!userPublicKey || !connected || !signTransaction) {
      console.error('[SearchScreen] Wallet not connected for quick buy');
      return;
    }

    console.log('[SearchScreen] ⚡ Starting quick buy:', token.symbol, 'for', quickBuyAmount, 'SOL');
    
    // Add this token to swapping set
    setSwappingTokens(prev => new Set(prev).add(token.address));

    try {
      // Convert DisplayToken to TokenInfo format
      const outputTokenInfo: TokenInfo = {
        address: token.address,
        symbol: token.symbol,
        name: token.name,
        decimals: 6, // Default to 6 decimals for most SPL tokens
        logoURI: token.logoURI || '', // Provide fallback for required field
      };

      console.log('[SearchScreen] ⚡ Quick buy:', quickBuyAmount, 'SOL →', token.symbol);

      const swapResponse = await TradeService.executeSwap(
        SOL_TOKEN,
        outputTokenInfo,
        quickBuyAmount.toString(),
        userPublicKey,
        signTransaction,
        {
          statusCallback: (status: string) => {
            console.log('[SearchScreen] Swap status:', status);
          },
        },
        'Jupiter',
        undefined,
        analytics
      );

      if (swapResponse.success && swapResponse.signature) {
        console.log('[SearchScreen] ✅ Quick buy successful!', swapResponse.signature);
        
        // Refresh portfolio data after successful swap
        try {
          console.log('[SearchScreen] Refreshing portfolio after quick buy');
          await refreshAllData();
          console.log('[SearchScreen] Portfolio refresh completed');
        } catch (refreshError) {
          console.error('[SearchScreen] Error refreshing portfolio:', refreshError);
        }
        
        // Immediately close animation after success
        setSwappingTokens(prev => {
          const newSet = new Set(prev);
          newSet.delete(token.address);
          return newSet;
        });
      } else {
        console.error('[SearchScreen] ❌ Quick buy failed:', swapResponse.error);
        setSwappingTokens(prev => {
          const newSet = new Set(prev);
          newSet.delete(token.address);
          return newSet;
        });
      }
    } catch (error) {
      console.error('[SearchScreen] ❌ Quick buy error:', error);
      setSwappingTokens(prev => {
        const newSet = new Set(prev);
        newSet.delete(token.address);
        return newSet;
      });
    }
  }, [userPublicKey, connected, signTransaction, quickBuyAmount, analytics, refreshAllData]);

  const renderTokenItem = useCallback(({ item, index }: { item: DisplayToken; index: number }) => (
    <TokenItem
      item={item}
      index={index}
      onPress={handleTokenPress}
      onQuickBuy={handleQuickBuy}
      searchQuery={searchQuery}
      hasSearched={hasSearched}
      isSwapping={swappingTokens.has(item.address)}
    />
  ), [handleTokenPress, handleQuickBuy, searchQuery, hasSearched, swappingTokens]);

  // moved above with useCallback for stability

  const renderEmptyState = () => {
    // Loading states
    if (selectedFilter === 'trending' && trendingLoading) {
      return (
        <View style={styles.skeletonContainer}>
          {Array.from({ length: 6 }, (_, index) => (
            <TokenSkeleton key={index} index={index} />
          ))}
        </View>
      );
    }

    if (selectedFilter === 'watchlist' && watchlistDataLoading) {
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

    // Error states
    if (selectedFilter === 'trending' && trendingError) {
      return (
        <View style={styles.emptyContainer}>
          <Icons.MagnifyingGlass width={48} height={48} color={COLORS.greyMid} />
          <Text style={styles.emptyStateTitle}>Failed to load trending tokens</Text>
          <Text style={styles.emptyStateSubtitle}>{trendingError}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => {
              if (isUsingWebSocket) {
                forceReconnect();
              } else {
                dispatch(fetchTrendingTokens());
              }
            }}
          >
            <Text style={styles.retryButtonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (selectedFilter === 'watchlist' && watchlistDataError) {
      return (
        <View style={styles.emptyContainer}>
          <Icons.Star width={48} height={48} color={COLORS.greyMid} />
          <Text style={styles.emptyStateTitle}>Failed to load watchlist</Text>
          <Text style={styles.emptyStateSubtitle}>{watchlistDataError}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => {
              if (userPublicKey) {
                dispatch(fetchWatchlistWithTokenData(userPublicKey.toString()));
              }
            }}
          >
            <Text style={styles.retryButtonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (searchError) {
      return (
        <View style={styles.emptyContainer}>
          <Icons.MagnifyingGlass width={48} height={48} color={COLORS.greyMid} />
          <Text style={styles.emptyStateTitle}>Search failed</Text>
          <Text style={styles.emptyStateSubtitle}>{searchError}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={async () => {
              if (searchQuery.trim()) {
                const birdeyeSearchAction = await dispatch(searchTokensApi(searchQuery));
                if (searchTokensApi.fulfilled.match(birdeyeSearchAction) && birdeyeSearchAction.payload.length === 0) {
                  dispatch(searchTokensJupiterUltraApi(searchQuery));
                }
              }
            }}
          >
            <Text style={styles.retryButtonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    // Empty states
    if (selectedFilter === 'watchlist' && isWatchlistEmpty) {
      return (
        <View style={styles.emptyContainer}>
          <Icons.Star width={48} height={48} color={COLORS.greyMid} />
          <Text style={styles.emptyStateTitle}>Your watchlist is empty</Text>
          <Text style={styles.emptyStateSubtitle}>
            Add tokens to your watchlist to track their performance
          </Text>
        </View>
      );
    }

    if (selectedFilter === 'watchlist' && !watchlistDataStatus.hasData) {
      return (
        <View style={styles.emptyContainer}>
          <Icons.Star width={48} height={48} color={COLORS.greyMid} />
          <Text style={styles.emptyStateTitle}>No watchlist data</Text>
          <Text style={styles.emptyStateSubtitle}>
            Unable to load your watchlist tokens
          </Text>
        </View>
      );
    }

    // Default states
    return (
      <View style={styles.emptyContainer}>
        <Icons.MagnifyingGlass width={48} height={48} color={COLORS.greyMid} />
        <Text style={styles.emptyStateTitle}>
          {searchQuery.length > 0 ? 'No tokens found' : 'Search Solana tokens'}
        </Text>
        <Text style={styles.emptyStateSubtitle}>
          {searchQuery.length > 0
            ? 'Try searching with a different keyword'
            : 'Find and track your favorite tokens'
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
    if (searchQuery.trim()) {
      // Show search status
      if (isSearchingApi && searchLoading) {
        return (
          <Text style={styles.searchStatusText}>
            Searching all tokens...
          </Text>
        );
      }

      if (displayTokens.length > 0) {
        const plural = displayTokens.length === 1 ? '' : 's';
        return (
          <Text style={styles.searchStatusText}>
            Found {displayTokens.length} token{plural}
          </Text>
        );
      }
    } else {
      // Show filter status
      if (selectedFilter === 'watchlist') {
        if (watchlistDataLoading) {
          return (
            <Text style={styles.searchStatusText}>
              Loading watchlist...
            </Text>
          );
        }
        
        if (displayTokens.length > 0) {
          const plural = displayTokens.length === 1 ? '' : 's';
          return (
            <Text style={styles.searchStatusText}>
              {displayTokens.length} token{plural} in watchlist
            </Text>
          );
        }
      } else if (selectedFilter === 'trending') {
        if (displayTokens.length > 0) {
          const plural = displayTokens.length === 1 ? '' : 's';
          return (
            <Text style={styles.searchStatusText}>
              {displayTokens.length} trending token{plural}
            </Text>
          );
        }
      }
    }

    return null;
  };

  // Filters row (Trending/Watchlist, timeframe)
  const [activeTimeframe] = useState<'24h' | '7d' | '1h'>('24h');

  const handleFilterPress = () => {
    const isOpening = !showFilterDropdown;
    
    if (isOpening) {
      // Show dropdown immediately then animate in
      setShowFilterDropdown(true);
      
      // Animate dropdown appearance with spring effect
      Animated.parallel([
        Animated.spring(dropdownScale, {
          toValue: 1,
          useNativeDriver: true,
          tension: 100,
          friction: 8,
        }),
        Animated.timing(dropdownOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(chevronRotation, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      // Animate dropdown disappearance
      Animated.parallel([
        Animated.spring(dropdownScale, {
          toValue: 0,
          useNativeDriver: true,
          tension: 100,
          friction: 8,
        }),
        Animated.timing(dropdownOpacity, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(chevronRotation, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start(() => {
        // Hide dropdown after animation completes
        setShowFilterDropdown(false);
      });
    }
  };

  const handleFilterSelect = (filter: 'trending' | 'watchlist') => {
    setSelectedFilter(filter);
    
    // Animate dropdown close with smooth transition
    Animated.parallel([
      Animated.spring(dropdownScale, {
        toValue: 0,
        useNativeDriver: true,
        tension: 100,
        friction: 8,
      }),
      Animated.timing(dropdownOpacity, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(chevronRotation, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShowFilterDropdown(false);
    });
    
    // If switching to watchlist and user is authenticated, fetch watchlist data
    if (filter === 'watchlist' && userPublicKey) {
      // Always fetch to ensure we have the latest data
      dispatch(fetchWatchlistWithTokenData(userPublicKey.toString()));
    }
  };


  const renderFilters = () => (
    <View style={styles.filtersRow}>
      <View style={styles.filterDropdownContainer}>
        <TouchableOpacity
          style={[styles.chip, styles.chipPrimary]}
          activeOpacity={0.8}
          onPress={handleFilterPress}>
          <View style={styles.chipContent}>
            {selectedFilter === 'trending' ? (
              <Icons.RocketIcon width={14} height={14} color={COLORS.white} />
            ) : (
              <Icons.Star width={14} height={14} color={COLORS.white} />
            )}
            <Text style={styles.chipText}>
              {selectedFilter === 'trending' ? 'Trending' : 'Watchlist'}
            </Text>
          </View>
          <Animated.View style={{
            transform: [{
              rotate: chevronRotation.interpolate({
                inputRange: [0, 1],
                outputRange: ['0deg', '180deg'],
              }),
            }],
          }}>
            <FontAwesome 
              name="chevron-down"
              size={10} 
              color={COLORS.white} 
            />
          </Animated.View>
        </TouchableOpacity>
        
        {showFilterDropdown && (
          <>
            <TouchableOpacity 
              style={styles.dropdownBackdrop}
              activeOpacity={1}
              onPress={handleFilterPress}
            />
            <Animated.View 
              style={[
                styles.filterDropdown,
                {
                  opacity: dropdownOpacity,
                  transform: [
                    { 
                      scale: dropdownScale.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.95, 1],
                      })
                    },
                    {
                      translateY: dropdownScale.interpolate({
                        inputRange: [0, 1],
                        outputRange: [-10, 0],
                      })
                    }
                  ],
                }
              ]}
            >
              <TouchableOpacity
                style={[styles.filterOption, selectedFilter === 'trending' && styles.filterOptionSelected]}
                onPress={() => handleFilterSelect('trending')}
                activeOpacity={0.8}>
                <Icons.RocketIcon width={14} height={14} color={COLORS.white} />
                <Text style={styles.filterOptionText}>Trending</Text>
                {selectedFilter === 'trending' && (
                  <Icons.CheckCircle width={14} height={14} color={COLORS.neonGreen} />
                )}
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[
                  styles.filterOption, 
                  selectedFilter === 'watchlist' && styles.filterOptionSelected,
                  { borderBottomWidth: 0 } // Remove border from last option
                ]}
                onPress={() => handleFilterSelect('watchlist')}
                activeOpacity={0.8}>
                <Icons.Star width={14} height={14} color={COLORS.white} />
                <Text style={styles.filterOptionText}>Watchlist</Text>
                {selectedFilter === 'watchlist' && (
                  <Icons.CheckCircle width={14} height={14} color={COLORS.neonGreen} />
                )}
              </TouchableOpacity>
            </Animated.View>
          </>
        )}
      </View>

      <TouchableOpacity style={styles.chip} activeOpacity={0.8}>
        <Text style={styles.chipText}>{activeTimeframe}</Text>
        <FontAwesome name="chevron-down" size={10} color={COLORS.white} style={{ marginLeft: 8 }}/>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <AppHeader
        title={t('search.title')}
        showBackButton={false}
        showWalletCircle={true}
        showDefaultRightIcons={false}
      />

      <Animated.View style={[styles.content, { opacity: fadeAnim }]}>
        {renderFilters()}
        
        {/* Search Status */}
        {renderSearchStatus()}

        {/* Trending banner removed for updated design */}

        {/* Table Header - matches row structure exactly */}
        {displayTokens.length > 0 && (
          <View style={styles.headerRow}>
            {/* Hash Column - matches hashColumn */}
            <View style={styles.headerHashColumn}>
              <Text style={styles.headerCell}>#</Text>
            </View>
            
            {/* Ticker Column - matches tokenInfoColumn */}
            <View style={styles.headerTickerColumn}>
              <Text style={styles.headerCell}>Ticker</Text>
            </View>
            
            {/* Price Column - matches priceColumn */}
            <View style={styles.headerPriceColumn}>
              <Text style={[styles.headerCell, styles.headerRightAlign]} numberOfLines={1}>PRC/%Δ</Text>
            </View>
            
            {/* Market Cap Column - matches marketCapColumn */}
            <View style={styles.headerMktColumn}>
              <Text style={[styles.headerCell, styles.headerRightAlign]} numberOfLines={1}>MKT/%Δ</Text>
            </View>
            
            {/* SOL Column - matches action button area */}
            <TouchableOpacity 
              style={styles.headerSolColumn}
              onPress={() => setShowQuickBuyDrawer(true)}
              activeOpacity={0.7}
            >
              <Icons.Lightning width={12} height={12} color={COLORS.brandPrimary} />
              <Text style={styles.headerSolText}>{quickBuyAmount} SOL</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Token List */}
        {displayTokens.length > 0 ? (
          <View style={styles.tableContainer}>
            <FlatList
              data={displayTokens}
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

      {/* Quick Buy Drawer */}
      <QuickBuyDrawer
        visible={showQuickBuyDrawer}
        onClose={() => setShowQuickBuyDrawer(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.backgroundSearchScreen,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 70, // Increased padding to prevent overlap with header/trending section
    overflow: 'visible',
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
  // Header row (blends with background, no container)
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 2,
    paddingRight: 2,
    marginBottom: 2,
  },
  headerCell: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.greyMid,
    // width: '100%',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  headerHashColumn: {
    flex: 0.3,
    alignItems: 'center',
    paddingRight: 4,
    minWidth: 25,
  },
  headerTickerColumn: {
    flex: 2.9,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
    paddingLeft: 12,
  },
  headerPriceColumn: {
    flex: 0.95,
    alignItems: 'flex-end',
    paddingRight: 8,
    minWidth: 90,
  },
  headerMktColumn: {
    flex: 0.9,
    alignItems: 'flex-end',
    minWidth: 60,
  },
  headerSolColumn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 24,
    width: 56,
    gap: 4,
  },
  headerRightAlign: {
    textAlign: 'right',
  },
  headerSolText: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.brandPrimary,
  },
  // Token Row Styles
  tokenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 18,
    paddingLeft: 2,
    paddingRight: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
    borderRadius: 8,
    marginBottom: 2,
    position: 'relative',
    backgroundColor: COLORS.backgroundSearchScreen,
    zIndex: 1,
  },

  // Hash/Index Column
  hashColumn: {
    flex: 0.3,
    alignItems: 'center',
    paddingRight: 4,
    minWidth: 25,
  },

  tokenInfoColumn: {
    flex: 2.9,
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
    flex: 1,
    minWidth: 0,
    marginLeft: 12,
  },
  tokenSymbolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
    width: '120%',
  },
  tokenSymbol: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
  },

  tokenAgeText: {
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.greyMid,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  priceColumn: {
    flex: 0.95,
    alignItems: 'flex-end',
    paddingRight: 8,
    minWidth: 90,
  },
  priceText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
  },
  marketCapColumn: {
    flex: 0.9,
    alignItems: 'flex-end',
    minWidth: 60,
  },
  marketCapText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
  },
  percentText: {
    marginTop: 2,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  rowActionButton: {
    marginLeft: 16,
    marginRight: -8,
    width: 48,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bgBlueLight,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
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

  tableContainer: {
    flex: 1,
  },
  tableList: {
    flex: 1,
  },

  // Filters
  filtersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 12,
    zIndex: 100,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: COLORS.bgBlueLight,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  chipContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chipPrimary: {
    flex: 1,
  },
  chipText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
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
  // Button Bolt Animation Style
  buttonBoltAnimation: {
    width: 24,
    height: 24,
  },

  // Filter dropdown styles
  filterDropdownContainer: {
    position: 'relative',
    flex: 1,
    zIndex: 1000,
  },
  filterDropdown: {
    position: 'absolute',
    top: 54, // Below the chip
    left: 0,
    right: 0,
    backgroundColor: COLORS.backgroundSearchScreen,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    zIndex: 1001,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
    marginTop: 2,
  },
  filterOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  filterOptionSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  filterOptionText: {
    flex: 1,
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  dropdownBackdrop: {
    position: 'absolute',
    top: -1000,
    left: -1000,
    right: -1000,
    bottom: -1000,
    zIndex: 999,
    backgroundColor: 'transparent',
  },
}); 