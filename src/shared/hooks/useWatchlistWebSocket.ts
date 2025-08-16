import { useEffect, useCallback, useRef } from 'react';
import { useAppDispatch, useAppSelector } from './useReduxHooks';
import { tokenDetailsWebSocketService } from '@/shared/services/tokenDetailsWebSocketService';
import { 
  updateTokenDataFromWebSocket,
  batchUpdateTokenDataFromWebSocket,
  setWebSocketConnected,
  setTokensLiveStatus,
} from '@/shared/state/watchlist/reducer';
import { selectWatchlistTokens } from '@/shared/state/watchlist/selectors';

export interface UseWatchlistWebSocketOptions {
  enabled?: boolean;
  autoConnect?: boolean;
  batchUpdates?: boolean;
  batchInterval?: number;
}

export interface UseWatchlistWebSocketReturn {
  isConnected: boolean;
  liveTokenCount: number;
  connect: () => void;
  disconnect: () => void;
  subscribeToToken: (address: string) => void;
  unsubscribeFromToken: (address: string) => void;
  subscribeToAllWatchlistTokens: () => void;
}

export const useWatchlistWebSocket = ({
  enabled = true,
  autoConnect = true,
  batchUpdates = true,
  batchInterval = 1000, // 1 second batching
}: UseWatchlistWebSocketOptions = {}): UseWatchlistWebSocketReturn => {
  const dispatch = useAppDispatch();
  
  // Get watchlist tokens from Redux
  const watchlistTokens = useAppSelector(selectWatchlistTokens);
  const webSocketConnected = useAppSelector(state => state.watchlist.webSocketConnected);
  
  // Refs for managing state
  const isMountedRef = useRef(true);
  const subscribedTokensRef = useRef<Set<string>>(new Set());
  const pendingUpdatesRef = useRef<Array<{ address: string; updates: any }>>([]);
  const batchTimerRef = useRef<NodeJS.Timeout | null>(null);

  /**
   * Process batched updates
   */
  const processBatchedUpdates = useCallback(() => {
    if (pendingUpdatesRef.current.length === 0) return;
    
    const updates = [...pendingUpdatesRef.current];
    pendingUpdatesRef.current = [];
    
    dispatch(batchUpdateTokenDataFromWebSocket(updates));
  }, [dispatch]);

  /**
   * Handle token data updates from WebSocket
   */
  const handleTokenUpdate = useCallback((wsTokenData: any) => {
    if (!isMountedRef.current || !enabled) return;
    
    const address = wsTokenData.address || wsTokenData.id;
    if (!address || !subscribedTokensRef.current.has(address)) return;
    
    const updates = {
      price: wsTokenData.usdPrice,
      priceChange24h: wsTokenData.stats24h?.priceChange || 0,
      marketCap: wsTokenData.mcap,
      liquidity: wsTokenData.liquidity,
      volume24h: wsTokenData.stats24h ? 
        (wsTokenData.stats24h.buyVolume + wsTokenData.stats24h.sellVolume) : 0,
    };
    
    if (batchUpdates) {
      // Add to batch
      pendingUpdatesRef.current.push({ address, updates });
      
      // Set timer for batch processing
      if (batchTimerRef.current) {
        clearTimeout(batchTimerRef.current);
      }
      
      batchTimerRef.current = setTimeout(processBatchedUpdates, batchInterval);
    } else {
      // Immediate update
      dispatch(updateTokenDataFromWebSocket({ address, updates }));
    }
  }, [dispatch, enabled, batchUpdates, batchInterval, processBatchedUpdates]);

  /**
   * Handle WebSocket connection status changes
   */
  const handleConnectionStatusChange = useCallback((connectionData: any) => {
    if (!isMountedRef.current) return;
    
    const { status } = connectionData;
    const isConnected = status === 'connected';
    
    dispatch(setWebSocketConnected(isConnected));
    
    if (isConnected) {
      // Re-subscribe to all watchlist tokens
      subscribeToAllWatchlistTokens();
    } else {
      // Mark all tokens as not live
      dispatch(setTokensLiveStatus({
        addresses: Array.from(subscribedTokensRef.current),
        isLive: false,
      }));
    }
  }, [dispatch]);

  /**
   * Connect to WebSocket
   */
  const connect = useCallback(() => {
    if (!enabled) return;
    
    console.log('🔌 Connecting watchlist WebSocket...');
    tokenDetailsWebSocketService.connect();
  }, [enabled]);

  /**
   * Disconnect from WebSocket
   */
  const disconnect = useCallback(() => {
    console.log('🔌 Disconnecting watchlist WebSocket (scoped)...');
    // Unsubscribe only the tokens this hook subscribed to, do not tear down the shared WS service
    subscribedTokensRef.current.forEach((address) => {
      tokenDetailsWebSocketService.unsubscribeFromToken(address);
    });
    subscribedTokensRef.current.clear();
    // Do not call tokenDetailsWebSocketService.disconnect() here to avoid killing WS for TokenDetailsSheet
  }, []);

  /**
   * Subscribe to a specific token
   */
  const subscribeToToken = useCallback((address: string) => {
    if (!enabled || subscribedTokensRef.current.has(address)) return;
    
    console.log(`📺 Subscribing to watchlist token: ${address}`);
    tokenDetailsWebSocketService.subscribeToToken(address, false);
    subscribedTokensRef.current.add(address);
    
    // Mark token as live if WebSocket is connected
    if (webSocketConnected) {
      dispatch(setTokensLiveStatus({
        addresses: [address],
        isLive: true,
      }));
    }
  }, [enabled, webSocketConnected, dispatch]);

  /**
   * Unsubscribe from a specific token
   */
  const unsubscribeFromToken = useCallback((address: string) => {
    if (!subscribedTokensRef.current.has(address)) return;
    
    console.log(`📺 Unsubscribing from watchlist token: ${address}`);
    tokenDetailsWebSocketService.unsubscribeFromToken(address);
    subscribedTokensRef.current.delete(address);
    
    // Mark token as not live
    dispatch(setTokensLiveStatus({
      addresses: [address],
      isLive: false,
    }));
  }, [dispatch]);

  /**
   * Subscribe to all watchlist tokens
   */
  const subscribeToAllWatchlistTokens = useCallback(() => {
    if (!enabled) return;
    
    console.log(`📺 Subscribing to all watchlist tokens: ${watchlistTokens.length} tokens`);
    
    // Unsubscribe from tokens no longer in watchlist
    subscribedTokensRef.current.forEach(address => {
      if (!watchlistTokens.includes(address)) {
        unsubscribeFromToken(address);
      }
    });
    
    // Subscribe to new watchlist tokens
    watchlistTokens.forEach(address => {
      subscribeToToken(address);
    });
  }, [enabled, watchlistTokens, subscribeToToken, unsubscribeFromToken]);

  // Set up WebSocket event listeners
  useEffect(() => {
    if (!enabled) return;
    
    // Add event listeners
    tokenDetailsWebSocketService.addEventListener('token_update', handleTokenUpdate);
    tokenDetailsWebSocketService.addEventListener('connection', handleConnectionStatusChange);
    
    // Auto-connect if enabled
    if (autoConnect) {
      connect();
    }
    
    return () => {
      console.log('🧹 Cleaning up watchlist WebSocket hook...');
      isMountedRef.current = false;
      
      // Remove event listeners
      tokenDetailsWebSocketService.removeEventListener('token_update', handleTokenUpdate);
      tokenDetailsWebSocketService.removeEventListener('connection', handleConnectionStatusChange);
      
      // Clear batch timer
      if (batchTimerRef.current) {
        clearTimeout(batchTimerRef.current);
      }
      
      // Process any remaining batched updates
      processBatchedUpdates();
    };
  }, [enabled, autoConnect, connect, handleTokenUpdate, handleConnectionStatusChange, processBatchedUpdates]);

  // Subscribe to watchlist tokens when they change
  useEffect(() => {
    if (enabled && webSocketConnected) {
      subscribeToAllWatchlistTokens();
    }
  }, [enabled, webSocketConnected, watchlistTokens, subscribeToAllWatchlistTokens]);

  return {
    isConnected: webSocketConnected,
    liveTokenCount: subscribedTokensRef.current.size,
    connect,
    disconnect,
    subscribeToToken,
    unsubscribeFromToken,
    subscribeToAllWatchlistTokens,
  };
};
