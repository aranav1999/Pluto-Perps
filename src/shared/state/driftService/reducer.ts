import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { DriftServiceState, DriftServiceStatus, InitializeDriftServicePayload } from './types';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { RootState } from '../store';

// Constants
const MAX_INIT_ATTEMPTS = 3;
const CIRCUIT_BREAKER_THRESHOLD = 5;
const CIRCUIT_BREAKER_TIMEOUT = 60000; // 1 minute
const INIT_RETRY_DELAY = 1000; // 1 second

const initialState: DriftServiceState = {
  status: 'idle',
  isReady: false,
  isInitializing: false,
  hasUserAccount: false,
  hasSwiftAccount: false,
  error: null,
  errorCount: 0,
  lastErrorTime: null,
  initializationAttempts: 0,
  lastInitializationTime: null,
  circuitBreakerOpen: false,
  circuitBreakerOpenUntil: null,
  currentWallet: null,
};

// Async thunk to initialize drift service
export const initializeDriftService = createAsyncThunk(
  'driftService/initialize',
  async ({ walletAddress, force = false }: InitializeDriftServicePayload, { getState, rejectWithValue }) => {
    const state = getState() as RootState;
    const driftState = state.driftService;
    
    // Check circuit breaker
    if (driftState.circuitBreakerOpen && driftState.circuitBreakerOpenUntil) {
      if (Date.now() < driftState.circuitBreakerOpenUntil) {
        return rejectWithValue({
          message: 'Circuit breaker is open. Too many failed attempts.',
          code: 'CIRCUIT_BREAKER_OPEN'
        });
      }
    }
    
    // Check if already initializing (prevent concurrent attempts)
    if (driftState.isInitializing && !force) {
      console.log('🔄 Drift service already initializing, skipping duplicate attempt');
      return rejectWithValue({
        message: 'Service is already initializing',
        code: 'ALREADY_INITIALIZING'
      });
    }
    
    // Check if already ready for the same wallet
    if (driftState.isReady && driftState.currentWallet === walletAddress && !force) {
      console.log('✅ Drift service already ready for wallet:', walletAddress);
      return {
        walletAddress,
        hasUserAccount: driftState.hasUserAccount,
        hasSwiftAccount: driftState.hasSwiftAccount,
      };
    }
    
    try {
      console.log('🚀 Initializing drift service for wallet:', walletAddress);
      
      // Check if unified drift manager is already ready
      const isReady = unifiedDriftManager.isReady();
      
      if (isReady) {
        // Service is already ready, get the drift service
        const driftService = unifiedDriftManager.getDriftService();
        
        if (driftService) {
          // Check user accounts
          const [hasUserAccount, hasSwiftAccount] = await Promise.all([
            driftService.hasUserAccount(),
            driftService.hasSwiftAccount()
          ]);
          
          console.log('✅ Drift service already ready:', {
            walletAddress,
            hasUserAccount,
            hasSwiftAccount
          });
          
          return {
            walletAddress,
            hasUserAccount,
            hasSwiftAccount,
          };
        }
      }
      
      // Service not ready yet, this will trigger completion via useDrift hook
      console.log('⏳ Drift service initialization queued, waiting for wallet connection...');
      return rejectWithValue({
        message: 'Waiting for wallet connection',
        code: 'WAITING_FOR_WALLET'
      });
      
    } catch (error: any) {
      // Special handling for "waiting for wallet" - not really an error
      if (error?.code === 'WAITING_FOR_WALLET') {
        return rejectWithValue(error);
      }
      
      console.error('❌ Failed to initialize drift service:', error);
      return rejectWithValue({
        message: error.message || 'Failed to initialize drift service',
        code: error.code || 'INIT_FAILED',
        timestamp: Date.now()
      });
    }
  }
);

// Async thunk to cleanup drift service
export const cleanupDriftService = createAsyncThunk(
  'driftService/cleanup',
  async (_, { rejectWithValue }) => {
    try {
      console.log('🧹 Cleaning up drift service...');
      unifiedDriftManager.clear();
      return true;
    } catch (error: any) {
      console.error('❌ Failed to cleanup drift service:', error);
      return rejectWithValue({
        message: error.message || 'Failed to cleanup drift service',
        code: 'CLEANUP_FAILED'
      });
    }
  }
);

const driftServiceSlice = createSlice({
  name: 'driftService',
  initialState,
  reducers: {
    // Reset state
    resetDriftService: (state) => {
      Object.assign(state, initialState);
    },
    
    // Update user account status
    updateUserAccountStatus: (state, action: PayloadAction<{ hasUserAccount: boolean; hasSwiftAccount: boolean }>) => {
      state.hasUserAccount = action.payload.hasUserAccount;
      state.hasSwiftAccount = action.payload.hasSwiftAccount;
    },
    
    // Clear errors
    clearDriftServiceError: (state) => {
      state.error = null;
      state.errorCount = 0;
      state.lastErrorTime = null;
    },
    
    // Reset circuit breaker
    resetCircuitBreaker: (state) => {
      state.circuitBreakerOpen = false;
      state.circuitBreakerOpenUntil = null;
      state.errorCount = 0;
    },
    
    // Force set ready state (for testing)
    forceSetReady: (state, action: PayloadAction<boolean>) => {
      state.isReady = action.payload;
      state.status = action.payload ? 'ready' : 'idle';
    }
  },
  extraReducers: (builder) => {
    // Initialize drift service
    builder
      .addCase(initializeDriftService.pending, (state, action) => {
        // Only update state if not already initializing to prevent flicker
        if (state.status !== 'initializing') {
          state.status = 'initializing';
          state.isInitializing = true;
          state.error = null;
          state.initializationAttempts += 1;
          state.lastInitializationTime = Date.now();
        }
      })
      .addCase(initializeDriftService.fulfilled, (state, action) => {
        state.status = 'ready';
        state.isReady = true;
        state.isInitializing = false;
        state.hasUserAccount = action.payload.hasUserAccount;
        state.hasSwiftAccount = action.payload.hasSwiftAccount;
        state.currentWallet = action.payload.walletAddress;
        state.error = null;
        state.errorCount = 0;
        state.initializationAttempts = 0;
        
        // Reset circuit breaker on success
        state.circuitBreakerOpen = false;
        state.circuitBreakerOpenUntil = null;
      })
      .addCase(initializeDriftService.rejected, (state, action) => {
        const error = action.payload as any;
        
        // Don't update error state for "already initializing" errors
        if (error?.code === 'ALREADY_INITIALIZING') {
          return;
        }
        
        // Special handling for "waiting for wallet" - keep initializing state
        if (error?.code === 'WAITING_FOR_WALLET') {
          state.status = 'initializing';
          state.isInitializing = true;
          state.error = null; // Clear any previous errors
          console.log('⏳ Drift service waiting for wallet connection...');
          return;
        }
        
        state.status = 'error';
        state.isReady = false;
        state.isInitializing = false;
        state.error = error?.message || 'Unknown error';
        state.errorCount += 1;
        state.lastErrorTime = Date.now();
        
        // Open circuit breaker if too many errors
        if (state.errorCount >= CIRCUIT_BREAKER_THRESHOLD) {
          state.circuitBreakerOpen = true;
          state.circuitBreakerOpenUntil = Date.now() + CIRCUIT_BREAKER_TIMEOUT;
          console.log('🔥 Circuit breaker opened due to too many errors');
        }
      });
      
    // Cleanup drift service
    builder
      .addCase(cleanupDriftService.fulfilled, (state) => {
        // Reset to initial state on cleanup
        Object.assign(state, initialState);
      })
      .addCase(cleanupDriftService.rejected, (state, action) => {
        console.error('Cleanup failed:', action.payload);
        // Still reset most of the state even if cleanup fails
        state.status = 'idle';
        state.isReady = false;
        state.isInitializing = false;
        state.currentWallet = null;
      });
  }
});

export const {
  resetDriftService,
  updateUserAccountStatus,
  clearDriftServiceError,
  resetCircuitBreaker,
  forceSetReady
} = driftServiceSlice.actions;

export default driftServiceSlice.reducer; 