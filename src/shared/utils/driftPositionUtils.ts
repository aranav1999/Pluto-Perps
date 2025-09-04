/**
 * Drift Position Utilities
 * 
 * Reusable utilities that extract the exact data conversion logic from:
 * - HistoryScreen (rawPosition → Action)
 * - ActionsPage (drift_data → calculatedPnL)
 * - ActionDetailModal (createPositionFromPerpData)
 * 
 * This ensures 100% consistency between History screen and PnL modal data
 */

import { Action } from '@/core/profile/types';
import { Position } from '@/shared/state/perpsPositions/types';
import COLORS from '@/assets/colors';

/**
 * Convert raw drift position API response to Action format
 * Extracted from HistoryScreen.tsx lines 425-450
 */
export const convertDriftPositionToAction = (rawPosition: any): Action & { drift_data?: any } => {
  const action: Action & { drift_data?: any } = {
    id: rawPosition.txSig || rawPosition.fillRecordId || `drift_${Date.now()}_${Math.random()}`,
    signature: rawPosition.txSig || '',
    timestamp: rawPosition.ts ? rawPosition.ts * 1000 : Date.now(),
    type: 'perp_position',
    transactionType: 'perp_position',
    description: `${rawPosition.action || 'Trade'} - ${rawPosition.symbol || 'Unknown'}`,
    source: 'Drift Protocol',
    // Store raw Drift API data directly - no enrichment
    drift_data: rawPosition,
  };

  return action;
};

/**
 * Calculate PnL from drift_data and add calculatedPnL to action
 * Extracted from ActionsPage.tsx lines 494-518
 */
export const calculatePnLFromDriftData = (action: Action & { drift_data?: any }): void => {
  if (!(action as any).drift_data) return;

  const driftData = (action as any).drift_data;
  let pnlAmount = 0;

  // Calculate PnL from raw Drift data (exact same logic as ActionsPage)
  if (driftData?.quoteAssetAmountFilled &&
    driftData?.takerExistingQuoteEntryAmount !== undefined &&
    driftData?.userFee) {

    const quoteAmountFilled = parseFloat(driftData.quoteAssetAmountFilled);
    const existingQuoteEntry = parseFloat(driftData.takerExistingQuoteEntryAmount);
    const userFee = parseFloat(driftData.userFee);
    
    // ✅ FIXED: Use exact same logic as ActionsPage (line 476) - isLong represents original position direction
    const isLong = driftData.takerOrderDirection?.toLowerCase() === 'short';
    pnlAmount = isLong ? quoteAmountFilled - existingQuoteEntry - userFee : existingQuoteEntry - quoteAmountFilled - userFee;
  }

  const pnlColor = pnlAmount >= 0 ? COLORS.neonGreen : COLORS.neonRed;
  const pnlPrefix = pnlAmount >= 0 ? '+' : '';
  const pnlDisplay = `${pnlPrefix}$${pnlAmount.toFixed(2)}`;

  // Add calculated PnL to action for use in PnLSummaryModal (exact same as ActionsPage)
  (action as any).calculatedPnL = {
    amount: pnlAmount,
    color: pnlColor,
    prefix: pnlPrefix,
    display: pnlDisplay
  };
};

/**
 * Convert Action with drift_data to PnLSummaryModal Position format
 * Extracted from ActionDetailModal.tsx createPositionFromPerpData() lines 436-484
 */
export const createModalPositionFromAction = (action: Action & { drift_data?: any }): Position | null => {
  if (!(action as any).drift_data) return null;

  const driftData = (action as any).drift_data || {};
  
  // Extract PnL data (using calculatedPnL if available, otherwise calculate)
  const calculatedPnL = (action as any).calculatedPnL;
  const pnlValue = calculatedPnL?.amount || (action as any).pnl || driftData.pnl || 0;
  const pnlPercentage = (action as any).pnlPercentage || driftData.pnlPercentage || 0;

  // Calculate entry and current prices (exact same logic as ActionDetailModal)
  const baseAmount = typeof driftData.baseAssetAmountFilled === 'number'
    ? driftData.baseAssetAmountFilled
    : parseFloat(driftData.baseAssetAmountFilled) || 0;

  const entryQuoteAmount = typeof driftData.takerExistingQuoteEntryAmount === 'number'
    ? driftData.takerExistingQuoteEntryAmount
    : parseFloat(driftData.takerExistingQuoteEntryAmount) || 0;

  const exitQuoteAmount = typeof driftData.quoteAssetAmountFilled === 'number'
    ? driftData.quoteAssetAmountFilled
    : parseFloat(driftData.quoteAssetAmountFilled) || 0;

  const entryPrice = baseAmount > 0 && entryQuoteAmount > 0
    ? entryQuoteAmount / baseAmount
    : 0;

  const currentPrice = baseAmount > 0 && exitQuoteAmount > 0
    ? exitQuoteAmount / baseAmount
    : 0;

  // Extract market symbol (remove -PERP suffix)
  const marketSymbol = driftData.symbol?.replace('-PERP', '') || 'SOL';
  
  // ✅ FIXED: Use exact same logic as ActionsPage (line 475) for direction text
  // ActionsPage: directionText = driftData.takerOrderDirection?.toLowerCase() === 'long' ? 'SHORT' : 'LONG'
  const orderDirection = driftData.takerOrderDirection?.toLowerCase();
  const originalDirection = (orderDirection === 'long' ? 'SHORT' : 'LONG') as 'LONG' | 'SHORT';

  return {
    marketIndex: driftData.marketIndex || 0,
    market: marketSymbol,
    direction: originalDirection,
    leverage: 1, // Default value as it's not available in the closed position data
    collateral: entryQuoteAmount || 0,
    entryPrice,
    currentPrice,
    pnlValue,
    pnlPercentage,
    takeProfitPrice: null, // Not available in closed position data
    stopLossPrice: null,   // Not available in closed position data
    liquidationPrice: 0,   // Not available in closed position data
    baseAssetAmount: baseAmount,
    baseAssetAmountPrecise: (baseAmount * 1e9).toString(), // Convert to precise BN string format
    notionalValue: entryQuoteAmount || 0,
  };
};

/**
 * Process raw drift position API response and convert to Action format with calculated PnL
 * This combines the HistoryScreen and ActionsPage logic into one utility
 */
export const processDriftPositionApiResponse = (rawPosition: any): {
  action: Action & { drift_data?: any };
  modalPosition: Position | null;
} => {
  // Step 1: Convert to Action format (HistoryScreen logic)
  const action = convertDriftPositionToAction(rawPosition);
  
  // Step 2: Calculate PnL (ActionsPage logic)
  calculatePnLFromDriftData(action);
  
  // Step 3: Convert to modal format (ActionDetailModal logic)
  const modalPosition = createModalPositionFromAction(action);
  
  return { action, modalPosition };
};

/**
 * Find new position entries in API response after a given timestamp
 * Used to detect newly closed positions in the history
 */
export const findNewPositionEntries = (
  apiResponse: any,
  afterTimestamp: number,
  marketIndex?: number
): any[] => {
  if (!apiResponse || !apiResponse.success) return [];
  
  const records = apiResponse.records || [];
  
  const filteredRecords = records.filter((position: any) => {
    // Must have a timestamp and be close to the specified time
    const positionTimestamp = position.ts ? position.ts * 1000 : 0;
    
    // ✅ FIX: Allow entries within a 5-second window (before or after) to account for API precision
    // This handles the case where the API entry is created slightly before our tracking timestamp
    const timeDiff = Math.abs(positionTimestamp - afterTimestamp);
    const isWithinTimeWindow = timeDiff <= 20000; // 20 seconds window
    
    // If marketIndex is specified, filter by that market
    const isCorrectMarket = marketIndex === undefined || position.marketIndex === marketIndex;
    
    return isWithinTimeWindow && isCorrectMarket;
  });
  
  return filteredRecords;
};

/**
 * Check if a position entry represents a position closure
 * Closed positions typically have action types like 'fill', 'close', etc.
 */
export const isPositionCloseEntry = (position: any): boolean => {
  if (!position) return false;
  
  const action = position.action?.toLowerCase() || '';
  const actionExplanation = position.actionExplanation?.toLowerCase() || '';
  
  // ✅ BASED ON LOGS: Position closes have action: "fill" with actionExplanation containing "orderfilled"
  // Examples from logs: "orderFilledWithMatch", "orderFilledWithAmm"
  const isOrderFill = action === 'fill';
  const isMatchFill = actionExplanation.includes('orderfilled');
  
  return isOrderFill && isMatchFill;
};
