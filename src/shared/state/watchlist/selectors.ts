import { RootState } from '../store';

// Basic selectors
export const selectWatchlistTokens = (state: RootState) => state.watchlist.tokens;
export const selectWatchlistLoading = (state: RootState) => state.watchlist.loading;
export const selectWatchlistError = (state: RootState) => state.watchlist.error;
export const selectWatchlistLastUpdated = (state: RootState) => state.watchlist.lastUpdated;

// Computed selectors
export const selectWatchlistCount = (state: RootState) => state.watchlist.tokens.length;

export const selectIsTokenWatchlisted = (tokenAddress: string) => (state: RootState) =>
  state.watchlist.tokens.includes(tokenAddress);

export const selectWatchlistState = (state: RootState) => state.watchlist;

// Helper selector for checking if watchlist is empty
export const selectIsWatchlistEmpty = (state: RootState) => state.watchlist.tokens.length === 0;

// Helper selector for getting watchlist status
export const selectWatchlistStatus = (state: RootState) => ({
  hasTokens: state.watchlist.tokens.length > 0,
  isLoading: state.watchlist.loading,
  hasError: !!state.watchlist.error,
  error: state.watchlist.error,
  lastUpdated: state.watchlist.lastUpdated,
});