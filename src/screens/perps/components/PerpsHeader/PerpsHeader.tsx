import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import AppHeader from '@/core/shared-ui/AppHeader';
import COLORS from '@/assets/colors';
import TokenImage from '@/shared/components/TokenImage';
import { DriftMarket } from '@/shared/types/drift';
import { usePrefetchStatus } from '../../hooks/usePrefetchStatus';
import styles from './styles';

interface PerpsHeaderProps {
  selectedMarket: DriftMarket | null;
  tokenAddresses: Record<string, string>;
  currentPrice: number | null;
  currentPriceChange: number | null;
  onMarketPress: () => void;
  onPricePress: () => void;
}

const PerpsHeader: React.FC<PerpsHeaderProps> = ({
  selectedMarket,
  tokenAddresses,
  currentPrice,
  currentPriceChange,
  onMarketPress,
  onPricePress,
}) => {
  const { isPrefetching, isDataReady } = usePrefetchStatus();

  const renderHeaderLeftComponent = () => {
    if (!selectedMarket || isPrefetching) {
      return (
        <View style={styles.headerLeftContainer}>
          <ActivityIndicator color={COLORS.white} />
          {isPrefetching && (
            <Text style={{ color: COLORS.white, marginLeft: 8, fontSize: 12 }}>
              Loading markets...
            </Text>
          )}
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
        <View style={styles.headerBadge}>
          <Text style={styles.headerBadgeText}>101x</Text>
        </View>
        {/* Dropdown arrow to indicate it's clickable */}
        <View style={styles.dropdownArrow}>
          <Text style={styles.dropdownArrowText}>▼</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderHeaderRightComponent = () => {
    if (!selectedMarket) {
      return null;
    }

    // Use current price from chart if available, otherwise use market data
    const displayPrice = currentPrice ? currentPrice.toFixed(4) : parseFloat(selectedMarket.last_price).toFixed(3);

    // Use real-time percentage change if available, otherwise show neutral
    let changeText = '0.00%';
    let changeColor = COLORS.greyMid;

    if (currentPriceChange !== null) {
      // Real-time percentage change from WebSocket
      const isPositive = currentPriceChange >= 0;
      changeText = `${isPositive ? '+' : ''}${currentPriceChange.toFixed(2)}%`;
      changeColor = isPositive ? '#00C853' : '#FF1744'; // Green for positive, red for negative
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