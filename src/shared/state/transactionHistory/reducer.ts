import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { 
  TransactionHistoryState, 
  FetchTransactionHistoryPayload,
  BirdeyeTransaction 
} from './types';
import { fetchWalletTransactionHistory, processTransactionHistory } from './service';

// Initial state
const initialState: TransactionHistoryState = {
  data: {},
  loading: {},
  error: {},
  lastFetched: {},
  hasMore: {},
};

// Async thunk for fetching transaction history
export const fetchTransactionHistory = createAsyncThunk(
  'transactionHistory/fetchTransactionHistory',
  async (payload: FetchTransactionHistoryPayload, { getState, rejectWithValue }) => {
    const { walletAddress, forceRefresh = false, limit = 50 } = payload;
    
    if (!walletAddress) {
      return rejectWithValue('Wallet address is required');
    }

    // Get current state for caching logic
    const state = getState() as { transactionHistory: TransactionHistoryState };
    const lastFetched = state.transactionHistory.lastFetched[walletAddress] || 0;
    const currentTime = Date.now();
    const cacheTime = 2 * 60 * 1000; // 2 minutes cache

    // Check if we should skip fetch due to recent cache
    const hasRecentData = state.transactionHistory.data[walletAddress]?.length > 0;
    const isFresh = currentTime - lastFetched < cacheTime;

    if (hasRecentData && isFresh && !forceRefresh) {
      console.log('Using cached transaction history data');
      return state.transactionHistory.data[walletAddress] || [];
    }

    try {
      const response = await fetchWalletTransactionHistory(walletAddress, limit);
      
      // Process transactions to group related swaps
      const processedTransactions = processTransactionHistory(response.data.items);
      
      return {
        transactions: processedTransactions,
        hasMore: response.data.has_next,
      };
    } catch (error: any) {
      return rejectWithValue(error.message || 'Failed to fetch transaction history');
    }
  }
);

// Auto-fetch transaction history when user logs in
export const autoFetchTransactionHistory = createAsyncThunk(
  'transactionHistory/autoFetchTransactionHistory',
  async (walletAddress: string, { dispatch, getState }) => {
    if (!walletAddress) return;

    const state = getState() as { transactionHistory: TransactionHistoryState };
    const lastFetched = state.transactionHistory.lastFetched[walletAddress] || 0;
    const currentTime = Date.now();
    
    // Fix: Only auto-fetch if we have never fetched for this wallet, or data is stale
    const hasFetched = walletAddress in state.transactionHistory.data;
    const autoFetchThreshold = 5 * 60 * 1000; // 5 minutes
    const shouldAutoFetch = !hasFetched || (currentTime - lastFetched > autoFetchThreshold);

    if (shouldAutoFetch) {
      console.log('Auto-fetching transaction history for new session');
      return dispatch(fetchTransactionHistory({ walletAddress }));
    }
  }
);

// Transaction history slice
const transactionHistorySlice = createSlice({
  name: 'transactionHistory',
  initialState,
  reducers: {
    // Clear transaction history for a specific wallet
    clearTransactionHistory: (state, action: PayloadAction<string>) => {
      const walletAddress = action.payload;
      delete state.data[walletAddress];
      delete state.loading[walletAddress];
      delete state.error[walletAddress];
      delete state.lastFetched[walletAddress];
      delete state.hasMore[walletAddress];
    },

    // Clear all transaction history data
    clearAllTransactionHistory: (state) => {
      state.data = {};
      state.loading = {};
      state.error = {};
      state.lastFetched = {};
      state.hasMore = {};
    },

    // Clear errors for better UX
    clearError: (state, action: PayloadAction<string>) => {
      const walletAddress = action.payload;
      state.error[walletAddress] = null;
    },

    // Manual refresh trigger
    triggerRefresh: (state, action: PayloadAction<string>) => {
      const walletAddress = action.payload;
      state.lastFetched[walletAddress] = 0; // Force refresh on next fetch
    },
  },
  extraReducers: (builder) => {
    // Handle fetchTransactionHistory
    builder
      .addCase(fetchTransactionHistory.pending, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        state.loading[walletAddress] = true;
        state.error[walletAddress] = null;
      })
      .addCase(fetchTransactionHistory.fulfilled, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        
        if (typeof action.payload === 'object' && 'transactions' in action.payload) {
          // New data from API
          state.data[walletAddress] = action.payload.transactions;
          state.hasMore[walletAddress] = action.payload.hasMore;
          state.lastFetched[walletAddress] = Date.now();
        } else {
          // Cached data (array of transactions)
          state.data[walletAddress] = action.payload as BirdeyeTransaction[];
        }
        
        state.loading[walletAddress] = false;
      })
      .addCase(fetchTransactionHistory.rejected, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        state.loading[walletAddress] = false;
        state.error[walletAddress] = action.payload as string || 'Failed to fetch transaction history';
      });
  },
});

export const {
  clearTransactionHistory,
  clearAllTransactionHistory,
  clearError,
  triggerRefresh,
} = transactionHistorySlice.actions;

export default transactionHistorySlice.reducer; 