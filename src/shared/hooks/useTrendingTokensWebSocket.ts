import { useEffect, useCallback, useRef } from 'react';
import { useAppDispatch, useAppSelector } from './useReduxHooks';
import { trendingTokensWebSocketService } from '@/shared/services/trendingTokensWebSocketService';
import { 
  updateTrendingTokensFromWebSocket, 
  setWebSocketStatus, 
  setIsUsingWebSocket,
  fetchTrendingTokens 
} from '@/shared/state/searchTokens/reducer';
import { TrendingToken } from '@/shared/state/searchTokens/reducer';

export interface UseTrendingTokensWebSocketOptions {
  autoConnect?: boolean;
  enableFallbackToRest?: boolean;
  fallbackDelay?: number; // Delay before falling back to REST API
}

export interface UseTrendingTokensWebSocketReturn {
  isConnected: boolean;
  connectionStatus: string;
  isUsingWebSocket: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  forceReconnect: () => void;
  fallbackToRest: () => void;
}

/**
 * Hook for managing trending tokens WebSocket connection and data
 */
export const useTrendingTokensWebSocket = ({
  autoConnect = true,
  enableFallbackToRest = true,
  fallbackDelay = 10000 // 10 seconds default fallback delay
}: UseTrendingTokensWebSocketOptions = {}): UseTrendingTokensWebSocketReturn => {
  const dispatch = useAppDispatch();
  
  // Get WebSocket status from Redux
  const webSocketStatus = useAppSelector(state => state.searchTokens.webSocketStatus);
  const isUsingWebSocket = useAppSelector(state => state.searchTokens.isUsingWebSocket);
  const connectionRetryCount = useAppSelector(state => state.searchTokens.connectionRetryCount);
  
  // Refs for managing timers and preventing memory leaks
  const fallbackTimerRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectTimerRef = useRef<NodeJS.Timeout | null>(null);
  const hasTriggeredFallback = useRef(false);
  const isMountedRef = useRef(true);

  /**
   * Handle trending data updates from WebSocket
   */
  const handleTrendingUpdate = useCallback((tokens: TrendingToken[]) => {
    if (!isMountedRef.current) return;
    
    console.log('🔄 Updating trending tokens from WebSocket:', tokens.length, 'tokens');
    dispatch(updateTrendingTokensFromWebSocket(tokens));
  }, [dispatch]);

  /**
   * Handle WebSocket connection status changes
   */
  const handleConnectionStatusChange = useCallback((connectionData: any) => {
    if (!isMountedRef.current) return;
    
    const { status, attempt, error } = connectionData;
    console.log('🔌 WebSocket connection status changed:', status);
    
    dispatch(setWebSocketStatus(status));
    
    // Handle different connection states
    switch (status) {
      case 'connected':
        hasTriggeredFallback.current = false;
        // Clear any pending fallback timer
        if (fallbackTimerRef.current) {
          clearTimeout(fallbackTimerRef.current);
          fallbackTimerRef.current = null;
        }
        break;
        
             case 'disconnected':
       case 'failed':
         // Start fallback timer if not already triggered and fallback is enabled
         if (enableFallbackToRest && !hasTriggeredFallback.current && !fallbackTimerRef.current) {
           console.log(`⏰ Starting fallback timer (${fallbackDelay}ms)`);
           fallbackTimerRef.current = setTimeout(() => {
             if (!isMountedRef.current || hasTriggeredFallback.current) return;
             console.log('⏰ Fallback timer triggered, switching to REST API');
             fallbackToRestApi();
           }, fallbackDelay);
         }
         break;
    }
     }, [dispatch, enableFallbackToRest, fallbackDelay]);

  /**
   * Fallback to REST API
   */
  const fallbackToRestApi = useCallback(() => {
    if (hasTriggeredFallback.current) return;
    
    hasTriggeredFallback.current = true;
    console.log('🔄 Falling back to REST API for trending tokens');
    
    dispatch(setIsUsingWebSocket(false));
    dispatch(fetchTrendingTokens());
    
    // Still try to reconnect WebSocket in background
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
    }
    
    reconnectTimerRef.current = setTimeout(() => {
      if (!isMountedRef.current) return;
      console.log('🔄 Attempting background WebSocket reconnection...');
      connectWebSocket();
    }, 30000); // Try reconnecting every 30 seconds
  }, [dispatch]);

  /**
   * Connect to WebSocket
   */
  const connectWebSocket = useCallback(async () => {
    try {
      console.log('🚀 Connecting to trending tokens WebSocket...');
      dispatch(setWebSocketStatus('connecting'));
      dispatch(setIsUsingWebSocket(true));
      
      await trendingTokensWebSocketService.connect();
         } catch (error) {
       console.error('❌ Failed to connect to WebSocket:', error);
       dispatch(setWebSocketStatus('failed'));
       
       if (enableFallbackToRest) {
         fallbackToRestApi();
       }
     }
   }, [dispatch, enableFallbackToRest, fallbackToRestApi]);

  /**
   * Disconnect from WebSocket
   */
  const disconnectWebSocket = useCallback(() => {
    console.log('🔌 Disconnecting from trending tokens WebSocket...');
    trendingTokensWebSocketService.disconnect();
    dispatch(setWebSocketStatus('disconnected'));
    dispatch(setIsUsingWebSocket(false));
    
    // Clear timers
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, [dispatch]);

  /**
   * Force reconnection
   */
  const forceReconnect = useCallback(() => {
    console.log('🔄 Force reconnecting trending tokens WebSocket...');
    hasTriggeredFallback.current = false;
    
    // Clear timers
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    
    trendingTokensWebSocketService.forceReconnect();
  }, []);

  /**
   * Manual fallback to REST API
   */
  const fallbackToRest = useCallback(() => {
    fallbackToRestApi();
  }, [fallbackToRestApi]);

  // Set up event listeners and connection on mount
  useEffect(() => {
    console.log('🔧 Setting up trending tokens WebSocket hook...');
    
    // Set up event listeners
    trendingTokensWebSocketService.addEventListener('trending_update', handleTrendingUpdate);
    trendingTokensWebSocketService.addEventListener('connection', handleConnectionStatusChange);
    
    // Auto-connect if enabled
    if (autoConnect) {
      connectWebSocket();
    }
    
    // Cleanup function
    return () => {
      console.log('🧹 Cleaning up trending tokens WebSocket hook...');
      isMountedRef.current = false;
      
      // Remove event listeners
      trendingTokensWebSocketService.removeEventListener('trending_update', handleTrendingUpdate);
      trendingTokensWebSocketService.removeEventListener('connection', handleConnectionStatusChange);
      
      // Clear timers
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
      }
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      
      // Disconnect WebSocket
      disconnectWebSocket();
    };
  }, [autoConnect, connectWebSocket, disconnectWebSocket, handleTrendingUpdate, handleConnectionStatusChange]);

  // Monitor connection health
  useEffect(() => {
    if (!isUsingWebSocket) return;
    
    const healthCheckInterval = setInterval(() => {
      if (!isMountedRef.current) return;
      
      const currentStatus = trendingTokensWebSocketService.getConnectionStatus();
      const reduxStatus = webSocketStatus;
      
      // Sync Redux status with service status if they differ
      if (currentStatus !== reduxStatus) {
        console.log(`🔄 Syncing WebSocket status: ${reduxStatus} -> ${currentStatus}`);
        dispatch(setWebSocketStatus(currentStatus));
      }
      
      // Check if connection is stale and trigger reconnection if needed
      if (currentStatus === 'stale' || (!trendingTokensWebSocketService.isHealthy() && currentStatus === 'connected')) {
        console.warn('⚠️ WebSocket connection appears stale, forcing reconnection...');
        forceReconnect();
      }
    }, 30000); // Check every 30 seconds
    
    return () => {
      clearInterval(healthCheckInterval);
    };
  }, [isUsingWebSocket, webSocketStatus, dispatch, forceReconnect]);

  return {
    isConnected: trendingTokensWebSocketService.isWebSocketConnected(),
    connectionStatus: webSocketStatus,
    isUsingWebSocket,
    connect: connectWebSocket,
    disconnect: disconnectWebSocket,
    forceReconnect,
    fallbackToRest,
  };
}; 