import { PollingState, PositionClosingState, PositionClosingInfo } from './pollingTypes';
import { BN } from '@drift-labs/sdk';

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
  baseAssetAmount: number; // ⚠️ DEPRECATED: Keep for backward compatibility, use baseAssetAmountPrecise
  notionalValue: number;
  // ✅ NEW: Precise amount stored as string for Redux, convert to BN when needed for TPSL orders
  baseAssetAmountPrecise: string;
  // ✅ NEW: Optimistic update support
  isOptimistic?: boolean;
  optimisticId?: string;
  optimisticTimestamp?: number;
  orderStatus?: 'placing' | 'filling' | 'processing' | 'confirmed';
  // ✅ NEW: Enhanced liquidation data
  liquidationRiskLevel?: 'extremely-safe' | 'safe' | 'moderate' | 'risky' | 'critical';
  liquidationConfidence?: 'low' | 'medium' | 'high';
  // ✅ NEW: Optimistic closing state for immediate UX feedback
  isClosingOptimistically?: boolean;
  closingOptimisticId?: string;
  closingStartTime?: number;
}

// ✅ NEW: PnL Modal State Management
export interface PnLModalState {
  isVisible: boolean;
  positionData: Position | null;
  successMessage: string | null;
  sourceComponent: string | null;
  timestamp: number | null;
  walletAddress: string | null;
  // ✅ NEW: Modal display mode for proper data flow
  displayMode: 'immediate' | 'confirmed' | 'celebration';
  // ✅ NEW: Track if this is final/realized PnL vs preliminary
  isRealizedPnL: boolean;
}

// ✅ NEW: PnL Modal Action Payloads
export interface ShowPnLModalPayload {
  walletAddress: string;
  positionData: Position;
  successMessage: string;
  sourceComponent: string;
  // ✅ NEW: Enhanced modal control
  displayMode?: 'immediate' | 'confirmed' | 'celebration';
  isRealizedPnL?: boolean;
  delayMs?: number; // Optional delay before showing modal
}

// ✅ NEW: Enhanced position close payloads for proper data flow
export interface InitiatePositionClosePayload {
  walletAddress: string;
  marketIndex: number;
  positionData: Position;
  showImmediateFeedback?: boolean; // Whether to show immediate closing status
}

export interface ConfirmPositionClosePayload {
  walletAddress: string;
  marketIndex: number;
  finalPositionData?: Position; // Final realized position data
  realizedPnL?: number; // Actual realized PnL amount
  showCelebrationModal?: boolean; // Whether to show celebration modal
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
  
  // ✅ NEW: Manual loading state for user-initiated refreshes only
  manualLoading: Record<string, boolean>;
  
  // Error states indexed by wallet address
  error: Record<string, string | null>;
  
  // Last fetch timestamp indexed by wallet address
  lastFetched: Record<string, number>;
  
  // ✅ NEW: Track context of last fetch for debugging and analytics
  lastFetchContext: Record<string, FetchContext>;
  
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
  source?: 'manual' | 'polling' | 'initial' | 'background'; // NEW: Track fetch source
}

// NEW: Interface for tracking fetch context
export interface FetchContext {
  source: 'manual' | 'polling' | 'initial' | 'background';
  timestamp: number;
  forceRefresh: boolean;
}

export interface UpdatePositionClosingStatePayload {
  walletAddress: string;
  marketIndex: number;
  state: PositionClosingState;
  errorMessage?: string;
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

// ✅ NEW: Optimistic position closing payloads
export interface MarkPositionAsClosingPayload {
  walletAddress: string;
  marketIndex: number;
  closingOptimisticId: string;
}

export interface RollbackPositionClosePayload {
  walletAddress: string;
  marketIndex: number;
  closingOptimisticId: string;
  errorMessage?: string;
} 