import { useEffect, useState, useCallback } from 'react';
import { DriftService } from '../services/driftService';
import { driftWebSocketService } from '../services/driftWebSocketService';
import { DriftChartDataProcessor } from '../utils/driftChartDataProcessor';

interface UseDriftChartProps {
  symbol: string;
  marketType?: 'perp' | 'spot';
  driftService?: DriftService;
  autoConnect?: boolean;
}

interface DriftChartData {
  lastPrice: number | null;
  priceChange: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  isConnected: boolean;
  candleCount: number;
  marketInfo: {
    symbol: string;
    marketType: 'perp' | 'spot';
    marketIndex?: number;
  };
}

export const useDriftChart = ({
  symbol,
  marketType = 'perp',
  driftService,
  autoConnect = true,
}: UseDriftChartProps) => {
  const [chartData, setChartData] = useState<DriftChartData>({
    lastPrice: null,
    priceChange: 0,
    volume24h: 0,
    high24h: 0,
    low24h: 0,
    isConnected: false,
    candleCount: 0,
    marketInfo: {
      symbol,
      marketType,
    },
  });

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dataProcessor] = useState(() => new DriftChartDataProcessor());

  const marketKey = `${symbol}_${marketType}`;

  // Get market index from Drift service if available
  const getMarketIndex = useCallback(async () => {
    if (!driftService) return null;
    
    try {
      if (marketType === 'perp') {
        // For perp markets, we need to find the market index
        // This is a simplified version - in reality, you'd need to map symbols to market indices
        const marketIndexMap: Record<string, number> = {
          'SOL-PERP': 0,
          'BTC-PERP': 1,
          'ETH-PERP': 2,
          // Add more mappings as needed
        };
        return marketIndexMap[symbol] || 0;
      }
      return null;
    } catch (error) {
      console.error('Error getting market index:', error);
      return null;
    }
  }, [driftService, symbol, marketType]);

  // Update chart data from WebSocket
  const updateChartData = useCallback(() => {
    const lastPrice = dataProcessor.getLastPrice(marketKey);
    const priceChange = dataProcessor.getPriceChangePercent(marketKey);
    const volume24h = dataProcessor.get24hVolume(marketKey);
    const high24h = dataProcessor.get24hHigh(marketKey);
    const low24h = dataProcessor.get24hLow(marketKey);
    const candleCount = dataProcessor.getCandlestickData(marketKey).length;
    const isConnected = driftWebSocketService.isWebSocketConnected();

    setChartData(prev => ({
      ...prev,
      lastPrice,
      priceChange,
      volume24h,
      high24h,
      low24h,
      isConnected,
      candleCount,
    }));
  }, [dataProcessor, marketKey]);

  // Load initial historical candle data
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
          
          // Verify data is stored in processor
          const storedCandles = dataProcessor.getCandlestickData(marketKey);
          console.log(`📦 Stored candles count: ${storedCandles.length}`);
          
          // Trigger chart data update
          updateChartData();
          
          console.log(`🎯 Chart data update triggered`);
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
  }, [driftService, symbol, marketKey, dataProcessor, updateChartData]);

  // Initialize chart data
  const initializeChart = useCallback(async () => {
    if (!autoConnect) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      const marketIndex = await getMarketIndex();
      
      setChartData(prev => ({
        ...prev,
        marketInfo: {
          ...prev.marketInfo,
          marketIndex: marketIndex || undefined,
        },
      }));

      // Load historical candle data first
      await loadHistoricalCandles();

      // If we have a drift service, we can get additional market information
      if (driftService && marketIndex !== null) {
        try {
          const marketAccount = driftService.getPerpMarketAccount(marketIndex);
          if (marketAccount) {
            console.log('Market account loaded:', marketAccount);
            // You can extract additional market info here if needed
          }
        } catch (error) {
          console.warn('Could not load market account:', error);
        }
      }
    } catch (error) {
      console.error('Error initializing chart:', error);
      setError(error instanceof Error ? error.message : 'Failed to initialize chart');
    } finally {
      setIsLoading(false);
    }
  }, [autoConnect, driftService, getMarketIndex, loadHistoricalCandles]);

  // Connect to WebSocket
  const connectToWebSocket = useCallback(() => {
    if (!driftWebSocketService.isWebSocketConnected()) {
      console.log('Connecting to Drift WebSocket...');
    }
    
    // Subscribe to trades and orderbook
    driftWebSocketService.subscribeToTrades(marketType, symbol);
    driftWebSocketService.subscribeToOrderbook(marketType, symbol);
    
    updateChartData();
  }, [symbol, marketType, updateChartData]);

  // Disconnect from WebSocket
  const disconnectFromWebSocket = useCallback(() => {
    driftWebSocketService.unsubscribeFromTrades(marketType, symbol);
    driftWebSocketService.unsubscribeFromOrderbook(marketType, symbol);
    
    // Clear market data
    dataProcessor.clearMarketData(marketKey);
    
    setChartData(prev => ({
      ...prev,
      lastPrice: null,
      priceChange: 0,
      volume24h: 0,
      high24h: 0,
      low24h: 0,
      candleCount: 0,
      isConnected: false,
    }));
  }, [symbol, marketType, dataProcessor, marketKey]);

  // Refresh chart data
  const refreshChart = useCallback(() => {
    updateChartData();
  }, [updateChartData]);

  // Get current orderbook
  const getCurrentOrderbook = useCallback(() => {
    // This would typically be stored in the data processor
    // For now, return null as we don't have orderbook data in the processor
    return null;
  }, []);

  // Get candlestick data
  const getCandlestickData = useCallback(() => {
    return dataProcessor.getCandlestickData(marketKey);
  }, [dataProcessor, marketKey]);

  // Get volume data
  const getVolumeData = useCallback(() => {
    return dataProcessor.getVolumeData(marketKey);
  }, [dataProcessor, marketKey]);

  // Set up event listeners and initialize
  useEffect(() => {
    const handleTradeData = (data: any) => {
      try {
        dataProcessor.processTrade(marketKey, data);
        updateChartData();
      } catch (error) {
        console.error('Error processing trade data in hook:', error);
      }
    };

    const handleOrderBookData = (data: any) => {
      try {
        dataProcessor.processOrderBook(data);
        updateChartData();
      } catch (error) {
        console.error('Error processing orderbook data in hook:', error);
      }
    };

    const handleConnectionChange = () => {
      updateChartData();
    };

    // Set up event listeners
    const tradeEventKey = `trades_${marketType}_${symbol}`;
    const orderbookEventKey = `orderbook_${marketType}_${symbol}`;

    driftWebSocketService.addEventListener(tradeEventKey, handleTradeData);
    driftWebSocketService.addEventListener(orderbookEventKey, handleOrderBookData);
    
    // Set up connection status polling
    const connectionInterval = setInterval(handleConnectionChange, 2000);

    // Initialize chart
    initializeChart();
    
    if (autoConnect) {
      connectToWebSocket();
    }

    return () => {
      driftWebSocketService.removeEventListener(tradeEventKey, handleTradeData);
      driftWebSocketService.removeEventListener(orderbookEventKey, handleOrderBookData);
      clearInterval(connectionInterval);
      
      if (autoConnect) {
        disconnectFromWebSocket();
      }
    };
  }, [
    symbol,
    marketType,
    marketKey,
    dataProcessor,
    updateChartData,
    initializeChart,
    connectToWebSocket,
    disconnectFromWebSocket,
    autoConnect,
  ]);

  return {
    chartData,
    isLoading,
    error,
    connectToWebSocket,
    disconnectFromWebSocket,
    refreshChart,
    getCurrentOrderbook,
    getCandlestickData,
    getVolumeData,
    dataProcessor,
    loadHistoricalCandles,
  };
}; 