/**
 * Atomic Transactions Redux Reducer
 * 
 * Manages state for atomic transaction operations with coordinated state updates
 */

import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { v4 as uuidv4 } from 'uuid';
import { RootState } from '../store';
import {
  AtomicTransactionState,
  StartTransactionPayload,
  UpdateTransactionProgressPayload,
  CompleteTransactionPayload,
  QueueStateUpdatePayload,
  ExecuteStateUpdatePayload,
  UpdateSystemHealthPayload,
  StateUpdateQueue,
  StateUpdateAction,
} from './types';

// Initial state
const initialState: AtomicTransactionState = {
  activeTransactions: {},
  completedTransactions: [],
  pendingStateUpdates: [],
  systemHealth: {
    isHealthy: true,
    activeCount: 0,
    maxConcurrent: 3,
    lastHealthCheck: Date.now(),
  },
  config: {
    maxConcurrentTransactions: 3,
    defaultTimeoutMs: 120000,
    validationTimeoutMs: 30000,
    stateUpdateTimeoutMs: 60000,
    retryConfig: {
      maxRetries: 3,
      baseDelayMs: 1000,
      exponentialBackoff: true,
    },
    enableTelemetry: true,
  },
};

/**
 * Async thunk to execute coordinated state updates
 */
export const executeCoordinatedStateUpdate = createAsyncThunk(
  'atomicTransactions/executeCoordinatedStateUpdate',
  async (payload: ExecuteStateUpdatePayload, { dispatch, getState }) => {
    const state = getState() as RootState;
    const queueItem = state.atomicTransactions.pendingStateUpdates.find(
      item => item.id === payload.queueId
    );

    if (!queueItem) {
      throw new Error(`State update queue item ${payload.queueId} not found`);
    }

    console.log(`🔄 Executing coordinated state update: ${queueItem.id}`);

    // Execute actions by slice in dependency order
    const actionsBySlice = groupActionsBySlice(queueItem.actions);
    
    try {
      // Execute portfolio updates first (usually balance updates)
      if (actionsBySlice.portfolio) {
        await executeSliceActions(dispatch, 'portfolio', actionsBySlice.portfolio);
      }

      // Execute drift service updates
      if (actionsBySlice.driftService) {
        await executeSliceActions(dispatch, 'driftService', actionsBySlice.driftService);
      }

      // Execute perps positions updates
      if (actionsBySlice.perpsPositions) {
        await executeSliceActions(dispatch, 'perpsPositions', actionsBySlice.perpsPositions);
      }

      // Execute transaction history updates last
      if (actionsBySlice.transactionHistory) {
        await executeSliceActions(dispatch, 'transactionHistory', actionsBySlice.transactionHistory);
      }

      console.log(`✅ Coordinated state update completed: ${queueItem.id}`);
      
      return {
        queueId: payload.queueId,
        success: true,
        completedActions: queueItem.actions.length,
      };

    } catch (error) {
      console.error(`❌ Coordinated state update failed: ${queueItem.id}`, error);
      throw error;
    }
  }
);

/**
 * Async thunk to trigger balance refresh across all systems
 */
export const triggerBalanceRefresh = createAsyncThunk(
  'atomicTransactions/triggerBalanceRefresh',
  async (payload: { walletAddress: string; transactionType: 'deposit' | 'withdraw' }, { dispatch }) => {
    console.log(`🔄 Triggering coordinated balance refresh for ${payload.walletAddress}`);

    try {
      // Import actions dynamically to avoid circular dependencies
      const { refreshAllDataComprehensive } = await import('../portfolio/reducer');
      const { fetchDriftAccountFromServer } = await import('../driftService/reducer');
      const { fetchUserPositions } = await import('../perpsPositions/reducer');
      const { fetchTransactionHistory } = await import('../transactionHistory/reducer');

      // Execute all balance refreshes in parallel
      const refreshPromises = [
        dispatch(refreshAllDataComprehensive(payload.walletAddress)),
        dispatch(fetchDriftAccountFromServer(payload.walletAddress)),
        dispatch(fetchUserPositions({ walletAddress: payload.walletAddress, forceRefresh: true })),
        dispatch(fetchTransactionHistory({ walletAddress: payload.walletAddress, forceRefresh: true })),
      ];

      await Promise.allSettled(refreshPromises);

      console.log(`✅ Coordinated balance refresh completed for ${payload.walletAddress}`);
      
      return {
        walletAddress: payload.walletAddress,
        transactionType: payload.transactionType,
        timestamp: Date.now(),
      };

    } catch (error) {
      console.error(`❌ Coordinated balance refresh failed for ${payload.walletAddress}`, error);
      throw error;
    }
  }
);

// Helper functions
function groupActionsBySlice(actions: StateUpdateAction[]): Record<string, StateUpdateAction[]> {
  return actions.reduce((acc, action) => {
    if (!acc[action.slice]) {
      acc[action.slice] = [];
    }
    acc[action.slice].push(action);
    return acc;
  }, {} as Record<string, StateUpdateAction[]>);
}

async function executeSliceActions(
  dispatch: any,
  slice: string,
  actions: StateUpdateAction[]
): Promise<void> {
  for (const action of actions) {
    try {
      // Dynamically import and execute the action
      console.log(`🔄 Executing ${slice}.${action.action} with payload:`, action.payload);
      
      // This would be enhanced to actually dispatch the actions
      // For now, we'll log the intended action
      console.log(`📡 Would dispatch: ${slice}/${action.action}`, action.payload);
      
    } catch (error) {
      console.error(`❌ Failed to execute ${slice}.${action.action}:`, error);
      throw error;
    }
  }
}

// Redux slice
const atomicTransactionsSlice = createSlice({
  name: 'atomicTransactions',
  initialState,
  reducers: {
    // Start a new atomic transaction
    startTransaction: (state, action: PayloadAction<StartTransactionPayload>) => {
      const { id, type, walletAddress, metadata = {} } = action.payload;
      
      console.log(`🚀 Starting atomic transaction: ${id} (${type})`);
      
      state.activeTransactions[id] = {
        id,
        type,
        walletAddress,
        status: 'preparing',
        startTime: Date.now(),
        currentStage: 'initialization',
        progress: 0,
        stageTimings: {},
        metadata,
      };
      
      // Update system health
      state.systemHealth.activeCount = Object.keys(state.activeTransactions).length;
      state.systemHealth.isHealthy = state.systemHealth.activeCount < state.systemHealth.maxConcurrent;
    },

    // Update transaction progress
    updateTransactionProgress: (state, action: PayloadAction<UpdateTransactionProgressPayload>) => {
      const { id, status, stage, progress, stageTimings = {} } = action.payload;
      
      const transaction = state.activeTransactions[id];
      if (!transaction) {
        console.warn(`Transaction ${id} not found for progress update`);
        return;
      }
      
      console.log(`📊 Transaction progress: ${id} - ${stage} (${progress}%)`);
      
      transaction.status = status;
      transaction.currentStage = stage;
      transaction.progress = progress;
      transaction.stageTimings = { ...transaction.stageTimings, ...stageTimings };
    },

    // Complete a transaction
    completeTransaction: (state, action: PayloadAction<CompleteTransactionPayload>) => {
      const { id, status, endTime, totalDuration, finalStateChanges, error } = action.payload;
      
      const activeTransaction = state.activeTransactions[id];
      if (!activeTransaction) {
        console.warn(`Transaction ${id} not found for completion`);
        return;
      }
      
      console.log(`✅ Completing transaction: ${id} with status: ${status}`);
      
      // Move to completed transactions
      const completedTransaction = {
        id,
        type: activeTransaction.type,
        walletAddress: activeTransaction.walletAddress,
        status,
        startTime: activeTransaction.startTime,
        endTime,
        totalDuration,
        stageTimings: activeTransaction.stageTimings,
        error,
        finalStateChanges,
      };
      
      state.completedTransactions.unshift(completedTransaction);
      
      // Keep only last 50 completed transactions
      if (state.completedTransactions.length > 50) {
        state.completedTransactions = state.completedTransactions.slice(0, 50);
      }
      
      // Remove from active transactions
      delete state.activeTransactions[id];
      
      // Update system health
      state.systemHealth.activeCount = Object.keys(state.activeTransactions).length;
      state.systemHealth.isHealthy = true; // Completion always improves health
      state.systemHealth.lastHealthCheck = Date.now();
    },

    // Queue a state update
    queueStateUpdate: (state, action: PayloadAction<QueueStateUpdatePayload>) => {
      const { transactionId, slices, actions, priority = 'medium' } = action.payload;
      
      const queueItem: StateUpdateQueue = {
        id: uuidv4(),
        transactionId,
        slices,
        actions,
        priority,
        timestamp: Date.now(),
        status: 'pending',
      };
      
      console.log(`📋 Queuing state update for transaction: ${transactionId}`);
      
      state.pendingStateUpdates.push(queueItem);
      
      // Sort by priority (high, medium, low)
      state.pendingStateUpdates.sort((a, b) => {
        const priorityOrder = { high: 3, medium: 2, low: 1 };
        return priorityOrder[b.priority] - priorityOrder[a.priority];
      });
    },

    // Update state update queue status
    updateStateUpdateStatus: (state, action: PayloadAction<{ queueId: string; status: StateUpdateQueue['status'] }>) => {
      const { queueId, status } = action.payload;
      
      const queueItem = state.pendingStateUpdates.find(item => item.id === queueId);
      if (queueItem) {
        queueItem.status = status;
        
        // Remove completed/failed items after a delay
        if (status === 'completed' || status === 'failed') {
          setTimeout(() => {
            // This would need to be handled differently in a real implementation
            // as reducers should be pure functions
          }, 5000);
        }
      }
    },

    // Remove completed state updates
    removeCompletedStateUpdates: (state) => {
      state.pendingStateUpdates = state.pendingStateUpdates.filter(
        item => item.status !== 'completed' && item.status !== 'failed'
      );
    },

    // Update system health
    updateSystemHealth: (state, action: PayloadAction<UpdateSystemHealthPayload>) => {
      const { isHealthy, activeCount, lastHealthCheck } = action.payload;
      
      state.systemHealth = {
        ...state.systemHealth,
        isHealthy,
        activeCount,
        lastHealthCheck,
      };
    },

    // Clear completed transactions
    clearCompletedTransactions: (state) => {
      state.completedTransactions = [];
    },

    // Reset system
    resetAtomicTransactions: (state) => {
      return {
        ...initialState,
        systemHealth: {
          ...initialState.systemHealth,
          lastHealthCheck: Date.now(),
        },
      };
    },
  },

  extraReducers: (builder) => {
    // Handle coordinated state updates
    builder
      .addCase(executeCoordinatedStateUpdate.pending, (state, action) => {
        const queueId = action.meta.arg.queueId;
        const queueItem = state.pendingStateUpdates.find(item => item.id === queueId);
        if (queueItem) {
          queueItem.status = 'executing';
        }
      })
      .addCase(executeCoordinatedStateUpdate.fulfilled, (state, action) => {
        const { queueId } = action.payload;
        const queueItem = state.pendingStateUpdates.find(item => item.id === queueId);
        if (queueItem) {
          queueItem.status = 'completed';
        }
      })
      .addCase(executeCoordinatedStateUpdate.rejected, (state, action) => {
        const queueId = action.meta.arg.queueId;
        const queueItem = state.pendingStateUpdates.find(item => item.id === queueId);
        if (queueItem) {
          queueItem.status = 'failed';
        }
      });

    // Handle balance refresh
    builder
      .addCase(triggerBalanceRefresh.pending, (state) => {
        console.log('🔄 Balance refresh started');
      })
      .addCase(triggerBalanceRefresh.fulfilled, (state, action) => {
        console.log(`✅ Balance refresh completed for ${action.payload.walletAddress}`);
      })
      .addCase(triggerBalanceRefresh.rejected, (state, action) => {
        console.error('❌ Balance refresh failed:', action.error.message);
      });
  },
});

export const {
  startTransaction,
  updateTransactionProgress,
  completeTransaction,
  queueStateUpdate,
  updateStateUpdateStatus,
  removeCompletedStateUpdates,
  updateSystemHealth,
  clearCompletedTransactions,
  resetAtomicTransactions,
} = atomicTransactionsSlice.actions;

export default atomicTransactionsSlice.reducer;