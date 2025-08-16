export interface WatchlistTokenData {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI: string;
  price: number;
  priceChange24h: number;
  marketCap: number;
  liquidity: number;
  volume24h: number;
}

// Enhanced WatchlistTokenData with real-time tracking
export interface EnhancedWatchlistTokenData extends WatchlistTokenData {
  // NEW: Real-time data tracking
  dataSource?: 'websocket' | 'api' | 'cache';
  lastUpdated?: number;
  isLive?: boolean;
  priceChangeToday?: number;
  volume24hChange?: number;
  liquidityChange?: number;
}

export interface WatchlistState {
  tokens: string[]; // Array of token contract addresses (persisted)
  tokenData: Record<string, EnhancedWatchlistTokenData>; // Enhanced token data keyed by address (ephemeral)
  loading: boolean;
  error: string | null;
  lastUpdated: string | null;
  dataLoading: boolean; // Loading state for token data fetching
  dataError: string | null; // Error state for token data fetching
  lastDataUpdate: string | null; // When token data was last updated
  // NEW: Real-time state
  liveTokens: string[]; // Array of token addresses that have live WebSocket updates
  webSocketConnected: boolean; // WebSocket connection status
  lastWebSocketUpdate: number | null; // Last WebSocket update timestamp
}

export interface WatchlistAPIResponse {
  success: boolean;
  watchlist?: string[];
  message?: string;
  error?: string;
}