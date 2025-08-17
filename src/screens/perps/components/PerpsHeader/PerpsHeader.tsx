import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Animated } from 'react-native';
import AppHeader from '@/core/shared-ui/AppHeader';
import COLORS from '@/assets/colors';
import TokenImage from '@/shared/components/TokenImage';
import Icons from '@/assets/svgs';
import { DriftMarket } from '@/shared/types/drift';
import styles from './styles';
import { FontAwesome } from '@expo/vector-icons';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { maxLeveragePrefetchService } from '@/shared/services/maxLeveragePrefetchService';

interface PerpsHeaderProps {
  selectedMarket: DriftMarket | null;
  tokenAddresses: Record<string, string>;
  currentPrice: number | null;
  currentPriceChange: number | null;
  isPriceInfoModalOpen?: boolean;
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
  isPriceInfoModalOpen = false,
  onMarketPress,
  onPricePress,
}) => {
  // Store the initial 24h percentage when market changes
  const initial24hPercentageRef = useRef<number>(0);
  const walletAddress = useAppSelector((state) => state.auth.address);
  const [maxLeverage, setMaxLeverage] = useState<number | null>(null);
  
  // Animation for chevron rotation
  const chevronRotationAnim = useRef(new Animated.Value(0)).current;

  // Animate chevron rotation when modal state changes
  useEffect(() => {
    Animated.timing(chevronRotationAnim, {
      toValue: isPriceInfoModalOpen ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [isPriceInfoModalOpen, chevronRotationAnim]);

  // Update initial 24h percentage when market changes
  useEffect(() => {
    if (selectedMarket?.price_change_percent_24h) {
      initial24hPercentageRef.current = parseFloat(selectedMarket.price_change_percent_24h);
      console.log(`📊 Stored initial 24h percentage for ${selectedMarket.ticker_id}: ${initial24hPercentageRef.current}%`);
    }
  }, [selectedMarket?.ticker_id, selectedMarket?.price_change_percent_24h]);

  // Fetch max leverage for selected market
  useEffect(() => {
    const run = async () => {
      try {
        if (walletAddress && selectedMarket?.contract_index !== undefined) {
          const val = await maxLeveragePrefetchService.getMaxLeverage(
            walletAddress,
            selectedMarket.contract_index,
          );
          setMaxLeverage(val);
        } else {
          setMaxLeverage(null);
        }
      } catch (e) {
        setMaxLeverage(null);
      }
    };
    run();
  }, [walletAddress, selectedMarket?.contract_index]);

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
        <View style={styles.headerTextBlock}>
          <View style={styles.titleRow}>
            <Text style={styles.headerTitle}>{selectedMarket.ticker_id}</Text>
            <View style={styles.dropdownArrow}>
              <FontAwesome name="chevron-down" size={12} color={COLORS.white} />
            </View>
          </View>
          {maxLeverage !== null && (
            <Text style={styles.leverageText}>{`${Math.round(maxLeverage)}x Leverage`}</Text>
          )}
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
    let isPositive = true;

    if (currentPriceChange !== null) {
      const combinedPercentage = initial24hPercentageRef.current + currentPriceChange;
      isPositive = combinedPercentage >= 0;
      changeText = `${isPositive ? '+' : ''}${combinedPercentage.toFixed(2)}%`;
      changeColor = isPositive ? '#00C853' : '#FF1744';
    } else if (selectedMarket.price_change_percent_24h) {
      const percentage24h = parseFloat(selectedMarket.price_change_percent_24h);
      isPositive = percentage24h >= 0;
      changeText = `${isPositive ? '+' : ''}${percentage24h.toFixed(2)}%`;
      changeColor = isPositive ? '#00C853' : '#FF1744';
    }

    return (
      <TouchableOpacity onPress={onPricePress} activeOpacity={0.7}>
        <View style={styles.headerRightContainer}>
          <View style={styles.priceRow}>
            <Text style={styles.headerPrice}>${displayPrice}</Text>
            <View style={styles.priceChevron}>
              <Animated.View
                style={{
                  transform: [{
                    rotate: chevronRotationAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0deg', '180deg'],
                    }),
                  }],
                }}
              >
                <FontAwesome 
                  name="chevron-down" 
                  size={10} 
                  color={COLORS.white} 
                />
              </Animated.View>
            </View>
          </View>
          <View style={styles.changeRow}>
            <FontAwesome name={isPositive ? 'caret-up' : 'caret-down'} size={12} color={changeColor} />
            <Text style={[styles.headerChange, { color: changeColor }]}>{changeText}</Text>
          </View>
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