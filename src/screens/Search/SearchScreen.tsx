import React, { useState, useEffect, useRef, useCallback, useMemo, startTransition } from 'react';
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
  InteractionManager,
  RefreshControl,
} from 'react-native';
import { styles } from './SearchScreen.styles';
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
import { useSearchWebSocket } from '@/shared/hooks/useUnifiedWebSocket';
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
import { useToast } from '@/shared/contexts/ToastContext';
import boltAnimation from '@/assets/animation/bolt.json';
import * as Haptics from 'expo-haptics';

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

    // ✅ FIX: Format large numbers with robust fallbacks (no N/A values)
    const formatLargeNumber = (value?: number) => {
      // ✅ CRITICAL: Never return N/A - always provide a meaningful fallback
      if (!value || value <= 0 || !isFinite(value)) {
        return '$--'; // Show dashes instead of N/A for better UX
      }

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
    
    // ✅ DEBUG: Log price change data for first few items to debug 0.00% issue
    if (index < 3 && typeof item.priceChange24h !== 'undefined') {
      console.log(`🔍 TokenItem price change debug [${item.symbol}]:`, {
        rawPriceChange24h: item.priceChange24h,
        type: typeof item.priceChange24h,
        calculatedChange: priceChange,
        isPriceUp,
        formattedPercentage: `${Math.abs(priceChange).toFixed(2)}%`
      });
    }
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
                  <Text style={styles.tokenAgeText}>{formattedMarketCap}</Text>
                </View>
              </View>

              {/* Price Column */}
              <View style={styles.priceColumn}>
                <Text style={styles.priceText}>
                  {formattedPrice}
                </Text>
                <Text style={[styles.percentText, { color: isPriceUp ? COLORS.neonGreen : COLORS.neonRed }]}>
                  {isPriceUp ? '▲' : '▼'} {Math.abs(priceChange || 0).toFixed(2)}%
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
                  <View style={styles.buyButtonContent}>
                    <Icons.Lightning width={14} height={14} color={COLORS.white}/>
                    <Text style={styles.buyButtonText}>Buy</Text>
                  </View>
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
  const userPublicKeyString = userPublicKey ? userPublicKey.toString() : null;
  const analytics = useAnalytics();
  const { showToast } = useToast();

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
    lastWebSocketUpdate,
    // NEW: Enhanced state
    trendingDataSource,
    webSocketHealthy,
    fallbackInProgress,
    fallbackReason,
    cacheValid,
    trendingLastUpdate,
  } = useAppSelector((state) => state.searchTokens);

  // Watchlist data with real-time support
  const watchlistTokens = useAppSelector(selectWatchlistForSearch);
  const watchlistDataLoading = useAppSelector(selectWatchlistDataLoading);
  const watchlistDataError = useAppSelector(selectWatchlistDataError);
  const isWatchlistEmpty = useAppSelector(selectIsWatchlistEmpty);
  const watchlistDataStatus = useAppSelector(selectWatchlistDataStatus);
  const watchlistWebSocketConnected = useAppSelector(state => state.watchlist.webSocketConnected);

  // State for filter selection
  const [selectedFilter, setSelectedFilter] = useState<'trending' | 'watchlist'>('trending');
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);
  
  // Animation values for dropdown
  const dropdownScale = useRef(new Animated.Value(0)).current;
  const dropdownOpacity = useRef(new Animated.Value(0)).current;
  const chevronRotation = useRef(new Animated.Value(0)).current;

  // ✅ OPTIMIZED: Get live data from Redux state instead of local state
  const watchlistTokenData = useAppSelector(state => state.watchlist.tokenData);
  const fetchedWatchlistForUserRef = useRef<string | null>(null);
  
  // ✅ NEW: Pull-to-refresh state
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Computed tokens based on selected filter
  const displayTokens = useMemo(() => {
    if (searchQuery.trim()) {
      // When searching, always show search results regardless of filter
      return filteredTokens;
    }

    if (selectedFilter === 'watchlist') {
      // ✅ OPTIMIZED: Use Redux state for live WebSocket data
      return watchlistTokens.map(token => {
        const liveData = watchlistTokenData[token.address];
        if (!liveData) return token;
        
        return {
          ...token,
          // Use live data with robust fallbacks to prevent N/A values
          price: (typeof liveData.price === 'number' && liveData.price > 0) ? liveData.price : (token.price || 0),
          priceChange24h: (typeof liveData.priceChange24h === 'number') ? liveData.priceChange24h : (token.priceChange24h || 0),
          marketCap: (typeof liveData.marketCap === 'number' && liveData.marketCap > 0) ? liveData.marketCap : (token.marketCap || 0),
          liquidity: (typeof liveData.liquidity === 'number' && liveData.liquidity > 0) ? liveData.liquidity : (token.liquidity || 0),
        };
      });
    }

    return filteredTokens; // trending tokens
  }, [selectedFilter, filteredTokens, watchlistTokens, searchQuery, watchlistTokenData]);

  // ✅ OPTIMIZED: Unified WebSocket for both trending and watchlist with Redux integration
  const {
    isConnected: isWebSocketConnected,
    connectionStatus,
    trendingConnected,
    watchlistConnected,
    switchToTrending,
    switchToWatchlist,
    forceReconnect: forceReconnectWebSocket,
  } = useSearchWebSocket({
    selectedFilter,
    watchlistTokens: watchlistTokens.map(t => t.address),
    autoConnect: true,
  });

  // Alias for backward compatibility
  const isTrendingWebSocketConnected = trendingConnected;
  const isWatchlistWebSocketConnected = watchlistConnected;
  const forceReconnectTrending = forceReconnectWebSocket;

  // ✅ OPTIMIZED: Use Redux state for watchlist live data - no local state needed
  // The unified WebSocket hook automatically updates Redux state
  // We just use the data from Redux selectors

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

  // Light haptic helper
  const doLightHaptic = useCallback(() => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  }, []);

  // Fade in animation on component mount
  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  // Removed auto-show for QuickBuyDrawer when amount is 0

  // ✅ FIXED: Smart initialization prioritizing WebSocket
  useEffect(() => {
    console.log('🚀 SearchScreen mounted - WebSocket will connect automatically');
    
    // ✅ STRATEGY: Only trigger API as fallback, not proactively
    if (selectedFilter === 'trending') {
      // ✅ PATIENT APPROACH: Give WebSocket time to connect and provide data
      // Only fallback to API if WebSocket fails after a reasonable timeout
      const fallbackApiTimer = setTimeout(() => {
        console.log('📡 SearchScreen: Checking if API fallback is needed...');
        
        // Only fetch API data if we have no data from WebSocket after timeout
        if (trendingTokens.length === 0 && !lastWebSocketUpdate && !isWebSocketConnected) {
          console.log('📡 WebSocket timeout - fetching from API as fallback...');
          dispatch(fetchTrendingTokens({ source: 'api', forceUpdate: false }));
        } else {
          console.log('⚡ WebSocket data available - no API fallback needed');
        }
      }, 3000); // 3 second timeout for WebSocket
      
      return () => clearTimeout(fallbackApiTimer);
    }
    
    // ✅ NOTE: The useSearchWebSocket hook handles WebSocket connection immediately
    // with autoConnect=true, giving WebSocket full priority
  }, []); // Run only on mount

  // Initialize dropdown animations
  useEffect(() => {
    dropdownScale.setValue(0);
    dropdownOpacity.setValue(0);
    chevronRotation.setValue(0);
  }, [dropdownScale, dropdownOpacity, chevronRotation]);

  // Proactively fetch watchlist data when wallet is available (ensure no loops)
  useEffect(() => {
    if (userPublicKeyString && fetchedWatchlistForUserRef.current !== userPublicKeyString) {
      fetchedWatchlistForUserRef.current = userPublicKeyString;
      dispatch(fetchWatchlistWithTokenData(userPublicKeyString));
    }
  }, [userPublicKeyString, dispatch]);

  // ✅ OPTIMIZED: Fixed memory leaks in trending section animations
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
        // ✅ FIX: Properly stop animations and remove listeners
        pulseAnimation.stop();
        shimmerAnimation.stop();
        bgShimmerAnimation.stop();
        
        // ✅ FIX: Remove animation listeners to prevent memory leaks
        try {
          pulseAnim.removeAllListeners();
          shimmerAnim.removeAllListeners();
          bgShimmerAnim.removeAllListeners();
        } catch (error) {
          // Animation may have already been cleaned up
          console.warn('[SearchScreen] Animation cleanup warning:', error);
        }
      };
    }
  }, [searchQuery, trendingTokens.length, pulseAnim, shimmerAnim, bgShimmerAnim]);

  // ✅ FIXED: Only fetch API data when no WebSocket data exists
  useEffect(() => {
    // ✅ STRATEGY: Only fetch API data if we have no tokens AND no recent WebSocket update
    if (selectedFilter === 'trending' && 
        trendingTokens.length === 0 && 
        !trendingLoading && 
        !lastWebSocketUpdate && // Don't fetch if WebSocket already provided data
        !isWebSocketConnected) { // Don't fetch if WebSocket is connected (it will provide data)
      
      console.log('📡 No WebSocket data available - fetching from Birdeye API as fallback...');
      
      dispatch(fetchTrendingTokens({ source: 'api', forceUpdate: false }))
        .unwrap()
        .then(() => {
          console.log('✅ Birdeye API fallback data loaded');
        })
        .catch(apiError => {
          console.error('❌ Birdeye API fallback failed:', apiError);
          // Try cache as final fallback
          if (cacheValid) {
            console.log('📦 Using cached data as final fallback');
            dispatch(fetchTrendingTokens({ source: 'cache' }));
          }
        });
    }
    
    // ✅ NOTE: WebSocket connection happens immediately via useSearchWebSocket
    // This effect only provides fallback when WebSocket is unavailable
  }, [dispatch, selectedFilter, trendingTokens.length, trendingLoading, cacheValid, lastWebSocketUpdate, isWebSocketConnected]);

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

    // ✅ FIX: Enhanced cleanup for search timeout
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
        searchTimeoutRef.current = null; // ✅ Prevent dangling reference
      }
    };
  }, [isSearchingApi, searchQuery, dispatch]);

  const handleSearchChange = useCallback((text: string) => {
    dispatch(setSearchQuery(text));
  }, [dispatch]);

  const handleClearSearch = useCallback(() => {
    doLightHaptic();
    dispatch(clearSearch());
  }, [dispatch, doLightHaptic]);

  const handleTokenPress = useCallback((token: DisplayToken) => {
    doLightHaptic();
    console.log('Token pressed:', token.symbol);
    setSelectedToken(token);
    setShowTokenDetails(true);
  }, [doLightHaptic]);

  // ✅ FIX: Prevent timer leak in token details close
  const tokenDetailTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  const handleCloseTokenDetails = useCallback(() => {
    doLightHaptic();
    setShowTokenDetails(false);
    
    // Clear any existing timeout
    if (tokenDetailTimeoutRef.current) {
      clearTimeout(tokenDetailTimeoutRef.current);
    }
    
    // Clear selected token after animation completes
    tokenDetailTimeoutRef.current = setTimeout(() => {
      setSelectedToken(null);
      tokenDetailTimeoutRef.current = null;
    }, 300);
  }, [doLightHaptic]);

  // ✅ FIX: Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (tokenDetailTimeoutRef.current) {
        clearTimeout(tokenDetailTimeoutRef.current);
        tokenDetailTimeoutRef.current = null;
      }
    };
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

  // ✅ NEW: Pull-to-refresh handler that fetches fresh data from Birdeye API
  const handleRefresh = useCallback(async () => {
    console.log('🔄 Manual refresh triggered - fetching fresh data from Birdeye API...');
    
    try {
      setIsRefreshing(true);
      doLightHaptic();
      
      if (selectedFilter === 'trending') {
        // Force fetch fresh trending data from Birdeye API
        await dispatch(fetchTrendingTokens({ source: 'api', forceUpdate: true })).unwrap();
        console.log('✅ Manual refresh: Fresh trending data loaded from API');
      } else if (selectedFilter === 'watchlist') {
        // Refresh watchlist token data from Birdeye API
        await dispatch(refreshWatchlistTokenData()).unwrap();
        console.log('✅ Manual refresh: Fresh watchlist data loaded from Birdeye API');
      }
      
    } catch (error) {
      console.error('❌ Manual refresh failed:', error);
    } finally {
      setIsRefreshing(false);
    }
  }, [selectedFilter, dispatch, doLightHaptic]);

  // Direct swap execution for quick buy
  const handleQuickBuy = useCallback(async (token: DisplayToken) => {
    doLightHaptic();
    // If amount is 0, open drawer instead of attempting a swap
    if (quickBuyAmount === 0) {
      setShowQuickBuyDrawer(true);
      return;
    }

    if (!userPublicKey || !connected || !signTransaction) {
      console.error('[SearchScreen] Wallet not connected for quick buy');
      return;
    }

    // ✅ ADDITIONAL VALIDATION: Ensure wallet is fully ready
    if (typeof signTransaction !== 'function') {
      console.error('[SearchScreen] signTransaction is not a function');
      return;
    }

    console.log('[SearchScreen] ⚡ Starting quick buy:', token.symbol, 'for', quickBuyAmount, 'SOL');
    
    // Add this token to swapping set
    setSwappingTokens(prev => new Set(prev).add(token.address));

    // ✅ WALLET READINESS: Small delay to ensure wallet state is stable
    await new Promise(resolve => setTimeout(resolve, 100));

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
        
        // Show success toast notification
        showToast(
          `Successfully bought ${token.symbol} with ${quickBuyAmount} SOL`,
          false, // isError
          true   // isSuccess
        );
        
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
        
        // Show error toast notification
        showToast(
          `Failed to buy ${token.symbol}: ${swapResponse.error || 'Unknown error'}`,
          true,  // isError
          false  // isSuccess
        );
        
        setSwappingTokens(prev => {
          const newSet = new Set(prev);
          newSet.delete(token.address);
          return newSet;
        });
      }
    } catch (error) {
      console.error('[SearchScreen] ❌ Quick buy error:', error);
      
      // Show error toast notification
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      showToast(
        `Failed to buy ${token.symbol}: ${errorMessage}`,
        true,  // isError
        false  // isSuccess
      );
      
      setSwappingTokens(prev => {
        const newSet = new Set(prev);
        newSet.delete(token.address);
        return newSet;
      });
    }
  }, [userPublicKey, connected, signTransaction, quickBuyAmount, analytics, refreshAllData, doLightHaptic, showToast]);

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

  // ✅ FIXED: Helper function to determine when to show skeletons
  const shouldShowSkeletons = useCallback(() => {
    // Search loading conditions (check first to prioritize search)
    if (searchQuery.trim()) {
      return (
        searchLoading ||  // Only show during actual API loading
        (isSearchingApi && displayTokens.length === 0) // Only when API search is needed AND no results
      );
    }

    // Trending tokens loading conditions
    if (selectedFilter === 'trending') {
      // ✅ SIMPLIFIED: Only show loading when we have no data AND something is actively loading
      return (
        (trendingLoading && trendingTokens.length === 0) || // API is loading and we have no data
        (displayTokens.length === 0 && !lastWebSocketUpdate && !isWebSocketConnected) || // No data, no WebSocket, no recent updates
        fallbackInProgress
      );
    }

    // Watchlist loading conditions
    if (selectedFilter === 'watchlist') {
      return watchlistDataLoading && displayTokens.length === 0;
    }

    return false;
  }, [
    searchQuery,
    searchLoading,
    isSearchingApi,
    displayTokens.length,
    selectedFilter, 
    trendingLoading, 
    lastWebSocketUpdate, 
    isWebSocketConnected,
    trendingTokens.length, 
    fallbackInProgress,
    watchlistDataLoading
  ]);

  const renderEmptyState = () => {
    // Show skeletons during loading states
    if (shouldShowSkeletons()) {
      const skeletonCount = searchQuery.trim() ? 15 : 12; // More skeletons for search results
      return (
        <View style={styles.skeletonContainer}>
          {Array.from({ length: skeletonCount }, (_, index) => (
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
              doLightHaptic();
              // ✅ OPTIMIZED: Use unified WebSocket for retry
              console.log('🔄 Retrying trending data with unified approach');
              dispatch(fetchTrendingTokens({ source: 'api', forceUpdate: true }));
              if (!isWebSocketConnected) {
                forceReconnectWebSocket();
              }
            }}
          >
            <Text style={styles.retryButtonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    // Watchlist empty should take precedence over errors (e.g., no user or no tokens)
    if (selectedFilter === 'watchlist' && (isWatchlistEmpty || !userPublicKey)) {
      return (
        <View style={styles.emptyContainer}>
          <Icons.StarFilled width={48} height={48} color={COLORS.greyMid} />
          <Text style={styles.emptyStateTitle}>Your watchlist is empty</Text>
          <Text style={styles.emptyStateSubtitle}>
            Add tokens to your watchlist to track their performance
          </Text>
        </View>
      );
    }

    // Show watchlist data error only when user has a key and watchlist isn't empty
    if (selectedFilter === 'watchlist' && userPublicKey && !isWatchlistEmpty && watchlistDataError) {
      return (
        <View style={styles.emptyContainer}>
          <Icons.StarFilled width={48} height={48} color={COLORS.greyMid} />
          <Text style={styles.emptyStateTitle}>Failed to load watchlist</Text>
          <Text style={styles.emptyStateSubtitle}>{watchlistDataError}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => {
              doLightHaptic();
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
              doLightHaptic();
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
          <Icons.StarFilled width={48} height={48} color={COLORS.greyMid} />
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
          <Icons.StarFilled width={48} height={48} color={COLORS.greyMid} />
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
            onPress={() => { doLightHaptic(); forceReconnectWebSocket(); }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={[styles.statusText, { fontSize: 10 }]}>↻</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  // Filters row (Trending/Watchlist only)

  const openFilterDropdown = useCallback(() => {
    setShowFilterDropdown(true);
    dropdownScale.setValue(0);
    dropdownOpacity.setValue(0);
    chevronRotation.setValue(0);
    Animated.parallel([
      Animated.timing(dropdownScale, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.timing(dropdownOpacity, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.timing(chevronRotation, { toValue: 1, duration: 160, useNativeDriver: true }),
    ]).start();
  }, [dropdownScale, dropdownOpacity, chevronRotation]);

  const toggleFilterDropdown = useCallback(() => {
    doLightHaptic();
    if (showFilterDropdown) {
      Animated.parallel([
        Animated.timing(dropdownScale, { toValue: 0, duration: 140, useNativeDriver: true }),
        Animated.timing(dropdownOpacity, { toValue: 0, duration: 140, useNativeDriver: true }),
        Animated.timing(chevronRotation, { toValue: 0, duration: 140, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (finished) setShowFilterDropdown(false);
      });
    } else {
      openFilterDropdown();
    }
  }, [showFilterDropdown, dropdownScale, dropdownOpacity, chevronRotation, openFilterDropdown, doLightHaptic]);

  const closeFilterDropdown = useCallback(() => {
    Animated.parallel([
      Animated.timing(dropdownScale, { toValue: 0, duration: 140, useNativeDriver: true }),
      Animated.timing(dropdownOpacity, { toValue: 0, duration: 140, useNativeDriver: true }),
      Animated.timing(chevronRotation, { toValue: 0, duration: 140, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) setShowFilterDropdown(false);
    });
  }, [dropdownScale, dropdownOpacity, chevronRotation]);

  const handleFilterSelect = useCallback((filter: 'trending' | 'watchlist') => {
    doLightHaptic();
    // If user had an active search, clear it so dropdown results take over immediately
    if (searchQuery.trim()) {
      dispatch(clearSearch());
    }

    startTransition(() => {
      setSelectedFilter(filter);
    });
    
    // Close dropdown instantly for responsiveness
    closeFilterDropdown();
    
    // ✅ OPTIMIZED: Simplified filter switching with unified WebSocket
    // Use React's startTransition for immediate UI updates
    if (filter === 'trending') {
      console.log('🔄 Switching to trending with unified WebSocket');
      
      // Load API data if needed (no WebSocket management needed)
      if (trendingTokens.length === 0 || !lastWebSocketUpdate) {
        console.log('📡 Fetching fresh trending data from API...');
        dispatch(fetchTrendingTokens({ source: 'api', forceUpdate: false }));
      }
      
      // Unified WebSocket automatically handles trending subscription
      switchToTrending();
      
    } else if (filter === 'watchlist') {
      console.log('🔄 Switching to watchlist with unified WebSocket');
      
      // Load watchlist data if needed
      if (userPublicKeyString && !watchlistDataLoading && !watchlistDataStatus.hasData) {
        dispatch(fetchWatchlistWithTokenData(userPublicKeyString));
      }
      
      // Unified WebSocket automatically handles watchlist subscriptions
      switchToWatchlist();
    }
  }, [
    userPublicKeyString,
    dispatch,
    isWatchlistEmpty,
    switchToTrending,
    switchToWatchlist,
    closeFilterDropdown,
    searchQuery,
    watchlistDataLoading,
    watchlistDataStatus,
    doLightHaptic,
    trendingTokens.length,
    lastWebSocketUpdate,
  ]);


  const renderFilters = () => (
    <View style={styles.filtersRow}>
      <View style={styles.filterDropdownContainer}>
        <TouchableOpacity
          style={[styles.chip, styles.chipPrimary]}
          activeOpacity={0.8}
          delayPressIn={0}
          hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
          onPress={toggleFilterDropdown}>
          <View style={styles.chipContent}>
            {selectedFilter === 'trending' ? (
              <Icons.Trending width={14} height={14} color={COLORS.white} />
            ) : (
              <Icons.StarFilled width={14} height={14} color={COLORS.white} />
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
              onPress={() => { doLightHaptic(); closeFilterDropdown(); }}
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
                <Icons.Trending width={14} height={14} color={COLORS.white} />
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
                <Icons.StarFilled width={14} height={14} color={COLORS.white} />
                <Text style={styles.filterOptionText}>Watchlist</Text>
                {selectedFilter === 'watchlist' && (
                  <Icons.CheckCircle width={14} height={14} color={COLORS.neonGreen} />
                )}
              </TouchableOpacity>
            </Animated.View>
          </>
        )}
      </View>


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
            
            {/* SOL Column - matches action button area */}
            <TouchableOpacity 
              style={styles.headerSolColumn}
              onPress={() => { doLightHaptic(); setShowQuickBuyDrawer(true); }}
              activeOpacity={0.7}
            >
              <Icons.Lightning width={12} height={12} color={COLORS.brandPrimary} />
              <Text style={styles.headerSolText}>{quickBuyAmount} SOL</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Token List */}
        {displayTokens.length > 0 && !shouldShowSkeletons() ? (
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
              disableVirtualization={false}
              onScrollBeginDrag={() => {
                // Ensure dropdown is closed when user starts scrolling for fewer overlaps
                if (showFilterDropdown) closeFilterDropdown();
              }}
              // ✅ NEW: Pull-to-refresh functionality
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={handleRefresh}
                  tintColor={COLORS.brandPrimary}
                  title="Fetching latest data..."
                  titleColor={COLORS.greyMid}
                  progressBackgroundColor={COLORS.drawerBg}
                />
              }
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
        onClose={() => { doLightHaptic(); setShowQuickBuyDrawer(false); }}
      />
    </SafeAreaView>
  );
}

 