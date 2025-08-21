/**
 * Unified WebSocket Manager
 * 
 * Replaces multiple WebSocket services with a single, efficient connection manager.
 * Handles trending tokens, token details, and watchlist data through one connection.
 * 
 * Benefits:
 * - Single WebSocket connection instead of 3-4
 * - Unified subscription management
 * - Better memory and battery efficiency
 * - Improved connection reliability
 * - Coordinated reconnection handling
 */

import { TrendingToken } from '@/shared/state/searchTokens/reducer';
import { wsLogger } from '@/shared/utils/logger';

// WebSocket message types
export interface UnifiedWebSocketMessage {
  stream: 'trending' | 'tokens' | 'watchlist';
  action: 'subscribe' | 'unsubscribe' | 'update' | 'heartbeat';
  data?: any;
  addresses?: string[];
}

// Stream data types
export interface WebSocketTokenData {
  address: string;
  symbol: string;
  name?: string;
  usdPrice?: number;
  priceChange24h?: number;
  mcap?: number;
  liquidity?: number;
  volume24h?: number;
  stats24h?: {
    priceChange: number;
    buyVolume: number;
    sellVolume: number;
  };
  lastUpdated?: number;
}

export interface StreamSubscription {
  stream: string;
  addresses: Set<string>;
  lastActivity: number;
}

// Event types for the unified manager
export type UnifiedWebSocketEvent = 
  | 'connection'
  | 'trending_update' 
  | 'token_update'
  | 'watchlist_update'
  | 'error'
  | 'health_check';

// Connection health states
export type ConnectionHealth = 'healthy' | 'stale' | 'disconnected' | 'connecting' | 'failed';

export class UnifiedWebSocketManager {
  private static instance: UnifiedWebSocketManager;
  
  // Core WebSocket connection
  private ws: WebSocket | null = null;
  private isConnected = false;
  private isConnecting = false;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 5;
  private readonly baseReconnectDelay = 1000;
  
  // Connection management
  private readonly WS_URL = 'wss://icm-stream.sendai.fun/ws';
  private readonly HEALTH_CHECK_INTERVAL = 30000; // 30 seconds
  private readonly MESSAGE_TIMEOUT = 60000; // 60 seconds
  private readonly SUBSCRIPTION_DEBOUNCE_MS = 300; // 300ms debounce
  
  // Subscription management
  private activeSubscriptions = new Map<string, StreamSubscription>();
  private pendingSubscriptions = new Map<string, NodeJS.Timeout>();
  private subscribedTokens = new Set<string>();
  private queuedSubscriptions = new Map<string, { stream: 'trending' | 'tokens' | 'watchlist', addresses: string[], action: 'subscribe' | 'unsubscribe' }>();
  
  // ✅ NEW: Smart subscription caching to prevent duplicates
  private subscriptionCache = new Map<string, { timestamp: number; addresses: string[] }>();
  private readonly SUBSCRIPTION_CACHE_TTL = 5000; // 5 seconds
  
  // Event management
  private eventListeners = new Map<string, Set<(data: any) => void>>();
  
  // Health monitoring
  private healthCheckTimer: NodeJS.Timeout | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private lastMessageTime = 0;
  private connectionHealth: ConnectionHealth = 'disconnected';
  
  // Data caching for immediate responses
  private trendingCache: TrendingToken[] = [];
  private tokenDataCache = new Map<string, WebSocketTokenData>();
  private lastCacheUpdate = 0;
  
  private constructor() {
    wsLogger.info('Initializing UnifiedWebSocketManager', 'UnifiedWebSocketManager');
    this.setupConnectionHealthMonitoring();
  }

  static getInstance(): UnifiedWebSocketManager {
    if (!UnifiedWebSocketManager.instance) {
      UnifiedWebSocketManager.instance = new UnifiedWebSocketManager();
    }
    return UnifiedWebSocketManager.instance;
  }

  /**
   * Connect to WebSocket with enhanced error handling
   */
  async connect(): Promise<void> {
    if (this.isConnecting || this.isConnected) {
      wsLogger.debug('WebSocket already connecting or connected', 'UnifiedWebSocketManager');
      return;
    }

    await this.initializeConnection();
  }

  private async initializeConnection(): Promise<void> {
    try {
      this.isConnecting = true;
      this.connectionHealth = 'connecting';
      
      wsLogger.info('Connecting to unified WebSocket', 'UnifiedWebSocketManager', { url: this.WS_URL });
      
      // Create WebSocket connection with React Native compatibility
      try {
        this.ws = new (WebSocket as any)(this.WS_URL, [], {
          headers: { 'User-Agent': 'PlutoMobile/UnifiedWS' },
        });
      } catch (e) {
        wsLogger.warn('WebSocket headers unsupported, falling back', 'UnifiedWebSocketManager');
        this.ws = new WebSocket(this.WS_URL);
      }

      if (!this.ws) {
        throw new Error('Failed to create WebSocket instance');
      }

      this.setupWebSocketHandlers();
      
    } catch (error) {
      wsLogger.error('Failed to initialize WebSocket connection', 'UnifiedWebSocketManager', error);
      this.isConnecting = false;
      this.connectionHealth = 'failed';
      this.scheduleReconnection();
      throw error;
    }
  }

  private setupWebSocketHandlers(): void {
    if (!this.ws) return;

    const wsRef = this.ws;

    wsRef.onopen = () => {
      wsLogger.info('Unified WebSocket connected successfully', 'UnifiedWebSocketManager');
      this.isConnected = true;
      this.isConnecting = false;
      this.reconnectAttempts = 0;
      this.lastMessageTime = Date.now();
      this.connectionHealth = 'healthy';
      
      // Resubscribe to all active streams
      this.resubscribeToActiveStreams();
      
      // ✅ NEW: Process any queued subscriptions
      this.processQueuedSubscriptions();
      
      // ✅ CRITICAL FIX: Always subscribe to trending immediately on connection
      // This ensures trending data flows immediately when SearchScreen is open
      console.log('🚀 WebSocket connected - immediately subscribing to trending...');
      this.subscribeToTrending();
      
      // Start health monitoring
      this.startHealthMonitoring();
      
      // Notify all listeners
      this.notifyListeners('connection', { 
        status: 'connected', 
        health: this.connectionHealth 
      });
    };

    wsRef.onmessage = (event) => {
      try {
        this.lastMessageTime = Date.now();
        const message: UnifiedWebSocketMessage = JSON.parse(event.data);
        
        // Batch message logging to reduce console spam
        wsLogger.batchLog('DEBUG', 'WebSocket message received', 'UnifiedWebSocketManager', {
          stream: message.stream,
          action: message.action,
          hasData: !!message.data
        });
        
        this.handleIncomingMessage(message);
      } catch (error) {
        wsLogger.error('Error parsing WebSocket message', 'UnifiedWebSocketManager', { error, rawData: event.data });
      }
    };

    wsRef.onclose = (event) => {
      wsLogger.warn('Unified WebSocket closed', 'UnifiedWebSocketManager', { code: event.code, reason: event.reason });
      this.handleDisconnection();
    };

    wsRef.onerror = (error) => {
      wsLogger.error('Unified WebSocket error', 'UnifiedWebSocketManager', error);
      this.handleDisconnection();
    };
  }

  // ✅ REMOVED: Duplicate old method - using the improved one below



  /**
   * ✅ CRITICAL FIX: Process trending token updates and notify listeners
   */
  private processTrendingUpdate(data: any[]): void {
    try {
      if (!Array.isArray(data)) {
        console.warn('⚠️ Trending update data is not an array:', typeof data);
        return;
      }

      // Convert to standard TrendingToken format
      const trendingTokens = data.map((tokenData, index) => {
        return {
          address: tokenData.address || tokenData.mint,
          name: tokenData.name || tokenData.symbol || 'Unknown',
          symbol: tokenData.symbol || 'UNKNOWN',
          decimals: tokenData.decimals || 9,
          logoURI: tokenData.logoURI || tokenData.image,
          price: tokenData.price || tokenData.usdPrice || 0,
          // ✅ FIX: More comprehensive price change mapping
          priceChange24h: tokenData.price24hChangePercent ?? tokenData.priceChange24h ?? tokenData.change24h ?? tokenData.price_change_24h ?? 0,
          rank: tokenData.rank || (index + 1),
          liquidity: tokenData.liquidity || 0,
          volume24hUSD: tokenData.volume24hUSD || tokenData.volume24h || 0,
          volume24hChangePercent: tokenData.volume24hChangePercent || 0,
          fdv: tokenData.fdv || 0,
          marketcap: tokenData.marketcap || tokenData.mcap || 0,
          // ✅ NEW: Add WebSocket metadata
          dataSource: 'websocket' as const,
          lastUpdated: Date.now(),
          dataQuality: 'realtime' as const,
        };
      });
      
      // ✅ IMPROVED: Cache trending data for immediate responses
      this.trendingCache = trendingTokens;
      this.lastCacheUpdate = Date.now();
      
      // Notify trending listeners
      this.notifyListeners('trending_update', trendingTokens);
      
      wsLogger.info('Processed trending update', 'UnifiedWebSocketManager', { tokenCount: trendingTokens.length });
    } catch (error) {
      wsLogger.error('Error processing trending update', 'UnifiedWebSocketManager', error);
    }
  }

  /**
   * ✅ CRITICAL FIX: Process token details updates and notify listeners
   */
  private processTokenDetailsUpdate(data: Record<string, any>): void {
    try {
      if (!data || typeof data !== 'object') {
        console.warn('⚠️ Token details update data is invalid:', typeof data);
        return;
      }

      // Process each token in the update
      Object.entries(data).forEach(([address, tokenData]) => {
        if (address && tokenData && this.subscribedTokens.has(address)) {
          // Batch log token updates to reduce spam
          wsLogger.batchLog('DEBUG', 'Processing WebSocket token update', 'UnifiedWebSocketManager', {
            symbol: tokenData.symbol,
            address,
            hasPrice: !!(tokenData.usdPrice || tokenData.price)
          });
          
          const processedData: WebSocketTokenData = {
            address,
            symbol: tokenData.symbol || 'UNKNOWN',
            name: tokenData.name || tokenData.symbol || 'Unknown',
            usdPrice: tokenData.usdPrice || tokenData.price || 0,
            // ✅ FIX: Better price change mapping for WebSocket data
            priceChange24h: tokenData.price24hChangePercent ?? tokenData.priceChange24h ?? tokenData.stats24h?.priceChange ?? tokenData.change24h ?? 0,
            mcap: tokenData.mcap || tokenData.marketCap || 0,
            liquidity: tokenData.liquidity || 0,
            volume24h: tokenData.volume24h || tokenData.stats24h?.volume || 0,
            stats24h: tokenData.stats24h || {},
            lastUpdated: Date.now(),
          };
          
          // Cache the data
          this.tokenDataCache.set(address, processedData);
          
          // Notify token-specific listeners
          this.notifyListeners('token_update', processedData);
          this.notifyListeners(`token_update_${address}`, processedData);
        }
      });
      
      wsLogger.debug('Processed token details update', 'UnifiedWebSocketManager', { tokenCount: Object.keys(data).length });
    } catch (error) {
      wsLogger.error('Error processing token details update', 'UnifiedWebSocketManager', error);
    }
  }

  /**
   * ✅ NEW: Process watchlist token updates and notify listeners
   */
  private processWatchlistUpdate(data: Record<string, any>): void {
    try {
      // Convert to standard format and notify listeners
      Object.entries(data).forEach(([address, tokenData]) => {
        if (address && tokenData) {
          const processedData: WebSocketTokenData = {
            address,
            symbol: tokenData.symbol || 'UNKNOWN',
            name: tokenData.name || tokenData.symbol || 'Unknown',
            usdPrice: tokenData.usdPrice || tokenData.price || 0,
            priceChange24h: tokenData.priceChange24h || tokenData.stats24h?.priceChange || 0,
            mcap: tokenData.mcap || tokenData.marketCap || 0,
            liquidity: tokenData.liquidity || 0,
            volume24h: tokenData.volume24h || tokenData.stats24h?.volume || 0,
            stats24h: tokenData.stats24h || {},
            lastUpdated: Date.now(),
          };
          
          // Cache the data
          this.tokenDataCache.set(address, processedData);
          
          // Notify listeners
          this.notifyListeners('token_update', processedData);
        }
      });
      
      console.log(`📊 Processed watchlist update for ${Object.keys(data).length} tokens`);
    } catch (error) {
      console.error('❌ Error processing watchlist update:', error);
    }
  }



  /**
   * Subscribe to trending tokens stream
   */
  subscribeToTrending(): void {
    this.debouncedSubscribe('trending', []);
  }

  /**
   * Subscribe to specific token details
   */
  subscribeToTokenDetails(addresses: string[]): () => void {
    if (!addresses.length) return () => {};
    
    // Add to subscribed tokens
    addresses.forEach(addr => this.subscribedTokens.add(addr));
    
    // Subscribe with debouncing
    this.debouncedSubscribe('tokens', addresses);
    
    // Return cleanup function
    return () => {
      addresses.forEach(addr => this.subscribedTokens.delete(addr));
      this.debouncedUnsubscribe('tokens', addresses);
    };
  }

  /**
   * Subscribe to watchlist tokens (batch subscription)
   */
  subscribeToWatchlistTokens(addresses: string[]): () => void {
    if (!addresses.length) return () => {};
    
    addresses.forEach(addr => this.subscribedTokens.add(addr));
    this.debouncedSubscribe('tokens', addresses); // Use tokens stream for watchlist
    
    return () => {
      addresses.forEach(addr => this.subscribedTokens.delete(addr));
      this.debouncedUnsubscribe('tokens', addresses);
    };
  }

  /**
   * ✅ IMPROVED: Smart subscription with caching to prevent duplicates
   */
  private debouncedSubscribe(stream: 'trending' | 'tokens' | 'watchlist', addresses: string[]): void {
    const key = `${stream}_${addresses.sort().join(',')}`; // Sort for consistent caching
    const now = Date.now();
    
    // ✅ Check cache to prevent duplicate subscriptions
    const cached = this.subscriptionCache.get(key);
    if (cached && (now - cached.timestamp) < this.SUBSCRIPTION_CACHE_TTL) {
      const addressesMatch = addresses.length === cached.addresses.length && 
        addresses.every(addr => cached.addresses.includes(addr));
      
      if (addressesMatch) {
        wsLogger.debug('Subscription already active, skipping duplicate', 'UnifiedWebSocketManager', { stream, addressCount: addresses.length });
        return;
      }
    }
    
    // Clear existing timeout for this subscription
    if (this.pendingSubscriptions.has(key)) {
      clearTimeout(this.pendingSubscriptions.get(key)!);
    }
    
    // Set new debounced timeout
    const timeout = setTimeout(() => {
      this.sendSubscriptionMessage(stream, addresses, 'subscribe');
      this.subscriptionCache.set(key, { timestamp: now, addresses: [...addresses] });
      this.pendingSubscriptions.delete(key);
    }, this.SUBSCRIPTION_DEBOUNCE_MS);
    
    this.pendingSubscriptions.set(key, timeout);
  }

  /**
   * Debounced unsubscription
   */
  private debouncedUnsubscribe(stream: 'trending' | 'tokens' | 'watchlist', addresses: string[]): void {
    const key = `unsubscribe_${stream}_${addresses.join(',')}`;
    
    const timeout = setTimeout(() => {
      this.sendSubscriptionMessage(stream, addresses, 'unsubscribe');
    }, this.SUBSCRIPTION_DEBOUNCE_MS);
    
    this.pendingSubscriptions.set(key, timeout);
  }

  private sendSubscriptionMessage(stream: 'trending' | 'tokens' | 'watchlist', addresses: string[], action: 'subscribe' | 'unsubscribe'): void {
    if (!this.isConnected || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      wsLogger.debug('Queuing subscription - WebSocket not ready', 'UnifiedWebSocketManager', { action, stream });
      // Queue the subscription
      const queueKey = `${stream}_${action}`;
      this.queuedSubscriptions.set(queueKey, { stream, addresses, action });
      return;
    }

    try {
      const message: UnifiedWebSocketMessage = {
        stream,
        action,
        ...(addresses.length > 0 && { addresses })
      };

      this.ws.send(JSON.stringify(message));
      // ✅ IMPROVED: Batch subscription logs to reduce spam
      wsLogger.batchLog('INFO', `${action} ${stream} stream`, 'UnifiedWebSocketManager', {
        addressCount: addresses.length || 'all'
      });
      
      // Update subscription tracking
      if (action === 'subscribe') {
        this.activeSubscriptions.set(stream, {
          stream,
          addresses: new Set(addresses),
          lastActivity: Date.now()
        });
      } else {
        this.activeSubscriptions.delete(stream);
      }
      
    } catch (error) {
      wsLogger.error('Error sending subscription message', 'UnifiedWebSocketManager', { action, error });
    }
  }

  /**
   * ✅ IMPROVED: Resubscribe to all active streams after reconnection
   */
  private resubscribeToActiveStreams(): void {
    wsLogger.info('Resubscribing to active streams', 'UnifiedWebSocketManager', { streamCount: this.activeSubscriptions.size });
    
    // ✅ Clear subscription cache on reconnection to ensure fresh subscriptions
    this.subscriptionCache.clear();
    
    this.activeSubscriptions.forEach((subscription, stream) => {
      const addresses = Array.from(subscription.addresses);
      this.sendSubscriptionMessage(stream as 'trending' | 'tokens' | 'watchlist', addresses, 'subscribe');
    });
  }

  /**
   * ✅ IMPROVED: Process queued subscriptions when WebSocket becomes ready
   */
  private processQueuedSubscriptions(): void {
    if (this.queuedSubscriptions.size === 0) return;
    
    wsLogger.info('Processing queued subscriptions', 'UnifiedWebSocketManager', { queueSize: this.queuedSubscriptions.size });
    
    this.queuedSubscriptions.forEach(({ stream, addresses, action }, queueKey) => {
      this.sendSubscriptionMessage(stream, addresses, action);
    });
    
    // Clear the queue after processing
    this.queuedSubscriptions.clear();
    wsLogger.debug('All queued subscriptions processed', 'UnifiedWebSocketManager');
  }

  /**
   * ✅ CRITICAL FIX: Handle incoming WebSocket messages with robust error handling
   */
  private handleIncomingMessage(message: UnifiedWebSocketMessage): void {
    try {
      // Process message for stream
      wsLogger.batchLog('DEBUG', 'Processing message for stream', 'UnifiedWebSocketManager', { stream: message.stream });
      
      // Handle different message types with method existence checks
      switch (message.stream) {
        case 'trending':
          if (typeof this.processTrendingUpdate === 'function') {
            this.processTrendingUpdate(message.data);
          } else {
            console.error('❌ processTrendingUpdate method not found');
            this.handleTrendingUpdateFallback(message.data);
          }
          break;
          
        case 'tokens':
          if (typeof this.processTokenDetailsUpdate === 'function') {
            this.processTokenDetailsUpdate(message.data);
          } else {
            console.error('❌ processTokenDetailsUpdate method not found');
            this.handleTokenDetailsUpdateFallback(message.data);
          }
          break;
          
        case 'watchlist':
          if (typeof this.processWatchlistUpdate === 'function') {
            this.processWatchlistUpdate(message.data);
          } else {
            console.error('❌ processWatchlistUpdate method not found');
          }
          break;
          
        default:
          console.log('📨 Received unknown stream message:', message.stream);
      }
      
      // Update last message time for health monitoring
      this.lastMessageTime = Date.now();
      
    } catch (error) {
      console.error('❌ Error handling WebSocket message:', error);
    }
  }

  /**
   * ✅ FALLBACK: Direct trending update handling if method missing
   */
  private handleTrendingUpdateFallback(data: any[]): void {
    try {
      console.log('🔄 Using fallback trending update processing');
      
      if (!Array.isArray(data)) {
        console.warn('⚠️ Trending data is not an array:', typeof data);
        return;
      }

      const trendingTokens = data.map((tokenData, index) => ({
        address: tokenData.address || tokenData.mint,
        name: tokenData.name || tokenData.symbol || 'Unknown',
        symbol: tokenData.symbol || 'UNKNOWN',
        decimals: tokenData.decimals || 9,
        logoURI: tokenData.logoURI || tokenData.image,
        price: tokenData.price || tokenData.usdPrice || 0,
        priceChange24h: tokenData.priceChange24h || tokenData.change24h || 0,
        rank: tokenData.rank || (index + 1),
        liquidity: tokenData.liquidity || 0,
        volume24hUSD: tokenData.volume24hUSD || tokenData.volume24h || 0,
        marketcap: tokenData.marketcap || tokenData.mcap || 0,
      }));
      
      this.notifyListeners('trending_update', trendingTokens);
      console.log(`📊 Fallback: Processed trending update: ${trendingTokens.length} tokens`);
    } catch (error) {
      console.error('❌ Fallback trending update failed:', error);
    }
  }

  /**
   * ✅ FALLBACK: Direct token details update handling if method missing
   */
  private handleTokenDetailsUpdateFallback(data: Record<string, any>): void {
    try {
      console.log('🔄 Using fallback token details processing');
      
      if (!data || typeof data !== 'object') {
        console.warn('⚠️ Token details data is invalid:', typeof data);
        return;
      }

      Object.entries(data).forEach(([address, tokenData]) => {
        if (address && tokenData) {
          const processedData = {
            address,
            symbol: tokenData.symbol || 'UNKNOWN',
            name: tokenData.name || tokenData.symbol || 'Unknown',
            usdPrice: tokenData.usdPrice || tokenData.price || 0,
            priceChange24h: tokenData.priceChange24h || 0,
            mcap: tokenData.mcap || tokenData.marketCap || 0,
            liquidity: tokenData.liquidity || 0,
            volume24h: tokenData.volume24h || 0,
            lastUpdated: Date.now(),
          };
          
          this.notifyListeners('token_update', processedData);
        }
      });
      
      console.log(`📊 Fallback: Processed token details for ${Object.keys(data).length} tokens`);
    } catch (error) {
      console.error('❌ Fallback token details update failed:', error);
    }
  }

  /**
   * Handle connection disconnection
   */
  private handleDisconnection(): void {
    this.isConnected = false;
    this.isConnecting = false;
    this.connectionHealth = 'disconnected';
    
    this.stopHealthMonitoring();
    
    // Notify listeners
    this.notifyListeners('connection', { 
      status: 'disconnected',
      health: this.connectionHealth 
    });
    
    // Schedule reconnection
    this.scheduleReconnection();
  }

  /**
   * Schedule reconnection with exponential backoff
   */
  private scheduleReconnection(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('❌ Max reconnection attempts reached');
      this.connectionHealth = 'failed';
      this.notifyListeners('connection', { status: 'failed' });
      return;
    }

    const delay = Math.min(
      this.baseReconnectDelay * Math.pow(2, this.reconnectAttempts),
      30000 // Max 30 second delay
    );
    
    this.reconnectAttempts++;
    console.log(`🔄 Scheduling reconnection ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${delay}ms`);
    
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    
    this.reconnectTimer = setTimeout(() => {
      this.initializeConnection().catch(error => {
        console.error('❌ Reconnection failed:', error);
      });
    }, delay);
  }

  /**
   * Force reconnection (for manual retry)
   */
  forceReconnect(): void {
    console.log('🔄 Force reconnecting unified WebSocket...');
    
    // Reset reconnection state
    this.reconnectAttempts = 0;
    
    // Clear timers
    this.clearAllTimers();
    
    // Disconnect current connection
    if (this.ws) {
      this.ws.close();
    }
    
    // Start fresh connection
    this.initializeConnection().catch(error => {
      console.error('❌ Force reconnection failed:', error);
    });
  }

  /**
   * Setup connection health monitoring
   */
  private setupConnectionHealthMonitoring(): void {
    // This will be started when connection is established
  }

  private startHealthMonitoring(): void {
    this.stopHealthMonitoring();
    
    this.healthCheckTimer = setInterval(() => {
      this.performHealthCheck();
    }, this.HEALTH_CHECK_INTERVAL);
  }

  private stopHealthMonitoring(): void {
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer);
      this.healthCheckTimer = null;
    }
  }

  private performHealthCheck(): void {
    const timeSinceLastMessage = Date.now() - this.lastMessageTime;
    
    if (timeSinceLastMessage > this.MESSAGE_TIMEOUT) {
      console.warn('⚠️ Connection appears stale - no messages for 60s');
      this.connectionHealth = 'stale';
      this.notifyListeners('health_check', { status: 'stale', timeSinceLastMessage });
      
      // Force reconnection for stale connections
      this.forceReconnect();
    } else {
      this.connectionHealth = 'healthy';
      this.notifyListeners('health_check', { status: 'healthy', timeSinceLastMessage });
    }
  }

  /**
   * Disconnect and cleanup all resources
   */
  disconnect(): void {
    console.log('🔌 Disconnecting unified WebSocket...');
    
    this.clearAllTimers();
    
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    
    this.isConnected = false;
    this.isConnecting = false;
    this.connectionHealth = 'disconnected';
    this.reconnectAttempts = 0;
    
    // Clear subscriptions
    this.activeSubscriptions.clear();
    this.subscribedTokens.clear();
    this.queuedSubscriptions.clear();
    
    // Notify listeners
    this.notifyListeners('connection', { status: 'disconnected' });
  }

  private clearAllTimers(): void {
    // Clear all pending timers
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer);
      this.healthCheckTimer = null;
    }
    
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    
    // Clear pending subscription timers
    this.pendingSubscriptions.forEach((timer) => {
      clearTimeout(timer);
    });
    this.pendingSubscriptions.clear();
    
    // ✅ NEW: Clean up subscription cache periodically
    this.cleanupSubscriptionCache();
  }

  /**
   * Event listener management
   */
  addEventListener(event: UnifiedWebSocketEvent, listener: (data: any) => void): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners.get(event)!.add(listener);
  }

  removeEventListener(event: UnifiedWebSocketEvent, listener: (data: any) => void): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.delete(listener);
      if (listeners.size === 0) {
        this.eventListeners.delete(event);
      }
    }
  }

  private notifyListeners(event: string, data: any): void {
    const listeners = this.eventListeners.get(event as UnifiedWebSocketEvent);
    if (listeners) {
      listeners.forEach(listener => {
        try {
          listener(data);
        } catch (error) {
          console.error(`Error in ${event} listener:`, error);
        }
      });
    }
  }

  /**
   * Get cached data for immediate responses
   */
  getCachedTrendingTokens(): TrendingToken[] {
    return [...this.trendingCache];
  }

  getCachedTokenData(address: string): WebSocketTokenData | null {
    return this.tokenDataCache.get(address) || null;
  }

  /**
   * Connection status getters
   */
  isWebSocketConnected(): boolean {
    return this.isConnected && this.ws?.readyState === WebSocket.OPEN;
  }

  getConnectionHealth(): ConnectionHealth {
    return this.connectionHealth;
  }

  getConnectionStatus(): 'connected' | 'connecting' | 'disconnected' | 'reconnecting' | 'failed' | 'stale' {
    if (this.connectionHealth === 'failed') return 'failed';
    if (this.connectionHealth === 'stale') return 'stale';
    if (this.isConnecting) return 'connecting';
    if (this.isConnected) return 'connected';
    return 'disconnected';
  }

  /**
   * ✅ NEW: Clean up old subscription cache entries
   */
  private cleanupSubscriptionCache(): void {
    const now = Date.now();
    const entriesToDelete: string[] = [];
    
    this.subscriptionCache.forEach((value, key) => {
      if (now - value.timestamp > this.SUBSCRIPTION_CACHE_TTL) {
        entriesToDelete.push(key);
      }
    });
    
    entriesToDelete.forEach(key => this.subscriptionCache.delete(key));
    
    if (entriesToDelete.length > 0) {
      wsLogger.debug('Cleaned up old subscription cache entries', 'UnifiedWebSocketManager', { cleaned: entriesToDelete.length });
    }
  }

  /**
   * ✅ IMPROVED: Debug information with cache stats
   */
  getDebugInfo(): object {
    return {
      isConnected: this.isConnected,
      isConnecting: this.isConnecting,
      connectionHealth: this.connectionHealth,
      reconnectAttempts: this.reconnectAttempts,
      activeSubscriptions: this.activeSubscriptions.size,
      subscribedTokens: this.subscribedTokens.size,
      eventListeners: this.eventListeners.size,
      cachedTrendingTokens: this.trendingCache.length,
      cachedTokenData: this.tokenDataCache.size,
      subscriptionCacheSize: this.subscriptionCache.size, // ✅ NEW
      lastMessageTime: this.lastMessageTime,
      timeSinceLastMessage: Date.now() - this.lastMessageTime,
    };
  }

  /**
   * ✅ IMPROVED: Cleanup with cache clearing
   */
  cleanup(): void {
    wsLogger.info('Cleaning up UnifiedWebSocketManager', 'UnifiedWebSocketManager');
    this.disconnect();
    this.eventListeners.clear();
    this.trendingCache = [];
    this.tokenDataCache.clear();
    this.queuedSubscriptions.clear();
    this.subscriptionCache.clear(); // ✅ Clear subscription cache
  }
}

// Export singleton instance
export const unifiedWebSocketManager = UnifiedWebSocketManager.getInstance();

// Ensure cleanup on app termination
if (typeof global !== 'undefined') {
  // @ts-ignore
  global.unifiedWebSocketManager = unifiedWebSocketManager;
}
