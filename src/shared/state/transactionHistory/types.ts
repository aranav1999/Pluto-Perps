export interface BirdeyeTokenInfo {
  symbol: string;
  decimals: number;
  address: string;
  amount: number;
  type: string;
  type_swap: 'from' | 'to';
  ui_amount: number;
  price: number;
  nearest_price: number;
  change_amount: number;
  ui_change_amount: number;
}

export interface BirdeyeTransaction {
  quote: BirdeyeTokenInfo;
  base: BirdeyeTokenInfo;
  base_price: number;
  quote_price: number;
  tx_hash: string;
  source: string;
  block_unix_time: number;
  tx_type: string;
  address: string;
  owner: string;
}

export interface TransactionHistoryState {
  data: Record<string, BirdeyeTransaction[]>; // Indexed by wallet address
  loading: Record<string, boolean>;
  loadingMore: Record<string, boolean>; // For pagination loading
  error: Record<string, string | null>;
  lastFetched: Record<string, number>;
  hasMore: Record<string, boolean>; // For pagination
  endReached: Record<string, boolean>; // Track if pagination end has been reached
  paginationState: Record<string, { 
    lastSwapTimestamp?: number, 
    lastTransferTimestamp?: number,
    stuckCount?: number,
    lastStuckTimestamp?: number 
  }>; // Timestamp-based pagination cursors with safety tracking
}

export interface FetchTransactionHistoryPayload {
  walletAddress: string;
  forceRefresh?: boolean;
  limit?: number;
  loadMore?: boolean; // For pagination
  dataSource?: 'wallet' | 'perps'; // Data source selection
  accountId?: string; // Optional accountId for perps transactions (from drift service)
}

export interface TransactionHistoryResponse {
  data: {
    items: BirdeyeTransaction[];
    has_next: boolean;
  };
  success: boolean;
} 