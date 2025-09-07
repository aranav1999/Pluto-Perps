/**
 * Utility function to clear all Redux state including persisted state
 * This will reset the entire app state to initial values
 */

import { store, persistor } from '@/shared/state/store';
import { PURGE } from 'redux-persist';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Clears all Redux state including persisted state
 * This is a nuclear option that resets everything
 */
export const clearAllReduxState = async (): Promise<void> => {
  try {
    console.log('🧹 Starting complete Redux state clear...');
    
    // 1. Clear all persisted state from AsyncStorage
    await persistor.purge();
    
    // 2. Clear AsyncStorage completely (nuclear option)
    await AsyncStorage.clear();
    
    // 3. Dispatch PURGE action to clear redux-persist state
    store.dispatch({
      type: PURGE,
      result: () => null,
    });
    
    // 4. Reset all individual reducers to their initial state
    // This ensures any non-persisted state is also cleared
    
    // Define reset actions for each slice (defensive approach)
    const resetActions = [
      // Auth state reset
      'auth/logoutSuccess',
      
      // Portfolio state reset
      'portfolio/clearPortfolioData',
      'portfolio/resetTokenVisibility',
      'portfolio/clearWithdrawFlowState',
      'portfolio/clearDepositFlowState',
      
      // Transaction history reset
      'transactionHistory/clearTransactionHistory',
      
      // Perps positions reset
      'perpsPositions/clearAllPositions',
      'perpsPositions/clearPnLModal',
      
      // Drift service reset
      'driftService/resetDriftService',
      'driftServicePersistent/resetPersistentState',
      'driftInitialization/resetState',
      
      // Account cache reset
      'accountCache/resetCacheStats',
      'accountCache/clearVerificationQueue',
      
      // Atomic transactions reset
      'atomicTransactions/resetAtomicTransactions',
      
      // Other state resets
      'tokenDetails/clearTokenCache',
      'profile/clearActionsCache',
      'launchedTokens/clearLaunchedTokens',
      'searchTokens/resetSearchState',
      'walletCustomization/clearCustomization',
      'watchlist/clearWatchlist',
      'quickBuy/resetQuickBuy',
    ];
    
    // Dispatch all reset actions (some may not exist, but that's ok)
    resetActions.forEach(actionType => {
      try {
        store.dispatch({ type: actionType });
      } catch (error) {
        // Silently ignore actions that don't exist
        console.warn(`Action ${actionType} not found, skipping...`);
      }
    });
    
    console.log('✅ Complete Redux state clear finished');
    
  } catch (error) {
    console.error('❌ Error clearing Redux state:', error);
    throw error;
  }
};

/**
 * Clears only persisted state (keeps current session state)
 * This is a lighter option that only clears AsyncStorage
 */
export const clearPersistedStateOnly = async (): Promise<void> => {
  try {
    console.log('🧹 Clearing persisted state only...');
    
    // Clear persisted state
    await persistor.purge();
    
    // Clear AsyncStorage
    await AsyncStorage.clear();
    
    console.log('✅ Persisted state clear finished');
    
  } catch (error) {
    console.error('❌ Error clearing persisted state:', error);
    throw error;
  }
};

/**
 * Clears specific state slices
 * Useful for targeted cleanup
 */
export const clearSpecificState = (slices: string[]): void => {
  try {
    console.log('🧹 Clearing specific state slices:', slices);
    
    // Map slice names to their appropriate reset actions
    const sliceActionMap: Record<string, string[]> = {
      'auth': ['auth/logoutSuccess'],
      'portfolio': ['portfolio/clearPortfolioData', 'portfolio/resetTokenVisibility'],
      'transactionHistory': ['transactionHistory/clearTransactionHistory'],
      'perpsPositions': ['perpsPositions/clearAllPositions', 'perpsPositions/clearPnLModal'],
      'driftService': ['driftService/resetDriftService'],
      'driftServicePersistent': ['driftServicePersistent/resetPersistentState'],
      'driftInitialization': ['driftInitialization/resetState'],
      'accountCache': ['accountCache/resetCacheStats', 'accountCache/clearVerificationQueue'],
      'atomicTransactions': ['atomicTransactions/resetAtomicTransactions'],
      'tokenDetails': ['tokenDetails/clearTokenCache'],
      'profile': ['profile/clearActionsCache'],
      'launchedTokens': ['launchedTokens/clearLaunchedTokens'],
      'searchTokens': ['searchTokens/resetSearchState'],
      'walletCustomization': ['walletCustomization/clearCustomization'],
      'watchlist': ['watchlist/clearWatchlist'],
      'quickBuy': ['quickBuy/resetQuickBuy'],
    };
    
    slices.forEach(slice => {
      const actions = sliceActionMap[slice] || [`${slice}/resetState`];
      actions.forEach(action => {
        store.dispatch({ type: action });
      });
    });
    
    console.log('✅ Specific state slices cleared');
    
  } catch (error) {
    console.error('❌ Error clearing specific state:', error);
    throw error;
  }
};
