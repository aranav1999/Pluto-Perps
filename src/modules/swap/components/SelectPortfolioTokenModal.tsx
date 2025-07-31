import React, { useState, useEffect, useRef, useCallback, memo } from 'react';
import {
  View,
  Text,
  Modal,
  TextInput,
  TouchableOpacity,
  FlatList,
  Image,
  ActivityIndicator,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Dimensions,
  Keyboard,
} from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { TokenInfo } from '@/modules/data-module';
import { usePortfolioTokenSearch } from '@/modules/data-module/hooks/usePortfolioTokenSearch';
import { Shimmer } from './SwapComponents';
import { styles } from './SelectTokenModalStyles';

const { height: screenHeight } = Dimensions.get('window');
const DRAG_THRESHOLD = 150; // Distance to drag before closing

// BirdeyeToken interface for portfolio tokens
interface BirdeyeToken {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI?: string;
  balance: string;
  balanceInUSD: number;
  priceInUSD: number;
  change24h?: number;
  change24hPercent?: number;
}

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
  portfolioToken,
  onSelect,
  isSelecting,
  disabledToken
}: {
  item: TokenInfo;
  portfolioToken?: BirdeyeToken;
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
      return price < 0.01 ? price.toFixed(5) : price.toFixed(2);
    } catch {
      return null;
    }
  }, [item?.price]);

  const tokenBalance = React.useMemo(() => {
    try {
      if (!portfolioToken) return null;
      const balance = Number(portfolioToken.balance);
      if (isNaN(balance) || balance <= 0) return null;
      return balance < 0.01 ? balance.toFixed(5) : balance.toFixed(3);
    } catch {
      return null;
    }
  }, [portfolioToken?.balance]);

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

  const logoInitial = React.useMemo(() => {
    try {
      return String(item?.symbol || '?').charAt(0).toUpperCase();
    } catch {
      return '?';
    }
  }, [item?.symbol]);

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
      <Animated.View style={[
        styles.tokenItemContent,
        isPressed && styles.tokenItemPressed,
        isDisabled && styles.tokenItemDisabled
      ]}>
        {item?.logoURI ? (
          <Image
            source={{ uri: item.logoURI }}
            style={styles.tokenLogo}
            resizeMode="contain"
          />
        ) : (
          <View style={styles.tokenLogo}>
            <Text style={styles.tokenLogoText}>
              {logoInitial}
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
                ${(Number(tokenPrice) * Number(tokenBalance)).toFixed(4)}
              </Text>
            )}
          </View>

          <View style={styles.tokenSecondRow}>
            <Text style={[
              styles.tokenName,
              isDisabled && { color: COLORS.errorRed + '60' }
            ]} numberOfLines={1} ellipsizeMode="tail">
              ${tokenPrice}{'   '}
              {priceChange && (
                <Text style={[
                  styles.tokenChange,
                  {
                    color: priceChange.positive ? COLORS.successGreen : COLORS.errorRed,
                    // marginLeft: 16
                  },
                  isDisabled && { opacity: 0.5 }
                ]}>
                  {priceChange.text}
                </Text>
              )}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {/* {tokenBalance && (
                <Text style={[
                  { fontSize: 12, color: COLORS.greyMid, fontWeight: '500' },
                  isDisabled && { color: COLORS.errorRed + '60' }
                ]}>
                  {tokenBalance}
                </Text>
              )} */}
              {priceChange && (
                <Text
                  style={[
                    styles.tokenChange,
                    {
                      // backgroundColor: priceChange.positive ? 'rgba(52, 199, 89, 0.2)' : 'rgba(255, 59, 48, 0.2)',
                      color: COLORS.greyMid
                    },
                    isDisabled && { opacity: 0.5 }
                  ]}
                >
                  {tokenBalance + " " + tokenSymbol}
                </Text>
              )}
            </View>
          </View>
        </View>

        {/* Disabled token indicator */}
        {isDisabled && (
          <View style={styles.disabledOverlay} />
        )}
      </Animated.View>
    </TouchableOpacity>
  );
});

interface SelectPortfolioTokenModalProps {
  /** Whether the modal is visible */
  visible: boolean;
  /** Callback fired when the modal is closed */
  onClose: () => void;
  /** Callback fired when a token is selected */
  onTokenSelected: (token: TokenInfo) => void;
  /** Portfolio tokens to search within */
  portfolioTokens: BirdeyeToken[];
  /** Token that should be disabled (already selected in other field) */
  disabledToken?: TokenInfo | null;
}

const SelectPortfolioTokenModal = memo(({
  visible,
  onClose,
  onTokenSelected,
  portfolioTokens = [],
  disabledToken
}: SelectPortfolioTokenModalProps) => {
  // Use the portfolio-based token search hook
  const {
    tokens,
    loading,
    error,
    searchQuery,
    setSearchQuery,
    loadMore,
    refresh,
    isRefreshing
  } = usePortfolioTokenSearch(portfolioTokens, '', 500);

  // State to track token selection in progress (prevent double-taps)
  const [selecting, setSelecting] = useState(false);

  // Local input state for immediate UI feedback
  const [inputValue, setInputValue] = useState('');

  // Proper drawer animation values like in SideDrawer
  const translateY = useRef(new Animated.Value(screenHeight)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const keyboardOffset = useRef(new Animated.Value(0)).current;

  // Keep track of component mounting state
  const isMounted = useRef(true);

  // Token selection timeout
  const selectionTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Track if modal has been opened before to manage initial state
  const hasBeenOpenedRef = useRef(false);

  // Keyboard event listeners to handle keyboard show/hide
  useEffect(() => {
    if (!visible) return;

    const keyboardWillShow = (e: any) => {
      const keyboardHeight = e.endCoordinates.height;
      Animated.timing(keyboardOffset, {
        toValue: -keyboardHeight / 2, // Move up by half keyboard height for better UX
        duration: e.duration || 250,
        useNativeDriver: true,
      }).start();
    };

    const keyboardWillHide = (e: any) => {
      Animated.timing(keyboardOffset, {
        toValue: 0,
        duration: e.duration || 250,
        useNativeDriver: true,
      }).start();
    };

    // Use appropriate events for iOS and Android
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showListener = Keyboard.addListener(showEvent, keyboardWillShow);
    const hideListener = Keyboard.addListener(hideEvent, keyboardWillHide);

    return () => {
      showListener?.remove();
      hideListener?.remove();
    };
  }, [visible, keyboardOffset]);

  // Proper modal animations like in SideDrawer
  useEffect(() => {
    if (visible) {
      // Reset animations to initial state
      translateY.setValue(screenHeight);
      backdropOpacity.setValue(0);
      dragY.setValue(0);
      keyboardOffset.setValue(0);

      // Animate the bottom sheet sliding up with backdrop
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          tension: 80,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      // Animate the bottom sheet sliding down with backdrop
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: screenHeight,
          tension: 100,
          friction: 10,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 250,
          useNativeDriver: true,
        }),
      ]).start(() => {
        dragY.setValue(0);
        keyboardOffset.setValue(0);
      });
    }
  }, [visible]);

  // Cleanup on unmount
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      if (selectionTimeoutRef.current) {
        clearTimeout(selectionTimeoutRef.current);
      }
    };
  }, []);

  // Reset states when modal visibility changes
  useEffect(() => {
    if (visible) {
      // Only refresh if this is the first time opening or if we need to
      if (!hasBeenOpenedRef.current) {
        hasBeenOpenedRef.current = true;
        refresh();
      }
    } else {
      // Clear search and reset selection states when modal closes
      setInputValue('');
      setSearchQuery('');
      setSelecting(false);

      if (selectionTimeoutRef.current) {
        clearTimeout(selectionTimeoutRef.current);
        selectionTimeoutRef.current = null;
      }
    }
  }, [visible, refresh, setSearchQuery]);

  /**
   * Handles search input changes
   */
  const handleSearchChange = useCallback((text: string) => {
    setInputValue(text);
    setSearchQuery(text);
  }, [setSearchQuery]);

  /**
   * Handles end of list reached to load more tokens
   */
  const handleEndReached = useCallback(() => {
    if (!loading && tokens.length > 0) {
      loadMore();
    }
  }, [loading, tokens.length, loadMore]);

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

    // Let the parent handle closing the modal to avoid race conditions
    // The parent will close this modal and open the next one in sequence
    selectionTimeoutRef.current = setTimeout(() => {
      if (isMounted.current) {
        setSelecting(false);
      }
    }, 100); // Just reset selecting state, don't close modal

  }, [selecting, onTokenSelected]);

  /**
   * Renders a single token item in the list
   */
  const renderItem = useCallback(({ item }: { item: TokenInfo }) => {
    const portfolioToken = portfolioTokens.find(pt => pt.address === item.address);

    return (
      <TokenItem
        item={item}
        portfolioToken={portfolioToken}
        onSelect={handleTokenSelection}
        isSelecting={selecting}
        disabledToken={disabledToken}
      />
    );
  }, [handleTokenSelection, selecting, portfolioTokens, disabledToken]);

  /**
   * Renders a loading indicator at the bottom when loading more tokens
   */
  const renderFooter = useCallback(() => {
    if (!loading && !isRefreshing) return null;

    return (
      <View style={styles.loadingFooter}>
        <ActivityIndicator size="small" color={COLORS.brandPrimary} />
      </View>
    );
  }, [loading, isRefreshing]);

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
          name={inputValue ? "search" : "wallet"}
          size={48}
          color={COLORS.greyMid}
        />
      </View>
      <Text style={styles.emptyText}>
        {inputValue ? `No tokens found for "${inputValue}"` : 'No portfolio tokens available'}
      </Text>
      <Text style={styles.emptySubtext}>
        {inputValue ? 'Try searching with a different term' : 'Add tokens to your portfolio to see them here'}
      </Text>
    </View>
  ), [inputValue]);

  // Proper gesture handling like in SideDrawer - only allow dragging down
  const onGestureEvent = (event: any) => {
    const { translationY } = event.nativeEvent;
    // Only allow downward dragging (positive values)
    if (translationY > 0) {
      dragY.setValue(translationY);
    }
  };

  const onHandlerStateChange = (event: any) => {
    if (event.nativeEvent.oldState === State.ACTIVE) {
      const { translationY, velocityY } = event.nativeEvent;

      // If dragged down enough or has sufficient velocity, close the drawer
      if (translationY > DRAG_THRESHOLD || velocityY > 1000) {
        handleCloseDrawer();
      } else {
        // Snap back to original position
        Animated.spring(dragY, {
          toValue: 0,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }).start();
      }
    }
  };

  const handleCloseDrawer = () => {
    // Animate the bottom sheet sliding down with backdrop
    Animated.parallel([
      Animated.spring(translateY, {
        toValue: screenHeight,
        tension: 100,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start((finished) => {
      if (finished) {
        dragY.setValue(0);
        onClose();
      }
    });
  };

  return (
    <Modal visible={visible} transparent animationType="none">
      {/* Backdrop */}
      <TouchableWithoutFeedback onPress={handleCloseDrawer}>
        <Animated.View
          style={[
            styles.modalOverlay,
            { opacity: backdropOpacity }
          ]}
        />
      </TouchableWithoutFeedback>

      <View style={styles.keyboardAvoidingView}>
        {/* Bottom Sheet Container with PanGestureHandler */}
        <PanGestureHandler
          onGestureEvent={onGestureEvent}
          onHandlerStateChange={onHandlerStateChange}
        >
          <Animated.View
            style={[
              styles.modalContainer,
              {
                transform: [
                  { translateY },
                  { translateY: dragY },
                  { translateY: keyboardOffset },
                ],
              }
            ]}
          >
            {/* Drawer Handle */}
            <View style={styles.drawerHandleContainer}>
              <View style={styles.drawerHandle} />
            </View>

            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Token</Text>
            </View>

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
                placeholder="Search your tokens..."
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
            {loading && tokens.length === 0 ? (
              renderSkeletonLoaders()
            ) : (
              <FlatList
                data={tokens}
                keyExtractor={keyExtractor}
                renderItem={renderItem}
                style={styles.flatListContainer}
                contentContainerStyle={[
                  styles.listContentContainer,
                  tokens.length === 0 && { justifyContent: 'center', flex: 1 }
                ]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                onEndReached={handleEndReached}
                onEndReachedThreshold={0.5}
                ListFooterComponent={renderFooter}
                refreshing={isRefreshing}
                onRefresh={refresh}
                ListEmptyComponent={ListEmptyComponent}
                removeClippedSubviews={true}
                maxToRenderPerBatch={15}
                updateCellsBatchingPeriod={50}
                initialNumToRender={15}
                windowSize={10}
              />
            )}
          </Animated.View>
        </PanGestureHandler>
      </View>
    </Modal>
  );
});

SelectPortfolioTokenModal.displayName = 'SelectPortfolioTokenModal';

export default SelectPortfolioTokenModal; 