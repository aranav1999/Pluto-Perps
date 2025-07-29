import { PollingState, PositionClosingState, PositionClosingInfo } from './pollingTypes';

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
  // ✅ NEW: Optimistic update support
  isOptimistic?: boolean;
  optimisticId?: string;
  optimisticTimestamp?: number;
  orderStatus?: 'placing' | 'filling' | 'processing' | 'confirmed';
}

// ✅ NEW: PnL Modal State Management
export interface PnLModalState {
  isVisible: boolean;
  positionData: Position | null;
  successMessage: string | null;
  sourceComponent: string | null;
  timestamp: number | null;
  walletAddress: string | null;
}

// ✅ NEW: PnL Modal Action Payloads
export interface ShowPnLModalPayload {
  walletAddress: string;
  positionData: Position;
  successMessage: string;
  sourceComponent: string;
}

export interface HidePnLModalPayload {
  walletAddress?: string; // Optional for cleanup purposes
}

// ✅ NEW: Optimistic position payload
export interface OptimisticPositionPayload {
  walletAddress: string;
  position: Position;
}

// ✅ NEW: Confirm optimistic position payload  
export interface ConfirmOptimisticPositionPayload {
  walletAddress: string;
  optimisticId: string;
  confirmedPosition?: Position;
}

// ✅ NEW: Update optimistic status payload
export interface UpdateOptimisticStatusPayload {
  walletAddress: string;
  optimisticId: string;
  status: 'placing' | 'filling' | 'processing' | 'confirmed';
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
  
  // ✅ NEW: Enhanced polling support
  // Position count tracking indexed by wallet address
  positionCounts: Record<string, number>;
  
  // Polling state tracking indexed by wallet address
  pollingStates: Record<string, PollingState>;
  
  // Last order timestamp indexed by wallet address (for tracking recent orders)
  lastOrderTimestamp: Record<string, number>;

  // ✅ NEW: Position Closing State Management
  positionClosingStates: Record<string, PositionClosingInfo>; // Indexed by walletAddress:marketIndex
  
  // ✅ NEW: PnL Modal State Management
  pnlModal: PnLModalState;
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

// ✅ NEW: Position closing payloads
export interface InitiatePositionClosePayload {
  walletAddress: string;
  marketIndex: number;
  positionData: Position;
}

export interface UpdatePositionClosingStatePayload {
  walletAddress: string;
  marketIndex: number;
  state: PositionClosingState;
  errorMessage?: string;
}

export interface ConfirmPositionClosePayload {
  walletAddress: string;
  marketIndex: number;
  finalPositionData?: Position;
}

// ✅ NEW: Position count update payload
export interface UpdatePositionCountPayload {
  walletAddress: string;
  count: number;
}

// ✅ NEW: Polling state update payload
export interface UpdatePollingStatePayload {
  walletAddress: string;
  state: PollingState;
}

// ✅ NEW: Order tracking payload
export interface UpdateOrderTimestampPayload {
  walletAddress: string;
  timestamp: number;
} 