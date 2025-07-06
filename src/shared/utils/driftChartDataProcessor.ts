import { DriftOrderbookData, DriftTradeData } from '../services/driftWebSocketService';

export interface CandlestickData {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface VolumeData {
  time: number;
  volume: number;
  color: string;
}

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
}

export interface ProcessedOrderBook {
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  spread: number;
  midPrice: number;
}

export class DriftChartDataProcessor {
  private candlestickData: Map<string, CandlestickData[]> = new Map();
  private lastPrice: Map<string, number> = new Map();
  private candleInterval: number = 60000; // 1 minute in milliseconds
  private volumeAccumulator: Map<string, Map<number, number>> = new Map();

  constructor(candleInterval: number = 60000) {
    this.candleInterval = candleInterval;
  }

  /**
   * Process trade data and update candlestick data
   */
  public processTrade(
    marketKey: string,
    tradeData: any
  ): CandlestickData | null {
    console.log('🔄 Processing trade data:', tradeData);
    
    // Handle the new Drift WebSocket format with candle and trades
    if (tradeData.type === 'update' && tradeData.candle && typeof tradeData.candle === 'object') {
      const candleData = tradeData.candle;
      
      // Extract candle information - prefer fill prices over oracle prices
      const timestamp = candleData.ts ? candleData.ts * 1000 : Date.now(); // Convert to milliseconds
      const open = candleData.fillOpen;
      const high = candleData.fillHigh;
      const low = candleData.fillLow;
      const close = candleData.fillClose;
      const volume = candleData.baseVolume;
      
      console.log(`📊 Processing candle: ${candleData.symbol}, O:${open}, H:${high}, L:${low}, C:${close}, V:${volume}`);
      
      // Skip processing if essential data is missing
      if (!close || close === 0 || !volume || volume === 0) {
        console.log(`❌ Skipping candle: missing close (${close}) or volume (${volume})`);
        return null;
      }
      
      // Create candle directly from the provided data
      const processedCandle: CandlestickData = {
        time: timestamp,
        open,
        high,
        low,
        close,
        volume,
      };
      
      // Get or create candlestick data array for this market
      if (!this.candlestickData.has(marketKey)) {
        this.candlestickData.set(marketKey, []);
      }
      
      const candles = this.candlestickData.get(marketKey)!;
      
      // Check if we already have a candle for this timestamp
      const existingIndex = candles.findIndex(c => c.time === timestamp);
      
      if (existingIndex >= 0) {
        // Update existing candle
        candles[existingIndex] = processedCandle;
        console.log(`🔄 Updated existing candle: $${close.toFixed(4)}, vol: ${volume.toFixed(2)}`);
      } else {
        // Add new candle
        candles.push(processedCandle);
        
        // Sort candles by time
        candles.sort((a, b) => a.time - b.time);
        
        // Keep only last 1000 candles to prevent memory issues
        if (candles.length > 1000) {
          candles.splice(0, candles.length - 1000);
        }
        
        console.log(`🆕 New candle added: $${close.toFixed(4)}, vol: ${volume.toFixed(2)}`);
      }
      
      // Update last price
      this.lastPrice.set(marketKey, close);
      
      console.log(`✅ Candle processed: $${close.toFixed(4)}, vol: ${volume.toFixed(2)}, total: ${candles.length}`);
      
      return processedCandle;
    }
    
    // Handle individual trade messages (need to aggregate into candles)
    const timestamp = tradeData.ts ? tradeData.ts * 1000 : Date.now(); // Convert to milliseconds
    const price = tradeData.price || tradeData.oraclePrice || 0;
    const size = tradeData.baseAssetAmountFilled || tradeData.size || 0;
    
    console.log(`📊 Processing individual trade: symbol=${tradeData.symbol}, ts=${timestamp}, price=${price}, size=${size}`);
    
    // Skip processing if essential data is missing
    if (!price || !size) {
      console.log(`❌ Skipping trade: missing price (${price}) or size (${size})`);
      return null;
    }
    
    // Calculate candle timestamp (rounded to interval)
    const candleTime = Math.floor(timestamp / this.candleInterval) * this.candleInterval;
    
    console.log(`🕐 Trade timestamp: ${timestamp}, Candle time: ${candleTime}, Interval: ${this.candleInterval}`);
    
    // Get or create candlestick data array for this market
    if (!this.candlestickData.has(marketKey)) {
      this.candlestickData.set(marketKey, []);
      console.log(`📊 Created new candlestick data array for market: ${marketKey}`);
    }
    
    const candles = this.candlestickData.get(marketKey)!;
    
    // Find existing candle or create new one
    let currentCandle = candles.find(c => c.time === candleTime);
    
    if (!currentCandle) {
      // Create new candle
      currentCandle = {
        time: candleTime,
        open: price,
        high: price,
        low: price,
        close: price,
        volume: size,
      };
      candles.push(currentCandle);
      
      // Sort candles by time
      candles.sort((a, b) => a.time - b.time);
      
      // Keep only last 1000 candles to prevent memory issues
      if (candles.length > 1000) {
        candles.splice(0, candles.length - 1000);
      }
      
      console.log(`🆕 New candle created for ${marketKey}: $${price.toFixed(4)}, vol: ${size.toFixed(2)}, time: ${new Date(candleTime).toISOString()}`);
    } else {
      // Update existing candle
      currentCandle.high = Math.max(currentCandle.high, price);
      currentCandle.low = Math.min(currentCandle.low, price);
      currentCandle.close = price;
      currentCandle.volume += size;
      
      console.log(`🔄 Candle updated for ${marketKey}: $${price.toFixed(4)}, vol: ${currentCandle.volume.toFixed(2)}`);
    }
    
    // Update last price
    this.lastPrice.set(marketKey, price);
    
    console.log(`✅ Trade processed for ${marketKey}: $${price.toFixed(4)}, total candles: ${candles.length}`);
    
    return currentCandle;
  }

  /**
   * Process orderbook data
   */
  public processOrderBook(orderbookData: DriftOrderbookData): ProcessedOrderBook {
    const bids = this.processOrderBookSide(orderbookData.bids, 'bid');
    const asks = this.processOrderBookSide(orderbookData.asks, 'ask');
    
    const bestBid = bids.length > 0 ? bids[0].price : 0;
    const bestAsk = asks.length > 0 ? asks[0].price : 0;
    
    const spread = bestAsk - bestBid;
    const midPrice = (bestBid + bestAsk) / 2;
    
    return {
      bids,
      asks,
      spread,
      midPrice,
    };
  }

  /**
   * Process one side of the orderbook
   */
  private processOrderBookSide(
    levels: Array<[number, number]>,
    side: 'bid' | 'ask'
  ): OrderBookLevel[] {
    const processed: OrderBookLevel[] = [];
    let runningTotal = 0;
    
    // Sort levels (bids descending, asks ascending)
    const sortedLevels = [...levels].sort((a, b) => {
      return side === 'bid' ? b[0] - a[0] : a[0] - b[0];
    });
    
    sortedLevels.forEach(([price, size]) => {
      runningTotal += size;
      processed.push({
        price,
        size,
        total: runningTotal,
      });
    });
    
    return processed;
  }

  /**
   * Get candlestick data for a specific market
   */
  public getCandlestickData(marketKey: string): CandlestickData[] {
    return this.candlestickData.get(marketKey) || [];
  }

  /**
   * Get volume data for a specific market
   */
  public getVolumeData(marketKey: string): VolumeData[] {
    const candles = this.getCandlestickData(marketKey);
    return candles.map(candle => ({
      time: candle.time,
      volume: candle.volume,
      color: candle.close >= candle.open ? '#22c55e' : '#ef4444',
    }));
  }

  /**
   * Get last price for a specific market
   */
  public getLastPrice(marketKey: string): number | null {
    return this.lastPrice.get(marketKey) || null;
  }

  /**
   * Get price change percentage
   */
  public getPriceChangePercent(marketKey: string): number {
    const candles = this.getCandlestickData(marketKey);
    if (candles.length < 2) return 0;
    
    const latestCandle = candles[candles.length - 1];
    const previousCandle = candles[candles.length - 2];
    
    return ((latestCandle.close - previousCandle.close) / previousCandle.close) * 100;
  }

  /**
   * Get 24h volume
   */
  public get24hVolume(marketKey: string): number {
    const now = Date.now();
    const yesterday = now - 24 * 60 * 60 * 1000;
    
    const candles = this.getCandlestickData(marketKey);
    return candles
      .filter(candle => candle.time >= yesterday)
      .reduce((total, candle) => total + candle.volume, 0);
  }

  /**
   * Get 24h high
   */
  public get24hHigh(marketKey: string): number {
    const now = Date.now();
    const yesterday = now - 24 * 60 * 60 * 1000;
    
    const candles = this.getCandlestickData(marketKey);
    const recent24h = candles.filter(candle => candle.time >= yesterday);
    
    return recent24h.length > 0 
      ? Math.max(...recent24h.map(candle => candle.high))
      : 0;
  }

  /**
   * Get 24h low
   */
  public get24hLow(marketKey: string): number {
    const now = Date.now();
    const yesterday = now - 24 * 60 * 60 * 1000;
    
    const candles = this.getCandlestickData(marketKey);
    const recent24h = candles.filter(candle => candle.time >= yesterday);
    
    return recent24h.length > 0 
      ? Math.min(...recent24h.map(candle => candle.low))
      : 0;
  }

  /**
   * Clear data for a specific market
   */
  public clearMarketData(marketKey: string): void {
    this.candlestickData.delete(marketKey);
    this.volumeAccumulator.delete(marketKey);
    this.lastPrice.delete(marketKey);
  }

  /**
   * Clear all data
   */
  public clearAllData(): void {
    this.candlestickData.clear();
    this.volumeAccumulator.clear();
    this.lastPrice.clear();
  }

  /**
   * Set candle interval
   */
  public setCandleInterval(interval: number): void {
    this.candleInterval = interval;
  }

  /**
   * Get candle interval
   */
  public getCandleInterval(): number {
    return this.candleInterval;
  }
} 