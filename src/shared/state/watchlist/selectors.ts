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
export const selectWatchlistWithData = (state: RootState) => {
  const tokens = state.watchlist.tokens;
  const tokenData = state.watchlist.tokenData;
  
  return tokens.map(address => tokenData[address]).filter(Boolean);
};

// ✅ FIX: Properly memoized selector to prevent unnecessary re-renders
export const selectWatchlistForSearch = createSelector(
  [(state: RootState) => state.watchlist.tokenData],
  (tokenData) => {
    return Object.values(tokenData).map(token => ({
      address: token.address,
      symbol: token.symbol,
      name: token.name,
      decimals: token.decimals,
      logoURI: token.logoURI,
      price: token.price,
      priceChange24h: token.priceChange24h,
      marketCap: token.marketCap,
      liquidity: token.liquidity,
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