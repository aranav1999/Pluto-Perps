import React, { useState, useEffect, useRef, useCallback, memo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Image,
  ActivityIndicator,
} from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { SvgUri } from 'react-native-svg';
import { BaseDrawer } from '@/shared/components/drawers';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { TokenInfo } from '@/modules/data-module';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useSearchWebSocket } from '@/shared/hooks/useUnifiedWebSocket';
import { 
  setSearchQuery, 
  clearSearch, 
  searchTokensApi, 
  searchTokensJupiterUltraApi,
  fetchTrendingTokens 
} from '@/shared/state/searchTokens/reducer';
import { Shimmer, formatDisplayNumber } from './SwapComponents';
import { formatPriceWithSubscript } from '@/shared/utils/priceFormatting';
import { styles } from './SelectTokenModalStyles';

// Memoized Token item skeleton for loading states
const TokenItemSkeleton = memo(() => (
  <View style={styles.tokenSkeleton}>
    <Shimmer width={48} height={48} borderRadius={24} />
    <View style={{ marginLeft: 16, flex: 1 }}>
      <Shimmer width={120} height={20} borderRadius={6} style={{ marginBottom: 8 }} />
      <Shimmer width={180} height={16} borderRadius={4} />
    </View>
  </View>
));

// Enhanced Token Item Component with modern design
const TokenItem = memo(({
  item,
  onSelect,
  isSelecting,
  disabledToken
}: {
  item: TokenInfo;
  onSelect: (token: TokenInfo) => void;
  isSelecting: boolean;
  disabledToken?: TokenInfo | null;
}) => {
  const [isPressed, setIsPressed] = useState(false);

  // Ensure all variables are strings before rendering
  const tokenSymbol = React.useMemo(() => {
    try {
      return String(item?.symbol || 'Unknown');
    } catch {
      return 'Unknown';
    }
  }, [item?.symbol]);

  const tokenName = React.useMemo(() => {
    try {
      return String(item?.name || 'Unknown Token');
    } catch {
      return 'Unknown Token';
    }
  }, [item?.name]);

  const tokenPrice = React.useMemo(() => {
    try {
      const price = Number(item?.price);
      if (isNaN(price) || price <= 0) return null;
      return formatPriceWithSubscript(price);
    } catch {
      return null;
    }
  }, [item?.price]);

  const priceChange = React.useMemo(() => {
    try {
      const change = Number(item?.priceChange24h);
      if (isNaN(change)) return null;
      return {
        text: `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`,
        positive: change >= 0
      };
    } catch {
      return null;
    }
  }, [item?.priceChange24h]);


  const isDisabled = disabledToken?.address === item.address;

  return (
    <TouchableOpacity
      style={styles.tokenItem}
      onPress={() => onSelect(item)}
      onPressIn={() => setIsPressed(true)}
      onPressOut={() => setIsPressed(false)}
      activeOpacity={0.6}
      disabled={isSelecting || isDisabled}
    >
      <View style={[
        styles.tokenItemContent,
        isPressed && styles.tokenItemPressed,
        isDisabled && styles.tokenItemDisabled
      ]}>
        {item?.logoURI ? (
          item.logoURI.toLowerCase().endsWith('.svg') ? (
            <SvgUri
              uri={item.logoURI}
              width={48}
              height={48}
              style={styles.tokenLogo}
              onLoad={() => console.log(`✅ SVG ${tokenName}: ${item.logoURI}`)}
              onError={(error) => console.log(`❌ SVG ${tokenName} FAILED:`, item.logoURI, error)}
            />
          ) : (
            <Image
              source={{ uri: item.logoURI }}
              style={styles.tokenLogo}
              resizeMode="contain"
              onLoad={() => console.log(`✅ ${tokenName}: ${item.logoURI}`)}
              onError={(error) => console.log(`❌ ${tokenName} IMAGE FAILED:`, item.logoURI, error.nativeEvent)}
            />
          )
        ) : (
          <View style={styles.tokenLogo}>
            <Text style={styles.tokenLogoText}>
              {tokenSymbol.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}

        <View style={styles.tokenTextContainer}>
          <View style={styles.tokenMainRow}>
            <Text style={[
              styles.tokenSymbol,
              isDisabled && { color: COLORS.errorRed + '80' }
            ]} numberOfLines={1} ellipsizeMode="tail">
              {tokenSymbol}
            </Text>
            {tokenPrice && (
              <Text style={[
                styles.tokenPrice,
                isDisabled && { color: COLORS.errorRed + '60' }
              ]}>
                {tokenPrice}
              </Text>
            )}
          </View>

          <View style={styles.tokenSecondRow}>
            <Text style={[
              styles.tokenName,
              isDisabled && { color: COLORS.errorRed + '60' }
            ]} numberOfLines={1} ellipsizeMode="tail">
              {tokenName}
            </Text>
            {priceChange && (
              <Text
                style={[
                  styles.tokenChange,
                  {
                    backgroundColor: priceChange.positive ? 'rgba(52, 199, 89, 0.2)' : 'rgba(255, 59, 48, 0.2)',
                    color: priceChange.positive ? '#34C759' : '#FF3B30'
                  },
                  isDisabled && { opacity: 0.5 }
                ]}
              >
                {priceChange.text}
              </Text>
            )}
          </View>
        </View>

        {/* Disabled token indicator */}
        {isDisabled && (
          <View style={styles.disabledOverlay} />
        )}
      </View>
    </TouchableOpacity>
  );
});

interface SelectTokenModalProps {
  /** Whether the modal is visible */
  visible: boolean;
  /** Callback fired when the modal is closed */
  onClose: () => void;
  /** Callback fired when a token is selected */
  onTokenSelected: (token: TokenInfo) => void;
  /** Token that should be disabled (already selected in other field) */
  disabledToken?: TokenInfo | null;
}

const SelectTokenModal = memo(({
  visible,
  onClose,
  onTokenSelected,
  disabledToken
}: SelectTokenModalProps) => {
  const dispatch = useAppDispatch();

  // Get tokens from Redux state (same as SearchScreen)
  const {
    filteredTokens,
    searchLoading,
    searchError,
    searchQuery,
    isSearchingApi,
    hasSearched,
    webSocketStatus,
    isUsingWebSocket
  } = useAppSelector((state) => state.searchTokens);

  // Use the same ICM stream as SearchScreen
  const {
    isConnected: isWebSocketConnected,
    connectionStatus,
    forceReconnect
  } = useSearchWebSocket({
    selectedFilter: 'trending', // Default to trending for token selection
    watchlistTokens: [], // No watchlist needed for token selection
    autoConnect: visible, // Only connect when modal is visible
  });

  // State to track token selection in progress (prevent double-taps)
  const [selecting, setSelecting] = useState(false);

  // Local input state for immediate UI feedback
  const [inputValue, setInputValue] = useState('');

  // Token selection timeout
  const selectionTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Search timeout for API fallback
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Track if modal has been opened before to manage initial state
  const hasBeenOpenedRef = useRef(false);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (selectionTimeoutRef.current) {
        clearTimeout(selectionTimeoutRef.current);
      }
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, []);

  // Reset states when modal visibility changes
  useEffect(() => {
    if (visible) {
      // Initialize trending data if needed (same as SearchScreen)
      if (!hasBeenOpenedRef.current) {
        hasBeenOpenedRef.current = true;
        
        // Fetch trending tokens if none exist and WebSocket isn't providing data
        if (filteredTokens.length === 0 && !isWebSocketConnected) {
          dispatch(fetchTrendingTokens({ source: 'api', forceUpdate: false }));
        }
      }
    } else {
      // Clear search and reset selection states when modal closes
      setInputValue('');
      dispatch(clearSearch());
      setSelecting(false);

      if (selectionTimeoutRef.current) {
        clearTimeout(selectionTimeoutRef.current);
        selectionTimeoutRef.current = null;
      }
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
        searchTimeoutRef.current = null;
      }
    }
  }, [visible, dispatch, filteredTokens.length, isWebSocketConnected]);

  // Handle API search when no local results are found (same as SearchScreen)
  useEffect(() => {
    if (isSearchingApi && searchQuery.trim()) {
      // Clear any existing timeout
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }

      // Debounce API search by 500ms
      searchTimeoutRef.current = setTimeout(async () => {
        console.log('🔍 SelectTokenModal: No local results found, searching Birdeye API for:', searchQuery);

        // First try the regular Birdeye API search
        const birdeyeSearchAction = await dispatch(searchTokensApi(searchQuery));

        // If Birdeye search returns empty results, try Jupiter Ultra as fallback
        if (searchTokensApi.fulfilled.match(birdeyeSearchAction) && birdeyeSearchAction.payload.length === 0) {
          console.log('🔍 SelectTokenModal: Birdeye API returned empty results, trying Jupiter Ultra as fallback for:', searchQuery);
          dispatch(searchTokensJupiterUltraApi(searchQuery));
        }
      }, 500);
    }

    // Cleanup for search timeout
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
        searchTimeoutRef.current = null;
      }
    };
  }, [isSearchingApi, searchQuery, dispatch]);

  /**
   * Handles search input changes
   */
  const handleSearchChange = useCallback((text: string) => {
    setInputValue(text);
    dispatch(setSearchQuery(text));
  }, [dispatch]);

  /**
   * Handle refresh (fetch fresh data from API)
   */
  const handleRefresh = useCallback(() => {
    console.log('🔄 SelectTokenModal: Manual refresh triggered');
    dispatch(fetchTrendingTokens({ source: 'api', forceUpdate: true }));
  }, [dispatch]);

  /**
   * Enhanced token selection handler with smooth flow
   */
  const handleTokenSelection = useCallback((token: TokenInfo) => {
    if (selecting) return;

    // Briefly set selecting to prevent double-taps
    setSelecting(true);

    // Clear any existing timeouts
    if (selectionTimeoutRef.current) {
      clearTimeout(selectionTimeoutRef.current);
    }

    // Immediately notify parent of selection
    onTokenSelected(token);

    // Close modal smoothly after a brief moment to allow for visual feedback
    selectionTimeoutRef.current = setTimeout(() => {
      setSelecting(false);
      onClose();
    }, 150); // Much shorter delay for better UX

  }, [selecting, onTokenSelected, onClose]);

  /**
   * Renders a single token item in the list
   */
  const renderItem = useCallback(({ item }: { item: TokenInfo }) => (
    <TokenItem
      item={item}
      onSelect={handleTokenSelection}
      isSelecting={selecting}
      disabledToken={disabledToken}
    />
  ), [handleTokenSelection, selecting, disabledToken]);

  /**
   * Renders a loading indicator at the bottom when loading more tokens
   */
  const renderFooter = useCallback(() => {
    if (!searchLoading) return null;

    return (
      <View style={styles.loadingFooter}>
        <ActivityIndicator size="small" color={COLORS.brandPrimary} />
      </View>
    );
  }, [searchLoading]);

  /**
   * Render popular tokens section
   */
  const renderPopularTokensHeader = useCallback(() => {
    if (inputValue.trim() !== '' || filteredTokens.length === 0) return null;

    return (
      <View style={styles.favoriteHeader}>
        <FontAwesome5 name="fire" size={14} color={COLORS.brandPrimary} />
        <Text style={styles.favoriteHeaderText}>Popular Tokens</Text>
      </View>
    );
  }, [inputValue, filteredTokens.length]);

  /**
   * Render skeleton loaders when initially loading
   */
  const renderSkeletonLoaders = useCallback(() => (
    <View style={styles.flatListContainer}>
      {Array.from({ length: 8 }).map((_, index) => (
        <TokenItemSkeleton key={`skeleton-${index}`} />
      ))}
    </View>
  ), []);

  /**
   * Memoized key extractor
   */
  const keyExtractor = useCallback((item: TokenInfo) => item.address, []);

  /**
   * Enhanced empty component
   */
  const ListEmptyComponent = useCallback(() => (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIcon}>
        <FontAwesome5
          name={searchError ? "exclamation-triangle" : inputValue ? "search" : "coins"}
          size={48}
          color={COLORS.greyMid}
        />
      </View>
      <Text style={styles.emptyText}>
        {searchError ? `Unable to load tokens` :
          inputValue ? `No tokens found for "${inputValue}"` :
            'No tokens available'}
      </Text>
      <Text style={styles.emptySubtext}>
        {searchError ? 'Please check your connection and try again' :
          inputValue ? 'Try searching with a different term' :
            'Pull down to refresh or try again later'}
      </Text>
      {searchError && (
        <TouchableOpacity
          style={{
            marginTop: 20,
            paddingHorizontal: 24,
            paddingVertical: 12,
            backgroundColor: COLORS.brandPrimary,
            borderRadius: 12,
          }}
          onPress={handleRefresh}
        >
          <Text style={{ color: COLORS.white, fontWeight: '600' }}>Try Again</Text>
        </TouchableOpacity>
      )}
    </View>
  ), [searchError, inputValue, handleRefresh]);



  // Filter out the token already selected on the other side
  const availableTokens = React.useMemo(() => {
    if (!disabledToken) return filteredTokens;
    return filteredTokens.filter((t: TokenInfo) => t.address !== disabledToken.address);
  }, [filteredTokens, disabledToken?.address]);

  return (
    <BaseDrawer
      visible={visible}
      onClose={onClose}
      title="Select Token"
      allowDragToClose={true}
      allowBackdropClose={true}
      avoidKeyboard={true}
    >
      {/* Search */}
      <View style={styles.searchContainer}>
        <FontAwesome5
          name="search"
          size={16}
          color={COLORS.greyMid}
          style={styles.searchIcon}
        />
        <TextInput
          style={styles.searchInput}
          placeholder="Search tokens..."
          placeholderTextColor={COLORS.greyMid}
          value={inputValue}
          onChangeText={handleSearchChange}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!selecting}
          keyboardAppearance="dark"
        />
        {inputValue.length > 0 && (
          <TouchableOpacity
            style={styles.clearButton}
            onPress={() => handleSearchChange('')}
            disabled={selecting}
            activeOpacity={0.7}
          >
            <Ionicons name="close" size={14} color={COLORS.greyMid} />
          </TouchableOpacity>
        )}
      </View>

      {/* Token List */}
      {searchLoading && availableTokens.length === 0 ? (
        renderSkeletonLoaders()
      ) : (
        <FlatList
          data={availableTokens}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          style={styles.flatListContainer}
          contentContainerStyle={[
            styles.listContentContainer,
            availableTokens.length === 0 && { justifyContent: 'center', flex: 1 }
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={renderPopularTokensHeader}
          ListFooterComponent={renderFooter}
          refreshing={searchLoading}
          onRefresh={handleRefresh}
          ListEmptyComponent={ListEmptyComponent}
          removeClippedSubviews={true}
          maxToRenderPerBatch={15}
          updateCellsBatchingPeriod={50}
          initialNumToRender={15}
          windowSize={10}
        />
      )}
    </BaseDrawer>
  );
});

SelectTokenModal.displayName = 'SelectTokenModal';

export default SelectTokenModal; 