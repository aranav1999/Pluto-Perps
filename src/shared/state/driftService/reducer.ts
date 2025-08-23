import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { DriftServiceState, DriftServiceStatus, InitializeDriftServicePayload } from './types';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { fetchDriftAccountStatus } from '@/shared/services/driftAccountService';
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
  // Server-side account status (source of truth for UI)
  serverAccountStatus: {
    hasAccount: false,
    isLoading: false,
    lastChecked: null,
    error: null,
  },
  // ✅ Account deletion tracking
  isDeletingAccount: false,
  deletionInProgress: {
    subAccountId: null,
    startTime: null,
  },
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

// Async thunk to fetch drift account status from server
export const fetchDriftAccountFromServer = createAsyncThunk(
  'driftService/fetchAccountFromServer',
  async (walletAddress: string, { rejectWithValue }) => {
    try {
      console.log('🌐 Fetching drift account status from server for:', walletAddress.substring(0, 8) + '...');
      
      const result = await fetchDriftAccountStatus(walletAddress);
      
      if (result.success) {
        console.log('✅ Server account status fetched successfully:', {
          hasAccount: result.hasAnyAccount,
          walletAddress: walletAddress.substring(0, 8) + '...'
        });
        
        return {
          hasAccount: result.hasAnyAccount,
          walletAddress,
          timestamp: Date.now()
        };
      } else {
        console.error('❌ Server returned error:', result.error);
        return rejectWithValue({
          message: result.error || 'Failed to fetch account status from server',
          code: 'SERVER_ERROR',
          timestamp: Date.now()
        });
      }
    } catch (error: any) {
      console.error('❌ Failed to fetch drift account from server:', error);
      return rejectWithValue({
        message: error.message || 'Network error while fetching account status',
        code: 'NETWORK_ERROR',
        timestamp: Date.now()
      });
    }
  }
);

// ✅ NEW: Async thunk for coordinated account deletion with backend sync
export const deletePerpsAccount = createAsyncThunk(
  'driftService/deleteAccount',
  async (
    {
      subAccountId,
      options = {}
    }: {
      subAccountId?: number;
      options?: {
        forceDelete?: boolean;
        allowActiveSubaccountDeletion?: boolean;
      };
    },
    { dispatch, rejectWithValue }
  ) => {
    try {
      console.log('🗑️ Redux: Starting coordinated account deletion...');
      
      // Start deletion tracking
      const targetSubAccountId = subAccountId || 0; // Default to primary account
      dispatch(startAccountDeletion({ subAccountId: targetSubAccountId }));
      
      // Use unifiedDriftManager for coordinated deletion (includes backend sync)
      const result = await unifiedDriftManager.deleteAccount(subAccountId, {
        allowActiveSubaccountDeletion: true, // Allow deletion of active subaccount
        forceDelete: false, // Keep safety checks
        ...options
      });
      
      if (result.success) {
        console.log('✅ Redux: Account deletion completed successfully:', {
          txSignature: result.txSignature,
          deletedSubAccountId: result.deletedSubAccountId,
          message: result.message
        });
        
        // The unifiedDriftManager will handle:
        // 1. Backend sync via account lifecycle events
        // 2. Redux state updates via handleAccountDeletion action
        // 3. Cache clearing and data refresh
        
        return {
          success: true,
          txSignature: result.txSignature,
          deletedSubAccountId: result.deletedSubAccountId,
          message: result.message,
          timestamp: Date.now()
        };
      } else {
        throw new Error(result.message);
      }
    } catch (error: any) {
      console.error('❌ Redux: Account deletion failed:', error);
      
      // Clear deletion tracking on failure
      dispatch(endAccountDeletion());
      
      return rejectWithValue({
        message: error.message || 'Failed to delete perps account',
        code: 'DELETION_FAILED',
        timestamp: Date.now()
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
    
    // ✅ NEW: Optimistically update server account status (for immediate UI feedback)
    updateServerAccountStatus: (state, action: PayloadAction<{ hasAccount: boolean; walletAddress: string }>) => {
      state.serverAccountStatus.hasAccount = action.payload.hasAccount;
      state.serverAccountStatus.lastChecked = Date.now();
      state.serverAccountStatus.error = null;
      
      console.log('✅ Optimistically updated server account status:', {
        hasAccount: action.payload.hasAccount,
        walletAddress: action.payload.walletAddress.substring(0, 8) + '...'
      });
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
    },
    
    // ✅ FIX: Set current wallet for auto-recovery
    setCurrentWallet: (state, action: PayloadAction<string>) => {
      state.currentWallet = action.payload;
      console.log('[DriftService] Set currentWallet for auto-recovery:', action.payload.substring(0, 8) + '...');
    },
    
    // ✅ NEW: Account deletion loading management
    startAccountDeletion: (state, action: PayloadAction<{ subAccountId: number }>) => {
      state.isDeletingAccount = true;
      state.deletionInProgress.subAccountId = action.payload.subAccountId;
      state.deletionInProgress.startTime = Date.now();
    },
    
    endAccountDeletion: (state) => {
      state.isDeletingAccount = false;
      state.deletionInProgress.subAccountId = null;
      state.deletionInProgress.startTime = null;
    },
    
    // ✅ NEW: Handle account deletion state reset
    handleAccountDeletion: (state, action: PayloadAction<{ 
      deletedSubAccountId: number; 
      walletAddress: string; 
      txSignature: string; 
      message: string 
    }>) => {
      const { deletedSubAccountId, walletAddress, txSignature, message } = action.payload;
      console.log(`🗑️ Redux DriftService: Handling account deletion for subaccount ${deletedSubAccountId}:`, message);
      
      // Reset user account states
      state.hasUserAccount = false;
      state.hasSwiftAccount = false;
      
      // Keep service ready but indicate no account
      // Don't reset the entire service since the client is still functional
      
      console.log('🗑️ Redux DriftService: Account deletion state reset', {
        deletedSubAccountId,
        walletAddress,
        hasUserAccount: state.hasUserAccount,
        hasSwiftAccount: state.hasSwiftAccount,
        isReady: state.isReady,
        txSignature
      });
    },
    
    // ✅ NEW: Set service status for auto-recovery
    setServiceStatus: (state, action: PayloadAction<DriftServiceStatus>) => {
      state.status = action.payload;
      
      // Update related flags based on status
      switch (action.payload) {
        case 'reconnecting':
          state.isInitializing = true;
          state.isReady = false;
          state.error = null; // Clear errors during reconnection
          break;
        case 'ready':
          state.isInitializing = false;
          state.isReady = true;
          state.error = null;
          state.errorCount = 0;
          break;
        case 'error':
          state.isInitializing = false;
          state.isReady = false;
          break;
        case 'initializing':
          state.isInitializing = true;
          state.isReady = false;
          break;
        case 'idle':
          state.isInitializing = false;
          state.isReady = false;
          break;
      }
    },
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
      
    // Fetch drift account status from server
    builder
      .addCase(fetchDriftAccountFromServer.pending, (state) => {
        state.serverAccountStatus.isLoading = true;
        state.serverAccountStatus.error = null;
      })
      .addCase(fetchDriftAccountFromServer.fulfilled, (state, action) => {
        state.serverAccountStatus.isLoading = false;
        state.serverAccountStatus.hasAccount = action.payload.hasAccount;
        state.serverAccountStatus.lastChecked = action.payload.timestamp;
        state.serverAccountStatus.error = null;
        
        console.log('✅ Server account status updated in Redux:', {
          hasAccount: action.payload.hasAccount,
          timestamp: action.payload.timestamp
        });
      })
      .addCase(fetchDriftAccountFromServer.rejected, (state, action) => {
        state.serverAccountStatus.isLoading = false;
        const error = action.payload as any;
        state.serverAccountStatus.error = error?.message || 'Failed to fetch account status';
        
        console.error('❌ Server account status fetch failed:', error?.message);
      });
      
    // ✅ NEW: Delete perps account
    builder
      .addCase(deletePerpsAccount.pending, (state) => {
        state.isDeletingAccount = true;
        state.error = null;
      })
      .addCase(deletePerpsAccount.fulfilled, (state, action) => {
        state.isDeletingAccount = false;
        
        // Mark account as deleted - the unifiedDriftManager will handle detailed state updates
        // via the handleAccountDeletion action through account lifecycle events
        console.log('✅ Redux: Account deletion thunk completed:', action.payload.message);
        
        // Clear account status immediately for UI responsiveness
        state.hasUserAccount = false;
        state.hasSwiftAccount = false;
        
        // ✅ CRITICAL: Update server account status to hide BalanceSection immediately
        state.serverAccountStatus.hasAccount = false;
        state.serverAccountStatus.lastChecked = Date.now();
        
        console.log('✅ Redux: BalanceSection will now be hidden due to server account status = false');
      })
      .addCase(deletePerpsAccount.rejected, (state, action) => {
        state.isDeletingAccount = false;
        const error = action.payload as any;
        state.error = error?.message || 'Failed to delete account';
        
        console.error('❌ Redux: Account deletion thunk failed:', error?.message);
      });
  }
});

export const {
  resetDriftService,
  updateUserAccountStatus,
  updateServerAccountStatus,
  clearDriftServiceError,
  resetCircuitBreaker,
  forceSetReady,
  setCurrentWallet,
  startAccountDeletion,
  endAccountDeletion,
  handleAccountDeletion,
  setServiceStatus
} = driftServiceSlice.actions;

// Async thunks are already exported with 'export const' declarations above

export default driftServiceSlice.reducer; 