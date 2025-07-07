import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { DriftTradingViewChart } from '@/components/DriftTradingViewChart';
import { useDriftChart } from '@/shared/hooks/useDriftChart';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import AppHeader from '@/core/shared-ui/AppHeader';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { DriftMarket } from '@/shared/types/drift';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

interface DriftChartIntegrationExampleProps {
  selectedMarket?: DriftMarket;
  onMarketSelect?: (market: DriftMarket) => void;
}

const DriftChartIntegrationExample: React.FC<DriftChartIntegrationExampleProps> = ({
  selectedMarket,
  onMarketSelect,
}) => {
  const [chartSymbol, setChartSymbol] = useState('SOL-PERP');
  const [chartTimeframe, setChartTimeframe] = useState('1m');
  const [chartTheme, setChartTheme] = useState<'light' | 'dark'>('light');
  const [showOrderBook, setShowOrderBook] = useState(false);
  const [isChartFullscreen, setIsChartFullscreen] = useState(false);
  const [currentPrice, setCurrentPrice] = useState<number | null>(null);
  const [currentVolume, setCurrentVolume] = useState<number>(0);

  // Get drift service from hook
  const { driftService, isInitializing } = useDrift();

  // Use the drift chart hook
  const {
    chartData,
    isLoading,
    error,
    connectToWebSocket,
    disconnectFromWebSocket,
    refreshChart,
    getCandlestickData,
    getVolumeData,
    loadHistoricalCandles,
  } = useDriftChart({
    symbol: chartSymbol,
    marketType: 'perp',
    driftService: driftService || undefined,
    autoConnect: true,
  });

  // Update chart symbol when selected market changes
  useEffect(() => {
    if (selectedMarket) {
      setChartSymbol(selectedMarket.ticker_id);
    }
  }, [selectedMarket]);

  // Handle price changes from the chart
  const handlePriceChange = (price: number) => {
    setCurrentPrice(price);
  };

  // Handle volume changes from the chart
  const handleVolumeChange = (volume: number) => {
    setCurrentVolume(volume);
  };

  // Timeframe options
  const timeframeOptions = [
    { label: '1m', value: '1m' },
    { label: '5m', value: '5m' },
    { label: '15m', value: '15m' },
    { label: '1h', value: '1h' },
    { label: '4h', value: '4h' },
    { label: '1d', value: '1d' },
  ];

  // Chart controls component
  const ChartControls = () => (
    <View style={styles.chartControls}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {timeframeOptions.map((option) => (
          <TouchableOpacity
            key={option.value}
            style={[
              styles.timeframeButton,
              chartTimeframe === option.value && styles.activeTimeframeButton,
            ]}
            onPress={() => setChartTimeframe(option.value)}
          >
            <Text
              style={[
                styles.timeframeText,
                chartTimeframe === option.value && styles.activeTimeframeText,
              ]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      
      <View style={styles.chartControlsRight}>
        <TouchableOpacity
          style={styles.controlButton}
          onPress={() => setShowOrderBook(!showOrderBook)}
        >
          <Text style={styles.controlButtonText}>
            {showOrderBook ? 'Hide Book' : 'Show Book'}
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={styles.controlButton}
          onPress={() => setChartTheme(chartTheme === 'light' ? 'dark' : 'light')}
        >
          <Text style={styles.controlButtonText}>
            {chartTheme === 'light' ? '🌙' : '☀️'}
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={styles.controlButton}
          onPress={() => setIsChartFullscreen(true)}
        >
          <Text style={styles.controlButtonText}>⛶</Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={styles.controlButton}
          onPress={loadHistoricalCandles}
        >
          <Text style={styles.controlButtonText}>📊 Load History</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // Market info component
  const MarketInfo = () => (
    <View style={styles.marketInfo}>
      <View style={styles.marketInfoRow}>
        <Text style={styles.marketSymbol}>{chartSymbol}</Text>
        <View style={styles.connectionStatus}>
          <View
            style={[
              styles.connectionDot,
              { backgroundColor: chartData.isConnected ? '#22c55e' : '#ef4444' },
            ]}
          />
          <Text style={styles.connectionText}>
            {chartData.isConnected ? 'Live' : 'Disconnected'}
          </Text>
        </View>
      </View>
      
      <View style={styles.marketStats}>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>Price</Text>
          <Text style={styles.statValue}>
            ${chartData.lastPrice?.toFixed(4) || '0.0000'}
          </Text>
        </View>
        
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>24h Change</Text>
          <Text
            style={[
              styles.statValue,
              { color: chartData.priceChange >= 0 ? '#22c55e' : '#ef4444' },
            ]}
          >
            {chartData.priceChange >= 0 ? '+' : ''}
            {chartData.priceChange.toFixed(2)}%
          </Text>
        </View>
        
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>24h Volume</Text>
          <Text style={styles.statValue}>
            {chartData.volume24h.toLocaleString()}
          </Text>
        </View>
        
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>Data Points</Text>
          <Text style={styles.statValue}>
            {chartData.candleCount}
          </Text>
        </View>
      </View>
    </View>
  );

  // Error state
  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Error loading chart: {error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={refreshChart}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Loading state
  if (isLoading || isInitializing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.brandPrimary} />
        <Text style={styles.loadingText}>Loading Drift Chart...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AppHeader
        title="Drift Trading Chart"
        leftComponent={
          <TouchableOpacity onPress={() => console.log('Back pressed')}>
            <Text style={styles.backButton}>←</Text>
          </TouchableOpacity>
        }
        rightComponent={
          <TouchableOpacity onPress={refreshChart}>
            <Text style={styles.refreshButton}>↻</Text>
          </TouchableOpacity>
        }
      />
      
      <MarketInfo />
      
      <ChartControls />
      
      <View style={styles.chartContainer}>
        <DriftTradingViewChart
          symbol={chartSymbol}
          marketType="perp"
          theme={chartTheme}
          timeframe={chartTimeframe}
          height={400}
          showOrderBook={showOrderBook}
          showVolume={true}
          onPriceChange={handlePriceChange}
          onVolumeChange={handleVolumeChange}
        />
      </View>
      
      {/* Chart Debug Info */}
      <View style={styles.debugInfo}>
        <Text style={styles.debugText}>
          Current Price: ${currentPrice?.toFixed(4) || 'N/A'}
        </Text>
        <Text style={styles.debugText}>
          Current Volume: {currentVolume.toFixed(2)}
        </Text>
        <Text style={styles.debugText}>
          Connection: {chartData.isConnected ? 'Connected' : 'Disconnected'}
        </Text>
        <Text style={styles.debugText}>
          Candles: {chartData.candleCount}
        </Text>
      </View>
      
      {/* Fullscreen Chart Modal */}
      <Modal
        visible={isChartFullscreen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setIsChartFullscreen(false)}
      >
        <View style={styles.fullscreenContainer}>
          <AppHeader
            title={`${chartSymbol} - ${chartTimeframe}`}
            leftComponent={
              <TouchableOpacity onPress={() => setIsChartFullscreen(false)}>
                <Text style={styles.backButton}>✕</Text>
              </TouchableOpacity>
            }
            rightComponent={
              <TouchableOpacity onPress={refreshChart}>
                <Text style={styles.refreshButton}>↻</Text>
              </TouchableOpacity>
            }
          />
          
          <ChartControls />
          
          <View style={styles.fullscreenChartContainer}>
            <DriftTradingViewChart
              symbol={chartSymbol}
              marketType="perp"
              theme={chartTheme}
              timeframe={chartTimeframe}
              height={screenHeight - 150}
              showOrderBook={showOrderBook}
              showVolume={true}
              onPriceChange={handlePriceChange}
              onVolumeChange={handleVolumeChange}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  loadingText: {
    fontSize: TYPOGRAPHY.size.md,
    color: COLORS.textHint,
    marginTop: 16,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    padding: 20,
  },
  errorText: {
    fontSize: TYPOGRAPHY.size.md,
    color: COLORS.errorRed,
    textAlign: 'center',
    marginBottom: 16,
  },
  retryButton: {
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
  },
  backButton: {
    fontSize: TYPOGRAPHY.size.xl,
    color: COLORS.brandPrimary,
  },
  refreshButton: {
    fontSize: TYPOGRAPHY.size.xl,
    color: COLORS.brandPrimary,
  },
  marketInfo: {
    backgroundColor: COLORS.lightBackground,
    padding: 16,
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 12,
  },
  marketInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  marketSymbol: {
    fontSize: TYPOGRAPHY.size.xxl,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.textDark,
  },
  connectionStatus: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  connectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  connectionText: {
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.textHint,
  },
  marketStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statItem: {
    alignItems: 'center',
  },
  statLabel: {
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.textHint,
    marginBottom: 4,
  },
  statValue: {
    fontSize: TYPOGRAPHY.size.md,
    color: COLORS.textDark,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  chartControls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.lightBackground,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 8,
  },
  timeframeButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    marginRight: 8,
    backgroundColor: COLORS.background,
  },
  activeTimeframeButton: {
    backgroundColor: COLORS.brandPrimary,
  },
  timeframeText: {
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.textHint,
  },
  activeTimeframeText: {
    color: COLORS.white,
  },
  chartControlsRight: {
    flexDirection: 'row',
  },
  controlButton: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 4,
    marginLeft: 8,
    backgroundColor: COLORS.background,
  },
  controlButtonText: {
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.textHint,
  },
  chartContainer: {
    flex: 1,
    marginTop: 12,
  },
  debugInfo: {
    backgroundColor: COLORS.lightBackground,
    padding: 12,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 8,
  },
  debugText: {
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.textHint,
    marginBottom: 2,
  },
  fullscreenContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  fullscreenChartContainer: {
    flex: 1,
  },
});

export default DriftChartIntegrationExample; 