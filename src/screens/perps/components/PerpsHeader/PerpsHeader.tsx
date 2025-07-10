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
  onMarketPress: () => void;
  onPricePress: () => void;
}

const PerpsHeader: React.FC<PerpsHeaderProps> = ({
  selectedMarket,
  tokenAddresses,
  currentPrice,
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
    // Use current price from chart if available, otherwise use market data
    const displayPrice = currentPrice ? currentPrice.toFixed(4) : parseFloat(selectedMarket.last_price).toFixed(3);
    const change = '2.86%'; // Hardcoded for now.

    return (
      <TouchableOpacity onPress={onPricePress}>
        <View style={styles.headerRightContainer}>
          <Text style={styles.headerPrice}>${displayPrice}</Text>
          <Text style={styles.headerChange}>{change}</Text>
          {currentPrice && (
            <View style={styles.liveIndicator}>
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          )}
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