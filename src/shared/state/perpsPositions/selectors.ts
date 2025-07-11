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