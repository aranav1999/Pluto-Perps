import { getSymbolByMarketIndex } from '@/shared/config/markets';

export interface DriftOrderbookData {
  bids: Array<[number, number]>; // [price, size]
  asks: Array<[number, number]>; // [price, size]
  slot: number;
  marketIndex: number;
  marketType: 'perp' | 'spot';
}

export interface DriftTradeData {
  type: 'update';
  candle: {
    symbol: string;
    resolution: string;
    ts: number;
    fillOpen: number;
    fillHigh: number;
    fillClose: number;
    fillLow: number;
    oracleOpen: number;
    oracleHigh: number;
    oracleClose: number;
    oracleLow: number;
    quoteVolume: number;
    baseVolume: number;
    lastTradeTs: number;
    lastFillRecordId: string;
  };
  trades: Array<{
    symbol: string;
    fillRecordId: string;
    slot: number;
    actionExplanation: string;
    marketType: string;
    takerOrderDirection: string;
    createdAt: number;
    makerRebate: number;
    quoteAssetAmountSurplus: number;
    makerFee: number;
    takerOrderCumulativeQuoteAssetAmountFilled: number;
    referrerReward: number;
    action: string;
    takerExistingQuoteEntryAmount: number;
    bitFlags: number;
    takerOrderId: number;
    taker: string;
    oraclePrice: number;
    quoteAssetAmountFilled: number;
    makerOrderBaseAssetAmount: number;
    txSigIndex: number;
    takerFee: number;
    marketFilter: string;
    makerOrderCumulativeQuoteAssetAmountFilled: number;
    spotFulfillmentMethodFee: number;
    maker: string | null;
    takerOrderBaseAssetAmount: number;
    makerOrderId: number | null;
    makerOrderCumulativeBaseAssetAmountFilled: number;
    takerOrderCumulativeBaseAssetAmountFilled: number;
    baseAssetAmountFilled: number;
    makerOrderDirection: string | null;
    txSig: string;
    filler: string;
    marketIndex: number;
    entity: string;
    fillerReward: number;
    ts: number;
    price: number;
  }>;
}

export interface DriftWebSocketMessage {
  channel: string;
  data: DriftOrderbookData | DriftTradeData | any;
  marketType: 'perp' | 'spot';
  market: string;
}

export class DriftWebSocketService {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;
  private isConnected = false;
  private subscriptions = new Set<string>();
  private eventListeners: Map<string, Set<(data: any) => void>> = new Map();

  private readonly WS_URL = 'wss://dlob.drift.trade/ws';

  constructor() {
    console.log('🚀 Initializing DriftWebSocketService...');
    // this.initWebSocket();
  }

  // private initWebSocket() {
  //   try {
  //     console.log(`🔌 Attempting to connect to ${this.WS_URL}...`);
  //     this.ws = new WebSocket(this.WS_URL);
      
  //     this.ws.onopen = () => {
  //       console.log('✅ Connected to Drift WebSocket');
  //       this.isConnected = true;
  //       this.reconnectAttempts = 0;
        
  //       // Re-subscribe to all previous subscriptions
  //       console.log(`📋 Re-subscribing to ${this.subscriptions.size} existing subscriptions`);
  //       this.subscriptions.forEach(subscription => {
  //         if (this.ws?.readyState === WebSocket.OPEN) {
  //           console.log(`📤 Sending subscription: ${subscription}`);
  //           this.ws.send(subscription);
  //         }
  //       });
  //     };

  //     this.ws.onmessage = (event) => {
  //       try {
  //         const rawMessage = JSON.parse(event.data);
          
  //         // Parse the message based on actual Drift WebSocket format
  //         const parsedMessage = this.parseWebSocketMessage(rawMessage);
          
  //         if (parsedMessage) {
  //           this.handleMessage(parsedMessage);
  //         } else {
  //           console.log('❌ Could not parse message format');
  //         }
  //       } catch (error) {
  //         console.error('❌ Error parsing WebSocket message:', error);
  //         console.error('Raw message:', event.data);
  //       }
  //     };

  //     this.ws.onclose = (event) => {
  //       console.log(`🔌 Drift WebSocket connection closed. Code: ${event.code}, Reason: ${event.reason}`);
  //       this.isConnected = false;
  //       this.attemptReconnect();
  //     };

  //     this.ws.onerror = (error) => {
  //       console.error('❌ Drift WebSocket error:', error);
  //       this.isConnected = false;
  //     };
  //   } catch (error) {
  //     console.error('❌ Error initializing WebSocket:', error);
  //     this.attemptReconnect();
  //   }
  // }

  // private parseWebSocketMessage(rawMessage: any): DriftWebSocketMessage | null {
  //   // Handle heartbeat messages
  //   if (rawMessage.channel === 'heartbeat') {
  //     return {
  //       channel: 'heartbeat',
  //       data: rawMessage,
  //       marketType: 'perp', // Default for heartbeat
  //       market: 'heartbeat'
  //     };
  //   }

  //   // Handle subscription confirmation messages
  //   if (rawMessage.type === 'subscription') {
  //     console.log('✅ Subscription confirmed:', rawMessage.message);
  //     return null; // Don't forward subscription confirmations to listeners
  //   }

  //   // Handle new Drift WebSocket format (candle updates with trades)
  //   if (rawMessage.type === 'update' && rawMessage.candle && rawMessage.candle.symbol) {
  //     const symbol = rawMessage.candle.symbol;
  //     const marketType = symbol.includes('-PERP') ? 'perp' : 'spot';
      
  //     console.log(`📊 Received candle update for ${symbol}`);
      
  //     return {
  //       channel: 'trades',
  //       data: rawMessage,
  //       marketType: marketType as 'perp' | 'spot',
  //       market: symbol
  //     };
  //   }

  //   // Handle individual trade messages (if they come separately)
  //   if (rawMessage.symbol && rawMessage.price && rawMessage.baseAssetAmountFilled) {
  //     const symbol = rawMessage.symbol;
  //     const marketType = symbol.includes('-PERP') ? 'perp' : 'spot';
      
  //     console.log(`💱 Received individual trade for ${symbol}: $${rawMessage.price}`);
      
  //     return {
  //       channel: 'trades',
  //       data: rawMessage,
  //       marketType: marketType as 'perp' | 'spot',
  //       market: symbol
  //     };
  //   }

  //   // Handle channel-based messages (e.g., trades_perp_0, orderbook_perp_0)
  //   if (rawMessage.channel && typeof rawMessage.channel === 'string') {
  //     const channelParts = rawMessage.channel.split('_');
      
  //     if (channelParts.length >= 3) {
  //       const [channelType, marketType, marketIndex] = channelParts;
        
  //       // Map market index to market name using centralized mapping
  //       const marketIndexNum = parseInt(marketIndex);
  //       const symbol = getSymbolByMarketIndex(marketIndexNum);
        
  //       const marketName = symbol || `${marketType.toUpperCase()}-${marketIndex}`;
        
  //       return {
  //         channel: channelType,
  //         data: rawMessage.data || rawMessage,
  //         marketType: marketType as 'perp' | 'spot',
  //         market: marketName
  //       };
  //     }
  //   }

  //   // Handle legacy format (if any)
  //   if (rawMessage.marketType && rawMessage.market) {
  //     return {
  //       channel: rawMessage.channel || 'unknown',
  //       data: rawMessage.data || rawMessage,
  //       marketType: rawMessage.marketType,
  //       market: rawMessage.market
  //     };
  //   }

  //   console.log('⚠️ Unhandled message format:', rawMessage);
  //   return null;
  // }

  // private handleMessage(message: DriftWebSocketMessage) {
  //   const eventKey = `${message.channel}_${message.marketType}_${message.market}`;
  //   const listeners = this.eventListeners.get(eventKey);
    
  //   // Parse the data field if it's a JSON string (which it often is)
  //   let parsedData = message.data;
  //   if (typeof message.data === 'string') {
  //     try {
  //       parsedData = JSON.parse(message.data);
  //     } catch (error) {
  //       console.error('❌ Failed to parse data JSON string:', error);
  //     }
  //   }
    
  //   if (listeners) {
  //     listeners.forEach(listener => {
  //       try {
  //         listener(parsedData);  // Pass the parsed data instead of raw data
  //       } catch (error) {
  //         console.error('Error in WebSocket message handler:', error);
  //       }
  //     });
  //   }

  //   // Also trigger generic channel listeners
  //   const channelListeners = this.eventListeners.get(message.channel);
  //   if (channelListeners) {
  //     channelListeners.forEach(listener => {
  //       try {
  //         listener({ ...message, data: parsedData });  // Pass parsed data here too
  //       } catch (error) {
  //         console.error('Error in WebSocket channel handler:', error);
  //       }
  //     });
  //   }
  // }

  // private attemptReconnect() {
  //   if (this.reconnectAttempts < this.maxReconnectAttempts) {
  //     const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts);
  //     console.log(`Attempting to reconnect in ${delay}ms...`);
      
  //     setTimeout(() => {
  //       this.reconnectAttempts++;
  //       this.initWebSocket();
  //     }, delay);
  //   } else {
  //     console.error('Max reconnection attempts reached');
  //   }
  // }

  // public subscribeToOrderbook(marketType: 'perp' | 'spot', market: string) {
  //   const subscription = JSON.stringify({
  //     type: 'subscribe',
  //     marketType,
  //     channel: 'orderbook',
  //     market,
  //   });

  //   // Check if already subscribed to prevent duplicate subscriptions
  //   if (this.subscriptions.has(subscription)) {
  //     console.log(`Already subscribed to orderbook: ${marketType} ${market}`);
  //     return;
  //   }

  //   this.subscriptions.add(subscription);

  //   if (this.ws?.readyState === WebSocket.OPEN) {
  //     this.ws.send(subscription);
  //     console.log(`Subscribed to orderbook: ${marketType} ${market}`);
  //   } else {
  //     console.log(`Queued subscription for orderbook: ${marketType} ${market} (WebSocket not ready)`);
  //   }
  // }

  public subscribeToTrades(marketType: 'perp' | 'spot', market: string) {
    const subscription = JSON.stringify({
      type: 'subscribe',
      marketType,
      channel: 'trades',
      market,
    });

    console.log(`🔔 Attempting to subscribe to trades: ${marketType} ${market}`);
    console.log(`📜 Subscription message: ${subscription}`);

    // Check if already subscribed to prevent duplicate subscriptions
    if (this.subscriptions.has(subscription)) {
      console.log(`⚠️ Already subscribed to trades: ${marketType} ${market}`);
      return;
    }

    this.subscriptions.add(subscription);

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(subscription);
      console.log(`✅ Subscribed to trades: ${marketType} ${market}`);
      
      // Set up a timeout to check if we're actually receiving data
      setTimeout(() => {
        console.log(`⏰ Checking if data is flowing for ${market}...`);
        // If no data after 10 seconds, log a warning
        console.log(`📊 If no trade data appears, the endpoint might not be sending real-time trades for ${market}`);
      }, 10000);
      
    } else {
      console.log(`⏳ Queued subscription for trades: ${marketType} ${market} (WebSocket not ready)`);
      console.log(`📊 WebSocket state: ${this.getConnectionState()}`);
    }
  }

  // public unsubscribeFromOrderbook(marketType: 'perp' | 'spot', market: string) {
  //   const subscribeMsg = JSON.stringify({
  //     type: 'subscribe',
  //     marketType,
  //     channel: 'orderbook',
  //     market,
  //   });

  //   // Only unsubscribe if actually subscribed
  //   if (!this.subscriptions.has(subscribeMsg)) {
  //     console.log(`Not subscribed to orderbook: ${marketType} ${market} - skipping unsubscribe`);
  //     return;
  //   }

  //   const unsubscribeMsg = JSON.stringify({
  //     type: 'unsubscribe',
  //     marketType,
  //     channel: 'orderbook',
  //     market,
  //   });

  //   // Remove from subscriptions
  //   this.subscriptions.delete(subscribeMsg);

  //   if (this.ws?.readyState === WebSocket.OPEN) {
  //     this.ws.send(unsubscribeMsg);
  //     console.log(`Unsubscribed from orderbook: ${marketType} ${market}`);
  //   } else {
  //     console.log(`Queued unsubscription from orderbook: ${marketType} ${market} (WebSocket not ready)`);
  //   }
  // }

  public unsubscribeFromTrades(marketType: 'perp' | 'spot', market: string) {
    const subscribeMsg = JSON.stringify({
      type: 'subscribe',
      marketType,
      channel: 'trades',
      market,
    });

    // Only unsubscribe if actually subscribed
    if (!this.subscriptions.has(subscribeMsg)) {
      console.log(`Not subscribed to trades: ${marketType} ${market} - skipping unsubscribe`);
      return;
    }

    const unsubscribeMsg = JSON.stringify({
      type: 'unsubscribe',
      marketType,
      channel: 'trades',
      market,
    });

    // Remove from subscriptions
    this.subscriptions.delete(subscribeMsg);

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(unsubscribeMsg);
      console.log(`Unsubscribed from trades: ${marketType} ${market}`);
    } else {
      console.log(`Queued unsubscription from trades: ${marketType} ${market} (WebSocket not ready)`);
    }
  }

  public addEventListener(event: string, listener: (data: any) => void) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners.get(event)!.add(listener);
  }

  public removeEventListener(event: string, listener: (data: any) => void) {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.delete(listener);
      if (listeners.size === 0) {
        this.eventListeners.delete(event);
      }
    }
  }

  public isWebSocketConnected(): boolean {
    return this.isConnected && this.ws?.readyState === WebSocket.OPEN;
  }

  public disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
    this.subscriptions.clear();
    this.eventListeners.clear();
  }

  public getConnectionState(): string {
    if (!this.ws) return 'DISCONNECTED';
    
    switch (this.ws.readyState) {
      case WebSocket.CONNECTING:
        return 'CONNECTING';
      case WebSocket.OPEN:
        return 'OPEN';
      case WebSocket.CLOSING:
        return 'CLOSING';
      case WebSocket.CLOSED:
        return 'CLOSED';
      default:
        return 'UNKNOWN';
    }
  }

  // public forceReconnect() {
  //   console.log('🔄 Force reconnecting WebSocket...');
  //   this.disconnect();
  //   this.reconnectAttempts = 0;
  //   setTimeout(() => {
  //     this.initWebSocket();
  //   }, 1000);
  // }

  public getSubscribedMarkets(): Set<string> {
    return new Set(this.subscriptions);
  }
}

// Singleton instance
export const driftWebSocketService = new DriftWebSocketService();

// Ensure WebSocket is available in React Native
if (typeof WebSocket === 'undefined') {
  console.error('❌ WebSocket is not available in this environment');
} else {
  console.log('✅ WebSocket is available');
} 