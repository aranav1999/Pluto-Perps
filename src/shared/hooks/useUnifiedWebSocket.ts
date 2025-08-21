/**
 * Unified WebSocket Hooks
 * 
 * Provides optimized hooks for SearchScreen and TokenDetailsSheet
 * that use the shared UnifiedWebSocketManager for better performance.
 */

import { useEffect, useCallback, useRef, useState, useMemo } from 'react';
import { useAppDispatch, useAppSelector } from './useReduxHooks';
import { unifiedWebSocketManager, WebSocketTokenData } from '@/shared/services/unifiedWebSocketManager';
import { wsLogger } from '@/shared/utils/logger';
import { createWebSocketBatchedDispatch, WebSocketBatchedDispatch } from '@/shared/utils/batchedDispatch';
import { 
  updateTrendingTokensFromWebSocket, 
  setWebSocketStatus, 
  setIsUsingWebSocket,
  fetchTrendingTokens,
  mergeTokenDetailsFromWebSocket
} from '@/shared/state/searchTokens/reducer';
import { 
  updateTokenDataFromWebSocket,
  batchUpdateTokenDataFromWebSocket,
  setWebSocketConnected,
  setTokensLiveStatus,
} from '@/shared/state/watchlist/reducer';
import { TrendingToken } from '@/shared/state/searchTokens/reducer';

// Debounce utility for subscription management
function debounce<T extends (...args: any[]) => void>(
  func: T,
  delay: number
): T & { cancel: () => void } {
  let timeoutId: NodeJS.Timeout | null = null;
  
  const debounced = ((...args: Parameters<T>) => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => func(...args), delay);
  }) as T & { cancel: () => void };
  
  debounced.cancel = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
  };
  
  return debounced;
}

// Hook options interfaces
export interface UseUnifiedTrendingOptions {
  autoConnect?: boolean;
  enableFallbackToRest?: boolean;
  fallbackDelay?: number;
}

export interface UseUnifiedTokenDetailsOptions {
  tokenAddress?: string;
  enabled?: boolean;
  autoConnect?: boolean;
}

export interface UseUnifiedWatchlistOptions {
  enabled?: boolean;
  autoConnect?: boolean;
  batchUpdates?: boolean;
  batchInterval?: number;
}

// Return type interfaces
export interface UnifiedTrendingReturn {
  isConnected: boolean;
  connectionStatus: string;
  connect: () => void;
  disconnect: () => void;
  forceReconnect: () => void;
  fallbackToRest: () => void;
}

export interface UnifiedTokenDetailsReturn {
  isConnected: boolean;
  tokenData: WebSocketTokenData | null;
  lastUpdate: number | null;
  connectionStatus: string;
  connect: () => void;
  disconnect: () => void;
}

export interface UnifiedWatchlistReturn {
  isConnected: boolean;
  liveTokenCount: number;
  connect: () => void;
  disconnect: () => void;
  subscribeToTokens: (addresses: string[]) => void;
  unsubscribeFromTokens: (addresses: string[]) => void;
}

/**
 * Unified hook for trending tokens WebSocket functionality
 * Replaces useTrendingTokensWebSocket with better performance
 */
export const useUnifiedTrending = ({
  autoConnect = true,
  enableFallbackToRest = true,
  fallbackDelay = 8000
}: UseUnifiedTrendingOptions = {}): UnifiedTrendingReturn => {
  const dispatch = useAppDispatch();
  
  // Get current WebSocket status from Redux
  const webSocketStatus = useAppSelector(state => state.searchTokens.webSocketStatus);
  const isUsingWebSocket = useAppSelector(state => state.searchTokens.isUsingWebSocket);
  
  // Local state
  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<string>('disconnected');
  
  // Refs for cleanup and preventing memory leaks
  const isMountedRef = useRef(true);
  const fallbackTimerRef = useRef<NodeJS.Timeout | null>(null);
  const hasTriggeredFallback = useRef(false);

  /**
   * Handle trending data updates from unified WebSocket
   */
  const handleTrendingUpdate = useCallback((tokens: TrendingToken[]) => {
    if (!isMountedRef.current) return;
    
    // ✅ CRITICAL OPERATION DEFERRAL: Check if critical operations are active
    try {
      const { criticalOperationCoordinator } = require('@/shared/services/criticalOperationCoordinator');
      
      if (criticalOperationCoordinator.hasCriticalOperations()) {
        // Defer trending processing during critical operations
        criticalOperationCoordinator.deferOperation(
          `trending_unified_${Date.now()}`,
          () => {
            wsLogger.debug('Deferred trending update', 'UnifiedTrending', { tokenCount: tokens.length });
            dispatch(updateTrendingTokensFromWebSocket(tokens));
            setIsConnected(true);
            dispatch(setWebSocketStatus('connected'));
          },
          'low', // Low priority
          3000  // Max 3 second delay
        );
        return;
      }
    } catch (error) {
      console.warn('⚠️ Critical operation check failed, processing immediately:', error);
    }

    // Process immediately if no critical operations
    wsLogger.debug('Received trending update', 'UnifiedTrending', { tokenCount: tokens.length });
    dispatch(updateTrendingTokensFromWebSocket(tokens));
    
    // Update local connection state
    setIsConnected(true);
    dispatch(setWebSocketStatus('connected'));
  }, [dispatch]);

  /**
   * Handle connection status changes
   */
  const handleConnectionChange = useCallback((connectionData: any) => {
    if (!isMountedRef.current) return;
    
    const { status } = connectionData;
    setIsConnected(status === 'connected');
    setConnectionStatus(status);
    
    // Update Redux state
    dispatch(setWebSocketStatus(status));
    dispatch(setIsUsingWebSocket(status === 'connected'));
    
    wsLogger.info('Connection status changed', 'UnifiedTrending', { status });
  }, [dispatch]);

  /**
   * Fallback to REST API if WebSocket fails
   */
  const fallbackToRestApi = useCallback(() => {
    if (hasTriggeredFallback.current) return;
    
    hasTriggeredFallback.current = true;
    wsLogger.warn('Falling back to REST API for trending data', 'UnifiedTrending');
    
    dispatch(fetchTrendingTokens({ source: 'api', forceUpdate: true }))
      .catch(error => {
        console.error('❌ REST API fallback failed:', error);
      });
  }, [dispatch]);

  /**
   * Connect to unified WebSocket
   */
  const connect = useCallback(() => {
    wsLogger.info('Connecting to unified WebSocket for trending', 'UnifiedTrending');
    
    // Connect to unified manager
    unifiedWebSocketManager.connect()
      .then(() => {
        // Subscribe to trending stream
        unifiedWebSocketManager.subscribeToTrending();
        wsLogger.info('Subscribed to trending stream', 'UnifiedTrending');
      })
      .catch(error => {
        wsLogger.error('Failed to connect to trending', 'UnifiedTrending', error);
        if (enableFallbackToRest) {
          fallbackToRestApi();
        }
      });
  }, [enableFallbackToRest, fallbackToRestApi]);

  /**
   * Disconnect from WebSocket (doesn't disconnect shared connection)
   */
  const disconnect = useCallback(() => {
    wsLogger.debug('Disconnecting from trending stream', 'UnifiedTrending');
    // Note: Don't disconnect the unified manager, just stop listening
    hasTriggeredFallback.current = false;
    
    // Clear fallback timer
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  /**
   * Force reconnection
   */
  const forceReconnect = useCallback(() => {
    hasTriggeredFallback.current = false;
    unifiedWebSocketManager.forceReconnect();
  }, []);

  // Setup event listeners and auto-connect with immediate subscription
  useEffect(() => {
    wsLogger.debug('Setting up unified trending WebSocket', 'UnifiedTrending');
    
    // Add event listeners to unified manager
    unifiedWebSocketManager.addEventListener('trending_update', handleTrendingUpdate);
    unifiedWebSocketManager.addEventListener('connection', handleConnectionChange);
    
    // ✅ CRITICAL FIX: Immediate connection and subscription on mount
    if (autoConnect) {
      console.log('🚀 UnifiedTrending: Immediately connecting and subscribing...');
      
      // Connect and immediately subscribe to trending
      unifiedWebSocketManager.connect()
        .then(() => {
          // Subscribe to trending stream immediately after connection
          unifiedWebSocketManager.subscribeToTrending();
          wsLogger.info('Subscribed to trending stream immediately', 'UnifiedTrending');
        })
        .catch(error => {
          wsLogger.error('Failed to connect to trending', 'UnifiedTrending', error);
          if (enableFallbackToRest) {
            fallbackToRestApi();
          }
        });
      
      // Setup fallback timer
      if (enableFallbackToRest) {
        fallbackTimerRef.current = setTimeout(() => {
          if (!isConnected && !hasTriggeredFallback.current) {
            wsLogger.warn('WebSocket connection timeout, falling back to REST', 'UnifiedTrending');
            fallbackToRestApi();
          }
        }, fallbackDelay);
      }
    }
    
    // Cleanup function
    return () => {
      wsLogger.debug('Cleaning up unified trending WebSocket', 'UnifiedTrending');
      isMountedRef.current = false;
      
      // Remove event listeners
      unifiedWebSocketManager.removeEventListener('trending_update', handleTrendingUpdate);
      unifiedWebSocketManager.removeEventListener('connection', handleConnectionChange);
      
      // Clear timers
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
      
      // Disconnect from trending (but keep shared connection alive)
      disconnect();
    };
  }, [autoConnect, enableFallbackToRest, fallbackDelay, disconnect, handleTrendingUpdate, handleConnectionChange, fallbackToRestApi]);

  return {
    isConnected,
    connectionStatus,
    connect,
    disconnect,
    forceReconnect,
    fallbackToRest: fallbackToRestApi,
  };
};

/**
 * Unified hook for token details WebSocket functionality
 * Replaces useTokenDetailsWebSocket with shared connection
 */
export const useUnifiedTokenDetails = ({
  tokenAddress,
  enabled = true,
  autoConnect = true,
}: UseUnifiedTokenDetailsOptions = {}): UnifiedTokenDetailsReturn => {
  // Local state
  const [isConnected, setIsConnected] = useState(false);
  const [tokenData, setTokenData] = useState<WebSocketTokenData | null>(null);
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<string>('disconnected');
  
  // Refs for cleanup
  const isMountedRef = useRef(true);
  const cleanupRef = useRef<(() => void) | null>(null);

  /**
   * Handle token data updates
   */
  const handleTokenUpdate = useCallback((data: WebSocketTokenData) => {
    if (!isMountedRef.current || !enabled) return;
    
    // Check if this update is for our token
    if (tokenAddress && (data.address === tokenAddress)) {
      console.log(`🔄 Unified: Token data updated for ${data.symbol}:`, {
        price: data.usdPrice,
        address: data.address
      });
      
      setTokenData(data);
      setLastUpdate(Date.now());
    }
  }, [tokenAddress, enabled]);

  /**
   * Handle connection status changes
   */
  const handleConnectionChange = useCallback((connectionData: any) => {
    if (!isMountedRef.current) return;
    
    const { status } = connectionData;
    setIsConnected(status === 'connected');
    setConnectionStatus(status);
  }, []);

  /**
   * Connect and subscribe to token
   */
  const connect = useCallback(async () => {
    if (!enabled || !tokenAddress) return;
    
    wsLogger.info('Connecting to unified WebSocket for token', 'UnifiedTokenDetails', { tokenAddress });
    
    try {
      // Connect to unified manager
      await unifiedWebSocketManager.connect();
      
      // Subscribe to token details
      const cleanup = unifiedWebSocketManager.subscribeToTokenDetails([tokenAddress]);
      cleanupRef.current = cleanup;
      
      wsLogger.info('Subscribed to token details', 'UnifiedTokenDetails', { tokenAddress });
    } catch (error) {
      wsLogger.error('Failed to connect to token details', 'UnifiedTokenDetails', error);
    }
  }, [enabled, tokenAddress]);

  /**
   * Disconnect from token
   */
  const disconnect = useCallback(() => {
    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
    }
  }, []);

  // Setup when token address changes
  useEffect(() => {
    if (!enabled || !tokenAddress) return;
    
    // Setup event listeners
    unifiedWebSocketManager.addEventListener('token_update', handleTokenUpdate);
    unifiedWebSocketManager.addEventListener('connection', handleConnectionChange);
    
    // Auto-connect
    if (autoConnect) {
      connect();
    }
    
    // Check for cached data
    const cachedData = unifiedWebSocketManager.getCachedTokenData(tokenAddress);
    if (cachedData) {
      setTokenData(cachedData);
      setLastUpdate(cachedData.lastUpdated || Date.now());
    }
    
    // Cleanup function
    return () => {
      wsLogger.debug('Cleaning up unified token details', 'UnifiedTokenDetails', { tokenAddress });
      
      // Remove event listeners
      unifiedWebSocketManager.removeEventListener('token_update', handleTokenUpdate);
      unifiedWebSocketManager.removeEventListener('connection', handleConnectionChange);
      
      // Disconnect from token
      disconnect();
      
      // Reset state
      setTokenData(null);
      setLastUpdate(null);
    };
  }, [enabled, tokenAddress, autoConnect, connect, disconnect, handleTokenUpdate, handleConnectionChange]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  return {
    isConnected,
    tokenData,
    lastUpdate,
    connectionStatus,
    connect,
    disconnect,
  };
};

/**
 * Unified hook for watchlist WebSocket functionality
 * Optimized for batch updates and shared connections
 */
export const useUnifiedWatchlist = ({
  enabled = true,
  autoConnect = true,
  batchUpdates = true,
  batchInterval = 1000,
}: UseUnifiedWatchlistOptions = {}): UnifiedWatchlistReturn => {
  const dispatch = useAppDispatch();
  
  // Get watchlist tokens from Redux
  const watchlistTokens = useAppSelector(state => state.watchlist.tokens);
  const webSocketConnected = useAppSelector(state => state.watchlist.webSocketConnected);
  
  // Local state
  const [isConnected, setIsConnected] = useState(false);
  const [liveTokenCount, setLiveTokenCount] = useState(0);
  
  // Refs for managing state and cleanup
  const isMountedRef = useRef(true);
  const subscribedTokensRef = useRef<Set<string>>(new Set());
  const pendingUpdatesRef = useRef<Array<{ address: string; updates: any }>>([]);
  const batchTimerRef = useRef<NodeJS.Timeout | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  /**
   * Process batched updates to reduce Redux dispatch frequency
   */
  const processBatchedUpdates = useCallback(() => {
    if (pendingUpdatesRef.current.length === 0) return;
    
    const updates = [...pendingUpdatesRef.current];
    pendingUpdatesRef.current = [];
    
    wsLogger.debug('Processing batched watchlist updates', 'UnifiedWatchlist', { updateCount: updates.length });
    dispatch(batchUpdateTokenDataFromWebSocket(updates));
  }, [dispatch]);

  /**
   * Handle token data updates with intelligent batching
   */
  const handleTokenUpdate = useCallback((data: WebSocketTokenData) => {
    if (!isMountedRef.current || !enabled) return;
    
    const address = data.address;
    if (!address || !subscribedTokensRef.current.has(address)) return;
    
    const updates = {
      price: data.usdPrice,
      priceChange24h: data.priceChange24h || 0,
      marketCap: data.mcap,
      liquidity: data.liquidity,
      volume24h: data.volume24h || 0,
    };
    
    if (batchUpdates) {
      // Add to batch queue
      pendingUpdatesRef.current.push({ address, updates });
      
      // Setup batch timer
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
   * Handle connection status changes
   */
  const handleConnectionChange = useCallback((connectionData: any) => {
    if (!isMountedRef.current) return;
    
    const { status } = connectionData;
    const connected = status === 'connected';
    
    setIsConnected(connected);
    dispatch(setWebSocketConnected(connected));
    
    if (connected) {
      // Re-subscribe to all watchlist tokens
      subscribeToTokens(watchlistTokens);
    } else {
      // Mark all tokens as not live
      dispatch(setTokensLiveStatus({
        addresses: Array.from(subscribedTokensRef.current),
        isLive: false,
      }));
      setLiveTokenCount(0);
    }
  }, [dispatch, watchlistTokens]);

  /**
   * Connect to unified WebSocket
   */
  const connect = useCallback(() => {
    if (!enabled) return;
    
    wsLogger.info('Connecting to unified WebSocket for watchlist', 'UnifiedWatchlist');
    unifiedWebSocketManager.connect().catch(error => {
      wsLogger.error('Failed to connect watchlist to unified WebSocket', 'UnifiedWatchlist', error);
    });
  }, [enabled]);

  /**
   * Disconnect from watchlist (doesn't disconnect shared connection)
   */
  const disconnect = useCallback(() => {
    wsLogger.debug('Disconnecting from watchlist', 'UnifiedWatchlist');
    
    // Cleanup subscriptions
    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
    }
    
    subscribedTokensRef.current.clear();
    setLiveTokenCount(0);
  }, []);

  /**
   * Subscribe to multiple tokens (optimized)
   */
  const subscribeToTokens = useCallback((addresses: string[]) => {
    if (!enabled || !addresses.length) return;
    
    wsLogger.info('Subscribing to watchlist tokens', 'UnifiedWatchlist', { tokenCount: addresses.length });
    
    // Cleanup previous subscriptions
    if (cleanupRef.current) {
      cleanupRef.current();
    }
    
    // Subscribe to new tokens
    cleanupRef.current = unifiedWebSocketManager.subscribeToWatchlistTokens(addresses);
    
    // Update local tracking
    subscribedTokensRef.current = new Set(addresses);
    setLiveTokenCount(addresses.length);
    
    // Mark tokens as live if connected
    if (isConnected) {
      dispatch(setTokensLiveStatus({
        addresses,
        isLive: true,
      }));
    }
  }, [enabled, isConnected, dispatch]);

  /**
   * Unsubscribe from tokens
   */
  const unsubscribeFromTokens = useCallback((addresses: string[]) => {
    wsLogger.debug('Unsubscribing from tokens', 'UnifiedWatchlist', { tokenCount: addresses.length });
    
    // Remove from local tracking
    addresses.forEach(addr => subscribedTokensRef.current.delete(addr));
    setLiveTokenCount(subscribedTokensRef.current.size);
    
    // Mark as not live
    dispatch(setTokensLiveStatus({
      addresses,
      isLive: false,
    }));
  }, [dispatch]);

  // Setup unified WebSocket integration
  useEffect(() => {
    if (!enabled) return;
    
    wsLogger.debug('Setting up unified watchlist WebSocket', 'UnifiedWatchlist');
    
    // Add event listeners
    unifiedWebSocketManager.addEventListener('token_update', handleTokenUpdate);
    unifiedWebSocketManager.addEventListener('connection', handleConnectionChange);
    
    // Auto-connect if enabled
    if (autoConnect) {
      connect();
    }
    
    return () => {
      wsLogger.debug('Cleaning up unified watchlist WebSocket', 'UnifiedWatchlist');
      isMountedRef.current = false;
      
      // Remove event listeners
      unifiedWebSocketManager.removeEventListener('token_update', handleTokenUpdate);
      unifiedWebSocketManager.removeEventListener('connection', handleConnectionChange);
      
      // Clear batch timer
      if (batchTimerRef.current) {
        clearTimeout(batchTimerRef.current);
        batchTimerRef.current = null;
      }
      
      // Process remaining updates
      processBatchedUpdates();
      
      // Disconnect
      disconnect();
    };
  }, [enabled, autoConnect, connect, disconnect, handleTokenUpdate, handleConnectionChange, processBatchedUpdates]);

  // Auto-subscribe to watchlist tokens when they change
  useEffect(() => {
    if (enabled && isConnected && watchlistTokens.length > 0) {
      subscribeToTokens(watchlistTokens);
    }
  }, [enabled, isConnected, watchlistTokens, subscribeToTokens]);

  return {
    isConnected,
    liveTokenCount,
    connect,
    disconnect,
    subscribeToTokens,
    unsubscribeFromTokens,
  };
};

/**
 * Optimized hook for SearchScreen that handles both trending and watchlist
 */
export interface UseSearchWebSocketOptions {
  selectedFilter: 'trending' | 'watchlist';
  watchlistTokens: string[];
  autoConnect?: boolean;
}

export interface UseSearchWebSocketReturn {
  isConnected: boolean;
  connectionStatus: string;
  trendingConnected: boolean;
  watchlistConnected: boolean;
  switchToTrending: () => void;
  switchToWatchlist: () => void;
  forceReconnect: () => void;
}

export const useSearchWebSocket = ({
  selectedFilter,
  watchlistTokens,
  autoConnect = true,
}: UseSearchWebSocketOptions): UseSearchWebSocketReturn => {
  const dispatch = useAppDispatch();
  
  // Local state
  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<string>('disconnected');
  const [trendingConnected, setTrendingConnected] = useState(false);
  const [watchlistConnected, setWatchlistConnected] = useState(false);
  
  // Refs for cleanup and debouncing
  const isMountedRef = useRef(true);
  const subscriptionCleanupRef = useRef<(() => void) | null>(null);
  
  // ✅ NEW: Batched dispatch for WebSocket updates
  const batchedDispatchRef = useRef<WebSocketBatchedDispatch | null>(null);
  
  // Initialize batched dispatch
  if (!batchedDispatchRef.current) {
    batchedDispatchRef.current = createWebSocketBatchedDispatch(dispatch);
  }
  
  // Debounced filter switching to prevent rapid subscription changes
  const debouncedFilterSwitch = useMemo(() => 
    debounce((filter: 'trending' | 'watchlist', tokens: string[]) => {
      wsLogger.debug('Switching subscription filter', 'SearchWebSocket', { filter, tokenCount: tokens.length });
      
      // Cleanup previous subscriptions
      if (subscriptionCleanupRef.current) {
        subscriptionCleanupRef.current();
        subscriptionCleanupRef.current = null;
      }
      
      // Subscribe to new filter
      if (filter === 'trending') {
        unifiedWebSocketManager.subscribeToTrending();
        setTrendingConnected(true);
        setWatchlistConnected(false);
      } else {
        subscriptionCleanupRef.current = unifiedWebSocketManager.subscribeToWatchlistTokens(tokens);
        setTrendingConnected(false);
        setWatchlistConnected(true);
      }
    }, 300)
  , []);

  /**
   * Handle connection status updates
   */
  const handleConnectionChange = useCallback((connectionData: any) => {
    if (!isMountedRef.current) return;
    
    const { status } = connectionData;
    const connected = status === 'connected';
    
    setIsConnected(connected);
    setConnectionStatus(status);
    
    // Update Redux state for both streams
    dispatch(setWebSocketStatus(status));
    dispatch(setWebSocketConnected(connected));
    
    wsLogger.info('Connection status changed', 'SearchWebSocket', { status });
  }, [dispatch]);

  /**
   * ✅ FIX: Handle trending updates with debugging
   */
  const handleTrendingUpdate = useCallback((tokens: TrendingToken[]) => {
    if (!isMountedRef.current || !batchedDispatchRef.current) return;
    
    // ✅ CRITICAL OPERATION DEFERRAL: Check if critical operations are active
    try {
      const { criticalOperationCoordinator } = require('@/shared/services/criticalOperationCoordinator');
      
      if (criticalOperationCoordinator.hasCriticalOperations()) {
        // Defer trending processing during critical operations
        criticalOperationCoordinator.deferOperation(
          `trending_search_${Date.now()}`,
          () => {
            wsLogger.debug('Deferred trending update', 'SearchWebSocket', { tokenCount: tokens.length });
            batchedDispatchRef.current!.dispatch(updateTrendingTokensFromWebSocket(tokens));
            wsLogger.debug('Deferred trending data batched for dispatch', 'SearchWebSocket');
          },
          'low', // Low priority
          3000  // Max 3 second delay
        );
        return;
      }
    } catch (error) {
      console.warn('⚠️ Critical operation check failed, processing immediately:', error);
    }
    
    // Process immediately if no critical operations
    wsLogger.debug('Received trending update', 'SearchWebSocket', { tokenCount: tokens.length });
    
    // ✅ OPTIMIZATION: Use batched dispatch for trending updates
    batchedDispatchRef.current.dispatch(updateTrendingTokensFromWebSocket(tokens));
    
    wsLogger.debug('Trending data batched for dispatch', 'SearchWebSocket');
  }, []);

  /**
   * ✅ IMPROVED: Handle token details updates with batched dispatching
   */
  const handleTokenDetailsUpdate = useCallback((data: WebSocketTokenData) => {
    if (!isMountedRef.current || !batchedDispatchRef.current) return;
    
    wsLogger.batchLog('DEBUG', 'Token details update received', 'SearchWebSocket', {
      symbol: data.symbol,
      price: data.usdPrice
    });
    
    // ✅ OPTIMIZATION: Use batched dispatch for both actions to reduce Redux churn
    const batchedDispatch = batchedDispatchRef.current;
    
    // 1. Batch merge token details for search trending display
    batchedDispatch.dispatchTokenUpdate(
      mergeTokenDetailsFromWebSocket({
        address: data.address,
        updates: {
          price: data.usdPrice,
          liquidity: data.liquidity,
          marketcap: data.mcap,
          priceChange24h: data.priceChange24h,
        }
      }),
      data.address
    );
    
    // 2. Batch update watchlist Redux state for live data
    batchedDispatch.dispatchTokenUpdate(
      updateTokenDataFromWebSocket({
        address: data.address,
        updates: {
          price: data.usdPrice,
          priceChange24h: data.priceChange24h || 0,
          marketCap: data.mcap || 0,
          liquidity: data.liquidity || 0,
          volume24h: data.volume24h || 0,
          dataSource: 'websocket',
          lastUpdated: Date.now(),
          isLive: true,
        }
      }),
      data.address
    );
    
    // Batch logging to reduce console spam
    wsLogger.batchLog('DEBUG', 'Token data batched for dispatch', 'SearchWebSocket', { symbol: data.symbol });
  }, []);

  /**
   * Switch to trending filter
   */
  const switchToTrending = useCallback(() => {
    debouncedFilterSwitch('trending', []);
  }, [debouncedFilterSwitch]);

  /**
   * Switch to watchlist filter
   */
  const switchToWatchlist = useCallback(() => {
    debouncedFilterSwitch('watchlist', watchlistTokens);
  }, [debouncedFilterSwitch, watchlistTokens]);

  /**
   * Force reconnection
   */
  const forceReconnect = useCallback(() => {
    unifiedWebSocketManager.forceReconnect();
  }, []);

  // ✅ FIX: Setup unified WebSocket integration with immediate connection
  useEffect(() => {
    wsLogger.debug('Setting up unified search WebSocket', 'SearchWebSocket');
    
    // Add event listeners
    unifiedWebSocketManager.addEventListener('connection', handleConnectionChange);
    unifiedWebSocketManager.addEventListener('trending_update', handleTrendingUpdate);
    unifiedWebSocketManager.addEventListener('token_update', handleTokenDetailsUpdate);
    
    // ✅ CRITICAL FIX: Always connect immediately on mount
    if (autoConnect) {
      console.log('🚀 SearchWebSocket: Immediately connecting and subscribing to trending...');
      
      // Immediately connect and subscribe to trending
      unifiedWebSocketManager.connect().then(() => {
        wsLogger.info('Unified WebSocket connected successfully', 'SearchWebSocket');
        
        // ✅ CRITICAL: Immediately subscribe to trending on connection
        unifiedWebSocketManager.subscribeToTrending();
        wsLogger.info('Subscribed to trending stream immediately', 'SearchWebSocket');
        
      }).catch(error => {
        wsLogger.error('Failed to setup unified search WebSocket', 'SearchWebSocket', error);
      });
    }
    
    return () => {
      wsLogger.debug('Cleaning up unified search WebSocket', 'SearchWebSocket');
      isMountedRef.current = false;
      
      // Remove event listeners
      unifiedWebSocketManager.removeEventListener('connection', handleConnectionChange);
      unifiedWebSocketManager.removeEventListener('trending_update', handleTrendingUpdate);
      unifiedWebSocketManager.removeEventListener('token_update', handleTokenDetailsUpdate);
      
      // Cleanup subscriptions
      if (subscriptionCleanupRef.current) {
        subscriptionCleanupRef.current();
        subscriptionCleanupRef.current = null;
      }
      
      // Cancel debounced operations
      debouncedFilterSwitch.cancel();
      
      // ✅ NEW: Cleanup batched dispatch
      if (batchedDispatchRef.current) {
        batchedDispatchRef.current.cleanup();
        batchedDispatchRef.current = null;
      }
    };
  }, [autoConnect]); // ✅ FIX: Include autoConnect to ensure proper initialization

  // ✅ IMPROVED: Enhanced filter and connection handling with immediate subscription
  useEffect(() => {
    if (isConnected) {
      wsLogger.info(`Updating subscription: ${selectedFilter} (${watchlistTokens.length} tokens)`, 'SearchWebSocket');
      
      // ✅ CRITICAL: Ensure trending is always subscribed immediately when connected
      if (selectedFilter === 'trending') {
        console.log('🔄 SearchWebSocket: Ensuring trending subscription is active...');
        unifiedWebSocketManager.subscribeToTrending();
      }
      
      debouncedFilterSwitch(selectedFilter, watchlistTokens);
    } else {
      wsLogger.debug(`WebSocket not connected, will retry ${selectedFilter} subscription when ready`, 'SearchWebSocket');
    }
  }, [selectedFilter, isConnected, watchlistTokens, debouncedFilterSwitch]);

  return {
    isConnected,
    connectionStatus,
    trendingConnected,
    watchlistConnected,
    switchToTrending,
    switchToWatchlist,
    forceReconnect,
  };
};
