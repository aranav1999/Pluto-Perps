// Actual WebSocket data format from the token details stream
export interface WebSocketTokenStats {
  priceChange: number;
  liquidityChange: number;
  volumeChange: number;
  buyVolume: number;
  sellVolume: number;
  buyOrganicVolume: number;
  sellOrganicVolume: number;
  numBuys: number;
  numSells: number;
  numTraders: number;
  numOrganicBuyers: number;
  numNetBuyers: number;
  holderChange: number;
}

export interface WebSocketTokenAudit {
  mintAuthorityDisabled: boolean;
  freezeAuthorityDisabled: boolean;
  topHoldersPercentage: number;
}

export interface WebSocketTokenDetails {
  id: string;
  name: string;
  symbol: string;
  icon: string;
  decimals: number;
  dev: string;
  circSupply: number;
  totalSupply: number;
  tokenProgram: string;
  holderCount: number;
  audit: WebSocketTokenAudit;
  organicScore: number;
  organicScoreLabel: string;
  isVerified: boolean;
  cexes: string[];
  tags: string[];
  fdv: number;
  mcap: number;
  usdPrice: number;
  priceBlockId: number;
  liquidity: number;
  stats5m: WebSocketTokenStats;
  stats1h: WebSocketTokenStats;
  stats6h: WebSocketTokenStats;
  stats24h: WebSocketTokenStats;
  ctLikes: number;
  smartCtLikes: number;
  updatedAt: string;
}

export interface TokenDetailsWebSocketMessage {
  stream: string;
  data: Record<string, WebSocketTokenDetails>;
  timestamp: string;
}

export interface SubscriptionMessage {
  action: string;
  stream: string;
  addresses?: string[];
}

export class TokenDetailsWebSocketService {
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
  private subscribedTokens = new Set<string>();
  private tokenData = new Map<string, WebSocketTokenDetails>();

  private readonly WS_URL = 'wss://icm-stream.sendai.fun/ws';
  private readonly HEALTH_CHECK_INTERVAL = 30000; // 30 seconds
  private readonly MESSAGE_TIMEOUT = 60000; // 60 seconds

  constructor() {
    console.log('🚀 Initializing TokenDetailsWebSocketService...');
  }

  /**
   * Transform WebSocket data to our application format
   */
  private transformWebSocketData(address: string, wsToken: WebSocketTokenDetails): WebSocketTokenDetails {
    // Add debug logging to track data transformation
    console.log(`🔄 Transforming WebSocket data for token ${address}:`, {
      symbol: wsToken.symbol,
      price: wsToken.usdPrice,
      volume24h: wsToken.stats24h ? wsToken.stats24h.buyVolume + wsToken.stats24h.sellVolume : 0,
      authorities: wsToken.audit
    });
    
    // Return the token data as is, since it already matches our new interface
    return wsToken;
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
        console.log('✅ Connected to Token Details WebSocket');
        this.isConnected = true;
        this.isConnecting = false;
        this.reconnectAttempts = 0;
        this.lastMessageTime = Date.now();
        
        // Re-subscribe to all existing tokens
        this.resubscribeToTokens();
        
        // Start health monitoring
        this.startHealthCheck();
        
        // Notify listeners of connection
        this.notifyListeners('connection', { status: 'connected' });
      };

      wsRef.onmessage = (event) => {
        try {
          this.lastMessageTime = Date.now();
          const message = JSON.parse(event.data);
          this.handleMessage(message);
        } catch (error) {
          console.error('❌ Error parsing token details WebSocket message:', error);
        }
      };

      wsRef.onclose = (event) => {
        console.log(`🔌 Token Details WebSocket connection closed. Code: ${event.code}, Reason: ${event.reason}`);
        this.isConnected = false;
        this.isConnecting = false;
        this.stopHealthCheck();
        this.notifyListeners('connection', { status: 'disconnected' });
        this.attemptReconnect();
      };

      wsRef.onerror = (error) => {
        console.error('❌ Token Details WebSocket error:', error);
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

  private resubscribeToTokens() {
    if (this.subscribedTokens.size > 0) {
      console.log(`📋 Re-subscribing to ${this.subscribedTokens.size} tokens...`);
      
      // Send subscription for all tokens at once for better performance
      const subscriptionMessage = JSON.stringify({
        action: 'subscribe',
        stream: 'tokens',
        addresses: Array.from(this.subscribedTokens)
      });
      
      if (this.ws?.readyState === WebSocket.OPEN) {
        console.log('📤 Sending bulk resubscription for tokens:', Array.from(this.subscribedTokens));
        this.ws.send(subscriptionMessage);
      } else {
        console.warn('⚠️ Cannot resubscribe - WebSocket not open');
      }
    }
  }

  /**
   * Subscribe to a specific token for real-time updates
   */
  public subscribeToToken(address: string, logSubscription: boolean = true): void {
    if (!address) return;

    if (this.subscribedTokens.has(address)) {
      if (logSubscription) {
        console.log(`🔄 Already subscribed to token: ${address}`);
      }
      return;
    }

    if (this.ws?.readyState === WebSocket.OPEN) {
      const subscriptionMessage = JSON.stringify({
        action: 'subscribe',
        stream: 'tokens',
        addresses: [address]
      });
      
      if (logSubscription) {
        console.log('📤 Subscribing to token details:', address);
      }
      this.ws.send(subscriptionMessage);
      this.subscribedTokens.add(address);
    } else {
      // Queue subscription for when connection is ready
      this.subscribedTokens.add(address);
      if (logSubscription) {
        console.log('📋 Queued token details subscription:', address);
      }
    }
  }

  /**
   * Unsubscribe from a specific token
   */
  public unsubscribeFromToken(address: string): void {
    if (!address || !this.subscribedTokens.has(address)) return;

    if (this.ws?.readyState === WebSocket.OPEN) {
      const unsubscriptionMessage = JSON.stringify({
        action: 'unsubscribe',
        stream: 'tokens',
        addresses: [address]
      });
      
      console.log('📤 Unsubscribing from token:', address);
      this.ws.send(unsubscriptionMessage);
    }
    
    this.subscribedTokens.delete(address);
  }

    private handleMessage(message: any) {
    // Check if this looks like our expected message format
    if (message && typeof message === 'object' && message.stream === 'tokens' && message.data) {
      console.log(`📨 Received token details WebSocket message with ${Object.keys(message.data).length} tokens`);
      
      // Process each token in the data object
      Object.entries(message.data).forEach(([address, tokenData]: [string, any]) => {
        // Only process if this token is in our subscribed list
        if (this.subscribedTokens.has(address)) {
          console.log(`📊 Processing update for subscribed token: ${address}`);
          
          // Transform WebSocket data
          const transformedToken = this.transformWebSocketData(address, tokenData);
          
          // Store token data
          this.tokenData.set(address, transformedToken);
          
          // Notify listeners with transformed data
          const dataWithAddress = { address, ...transformedToken };
          this.notifyListeners('token_update', dataWithAddress);
          this.notifyListeners(`token_update_${address}`, dataWithAddress);
          
          console.log(`✅ Notified listeners for token ${address}`);
        } else {
          console.log(`⏭️ Skipping unsubscribed token: ${address}`);
        }
      });
    } else {
      console.log('❌ Received unexpected message format:', message);
    }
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
   * Disconnect from WebSocket
   */
  public disconnect(): void {
    console.log('🔌 Disconnecting from Token Details WebSocket...');
    
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    
    this.isConnected = false;
    this.isConnecting = false;
    this.subscribedTokens.clear();
    
    this.stopHealthCheck();
    
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  /**
   * Force reconnection
   */
  public forceReconnect(): void {
    console.log('🔄 Force reconnecting Token Details WebSocket...');
    this.reconnectAttempts = 0;
    this.disconnect();
    this.connect();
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
   * Check if connection is healthy
   */
  public isHealthy(): boolean {
    if (!this.isConnected) return false;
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
   * Get currently subscribed tokens
   */
  public getSubscribedTokens(): Set<string> {
    return new Set(this.subscribedTokens);
  }

  /**
   * Debug utility: Get current token data
   */
  public getTokenData(address: string): WebSocketTokenDetails | null {
    return this.tokenData.get(address) || null;
  }

  /**
   * Debug utility: Get all stored token data
   */
  public getAllTokenData(): Map<string, WebSocketTokenDetails> {
    return new Map(this.tokenData);
  }

  /**
   * Debug utility: Force data refresh for a token
   */
  public debugRefreshToken(address: string): void {
    console.log(`🔄 Debug: Forcing refresh for token ${address}`);
    this.unsubscribeFromToken(address);
    setTimeout(() => {
      this.subscribeToToken(address);
    }, 1000);
  }

  /**
   * Debug utility: Get connection info
   */
  public getDebugInfo(): object {
    return {
      isConnected: this.isConnected,
      isConnecting: this.isConnecting,
      connectionStatus: this.getConnectionStatus(),
      subscribedTokens: Array.from(this.subscribedTokens),
      reconnectAttempts: this.reconnectAttempts,
      lastMessageTime: this.lastMessageTime,
      wsReadyState: this.ws?.readyState,
      eventListenerCount: this.eventListeners.size,
      tokenDataCount: this.tokenData.size
    };
  }
}

// Singleton instance
export const tokenDetailsWebSocketService = new TokenDetailsWebSocketService();

// Make service globally accessible for debugging
if (typeof window !== 'undefined') {
  (window as any).tokenDetailsWebSocketService = tokenDetailsWebSocketService;
  console.log('🔧 TokenDetailsWebSocketService available globally for debugging');
}

// Ensure WebSocket is available in React Native
if (typeof WebSocket === 'undefined') {
  console.error('❌ WebSocket is not available in this environment');
} else {
  console.log('✅ WebSocket is available for token details');
} 