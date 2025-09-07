/**
 * DriftInitializationState Selectors - Memoized selectors for drift initialization
 * 
 * This provides efficient access to:
 * 1. Initialization status and progress
 * 2. UI state flags
 * 3. Error and recovery information
 * 4. Performance metrics
 */

import { createSelector } from '@reduxjs/toolkit';
import { RootState } from '../store';
import { DriftInitializationStep } from './types';

// Base selector
const selectDriftInitializationState = (state: RootState) => state.driftInitialization;

// Core status selectors
export const selectDriftInitializationStatus = createSelector(
  [selectDriftInitializationState],
  (state) => state.status
);

export const selectIsDriftInitializing = createSelector(
  [selectDriftInitializationState],
  (state) => state.isInitializing
);

export const selectIsDriftReady = createSelector(
  [selectDriftInitializationState],
  (state) => state.isReady
);

export const selectDriftWalletAddress = createSelector(
  [selectDriftInitializationState],
  (state) => state.walletAddress
);

// Progress selectors
export const selectDriftInitializationProgress = createSelector(
  [selectDriftInitializationState],
  (state) => state.progress
);

export const selectCurrentInitializationStep = createSelector(
  [selectDriftInitializationState],
  (state) => state.progress.currentStep
);

export const selectOverallProgress = createSelector(
  [selectDriftInitializationState],
  (state) => state.progress.overallProgress
);

export const selectStepProgress = createSelector(
  [selectDriftInitializationState],
  (state) => state.progress.stepProgress
);

export const selectEstimatedTimeRemaining = createSelector(
  [selectDriftInitializationState],
  (state) => state.progress.estimatedTimeRemaining
);

// Error selectors
export const selectDriftInitializationError = createSelector(
  [selectDriftInitializationState],
  (state) => state.error
);

export const selectHasInitializationError = createSelector(
  [selectDriftInitializationState],
  (state) => !!state.error
);

export const selectIsRecoverableError = createSelector(
  [selectDriftInitializationState],
  (state) => state.error?.recoverable ?? false
);

export const selectErrorUserMessage = createSelector(
  [selectDriftInitializationState],
  (state) => state.error?.userFriendlyMessage
);

export const selectErrorRecommendations = createSelector(
  [selectDriftInitializationState],
  (state) => state.error?.recommendedActions ?? []
);

// Recovery selectors
export const selectDriftRecoveryState = createSelector(
  [selectDriftInitializationState],
  (state) => state.recovery
);

export const selectIsRecovering = createSelector(
  [selectDriftInitializationState],
  (state) => state.recovery.isRecovering
);

export const selectRecoveryType = createSelector(
  [selectDriftInitializationState],
  (state) => state.recovery.recoveryType
);

export const selectNeedsUserAction = createSelector(
  [selectDriftInitializationState],
  (state) => state.recovery.needsUserAction
);

export const selectUserActionMessage = createSelector(
  [selectDriftInitializationState],
  (state) => state.recovery.userActionMessage
);

export const selectRecoveryActions = createSelector(
  [selectDriftInitializationState],
  (state) => state.recovery.recoveryActions
);

// UI state selectors
export const selectDriftUIStates = createSelector(
  [selectDriftInitializationState],
  (state) => state.uiStates
);

export const selectShouldShowLoadingShimmer = createSelector(
  [selectDriftInitializationState],
  (state) => state.uiStates.showLoadingShimmer
);

export const selectShouldShowProgressBar = createSelector(
  [selectDriftInitializationState],
  (state) => state.uiStates.showProgressBar
);

export const selectShouldShowErrorMessage = createSelector(
  [selectDriftInitializationState],
  (state) => state.uiStates.showErrorMessage
);

export const selectShouldShowRecoveryOptions = createSelector(
  [selectDriftInitializationState],
  (state) => state.uiStates.showRecoveryOptions
);

export const selectAllowUserInteraction = createSelector(
  [selectDriftInitializationState],
  (state) => state.uiStates.allowUserInteraction
);

// Metrics selectors
export const selectDriftInitializationMetrics = createSelector(
  [selectDriftInitializationState],
  (state) => state.metrics
);

export const selectInitializationSuccessRate = createSelector(
  [selectDriftInitializationState],
  (state) => {
    const { successfulAttempts, totalAttempts } = state.metrics;
    return totalAttempts > 0 ? (successfulAttempts / totalAttempts) * 100 : 0;
  }
);

export const selectAverageInitTime = createSelector(
  [selectDriftInitializationState],
  (state) => state.metrics.avgInitTime
);

export const selectWarmStartSuccessRate = createSelector(
  [selectDriftInitializationState],
  (state) => state.metrics.warmStartSuccessRate
);

export const selectFailuresByStep = createSelector(
  [selectDriftInitializationState],
  (state) => state.metrics.failuresByStep
);

export const selectMostProblematicStep = createSelector(
  [selectDriftInitializationState],
  (state) => {
    const failures = state.metrics.failuresByStep;
    let maxFailures = 0;
    let problematicStep: DriftInitializationStep | null = null;
    
    Object.entries(failures).forEach(([step, count]) => {
      if (count > maxFailures) {
        maxFailures = count;
        problematicStep = step as DriftInitializationStep;
      }
    });
    
    // Return a stable reference by using JSON.stringify for consistent object comparison
    return { 
      step: problematicStep, 
      failures: maxFailures,
      _stable: `${problematicStep}-${maxFailures}` // Stable key for memoization
    };
  }
);

// Configuration selectors
export const selectDriftInitializationConfig = createSelector(
  [selectDriftInitializationState],
  (state) => state.config
);

export const selectIsProgressTrackingEnabled = createSelector(
  [selectDriftInitializationState],
  (state) => state.config.enableProgressTracking
);

export const selectIsMetricsEnabled = createSelector(
  [selectDriftInitializationState],
  (state) => state.config.enableMetrics
);

export const selectMaxRetries = createSelector(
  [selectDriftInitializationState],
  (state) => state.config.maxRetries
);

export const selectTimeoutMs = createSelector(
  [selectDriftInitializationState],
  (state) => state.config.timeoutMs
);

export const selectIsAutoRecoveryEnabled = createSelector(
  [selectDriftInitializationState],
  (state) => state.config.enableAutoRecovery
);

// Computed selectors
export const selectInitializationDuration = createSelector(
  [selectDriftInitializationState],
  (state) => {
    if (!state.isInitializing && !state.progress.totalStartTime) {
      return 0;
    }
    
    return Date.now() - state.progress.totalStartTime;
  }
);

export const selectCurrentStepDuration = createSelector(
  [selectDriftInitializationState],
  (state) => {
    if (!state.isInitializing && !state.progress.stepStartTime) {
      return 0;
    }
    
    return Date.now() - state.progress.stepStartTime;
  }
);

export const selectIsStuckInLoading = createSelector(
  [selectDriftInitializationState],
  (state) => {
    const duration = Date.now() - state.progress.totalStartTime;
    return state.isInitializing && duration > 60000; // Stuck if loading for more than 1 minute
  }
);

export const selectShouldShowRecovery = createSelector(
  [selectDriftInitializationState, selectIsStuckInLoading],
  (state, isStuck) => {
    return (
      state.status === 'error' ||
      state.recovery.needsUserAction ||
      isStuck ||
      state.uiStates.showRecoveryOptions
    );
  }
);

export const selectCurrentStepDisplayName = createSelector(
  [selectCurrentInitializationStep],
  (step) => {
    const stepNames: Record<DriftInitializationStep, string> = {
      'cache_validation': 'Validating cache',
      'warm_start_attempt': 'Quick start attempt',
      'connection_setup': 'Connecting to network',
      'drift_service_init': 'Initializing service',
      'subscription_setup': 'Setting up subscriptions',
      'service_verification': 'Verifying connection',
      'initial_data_load': 'Loading your data',
      'position_fetch': 'Loading positions',
      'polling_setup': 'Finalizing setup',
      'complete': 'Complete',
    };
    
    return stepNames[step] || step;
  }
);

// Complex combined selectors
export const selectInitializationSummary = createSelector(
  [
    selectDriftInitializationStatus,
    selectIsDriftInitializing,
    selectIsDriftReady,
    selectOverallProgress,
    selectCurrentStepDisplayName,
    selectHasInitializationError,
    selectIsRecovering,
  ],
  (status, isInitializing, isReady, progress, stepName, hasError, isRecovering) => ({
    status,
    isInitializing,
    isReady,
    progress,
    currentStepName: stepName,
    hasError,
    isRecovering,
    phase: isRecovering ? 'recovery' : isInitializing ? 'initializing' : isReady ? 'ready' : 'idle',
  })
);

export const selectUIControlState = createSelector(
  [
    selectShouldShowLoadingShimmer,
    selectShouldShowProgressBar,
    selectShouldShowErrorMessage,
    selectShouldShowRecovery,
    selectAllowUserInteraction,
    selectCurrentStepDisplayName,
    selectOverallProgress,
  ],
  (showShimmer, showProgress, showError, showRecovery, allowInteraction, stepName, progress) => ({
    showLoadingShimmer: showShimmer,
    showProgressBar: showProgress,
    showErrorMessage: showError,
    showRecoveryOptions: showRecovery,
    allowUserInteraction: allowInteraction,
    progressText: stepName,
    progressPercentage: progress,
    shouldBlockUI: !allowInteraction,
  })
);

export const selectPerformanceInsights = createSelector(
  [
    selectDriftInitializationMetrics,
    selectInitializationSuccessRate,
    selectMostProblematicStep,
  ],
  (metrics, successRate, problematicStep) => ({
    totalAttempts: metrics.totalAttempts,
    successRate,
    avgInitTime: metrics.avgInitTime,
    warmStartSuccessRate: metrics.warmStartSuccessRate,
    mostProblematicStep: problematicStep.step,
    mostProblematicStepFailures: problematicStep.failures,
    recentFailures: metrics.failedAttempts,
    needsAttention: successRate < 80 || problematicStep.failures > 3,
  })
);
