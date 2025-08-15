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

export interface WatchlistState {
  tokens: string[]; // Array of token contract addresses (persisted)
  tokenData: Record<string, WatchlistTokenData>; // Token data keyed by address (ephemeral)
  loading: boolean;
  error: string | null;
  lastUpdated: string | null;
  dataLoading: boolean; // Loading state for token data fetching
  dataError: string | null; // Error state for token data fetching
  lastDataUpdate: string | null; // When token data was last updated
}

export interface WatchlistAPIResponse {
  success: boolean;
  watchlist?: string[];
  message?: string;
  error?: string;
}