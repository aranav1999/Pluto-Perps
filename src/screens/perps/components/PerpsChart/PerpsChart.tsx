import React, { useRef, useCallback, forwardRef, useImperativeHandle } from 'react';
import { View, ScrollView, Dimensions } from 'react-native';
import TradingViewChart, { CandleData, PositionData, TradingViewChartRef } from '@/screens/perps/components/TradingViewChart';
import ChartSkeleton from '@/shared/components/ChartSkeleton';
import { DriftMarket } from '@/shared/types/drift';
import styles from './styles';

interface PerpsChartProps {
  selectedMarket: DriftMarket | null;
  chartTimeframe: string;
  onPriceChange: (candle: CandleData) => void;
  onVolumeChange: (volume: number) => void;
  onReady: () => void;
  onPositionClose?: (marketIndex: number, positionData?: PositionData) => Promise<{ success: boolean; message?: string }>; // ✅ NEW: Position close callback
}

const PerpsChart = React.memo(forwardRef<TradingViewChartRef, PerpsChartProps>(({
  selectedMarket,
  chartTimeframe,
  onPriceChange,
  onVolumeChange,
  onReady,
  onPositionClose, // ✅ NEW: Position close callback prop
}, ref) => {
  const scrollRef = useRef<ScrollView>(null);
  const chartRef = useRef<TradingViewChartRef>(null);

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

  // ✅ NEW: Forward chart ref methods to parent
  useImperativeHandle(ref, () => ({
    changeSymbol: (newSymbol: string) => chartRef.current?.changeSymbol(newSymbol),
    changeTimeframe: (newTimeframe: string) => chartRef.current?.changeTimeframe(newTimeframe),
    addOrderLine: (order: any) => chartRef.current?.addOrderLine(order),
    removeOrderLine: (orderId: string) => chartRef.current?.removeOrderLine(orderId),
    updateOrderLine: (orderId: string, updates: any) => chartRef.current?.updateOrderLine(orderId, updates),
    addPositionLines: (position: PositionData) => chartRef.current?.addPositionLines(position),
    removePositionLines: (positionId: string) => chartRef.current?.removePositionLines(positionId),
    clearAllOrderLines: () => chartRef.current?.clearAllOrderLines(),
    testChartAPI: () => chartRef.current?.testChartAPI(),
    // ✅ NEW: Forward optimistic position management methods
    removePositionImmediately: (marketIndex: number) => chartRef.current?.removePositionImmediately(marketIndex),
    rollbackPositionRemoval: (marketIndex: number, position: PositionData) => chartRef.current?.rollbackPositionRemoval(marketIndex, position),
    updatePositionPnL: (marketIndex: number, pnlValue: number, pnlPercentage: number, color: string) => chartRef.current?.updatePositionPnL(marketIndex, pnlValue, pnlPercentage, color),
  }), []);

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
            ref={chartRef} // ✅ NEW: Forward ref to TradingViewChart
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
            onPositionClose={onPositionClose} // ✅ NEW: Pass position close callback to chart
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
}));

export default PerpsChart; 