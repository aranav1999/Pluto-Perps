import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  FlatList,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  runOnJS,
  interpolate,
  Extrapolate,
} from 'react-native-reanimated';
import { DriftMarket } from '@/shared/types/drift';
import TokenImage from '@/shared/components/TokenImage';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import styles from './styles';

interface MarketSelectModalProps {
  visible: boolean;
  onClose: () => void;
  markets: DriftMarket[];
  isLoadingMarkets: boolean;
  tokenAddresses: Record<string, string>;
  onSelectMarket: (market: DriftMarket) => void;
}

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const MODAL_HEIGHT = SCREEN_HEIGHT * 0.9;
const CLOSE_THRESHOLD = 150;
const VELOCITY_THRESHOLD = 800;

const formatUsd = (value: number | string) => {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return '$0';

  if (num >= 1_000_000_000) {
    return `$${(num / 1_000_000_000).toFixed(2)}B`;
  }
  if (num >= 1_000_000) {
    return `$${(num / 1_000_000).toFixed(2)}M`;
  }
  if (num >= 1_000) {
    return `$${(num / 1_000).toFixed(2)}K`;
  }
  return `$${num.toFixed(2)}`;
};

const formatPrice = (value: number | string) => {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return '$0.00';
  return `$${num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}`;
};

const MarketSelectModal: React.FC<MarketSelectModalProps> = ({
  visible,
  onClose,
  markets,
  isLoadingMarkets,
  tokenAddresses,
  onSelectMarket,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [pressedItem, setPressedItem] = useState<string | null>(null);
  
  // Animated values
  const translateY = useSharedValue(MODAL_HEIGHT);
  const scrollY = useSharedValue(0);
  const context = useSharedValue({ y: 0 });

  const filteredMarkets = useMemo(() => {
    let filtered = markets;
    if (searchQuery) {
      filtered = markets.filter((market) =>
        market.ticker_id.toLowerCase().includes(searchQuery.toLowerCase()),
      );
    }
    return filtered;
  }, [markets, searchQuery]);

  // Close modal function
  const closeModal = useCallback(() => {
    'worklet';
    translateY.value = withTiming(MODAL_HEIGHT, { duration: 300 }, () => {
      runOnJS(onClose)();
    });
  }, [onClose, translateY]);

  // Reset modal position
  const resetModal = useCallback(() => {
    'worklet';
    translateY.value = withSpring(0, {
      damping: 50,
      stiffness: 200,
    });
  }, [translateY]);

  // Pan gesture for dragging the modal
  const panGesture = Gesture.Pan()
    .onStart(() => {
      context.value = { y: translateY.value };
    })
    .onUpdate((event) => {
      // Only allow dragging if we're at the top of the list or dragging down
      const isAtTop = scrollY.value <= 0;
      const isDraggingDown = (event?.translationY ?? 0) > 0;
      
      if (isAtTop || isDraggingDown) {
        // Apply resistance when dragging up beyond bounds
        let newTranslateY = context.value.y + (event?.translationY ?? 0);
        
        if (newTranslateY < 0) {
          // Apply resistance when dragging up
          newTranslateY = newTranslateY * 0.3;
        }
        
        translateY.value = Math.max(newTranslateY, -50); // Limit upward drag
      }
    })
    .onEnd((event) => {
      const draggedDistance = event?.translationY ?? 0;
      const dragVelocity = event?.velocityY ?? 0;
      
      // Determine whether to close or reset based on distance and velocity
      const shouldClose = 
        draggedDistance > CLOSE_THRESHOLD || 
        dragVelocity > VELOCITY_THRESHOLD;
        
      if (shouldClose) {
        closeModal();
      } else {
        resetModal();
      }
    });

  // Handle backdrop press
  const handleBackdropPress = () => {
    closeModal();
  };

  // Handle market selection
  const handleSelectMarket = (market: DriftMarket) => {
    onSelectMarket(market);
    closeModal();
    setSearchQuery('');
  };

  // Handle scroll position updates
  const handleScroll = useCallback((event: any) => {
    'worklet';
    const offsetY = event?.nativeEvent?.contentOffset?.y ?? 0;
    scrollY.value = offsetY;
  }, [scrollY]);

  // Animated styles
  const modalAnimatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateY: translateY.value }],
    };
  });

  const backdropAnimatedStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      translateY.value,
      [0, MODAL_HEIGHT],
      [0.6, 0],
      Extrapolate.CLAMP
    );
    return {
      opacity,
    };
  });

  // Render market item
  const renderMarketItem = ({ item }: { item: DriftMarket }) => {
    const tokenAddress = tokenAddresses[item.base_currency] || '';
    const priceChangePercent = parseFloat(item.price_change_percent_24h || '0');
    const isPositive = priceChangePercent >= 0;
    const displaySymbol = item.base_currency.replace(/^(1M|1K|1000)/, '');
    
    const formatPriceChange = (change: number) => {
      const sign = change > 0 ? '+' : '';
      return `${sign}${change.toFixed(2)}%`;
    };

    const isPressed = pressedItem === item.ticker_id;

    return (
      <TouchableOpacity
        onPress={() => handleSelectMarket(item)}
        onPressIn={() => setPressedItem(item.ticker_id)}
        onPressOut={() => setPressedItem(null)}
        style={[styles.item, isPressed && styles.itemPressed]}
        activeOpacity={0.7}
      >
        <View style={styles.itemLeft}>
          <View style={styles.tokenImageContainer}>
            <TokenImage
              symbol={displaySymbol}
              size={32}
              tokenAddress={tokenAddress}
            />
          </View>
          <View style={styles.itemInfo}>
            <Text style={styles.itemSymbol}>{item.ticker_id}</Text>
            <Text style={styles.itemVolume}>
              Vol: {formatUsd(item.quote_volume)}
            </Text>
          </View>
        </View>
        <View style={styles.itemRight}>
          <Text style={styles.itemPrice}>
            {formatPrice(item.last_price)}
          </Text>
          <Text
            style={[
              styles.itemChange,
              isPositive ? styles.itemChangePositive : styles.itemChangeNegative,
            ]}
          >
            {item.price_change_percent_24h ? formatPriceChange(priceChangePercent) : 'N/A'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>
        {searchQuery ? 'No markets found' : 'No markets available'}
      </Text>
    </View>
  );

  const renderLoadingState = () => (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color={COLORS.brandPrimary} />
    </View>
  );

  // Show modal animation
  React.useEffect(() => {
    if (visible) {
      translateY.value = withSpring(0, {
        damping: 50,
        stiffness: 200,
      });
    } else {
      setSearchQuery('');
      setPressedItem(null);
      scrollY.value = 0;
      translateY.value = MODAL_HEIGHT;
    }
  }, [visible, translateY, scrollY]);

  if (!visible) return null;

  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={closeModal}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <Animated.View 
          style={[styles.overlay, backdropAnimatedStyle]}
        >
          <TouchableOpacity 
            style={{ flex: 1 }}
            activeOpacity={1} 
            onPress={handleBackdropPress}
          />
        </Animated.View>
        
        <GestureDetector gesture={panGesture}>
          <Animated.View style={[styles.container, modalAnimatedStyle]}>
            <View style={styles.draggableArea}>
              <View style={styles.handle} />
              <Text style={styles.title}>Select Market</Text>
            </View>
            
            <View style={styles.searchContainer}>
              <Icons.searchIcon height={18} width={18} color={COLORS.greyMid} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search markets..."
                placeholderTextColor={COLORS.greyMid}
                value={searchQuery}
                onChangeText={setSearchQuery}
                returnKeyType="search"
                autoCorrect={false}
                autoCapitalize="none"
              />
            </View>

            <View style={styles.contentContainer}>
              <View style={styles.headerRow}>
                <Text style={styles.headerText}>Market / 24h Vol.</Text>
                <View style={styles.headerRight}>
                  <Text style={styles.headerPriceText}>Price</Text>
                  <Text style={styles.headerText}>24h Change</Text>
                </View>
              </View>

              <View style={styles.listContainer}>
                {isLoadingMarkets ? (
                  renderLoadingState()
                ) : filteredMarkets.length === 0 ? (
                  renderEmptyState()
                ) : (
                  <FlatList
                    data={filteredMarkets}
                    renderItem={renderMarketItem}
                    keyExtractor={(item) => item.ticker_id}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{ paddingBottom: 20 }}
                    onScroll={handleScroll}
                    scrollEventThrottle={16}
                    bounces={true}
                  />
                )}
              </View>
            </View>
          </Animated.View>
        </GestureDetector>
      </View>
    </Modal>
  );
};

export default MarketSelectModal; 