/**
 * DriftInitializationState Reducer - Unified state management for drift initialization
 * 
 * This provides atomic state updates for:
 * 1. Initialization progress tracking
 * 2. Error handling and recovery
 * 3. UI state coordination
 * 4. Performance metrics
 */

import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import {
  DriftInitializationState,
  DriftInitializationStatus,
  DriftInitializationStep,
  StartInitializationPayload,
  UpdateProgressPayload,
  CompleteStepPayload,
  SetErrorPayload,
  StartRecoveryPayload,
  UpdateRecoveryPayload,
  CompleteInitializationPayload,
} from './types';

const initialState: DriftInitializationState = {
  status: 'idle',
  isInitializing: false,
  isReady: false,
  walletAddress: null,
  
  progress: {
    currentStep: 'cache_validation',
    stepProgress: 0,
    overallProgress: 0,
    stepStartTime: 0,
    totalStartTime: 0,
  },
  
  error: null,
  
  recovery: {
    isRecovering: false,
    recoveryType: null,
    recoveryActions: [],
    needsUserAction: false,
  },
  
  metrics: {
    totalAttempts: 0,
    successfulAttempts: 0,
    failedAttempts: 0,
    avgInitTime: 0,
    warmStartSuccessRate: 0,
    failuresByStep: {
      'cache_validation': 0,
      'warm_start_attempt': 0,
      'connection_setup': 0,
      'drift_service_init': 0,
      'subscription_setup': 0,
      'service_verification': 0,
      'initial_data_load': 0,
      'position_fetch': 0,
      'polling_setup': 0,
      'complete': 0,
    },
  },
  
  config: {
    enableProgressTracking: true,
    enableMetrics: true,
    maxRetries: 3,
    timeoutMs: 30000,
    enableAutoRecovery: true,
  },
  
  uiStates: {
    showLoadingShimmer: false,
    showProgressBar: false,
    showErrorMessage: false,
    showRecoveryOptions: false,
    allowUserInteraction: true,
  },
};

// Step ordering for progress calculation
const stepOrder: DriftInitializationStep[] = [
  'cache_validation',
  'warm_start_attempt',
  'connection_setup',
  'drift_service_init',
  'subscription_setup',
  'service_verification',
  'initial_data_load',
  'position_fetch',
  'polling_setup',
  'complete',
];

// Helper function to calculate overall progress
const calculateOverallProgress = (currentStep: DriftInitializationStep, stepProgress: number): number => {
  const stepIndex = stepOrder.indexOf(currentStep);
  const completedSteps = stepIndex;
  const totalSteps = stepOrder.length;
  
  return Math.round(((completedSteps + stepProgress / 100) / totalSteps) * 100);
};

// Helper function to get user-friendly step names
const getStepDisplayName = (step: DriftInitializationStep): string => {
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
};

// Async thunk for coordinated initialization
export const performCoordinatedInitialization = createAsyncThunk(
  'driftInitialization/performCoordinated',
  async (payload: StartInitializationPayload, { dispatch, getState }) => {
    const { walletAddress, type, forceRestart } = payload;
    
    console.log(`🚀 Starting coordinated drift initialization (${type}) for:`, walletAddress.slice(0, 8) + '...');
    
    // This will coordinate with UnifiedDriftManager
    const { unifiedDriftManager } = require('@/shared/services/unifiedDriftManager');
    
    try {
      // The actual initialization will be handled by UnifiedDriftManager
      // This thunk coordinates the state updates
      
      if (type === 'recovery') {
        dispatch(startRecovery({ type: 'auto', reason: 'Automatic recovery initialization' }));
      }
      
      // The UnifiedDriftManager will call our progress update actions
      // during its initialization process
      
      return {
        success: true,
        walletAddress,
        type,
      };
      
    } catch (error) {
      console.error('Coordinated initialization failed:', error);
      throw error;
    }
  }
);

const driftInitializationSlice = createSlice({
  name: 'driftInitialization',
  initialState,
  reducers: {
    // Start initialization
    startInitialization: (state, action: PayloadAction<StartInitializationPayload>) => {
      const { walletAddress, type, forceRestart } = action.payload;
      
      console.log(`🚀 Starting drift initialization (${type})`);
      
      // Reset state for new initialization
      state.status = 'starting';
      state.isInitializing = true;
      state.isReady = false;
      state.walletAddress = walletAddress;
      state.error = null;
      
      // Reset progress
      state.progress = {
        currentStep: 'cache_validation',
        stepProgress: 0,
        overallProgress: 0,
        stepStartTime: Date.now(),
        totalStartTime: Date.now(),
      };
      
      // Update metrics
      state.metrics.totalAttempts += 1;
      
      // Update UI states
      state.uiStates = {
        showLoadingShimmer: true,
        showProgressBar: state.config.enableProgressTracking,
        showErrorMessage: false,
        showRecoveryOptions: false,
        allowUserInteraction: false,
      };
      
      console.log('✅ Drift initialization started, UI states updated');
    },

    // Update progress for current step
    updateProgress: (state, action: PayloadAction<UpdateProgressPayload>) => {
      const { step, stepProgress, overallProgress, estimatedTimeRemaining, message } = action.payload;
      
      // Update current step if it has changed
      if (state.progress.currentStep !== step) {
        state.progress.currentStep = step;
        state.progress.stepStartTime = Date.now();
      }
      
      state.progress.stepProgress = stepProgress;
      state.progress.overallProgress = overallProgress || calculateOverallProgress(step, stepProgress);
      
      if (estimatedTimeRemaining !== undefined) {
        state.progress.estimatedTimeRemaining = estimatedTimeRemaining;
      }
      
      // Update status based on step
      if (step === 'cache_validation' || step === 'warm_start_attempt') {
        state.status = 'validating';
      } else if (step === 'connection_setup') {
        state.status = 'connecting';
      } else if (step === 'drift_service_init' || step === 'subscription_setup') {
        state.status = 'subscribing';
      } else if (step === 'service_verification') {
        state.status = 'verifying';
      } else if (step === 'initial_data_load' || step === 'position_fetch' || step === 'polling_setup') {
        state.status = 'loading_data';
      }
      
      console.log(`📊 Progress updated: ${getStepDisplayName(step)} (${stepProgress}%) - Overall: ${state.progress.overallProgress}%`);
    },

    // Complete a step
    completeStep: (state, action: PayloadAction<CompleteStepPayload>) => {
      const { step, success, duration, data } = action.payload;
      
      if (success) {
        // Move to next step
        const currentIndex = stepOrder.indexOf(step);
        if (currentIndex < stepOrder.length - 1) {
          const nextStep = stepOrder[currentIndex + 1];
          state.progress.currentStep = nextStep;
          state.progress.stepProgress = 0;
          state.progress.stepStartTime = Date.now();
        }
        
        console.log(`✅ Step completed: ${getStepDisplayName(step)} (${duration}ms)`);
      } else {
        // Record failure
        state.metrics.failuresByStep[step] += 1;
        console.log(`❌ Step failed: ${getStepDisplayName(step)} (${duration}ms)`);
      }
    },

    // Set error state
    setError: (state, action: PayloadAction<SetErrorPayload>) => {
      const { error, shouldRetry, retryDelayMs } = action.payload;
      
      state.status = 'error';
      state.isInitializing = false;
      state.error = {
        ...error,
        timestamp: Date.now(),
      };
      
      // Update metrics
      state.metrics.failedAttempts += 1;
      state.metrics.failuresByStep[error.step] += 1;
      
      // Update UI states
      state.uiStates = {
        showLoadingShimmer: false,
        showProgressBar: false,
        showErrorMessage: true,
        showRecoveryOptions: !shouldRetry, // Show recovery if not retrying
        allowUserInteraction: true,
      };
      
      console.log(`❌ Initialization error at ${getStepDisplayName(error.step)}: ${error.message}`);
      
      // Schedule retry if requested
      if (shouldRetry && retryDelayMs) {
        setTimeout(() => {
          // This would trigger a retry - implementation depends on integration
          console.log(`🔄 Retrying after ${retryDelayMs}ms delay`);
        }, retryDelayMs);
      }
    },

    // Start recovery process
    startRecovery: (state, action: PayloadAction<StartRecoveryPayload>) => {
      const { type, reason, userTriggered } = action.payload;
      
      state.status = 'recovering';
      state.recovery = {
        isRecovering: true,
        recoveryType: type,
        recoveryStartTime: Date.now(),
        recoveryActions: [reason],
        needsUserAction: false,
      };
      
      // Update UI states
      state.uiStates = {
        showLoadingShimmer: true,
        showProgressBar: false,
        showErrorMessage: false,
        showRecoveryOptions: false,
        allowUserInteraction: !userTriggered,
      };
      
      console.log(`🔧 Starting ${type} recovery: ${reason}`);
    },

    // Update recovery progress
    updateRecovery: (state, action: PayloadAction<UpdateRecoveryPayload>) => {
      const { actions, needsUserAction, userActionMessage } = action.payload;
      
      if (state.recovery.isRecovering) {
        state.recovery.recoveryActions.push(...actions);
        
        if (needsUserAction !== undefined) {
          state.recovery.needsUserAction = needsUserAction;
          state.recovery.userActionMessage = userActionMessage;
          
          // Update UI to allow user interaction if needed
          if (needsUserAction) {
            state.uiStates.allowUserInteraction = true;
            state.uiStates.showRecoveryOptions = true;
          }
        }
      }
    },

    // Complete initialization (success or failure)
    completeInitialization: (state, action: PayloadAction<CompleteInitializationPayload>) => {
      const { success, totalDuration, type, accountState } = action.payload;
      
      if (success) {
        state.status = 'ready';
        state.isReady = true;
        state.metrics.successfulAttempts += 1;
        
        // Update average init time
        const totalSuccessful = state.metrics.successfulAttempts;
        state.metrics.avgInitTime = 
          (state.metrics.avgInitTime * (totalSuccessful - 1) + totalDuration) / totalSuccessful;
        
        // Update warm start success rate
        if (type === 'warm_start') {
          const warmStartAttempts = state.metrics.totalAttempts; // Simplified for now
          state.metrics.warmStartSuccessRate = 
            (state.metrics.successfulAttempts / warmStartAttempts) * 100;
        }
        
        state.metrics.lastSuccessfulInit = Date.now();
        
        console.log(`✅ Initialization completed successfully in ${totalDuration}ms (${type})`);
      } else {
        state.status = 'error';
        state.metrics.lastFailedInit = Date.now();
        
        console.log(`❌ Initialization failed after ${totalDuration}ms (${type})`);
      }
      
      state.isInitializing = false;
      state.progress.overallProgress = success ? 100 : state.progress.overallProgress;
      
      // Reset recovery state
      state.recovery = {
        isRecovering: false,
        recoveryType: null,
        recoveryActions: [],
        needsUserAction: false,
      };
      
      // Update UI states
      state.uiStates = {
        showLoadingShimmer: false,
        showProgressBar: false,
        showErrorMessage: !success,
        showRecoveryOptions: !success,
        allowUserInteraction: true,
      };
    },

    // Reset state (for logout or manual reset)
    resetState: (state) => {
      Object.assign(state, {
        ...initialState,
        metrics: state.metrics, // Preserve metrics across resets
        config: state.config,   // Preserve config
      });
      
      console.log('🔄 Drift initialization state reset');
    },

    // Update configuration
    updateConfig: (state, action: PayloadAction<Partial<DriftInitializationState['config']>>) => {
      Object.assign(state.config, action.payload);
    },

    // Manual UI state override (for special cases)
    setUIState: (state, action: PayloadAction<Partial<DriftInitializationState['uiStates']>>) => {
      Object.assign(state.uiStates, action.payload);
    },
  },
  
  extraReducers: (builder) => {
    // Handle coordinated initialization
    builder
      .addCase(performCoordinatedInitialization.pending, (state, action) => {
        // Already handled by startInitialization action
      })
      .addCase(performCoordinatedInitialization.fulfilled, (state, action) => {
        console.log('✅ Coordinated initialization completed');
      })
      .addCase(performCoordinatedInitialization.rejected, (state, action) => {
        console.error('❌ Coordinated initialization failed:', action.error.message);
        
        // Set error state
        driftInitializationSlice.caseReducers.setError(state, {
          type: 'driftInitialization/setError',
          payload: {
            error: {
              code: 'COORDINATED_INIT_FAILED',
              message: action.error.message || 'Coordinated initialization failed',
              step: state.progress.currentStep,
              recoverable: true,
              retryCount: 0,
              userFriendlyMessage: 'Failed to initialize drift service. Please try again.',
              possibleCauses: ['Network connectivity issues', 'Service temporarily unavailable'],
              recommendedActions: ['Check your internet connection', 'Try again in a moment'],
            },
            shouldRetry: false,
          },
        });
      });
  },
});

export const {
  startInitialization,
  updateProgress,
  completeStep,
  setError,
  startRecovery,
  updateRecovery,
  completeInitialization,
  resetState,
  updateConfig,
  setUIState,
} = driftInitializationSlice.actions;

export default driftInitializationSlice.reducer;
