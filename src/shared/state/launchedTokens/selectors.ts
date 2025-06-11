import { createSelector } from '@reduxjs/toolkit';
import { RootState } from '../store';

// Base selector
const selectLaunchedTokensState = (state: RootState) => state.launchedTokens;

// Selectors
export const selectLaunchedTokens = createSelector(
  [selectLaunchedTokensState],
  (launchedTokensState) => launchedTokensState.tokens
);

export const selectLaunchedTokensLoading = createSelector(
  [selectLaunchedTokensState],
  (launchedTokensState) => launchedTokensState.loading
);

export const selectLaunchedTokensError = createSelector(
  [selectLaunchedTokensState],
  (launchedTokensState) => launchedTokensState.error
);

export const selectSavingToDb = createSelector(
  [selectLaunchedTokensState],
  (launchedTokensState) => launchedTokensState.savingToDb
);

export const selectSaveError = createSelector(
  [selectLaunchedTokensState],
  (launchedTokensState) => launchedTokensState.saveError
);

// Get token by address
export const selectLaunchedTokenByAddress = createSelector(
  [selectLaunchedTokens, (_, address: string) => address],
  (tokens, address) => tokens.find(token => token.address === address)
);

// Get tokens by protocol type
export const selectLaunchedTokensByProtocol = createSelector(
  [selectLaunchedTokens, (_, protocol: string) => protocol],
  (tokens, protocol) => tokens.filter(token => token.protocolType === protocol)
);

// Get recent tokens (sorted by creation time)
export const selectRecentLaunchedTokens = createSelector(
  [selectLaunchedTokens],
  (tokens) => [...tokens].sort((a, b) => {
    const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return dateB - dateA; // Most recent first
  })
);

// Get tokens count
export const selectLaunchedTokensCount = createSelector(
  [selectLaunchedTokens],
  (tokens) => tokens.length
); 