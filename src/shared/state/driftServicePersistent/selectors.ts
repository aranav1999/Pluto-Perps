import { createSelector } from '@reduxjs/toolkit';
import { RootState } from '../store';
import { WarmStartValidationResult, MAX_CACHE_AGE_MS, DRIFT_PERSISTENCE_VERSION } from './types';

// Base selector
const selectDriftServicePersistentState = (state: RootState) => state.driftServicePersistent;

// Core state selectors
export const selectPersistentCore = createSelector(
  [selectDriftServicePersistentState],
  (state) => state.core
);

export const selectPersistentWalletAddress = createSelector(
  [selectPersistentCore],
  (core) => core.walletAddress
);

export const selectPersistentActiveSubAccount = createSelector(
  [selectPersistentCore],
  (core) => core.activeSubAccountId
);

export const selectIsPersistentStateValid = createSelector(
  [selectPersistentCore],
  (core) => {
    if (!core.isValid) return false;
    
    const now = Date.now();
    const cacheAge = now - core.lastSuccessfulInit;
    return cacheAge < MAX_CACHE_AGE_MS;
  }
);

// Connection state selectors
export const selectPersistentConnection = createSelector(
  [selectDriftServicePersistentState],
  (state) => state.connection
);

export const selectIsConnectionCacheValid = createSelector(
  [selectPersistentConnection],
  (connection) => {
    if (!connection.isHealthy) return false;
    
    const now = Date.now();
    const validationAge = now - connection.lastValidated;
    return validationAge < (30 * 60 * 1000); // 30 minutes
  }
);

// Account state selectors
export const selectPersistentAccounts = createSelector(
  [selectDriftServicePersistentState],
  (state) => state.accounts
);

export const selectDiscoveredSubAccounts = createSelector(
  [selectPersistentAccounts],
  (accounts) => accounts.discovered
);

export const selectPersistentHasUserAccount = createSelector(
  [selectPersistentAccounts],
  (accounts) => accounts.hasUserAccount
);

export const selectIsAccountCacheValid = createSelector(
  [selectPersistentAccounts],
  (accounts) => {
    if (!accounts.hasUserAccount) return false;
    
    const now = Date.now();
    const verificationAge = now - accounts.lastVerified;
    return verificationAge < MAX_CACHE_AGE_MS;
  }
);

// Performance selectors
export const selectPersistentPerformance = createSelector(
  [selectDriftServicePersistentState],
  (state) => state.performance
);

export const selectAverageInitTime = createSelector(
  [selectPersistentPerformance],
  (performance) => Math.round(performance.avgInitTime)
);

export const selectWarmStartSuccessRate = createSelector(
  [selectPersistentPerformance],
  (performance) => {
    const totalAttempts = performance.warmStartCount + performance.fullInitCount;
    if (totalAttempts === 0) return 0;
    return Math.round((performance.warmStartCount / totalAttempts) * 100);
  }
);

// Warm start readiness selector
export const selectCanAttemptWarmStart = createSelector(
  [
    selectDriftServicePersistentState,
    (state: RootState, walletAddress: string) => walletAddress
  ],
  (persistentState, walletAddress) => {
    const now = Date.now();
    
    const isStateValid = persistentState.core.isValid && 
                        (now - persistentState.core.lastSuccessfulInit) < MAX_CACHE_AGE_MS;
    
    const isConnectionValid = persistentState.connection.isHealthy &&
                             (now - persistentState.connection.lastValidated) < (30 * 60 * 1000);
    
    const isAccountValid = persistentState.accounts.hasUserAccount &&
                          (now - persistentState.accounts.lastVerified) < MAX_CACHE_AGE_MS;
    
    return {
      canAttempt: isStateValid && 
                  persistentState.core.walletAddress === walletAddress &&
                  isConnectionValid && 
                  isAccountValid,
      reasons: {
        stateValid: isStateValid,
        walletMatch: persistentState.core.walletAddress === walletAddress,
        connectionValid: isConnectionValid,
        accountValid: isAccountValid,
      },
    };
  }
);

// Complete validation selector for warm start decision
export const selectWarmStartEligibility = createSelector(
  [selectDriftServicePersistentState, (state: RootState, walletAddress: string) => walletAddress],
  (persistentState, walletAddress) => {
    const now = Date.now();
    
    const eligibility = {
      eligible: false,
      confidence: 0,
      reasons: [] as string[],
      estimatedSavings: 0, // Estimated time savings in ms
    };

    // Check all requirements
    const checks = {
      walletMatch: persistentState.core.walletAddress === walletAddress,
      stateValid: persistentState.core.isValid,
      timeValid: (now - persistentState.core.lastSuccessfulInit) < MAX_CACHE_AGE_MS,
      connectionHealthy: persistentState.connection.isHealthy,
      accountValid: persistentState.accounts.hasUserAccount,
      versionMatch: persistentState.core.initVersion === DRIFT_PERSISTENCE_VERSION,
    };

    // Calculate confidence score
    const passedChecks = Object.values(checks).filter(Boolean).length;
    eligibility.confidence = (passedChecks / Object.keys(checks).length) * 100;

    // Determine eligibility
    eligibility.eligible = eligibility.confidence >= 80; // Need 80% confidence

    // Add reasons for failure
    if (!checks.walletMatch) eligibility.reasons.push('Wallet mismatch');
    if (!checks.stateValid) eligibility.reasons.push('Invalid state');
    if (!checks.timeValid) eligibility.reasons.push('Expired cache');
    if (!checks.connectionHealthy) eligibility.reasons.push('Connection unhealthy');
    if (!checks.accountValid) eligibility.reasons.push('Account data stale');
    if (!checks.versionMatch) eligibility.reasons.push('Version mismatch');

    // Estimate time savings based on historical data
    if (eligibility.eligible) {
      const fullInitAvg = persistentState.performance.avgInitTime || 8000; // Default 8s
      const estimatedWarmStart = 600; // Target 600ms
      eligibility.estimatedSavings = Math.max(0, fullInitAvg - estimatedWarmStart);
    }

    return eligibility;
  }
);

// Debug information selector
export const selectPersistentStateDebugInfo = createSelector(
  [selectDriftServicePersistentState],
  (state) => {
    const now = Date.now();
    
    return {
      core: {
        ...state.core,
        ageMinutes: state.core.lastSuccessfulInit > 0 
          ? Math.round((now - state.core.lastSuccessfulInit) / 60000) 
          : null,
      },
      connection: {
        ...state.connection,
        lastValidatedMinutes: state.connection.lastValidated > 0
          ? Math.round((now - state.connection.lastValidated) / 60000)
          : null,
      },
      accounts: {
        ...state.accounts,
        lastVerifiedMinutes: state.accounts.lastVerified > 0
          ? Math.round((now - state.accounts.lastVerified) / 60000)
          : null,
      },
      performance: {
        ...state.performance,
        warmStartPercentage: state.performance.warmStartCount + state.performance.fullInitCount > 0
          ? Math.round((state.performance.warmStartCount / (state.performance.warmStartCount + state.performance.fullInitCount)) * 100)
          : 0,
      },
    };
  }
);
