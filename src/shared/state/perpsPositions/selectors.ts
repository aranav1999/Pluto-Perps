import { createSelector } from '@reduxjs/toolkit';
import { RootState } from '../store';
import { Position } from './types';
import { PositionClosingState } from './pollingTypes';

// Base selector
const selectPerpsPositionsState = (state: RootState) => state.perpsPositions;

// Position selectors
export const selectPositions = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => {
    // ✅ FIXED: Add null checks to prevent proxy handler errors during cleanup
    try {
      if (!perpsState?.positions || !walletAddress) {
        return [];
      }
      return perpsState.positions[walletAddress] || [];
    } catch (error) {
      console.warn('⚠️ Error accessing positions, returning empty array');
      return [];
    }
  }
);

export const selectPositionsLoading = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.loading[walletAddress] || false
);

// ✅ NEW: Manual loading selector for user-initiated refreshes only
export const selectManualLoading = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.manualLoading[walletAddress] || false
);

// ✅ NEW: Fetch context selector for debugging and analytics
export const selectLastFetchContext = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.lastFetchContext[walletAddress] || null
);

// ✅ NEW: Combined selector for manual refresh state
export const selectIsManualRefreshInProgress = createSelector(
  [selectManualLoading, selectLastFetchContext],
  (manualLoading, lastContext) => 
    manualLoading && lastContext?.source === 'manual'
);

export const selectPositionsError = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.error[walletAddress] || null
);

export const selectHasUserAccount = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.hasUserAccount[walletAddress] || false
);

export const selectIsDriftServiceReady = createSelector(
  [selectPerpsPositionsState],
  (perpsState) => perpsState.isDriftServiceReady
);

// ✅ NEW: Polling-related selectors
export const selectPositionCount = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.positionCounts[walletAddress] || 0
);

export const selectPollingState = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.pollingStates[walletAddress] || 'idle'
);

export const selectRealPositionCount = createSelector(
  [selectPositions],
  (positions) => positions.filter(pos => !pos.isOptimistic).length
);

// ✅ NEW: Position closing state selectors with stale state detection
export const selectPositionClosingState = createSelector(
  [selectPerpsPositionsState, selectPositions, (state: RootState, walletAddress: string, marketIndex: number) => ({ walletAddress, marketIndex })],
  (perpsState, positions, { walletAddress, marketIndex }) => {
    // ✅ FIXED: Add null checks to prevent proxy handler errors
    try {
      if (!perpsState?.positionClosingStates || !walletAddress || marketIndex == null) {
        return null;
      }
      const key = `${walletAddress}:${marketIndex}`;
      const closingState = perpsState.positionClosingStates[key];
      
      if (!closingState) {
        return null;
      }
      
      // ✅ NEW: Detect stale closing states - if position exists and is not marked as closing, clear the state
      const currentPosition = positions.find(pos => pos.marketIndex === marketIndex);
      if (currentPosition && !(currentPosition as any).isClosing) {
        // Position exists but is not marked as closing - this is a stale closing state
        const staleAge = Date.now() - closingState.startTime;
        if (staleAge > 30000) { // 30 seconds - reasonable timeout for position close operations
          console.warn(`🧹 Detected stale closing state for market ${marketIndex} (age: ${Math.round(staleAge/1000)}s), clearing...`);
          // Note: We can't directly mutate Redux state here, but we can return null to ignore the stale state
          // The cleanup will happen in the next position fetch cycle
          return null;
        }
      }
      
      return closingState;
    } catch (error) {
      console.warn('⚠️ Error accessing position closing state, returning null');
      return null;
    }
  }
);

export const selectIsPositionClosing = createSelector(
  [selectPositionClosingState],
  (closingState) => {
    if (!closingState) return false;
    return [
      PositionClosingState.INITIATING,
      PositionClosingState.PENDING,
      PositionClosingState.CONFIRMING
    ].includes(closingState.state);
  }
);

export const selectPositionCloseConfirmed = createSelector(
  [selectPositionClosingState],
  (closingState) => {
    return closingState?.state === PositionClosingState.CONFIRMED;
  }
);

export const selectAllClosingPositions = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => {
    const closingStates = Object.entries(perpsState.positionClosingStates)
      .filter(([key]) => key.startsWith(`${walletAddress}:`))
      .map(([, closingInfo]) => closingInfo);
    return closingStates;
  }
);

// PnL Modal selectors - ✅ FIXED: Added null checks to prevent proxy errors
export const selectPnLModalState = createSelector(
  [selectPerpsPositionsState],
  (perpsState) => {
    try {
      return perpsState?.pnlModal || {
        isVisible: false,
        positionData: null,
        successMessage: '',
        sourceComponent: '',
        timestamp: 0,
        walletAddress: '',
        displayMode: 'celebration',
        isRealizedPnL: false,
      };
    } catch (error) {
      console.warn('⚠️ Error accessing PnL modal state, returning default');
      return {
        isVisible: false,
        positionData: null,
        successMessage: '',
        sourceComponent: '',
        timestamp: 0,
        walletAddress: '',
        displayMode: 'celebration',
        isRealizedPnL: false,
      };
    }
  }
);

export const selectShouldShowPnLModalForWallet = createSelector(
  [selectPnLModalState, (state: RootState, walletAddress: string) => walletAddress],
  (pnlModalState, walletAddress) => {
    return pnlModalState.isVisible && pnlModalState.walletAddress === walletAddress;
  }
);

// Combined selectors for component use
export const selectPositionsData = createSelector(
  [selectPositions, selectPositionsLoading, selectPositionsError, selectHasUserAccount, selectRealPositionCount, selectPollingState],
  (positions, loading, error, hasUserAccount, realPositionCount, pollingState) => ({
    positions,
    loading,
    error,
    hasUserAccount,
    realPositionCount,
    pollingState
  })
);

// Get loading state for a specific wallet
export const selectLoadingByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.loading[walletAddress] || false
);

// Get error state for a specific wallet
export const selectErrorByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.error[walletAddress] || null
);

// Get if user has account for a specific wallet
export const selectHasUserAccountByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.hasUserAccount[walletAddress] || false
);

// ✅ REMOVED: Duplicate selectIsDriftServiceReady - already declared above

// Get last fetched timestamp for a specific wallet
export const selectLastFetchedByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.lastFetched[walletAddress] || 0
);

// Get if data is stale for a specific wallet (older than 2 minutes)
export const selectIsDataStaleByWallet = createSelector(
  [selectLastFetchedByWallet],
  (lastFetched) => {
    const CACHE_DURATION = 2 * 60 * 1000; // 2 minutes
    return Date.now() - lastFetched > CACHE_DURATION;
  }
);

// Get position by market index for a specific wallet
export const selectPositionByMarketIndex = createSelector(
  [
    selectPositions,
    (state: RootState, walletAddress: string, marketIndex: number) => marketIndex
  ],
  (positions, marketIndex) => positions.find((p: Position) => p.marketIndex === marketIndex) || null
);

// Get total PnL for a wallet
export const selectTotalPnlByWallet = createSelector(
  [selectPositions],
  (positions) => positions.reduce((total: number, position: Position) => total + position.pnlValue, 0)
);

// Get total collateral for a wallet
export const selectTotalCollateralByWallet = createSelector(
  [selectPositions],
  (positions) => positions.reduce((total: number, position: Position) => total + position.collateral, 0)
);

// ✅ NEW: Polling-related selectors

// Get position count for a specific wallet
export const selectPositionCountByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.positionCounts[walletAddress] || 0
);

// Get polling state for a specific wallet
export const selectPollingStateByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.pollingStates[walletAddress] || 'idle'
);

// Get last order timestamp for a specific wallet
export const selectLastOrderTimestampByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.lastOrderTimestamp[walletAddress] || 0
);

// Get if position count has changed recently (within last 5 seconds)
export const selectHasRecentPositionChange = createSelector(
  [selectLastOrderTimestampByWallet],
  (lastOrderTimestamp) => {
    if (!lastOrderTimestamp) return false;
    return Date.now() - lastOrderTimestamp < 5000; // 5 seconds
  }
);

// Get non-optimistic position count for accurate polling logic
export const selectRealPositionCountByWallet = createSelector(
  [selectPositions],
  (positions) => positions.filter(pos => !pos.isOptimistic).length
);

// Get optimistic position count
export const selectOptimisticPositionCountByWallet = createSelector(
  [selectPositions],
  (positions) => positions.filter(pos => pos.isOptimistic).length
);

// ✅ REMOVED: Duplicate PnL Modal Selectors - already declared above

// Legacy selectors for backward compatibility if needed:
// - selectPnLModalState (use new one above)
// - selectShouldShowPnLModalForWallet (use new one above)
// - Additional granular selectors available above for specific PnL modal properties 