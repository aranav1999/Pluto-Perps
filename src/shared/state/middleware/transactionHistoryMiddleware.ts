import { Middleware } from '@reduxjs/toolkit';
import { loginSuccess } from '../auth/reducer';
import { autoFetchTransactionHistory } from '../transactionHistory/reducer';

/**
 * Middleware that automatically triggers transaction history fetch when user logs in
 * or when the app starts with an existing session
 */
export const transactionHistoryMiddleware: Middleware = (store) => (next) => (action) => {
  // Call the next middleware first
  const result = next(action);

  // Check if this is a login success action
  if (loginSuccess.match(action)) {
    const { address } = action.payload;
    
    if (address) {
      console.log('Login detected, immediately fetching transaction history for:', address);
      
      // Dispatch auto-fetch transaction history immediately (no delay)
      (store.dispatch as any)(autoFetchTransactionHistory(address));
    }
  }

  return result;
}; 