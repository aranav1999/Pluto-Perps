import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Modal,
  FlatList,
  ActivityIndicator,
  Dimensions,
  PanResponder,
  Animated,
} from 'react-native';
import Slider from '@react-native-community/slider';
import AppHeader from '@/core/shared-ui/AppHeader';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import TokenImage from '@/shared/components/TokenImage';
import axios from 'axios';
import { DriftMarket } from '@/shared/types/drift';
import Icons from '@/assets/svgs';
import {
  searchTokens
} from '@/modules/data-module/services/tokenService';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';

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

const InfoRow = ({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={[styles.infoValue, valueColor ? { color: valueColor } : {}]}>
      {value}
    </Text>
  </View>
);

const PerpsScreen = () => {
  const [value, setValue] = React.useState(0);
  const [amount, setAmount] = React.useState('');
  const [isPriceModalVisible, setPriceModalVisible] = React.useState(false);
  const [isMarketModalVisible, setMarketModalVisible] = React.useState(false);
  const [markets, setMarkets] = useState<DriftMarket[]>([]);
  const [isLoadingMarkets, setIsLoadingMarkets] = useState(true);
  const [selectedMarket, setSelectedMarket] = useState<DriftMarket | null>(
    null,
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All Markets');
  const balance = 74.34; // This would typically come from a wallet state
  const [
    tokenAddresses,
    setTokenAddresses,
  ] = useState<Record<string, string>>({});
  const [countdown, setCountdown] = useState('');
  const pan = React.useRef(new Animated.ValueXY()).current;
  const panY = React.useRef(0);

  React.useEffect(() => {
    const listenerId = pan.y.addListener(({ value }) => {
      panY.current = value;
    });
    return () => {
      pan.y.removeListener(listenerId);
    };
  }, [pan.y]);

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
              setMarketModalVisible(false);
              setSearchQuery('');
              pan.setValue({ x: 0, y: 0 });
            });
          } else if (gestureState.dy < 5 && gestureState.dx < 5) {
            setMarketModalVisible(false);
            setSearchQuery('');
          } else {
            Animated.spring(pan, {
              toValue: { x: 0, y: 0 },
              useNativeDriver: false,
            }).start();
          }
        },
      }),
    [pan],
  );

  useEffect(() => {
    if (!selectedMarket || !isPriceModalVisible) return;

    const interval = setInterval(() => {
      if (!selectedMarket?.next_funding_rate_timestamp) {
        setCountdown('00:00:00');
        return;
      }
      const now = new Date().getTime();
      const nextFundingTime = parseInt(
        selectedMarket.next_funding_rate_timestamp,
        10,
      );
      const diff = nextFundingTime - now;

      if (diff <= 0) {
        setCountdown('00:00:00');
        clearInterval(interval);
        return;
      }

      const hours = Math.floor(
        (diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60),
      );
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setCountdown(
        `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
          2,
          '0',
        )}:${String(seconds).padStart(2, '0')}`,
      );
    }, 1000);

    return () => clearInterval(interval);
  }, [selectedMarket, isPriceModalVisible]);

  useEffect(() => {
    const fetchMarkets = async () => {
      try {
        setIsLoadingMarkets(true);
        const response = await axios.get<{ contracts: DriftMarket[] }>(
          'https://data.api.drift.trade/contracts',
        );
        const perpMarkets = response.data.contracts
          .filter((m) => m.product_type === 'PERP')
          .sort(
            (a, b) => parseFloat(b.quote_volume) - parseFloat(a.quote_volume),
          )
          .slice(0, 10);
        setMarkets(perpMarkets);

        const symbols = perpMarkets.map((m) => m.base_currency);
        const uniqueSymbols = [...new Set(symbols)];
        const addresses: Record<string, string> = {};
        for (const symbol of uniqueSymbols) {
          const results = await searchTokens({ keyword: symbol, limit: 1 });
          if (results.length > 0) {
            addresses[symbol] = results[0].address;
          }
        }
        setTokenAddresses(addresses);

        if (perpMarkets.length > 0) {
          const solPerp = perpMarkets.find((m) => m.ticker_id === 'SOL-PERP');
          setSelectedMarket(solPerp || perpMarkets[0]);
        }
      } catch (error) {
        console.error('Failed to fetch markets:', error);
      } finally {
        setIsLoadingMarkets(false);
      }
    };

    fetchMarkets();
  }, []);

  const filteredMarkets = useMemo(() => {
    let filtered = markets;
    if (searchQuery) {
      filtered = markets.filter((market) =>
        market.ticker_id.toLowerCase().includes(searchQuery.toLowerCase()),
      );
    }
    return filtered;
  }, [markets, searchQuery]);

  const onValueChange = (val: number) => {
    const roundedValue = Math.round(val);
    setValue(roundedValue);
    if (balance > 0) {
      const newAmount = (balance * (roundedValue / 100)).toFixed(2);
      setAmount(newAmount);
    }
  };

  const onAmountChange = (text: string) => {
    setAmount(text);
    const numericAmount = parseFloat(text);
    if (!isNaN(numericAmount) && balance > 0) {
      const percentage = (numericAmount / balance) * 100;
      setValue(Math.min(100, Math.max(0, percentage)));
    } else if (text === '') {
      setValue(0);
    }
  };

  const onMaxPress = () => {
    setValue(100);
    setAmount(balance.toFixed(2));
  };

  const handleSelectMarket = (market: DriftMarket) => {
    setSelectedMarket(market);
    setMarketModalVisible(false);
  };

  const renderHeaderLeftComponent = () => {
    if (!selectedMarket) {
      return (
        <View style={styles.headerLeftContainer}>
          <ActivityIndicator color={COLORS.white} />
        </View>
      );
    }
    const tokenAddress = tokenAddresses[selectedMarket.base_currency] || '';
    return (
      <TouchableOpacity
        onPress={() => setMarketModalVisible(true)}
        style={styles.headerLeftContainer}
      >
        <TokenImage
          tokenAddress={tokenAddress}
          symbol={selectedMarket.base_currency}
          size={24}
          style={{ marginRight: 8 }}
        />
        <Text style={styles.headerTitle}>{selectedMarket.ticker_id}</Text>
        <View style={styles.headerBadge}>
          <Text style={styles.headerBadgeText}>101x</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderHeaderRightComponent = () => {
    if (!selectedMarket) {
      return null;
    }
    const price = parseFloat(selectedMarket.last_price).toFixed(3);
    const change = '2.86%'; // Hardcoded for now.

    return (
      <TouchableOpacity onPress={() => setPriceModalVisible(true)}>
        <View style={styles.headerRightContainer}>
          <Text style={styles.headerPrice}>${price}</Text>
          <Text style={styles.headerChange}>{change}</Text>
        </View>
      </TouchableOpacity>
    );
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
        style={modalStyles.item}
      >
        <View style={modalStyles.itemLeft}>
          <TokenImage
            symbol={item.base_currency}
            size={32}
            tokenAddress={tokenAddress}
          />
          <View style={{ marginLeft: 12 }}>
            <Text style={modalStyles.itemSymbol}>{item.ticker_id}</Text>
            <Text style={modalStyles.itemVolume}>
              {formatUsd(item.quote_volume)}
            </Text>
          </View>
        </View>
        <View style={modalStyles.itemRight}>
          <Text style={modalStyles.itemPrice}>
            {formatPrice(item.last_price)}
          </Text>
          <Text style={[modalStyles.itemChange, { color: changeColor }]}>
            {change24h >= 0 ? '+' : ''}
            {change24h.toFixed(2)}%
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <AppHeader
        leftComponent={renderHeaderLeftComponent()}
        rightComponent={renderHeaderRightComponent()}
        showBackButton={true}
        showQrScanner={false}
        style={{ paddingTop: 20 }}
      />

      <Modal
        animationType="fade"
        transparent={true}
        visible={isPriceModalVisible}
        onRequestClose={() => setPriceModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPressOut={() => setPriceModalVisible(false)}
        >
          {selectedMarket && (
            <View style={styles.modalContent}>
              <InfoRow
                label="Mark / Oracle"
                value={`${formatPrice(
                  selectedMarket.last_price,
                )} / ${formatPrice(selectedMarket.index_price)}`}
              />
              <InfoRow
                label="Open Interest"
                value={formatUsd(
                  parseFloat(selectedMarket.open_interest) *
                    parseFloat(selectedMarket.last_price),
                )}
              />
              <InfoRow
                label="24h Volume"
                value={formatUsd(selectedMarket.quote_volume)}
              />
              <InfoRow
                label="Funding / Countdown"
                value={`${(
                  parseFloat(selectedMarket.funding_rate) * 100
                ).toFixed(4)}% ${countdown}`}
                valueColor={
                  parseFloat(selectedMarket.funding_rate) >= 0
                    ? '#34C759'
                    : '#FF3B30'
                }
              />
            </View>
          )}
        </TouchableOpacity>
      </Modal>

      <Modal
        animationType="none"
        transparent={true}
        visible={isMarketModalVisible}
        onRequestClose={() => setMarketModalVisible(false)}
      >
        <View style={modalStyles.overlay}>
          <Animated.View
            style={[
              modalStyles.container,
              { transform: [{ translateY: pan.y }] },
            ]}
            {...marketModalPanResponder.panHandlers}
          >
            <View style={modalStyles.handle} />
            <View style={modalStyles.searchContainer}>
              <Icons.searchIcon height={20} width={20} color={COLORS.greyMid} />
              <TextInput
                style={modalStyles.searchInput}
                placeholder="Search Markets"
                placeholderTextColor={COLORS.greyMid}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            <View style={modalStyles.headerRow}>
              <Text style={modalStyles.headerText}>Market/24h Vol.</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[modalStyles.headerText, { marginRight: 40 }]}>
                  Price
                </Text>
                <Text style={modalStyles.headerText}>24h %</Text>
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

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContainer}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.controlsContainer}>
            <View style={styles.inputContainer}>
              <Text style={styles.usdcText}>USDC</Text>
              <TextInput
                style={styles.input}
                placeholder="0.00"
                placeholderTextColor={COLORS.greyMid}
                keyboardType="numeric"
                autoFocus={true}
                value={amount}
                onChangeText={onAmountChange}
              />
            </View>

            <View style={styles.sliderContainer}>
              <Slider
                style={{ width: '100%', height: 40 }}
                minimumValue={0}
                maximumValue={100}
                step={1}
                minimumTrackTintColor={COLORS.brandPrimary}
                maximumTrackTintColor={COLORS.lightGrey}
                thumbTintColor={COLORS.brandPrimary}
                onValueChange={onValueChange}
                value={value}
              />
              <View style={styles.sliderLabels}>
                <Text style={styles.sliderLabel}>0%</Text>
                <Text style={styles.sliderLabel}>25%</Text>
                <Text style={styles.sliderLabel}>50%</Text>
                <Text style={styles.sliderLabel}>75%</Text>
                <Text style={styles.sliderLabel}>100%</Text>
              </View>
            </View>

            <View style={styles.balanceContainer}>
              <TouchableOpacity style={styles.maxButton} onPress={onMaxPress}>
                <Text style={styles.maxButtonText}>MAX</Text>
              </TouchableOpacity>
              <Text style={styles.balanceText}>Balance: 74.34</Text>
            </View>

            <View style={styles.actionButtonsContainer}>
              <TouchableOpacity style={[styles.actionButton, styles.longButton]}>
                <Text style={styles.actionButtonText}>Long</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionButton, styles.shortButton]}>
                <Text style={styles.actionButtonText}>Short</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  headerLeftContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    color: COLORS.white,
    marginRight: 8,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  headerBadge: {
    backgroundColor: COLORS.brandPurple,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  headerBadgeText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: TYPOGRAPHY.size.xs,
  },
  headerRightContainer: {
    alignItems: 'flex-end',
  },
  headerPrice: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  headerChange: {
    color: '#34C759', // Green for positive change
    fontSize: TYPOGRAPHY.size.sm,
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'flex-end',
  },
  controlsContainer: {
    padding: 20,
    marginBottom: 60,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 10,
    paddingHorizontal: 15,
  },
  usdcText: {
    color: COLORS.white,
    marginRight: 10,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
  },
  input: {
    color: COLORS.white,
    flex: 1,
    textAlign: 'right',
    height: 60,
    fontSize: TYPOGRAPHY.size.xxxl,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  sliderContainer: {
    marginBottom: 20,
  },
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sliderLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
  },
  balanceContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  maxButton: {
    backgroundColor: COLORS.lightGrey,
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
  },
  maxButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  balanceText: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.md,
  },
  actionButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  longButton: {
    backgroundColor: '#34C759', // Green for Long
    marginRight: 10,
  },
  shortButton: {
    backgroundColor: '#FF3B30', // Red for Short
    marginLeft: 10,
  },
  actionButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 110,
    paddingRight: 20,
  },
  modalContent: {
    backgroundColor: '#1C1C1E',
    borderRadius: 10,
    padding: 15,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    elevation: 5,
    width: Dimensions.get('window').width * 0.9,
  },
  infoRow: {
    width: '48%',
    marginBottom: 15,
  },
  infoLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
  },
  infoValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: 'bold',
  },
});

const modalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  container: {
    backgroundColor: '#131313',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    height: '85%',
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: COLORS.greyMid,
    borderRadius: 2,
    alignSelf: 'center',
  },
  draggableArea: {
    paddingVertical: 20,
    width: '100%',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
    borderRadius: 8,
    paddingHorizontal: 12,
    marginBottom: 20,
  },
  searchInput: {
    flex: 1,
    height: 44,
    color: COLORS.white,
    marginLeft: 8,
    fontSize: TYPOGRAPHY.size.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lighterBackground,
  },
  headerText: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
  },
  title: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xl,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  item: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#1E1E1E',
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemRight: {
    alignItems: 'flex-end',
  },
  itemSymbol: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: 'bold',
  },
  itemVolume: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    marginTop: 2,
  },
  itemPrice: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: 'bold',
  },
  itemChange: {
    fontSize: TYPOGRAPHY.size.sm,
    marginTop: 2,
  },
  itemText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    textAlign: 'center',
  },
});

export default PerpsScreen; 