export interface QuickBuyState {
  amount: number; // Amount in SOL
}

export const QUICK_BUY_PRESET_AMOUNTS = [0.1, 0.5, 1, 5] as const;

export type QuickBuyPresetAmount = typeof QUICK_BUY_PRESET_AMOUNTS[number];