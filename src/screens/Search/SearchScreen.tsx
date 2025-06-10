import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  SafeAreaView,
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
import { AppHeader } from '@/core/shared-ui';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import {
  fetchTrendingTokens,
  searchTokensApi,
  setSearchQuery,
  clearSearch,
  TrendingToken
} from '@/shared/state/searchTokens/reducer';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import TokenDetailsSheet from '@/core/shared-ui/TrendingTokenDetails/TokenDetailsSheet';

const { width } = Dimensions.get('window');

// Combined token type for rendering
type DisplayToken = TrendingToken | TokenInfo;

// Type guard to check if token is a trending token
const isTrendingToken = (token: DisplayToken): token is TrendingToken => {
  return 'rank' in token;
};

export default function SearchScreen() {
  const dispatch = useAppDispatch();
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
    hasSearched
  } = useAppSelector((state) => state.searchTokens);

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

  // Fetch trending tokens on component mount
  useEffect(() => {
    if (trendingTokens.length === 0) {
      console.log('🔍 Fetching trending tokens from Redux...');
      dispatch(fetchTrendingTokens());
    }
  }, [dispatch, trendingTokens.length]);

  // Handle API search when no local results are found
  useEffect(() => {
    if (isSearchingApi && searchQuery.trim()) {
      // Clear any existing timeout
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }

      // Debounce API search by 500ms
      searchTimeoutRef.current = setTimeout(() => {
        console.log('🔍 No local results found, searching API for:', searchQuery);
        dispatch(searchTokensApi(searchQuery));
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
      priceChange24h: token.priceChange24h
    };
  };

  // Token item component
  const TokenItem = React.memo(({ item, onPress }: { item: DisplayToken; onPress: (token: DisplayToken) => void }) => {
    const [imageLoaded, setImageLoaded] = useState(false);
    const [imageError, setImageError] = useState(false);
    const [isLoading, setIsLoading] = useState(true);

    // Reset states when item changes
    useEffect(() => {
      setImageLoaded(false);
      setImageError(false);
      setIsLoading(true);
    }, [item.logoURI]);

    // Get price change for display
    const priceChange = isTrendingToken(item) ? item.priceChange24h : item.priceChange24h;
    const price = isTrendingToken(item) ? item.price : item.price;

    const priceChangeColor =
      !priceChange ? COLORS.greyMid :
        priceChange >= 0 ? '#4CAF50' : COLORS.errorRed;

    const formattedPrice = price && price > 0
      ? (price < 0.01 ? price.toFixed(8) : price.toFixed(2))
      : 'N/A';

    const formattedPriceChange = priceChange
      ? `${priceChange >= 0 ? '+' : ''}${priceChange.toFixed(2)}%`
      : 'N/A';

    // Get rank display (medal or number) - only for trending tokens
    const getRankDisplay = (rank?: number) => {
      if (!rank) return null;

      switch (rank) {
        case 1:
          return <Text style={styles.medalEmoji}>🥇</Text>;
        case 2:
          return <Text style={styles.medalEmoji}>🥈</Text>;
        case 3:
          return <Text style={styles.medalEmoji}>🥉</Text>;
        default:
          return <Text style={styles.rankNumber}>{rank}</Text>;
      }
    };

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
    };

    const handleImageError = (error: any) => {
      console.warn(`Failed to load image for ${item.symbol}:`, error?.nativeEvent?.error || 'Unknown error');
      setImageError(true);
      setIsLoading(false);
    };

    const validImageUri = item.logoURI ? getValidImageUri(item.logoURI) : null;

    return (
      <TouchableOpacity
        style={styles.tokenItem}
        onPress={() => onPress(item)}
        activeOpacity={0.7}
      >
        {/* Rank Display - only for trending tokens */}
        {isTrendingToken(item) && (
          <View style={styles.rankContainer}>
            {getRankDisplay(item.rank)}
          </View>
        )}

        {/* Token Logo */}
        <View style={styles.tokenLogoContainer}>
          {validImageUri && !imageError ? (
            <>
              {isLoading && (
                <View style={[styles.tokenLogoPlaceholder, { position: 'absolute', zIndex: 1 }]}>
                  <ActivityIndicator size="small" color={COLORS.greyMid} />
                </View>
              )}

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
                style={[
                  styles.tokenLogo,
                  (!imageLoaded || isLoading) && { opacity: 0 }
                ]}
                onLoad={handleImageLoad}
                onError={handleImageError}
                onLoadStart={() => setIsLoading(true)}
                onLoadEnd={() => setIsLoading(false)}
                resizeMode="cover"
                {...(Platform.OS === 'android' && {
                  fadeDuration: 0,
                  progressiveRenderingEnabled: true,
                  borderRadius: 23,
                  timeout: 10000,
                })}
              />
            </>
          ) : (
            <View style={styles.tokenLogoPlaceholder}>
              <Text style={styles.tokenLogoText}>
                {item.symbol?.[0]?.toUpperCase() || '?'}
              </Text>
            </View>
          )}
        </View>

        {/* Token Info */}
        <View style={styles.tokenInfo}>
          <Text style={styles.tokenSymbol}>{item.symbol}</Text>
          <Text style={styles.tokenName} numberOfLines={1}>{item.name}</Text>
        </View>

        {/* Token Price Info */}
        {price && price > 0 && (
          <View style={styles.tokenPriceContainer}>
            <Text style={styles.tokenPrice}>${formattedPrice}</Text>
            <Text style={[styles.tokenPriceChange, { color: priceChangeColor }]}>
              {formattedPriceChange}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    );
  });

  TokenItem.displayName = 'TokenItem';

  const renderTokenItem = ({ item }: { item: DisplayToken }) => {
    return <TokenItem item={item} onPress={handleTokenPress} />;
  };

  const renderEmptyState = () => {
    if (trendingLoading) {
      return (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color={COLORS.brandPrimary} style={styles.loader} />
          <Text style={styles.loaderText}>Loading trending tokens...</Text>
        </View>
      );
    }

    if (searchLoading) {
      return (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color={COLORS.brandPrimary} style={styles.loader} />
          <Text style={styles.loaderText}>Searching tokens...</Text>
        </View>
      );
    }

    if (trendingError || searchError) {
      return (
        <View style={styles.emptyContainer}>
          <Icons.MagnifyingGlass width={48} height={48} color={COLORS.greyMid} />
          <Text style={styles.emptyStateTitle}>
            {trendingError ? 'Failed to load trending tokens' : 'Search failed'}
          </Text>
          <Text style={styles.emptyStateSubtitle}>
            {trendingError || searchError}
          </Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => {
              if (trendingError) {
                dispatch(fetchTrendingTokens());
              } else if (searchQuery.trim()) {
                dispatch(searchTokensApi(searchQuery));
              }
            }}
          >
            <Text style={styles.retryButtonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <Icons.MagnifyingGlass width={48} height={48} color={COLORS.greyMid} />
        <Text style={styles.emptyStateTitle}>
          {searchQuery.length > 0 ? 'No tokens found' : 'Search Solana Tokens'}
        </Text>
        <Text style={styles.emptyStateSubtitle}>
          {searchQuery.length > 0
            ? 'Try different keywords or check the spelling'
            : 'Find trending tokens and their market data'
          }
        </Text>
      </View>
    );
  };

  const renderSearchStatus = () => {
    if (!hasSearched || !searchQuery.trim()) return null;

    const localResults = filteredTokens.filter(token => !isSearchingApi);
    const hasLocalResults = localResults.length > 0 && !isSearchingApi;

    if (hasLocalResults) {
      return (
        <View style={styles.searchStatus}>
          <Text style={styles.searchStatusText}>
            Found {filteredTokens.length} trending token{filteredTokens.length === 1 ? '' : 's'}
          </Text>
        </View>
      );
    }

    if (isSearchingApi && searchLoading) {
      return (
        <View style={styles.searchStatus}>
          <ActivityIndicator size="small" color={COLORS.brandPrimary} style={{ marginRight: 8 }} />
          <Text style={styles.searchStatusText}>
            Searching all tokens...
          </Text>
        </View>
      );
    }

    if (isSearchingApi && !searchLoading && searchResults.length > 0) {
      return (
        <View style={styles.searchStatus}>
          <Text style={styles.searchStatusText}>
            Found {searchResults.length} token{searchResults.length === 1 ? '' : 's'} from search
          </Text>
        </View>
      );
    }

    return null;
  };

  return (
    <SafeAreaView style={styles.container}>
      <AppHeader title="Search Tokens" showBackButton={false} showDefaultRightIcons={false} />

      <Animated.View style={[styles.content, { opacity: fadeAnim }]}>
        {/* Search Input */}
        <View style={styles.searchContainer}>
          <View style={styles.searchInputContainer}>
            <Icons.MagnifyingGlass width={20} height={20} color={COLORS.greyMid} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search tokens by name or symbol..."
              placeholderTextColor={COLORS.greyMid}
              value={searchQuery}
              onChangeText={handleSearchChange}
              autoCorrect={false}
              autoCapitalize="none"
              keyboardAppearance="dark"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={handleClearSearch} style={styles.clearButton}>
                <Icons.cross width={18} height={18} color={COLORS.greyMid} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Search Status */}
        {renderSearchStatus()}

        {/* Trending Tokens Section Header */}
        {!searchQuery.trim() && !trendingLoading && !trendingError && trendingTokens.length > 0 && (
          <Animated.View
            style={[
              styles.trendingSection,
              {
                backgroundColor: bgShimmerAnim.interpolate({
                  inputRange: [0, 0.5, 1],
                  outputRange: [
                    'rgba(255, 107, 53, 0.05)',
                    'rgba(255, 107, 53, 0.08)',
                    'rgba(255, 107, 53, 0.05)'
                  ],
                }),
              }
            ]}
          >
            {/* Shimmer overlay */}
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
                    <Icons.RocketIcon width={24} height={24} color="#FF6B35" />
                  </Animated.View>
                  <Text style={styles.trendingTitle}>Trending Now</Text>
                </View>
                <Animated.View
                  style={[
                    styles.trendingBadge,
                    {
                      opacity: shimmerAnim.interpolate({
                        inputRange: [0, 0.5, 1],
                        outputRange: [0.7, 1, 0.7],
                      }),
                    }
                  ]}
                >
                  <View style={styles.badgeContent}>
                    <Icons.Target width={12} height={12} color={COLORS.white} />
                    <Text style={styles.trendingBadgeText}>Hot</Text>
                  </View>
                </Animated.View>
              </View>
              <Text style={styles.trendingSubtitle}>Top performing tokens in the last 24h</Text>
            </View>
          </Animated.View>
        )}

        {/* Token List */}
        {filteredTokens.length > 0 ? (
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
          />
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
  },
  searchContainer: {
    paddingVertical: 16,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontFamily: TYPOGRAPHY.fontFamily,
  },
  clearButton: {
    padding: 4,
    marginLeft: 8,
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
  // Token Item Styles
  tokenItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: width < 375 ? 10 : 12,
    paddingHorizontal: width < 375 ? 12 : 16,
    marginVertical: width < 375 ? 4 : 6,
    borderRadius: 12,
    backgroundColor: COLORS.lighterBackground,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  rankContainer: {
    width: width < 375 ? 26 : 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: width < 375 ? 6 : 8,
  },
  medalEmoji: {
    fontSize: width < 375 ? 18 : 20,
  },
  rankNumber: {
    fontSize: width < 375 ? TYPOGRAPHY.size.sm : TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.greyMid,
  },
  tokenLogoContainer: {
    width: width < 375 ? 40 : 46,
    height: width < 375 ? 40 : 46,
    borderRadius: width < 375 ? 20 : 23,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.darkerBackground,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  tokenLogo: {
    width: width < 375 ? 40 : 46,
    height: width < 375 ? 40 : 46,
    borderRadius: width < 375 ? 20 : 23,
  },
  tokenLogoPlaceholder: {
    width: width < 375 ? 40 : 46,
    height: width < 375 ? 40 : 46,
    borderRadius: width < 375 ? 20 : 23,
    backgroundColor: COLORS.darkerBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tokenLogoText: {
    fontSize: width < 375 ? TYPOGRAPHY.size.md : TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.greyMid,
  },
  tokenInfo: {
    marginLeft: width < 375 ? 12 : 16,
    flex: 1,
  },
  tokenSymbol: {
    fontSize: width < 375 ? TYPOGRAPHY.size.sm : TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
  },
  tokenName: {
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.greyMid,
    marginTop: 2,
  },
  tokenPriceContainer: {
    alignItems: 'flex-end',
    marginRight: width < 375 ? 6 : 8,
  },
  tokenPrice: {
    fontSize: width < 375 ? TYPOGRAPHY.size.sm : TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
  },
  tokenPriceChange: {
    fontSize: TYPOGRAPHY.size.xs,
    marginTop: 2,
  },
  searchStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  searchStatusText: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.greyMid,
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
    marginBottom: 16,
    paddingHorizontal: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 53, 0.2)',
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
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    transform: [{ skewX: '-15deg' }],
  },
  trendingContent: {
    padding: 16,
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
    marginRight: 10,
    padding: 2,
  },
  trendingTitle: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
  },
  trendingBadge: {
    backgroundColor: '#FF6B35',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    shadowColor: '#FF6B35',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 6,
  },
  badgeContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  trendingBadgeText: {
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  trendingSubtitle: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
}); 