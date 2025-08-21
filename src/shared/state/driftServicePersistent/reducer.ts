import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import {
  DriftServicePersistentState,
  UpdatePersistentStatePayload,
  InvalidatePersistentStatePayload,
  WarmStartAttemptPayload,
  WarmStartValidationResult,
  DRIFT_PERSISTENCE_VERSION,
  MAX_CACHE_AGE_MS,
} from './types';

const initialState: DriftServicePersistentState = {
  core: {
    walletAddress: null,
    activeSubAccountId: 0,
    lastSuccessfulInit: 0,
    isValid: false,
    initVersion: DRIFT_PERSISTENCE_VERSION,
  },
  connection: {
    endpoint: '',
    lastValidated: 0,
    params: {
      commitment: 'confirmed',
    },
    isHealthy: false,
  },
  accounts: {
    discovered: [],
    hasUserAccount: false,
    hasSwiftAccount: false,
    hasHighLeverageMode: false, // ✅ NEW: Initialize high leverage mode cache
    highLeverageModeLastVerified: 0, // ✅ NEW: Initialize timestamp
    lastVerified: 0,
    lastDiscovery: 0,
  },
  subscription: {
    subscribedMarkets: [],
    subscriptionConfig: null,
    lastSubscriptionTime: 0,
    isSubscribed: false,
  },
  performance: {
    avgInitTime: 0,
    successfulInits: 0,
    lastFailure: 0,
    warmStartCount: 0,
    fullInitCount: 0,
  },
  cache: {
    balanceChecksum: '',
    positionChecksum: '',
    lastBalanceUpdate: 0,
    lastPositionUpdate: 0,
  },
};

// Async thunk to validate warm start possibility
export const validateWarmStart = createAsyncThunk(
  'driftServicePersistent/validateWarmStart',
  async ({ walletAddress, persistentState }: WarmStartAttemptPayload, { rejectWithValue }) => {
    try {
      // Validating warm start eligibility
      
      const now = Date.now();
      const validationResult: WarmStartValidationResult = {
        isValid: false,
        fallbackRequired: true,
        validatedComponents: {
          walletMatch: false,
          timeValid: false,
          connectionValid: false,
          accountValid: false,
        },
      };

      // 1. Wallet address match
      validationResult.validatedComponents.walletMatch = 
        persistentState.core.walletAddress === walletAddress;

      // 2. Time validity (not too old)
      const cacheAge = now - persistentState.core.lastSuccessfulInit;
      validationResult.validatedComponents.timeValid = 
        cacheAge < MAX_CACHE_AGE_MS && persistentState.core.isValid;

      // 3. Version compatibility
      const versionValid = persistentState.core.initVersion === DRIFT_PERSISTENCE_VERSION;

      // 4. Connection health (basic check)
      validationResult.validatedComponents.connectionValid = 
        persistentState.connection.isHealthy && 
        (now - persistentState.connection.lastValidated) < (30 * 60 * 1000); // 30 minutes

      // 5. Account data recency
      validationResult.validatedComponents.accountValid = 
        persistentState.accounts.hasUserAccount &&
        (now - persistentState.accounts.lastVerified) < (60 * 60 * 1000); // 1 hour

      // Overall validation
      const allComponentsValid = Object.values(validationResult.validatedComponents).every(Boolean);
      validationResult.isValid = allComponentsValid && versionValid;
      validationResult.fallbackRequired = !validationResult.isValid;

      if (!validationResult.isValid) {
        let reason = 'Unknown validation failure';
        if (!validationResult.validatedComponents.walletMatch) {
          reason = 'Wallet address mismatch';
        } else if (!validationResult.validatedComponents.timeValid) {
          reason = `Cache too old (${Math.round(cacheAge / 60000)} minutes)`;
        } else if (!versionValid) {
          reason = 'Version incompatibility';
        } else if (!validationResult.validatedComponents.connectionValid) {
          reason = 'Connection validation expired';
        } else if (!validationResult.validatedComponents.accountValid) {
          reason = 'Account validation expired';
        }
        validationResult.reason = reason;
      }

      // Validation result determined

      return validationResult;

    } catch (error: any) {
      return rejectWithValue({
        message: error.message || 'Validation failed',
        fallbackRequired: true,
      });
    }
  }
);

// Async thunk to update performance metrics
export const updatePerformanceMetrics = createAsyncThunk(
  'driftServicePersistent/updatePerformanceMetrics',
  async (metrics: {
    initTime: number;
    success: boolean;
    warmStart: boolean;
  }) => {
    return metrics;
  }
);

const driftServicePersistentSlice = createSlice({
  name: 'driftServicePersistent',
  initialState,
  reducers: {
    // Update persistent state
    updatePersistentState: (state, action: PayloadAction<UpdatePersistentStatePayload>) => {
      const { walletAddress, updates } = action.payload;
      
      // Update core wallet address if changed
      if (state.core.walletAddress !== walletAddress) {
        state.core.walletAddress = walletAddress;
      }

      // Deep merge updates
      if (updates.core) {
        Object.assign(state.core, updates.core);
      }
      if (updates.connection) {
        Object.assign(state.connection, updates.connection);
      }
      if (updates.accounts) {
        Object.assign(state.accounts, updates.accounts);
      }
      if (updates.subscription) {
        Object.assign(state.subscription, updates.subscription);
      }
      if (updates.performance) {
        Object.assign(state.performance, updates.performance);
      }
      if (updates.cache) {
        Object.assign(state.cache, updates.cache);
      }

      // Mark as valid and update timestamp
      state.core.isValid = true;
      state.core.lastSuccessfulInit = Date.now();
      state.core.initVersion = DRIFT_PERSISTENCE_VERSION;

      // Persistent state updated silently
    },

    // Mark successful initialization
    markInitializationSuccess: (state, action: PayloadAction<{
      walletAddress: string;
      initTime: number;
      warmStart: boolean;
      subAccountId: number;
      hasUserAccount: boolean;
      hasSwiftAccount: boolean;
    }>) => {
      const { walletAddress, initTime, warmStart, subAccountId, hasUserAccount, hasSwiftAccount } = action.payload;
      
      state.core.walletAddress = walletAddress;
      state.core.activeSubAccountId = subAccountId;
      state.core.lastSuccessfulInit = Date.now();
      state.core.isValid = true;
      
      state.accounts.hasUserAccount = hasUserAccount;
      state.accounts.hasSwiftAccount = hasSwiftAccount;
      state.accounts.lastVerified = Date.now();
      
      // Update performance metrics
      state.performance.successfulInits += 1;
      if (warmStart) {
        state.performance.warmStartCount += 1;
      } else {
        state.performance.fullInitCount += 1;
      }
      
      // Update average init time
      const totalInits = state.performance.successfulInits;
      state.performance.avgInitTime = 
        (state.performance.avgInitTime * (totalInits - 1) + initTime) / totalInits;

      // Initialization success recorded
    },

    // Mark initialization failure
    markInitializationFailure: (state, action: PayloadAction<{
      walletAddress: string;
      error: string;
    }>) => {
      const { walletAddress, error } = action.payload;
      
      state.performance.lastFailure = Date.now();
      
      // Invalidate state for this wallet
      if (state.core.walletAddress === walletAddress) {
        state.core.isValid = false;
      }

      // Initialization failure recorded
    },

    // Update connection state
    updateConnectionState: (state, action: PayloadAction<{
      endpoint: string;
      isHealthy: boolean;
      params?: any;
    }>) => {
      const { endpoint, isHealthy, params } = action.payload;
      
      state.connection.endpoint = endpoint;
      state.connection.isHealthy = isHealthy;
      state.connection.lastValidated = Date.now();
      
      if (params) {
        state.connection.params = { ...state.connection.params, ...params };
      }
    },

    // Update account discovery
    updateAccountDiscovery: (state, action: PayloadAction<{
      walletAddress: string;
      discoveredAccounts: number[];
      hasUserAccount: boolean;
      hasSwiftAccount: boolean;
    }>) => {
      const { walletAddress, discoveredAccounts, hasUserAccount, hasSwiftAccount } = action.payload;
      
      if (state.core.walletAddress === walletAddress) {
        state.accounts.discovered = discoveredAccounts;
        state.accounts.hasUserAccount = hasUserAccount;
        state.accounts.hasSwiftAccount = hasSwiftAccount;
        state.accounts.lastDiscovery = Date.now();
        state.accounts.lastVerified = Date.now();
      }
    },

    // Update subscription state
    updateSubscriptionState: (state, action: PayloadAction<{
      subscribedMarkets: number[];
      isSubscribed: boolean;
      config?: any;
    }>) => {
      const { subscribedMarkets, isSubscribed, config } = action.payload;
      
      state.subscription.subscribedMarkets = subscribedMarkets;
      state.subscription.isSubscribed = isSubscribed;
      state.subscription.lastSubscriptionTime = Date.now();
      
      if (config) {
        state.subscription.subscriptionConfig = config;
      }
    },

    // Invalidate persistent state
    invalidatePersistentState: (state, action: PayloadAction<InvalidatePersistentStatePayload>) => {
      const { reason, walletAddress } = action.payload;
      
      if (walletAddress && state.core.walletAddress === walletAddress) {
        // Invalidate for specific wallet
        state.core.isValid = false;
        state.connection.isHealthy = false;
        state.accounts.lastVerified = 0;
        state.subscription.isSubscribed = false;
      } else if (!walletAddress) {
        // Invalidate all
        Object.assign(state, initialState);
      }

      // Persistent state invalidated
    },

    // Clean expired data
    cleanExpiredData: (state) => {
      const now = Date.now();
      
      // Invalidate if core data is too old
      if (state.core.isValid && (now - state.core.lastSuccessfulInit) > MAX_CACHE_AGE_MS) {
        state.core.isValid = false;
      }
      
      // Invalidate connection if too old
      if (state.connection.isHealthy && (now - state.connection.lastValidated) > (30 * 60 * 1000)) {
        state.connection.isHealthy = false;
      }
      
      // Invalidate account data if too old  
      if (state.accounts.hasUserAccount && (now - state.accounts.lastVerified) > MAX_CACHE_AGE_MS) {
        state.accounts.hasUserAccount = false;
        state.accounts.hasSwiftAccount = false;
      }
    },

    // Reset persistent state (for logout)
    resetPersistentState: (state) => {
      Object.assign(state, initialState);
    },
  },
  extraReducers: (builder) => {
    // Validate warm start
    builder
      .addCase(validateWarmStart.fulfilled, (state, action) => {
        const validation = action.payload;
        
        if (!validation.isValid) {
          state.core.isValid = false;
        }
      })
      .addCase(validateWarmStart.rejected, (state, action) => {
        state.core.isValid = false;
      });

    // Update performance metrics
    builder
      .addCase(updatePerformanceMetrics.fulfilled, (state, action) => {
        const { initTime, success, warmStart } = action.payload;
        
        if (success) {
          state.performance.successfulInits += 1;
          if (warmStart) {
            state.performance.warmStartCount += 1;
          } else {
            state.performance.fullInitCount += 1;
          }
          
          // Update average init time
          const totalInits = state.performance.successfulInits;
          state.performance.avgInitTime = 
            (state.performance.avgInitTime * (totalInits - 1) + initTime) / totalInits;
        } else {
          state.performance.lastFailure = Date.now();
        }
      });
  },
});

export const {
  updatePersistentState,
  markInitializationSuccess,
  markInitializationFailure,
  updateConnectionState,
  updateAccountDiscovery,
  updateSubscriptionState,
  invalidatePersistentState,
  cleanExpiredData,
  resetPersistentState,
} = driftServicePersistentSlice.actions;

export default driftServicePersistentSlice.reducer;
