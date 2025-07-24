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
  loadingMore: {},
  error: {},
  lastFetched: {},
  hasMore: {},
};

// Async thunk for fetching transaction history
export const fetchTransactionHistory = createAsyncThunk(
  'transactionHistory/fetchTransactionHistory',
  async (payload: FetchTransactionHistoryPayload, { getState, rejectWithValue }) => {
    const { walletAddress, forceRefresh = false, limit = 50, loadMore = false } = payload;
    
    if (!walletAddress) {
      return rejectWithValue('Wallet address is required');
    }

    // Get current state for caching logic
    const state = getState() as { transactionHistory: TransactionHistoryState };
    const lastFetched = state.transactionHistory.lastFetched[walletAddress] || 0;
    const currentTime = Date.now();
    const cacheTime = 2 * 60 * 1000; // 2 minutes cache

    // For load more, always fetch new data
    if (!loadMore) {
      // Check if we should skip fetch due to recent cache (only for initial load)
      const hasRecentData = state.transactionHistory.data[walletAddress]?.length > 0;
      const isFresh = currentTime - lastFetched < cacheTime;

      if (hasRecentData && isFresh && !forceRefresh) {
        console.log('Using cached transaction history data');
        return {
          transactions: state.transactionHistory.data[walletAddress] || [],
          hasMore: state.transactionHistory.hasMore[walletAddress] || false,
          isLoadMore: false,
        };
      }
    }

    try {
      // For pagination, calculate the offset based on existing data
      const existingTransactions = state.transactionHistory.data[walletAddress] || [];
      const offset = loadMore ? existingTransactions.length : 0;
      
      const response = await fetchWalletTransactionHistory(walletAddress, limit, offset, payload.dataSource, payload.accountId);
      
      // Process transactions to group related swaps
      const processedTransactions = processTransactionHistory(response.data.items);
      
      return {
        transactions: processedTransactions,
        hasMore: response.data.has_next,
        isLoadMore: loadMore,
      };
    } catch (error: any) {
      return rejectWithValue(error.message || 'Failed to fetch transaction history');
    }
  }
);

// Load more transactions
export const loadMoreTransactions = createAsyncThunk(
  'transactionHistory/loadMoreTransactions',
  async (walletAddress: string, { dispatch, getState }) => {
    if (!walletAddress) return;

    const state = getState() as { transactionHistory: TransactionHistoryState };
    const hasMore = state.transactionHistory.hasMore[walletAddress];
    const loading = state.transactionHistory.loading[walletAddress];
    const loadingMore = state.transactionHistory.loadingMore[walletAddress];

    // Don't load more if there's no more data or already loading
    if (!hasMore || loading || loadingMore) {
      return;
    }

    return dispatch(fetchTransactionHistory({ 
      walletAddress, 
      loadMore: true,
      limit: 30 // Smaller limit for load more
    }));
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
      delete state.loadingMore[walletAddress];
      delete state.error[walletAddress];
      delete state.lastFetched[walletAddress];
      delete state.hasMore[walletAddress];
    },

    // Clear all transaction history data
    clearAllTransactionHistory: (state) => {
      state.data = {};
      state.loading = {};
      state.loadingMore = {};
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
        const isLoadMore = action.meta.arg.loadMore;
        
        if (isLoadMore) {
          state.loadingMore[walletAddress] = true;
        } else {
          state.loading[walletAddress] = true;
        }
        state.error[walletAddress] = null;
      })
      .addCase(fetchTransactionHistory.fulfilled, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        const isLoadMore = action.meta.arg.loadMore;
        
        if (typeof action.payload === 'object' && 'transactions' in action.payload) {
          // New data from API
          const newTransactions = action.payload.transactions;
          
          if (isLoadMore || action.payload.isLoadMore) {
            // Append new transactions to existing ones
            const existingTransactions = state.data[walletAddress] || [];
            state.data[walletAddress] = [...existingTransactions, ...newTransactions];
          } else {
            // Replace with new transactions
            state.data[walletAddress] = newTransactions;
          }
          
          state.hasMore[walletAddress] = action.payload.hasMore;
          state.lastFetched[walletAddress] = Date.now();
        } else {
          // Cached data (array of transactions)
          state.data[walletAddress] = action.payload as BirdeyeTransaction[];
        }
        
        state.loading[walletAddress] = false;
        state.loadingMore[walletAddress] = false;
      })
      .addCase(fetchTransactionHistory.rejected, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        state.loading[walletAddress] = false;
        state.loadingMore[walletAddress] = false;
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