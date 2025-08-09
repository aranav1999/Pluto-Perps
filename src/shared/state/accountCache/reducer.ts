import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import {
  AccountCacheState,
  CacheVerificationPayload,
  CacheOrdersPayload,
  CacheDiscoveryPayload,
  InvalidateCachePayload,
  AccountVerificationResult,
  SubAccountDiscovery,
  OrdersCacheEntry
} from './types';

// Cache validity periods (using longer times since we have smart invalidation)
const VERIFICATION_CACHE_VALIDITY_MS = 5 * 60 * 1000; // 5 minutes instead of 30s
const ORDERS_CACHE_VALIDITY_MS = 30 * 1000; // 30 seconds instead of 3s
const DISCOVERY_CACHE_VALIDITY_MS = 10 * 60 * 1000; // 10 minutes for subaccount discovery
const RATE_LIMIT_MS = 100; // Same as before

const initialState: AccountCacheState = {
  verificationResults: {},
  subAccountDiscovery: {},
  ordersCache: {},
  cacheStats: {
    totalVerifications: 0,
    totalDiscoveries: 0,
    totalOrdersCached: 0,
    lastInvalidation: null,
  },
  rateLimiting: {
    lastVerificationCall: 0,
    verificationQueue: [],
  },
};

// Async thunk for rate-limited verification
export const performVerificationWithRateLimit = createAsyncThunk(
  'accountCache/performVerification',
  async (payload: CacheVerificationPayload, { getState, dispatch }) => {
    const state = getState() as any;
    const cacheState = state.accountCache as AccountCacheState;
    
    const now = Date.now();
    const timeSinceLastCall = now - cacheState.rateLimiting.lastVerificationCall;
    
    // Check if we need to wait for rate limiting
    if (timeSinceLastCall < RATE_LIMIT_MS) {
      const waitTime = RATE_LIMIT_MS - timeSinceLastCall;
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    // Cache the verification result
    dispatch(cacheVerificationResult(payload));
    return payload;
  }
);

const accountCacheSlice = createSlice({
  name: 'accountCache',
  initialState,
  reducers: {
    // Cache verification result
    cacheVerificationResult: (state, action: PayloadAction<CacheVerificationPayload>) => {
      const { walletAddress, subAccountId, hasAccount, hasSwiftAccount, source } = action.payload;
      const key = `${walletAddress}_${subAccountId}`;
      
      const verificationResult: AccountVerificationResult = {
        walletAddress,
        subAccountId,
        hasAccount,
        hasSwiftAccount,
        timestamp: Date.now(),
        source,
      };
      
      state.verificationResults[key] = verificationResult;
      state.cacheStats.totalVerifications += 1;
      state.rateLimiting.lastVerificationCall = Date.now();
      
      console.log(`✅ Cached verification result: ${key} = ${hasAccount} (${source})`);
    },

    // Cache subaccount discovery results
    cacheDiscoveryResult: (state, action: PayloadAction<CacheDiscoveryPayload>) => {
      const { walletAddress, discoveredSubAccounts, totalAccountsReported, source } = action.payload;
      
      const discoveryResult: SubAccountDiscovery = {
        walletAddress,
        discoveredSubAccounts,
        totalAccountsReported,
        lastDiscoveryTime: Date.now(),
        source,
      };
      
      state.subAccountDiscovery[walletAddress] = discoveryResult;
      state.cacheStats.totalDiscoveries += 1;
      
      console.log(`✅ Cached discovery result: ${walletAddress.slice(0, 8)}... found ${discoveredSubAccounts.length} accounts (${source})`);
    },

    // Cache orders for a specific market
    cacheOrdersResult: (state, action: PayloadAction<CacheOrdersPayload>) => {
      const { walletAddress, marketIndex, orders, source } = action.payload;
      const key = `${walletAddress}_${marketIndex}`;
      
      const ordersEntry: OrdersCacheEntry = {
        marketIndex,
        orders,
        timestamp: Date.now(),
        source,
      };
      
      state.ordersCache[key] = ordersEntry;
      state.cacheStats.totalOrdersCached += 1;
      
      console.log(`✅ Cached orders result: market ${marketIndex} with ${orders.length} orders (${source})`);
    },

    // Smart cache invalidation
    invalidateCache: (state, action: PayloadAction<InvalidateCachePayload>) => {
      const { walletAddress, subAccountId, marketIndex, reason } = action.payload;
      
      if (walletAddress && subAccountId !== undefined) {
        // Invalidate specific verification
        const verificationKey = `${walletAddress}_${subAccountId}`;
        delete state.verificationResults[verificationKey];
        console.log(`🗑️ Invalidated verification cache: ${verificationKey} (${reason})`);
      } else if (walletAddress && marketIndex !== undefined) {
        // Invalidate specific market orders
        const ordersKey = `${walletAddress}_${marketIndex}`;
        delete state.ordersCache[ordersKey];
        console.log(`🗑️ Invalidated orders cache: market ${marketIndex} (${reason})`);
      } else if (walletAddress) {
        // Invalidate all cache entries for wallet
        Object.keys(state.verificationResults).forEach(key => {
          if (key.startsWith(walletAddress)) {
            delete state.verificationResults[key];
          }
        });
        Object.keys(state.ordersCache).forEach(key => {
          if (key.startsWith(walletAddress)) {
            delete state.ordersCache[key];
          }
        });
        delete state.subAccountDiscovery[walletAddress];
        console.log(`🗑️ Invalidated all cache for wallet: ${walletAddress.slice(0, 8)}... (${reason})`);
      } else {
        // Clear all cache
        state.verificationResults = {};
        state.subAccountDiscovery = {};
        state.ordersCache = {};
        console.log(`🗑️ Cleared all cache (${reason})`);
      }
      
      state.cacheStats.lastInvalidation = Date.now();
    },

    // Clean expired cache entries
    cleanExpiredCache: (state) => {
      const now = Date.now();
      let cleanedCount = 0;
      
      // Clean expired verifications
      Object.keys(state.verificationResults).forEach(key => {
        const entry = state.verificationResults[key];
        if (now - entry.timestamp > VERIFICATION_CACHE_VALIDITY_MS) {
          delete state.verificationResults[key];
          cleanedCount++;
        }
      });
      
      // Clean expired orders
      Object.keys(state.ordersCache).forEach(key => {
        const entry = state.ordersCache[key];
        if (now - entry.timestamp > ORDERS_CACHE_VALIDITY_MS) {
          delete state.ordersCache[key];
          cleanedCount++;
        }
      });
      
      // Clean expired discovery results
      Object.keys(state.subAccountDiscovery).forEach(key => {
        const entry = state.subAccountDiscovery[key];
        if (now - entry.lastDiscoveryTime > DISCOVERY_CACHE_VALIDITY_MS) {
          delete state.subAccountDiscovery[key];
          cleanedCount++;
        }
      });
      
      if (cleanedCount > 0) {
        console.log(`🧹 Cleaned ${cleanedCount} expired cache entries`);
      }
    },

    // Reset cache stats
    resetCacheStats: (state) => {
      state.cacheStats = {
        totalVerifications: 0,
        totalDiscoveries: 0,
        totalOrdersCached: 0,
        lastInvalidation: Date.now(),
      };
    },

    // Clear verification queue
    clearVerificationQueue: (state) => {
      state.rateLimiting.verificationQueue = [];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(performVerificationWithRateLimit.fulfilled, (state, action) => {
        // Remove from queue if it was queued
        const requestKey = `${action.payload.walletAddress}_${action.payload.subAccountId}`;
        state.rateLimiting.verificationQueue = state.rateLimiting.verificationQueue.filter(
          key => key !== requestKey
        );
      })
      .addCase(performVerificationWithRateLimit.rejected, (state, action) => {
        console.error('❌ Rate-limited verification failed:', action.error.message);
      });
  },
});

export const {
  cacheVerificationResult,
  cacheDiscoveryResult,
  cacheOrdersResult,
  invalidateCache,
  cleanExpiredCache,
  resetCacheStats,
  clearVerificationQueue,
} = accountCacheSlice.actions;

export default accountCacheSlice.reducer;
