import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { View, Text } from 'react-native';
import { DriftMarket } from '@/shared/types/drift';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { getMarketIndexBySymbol } from '@/shared/config/markets';
import styles from './styles';
import COLORS from '@/assets/colors';

interface PriceInfoCardProps {
  selectedMarket: DriftMarket | null;
}

interface MarketData {
  markPrice: number;
  oraclePrice: number;
  openInterest: number;
  fundingRate: number;
  nextFundingTimestamp: number;
  volume24h: number;
}

const formatUsd = (value: number) => {
  if (isNaN(value) || value === 0) return '$0';

  if (value >= 1_000_000_000) {
    return `$${(value / 1_000_000_000).toFixed(2)}B`;
  }
  if (value >= 1_000_000) {
    return `$${(value / 1_000_000).toFixed(2)}M`;
  }
  if (value >= 1_000) {
    return `$${(value / 1_000).toFixed(2)}K`;
  }
  return `$${value.toFixed(2)}`;
};

const formatPrice = (value: number) => {
  if (isNaN(value) || value === 0) return '$0.00';
  return `$${value.toLocaleString(undefined, {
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
}) => {
  const shouldHighlight = valueColor === COLORS.successGreen || valueColor === COLORS.errorRed;
  
  return (
    <View style={[
      styles.infoRow,
      shouldHighlight && styles.infoRowHighlight
    ]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text 
        style={[
          styles.infoValue, 
          valueColor ? { color: valueColor } : {},
          shouldHighlight && { fontWeight: '700' } // Make profit/loss values bolder
        ]}
        numberOfLines={2}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
    </View>
  );
};

const FundingCountdownRow = ({
  fundingRate,
  countdown,
}: {
  fundingRate: number;
  countdown: string;
}) => {
  const fundingColor = fundingRate >= 0 ? COLORS.successGreen : COLORS.errorRed;
  
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>Funding / Countdown</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' }}>
        <Text 
          style={[
            styles.infoValue, 
            { color: fundingColor },
            { fontWeight: '700' }
          ]}
          numberOfLines={1}
        >
          {fundingRate.toFixed(4)}%
        </Text>
        <Text 
          style={[
            styles.infoValue,
            { 
              fontSize: 10, // Smaller font for countdown
              marginLeft: 4,
              color: COLORS.accessoryDarkColor,
              fontWeight: '500'
            }
          ]}
          numberOfLines={1}
        >
          {countdown}
        </Text>
      </View>
    </View>
  );
};

const PriceInfoCard: React.FC<PriceInfoCardProps> = ({
  selectedMarket,
}) => {
  const [countdown, setCountdown] = useState('');
  const [marketData, setMarketData] = useState<MarketData | null>(null);
  const lastDataRef = useRef<MarketData | null>(null);

  // Optimized data comparison function
  const isDataEqual = useCallback((data1: MarketData | null, data2: MarketData | null): boolean => {
    if (!data1 || !data2) return data1 === data2;
    
    return (
      Math.abs(data1.oraclePrice - data2.oraclePrice) < 0.0001 &&
      Math.abs(data1.markPrice - data2.markPrice) < 0.0001 &&
      Math.abs(data1.openInterest - data2.openInterest) < 1 &&
      Math.abs(data1.fundingRate - data2.fundingRate) < 0.00001 &&
      Math.abs(data1.nextFundingTimestamp - data2.nextFundingTimestamp) < 1000 &&
      Math.abs(data1.volume24h - data2.volume24h) < 1
    );
  }, []);

  // Memoized fetch function to prevent unnecessary recreations
  const fetchMarketDataFromSDK = useCallback(async () => {
    if (!selectedMarket) {
      if (marketData !== null) {
        setMarketData(null);
        lastDataRef.current = null;
      }
      return;
    }

    try {
      const driftService = unifiedDriftManager.getDriftService();
      if (!driftService) {
        return;
      }

      // Get market index from symbol
      const marketIndex = getMarketIndexBySymbol(selectedMarket.ticker_id);
      if (marketIndex === undefined) {
        return;
      }

      // Get market account from SDK
      const perpMarketAccount = driftService.getPerpMarketAccount(marketIndex);
      if (!perpMarketAccount) {
        return;
      }

      // Get oracle data from SDK
      const oracleInfo = driftService.getDriftClient().getOracleDataForPerpMarket(marketIndex);
      if (!oracleInfo?.price) {
        return;
      }

      // Extract data from SDK
      const oraclePrice = oracleInfo.price.toNumber() / 1e6; // Convert from price precision
      const markPrice = oraclePrice; // Mark price is typically very close to oracle price
      
      // Get funding rate from AMM (convert from BN to percentage)
      const fundingRateRaw = perpMarketAccount.amm.lastFundingRate?.toNumber() || 0;
      const fundingRate = (fundingRateRaw / 1e9) * 100; // Convert to percentage
      
      // Get open interest from AMM (base asset amount)
      const openInterestBaseAsset = perpMarketAccount.amm.baseAssetAmountWithAmm?.toNumber() || 0;
      const openInterest = Math.abs(openInterestBaseAsset / 1e9) * markPrice; // Convert to USD
      
      // Get 24h volume from existing market data
      const volume24h = parseFloat(selectedMarket.quote_volume) || 0;
      
      // Calculate next funding time (Drift funding happens every hour)
      const lastFundingTime = (perpMarketAccount.amm.lastFundingRateTs?.toNumber() || Date.now() / 1000) * 1000;
      const fundingPeriod = 3600000; // 1 hour in milliseconds
      const nextFundingTimestamp = lastFundingTime + fundingPeriod;

      const newMarketData: MarketData = {
        markPrice,
        oraclePrice,
        openInterest,
        fundingRate,
        nextFundingTimestamp,
        volume24h,
      };

      // Only update state if data has actually changed
      if (!isDataEqual(lastDataRef.current, newMarketData)) {
        setMarketData(newMarketData);
        lastDataRef.current = newMarketData;
        
        console.log('🎯 UPDATED SDK MARKET DATA:', {
          symbol: selectedMarket.ticker_id,
          marketIndex,
          '📊 Oracle Price': `${formatPrice(oraclePrice)} (from SDK)`,
          '📊 Open Interest': `${formatUsd(openInterest)} (from SDK AMM)`,
          '📊 Funding Rate': `${fundingRate.toFixed(4)}% (from SDK AMM)`,
        });
      }

    } catch (error) {
      console.error('❌ Error fetching market data from SDK:', error);
    }
  }, [selectedMarket, marketData, isDataEqual]);

  // Fetch market data from Drift SDK every 2 seconds (optimized for performance)
  useEffect(() => {
    // Initial fetch
    fetchMarketDataFromSDK();
    
    // Update data every 2 seconds (reduced from 1 second for better performance)
    const interval = setInterval(fetchMarketDataFromSDK, 2000);
    return () => clearInterval(interval);
  }, [fetchMarketDataFromSDK]);

  // Update countdown timer
  useEffect(() => {
    if (!marketData?.nextFundingTimestamp) {
      setCountdown('00:00:00');
      return;
    }

    const updateCountdown = () => {
      const now = new Date().getTime();
      const diff = marketData.nextFundingTimestamp - now;

      if (diff <= 0) {
        setCountdown('00:00:00');
        return;
      }

      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setCountdown(
        `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
      );
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [marketData?.nextFundingTimestamp]);

  if (!selectedMarket || !marketData) {
    return null;
  }

  return (
    <View style={styles.modalContent}>
      {/* Content */}
      <View style={styles.modalContentInner}>
        <InfoRow
          label="Oracle Price"
          value={formatPrice(marketData.oraclePrice)}
        />
        <InfoRow
          label="Open Interest"
          value={formatUsd(marketData.openInterest)}
        />
        <InfoRow
          label="24h Volume"
          value={formatUsd(marketData.volume24h)}
        />
        <FundingCountdownRow
          fundingRate={marketData.fundingRate}
          countdown={countdown}
        />
      </View>
    </View>
  );
};

export default PriceInfoCard; 