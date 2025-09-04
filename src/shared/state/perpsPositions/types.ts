import { PollingState, PositionClosingState, PositionClosingInfo } from './pollingTypes';
import { BN } from '@drift-labs/sdk';

// ✅ NEW: TPSL Order types for Redux caching
export interface TPSLOrder {
  orderId: number;
  marketIndex: number;
  orderType: 'triggerMarket' | 'triggerLimit';
  triggerPrice: number;
  direction: 'LONG' | 'SHORT';
  triggerCondition: 'above' | 'below';
  reduceOnly: boolean;
  status: 'open' | 'init' | 'pending';
  baseAssetAmount: number;
  createdAt?: number;
  lastActionStatus?: string;
  // ✅ NEW: Optimistic update support
  isOptimistic?: boolean;
  optimisticId?: string;
  optimisticStatus?: 'placing' | 'confirming' | 'confirmed' | 'failed';
  optimisticTimestamp?: number;
}

export interface TPSLOrdersState {
  orders: TPSLOrder[];
  loading: boolean;
  lastFetched: number;
  error: string | null;
}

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
  
  // ✅ NEW: TPSL Orders caching (replaces complex polling)
  tpslOrders: Record<string, TPSLOrdersState>; // Indexed by wallet address
  
  // ✅ NEW: Optimistic TPSL updates for immediate UI feedback
  optimisticTPSL: Record<string, {
    marketIndex: number;
    stopLossPrice?: number;
    takeProfitPrice?: number;
    optimisticId: string;
    status: 'placing' | 'confirming' | 'confirmed' | 'failed';
    timestamp: number;
  }[]>; // Indexed by wallet address
  
  // ✅ SIMPLIFIED: Basic polling support  
  isPollingActive: Record<string, boolean>; // Just track if polling is active
  positionCounts: Record<string, number>; // Keep for position count tracking
  
  // ✅ NEW: Position Close Polling for PnL Modal
  positionClosePolling: Record<string, PositionClosePollingState>; // Indexed by walletAddress:marketIndex
  
  // ✅ KEEP: Essential states
  positionClosingStates: Record<string, PositionClosingInfo>; // Indexed by walletAddress:marketIndex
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

// ✅ REMOVED: Complex polling state - no longer needed with simple 100ms polling

// ✅ NEW: Order tracking payload
export interface UpdateOrderTimestampPayload {
  walletAddress: string;
  timestamp: number;
}

// ✅ NEW: TPSL Orders Redux action payloads
export interface FetchTPSLOrdersPayload {
  walletAddress: string;
  forceRefresh?: boolean;
}

export interface CacheTPSLOrdersPayload {
  walletAddress: string;
  orders: TPSLOrder[];
}

export interface InvalidateTPSLCachePayload {
  walletAddress: string;
  reason: 'order_placed' | 'order_cancelled' | 'position_closed' | 'manual';
}

// ✅ SIMPLIFIED: Basic polling payloads
export interface UpdatePollingActivePayload {
  walletAddress: string;
  isActive: boolean;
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

// ✅ NEW: Position Close Polling State
export interface PositionClosePollingState {
  marketIndex: number;
  isPolling: boolean;
  startTime: number;
  closeInitiatedTimestamp: number; // When the close was initiated (for filtering new entries)
  intervalId: string; // Store as string for Redux serialization
  lastCheckedTimestamp: number;
  maxPollingDuration: number; // Maximum time to poll before giving up
}

// ✅ NEW: Position Close Polling Payloads
export interface StartPositionClosePollingPayload {
  walletAddress: string;
  marketIndex: number;
  closeInitiatedTimestamp: number;
}

export interface StopPositionClosePollingPayload {
  walletAddress: string;
  marketIndex: number;
  reason: 'found_entry' | 'timeout' | 'error' | 'manual';
}

export interface PositionClosePollingTickPayload {
  walletAddress: string;
  marketIndex: number;
}

// ✅ NEW: Optimistic TPSL action payloads
export interface AddOptimisticTPSLPayload {
  walletAddress: string;
  marketIndex: number;
  stopLossPrice?: number;
  takeProfitPrice?: number;
  optimisticId: string;
}

export interface ConfirmOptimisticTPSLPayload {
  walletAddress: string;
  marketIndex: number;
  optimisticId: string;
  success: boolean;
  errorMessage?: string;
}

export interface UpdateOptimisticTPSLStatusPayload {
  walletAddress: string;
  optimisticId: string;
  status: 'placing' | 'confirming' | 'confirmed' | 'failed';
} 