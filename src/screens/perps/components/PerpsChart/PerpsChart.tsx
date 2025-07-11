import React, { useRef, useCallback } from 'react';
import { View, ScrollView, Dimensions } from 'react-native';
import TradingViewChart from '@/screens/perps/components/TradingViewChart';
import ChartSkeleton from '@/shared/components/ChartSkeleton';
import { DriftMarket } from '@/shared/types/drift';
import styles from './styles';

interface PerpsChartProps {
  selectedMarket: DriftMarket | null;
  chartTimeframe: string;
  onPriceChange: (price: number, priceChangePercent?: number) => void;
  onVolumeChange: (volume: number) => void;
  onReady: () => void;
}

const PerpsChart: React.FC<PerpsChartProps> = React.memo(({
  selectedMarket,
  chartTimeframe,
  onPriceChange,
  onVolumeChange,
  onReady,
}) => {
  const scrollRef = useRef<ScrollView>(null);

  // Handle chart touch events to prevent parent scroll
  const handleChartTouchStart = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.setNativeProps({ scrollEnabled: false });
    }
  }, []);

  const handleChartTouchEnd = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.setNativeProps({ scrollEnabled: true });
    }
  }, []);

  return (
    <View style={styles.chartSection}>
      <View
        style={styles.chartContainer}
        onTouchStart={handleChartTouchStart}
        onTouchEnd={handleChartTouchEnd}
        onTouchCancel={handleChartTouchEnd}
      >
        {selectedMarket ? (
          <TradingViewChart
            // Remove key to prevent component remount - symbol change will be handled internally
            symbol={selectedMarket.ticker_id}
            marketType="perp"
            height={400}
            theme="dark"
            timeframe={chartTimeframe}
            showOrderBook={false}
            onPriceChange={onPriceChange}
            onVolumeChange={onVolumeChange}
            onReady={onReady}
          />
        ) : (
          <ChartSkeleton
            width={Dimensions.get('window').width}
            height={430}
          />
        )}
      </View>
    </View>
  );
});

export default PerpsChart; 