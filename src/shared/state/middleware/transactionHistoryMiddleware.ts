import { Middleware } from '@reduxjs/toolkit';
import { loginSuccess } from '../auth/reducer';
import { autoFetchTransactionHistory } from '../transactionHistory/reducer';

/**
 * ✅ SIMPLIFIED: Middleware that delays transaction history fetch for smoother login UX
 */
export const transactionHistoryMiddleware: Middleware = (store) => (next) => (action) => {
  // Call the next middleware first
  const result = next(action);

  // Check if this is a login success action
  if (loginSuccess.match(action)) {
    const { address } = action.payload;
    
    if (address) {
      console.log('Login detected, scheduling delayed transaction history fetch');
      
      // ✅ SIMPLE: Delay transaction history fetch to not block login UX
      setTimeout(() => {
        console.log('Starting background transaction history fetch');
        (store.dispatch as any)(autoFetchTransactionHistory(address));
      }, 3000); // 3 second delay to let login flow complete
    }
  }

  return result;
}; 