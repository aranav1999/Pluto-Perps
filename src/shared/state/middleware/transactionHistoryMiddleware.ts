import { Middleware } from '@reduxjs/toolkit';
import { loginSuccess } from '../auth/reducer';
import { autoFetchTransactionHistory } from '../transactionHistory/reducer';

/**
 * Middleware that automatically triggers transaction history fetch when user logs in
 */
export const transactionHistoryMiddleware: Middleware = (store) => (next) => (action) => {
  // Call the next middleware first
  const result = next(action);

  // Check if this is a login success action
  if (loginSuccess.match(action)) {
    const { address } = action.payload;
    
    if (address) {
      console.log('Login detected, auto-fetching transaction history for:', address);
      
      // Dispatch auto-fetch transaction history with a slight delay to ensure auth state is updated
      setTimeout(() => {
        store.dispatch(autoFetchTransactionHistory(address));
      }, 100);
    }
  }

  return result;
}; 