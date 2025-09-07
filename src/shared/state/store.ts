import { configureStore, combineReducers } from '@reduxjs/toolkit';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  persistStore,
  persistReducer,
  FLUSH,
  REHYDRATE,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
} from 'redux-persist';

// Reducers
import authReducer from './auth/reducer';
import transactionReducer from './transaction/reducer';
import portfolioReducer from './portfolio/reducer';
// Notification reducer removed - using CustomToast only
import tokenDetailsReducer from './tokenDetails/reducer';
import profileReducer from './profile/reducer';
import transactionHistoryReducer from './transactionHistory/reducer';
import launchedTokensReducer from './launchedTokens/reducer';
import searchTokensReducer from './searchTokens/reducer';
import perpsPositionsReducer from './perpsPositions/reducer';
import walletCustomizationReducer from './walletCustomization/reducer';
import driftServiceReducer from './driftService/reducer';
import driftServicePersistentReducer from './driftServicePersistent/reducer';
import driftInitializationReducer from './driftInitialization/reducer';
import atomicTransactionsReducer from './atomicTransactions/reducer';
import accountCacheReducer from './accountCache/reducer';
import watchlistReducer from './watchlist/reducer';
import quickBuyReducer from './quickBuy/reducer';

// Middleware
import { transactionHistoryMiddleware } from './middleware/transactionHistoryMiddleware';
import { driftOptimizationMiddleware } from './middleware/driftOptimizationMiddleware';
import { accountCacheMiddleware } from './middleware/accountCacheMiddleware';
import { driftPersistenceMiddleware } from './middleware/driftPersistenceMiddleware';

const persistConfig = {
  key: 'root',
  storage: AsyncStorage,
  whitelist: ['auth', 'transaction', 'portfolioHiddenTokens', 'walletCustomization', 'watchlist', 'quickBuy', 'driftServicePersistent'], // Only persist specific reducers
  blacklist: ['portfolio', 'tokenDetails', 'profile', 'transactionHistory', 'launchedTokens', 'searchTokens', 'perpsPositions', 'driftService', 'driftInitialization', 'atomicTransactions', 'accountCache'], // These will not be persisted
};

const rootReducer = combineReducers({
  auth: authReducer,
  transaction: transactionReducer,
  portfolio: portfolioReducer,
  // notification: removed - using CustomToast only
  tokenDetails: tokenDetailsReducer,
  profile: profileReducer,
  transactionHistory: transactionHistoryReducer,
  launchedTokens: launchedTokensReducer,
  searchTokens: searchTokensReducer,
  perpsPositions: perpsPositionsReducer,
  walletCustomization: walletCustomizationReducer,
  driftService: driftServiceReducer,
  driftServicePersistent: driftServicePersistentReducer,
  driftInitialization: driftInitializationReducer,
  atomicTransactions: atomicTransactionsReducer,
  accountCache: accountCacheReducer,
  watchlist: watchlistReducer,
  quickBuy: quickBuyReducer,
});

const persistedReducer = persistReducer(persistConfig, rootReducer);

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
        // ✅ PRECISION FIX: Now storing BN as string, so no special handling needed
      },
    }).concat(
      accountCacheMiddleware,
      driftOptimizationMiddleware,
      driftPersistenceMiddleware,
      transactionHistoryMiddleware,
    ),
});

export const persistor = persistStore(store);

// Types
export type RootState = ReturnType<typeof rootReducer> & {
  _persist?: { version: number; rehydrated: boolean };
};
export type AppDispatch = typeof store.dispatch;
