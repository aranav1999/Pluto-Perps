export enum PollingState {
  IDLE = 'idle',                           // No positions, no polling
  ORDER_VERIFICATION = 'order_verification', // 1s polling after order placed
  POSITION_MONITORING = 'position_monitoring', // 10s polling with active positions
  CLOSE_VERIFICATION = 'close_verification'   // 1s polling after close order
}

export interface PollingContext {
  walletAddress: string;
  triggeredBy: 'order_placement' | 'position_close' | 'manual_refresh' | 'background_sync';
  marketIndex?: number;
  expectedChange?: 'increase' | 'decrease';
  timestamp: number;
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
}

export interface PollingStateInfo {
  state: PollingState;
  interval: number;
  startTime: number;
  lastPollTime: number;
  attempts: number;
  context?: PollingContext;
}

// Callback types for state transitions
export type StateTransitionCallback = (transition: StateTransition) => void;
export type PollingCallback = (walletAddress: string, forced?: boolean) => Promise<void>;
export type PositionCountChangeCallback = (walletAddress: string, oldCount: number, newCount: number) => void; 