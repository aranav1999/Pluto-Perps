export enum PollingState {
  DISABLED = 'disabled',                   // No positions - zero polling (NEW)
  IDLE = 'idle',                          // Positions exist but not actively changing
  ORDER_VERIFICATION = 'order_verification', // 1s polling after order placed
  POSITION_MONITORING = 'position_monitoring', // 8s polling with active positions
  CLOSE_VERIFICATION = 'close_verification'   // 1s polling after close order
}

// ✅ NEW: Position Closing State Machine
export enum PositionClosingState {
  IDLE = 'idle',                           // No closing operations
  INITIATING = 'initiating',               // Button clicked, API call in progress
  PENDING = 'pending',                     // API success, waiting for blockchain confirmation
  CONFIRMING = 'confirming',               // Polling detected position removal
  CONFIRMED = 'confirmed',                 // Position fully closed, show celebration
  FAILED = 'failed'                        // Close failed at any stage
}

// ✅ NEW: Position Closing Info
export interface PositionClosingInfo {
  state: PositionClosingState;
  marketIndex: number;
  direction: 'LONG' | 'SHORT';
  market: string;
  startTime: number;
  positionData: {                          // Snapshot for PnL modal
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
  };
  errorMessage?: string;
  confirmationAttempts?: number;
  lastConfirmationTime?: number;
}

export interface PollingContext {
  walletAddress: string;
  triggeredBy: 'order_placement' | 'position_close' | 'manual_refresh' | 'background_sync';
  marketIndex?: number;
  expectedChange?: 'increase' | 'decrease';
  timestamp: number;
  // ✅ NEW: Position closing context
  positionClosingInfo?: PositionClosingInfo;
}

export interface StateTransition {
  from: PollingState;
  to: PollingState;
  context: PollingContext;
  reason: string;
}

export interface PollingConfig {
  idleInterval: number;
  verificationInterval: number;
  monitoringInterval: number;
  maxVerificationAttempts: number;
  verificationTimeoutMs: number;
  // ✅ NEW: Position closing specific config
  closeConfirmationRequired: number;       // Number of consecutive confirmations needed
  closeConfirmationIntervalMs: number;     // Interval between confirmation checks
  closeTimeoutMs: number;                  // Max time to wait for close confirmation
}

export interface PollingStateInfo {
  state: PollingState;
  interval: number;
  startTime: number;
  lastPollTime: number;
  attempts: number;
  context?: PollingContext;
  // ✅ NEW: Position closing state
  closingInfo?: PositionClosingInfo;
}

// ✅ NEW: Position closing callbacks
export type PositionClosingCallback = (closingInfo: PositionClosingInfo) => void;

export type StateTransitionCallback = (transition: StateTransition) => void;
export type PollingCallback = (walletAddress: string, forced?: boolean) => Promise<void>;
export type PositionCountChangeCallback = (walletAddress: string, oldCount: number, newCount: number) => void; 