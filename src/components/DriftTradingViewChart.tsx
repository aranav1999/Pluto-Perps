'use client';

import React, { useEffect, useRef, useState, memo, useCallback } from 'react';
import { View, Text, StyleSheet, Dimensions, TouchableOpacity } from 'react-native';
import Svg, { Path, Circle, Line, Text as SvgText, Defs, LinearGradient as SvgLinearGradient, Stop, Rect } from 'react-native-svg';
import { driftWebSocketService } from '../shared/services/driftWebSocketService';
import { DriftChartDataProcessor, CandlestickData, ProcessedOrderBook } from '../shared/utils/driftChartDataProcessor';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import COLORS from '../assets/colors';

interface DriftTradingViewChartProps {
  symbol: string;
  marketType?: 'perp' | 'spot';
  theme?: 'light' | 'dark';
  timeframe?: string;
  height?: string | number;
  showOrderBook?: boolean;
  showVolume?: boolean;
  onPriceChange?: (price: number) => void;
  onVolumeChange?: (volume: number) => void;
}

export const DriftTradingViewChart = memo(DriftTradingViewChartComponent);

function DriftTradingViewChartComponent({
  symbol = 'SOL-PERP',
  marketType = 'perp',
  theme = 'light',
  timeframe = '1m',
  height = '100%',
  showOrderBook = false,
  showVolume = true,
  onPriceChange,
  onVolumeChange,
}: DriftTradingViewChartProps) {
  const containerRef = useRef<View>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [candlestickData, setCandlestickData] = useState<CandlestickData[]>([]);
  const [orderBookData, setOrderBookData] = useState<ProcessedOrderBook | null>(null);
  const [lastPrice, setLastPrice] = useState<number | null>(null);
  const [priceChange, setPriceChange] = useState<number>(0);
  const [volume24h, setVolume24h] = useState<number>(0);
  const [dataProcessor] = useState(() => new DriftChartDataProcessor(getIntervalMs(timeframe)));

  const marketKey = `${symbol}_${marketType}`;

  // Get drift service from hook
  const { driftService } = useDrift();

  // Load historical candle data
  const loadHistoricalCandles = useCallback(async () => {
    if (!driftService) {
      console.log('❌ No drift service available for loading historical candles');
      return;
    }

    try {
      console.log(`🔄 Starting historical candles load for ${symbol}...`);
      console.log(`📍 Market key: ${marketKey}`);
      
      // Load recent candles (default: 1-minute, 50 candles)
      const historicalCandles = await driftService.getRecentMarketCandles(symbol, 1, 50);
      
      console.log(`📡 API Response:`, {
        hasData: !!historicalCandles,
        isArray: Array.isArray(historicalCandles),
        length: historicalCandles?.length || 0,
        firstCandle: historicalCandles?.[0]
      });
      
      if (historicalCandles && historicalCandles.length > 0) {
        console.log(`📊 Loaded ${historicalCandles.length} historical candles for ${symbol}`);
        
        // Process historical candles using the data processor
        const processedCandles = dataProcessor.processHistoricalCandles(marketKey, historicalCandles);
        
        console.log(`🔧 Processing result:`, {
          processedCount: processedCandles.length,
          firstProcessed: processedCandles[0],
          lastProcessed: processedCandles[processedCandles.length - 1]
        });
        
        if (processedCandles.length > 0) {
          console.log(`✅ Successfully processed ${processedCandles.length} historical candles`);
          
          // Update chart with historical data
          setCandlestickData([...processedCandles]);
          
          // Update last price
          const lastPrice = dataProcessor.getLastPrice(marketKey);
          if (lastPrice) {
            setLastPrice(lastPrice);
            onPriceChange?.(lastPrice);
          }
          
          console.log(`🎯 Chart updated with historical data: ${processedCandles.length} candles`);
        } else {
          console.warn('⚠️ No valid candles after processing');
        }
      } else {
        console.log('❌ No historical candles available from API');
      }
    } catch (error) {
      console.error('💥 Error loading historical candles:', error);
      if (error instanceof Error) {
        console.error('Error details:', error.message);
        console.error('Error stack:', error.stack);
      }
      // Don't throw the error - continue with WebSocket even if historical data fails
    }
  }, [driftService, symbol, marketKey, dataProcessor, onPriceChange]);

  // Function to refresh chart data from data processor
  const refreshChartFromProcessor = useCallback(() => {
    console.log('🔄 Refreshing chart data from processor...');
    const candlesFromProcessor = dataProcessor.getCandlestickData(marketKey);
    console.log(`📊 Found ${candlesFromProcessor.length} candles in processor for ${marketKey}`);
    
    if (candlesFromProcessor.length > 0) {
      setCandlestickData([...candlesFromProcessor]);
      
      const lastPrice = dataProcessor.getLastPrice(marketKey);
      if (lastPrice) {
        setLastPrice(lastPrice);
      }
      
      console.log(`✅ Chart refreshed with ${candlesFromProcessor.length} candles, last price: $${lastPrice?.toFixed(4)}`);
    } else {
      console.log('❌ No candles found in processor');
    }
  }, [dataProcessor, marketKey]);

  // Add debug logging on component mount
  useEffect(() => {
    console.log('🔄 DriftTradingViewChart component mounted:', {
      symbol,
      marketType,
      theme,
      timeframe,
      height,
      showOrderBook
    });

    // Clear any existing test data and wait for real data
    setCandlestickData([]);
    setLastPrice(null);

    // Load historical data when drift service is available
    if (driftService) {
      console.log('📡 Drift service available, loading historical data...');
      loadHistoricalCandles();
    }

    // Set up periodic refresh to check for data in processor
    const refreshInterval = setInterval(() => {
      refreshChartFromProcessor();
    }, 3000); // Check every 3 seconds

    return () => {
      console.log('🔄 DriftTradingViewChart component unmounting');
      clearInterval(refreshInterval);
    };
  }, [refreshChartFromProcessor, driftService, loadHistoricalCandles]);

  // Load historical data when drift service becomes available
  useEffect(() => {
    if (driftService) {
      console.log('🔄 Drift service became available, loading historical candles...');
      loadHistoricalCandles();
    }
  }, [driftService, loadHistoricalCandles]);

  // Map timeframe to milliseconds
  function getIntervalMs(timeframe: string): number {
    const intervalMap: Record<string, number> = {
      '1m': 60000,
      '5m': 300000,
      '15m': 900000,
      '1h': 3600000,
      '4h': 14400000,
      '1d': 86400000,
    };
    return intervalMap[timeframe] || 60000;
  }

  useEffect(() => {
    // Update data processor interval when timeframe changes
    dataProcessor.setCandleInterval(getIntervalMs(timeframe));
  }, [timeframe, dataProcessor]);

  // Stable event handlers
  const handleTradeData = useCallback((data: any) => {
    try {
      console.log('📡 Received trade data:', data);
      const processedCandle = dataProcessor.processTrade(marketKey, data);
      
      if (processedCandle) {
        // Update candlestick data
        const allCandles = dataProcessor.getCandlestickData(marketKey);
        console.log(`🔄 Updating chart with ${allCandles.length} candles`);
        setCandlestickData([...allCandles]);
        
        // Update last price
        const newPrice = dataProcessor.getLastPrice(marketKey);
        if (newPrice !== null) {
          setLastPrice(newPrice);
          onPriceChange?.(newPrice);
        }
        
        // Update price change percentage
        const changePercent = dataProcessor.getPriceChangePercent(marketKey);
        setPriceChange(changePercent);
        
        // Update 24h volume
        const vol24h = dataProcessor.get24hVolume(marketKey);
        setVolume24h(vol24h);
        onVolumeChange?.(vol24h);
        
        console.log(`📊 Chart updated: ${allCandles.length} candles, price: $${newPrice?.toFixed(4)}`);
      } else {
        console.log('❌ No candle processed from trade data');
      }
    } catch (error) {
      console.error('💥 Error processing trade data:', error);
    }
  }, [marketKey, dataProcessor, onPriceChange, onVolumeChange]);

  const handleOrderBookData = useCallback((data: any) => {
    try {
      const processedOrderBook = dataProcessor.processOrderBook(data);
      setOrderBookData(processedOrderBook);
    } catch (error) {
      console.error('Error processing orderbook data:', error);
    }
  }, [dataProcessor]);

  const handleConnectionChange = useCallback(() => {
    setIsConnected(driftWebSocketService.isWebSocketConnected());
  }, []);

  // Separate effect for WebSocket subscription management
  useEffect(() => {
    // If WebSocket is not connected, force a reconnection attempt
    if (!driftWebSocketService.isWebSocketConnected()) {
      driftWebSocketService.forceReconnect();
    }
    
    // Set up event listeners
    const tradeEventKey = `trades_${marketType}_${symbol}`;
    const orderbookEventKey = `orderbook_${marketType}_${symbol}`;

    driftWebSocketService.addEventListener(tradeEventKey, handleTradeData);
    driftWebSocketService.addEventListener(orderbookEventKey, handleOrderBookData);
    
    // Subscribe to data
    driftWebSocketService.subscribeToTrades(marketType, symbol);
    if (showOrderBook) {
      driftWebSocketService.subscribeToOrderbook(marketType, symbol);
    }

    // Check connection status
    handleConnectionChange();

    // Set up connection status polling
    const connectionInterval = setInterval(() => {
      handleConnectionChange();
    }, 5000);

    return () => {
      // Clean up event listeners
      driftWebSocketService.removeEventListener(tradeEventKey, handleTradeData);
      driftWebSocketService.removeEventListener(orderbookEventKey, handleOrderBookData);
      
      // Unsubscribe from data
      driftWebSocketService.unsubscribeFromTrades(marketType, symbol);
      if (showOrderBook) {
        driftWebSocketService.unsubscribeFromOrderbook(marketType, symbol);
      }
      
      clearInterval(connectionInterval);
    };
  }, [symbol, marketType, showOrderBook, handleTradeData, handleOrderBookData, handleConnectionChange]);

  // Update TradingView chart when candlestick data changes
  useEffect(() => {
    if (candlestickData.length > 0) {
      // Convert our candlestick data to TradingView format
      const tvData = candlestickData.map(candle => ({
        time: Math.floor(candle.time / 1000), // TradingView expects seconds, not milliseconds
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        volume: candle.volume
      }));

      const updateScript = `
        if (window.updateChartData) {
          window.updateChartData(${JSON.stringify(tvData)});
        }
      `;

      console.log('📊 Updating TradingView chart with', candlestickData.length, 'candles');
      // Replace this with the actual WebView reference
    }
  }, [candlestickData]);

  const renderPriceChart = () => {
    console.log('🔍 DEBUG: renderPriceChart called');
    console.log(`📊 Chart data state:`, {
      candlestickDataLength: candlestickData.length,
      isConnected,
      lastPrice,
      symbol,
      marketType,
      firstCandle: candlestickData[0],
      lastCandle: candlestickData[candlestickData.length - 1]
    });
    
    const screenWidth = Dimensions.get('window').width;
    const chartWidth = screenWidth - 40;
    const chartHeight = typeof height === 'number' ? height - 40 : 430;
    const padding = 50;
    
    console.log(`📐 Chart dimensions: width=${chartWidth}, height=${chartHeight}`);
    
    return (
      <View style={styles.chartContainer}>
        <Svg
          style={styles.webViewChart}
          width={chartWidth}
          height={chartHeight}
        >
          {(() => {
            try {
              return candlestickData.length > 0 ? renderCandlestickSVG(chartWidth, chartHeight, padding) : renderEmptyChart(chartWidth, chartHeight);
            } catch (error) {
              console.error('Error rendering chart SVG:', error);
              return renderEmptyChart(chartWidth, chartHeight);
            }
          })()}
        </Svg>
      </View>
    );
  };

  const renderEmptyChart = (width: number, height: number) => {
    console.log(`🔍 Rendering empty chart: width=${width}, height=${height}, isConnected=${isConnected}`);
    return (
      <>
        <SvgText
          x={width / 2}
          y={height / 2}
          fill={COLORS.textHint}
          fontSize={16}
          textAnchor="middle"
        >
          {isConnected ? 'Loading chart data...' : 'Connecting to Drift...'}
        </SvgText>
        
        <Circle
          cx={width / 2}
          cy={height / 2 - 30}
          r={20}
          fill="none"
          stroke={COLORS.brandPrimary}
          strokeWidth={2}
        />
        <Circle
          cx={width / 2}
          cy={height / 2 - 30}
          r={10}
          fill={COLORS.brandPrimary}
          opacity={0.3}
        />
      </>
    );
  };

  const renderCandlestickSVG = (width: number, height: number, padding: number) => {
    if (candlestickData.length === 0) {
      console.log('No candlestick data available for rendering');
      return renderEmptyChart(width, height);
    }
    
    // Validate input parameters
    if (!isFinite(width) || !isFinite(height) || !isFinite(padding) || width <= 0 || height <= 0) {
      console.warn('Invalid chart dimensions:', { width, height, padding });
      return renderEmptyChart(width, height);
    }

    const chartWidth = width - (padding * 2);
    const chartHeight = height - (padding * 2);
    
    // Calculate positions - limit candles for better visibility
    const maxCandles = Math.min(candlestickData.length, 20);
    const visibleCandles = candlestickData.slice(-maxCandles);
    const candleWidth = Math.max(8, chartWidth / maxCandles);
    const wickWidth = Math.max(1, candleWidth * 0.15);
    
    // Get price range with padding for better visualization
    const prices = visibleCandles.map(d => [d.high, d.low]).flat().filter(p => isFinite(p) && !isNaN(p));
    
    if (prices.length === 0) {
      console.warn('No valid prices found for chart rendering');
      return renderEmptyChart(width, height);
    }
    
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const priceRange = maxPrice - minPrice;
    
    // Ensure we have a valid range, use fallback if range is too small
    const safeRange = priceRange > 0.001 ? priceRange : 1;
    
    // Add 10% padding above and below for better visual spacing
    const padding_percent = 0.1;
    const pricePadding = safeRange * padding_percent;
    const adjustedMinPrice = minPrice - pricePadding;
    const adjustedMaxPrice = maxPrice + pricePadding;
    const adjustedRange = adjustedMaxPrice - adjustedMinPrice;
    
    return (
      <>
        {/* Grid lines */}
        <Defs>
          <SvgLinearGradient id="priceGradient" x1={0} y1={0} x2={0} y2={1}>
            <Stop offset={0} stopColor={COLORS.brandPrimary} stopOpacity={0.3} />
            <Stop offset={1} stopColor={COLORS.brandPrimary} stopOpacity={0.1} />
          </SvgLinearGradient>
        </Defs>
        
        {/* Price grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((ratio, index) => {
          const y = padding + (chartHeight * ratio);
          const price = adjustedMaxPrice - (adjustedRange * ratio);
          
          // Validate grid line coordinates
          if (!isFinite(y) || !isFinite(price)) {
            return null;
          }
          
          return (
            <Line
              key={index}
              x1={padding}
              y1={y}
              x2={width - padding}
              y2={y}
              stroke={COLORS.textHint}
              strokeWidth={0.5}
              strokeDasharray={[2, 2]}
            />
          );
        })}
        
        {/* Candlesticks */}
        {visibleCandles.map((candle, index) => {
          const x = padding + (index * candleWidth) + (candleWidth / 2);
          
          // Validate candle data
          if (!isFinite(candle.high) || !isFinite(candle.low) || !isFinite(candle.open) || !isFinite(candle.close)) {
            console.warn(`Invalid candle data at index ${index}:`, candle);
            return null;
          }
          
          const highY = padding + ((adjustedMaxPrice - candle.high) / adjustedRange) * chartHeight;
          const lowY = padding + ((adjustedMaxPrice - candle.low) / adjustedRange) * chartHeight;
          const openY = padding + ((adjustedMaxPrice - candle.open) / adjustedRange) * chartHeight;
          const closeY = padding + ((adjustedMaxPrice - candle.close) / adjustedRange) * chartHeight;
          
          // Validate calculated coordinates
          if (!isFinite(x) || !isFinite(highY) || !isFinite(lowY) || !isFinite(openY) || !isFinite(closeY)) {
            console.warn(`Invalid coordinates for candle ${index}:`, { x, highY, lowY, openY, closeY });
            return null;
          }
          
          const isGreen = candle.close > candle.open;
          const candleColor = isGreen ? '#22c55e' : '#ef4444';
          
          const bodyTop = Math.min(openY, closeY);
          const bodyBottom = Math.max(openY, closeY);
          const bodyHeight = Math.max(1, bodyBottom - bodyTop);
          
                      return (
              <React.Fragment key={index}>
                {/* Wick */}
                <Line
                  x1={x}
                  y1={highY}
                  x2={x}
                  y2={lowY}
                  stroke={candleColor}
                  strokeWidth={wickWidth}
                />
                
                {/* Candle body */}
                <Rect
                  x={x - (candleWidth * 0.3)}
                  y={bodyTop}
                  width={candleWidth * 0.6}
                  height={bodyHeight}
                  fill={candleColor} // Fill both green and red candles
                  stroke={candleColor}
                  strokeWidth={1}
                />
              </React.Fragment>
            );
        })}
        
        {/* Price labels */}
        {[0, 0.25, 0.5, 0.75, 1].map((ratio, index) => {
          const y = padding + (chartHeight * ratio);
          const price = adjustedMaxPrice - (adjustedRange * ratio);
          
          // Validate price label coordinates
          if (!isFinite(y) || !isFinite(price)) {
            return null;
          }
          
          return (
            <SvgText
              key={index}
              x={width - padding + 5}
              y={y + 4}
              fill={COLORS.textHint}
              fontSize={10}
              textAnchor="start"
            >
              ${price.toFixed(2)}
            </SvgText>
          );
        })}
        
        {/* Current price line */}
        {lastPrice && isFinite(lastPrice) && (
          (() => {
            const priceY = padding + ((adjustedMaxPrice - lastPrice) / adjustedRange) * chartHeight;
            
            // Validate current price line coordinates
            if (!isFinite(priceY)) {
              return null;
            }
            
            return (
              <>
                <Line
                  x1={padding}
                  y1={priceY}
                  x2={width - padding}
                  y2={priceY}
                  stroke={COLORS.brandPrimary}
                  strokeWidth={2}
                  strokeDasharray={[5, 5]}
                />
                <SvgText
                  x={padding - 5}
                  y={priceY + 4}
                  fill={COLORS.brandPrimary}
                  fontSize={12}
                  textAnchor="end"
                  fontWeight="bold"
                >
                  ${lastPrice.toFixed(2)}
                </SvgText>
              </>
            );
          })()
        )}
        
        {/* Connection status indicator */}
        <Circle
          cx={width - padding - 10}
          cy={padding + 10}
          r={4}
          fill={isConnected ? '#22c55e' : '#ef4444'}
        />
        <SvgText
          x={width - padding - 25}
          y={padding + 14}
          fill={isConnected ? '#22c55e' : '#ef4444'}
          fontSize={10}
          textAnchor="end"
        >
          {isConnected ? 'LIVE' : 'DISCONNECTED'}
        </SvgText>
      </>
    );
  };

  const renderCandlestickChart = () => {
    return renderPriceChart(); // Use the same chart for now
  };

  const renderOrderBook = () => {
    if (!showOrderBook || !orderBookData) return null;

    return (
      <View style={[styles.orderBookContainer, { backgroundColor: theme === 'dark' ? '#1a1a2e' : '#ffffff' }]}>
        <Text style={[styles.orderBookTitle, { color: theme === 'dark' ? '#fff' : '#333' }]}>
          Order Book
        </Text>
        <View style={styles.orderBookContent}>
          <View style={styles.orderBookSide}>
            <Text style={[styles.orderBookSideTitle, { color: '#ef4444' }]}>
              Asks
            </Text>
            {orderBookData.asks.slice(0, 5).map((level, index) => (
              <View key={index} style={styles.orderBookLevel}>
                <Text style={[styles.orderBookPrice, { color: '#ef4444' }]}>
                  {level.price.toFixed(4)}
                </Text>
                <Text style={[styles.orderBookSize, { color: theme === 'dark' ? '#888' : '#666' }]}>
                  {level.size.toFixed(2)}
                </Text>
              </View>
            ))}
          </View>
          <View style={styles.orderBookSide}>
            <Text style={[styles.orderBookSideTitle, { color: '#22c55e' }]}>
              Bids
            </Text>
            {orderBookData.bids.slice(0, 5).map((level, index) => (
              <View key={index} style={styles.orderBookLevel}>
                <Text style={[styles.orderBookPrice, { color: '#22c55e' }]}>
                  {level.price.toFixed(4)}
                </Text>
                <Text style={[styles.orderBookSize, { color: theme === 'dark' ? '#888' : '#666' }]}>
                  {level.size.toFixed(2)}
                </Text>
              </View>
            ))}
          </View>
        </View>
        <View style={styles.spreadInfo}>
          <Text style={[styles.spreadText, { color: theme === 'dark' ? '#888' : '#666' }]}>
            Spread: {orderBookData.spread.toFixed(4)} | Mid: {orderBookData.midPrice.toFixed(4)}
          </Text>
        </View>
      </View>
    );
  };

  const heightStyle = typeof height === 'number' ? height : '100%';

  return (
    <View 
      ref={containerRef}
      style={[
        styles.container,
        { 
          height: heightStyle,
          backgroundColor: theme === 'dark' ? COLORS.background : COLORS.greyLight
        }
      ]}
    >
      {renderCandlestickChart()}
      {renderOrderBook()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  placeholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    margin: 16,
  },
  placeholderText: {
    fontSize: 16,
    textAlign: 'center',
  },
  chartContainer: {
    flex: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    justifyContent: 'flex-start',
    alignItems: 'center',
    minHeight: 300,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  symbolText: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  priceInfo: {
    alignItems: 'flex-end',
  },
  priceText: {
    fontSize: 18,
    fontWeight: '600',
  },
  changeText: {
    fontSize: 14,
    fontWeight: '500',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 20,
  },
  statItem: {
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  candlestickContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    marginBottom: 16,
  },
  candlestickPlaceholder: {
    fontSize: 14,
    marginBottom: 8,
  },
  connectionStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  connectionText: {
    fontSize: 12,
  },
  orderBookContainer: {
    margin: 16,
    marginTop: 0,
    padding: 16,
    borderRadius: 8,
    maxHeight: 300,
  },
  orderBookTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'center',
  },
  orderBookContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  orderBookSide: {
    flex: 1,
    marginHorizontal: 8,
  },
  orderBookSideTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  orderBookLevel: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  orderBookPrice: {
    fontSize: 12,
    fontWeight: '500',
  },
  orderBookSize: {
    fontSize: 12,
  },
  spreadInfo: {
    marginTop: 16,
    alignItems: 'center',
  },
  spreadText: {
    fontSize: 12,
  },
  chartWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  webViewChart: {
    backgroundColor: 'transparent',
  },
  chartPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    margin: 16,
  },
  chart: {
    marginVertical: 8,
    borderRadius: 16,
  },
});

 