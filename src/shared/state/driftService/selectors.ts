import { createSelector } from '@reduxjs/toolkit';
import { RootState } from '../store';

// Base selector
const selectDriftServiceState = (state: RootState) => state.driftService;

// Simple selectors
export const selectDriftServiceStatus = createSelector(
  [selectDriftServiceState],
  (state) => state.status
);

export const selectIsDriftServiceReady = createSelector(
  [selectDriftServiceState],
  (state) => state.isReady
);

export const selectIsDriftServiceInitializing = createSelector(
  [selectDriftServiceState],
  (state) => state.isInitializing
);

export const selectDriftServiceError = createSelector(
  [selectDriftServiceState],
  (state) => state.error
);

export const selectHasDriftUserAccount = createSelector(
  [selectDriftServiceState],
  (state) => state.hasUserAccount
);

export const selectHasDriftSwiftAccount = createSelector(
  [selectDriftServiceState],
  (state) => state.hasSwiftAccount
);

export const selectDriftServiceCurrentWallet = createSelector(
  [selectDriftServiceState],
  (state) => state.currentWallet
);

// Complex selectors
export const selectIsCircuitBreakerOpen = createSelector(
  [selectDriftServiceState],
  (state) => {
    if (!state.circuitBreakerOpen) return false;
    if (!state.circuitBreakerOpenUntil) return false;
    return Date.now() < state.circuitBreakerOpenUntil;
  }
);

export const selectCanInitializeDriftService = createSelector(
  [selectDriftServiceState],
  (state) => {
    // Can't initialize if circuit breaker is open
    if (state.circuitBreakerOpen && state.circuitBreakerOpenUntil) {
      if (Date.now() < state.circuitBreakerOpenUntil) {
        return false;
      }
    }
    
    // Can't initialize if already initializing
    if (state.isInitializing) {
      return false;
    }
    
    // Can initialize if not ready or in error state
    return !state.isReady || state.status === 'error';
  }
);

export const selectDriftServiceInitProgress = createSelector(
  [selectDriftServiceState],
  (state) => ({
    attempts: state.initializationAttempts,
    lastAttemptTime: state.lastInitializationTime,
    errorCount: state.errorCount,
    lastErrorTime: state.lastErrorTime
  })
);

// Combined selector for component use
export const selectDriftServiceInfo = createSelector(
  [selectDriftServiceState],
  (state) => ({
    isReady: state.isReady,
    isInitializing: state.isInitializing,
    hasUserAccount: state.hasUserAccount,
    hasSwiftAccount: state.hasSwiftAccount,
    error: state.error,
    status: state.status,
    currentWallet: state.currentWallet
  })
); 