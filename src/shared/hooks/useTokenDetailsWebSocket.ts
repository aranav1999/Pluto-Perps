import { useEffect, useCallback, useRef, useState } from 'react';
import { tokenDetailsWebSocketService, WebSocketTokenDetails } from '@/shared/services/tokenDetailsWebSocketService';

export interface UseTokenDetailsWebSocketOptions {
  tokenAddress?: string;
  enabled?: boolean;
  autoConnect?: boolean;
  expectedSymbol?: string;
}

export interface TokenDataWithAddress extends WebSocketTokenDetails {
  address: string;
}

export interface UseTokenDetailsWebSocketReturn {
  isConnected: boolean;
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'stale';
  tokenData: TokenDataWithAddress | null;
  lastUpdate: number | null;
  connect: () => void;
  disconnect: () => void;
  forceReconnect: () => void;
}

/**
 * Hook for managing individual token WebSocket connection and real-time data
 */
export const useTokenDetailsWebSocket = ({
  tokenAddress,
  enabled = true,
  autoConnect = true,
  expectedSymbol,
}: UseTokenDetailsWebSocketOptions = {}): UseTokenDetailsWebSocketReturn => {
  
  // State management
  const [tokenData, setTokenData] = useState<TokenDataWithAddress | null>(null);
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'stale'>('disconnected');
  const [isConnected, setIsConnected] = useState<boolean>(false);
  
  // Refs for preventing memory leaks
  const isMountedRef = useRef(true);

  /**
   * Handle token data updates from WebSocket
   */
  const handleTokenUpdate = useCallback((wsTokenData: TokenDataWithAddress) => {
    if (!isMountedRef.current) return;
    
    if (wsTokenData && wsTokenData.symbol) {
      console.log(`🔄 Token data updated via WebSocket for ${wsTokenData.symbol}:`, {
        price: wsTokenData.usdPrice,
        volume24h: wsTokenData.stats24h ? wsTokenData.stats24h.buyVolume + wsTokenData.stats24h.sellVolume : 0,
        address: wsTokenData.address
      });
      setTokenData(wsTokenData);
      setLastUpdate(Date.now());
    } else {
      console.warn('⚠️ Received invalid token data from WebSocket:', wsTokenData);
    }
  }, []);

  // Global update listener: handle cases where the stream uses a canonical alias mint but symbol matches
  const handleGlobalTokenUpdate = useCallback((wsTokenData: TokenDataWithAddress) => {
    if (!isMountedRef.current) return;
    if (!wsTokenData) return;

    const byAddress = tokenAddress && (wsTokenData.address === tokenAddress || wsTokenData.id === tokenAddress);
    const bySymbol = expectedSymbol && wsTokenData.symbol && wsTokenData.symbol.toUpperCase() === expectedSymbol.toUpperCase();

    if (byAddress || bySymbol) {
      handleTokenUpdate(wsTokenData);
    }
  }, [expectedSymbol, tokenAddress, handleTokenUpdate]);

  /**
   * Handle WebSocket connection status changes
   */
  const handleConnectionStatusChange = useCallback((connectionData: any) => {
    if (!isMountedRef.current) return;
    
    const { status } = connectionData;
    console.log('🔌 WebSocket connection status changed in hook:', status);
    
    setConnectionStatus(status);
    const nowConnected = status === 'connected';
    setIsConnected(nowConnected);
    
    // Auto-resubscribe on reconnect (in case another consumer disconnected the shared service)
    if (nowConnected && enabled && tokenAddress) {
      try {
        tokenDetailsWebSocketService.subscribeToToken(tokenAddress);
        console.log('📡 Re-subscribed to token after reconnect:', tokenAddress);
      } catch (e) {
        console.warn('⚠️ Failed to re-subscribe after reconnect:', e);
      }
    }
    
    // If we unexpectedly became disconnected while enabled, try to reconnect
    if (!nowConnected && enabled && tokenAddress) {
      connectWebSocket();
    }
  }, [enabled, tokenAddress, connectWebSocket]);

  /**
   * Connect to WebSocket and subscribe to token
   */
  const connectWebSocket = useCallback(async () => {
    if (!enabled || !tokenAddress) {
      console.log('⏭️ Skipping WebSocket connection - not enabled or no token address');
      return;
    }
    
    console.log(`🔌 Connecting to WebSocket for token: ${tokenAddress}`);
    
    try {
      setConnectionStatus('connecting');
      
      // Connect to WebSocket service
      await tokenDetailsWebSocketService.connect();
      
      // Subscribe to specific token
      tokenDetailsWebSocketService.subscribeToToken(tokenAddress);
      
      console.log(`✅ Successfully connected and subscribed to ${tokenAddress}`);
    } catch (error) {
      console.error('❌ Failed to connect to token details WebSocket:', error);
      setConnectionStatus('failed');
    }
  }, [enabled, tokenAddress]);

  /**
   * Disconnect from WebSocket
   */
  const disconnectWebSocket = useCallback(() => {
    if (tokenAddress) {
      console.log('🔌 Unsubscribing from token:', tokenAddress);
      tokenDetailsWebSocketService.unsubscribeFromToken(tokenAddress);
    }
    
    // Only disconnect service if no other tokens are subscribed
    const subscribedTokens = tokenDetailsWebSocketService.getSubscribedTokens();
    if (subscribedTokens.size === 0) {
      console.log('🔌 Disconnecting token details WebSocket service (no subscribers)');
      tokenDetailsWebSocketService.disconnect();
    }
    
    setConnectionStatus('disconnected');
    setIsConnected(false);
  }, [tokenAddress]);

  /**
   * Force reconnection
   */
  const forceReconnect = useCallback(() => {
    console.log('🔄 Force reconnecting token details WebSocket...');
    tokenDetailsWebSocketService.forceReconnect();
  }, []);

  // Set up event listeners and connection on mount or when tokenAddress changes
  useEffect(() => {
    if (!enabled || !tokenAddress) return;
    
    // Set up event listeners
    const tokenSpecificEvent = `token_update_${tokenAddress}`;
    tokenDetailsWebSocketService.addEventListener(tokenSpecificEvent, handleTokenUpdate);
    tokenDetailsWebSocketService.addEventListener('token_update', handleGlobalTokenUpdate);
    tokenDetailsWebSocketService.addEventListener('connection', handleConnectionStatusChange);
    
    // Auto-connect if enabled
    if (autoConnect) {
      connectWebSocket();
    }
    
         // Cleanup function
     return () => {
       console.log('🧹 Cleaning up token details WebSocket hook for:', tokenAddress);
       
       // Remove event listeners
       tokenDetailsWebSocketService.removeEventListener(tokenSpecificEvent, handleTokenUpdate);
       tokenDetailsWebSocketService.removeEventListener('token_update', handleGlobalTokenUpdate);
       tokenDetailsWebSocketService.removeEventListener('connection', handleConnectionStatusChange);
       
       // Unsubscribe from token
       if (tokenAddress) {
         tokenDetailsWebSocketService.unsubscribeFromToken(tokenAddress);
       }
       
       // Reset local state
       setTokenData(null);
       setLastUpdate(null);
     };
   }, [enabled, tokenAddress, autoConnect, connectWebSocket, handleTokenUpdate, handleConnectionStatusChange]);

   // Monitor connection health and sync status
   useEffect(() => {
     if (!enabled || !tokenAddress) return;
     
     const healthCheckInterval = setInterval(() => {
       if (!isMountedRef.current) return;
       
       const currentStatus = tokenDetailsWebSocketService.getConnectionStatus();
       const currentConnected = tokenDetailsWebSocketService.isWebSocketConnected();
       
       // Sync status if they differ
       if (currentStatus !== connectionStatus || currentConnected !== isConnected) {
         console.log(`🔄 Syncing WebSocket status: ${connectionStatus} -> ${currentStatus}`);
         setConnectionStatus(currentStatus);
         setIsConnected(currentConnected);
       }
     }, 30000); // Check every 30 seconds
     
     return () => {
       clearInterval(healthCheckInterval);
     };
   }, [enabled, tokenAddress, connectionStatus, isConnected]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

     return {
     isConnected,
     connectionStatus,
     tokenData,
     lastUpdate,
     connect: connectWebSocket,
     disconnect: disconnectWebSocket,
     forceReconnect,
   };
};

/**
 * Simplified hook for just getting real-time token data without connection controls
 */
export const useTokenWebSocketData = (tokenAddress?: string, enabled: boolean = true): {
  tokenData: WebSocketTokenDetails | null;
  isLive: boolean;
  lastUpdate: number | null;
} => {
  const { tokenData, isConnected, lastUpdate } = useTokenDetailsWebSocket({
    tokenAddress,
    enabled,
    autoConnect: true,
  });

  return {
    tokenData,
    isLive: isConnected && !!tokenData,
    lastUpdate,
  };
}; 