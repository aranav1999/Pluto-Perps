import { Middleware } from '@reduxjs/toolkit';
import { invalidateCache, cleanExpiredCache } from '../accountCache/reducer';
import { RootState } from '../store';

/**
 * Middleware for intelligent cache invalidation based on Redux actions
 * This replaces TTL-based expiration with event-driven invalidation
 */
export const accountCacheMiddleware: Middleware<{}, RootState> = (store) => (next) => (action) => {
  const result = next(action);
  
  // Get the action type
  const actionType = action.type;
  
  try {
    // Handle different types of cache invalidation triggers
    switch (true) {
      // Wallet/Auth changes - invalidate all cache
      case actionType.includes('auth/logout'):
      case actionType.includes('auth/clearAuth'):
      case actionType.includes('auth/switchWallet'):
        console.log('🗑️ Middleware: Invalidating all cache due to auth change');
        store.dispatch(invalidateCache({ reason: 'wallet_change' }));
        break;
        
      // Account operations - invalidate specific account cache
      case actionType.includes('driftService/deleteAccount'):
      case actionType.includes('driftService/handleAccountDeletion'):
        if (action.payload?.walletAddress && action.payload?.subAccountId !== undefined) {
          console.log('🗑️ Middleware: Invalidating cache for account deletion');
          store.dispatch(invalidateCache({
            walletAddress: action.payload.walletAddress,
            subAccountId: action.payload.subAccountId,
            reason: 'account_operation'
          }));
        }
        break;
        
      // Account creation - invalidate verification cache for wallet
      case actionType.includes('driftService/updateUserAccountStatus'):
      case actionType.includes('unifiedDriftManager/accountCreated'):
        if (action.payload?.walletAddress) {
          console.log('🗑️ Middleware: Invalidating verification cache for account creation');
          store.dispatch(invalidateCache({
            walletAddress: action.payload.walletAddress,
            reason: 'account_operation'
          }));
        }
        break;
        
      // Position operations - invalidate orders cache for specific market
      case actionType.includes('perpsPositions/closePosition'):
      case actionType.includes('perpsPositions/updatePosition'):
        if (action.payload?.marketIndex !== undefined) {
          const state = store.getState();
          const currentWallet = state.driftService?.currentWallet;
          if (currentWallet) {
            console.log(`🗑️ Middleware: Invalidating orders cache for market ${action.payload.marketIndex}`);
            store.dispatch(invalidateCache({
              walletAddress: currentWallet,
              marketIndex: action.payload.marketIndex,
              reason: 'account_operation'
            }));
          }
        }
        break;
        
      // Order operations - invalidate orders cache
      case actionType.includes('order/place'):
      case actionType.includes('order/cancel'):
      case actionType.includes('order/update'):
        if (action.payload?.marketIndex !== undefined) {
          const state = store.getState();
          const currentWallet = state.driftService?.currentWallet;
          if (currentWallet) {
            console.log(`🗑️ Middleware: Invalidating orders cache for order operation on market ${action.payload.marketIndex}`);
            store.dispatch(invalidateCache({
              walletAddress: currentWallet,
              marketIndex: action.payload.marketIndex,
              reason: 'account_operation'
            }));
          }
        }
        break;
        
      // Periodic cleanup of expired cache entries (triggered by app state changes)
      case actionType.includes('app/foreground'):
      case actionType.includes('app/resume'):
        console.log('🧹 Middleware: Cleaning expired cache entries on app resume');
        store.dispatch(cleanExpiredCache());
        break;
        
      // Subaccount switching - invalidate cache for previous account, prepare for new one
      case actionType.includes('driftService/handleAccountSwitch'):
        if (action.payload?.previousSubAccountId !== undefined && action.payload?.subAccountId !== undefined) {
          const { walletAddress, previousSubAccountId, subAccountId } = action.payload;
          console.log(`🗑️ Middleware: Invalidating cache for subaccount switch: ${previousSubAccountId} -> ${subAccountId}`);
          
          // Invalidate previous subaccount cache
          store.dispatch(invalidateCache({
            walletAddress,
            subAccountId: previousSubAccountId,
            reason: 'account_operation'
          }));
        }
        break;
        
      // Transaction completions - selective cache invalidation
      case actionType.includes('transaction/completed'):
      case actionType.includes('transaction/confirmed'):
        // Check if transaction affects account state
        if (action.payload?.operationType) {
          const state = store.getState();
          const currentWallet = state.driftService?.currentWallet;
          
          if (currentWallet) {
            switch (action.payload.operationType) {
              case 'deposit':
              case 'withdraw':
                console.log('🗑️ Middleware: Invalidating verification cache for deposit/withdraw');
                store.dispatch(invalidateCache({
                  walletAddress: currentWallet,
                  reason: 'account_operation'
                }));
                break;
                
              case 'position_closed':
              case 'order_placed':
                if (action.payload.marketIndex !== undefined) {
                  console.log(`🗑️ Middleware: Invalidating orders cache for ${action.payload.operationType}`);
                  store.dispatch(invalidateCache({
                    walletAddress: currentWallet,
                    marketIndex: action.payload.marketIndex,
                    reason: 'account_operation'
                  }));
                }
                break;
            }
          }
        }
        break;
        
      // Network reconnection - clean expired cache
      case actionType.includes('connection/reconnected'):
      case actionType.includes('drift/reconnected'):
        console.log('🧹 Middleware: Cleaning cache on network reconnection');
        store.dispatch(cleanExpiredCache());
        break;
        
      default:
        // No cache invalidation needed for this action
        break;
    }
  } catch (error) {
    console.error('❌ Error in accountCacheMiddleware:', error);
    // Don't throw to avoid breaking the app
  }
  
  return result;
};

/**
 * Utility function to manually trigger cache invalidation from services
 * Use this when services need to invalidate cache but can't dispatch actions directly
 */
export const createCacheInvalidator = (dispatch: any) => ({
  invalidateVerification: (walletAddress: string, subAccountId: number) => {
    dispatch(invalidateCache({
      walletAddress,
      subAccountId,
      reason: 'manual'
    }));
  },
  
  invalidateOrders: (walletAddress: string, marketIndex: number) => {
    dispatch(invalidateCache({
      walletAddress,
      marketIndex,
      reason: 'manual'
    }));
  },
  
  invalidateWallet: (walletAddress: string) => {
    dispatch(invalidateCache({
      walletAddress,
      reason: 'manual'
    }));
  },
  
  invalidateAll: () => {
    dispatch(invalidateCache({
      reason: 'manual'
    }));
  },
  
  cleanExpired: () => {
    dispatch(cleanExpiredCache());
  }
});
