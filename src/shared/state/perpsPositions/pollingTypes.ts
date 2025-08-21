// ✅ SIMPLIFIED: Basic polling states (keeping for backward compatibility)
export enum PollingState {
  IDLE = 'idle',     // No polling active
  ACTIVE = 'active', // 100ms polling active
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

// ✅ SIMPLIFIED: Remove complex polling interfaces - no longer needed

// ✅ SIMPLIFIED: Keep only essential callback types
export type PositionClosingCallback = (closingInfo: PositionClosingInfo) => void; 