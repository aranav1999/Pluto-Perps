/**
 * Atomic Transaction Middleware
 * 
 * Redux middleware that coordinates state updates across all slices when
 * atomic transactions complete, ensuring perfect state consistency.
 */

import { Middleware, UnknownAction } from '@reduxjs/toolkit';
import { RootState } from '../store';
import {
  startTransaction,
  updateTransactionProgress,
  completeTransaction,
  queueStateUpdate,
  triggerBalanceRefresh,
} from '../atomicTransactions/reducer';

// Import specific actions from other slices that indicate transaction completion
const WITHDRAW_COMPLETION_ACTIONS = [
  'portfolio/setWithdrawFlowState', // When withdraw flow completes
  'driftService/handleAccountDeletion', // When account operations complete
];

const DEPOSIT_COMPLETION_ACTIONS = [
  'portfolio/setDepositFlowState', // When deposit flow completes
  'driftService/updateServerAccountStatus', // When account status changes
];

const BALANCE_AFFECTING_ACTIONS = [
  'perpsPositions/fetchUserPositions/fulfilled',
  'portfolio/refreshPortfolioData/fulfilled', 
  'driftService/fetchDriftAccountFromServer/fulfilled',
];

// Actions that are triggered BY the atomic system itself - these should NOT trigger more refreshes
const ATOMIC_SYSTEM_ACTIONS = [
  'atomicTransactions/triggerBalanceRefresh/fulfilled',
  'atomicTransactions/executeCoordinatedStateUpdate/fulfilled',
];

// Track ongoing refresh operations to prevent recursive loops
const ongoingRefreshes = new Set<string>();

/**
 * Middleware that automatically coordinates state updates when atomic transactions complete
 */
export const atomicTransactionMiddleware: Middleware<{}, RootState> = (store) => (next) => (action: UnknownAction) => {
  // Call the next middleware first
  const result = next(action);
  
  // Get the current state after the action
  const state = store.getState();
  
  // Check if this action indicates a transaction completion
  if (isTransactionCompletionAction(action)) {
    console.log('🎯 AtomicTransactionMiddleware: Detected transaction completion:', action.type);
    
    const transactionInfo = extractTransactionInfo(action, state);
    if (transactionInfo) {
      // Queue coordinated state updates
      store.dispatch(queueStateUpdate({
        transactionId: transactionInfo.transactionId,
        slices: ['portfolio', 'driftService', 'perpsPositions', 'transactionHistory'],
        actions: generateStateUpdateActions(transactionInfo),
        priority: 'high',
      }));
      
      // Trigger coordinated balance refresh
      store.dispatch(triggerBalanceRefresh({
        walletAddress: transactionInfo.walletAddress,
        transactionType: transactionInfo.type,
      }));
    }
  }
  
  // Check if this action affects balances and needs coordination
  // TEMPORARILY DISABLED to stop infinite loop - only allow explicit transaction completions
  if (isTransactionCompletionAction(action)) {
    console.log('🎯 AtomicTransactionMiddleware: Detected transaction completion:', action.type);
    
    const transactionInfo = extractTransactionInfo(action, state);
    if (transactionInfo) {
      // Queue coordinated state updates
      store.dispatch(queueStateUpdate({
        transactionId: transactionInfo.transactionId,
        slices: ['portfolio', 'driftService', 'perpsPositions', 'transactionHistory'],
        actions: generateStateUpdateActions(transactionInfo),
        priority: 'high',
      }));
      
      // Only trigger refresh for actual transaction completions, not balance updates
      console.log('🔄 Triggering refresh for transaction completion only');
    }
  }
  
  // Monitor for state inconsistencies
  if (process.env.NODE_ENV === 'development') {
    validateStateConsistency(state, action);
  }
  
  return result;
};

/**
 * Check if an action indicates transaction completion
 */
function isTransactionCompletionAction(action: UnknownAction): boolean {
  const actionType = action.type;
  
  return (
    WITHDRAW_COMPLETION_ACTIONS.some(type => actionType.includes(type)) ||
    DEPOSIT_COMPLETION_ACTIONS.some(type => actionType.includes(type)) ||
    actionType.includes('withdraw/fulfilled') ||
    actionType.includes('deposit/fulfilled')
  );
}

/**
 * Check if an action affects balances
 */
function isBalanceAffectingAction(action: UnknownAction): boolean {
  return BALANCE_AFFECTING_ACTIONS.some(type => action.type.includes(type));
}

/**
 * Check if an action is triggered by the atomic system itself
 */
function isAtomicSystemAction(action: UnknownAction): boolean {
  return ATOMIC_SYSTEM_ACTIONS.some(type => action.type.includes(type));
}

/**
 * Extract transaction information from completion action
 */
function extractTransactionInfo(action: UnknownAction, state: RootState): {
  transactionId: string;
  walletAddress: string;
  type: 'deposit' | 'withdraw';
} | null {
  // Extract wallet address from various sources
  const walletAddress = 
    (action as any).payload?.walletAddress ||
    (action as any).meta?.arg?.walletAddress ||
    state.auth.address;
    
  if (!walletAddress) {
    console.warn('AtomicTransactionMiddleware: Could not extract wallet address from action');
    return null;
  }
  
  // Determine transaction type
  const actionType = action.type.toLowerCase();
  const type: 'deposit' | 'withdraw' = actionType.includes('withdraw') ? 'withdraw' : 'deposit';
  
  // Generate or extract transaction ID
  const transactionId = 
    (action as any).payload?.transactionId ||
    (action as any).meta?.requestId ||
    `auto-${type}-${Date.now()}`;
  
  return {
    transactionId,
    walletAddress,
    type,
  };
}

/**
 * Extract wallet address from action
 */
function extractWalletAddress(action: UnknownAction, state: RootState): string | null {
  return (
    (action as any).payload?.walletAddress ||
    (action as any).meta?.arg?.walletAddress ||
    state.auth.address ||
    null
  );
}

/**
 * Generate state update actions for coordinated refresh
 */
function generateStateUpdateActions(transactionInfo: {
  transactionId: string;
  walletAddress: string;
  type: 'deposit' | 'withdraw';
}) {
  const { walletAddress, type } = transactionInfo;
  
  return [
    // Portfolio updates
    {
      slice: 'portfolio',
      action: 'refreshAllDataComprehensive',
      payload: walletAddress,
      dependencies: [],
    },
    
    // Drift service updates
    {
      slice: 'driftService',
      action: 'fetchDriftAccountFromServer',
      payload: walletAddress,
      dependencies: [],
    },
    
    // Perps positions updates (if relevant)
    {
      slice: 'perpsPositions',
      action: 'fetchUserPositions',
      payload: { walletAddress, forceRefresh: true, source: 'transaction_completion' },
      dependencies: ['driftService'],
    },
    
    // Transaction history updates
    {
      slice: 'transactionHistory',
      action: 'fetchTransactionHistory',
      payload: { walletAddress, forceRefresh: true },
      dependencies: ['portfolio'],
    },
  ];
}

/**
 * Coordinate balance updates across all relevant slices
 */
function coordinateBalanceUpdates(store: any, walletAddress: string, actionType: string): void {
  console.log(`🔄 Coordinating balance updates for ${walletAddress} (trigger: ${actionType})`);
  
  // Mark refresh as ongoing to prevent recursive loops
  ongoingRefreshes.add(walletAddress);
  
  // Debounce to avoid excessive updates
  const debounceKey = `balance-update-${walletAddress}`;
  
  // Clear existing timeout
  if ((globalThis as any)[debounceKey]) {
    clearTimeout((globalThis as any)[debounceKey]);
  }
  
  // Set new timeout for coordinated update
  (globalThis as any)[debounceKey] = setTimeout(async () => {
    try {
      await store.dispatch(triggerBalanceRefresh({
        walletAddress,
        transactionType: actionType.includes('withdraw') ? 'withdraw' : 'deposit',
      }));
    } catch (error) {
      console.error('❌ Coordinated balance update failed:', error);
    } finally {
      // Always clean up the ongoing refresh tracking
      ongoingRefreshes.delete(walletAddress);
      delete (globalThis as any)[debounceKey];
    }
  }, 2000); // 2 second debounce to be more conservative
}

/**
 * Validate state consistency in development mode
 */
function validateStateConsistency(state: RootState, action: UnknownAction): void {
  if (!state.auth.isLoggedIn || !state.auth.address) {
    return; // Skip validation if user not logged in
  }
  
  const walletAddress = state.auth.address;
  const issues: string[] = [];
  
  // Check portfolio vs perps balance consistency
  const portfolioBalance = state.portfolio?.perpBalance || 0;
  const driftHasAccount = state.driftService?.hasUserAccount || false;
  const serverHasAccount = state.driftService?.serverAccountStatus?.hasAccount || false;
  
  // Validate balance consistency
  if (driftHasAccount && portfolioBalance === 0 && serverHasAccount) {
    issues.push('Portfolio shows zero balance but drift service indicates account exists');
  }
  
  // Validate account status consistency
  if (driftHasAccount !== serverHasAccount) {
    issues.push(`Account status mismatch: local=${driftHasAccount}, server=${serverHasAccount}`);
  }
  
  // Log validation issues
  if (issues.length > 0) {
    console.warn('🔍 State consistency issues detected:', {
      action: action.type,
      walletAddress: walletAddress.substring(0, 8) + '...',
      issues,
      timestamp: new Date().toISOString(),
    });
  }
}

/**
 * Enhanced transaction completion middleware specifically for flow managers
 */
export const transactionFlowMiddleware: Middleware<{}, RootState> = (store) => (next) => (action: UnknownAction) => {
  const result = next(action);
  
  // Monitor withdraw flow manager completions
  if (action.type === 'withdrawFlow/executeWithdraw/fulfilled') {
    const payload = (action as any).payload;
    if (payload?.success) {
      console.log('🎉 WithdrawFlowManager completed successfully');
      
      // Extract wallet address and trigger coordinated refresh
      const walletAddress = (action as any).meta?.arg?.walletAddress;
      if (walletAddress) {
        store.dispatch(triggerBalanceRefresh({
          walletAddress,
          transactionType: 'withdraw',
        }));
      }
    }
  }
  
  // Monitor deposit flow manager completions
  if (action.type === 'depositFlow/executeDeposit/fulfilled') {
    const payload = (action as any).payload;
    if (payload?.success) {
      console.log('🎉 DepositFlowManager completed successfully');
      
      // Extract wallet address and trigger coordinated refresh
      const walletAddress = (action as any).meta?.arg?.walletAddress;
      if (walletAddress) {
        store.dispatch(triggerBalanceRefresh({
          walletAddress,
          transactionType: 'deposit',
        }));
      }
    }
  }
  
  return result;
};

/**
 * ✅ FIXED: Middleware without infinite loop - only for specific flow completions
 */
export const unifiedTransactionFlowMiddleware: Middleware<{}, RootState> = (store) => (next) => (action: UnknownAction) => {
  const result = next(action);
  
  // ✅ CRITICAL FIX: Only trigger for actual user operations, NOT internal refreshes
  const refreshTriggerActions = [
    'withdrawFlow/executeWithdraw/fulfilled',
    'depositFlow/executeDeposit/fulfilled',
    'perpsPositions/closePosition/fulfilled'
    // ❌ REMOVED: 'portfolio/refreshAllDataComprehensive/fulfilled' - this was causing the infinite loop
  ];

  if (refreshTriggerActions.some(actionType => action.type === actionType)) { // Use exact match, not includes
    const payload = (action as any).payload;
    
    // Only proceed if the operation was actually successful
    if (payload?.success === true) {
      // Extract wallet address from various action structures
      let walletAddress = null;
      if (payload?.walletAddress) {
        walletAddress = payload.walletAddress;
      } else if ((action as any).meta?.arg?.walletAddress) {
        walletAddress = (action as any).meta.arg.walletAddress;
      } else {
        // Get from Redux state as fallback
        const state = store.getState();
        walletAddress = state.auth.address;
      }

      if (walletAddress) {
        console.log(`🔄 Middleware: Processing ${action.type} for ${walletAddress.substring(0, 8)}...`);
        
        // ✅ Use setTimeout to prevent stack overflow and allow current action to complete
        setTimeout(() => {
          import('@/shared/services/balanceCoordinator').then(({ balanceCoordinator }) => {
            balanceCoordinator.refreshBalances(walletAddress, {
              source: 'transaction',
              priority: 'normal', // ✅ Reduced from 'high' to prevent aggressive refreshing
              forceRefresh: false // ✅ Don't force refresh to allow caching
            }).catch(error => {
              console.error('❌ Middleware balance refresh failed:', error);
            });
          });
        }, 100); // Small delay to prevent immediate recursion
      }
    }
  }
  
  return result;
};

/**
 * Combined middleware for all atomic transaction coordination
 */
export const combinedAtomicTransactionMiddleware = [
  // ✅ TEMPORARILY DISABLED to stop any remaining infinite loops
  // unifiedTransactionFlowMiddleware,
  transactionFlowMiddleware, // Keep original working middleware only
];