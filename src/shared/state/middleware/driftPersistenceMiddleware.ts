import { Middleware } from '@reduxjs/toolkit';
import { cleanExpiredData, invalidatePersistentState } from '../driftServicePersistent/reducer';
import { RootState } from '../store';

/**
 * Middleware for managing drift service persistent state lifecycle
 * Handles automatic cleanup, validation, and state management
 */
export const driftPersistenceMiddleware: Middleware<{}, RootState> = (store) => (next) => (action) => {
  const result = next(action);
  
  const actionType = action.type;
  
  try {
    switch (true) {
      // Wallet/Auth changes - invalidate persistent state
      case actionType.includes('auth/logout'):
      case actionType.includes('auth/clearAuth'):
        store.dispatch(invalidatePersistentState({ reason: 'wallet_change' }));
        break;
        
      // Wallet switching - invalidate for previous wallet
      case actionType.includes('auth/loginSuccess'):
        const newWalletAddress = action.payload?.address;
        if (newWalletAddress) {
          const state = store.getState();
          const currentPersistentWallet = state.driftServicePersistent?.core?.walletAddress;
          
          if (currentPersistentWallet && currentPersistentWallet !== newWalletAddress) {
            store.dispatch(invalidatePersistentState({ 
              reason: 'wallet_change',
              walletAddress: currentPersistentWallet,
            }));
          }
        }
        break;
        
      // App state changes - clean expired data
      case actionType.includes('app/foreground'):
      case actionType.includes('app/resume'):
        store.dispatch(cleanExpiredData());
        break;
        
      // Drift service failures - invalidate cache
      case actionType.includes('driftService/initialize/rejected'):
        if (action.payload?.walletAddress) {
          store.dispatch(invalidatePersistentState({
            reason: 'init_failure',
            walletAddress: action.payload.walletAddress,
          }));
        }
        break;
        
      // Network disconnection - mark connection as unhealthy  
      case actionType.includes('connection/disconnected'):
      case actionType.includes('network/offline'):
        // Connection state will be updated when connection is restored
        break;
        
      default:
        // No action needed for other action types
        break;
    }
  } catch (error) {
    console.error('❌ Error in driftPersistenceMiddleware:', error);
    // Don't throw to avoid breaking the app
  }
  
  return result;
};

/**
 * Utility to manually trigger persistent state cleanup
 */
export const triggerPersistentStateCleanup = (dispatch: any, reason: string, walletAddress?: string) => {
  try {
    dispatch(cleanExpiredData());
    
    if (walletAddress) {
      dispatch(invalidatePersistentState({
        reason: reason as any,
        walletAddress,
      }));
    }
  } catch (error) {
    // Silent fail for cleanup operations
  }
};
