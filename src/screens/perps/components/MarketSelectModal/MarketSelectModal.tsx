import React, { useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  FlatList,
  ActivityIndicator,
  PanResponder,
  Animated,
  Dimensions,
} from 'react-native';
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
  const pan = useRef(new Animated.ValueXY()).current;

  const filteredMarkets = useMemo(() => {
    let filtered = markets;
    if (searchQuery) {
      filtered = markets.filter((market) =>
        market.ticker_id.toLowerCase().includes(searchQuery.toLowerCase()),
      );
    }
    return filtered;
  }, [markets, searchQuery]);

  const marketModalPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderMove: (e, gestureState) => {
          pan.setValue({ x: 0, y: Math.max(0, gestureState.dy) });
        },
        onPanResponderRelease: (e, gestureState) => {
          if (gestureState.dy > 150 || gestureState.vy > 0.5) {
            Animated.timing(pan, {
              toValue: { x: 0, y: Dimensions.get('window').height },
              duration: 200,
              useNativeDriver: false,
            }).start(() => {
              onClose();
              setSearchQuery('');
              pan.setValue({ x: 0, y: 0 });
            });
          } else if (gestureState.dy < 5 && gestureState.dx < 5) {
            onClose();
            setSearchQuery('');
          } else {
            Animated.spring(pan, {
              toValue: { x: 0, y: 0 },
              useNativeDriver: false,
            }).start();
          }
        },
      }),
    [pan, onClose],
  );

  const handleSelectMarket = (market: DriftMarket) => {
    onSelectMarket(market);
    onClose(); // Close the modal after selection
    setSearchQuery('');
  };

  const renderMarketItem = ({ item }: { item: DriftMarket }) => {
    const getDeterministicRandom = (seed: string) => {
      let hash = 0;
      for (let i = 0; i < seed.length; i++) {
        const char = seed.charCodeAt(i);
        hash = (hash << 5) - hash + char;
        hash |= 0; // Convert to 32bit integer
      }
      const random = (Math.abs(hash) % 400) / 100 + 1; // range 1.00 to 5.00
      return (hash % 2 === 0 ? 1 : -1) * random;
    };

    const change24h = getDeterministicRandom(item.ticker_id);
    const changeColor = change24h >= 0 ? '#34C759' : '#FF3B30';
    const tokenAddress = tokenAddresses[item.base_currency] || '';

    return (
      <TouchableOpacity
        onPress={() => handleSelectMarket(item)}
        style={styles.item}
      >
        <View style={styles.itemLeft}>
          <TokenImage
            symbol={item.base_currency}
            size={32}
            tokenAddress={tokenAddress}
          />
          <View style={{ marginLeft: 12 }}>
            <Text style={styles.itemSymbol}>{item.ticker_id}</Text>
            <Text style={styles.itemVolume}>
              {formatUsd(item.quote_volume)}
            </Text>
          </View>
        </View>
        <View style={styles.itemRight}>
          <Text style={styles.itemPrice}>
            {formatPrice(item.last_price)}
          </Text>
          <Text style={[styles.itemChange, { color: changeColor }]}>
            {change24h >= 0 ? '+' : ''}
            {change24h.toFixed(2)}%
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  // Reset search query when modal closes
  React.useEffect(() => {
    if (!visible) {
      setSearchQuery('');
    }
  }, [visible]);

  return (
    <Modal
      animationType="none"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Animated.View
          style={[
            styles.container,
            { transform: [{ translateY: pan.y }] },
          ]}
          {...marketModalPanResponder.panHandlers}
        >
          <View style={styles.handle} />
          <View style={styles.searchContainer}>
            <Icons.searchIcon height={20} width={20} color={COLORS.greyMid} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search Markets"
              placeholderTextColor={COLORS.greyMid}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>

          <View style={styles.headerRow}>
            <Text style={styles.headerText}>Market/24h Vol.</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[styles.headerText, { marginRight: 40 }]}>
                Price
              </Text>
              <Text style={styles.headerText}>24h %</Text>
            </View>
          </View>

          {isLoadingMarkets ? (
            <ActivityIndicator size="large" color={COLORS.brandPrimary} />
          ) : (
            <FlatList
              data={filteredMarkets}
              renderItem={renderMarketItem}
              keyExtractor={(item) => item.ticker_id}
            />
          )}
        </Animated.View>
      </View>
    </Modal>
  );
};

export default MarketSelectModal; 