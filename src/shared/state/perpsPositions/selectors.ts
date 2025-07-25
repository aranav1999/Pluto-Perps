import { createSelector } from '@reduxjs/toolkit';
import { RootState } from '../store';
import { Position } from './types';

// Base selector
const selectPerpsPositionsState = (state: RootState) => state.perpsPositions;

// Get positions for a specific wallet
export const selectPositionsByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.positions[walletAddress] || []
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

// Get if drift service is ready
export const selectIsDriftServiceReady = createSelector(
  [selectPerpsPositionsState],
  (perpsPositions) => perpsPositions.isDriftServiceReady
);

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
    selectPositionsByWallet,
    (state: RootState, walletAddress: string, marketIndex: number) => marketIndex
  ],
  (positions, marketIndex) => positions.find((p: Position) => p.marketIndex === marketIndex) || null
);

// Get total PnL for a wallet
export const selectTotalPnlByWallet = createSelector(
  [selectPositionsByWallet],
  (positions) => positions.reduce((total: number, position: Position) => total + position.pnlValue, 0)
);

// Get total collateral for a wallet
export const selectTotalCollateralByWallet = createSelector(
  [selectPositionsByWallet],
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
  [selectPositionsByWallet],
  (positions) => positions.filter(pos => !pos.isOptimistic).length
);

// Get optimistic position count
export const selectOptimisticPositionCountByWallet = createSelector(
  [selectPositionsByWallet],
  (positions) => positions.filter(pos => pos.isOptimistic).length
);

// ✅ NEW: PnL Modal Selectors

// Get PnL modal state
export const selectPnLModalState = createSelector(
  [selectPerpsPositionsState],
  (perpsPositions) => perpsPositions.pnlModal
);

// Get if PnL modal is visible
export const selectIsPnLModalVisible = createSelector(
  [selectPnLModalState],
  (pnlModal) => pnlModal.isVisible
);

// Get PnL modal position data
export const selectPnLModalPositionData = createSelector(
  [selectPnLModalState],
  (pnlModal) => pnlModal.positionData
);

// Get PnL modal success message
export const selectPnLModalSuccessMessage = createSelector(
  [selectPnLModalState],
  (pnlModal) => pnlModal.successMessage
);

// Get PnL modal source component
export const selectPnLModalSourceComponent = createSelector(
  [selectPnLModalState],
  (pnlModal) => pnlModal.sourceComponent
);

// Get PnL modal wallet address
export const selectPnLModalWalletAddress = createSelector(
  [selectPnLModalState],
  (pnlModal) => pnlModal.walletAddress
);

// Get if PnL modal should be shown for specific wallet
export const selectShouldShowPnLModalForWallet = createSelector(
  [selectPnLModalState, (state: RootState, walletAddress: string) => walletAddress],
  (pnlModal, walletAddress) => pnlModal.isVisible && pnlModal.walletAddress === walletAddress
); 