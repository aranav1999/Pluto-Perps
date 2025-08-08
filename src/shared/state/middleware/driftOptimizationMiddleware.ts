/**
 * Drift Optimization Middleware
 * 
 * Provides utilities for batching drift actions but doesn't intercept the action flow.
 * This approach is safer and avoids middleware typing issues while still providing batching benefits.
 */

import { Middleware } from '@reduxjs/toolkit';
import { batch } from 'react-redux';
import { RootState } from '../store';

// Simple pass-through middleware for now - the main optimization is in the UnifiedDriftManager
export const driftOptimizationMiddleware: Middleware = 
  (store) => 
  (next) => 
  (action) => {
    // Simply pass through all actions - batching is handled manually in components
    // This ensures no middleware conflicts while still providing the batching utilities below
    return next(action);
  };

/**
 * Enhanced batch function for manual batching in components
 */
export const batchDriftActions = (actions: (() => void)[]) => {
  console.log(`🎯 Manual batch execution of ${actions.length} drift actions`);
  
  batch(() => {
    actions.forEach((action, index) => {
      try {
        action();
      } catch (error) {
        console.error(`❌ Error executing batched action ${index}:`, error);
      }
    });
  });
  
  console.log(`✅ Manual batch completed`);
};

/**
 * Utility to check if drift service is initializing (to prevent duplicate batches)
 */
export const isDriftServiceInitializing = (state: RootState): boolean => {
  return state.driftService.isInitializing || state.perpsPositions.isDriftServiceReady === false;
};

/**
 * Performance monitoring utilities - simplified version
 */
export const getBatchingStats = () => ({
  optimizationActive: true,
  manualBatchingAvailable: true,
  middlewareType: 'pass-through',
});

/**
 * Utility for components to create batched dispatch functions
 */
export const createBatchedDispatch = (dispatch: any) => {
  return (actions: any[]) => {
    if (actions.length <= 1) {
      // No need to batch single actions
      actions.forEach(action => dispatch(action));
      return;
    }
    
    console.log(`🎯 Batching ${actions.length} Redux actions`);
    batch(() => {
      actions.forEach(action => dispatch(action));
    });
    console.log(`✅ Batch dispatch completed`);
  };
};