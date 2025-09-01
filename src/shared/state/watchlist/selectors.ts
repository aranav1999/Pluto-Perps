import { createSelector } from '@reduxjs/toolkit';
import { RootState } from '../store';

// Basic selectors
export const selectWatchlistTokens = (state: RootState) => state.watchlist.tokens;
export const selectWatchlistLoading = (state: RootState) => state.watchlist.loading;
export const selectWatchlistError = (state: RootState) => state.watchlist.error;
export const selectWatchlistLastUpdated = (state: RootState) => state.watchlist.lastUpdated;

// Token data selectors
export const selectWatchlistTokenData = (state: RootState) => state.watchlist.tokenData;
export const selectWatchlistDataLoading = (state: RootState) => state.watchlist.dataLoading;
export const selectWatchlistDataError = (state: RootState) => state.watchlist.dataError;
export const selectWatchlistLastDataUpdate = (state: RootState) => state.watchlist.lastDataUpdate;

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

// Combined selectors for watchlist with token data
export const selectWatchlistWithData = createSelector(
  [
    (state: RootState) => state.watchlist.tokens,
    (state: RootState) => state.watchlist.tokenData
  ],
  (tokens, tokenData) => {
    return tokens.map(address => tokenData[address]).filter(Boolean);
  }
);

// ✅ FIX: Return only tokens that are in user's watchlist AND have server data (includes WebSocket updates)
export const selectWatchlistForSearch = createSelector(
  [
    (state: RootState) => state.watchlist.tokens,      // User's watchlist addresses
    (state: RootState) => state.watchlist.tokenData   // Server-fetched token data (includes WebSocket updates)
  ],
  (watchlistAddresses, tokenData) => {
    // Only return tokens that are in the user's watchlist AND have data from server
    return watchlistAddresses
      .map(address => tokenData[address])
      .filter(Boolean) // Remove tokens without data
      .map(token => ({
        address: token.address,
        symbol: token.symbol,
        name: token.name,
        decimals: token.decimals,
        logoURI: token.logoURI || '',
        price: token.price || 0,
        priceChange24h: token.priceChange24h || 0,
        marketCap: token.marketCap || 0,
        liquidity: token.liquidity || 0,
        // Include metadata for debugging
        dataSource: token.dataSource,
        isLive: token.isLive,
        lastUpdated: token.lastUpdated,
      }));
  }
);

// ✅ FIX: Properly memoized selector to prevent unnecessary re-renders
export const selectWatchlistDataStatus = createSelector(
  [
    (state: RootState) => state.watchlist.tokenData,
    (state: RootState) => state.watchlist.dataLoading,
    (state: RootState) => state.watchlist.dataError,
    (state: RootState) => state.watchlist.lastDataUpdate,
  ],
  (tokenData, dataLoading, dataError, lastDataUpdate) => ({
    hasData: Object.keys(tokenData).length > 0,
    isDataLoading: dataLoading,
    hasDataError: !!dataError,
    dataError: dataError,
    lastDataUpdate: lastDataUpdate,
  })
);