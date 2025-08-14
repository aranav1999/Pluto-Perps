export interface WatchlistState {
  tokens: string[]; // Array of token contract addresses
  loading: boolean;
  error: string | null;
  lastUpdated: string | null;
}

export interface WatchlistAPIResponse {
  success: boolean;
  watchlist?: string[];
  message?: string;
  error?: string;
}