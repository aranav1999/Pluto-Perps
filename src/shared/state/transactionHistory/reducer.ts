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
  endReached: {},
  paginationState: {},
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
      
      // Safety check: ensure reasonable limits to prevent API issues
      const safeLimit = Math.min(Math.max(limit, 10), 50); // Clamp between 10-50
      
      // Get pagination state for timestamp-based pagination
      const currentPaginationState = state.transactionHistory.paginationState[walletAddress];
      
      console.log(`📍 Pagination: loadMore=${loadMore}, existingCount=${existingTransactions.length}, calculatedOffset=${offset}, safeLimit=${safeLimit}`);
      console.log(`📊 Current pagination state:`, currentPaginationState);
      console.log(`📊 All pagination states:`, state.transactionHistory.paginationState);
      
      const response = await fetchWalletTransactionHistory(walletAddress, safeLimit, offset, payload.dataSource, payload.accountId, currentPaginationState);
      
      // Process transactions to group related swaps
      const processedTransactions = processTransactionHistory(response.data.items);
      
      // For pagination, we need to apply the offset and limit AFTER processing
      // since processing can change the transaction count significantly
      let finalTransactions = processedTransactions;
      
      if (loadMore) {
        // For pagination, we already have the existing data in state
        // Just return all processed transactions - the reducer will handle deduplication
        finalTransactions = processedTransactions;
      } else {
        // For initial load, apply the safe limit to processed data
        finalTransactions = processedTransactions.slice(0, safeLimit);
      }
      
      console.log(`📊 Conservative processing: ${response.data.items.length} raw → ${processedTransactions.length} processed → ${finalTransactions.length} final (safeLimit: ${safeLimit}, loadMore: ${loadMore})`);
      
      return {
        transactions: finalTransactions,
        hasMore: response.data.has_next,
        isLoadMore: loadMore,
        paginationState: response.paginationState, // Pass through pagination state from service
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
    const endReached = state.transactionHistory.endReached?.[walletAddress];

    console.log(`🔍 loadMoreTransactions: Checking state before dispatch`, {
      walletAddress: walletAddress.substring(0, 8),
      hasMore,
      loading,
      loadingMore,
      endReached
    });

    // Don't load more if there's no more data, already loading, or end reached
    if (!hasMore || loading || loadingMore || endReached) {
      console.log(`🛑 loadMoreTransactions: Skipping - hasMore: ${hasMore}, loading: ${loading}, loadingMore: ${loadingMore}, endReached: ${endReached}`);
      return;
    }

    console.log(`✅ loadMoreTransactions: Proceeding with pagination request`);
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
      if (state.endReached) {
        delete state.endReached[walletAddress];
      }
      delete state.paginationState[walletAddress];
    },

    // Clear all transaction history data
    clearAllTransactionHistory: (state) => {
      state.data = {};
      state.loading = {};
      state.loadingMore = {};
      state.error = {};
      state.lastFetched = {};
      state.hasMore = {};
      state.endReached = {};
      state.paginationState = {};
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
      // Clear endReached flag to allow new pagination attempts
      if (state.endReached) {
        state.endReached[walletAddress] = false;
      }
      // Clear pagination state to start fresh
      delete state.paginationState[walletAddress];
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
            // Append new transactions to existing ones with smarter deduplication
            const existingTransactions = state.data[walletAddress] || [];
            
            // First, create a Set of existing transaction IDs for faster lookup
            const existingTxIds = new Set(
              existingTransactions.map(t => t.tx_hash || t.signature || t.id).filter(Boolean)
            );
            
            // Filter out only truly duplicate transactions from new batch
            const genuinelyNewTransactions = newTransactions.filter(transaction => {
              const txId = transaction.tx_hash || transaction.signature || transaction.id;
              if (!txId) return true; // Keep transactions without identifiers
              return !existingTxIds.has(txId); // Only keep if not already in existing
            });
            
            console.log(`🔍 Dedup Analysis: ${existingTransactions.length} existing, ${newTransactions.length} new batch, ${genuinelyNewTransactions.length} genuinely new after dedup`);
            
            // Handle the case where we got no new transactions
            if (genuinelyNewTransactions.length === 0) {
              // Check if API says there's more data - this indicates overlapping pagination
              const apiHasMore = action.payload.hasMore;
              
              if (apiHasMore && newTransactions.length > 0) {
                // This is likely pagination overlap, not true end of data
                console.log(`⚠️ Pagination overlap detected - API has more data but all ${newTransactions.length} transactions are duplicates`);
                console.log(`🔄 Keeping hasMore=true to allow pagination to continue with adjusted offset`);
                
                // Keep existing data and allow pagination to continue
                state.data[walletAddress] = existingTransactions;
                state.hasMore[walletAddress] = true; // Trust API that there's more data
                state.loading[walletAddress] = false;
                state.loadingMore[walletAddress] = false;
                state.lastFetched[walletAddress] = Date.now();
                
                // CRITICAL FIX: Update pagination cursor even with duplicates
                if ('paginationState' in action.payload && action.payload.paginationState) {
                  state.paginationState[walletAddress] = action.payload.paginationState;
                  console.log(`📊 Advanced pagination cursor despite duplicates:`, action.payload.paginationState);
                }
                
                // Don't mark as endReached since API indicates more data exists
                return;
              } else {
                // True end of data - API says no more OR we got no transactions at all
                console.log(`🛑 True end of data reached - API hasMore: ${apiHasMore}, newTransactions: ${newTransactions.length}`);
                state.hasMore[walletAddress] = false;
                state.loading[walletAddress] = false;
                state.loadingMore[walletAddress] = false;
                state.data[walletAddress] = existingTransactions;
                state.lastFetched[walletAddress] = Date.now();
                state.endReached = state.endReached || {};
                state.endReached[walletAddress] = true;
                return;
              }
            } else {
              // Combine and sort all transactions
              const combinedTransactions = [...existingTransactions, ...genuinelyNewTransactions];
              
              // Sort by timestamp (newest first)
              state.data[walletAddress] = combinedTransactions.sort((a, b) => {
                // Handle different timestamp formats (block_unix_time is in seconds, timestamp in ms)
                const aTime = a.block_unix_time || (a.timestamp ? Math.floor(a.timestamp / 1000) : 0);
                const bTime = b.block_unix_time || (b.timestamp ? Math.floor(b.timestamp / 1000) : 0);
                return bTime - aTime; // Descending order (newest first)
              });
              
              console.log(`✅ Redux: Combined ${existingTransactions.length} existing + ${genuinelyNewTransactions.length} genuinely new → ${state.data[walletAddress].length} final sorted`);
              
              // Smart hasMore logic: if we got new data, trust the API
              // If we got very few new transactions compared to what we fetched, we might be near the end
              const newDataRatio = genuinelyNewTransactions.length / newTransactions.length;
              if (newDataRatio < 0.3 && genuinelyNewTransactions.length < 5) {
                // Very few new transactions suggests we're near the end
                console.log(`⚠️ Low new data ratio (${Math.round(newDataRatio * 100)}%) - might be near end of data`);
                state.hasMore[walletAddress] = action.payload.hasMore && genuinelyNewTransactions.length > 0;
              } else {
                // Good amount of new data, trust API
                state.hasMore[walletAddress] = action.payload.hasMore;
              }
              
              state.lastFetched[walletAddress] = Date.now();
              
                // Update pagination state for next call
  if ('paginationState' in action.payload && action.payload.paginationState) {
    state.paginationState[walletAddress] = action.payload.paginationState;
    console.log(`📊 Updated pagination state:`, action.payload.paginationState);
  }
  
  // Safety check: if we've been stuck too many times, mark as end reached
  const stuckCount = action.payload.paginationState?.stuckCount || 0;
  
  if (stuckCount >= 3) {
    // We've been stuck multiple times, stop trying
    console.warn(`⚠️ SAFETY: Stuck ${stuckCount} times, marking as end reached`);
    state.hasMore[walletAddress] = false;
    state.endReached = state.endReached || {};
    state.endReached[walletAddress] = true;
  }
            }
          } else {
            // Replace with new transactions (already sorted from API)
            state.data[walletAddress] = newTransactions;
            // Reset endReached flag for fresh data
            if (state.endReached) {
              state.endReached[walletAddress] = false;
            }
            // For fresh data, use API hasMore value
            state.hasMore[walletAddress] = action.payload.hasMore;
            state.lastFetched[walletAddress] = Date.now();
            
            // Update pagination state for initial load
            if ('paginationState' in action.payload && action.payload.paginationState) {
              state.paginationState[walletAddress] = action.payload.paginationState;
              console.log(`📊 Set initial pagination state:`, action.payload.paginationState);
            }
          }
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