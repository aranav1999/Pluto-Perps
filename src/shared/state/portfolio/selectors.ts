import { createSelector } from '@reduxjs/toolkit';
import { RootState } from '../store';

// Base portfolio state selector
const selectPortfolioState = (state: RootState) => state.portfolio;

// Portfolio data selectors
export const selectPortfolioTokens = createSelector(
  [selectPortfolioState],
  (portfolio) => portfolio.birdeyeData.tokens || []
);

export const selectSolBalance = createSelector(
  [selectPortfolioState],
  (portfolio) => portfolio.solBalance || 0
);

export const selectSolPrice = createSelector(
  [selectPortfolioState],
  (portfolio) => portfolio.solPrice || 0
);

export const selectTotalPortfolioValue = createSelector(
  [selectPortfolioState],
  (portfolio) => portfolio.totalPortfolioValue || 0
);

export const selectPerpBalance = createSelector(
  [selectPortfolioState],
  (portfolio) => portfolio.perpBalance || 0
);

// Loading state selectors
export const selectPortfolioLoading = createSelector(
  [selectPortfolioState],
  (portfolio) => portfolio.birdeyeLoading || portfolio.heliusLoading
);

export const selectBirdeyeLoading = createSelector(
  [selectPortfolioState],
  (portfolio) => portfolio.birdeyeLoading
);

export const selectPerpBalanceLoading = createSelector(
  [selectPortfolioState],
  (portfolio) => portfolio.perpBalanceLoading
);

// Error state selectors
export const selectPortfolioError = createSelector(
  [selectPortfolioState],
  (portfolio) => portfolio.birdeyeError || portfolio.heliusError
);

// Initialization state selector
export const selectPortfolioInitialized = createSelector(
  [selectPortfolioState],
  (portfolio) => portfolio.isInitialized
);

// Hidden tokens selector
export const selectHiddenTokens = createSelector(
  [selectPortfolioState],
  (portfolio) => portfolio.hiddenTokens || []
);

// Computed selectors
export const selectVisibleTokens = createSelector(
  [selectPortfolioTokens, selectHiddenTokens],
  (tokens, hiddenTokens) => 
    tokens.filter(token => !hiddenTokens.includes(token.address))
);

// Token lookup selector (factory function)
export const selectTokenByAddress = (address: string) => createSelector(
  [selectPortfolioTokens],
  (tokens) => tokens.find(token => token.address === address) || null
);

// Token balance selector (factory function)
export const selectTokenBalance = (address: string) => createSelector(
  [selectPortfolioTokens],
  (tokens) => {
    const token = tokens.find(t => t.address === address);
    return token ? parseFloat(token.balance || '0') : 0;
  }
);

// SOL-specific selectors
export const selectSOLToken = createSelector(
  [selectPortfolioTokens],
  (tokens) => tokens.find(token => 
    token.symbol === 'SOL' || 
    token.address === 'So11111111111111111111111111111111111111112'
  ) || null
);

// Combined data selector for common use cases
export const selectPortfolioSummary = createSelector(
  [
    selectPortfolioTokens,
    selectSolBalance, 
    selectSolPrice,
    selectTotalPortfolioValue,
    selectPerpBalance,
    selectPortfolioLoading,
    selectPortfolioInitialized
  ],
  (tokens, solBalance, solPrice, totalValue, perpBalance, loading, initialized) => ({
    tokens,
    solBalance,
    solPrice,
    totalValue,
    perpBalance,
    loading,
    initialized,
    tokenCount: tokens.length
  })
);
