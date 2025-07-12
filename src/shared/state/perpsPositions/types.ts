export interface Position {
  marketIndex: number;
  market: string;
  direction: 'LONG' | 'SHORT';
  leverage: number;
  collateral: number;
  entryPrice: number;
  currentPrice: number;
  pnlValue: number;
  pnlPercentage: number;
  takeProfitPrice: number | null;
  stopLossPrice: number | null;
  liquidationPrice: number;
  baseAssetAmount: number;
  notionalValue: number;
  isClosing?: boolean; // ✅ NEW: Flag to indicate position is being closed
}

export interface PerpsPositionsState {
  // Positions data indexed by wallet address
  positions: Record<string, Position[]>;
  
  // Loading states indexed by wallet address
  loading: Record<string, boolean>;
  
  // Error states indexed by wallet address
  error: Record<string, string | null>;
  
  // Last fetch timestamp indexed by wallet address
  lastFetched: Record<string, number>;
  
  // Track if drift service is ready
  isDriftServiceReady: boolean;
  
  // Track if user has account
  hasUserAccount: Record<string, boolean>;
}

export interface ClosePositionPayload {
  walletAddress: string;
  marketIndex: number;
}

export interface EditStopLossPayload {
  position: Position;
}

export interface FetchPositionsPayload {
  walletAddress: string;
  forceRefresh?: boolean;
} 