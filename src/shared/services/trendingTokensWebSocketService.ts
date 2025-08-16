import { TrendingToken } from '@/shared/state/searchTokens/reducer';

// WebSocket data format from the trending tokens stream
export interface WebSocketTrendingToken {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI: string;
  marketcap: number;
  liquidity: number;
  fdv: number;
  price: number;
  price24hChangePercent: number;
  volume24hUSD: number;
  volume24hChangePercent: number;
  rank: number;
}

export interface TrendingTokensWebSocketMessage {
  action: string;
  stream: string;
  data?: WebSocketTrendingToken[];
}

export class TrendingTokensWebSocketService {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;
  private isConnected = false;
  private isConnecting = false;
  private eventListeners: Map<string, Set<(data: any) => void>> = new Map();
  private reconnectTimer: NodeJS.Timeout | null = null;
  private healthCheckTimer: NodeJS.Timeout | null = null;
  private lastMessageTime = 0;

  private readonly WS_URL = 'wss://icm-stream.sendai.fun/ws';
  private readonly HEALTH_CHECK_INTERVAL = 30000; // 30 seconds
  private readonly MESSAGE_TIMEOUT = 60000; // 60 seconds

  constructor() {
    console.log('🚀 Initializing TrendingTokensWebSocketService...');
  }

  /**
   * Transform WebSocket data to match existing TrendingToken interface
   */
  private transformWebSocketData(wsToken: WebSocketTrendingToken): TrendingToken {
    console.log('🔄 Transforming WebSocket token data:', wsToken.symbol, {
      marketcap: wsToken.marketcap,
      liquidity: wsToken.liquidity,
      fdv: wsToken.fdv,
      volume24hUSD: wsToken.volume24hUSD
    });
    
    return {
      address: wsToken.address,
      name: wsToken.name,
      symbol: wsToken.symbol,
      decimals: wsToken.decimals || 9, // Use provided decimals or default
      logoURI: wsToken.logoURI,
      price: wsToken.price,
      priceChange24h: wsToken.price24hChangePercent,
      rank: wsToken.rank,
      liquidity: wsToken.liquidity, // Now available from WebSocket
      volume24hUSD: wsToken.volume24hUSD,
      volume24hChangePercent: wsToken.volume24hChangePercent,
      fdv: wsToken.fdv, // Now available from WebSocket
      marketcap: wsToken.marketcap, // Fixed: use 'marketcap' not 'mc'
    };
  }

  /**
   * Initialize WebSocket connection
   */
  public async connect(): Promise<void> {
    if (this.isConnecting || this.isConnected) {
      console.log('🔄 WebSocket already connecting or connected');
      return;
    }

    this.initWebSocket();
  }

  private initWebSocket() {
    try {
      this.isConnecting = true;
      console.log(`🔌 Attempting to connect to ${this.WS_URL}...`);
      
      // Prefer setting a custom User-Agent when supported (React Native)
      try {
        // Some environments (like React Native) support headers via the 3rd constructor arg
        // Use any-cast to avoid DOM typings limitation
        this.ws = new (WebSocket as any)(this.WS_URL, [], {
          headers: { 'User-Agent': 'PlutoMobile' },
        });
      } catch (e) {
        console.warn('⚠️ WebSocket headers unsupported, falling back without headers');
        this.ws = new WebSocket(this.WS_URL);
      }
      // Guard against null and set handlers on a local reference for type safety
      if (!this.ws) {
        console.error('❌ Failed to initialize WebSocket instance');
        this.isConnecting = false;
        this.attemptReconnect();
        return;
      }

      const wsRef = this.ws;

      wsRef.onopen = () => {
        console.log('✅ Connected to Trending Tokens WebSocket');
        this.isConnected = true;
        this.isConnecting = false;
        this.reconnectAttempts = 0;
        this.lastMessageTime = Date.now();
        
        // Subscribe to trending stream
        this.subscribeToTrendingStream();
        
        // Start health monitoring
        this.startHealthCheck();
        
        // Notify listeners of connection
        this.notifyListeners('connection', { status: 'connected' });
      };

      wsRef.onmessage = (event) => {
        try {
          this.lastMessageTime = Date.now();
          const message: TrendingTokensWebSocketMessage = JSON.parse(event.data);
          this.handleMessage(message);
        } catch (error) {
          console.error('❌ Error parsing WebSocket message:', error);
        }
      };

      wsRef.onclose = (event) => {
        console.log(`🔌 Trending Tokens WebSocket connection closed. Code: ${event.code}, Reason: ${event.reason}`);
        this.isConnected = false;
        this.isConnecting = false;
        this.stopHealthCheck();
        this.notifyListeners('connection', { status: 'disconnected' });
        this.attemptReconnect();
      };

      wsRef.onerror = (error) => {
        console.error('❌ Trending Tokens WebSocket error:', error);
        this.isConnected = false;
        this.isConnecting = false;
        this.notifyListeners('connection', { status: 'error', error });
      };
    } catch (error) {
      console.error('❌ Error initializing WebSocket:', error);
      this.isConnecting = false;
      this.attemptReconnect();
    }
  }

  private subscribeToTrendingStream() {
    if (this.ws?.readyState === WebSocket.OPEN) {
      const subscriptionMessage = JSON.stringify({
        action: 'subscribe',
        stream: 'trending'
      });
      
      console.log('📤 Subscribing to trending stream:', subscriptionMessage);
      this.ws.send(subscriptionMessage);
    }
  }

  private handleMessage(message: TrendingTokensWebSocketMessage) {
    
    // Check if this message is for trending service
    // Format 1: {"action": "trending_update", "data": [...]}
    // Format 2: {"stream": "trending", "data": [...], "timestamp": "..."}
    if (!message || typeof message !== 'object') {
      console.log('⏭️ Invalid message format');
      return;
    }
    
    // Handle new stream format (current WebSocket format)
    if ('stream' in message && message.stream === 'trending' && message.data) {
      console.log(`📊 Received trending stream update with ${message.data.length} tokens`);
      
      // Transform WebSocket data to TrendingToken format
      const transformedTokens = message.data.map((token: any) => this.transformWebSocketData(token));
      // Notify listeners with transformed data
      this.notifyListeners('trending_update', transformedTokens);
      return;
    }
    
    // Handle legacy action format
    if ('action' in message) {
      console.log('📨 Received trending WebSocket message:', message.action);
      
      // Handle subscription confirmation
      if (message.action === 'subscribed') {
        console.log('✅ Successfully subscribed to trending stream');
        return;
      }
      
      // Handle trending data updates
      if (message.action === 'trending_update' && message.data) {
        console.log(`📊 Received trending update with ${message.data.length} tokens`);
        
        // Transform WebSocket data to TrendingToken format
        const transformedTokens = message.data.map((token: any) => this.transformWebSocketData(token));
        // Notify listeners with transformed data
        this.notifyListeners('trending_update', transformedTokens);
        return;
      }
      
      console.log('⚠️ Unknown trending action:', message.action, 'data:', message.data);
      return;
    }
    
    // Not a trending message - might be token details or other
    console.log('⏭️ Message not for trending service, might be token details');
  }

  private startHealthCheck() {
    this.stopHealthCheck(); // Clear any existing timer
    
    this.healthCheckTimer = setInterval(() => {
      const timeSinceLastMessage = Date.now() - this.lastMessageTime;
      
      if (timeSinceLastMessage > this.MESSAGE_TIMEOUT) {
        console.warn('⚠️ No messages received for 60 seconds, connection may be stale');
        this.notifyListeners('connection', { status: 'stale' });
        
        // Force reconnection if no messages for too long
        this.disconnect();
        this.attemptReconnect();
      }
    }, this.HEALTH_CHECK_INTERVAL);
  }

  private stopHealthCheck() {
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer);
      this.healthCheckTimer = null;
    }
  }

  private attemptReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('❌ Max reconnection attempts reached');
      this.notifyListeners('connection', { status: 'failed' });
      return;
    }

    // Clear any existing reconnect timer
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }

    const delay = Math.min(this.reconnectDelay * Math.pow(2, this.reconnectAttempts), 30000);
    this.reconnectAttempts++;

    console.log(`🔄 Attempting reconnection ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${delay}ms`);
    this.notifyListeners('connection', { status: 'reconnecting', attempt: this.reconnectAttempts });

    this.reconnectTimer = setTimeout(() => {
      this.initWebSocket();
    }, delay);
  }

  /**
   * Disconnect WebSocket
   */
  public disconnect() {
    console.log('🔌 Disconnecting Trending Tokens WebSocket...');
    
    this.stopHealthCheck();
    
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    
    this.isConnected = false;
    this.isConnecting = false;
    this.reconnectAttempts = 0;
  }

  /**
   * Add event listener
   */
  public addEventListener(event: string, listener: (data: any) => void) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners.get(event)!.add(listener);
  }

  /**
   * Remove event listener
   */
  public removeEventListener(event: string, listener: (data: any) => void) {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.delete(listener);
      if (listeners.size === 0) {
        this.eventListeners.delete(event);
      }
    }
  }

  /**
   * Notify all listeners for an event
   */
  private notifyListeners(event: string, data: any) {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.forEach(listener => {
        try {
          listener(data);
        } catch (error) {
          console.error(`Error in WebSocket ${event} listener:`, error);
        }
      });
    }
  }

  /**
   * Check if WebSocket is connected
   */
  public isWebSocketConnected(): boolean {
    return this.isConnected && this.ws?.readyState === WebSocket.OPEN;
  }

  /**
   * Check if WebSocket is healthy (connected and receiving messages)
   */
  public isHealthy(): boolean {
    if (!this.isWebSocketConnected()) {
      return false;
    }
    
    const timeSinceLastMessage = Date.now() - this.lastMessageTime;
    return timeSinceLastMessage < this.MESSAGE_TIMEOUT;
  }

  /**
   * Get connection status
   */
  public getConnectionStatus(): 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'stale' {
    if (!this.isConnected && !this.isConnecting && this.reconnectAttempts === 0) {
      return 'disconnected';
    }
    if (this.isConnecting || (this.reconnectAttempts > 0 && this.reconnectAttempts < this.maxReconnectAttempts)) {
      return this.isConnecting ? 'connecting' : 'reconnecting';
    }
    if (this.isConnected && this.isHealthy()) {
      return 'connected';
    }
    if (this.isConnected && !this.isHealthy()) {
      return 'stale';
    }
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      return 'failed';
    }
    return 'disconnected';
  }

  /**
   * Force reconnection
   */
  public forceReconnect() {
    console.log('🔄 Force reconnecting WebSocket...');
    this.reconnectAttempts = 0;
    this.disconnect();
    this.connect();
  }
}

// Singleton instance
export const trendingTokensWebSocketService = new TrendingTokensWebSocketService();

// Ensure WebSocket is available in React Native
if (typeof WebSocket === 'undefined') {
  console.error('❌ WebSocket is not available in this environment');
} else {
  console.log('✅ WebSocket is available for trending tokens');
} 