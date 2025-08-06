/**
 * Atomic Transactions Redux Selectors
 * 
 * Memoized selectors for atomic transaction state
 */

import { createSelector } from '@reduxjs/toolkit';
import { RootState } from '../store';

// Base selector
const selectAtomicTransactionsState = (state: RootState) => state.atomicTransactions;

// Active transactions selectors
export const selectActiveTransactions = createSelector(
  [selectAtomicTransactionsState],
  (state) => Object.values(state.activeTransactions)
);

export const selectActiveTransactionById = createSelector(
  [selectAtomicTransactionsState, (_, transactionId: string) => transactionId],
  (state, transactionId) => state.activeTransactions[transactionId]
);

export const selectActiveTransactionsByWallet = createSelector(
  [selectAtomicTransactionsState, (_, walletAddress: string) => walletAddress],
  (state, walletAddress) =>
    Object.values(state.activeTransactions).filter(
      transaction => transaction.walletAddress === walletAddress
    )
);

export const selectActiveTransactionsByType = createSelector(
  [selectAtomicTransactionsState, (_, type: 'deposit' | 'withdraw') => type],
  (state, type) =>
    Object.values(state.activeTransactions).filter(
      transaction => transaction.type === type
    )
);

// Completed transactions selectors
export const selectCompletedTransactions = createSelector(
  [selectAtomicTransactionsState],
  (state) => state.completedTransactions
);

export const selectCompletedTransactionsByWallet = createSelector(
  [selectAtomicTransactionsState, (_, walletAddress: string) => walletAddress],
  (state, walletAddress) =>
    state.completedTransactions.filter(
      transaction => transaction.walletAddress === walletAddress
    )
);

export const selectRecentCompletedTransactions = createSelector(
  [selectAtomicTransactionsState, (_, limit: number = 10) => limit],
  (state, limit) => state.completedTransactions.slice(0, limit)
);

export const selectTransactionStats = createSelector(
  [selectAtomicTransactionsState],
  (state) => {
    const completed = state.completedTransactions;
    const totalCompleted = completed.length;
    const successful = completed.filter(t => t.status === 'completed').length;
    const failed = completed.filter(t => t.status === 'failed').length;
    const rolledBack = completed.filter(t => t.status === 'rolled_back').length;
    
    return {
      totalCompleted,
      successful,
      failed,
      rolledBack,
      successRate: totalCompleted > 0 ? (successful / totalCompleted) * 100 : 0,
    };
  }
);

// State update queue selectors
export const selectPendingStateUpdates = createSelector(
  [selectAtomicTransactionsState],
  (state) => state.pendingStateUpdates
);

export const selectPendingStateUpdatesByTransaction = createSelector(
  [selectAtomicTransactionsState, (_, transactionId: string) => transactionId],
  (state, transactionId) =>
    state.pendingStateUpdates.filter(update => update.transactionId === transactionId)
);

export const selectStateUpdateQueueLength = createSelector(
  [selectAtomicTransactionsState],
  (state) => state.pendingStateUpdates.length
);

// System health selectors
export const selectSystemHealth = createSelector(
  [selectAtomicTransactionsState],
  (state) => state.systemHealth
);

export const selectIsSystemHealthy = createSelector(
  [selectAtomicTransactionsState],
  (state) => state.systemHealth.isHealthy
);

export const selectActiveTransactionCount = createSelector(
  [selectAtomicTransactionsState],
  (state) => state.systemHealth.activeCount
);

export const selectCanStartNewTransaction = createSelector(
  [selectAtomicTransactionsState],
  (state) => 
    state.systemHealth.isHealthy && 
    state.systemHealth.activeCount < state.systemHealth.maxConcurrent
);

// Configuration selectors
export const selectTransactionConfig = createSelector(
  [selectAtomicTransactionsState],
  (state) => state.config
);

// Complex selectors
export const selectTransactionProgress = createSelector(
  [selectAtomicTransactionsState, (_, transactionId: string) => transactionId],
  (state, transactionId) => {
    const transaction = state.activeTransactions[transactionId];
    if (!transaction) return null;
    
    return {
      id: transaction.id,
      type: transaction.type,
      status: transaction.status,
      currentStage: transaction.currentStage,
      progress: transaction.progress,
      duration: Date.now() - transaction.startTime,
      stageTimings: transaction.stageTimings,
    };
  }
);

export const selectWalletTransactionActivity = createSelector(
  [
    selectAtomicTransactionsState, 
    (_, walletAddress: string) => walletAddress
  ],
  (state, walletAddress) => {
    const active = Object.values(state.activeTransactions).filter(
      t => t.walletAddress === walletAddress
    );
    const completed = state.completedTransactions.filter(
      t => t.walletAddress === walletAddress
    ).slice(0, 5); // Last 5 completed
    
    return {
      hasActiveTransactions: active.length > 0,
      activeCount: active.length,
      activeTransactions: active,
      recentCompleted: completed,
      isBlocked: active.some(t => t.status === 'executing'), // Wallet blocked if any transaction executing
    };
  }
);

export const selectTransactionTimings = createSelector(
  [selectAtomicTransactionsState],
  (state) => {
    const completed = state.completedTransactions.filter(t => t.status === 'completed');
    
    if (completed.length === 0) {
      return {
        averageDuration: 0,
        averageValidation: 0,
        averageExecution: 0,
        averageStateUpdate: 0,
        totalTransactions: 0,
      };
    }
    
    const totalDuration = completed.reduce((sum, t) => sum + t.totalDuration, 0);
    const totalValidation = completed.reduce((sum, t) => sum + (t.stageTimings.validation || 0), 0);
    const totalExecution = completed.reduce((sum, t) => sum + (t.stageTimings.execution || 0), 0);
    const totalStateUpdate = completed.reduce((sum, t) => sum + (t.stageTimings.stateUpdate || 0), 0);
    
    return {
      averageDuration: totalDuration / completed.length,
      averageValidation: totalValidation / completed.length,
      averageExecution: totalExecution / completed.length,
      averageStateUpdate: totalStateUpdate / completed.length,
      totalTransactions: completed.length,
    };
  }
);

// Debug selectors
export const selectAtomicTransactionsDebugInfo = createSelector(
  [selectAtomicTransactionsState],
  (state) => ({
    activeTransactionIds: Object.keys(state.activeTransactions),
    completedTransactionCount: state.completedTransactions.length,
    pendingStateUpdatesCount: state.pendingStateUpdates.length,
    systemHealth: state.systemHealth,
    lastHealthCheck: new Date(state.systemHealth.lastHealthCheck).toISOString(),
  })
);