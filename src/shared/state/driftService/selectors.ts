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

// Server-side account status selectors (source of truth for UI)
export const selectServerDriftAccountStatus = createSelector(
  [selectDriftServiceState],
  (state) => state.serverAccountStatus.hasAccount
);

export const selectServerAccountLoading = createSelector(
  [selectDriftServiceState],
  (state) => state.serverAccountStatus.isLoading
);

export const selectServerAccountError = createSelector(
  [selectDriftServiceState],
  (state) => state.serverAccountStatus.error
);

export const selectServerAccountLastChecked = createSelector(
  [selectDriftServiceState],
  (state) => state.serverAccountStatus.lastChecked
);

// ✅ NEW: Centralized BalanceSection visibility logic (ONLY based on server API response)
export const selectShouldShowBalanceSection = createSelector(
  [selectDriftServiceState],
  (state) => {
    // Only show BalanceSection when server API has confirmed account existence
    // Drift service readiness is handled separately within BalanceSection component
    return state.serverAccountStatus.hasAccount;
  }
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
    currentWallet: state.currentWallet,
    // Server account status (source of truth for UI)
    serverAccountStatus: {
      hasAccount: state.serverAccountStatus.hasAccount,
      isLoading: state.serverAccountStatus.isLoading,
      error: state.serverAccountStatus.error,
      lastChecked: state.serverAccountStatus.lastChecked
    }
  })
); 