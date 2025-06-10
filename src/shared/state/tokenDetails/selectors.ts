import { createSelector } from '@reduxjs/toolkit';
import type { RootState } from '../store';

// Base selectors
const selectTokenDetailsState = (state: RootState) => state.tokenDetails;

// Memoized selectors for drawer state
export const selectIsDrawerVisible = createSelector(
  [selectTokenDetailsState],
  (tokenDetails) => tokenDetails.isDrawerVisible
);

export const selectSelectedTokenMint = createSelector(
  [selectTokenDetailsState],
  (tokenDetails) => tokenDetails.selectedTokenMint
);

export const selectGlobalError = createSelector(
  [selectTokenDetailsState],
  (tokenDetails) => tokenDetails.globalError
);

// Memoized selector for specific token data
export const selectTokenData = createSelector(
  [selectTokenDetailsState, (state: RootState, tokenMint: string) => tokenMint],
  (tokenDetails, tokenMint) => {
    if (!tokenMint) return null;
    return tokenDetails.tokenDataCache[tokenMint] || null;
  }
);

// Memoized selector for specific token loading states
export const selectTokenLoadingStates = createSelector(
  [selectTokenDetailsState, (state: RootState, tokenMint: string) => tokenMint],
  (tokenDetails, tokenMint) => {
    if (!tokenMint) return { birdeye: false, birdeyePriceHistory: false, jupiter: false, helius: false, risk: false, coingecko: false };
    return tokenDetails.loadingStates[tokenMint] || { birdeye: false, birdeyePriceHistory: false, jupiter: false, helius: false, risk: false, coingecko: false };
  }
);

// Memoized selector for current selected token data
export const selectCurrentTokenData = createSelector(
  [selectTokenDetailsState],
  (tokenDetails) => {
    const { selectedTokenMint, tokenDataCache } = tokenDetails;
    if (!selectedTokenMint) return null;
    return tokenDataCache[selectedTokenMint] || null;
  }
);

// Memoized selector for current selected token loading states
export const selectCurrentTokenLoadingStates = createSelector(
  [selectTokenDetailsState],
  (tokenDetails) => {
    const { selectedTokenMint, loadingStates } = tokenDetails;
    if (!selectedTokenMint) return { birdeye: false, birdeyePriceHistory: false, jupiter: false, helius: false, risk: false, coingecko: false };
    return loadingStates[selectedTokenMint] || { birdeye: false, birdeyePriceHistory: false, jupiter: false, helius: false, risk: false, coingecko: false };
  }
);

// Memoized selector for checking if any data is loading for current token
export const selectIsCurrentTokenLoading = createSelector(
  [selectCurrentTokenLoadingStates],
  (loadingStates) => {
    return Object.values(loadingStates).some(isLoading => isLoading);
  }
);

// Memoized selector for Birdeye data of current token (primary data source)
export const selectCurrentBirdeyeData = createSelector(
  [selectCurrentTokenData],
  (tokenData) => tokenData?.birdeyeData || null
);

// Memoized selector for Jupiter data of current token
export const selectCurrentJupiterData = createSelector(
  [selectCurrentTokenData],
  (tokenData) => tokenData?.jupiterData || null
);

// Memoized selector for Helius data of current token
export const selectCurrentHeliusData = createSelector(
  [selectCurrentTokenData],
  (tokenData) => tokenData?.heliusData || null
);

// Memoized selector for risk report of current token
export const selectCurrentRiskReport = createSelector(
  [selectCurrentTokenData],
  (tokenData) => tokenData?.riskReport || null
);

// Memoized selector for combined token info (prioritizing Birdeye)
export const selectCurrentTokenInfo = createSelector(
  [selectCurrentBirdeyeData, selectCurrentJupiterData],
  (birdeyeData, jupiterData) => {
    // Prioritize Birdeye data as requested
    if (birdeyeData) {
      return {
        address: birdeyeData.address,
        symbol: birdeyeData.symbol,
        name: birdeyeData.name,
        decimals: birdeyeData.decimals,
        logoURI: birdeyeData.logoURI,
        balance: birdeyeData.balance,
        balanceInUSD: birdeyeData.balanceInUSD,
        priceInUSD: birdeyeData.priceInUSD,
        change24h: birdeyeData.change24h,
        change24hPercent: birdeyeData.change24hPercent,
        source: 'birdeye' as const,
      };
    }
    
    // Fallback to Jupiter data
    if (jupiterData) {
      return {
        address: jupiterData.address,
        symbol: jupiterData.symbol,
        name: jupiterData.name,
        decimals: jupiterData.decimals,
        logoURI: jupiterData.logoURI,
        extensions: jupiterData.extensions,
        tags: jupiterData.tags,
        source: 'jupiter' as const,
      };
    }
    
    return null;
  }
);

// Memoized selector for checking if current token has valid cached data
export const selectHasValidCachedData = createSelector(
  [selectCurrentTokenData],
  (tokenData) => {
    if (!tokenData) return false;
    const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
    const isValid = Date.now() - tokenData.lastFetched < CACHE_TTL;
    return isValid && (tokenData.jupiterData || tokenData.heliusData);
  }
);

// Memoized selector for token error state
export const selectCurrentTokenError = createSelector(
  [selectCurrentTokenData],
  (tokenData) => tokenData?.error || null
);

// Memoized selector for checking if drawer should show loading state
export const selectShouldShowLoading = createSelector(
  [selectIsCurrentTokenLoading, selectHasValidCachedData],
  (isLoading, hasValidCache) => {
    // Show loading only if we're loading and don't have valid cached data
    return isLoading && !hasValidCache;
  }
);

// Memoized selector for Birdeye price history of current token
export const selectCurrentBirdeyePriceHistory = createSelector(
  [selectCurrentTokenData],
  (tokenData) => tokenData?.birdeyePriceHistory || null
);

// Memoized selector for checking if price history is loading for current token
export const selectIsPriceHistoryLoading = createSelector(
  [selectCurrentTokenLoadingStates],
  (loadingStates) => loadingStates.birdeyePriceHistory
);

// Memoized selector for getting LineGraph data (prices and timestamps)
export const selectLineGraphData = createSelector(
  [selectCurrentBirdeyePriceHistory],
  (priceHistory) => {
    if (!priceHistory || !priceHistory.prices || priceHistory.prices.length === 0) {
      return null;
    }
    
    return {
      data: priceHistory.prices,
      timestamps: priceHistory.timestamps,
      timeframe: priceHistory.timeframe,
      currentPrice: priceHistory.currentPrice,
    };
  }
);

// Memoized selector for checking if we should fetch price history
export const selectShouldFetchPriceHistory = createSelector(
  [selectCurrentTokenData, selectIsPriceHistoryLoading, selectSelectedTokenMint],
  (tokenData, isLoading, selectedTokenMint) => {
    // Don't fetch if already loading or no token selected
    if (isLoading || !selectedTokenMint) return false;
    
    // Don't fetch if no token data cache exists yet
    if (!tokenData) return false;
    
    // If no price history exists, we should fetch
    if (!tokenData.birdeyePriceHistory) return true;
    
    // Check if price history cache is stale (15 minutes for API rate limiting)
    const PRICE_HISTORY_TTL = 15 * 60 * 1000; // Increased from 5 to 15 minutes
    const lastFetched = tokenData.priceHistoryLastFetched || 0;
    const isStale = lastFetched === 0 || (Date.now() - lastFetched > PRICE_HISTORY_TTL);
    
    return isStale;
  }
);

// New selector to check if price history exists (for preventing duplicate calls)
export const selectHasPriceHistory = createSelector(
  [selectCurrentTokenData],
  (tokenData) => {
    return Boolean(
      tokenData?.birdeyePriceHistory?.prices && 
      Array.isArray(tokenData.birdeyePriceHistory.prices) &&
      tokenData.birdeyePriceHistory.prices.length > 0
    );
  }
); 