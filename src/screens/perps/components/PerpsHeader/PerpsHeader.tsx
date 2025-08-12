import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import AppHeader from '@/core/shared-ui/AppHeader';
import COLORS from '@/assets/colors';
import TokenImage from '@/shared/components/TokenImage';
import Icons from '@/assets/svgs';
import { DriftMarket } from '@/shared/types/drift';
import styles from './styles';

interface PerpsHeaderProps {
  selectedMarket: DriftMarket | null;
  tokenAddresses: Record<string, string>;
  currentPrice: number | null;
  currentPriceChange: number | null;
  onMarketPress: () => void;
  onPricePress: () => void;
}

// US-style currency number formatting with up to 2 decimals
const formatUsdNumber = (value: number | string) => {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return '0';
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
};

const PerpsHeader: React.FC<PerpsHeaderProps> = ({
  selectedMarket,
  tokenAddresses,
  currentPrice,
  currentPriceChange,
  onMarketPress,
  onPricePress,
}) => {
  // Store the initial 24h percentage when market changes
  const initial24hPercentageRef = useRef<number>(0);

  // Update initial 24h percentage when market changes
  useEffect(() => {
    if (selectedMarket?.price_change_percent_24h) {
      initial24hPercentageRef.current = parseFloat(selectedMarket.price_change_percent_24h);
      console.log(`📊 Stored initial 24h percentage for ${selectedMarket.ticker_id}: ${initial24hPercentageRef.current}%`);
    }
  }, [selectedMarket?.ticker_id, selectedMarket?.price_change_percent_24h]);
  const renderHeaderLeftComponent = () => {
    // Only show loading if we don't have a selected market
    // Don't rely on isPrefetching since we have hardcoded markets
    if (!selectedMarket) {
      return (
        <View style={styles.headerLeftContainer}>
          <ActivityIndicator color={COLORS.white} />
          <Text style={{ color: COLORS.white, marginLeft: 8, fontSize: 12 }}>
            Loading markets...
          </Text>
        </View>
      );
    }
    const tokenAddress = tokenAddresses[selectedMarket.base_currency] || '';
    return (
      <TouchableOpacity
        onPress={onMarketPress}
        style={[styles.headerLeftContainer, styles.clickableContainer]}
        activeOpacity={0.7}
      >
        <TokenImage
          tokenAddress={tokenAddress}
          symbol={selectedMarket.base_currency}
          size={24}
          style={{ marginRight: 8 }}
        />
        <Text style={styles.headerTitle}>{selectedMarket.ticker_id}</Text>
        {/* Dropdown arrow to indicate it's clickable */}
        <View style={styles.dropdownArrow}>
          <Icons.ArrowDownIcon width={15} height={15} color={COLORS.white} />
        </View>
      </TouchableOpacity>
    );
  };

  const renderHeaderRightComponent = () => {
    if (!selectedMarket) {
      return null;
    }

    // Use current price from chart if available, otherwise use market data (US style, up to 2 decimals)
    const rawPrice = currentPrice !== null && currentPrice !== undefined
      ? currentPrice
      : parseFloat(selectedMarket.last_price);
    const displayPrice = formatUsdNumber(rawPrice);

    // Combine initial 24h percentage with real-time session change
    let changeText = '0.00%';
    let changeColor = COLORS.greyMid;

    if (currentPriceChange !== null) {
      // Combine 24h baseline with WebSocket session change
      // currentPriceChange is the session change from WebSocket
      // initial24hPercentageRef.current is the 24h change from API
      const combinedPercentage = initial24hPercentageRef.current + currentPriceChange;
      const isPositive = combinedPercentage >= 0;
      changeText = `${isPositive ? '+' : ''}${combinedPercentage.toFixed(2)}%`;
      changeColor = isPositive ? '#00C853' : '#FF1744';
    } else if (selectedMarket.price_change_percent_24h) {
      // Fall back to 24h percentage change from markets24h API when no WebSocket data
      const percentage24h = parseFloat(selectedMarket.price_change_percent_24h);
      const isPositive = percentage24h >= 0;
      changeText = `${isPositive ? '+' : ''}${percentage24h.toFixed(2)}%`;
      changeColor = isPositive ? '#00C853' : '#FF1744';
    }

    return (
      <TouchableOpacity onPress={onPricePress} activeOpacity={0.7}>
        <View style={styles.headerRightContainer}>
          <Text style={[styles.headerChange, { color: changeColor }]}>{changeText}</Text>
          <Text style={styles.headerPrice}>${displayPrice}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <AppHeader
      leftComponent={renderHeaderLeftComponent()}
      rightComponent={renderHeaderRightComponent()}
      showBackButton={true}
      showQrScanner={false}
      style={{ paddingTop: 20 }}
    />
  );
};

export default PerpsHeader; 