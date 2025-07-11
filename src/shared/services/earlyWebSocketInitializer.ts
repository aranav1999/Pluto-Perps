import { driftWebSocketService } from './driftWebSocketService';
import { getDriftDatafeedInstance } from '@/services/driftDatafeedService';

/**
 * Early WebSocket Initializer - Pre-establishes WebSocket connections for instant chart loading
 * 
 * This service works alongside earlyDriftInitializer to ensure WebSocket connections
 * are ready before users navigate to trading screens, preventing loading states.
 */
class EarlyWebSocketInitializer {
  private static instance: EarlyWebSocketInitializer;
  private isInitialized = false;
  private preSubscribedMarkets = new Set<string>();
  private driftDatafeedInstance: any = null;

  // Common markets that users typically view - pre-subscribe to these
  private readonly COMMON_MARKETS = [
    'SOL-PERP',
    'BTC-PERP',
    'ETH-PERP',
    'JUP-PERP',
    'WIF-PERP',
    'BONK-PERP',
    'PYTH-PERP',
    'JTO-PERP',
  ];

  static getInstance(): EarlyWebSocketInitializer {
    if (!EarlyWebSocketInitializer.instance) {
      EarlyWebSocketInitializer.instance = new EarlyWebSocketInitializer();
    }
    return EarlyWebSocketInitializer.instance;
  }

  /**
   * Initialize WebSocket connections early
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      console.log('🔌 Early WebSocket already initialized');
      return;
    }

    console.log('🚀 Starting early WebSocket initialization...');

    try {
      // Initialize the drift datafeed service (for TradingView charts)
      console.log('📊 Initializing Drift datafeed service...');
      this.driftDatafeedInstance = getDriftDatafeedInstance();
      
      // Force the datafeed to connect immediately
      if (this.driftDatafeedInstance && typeof this.driftDatafeedInstance.connect === 'function') {
        console.log('📊 Forcing Drift datafeed connection...');
        this.driftDatafeedInstance.connect();
      }
      
      // The driftWebSocketService is a singleton that auto-initializes
      // Check if it's connected
      const connectionState = driftWebSocketService.getConnectionState();
      console.log('🔌 DriftWebSocketService connection state:', connectionState);

      // If not connected, force a connection
      if (connectionState !== 'OPEN') {
        console.log('🔄 WebSocket not connected, forcing reconnection...');
        driftWebSocketService.forceReconnect();
        
        // Wait a bit for connection to establish
        await this.waitForConnection();
      }

      // Pre-subscribe to common markets
      await this.preSubscribeToMarkets();

      // Also pre-subscribe to the most common market on the datafeed
      if (this.driftDatafeedInstance && typeof this.driftDatafeedInstance.subscribeBars === 'function') {
        console.log('📊 Pre-subscribing to SOL-PERP on datafeed...');
        const mockSymbolInfo = { ticker: 'SOL-PERP', name: 'DRIFT:SOL-PERP' };
        this.driftDatafeedInstance.subscribeBars(
          mockSymbolInfo,
          '1', // 1 minute resolution
          () => {}, // Empty callback for pre-subscription
          'pre-subscribe-sol'
        );
      }

      this.isInitialized = true;
      console.log('✅ Early WebSocket initialization completed');
    } catch (error) {
      console.error('❌ Failed to initialize early WebSocket:', error);
      // Don't throw - this is a best-effort optimization
    }
  }

  /**
   * Wait for WebSocket connection to be established
   */
  private async waitForConnection(maxAttempts = 10): Promise<void> {
    for (let i = 0; i < maxAttempts; i++) {
      const state = driftWebSocketService.getConnectionState();
      
      if (state === 'OPEN') {
        console.log('✅ WebSocket connected successfully');
        return;
      }

      console.log(`⏳ Waiting for WebSocket connection... (attempt ${i + 1}/${maxAttempts})`);
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    console.warn('⚠️ WebSocket connection timeout - proceeding anyway');
  }

  /**
   * Pre-subscribe to common markets for instant loading
   */
  private async preSubscribeToMarkets(): Promise<void> {
    console.log('📈 Pre-subscribing to common markets...');

    for (const market of this.COMMON_MARKETS) {
      try {
        // Subscribe to trades for this market
        driftWebSocketService.subscribeToTrades('perp', market);
        this.preSubscribedMarkets.add(market);
        
        console.log(`✅ Pre-subscribed to ${market}`);
        
        // Small delay to avoid overwhelming the WebSocket
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.warn(`⚠️ Failed to pre-subscribe to ${market}:`, error);
      }
    }

    console.log(`📊 Pre-subscribed to ${this.preSubscribedMarkets.size} markets`);
  }

  /**
   * Subscribe to a specific market if not already subscribed
   */
  subscribeToMarket(marketType: 'perp' | 'spot', market: string): void {
    const key = `${marketType}_${market}`;
    
    if (!this.preSubscribedMarkets.has(market)) {
      console.log(`🔔 Subscribing to new market: ${market}`);
      driftWebSocketService.subscribeToTrades(marketType, market);
      this.preSubscribedMarkets.add(market);
    }
  }

  /**
   * Check if a market is already subscribed
   */
  isMarketSubscribed(market: string): boolean {
    return this.preSubscribedMarkets.has(market);
  }

  /**
   * Get WebSocket connection status
   */
  getConnectionStatus(): {
    isConnected: boolean;
    connectionState: string;
    subscribedMarkets: number;
  } {
    return {
      isConnected: driftWebSocketService.getConnectionState() === 'OPEN',
      connectionState: driftWebSocketService.getConnectionState(),
      subscribedMarkets: this.preSubscribedMarkets.size,
    };
  }

  /**
   * Clear subscriptions and reset (for logout)
   */
  clear(): void {
    console.log('🧹 Clearing early WebSocket subscriptions...');
    
    // Unsubscribe from all pre-subscribed markets
    for (const market of this.preSubscribedMarkets) {
      try {
        driftWebSocketService.unsubscribeFromTrades('perp', market);
      } catch (error) {
        console.warn(`Failed to unsubscribe from ${market}:`, error);
      }
    }

    this.preSubscribedMarkets.clear();
    this.isInitialized = false;
    this.driftDatafeedInstance = null;
  }
}

export const earlyWebSocketInitializer = EarlyWebSocketInitializer.getInstance(); 