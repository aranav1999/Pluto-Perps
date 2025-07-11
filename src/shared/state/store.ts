import {configureStore} from '@reduxjs/toolkit';
import authReducer from './auth/reducer';
import transactionReducer from './transaction/reducer';
import notificationReducer from './notification/reducer';
import profileReducer from './profile/reducer';
import portfolioReducer from './portfolio/reducer';
import tokenDetailsReducer from './tokenDetails/reducer';
import searchTokensReducer from './searchTokens/reducer';
import launchedTokensReducer from './launchedTokens/reducer';
import transactionHistoryReducer from './transactionHistory/reducer';
import walletCustomizationReducer from './walletCustomization/reducer';
import perpsPositionsReducer from './perpsPositions/reducer';
import { transactionHistoryMiddleware } from './middleware/transactionHistoryMiddleware';

// Redux persist imports
import { persistStore, persistReducer } from 'redux-persist';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { combineReducers } from '@reduxjs/toolkit';

// Configure Redux Persist for auth state
const persistConfig = {
  key: 'root',
  storage: AsyncStorage,
  // Only persist auth state (login info) - portfolio handled separately
  whitelist: ['auth'],
};

// Configure persistence for portfolio state - only persist token visibility preferences
const portfolioPersistConfig = {
  key: 'portfolio',
  storage: AsyncStorage,
  // Only persist the hiddenTokens array, not the dynamic data
  whitelist: ['hiddenTokens'],
};

// Apply persistence to portfolio reducer
const persistedPortfolioReducer = persistReducer(portfolioPersistConfig, portfolioReducer);

// Combine all reducers
const rootReducer = combineReducers({
  auth: authReducer,
  transaction: transactionReducer,
  notification: notificationReducer,
  profile: profileReducer,
  portfolio: persistedPortfolioReducer,
  tokenDetails: tokenDetailsReducer,
  searchTokens: searchTokensReducer,
  launchedTokens: launchedTokensReducer,
  transactionHistory: transactionHistoryReducer,
  walletCustomization: walletCustomizationReducer,
  perpsPositions: perpsPositionsReducer,
});

// Create persisted reducer (only for auth)
const persistedReducer = persistReducer(persistConfig, rootReducer);

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      // Increase tolerance thresholds to prevent warnings with large state
      serializableCheck: {
        // Increase the threshold to 200ms to prevent warnings with large state
        warnAfter: 200,
        // Ignore specific Redux paths that might contain large data
        ignoredPaths: ['profile.actions.data', 'transactionHistory.data'],
        // Ignore Redux persist actions
        ignoredActions: ['persist/PERSIST', 'persist/REHYDRATE'],
      },
      // Increase immutability check threshold
      immutableCheck: {
        warnAfter: 200,
      },
    }).concat(transactionHistoryMiddleware),
});

// Create persistor
export const persistor = persistStore(store);

// Define our root state type, including both regular state and _persist property
export type RootState = ReturnType<typeof rootReducer> & {
  _persist?: { version: number; rehydrated: boolean };
};
export type AppDispatch = typeof store.dispatch;
