import { createSelector } from '@reduxjs/toolkit';
import { RootState } from '../store';
import { AccountVerificationResult, SubAccountDiscovery, OrdersCacheEntry } from './types';

// Base selector
const selectAccountCache = (state: RootState) => state.accountCache;

// Verification selectors
export const selectVerificationResult = createSelector(
  [selectAccountCache, (_: RootState, walletAddress: string, subAccountId: number) => ({ walletAddress, subAccountId })],
  (cache, { walletAddress, subAccountId }) => {
    const key = `${walletAddress}_${subAccountId}`;
    return cache.verificationResults[key] || null;
  }
);

export const selectHasValidVerification = createSelector(
  [selectVerificationResult],
  (verificationResult) => {
    if (!verificationResult) return false;
    
    const now = Date.now();
    const isValid = (now - verificationResult.timestamp) < (5 * 60 * 1000); // 5 minutes
    return isValid;
  }
);

export const selectVerificationResultsForWallet = createSelector(
  [selectAccountCache, (_: RootState, walletAddress: string) => walletAddress],
  (cache, walletAddress) => {
    const results: Record<number, AccountVerificationResult> = {};
    
    Object.entries(cache.verificationResults).forEach(([key, result]) => {
      if (key.startsWith(walletAddress)) {
        results[result.subAccountId] = result;
      }
    });
    
    return results;
  }
);

// Discovery selectors
export const selectDiscoveryResult = createSelector(
  [selectAccountCache, (_: RootState, walletAddress: string) => walletAddress],
  (cache, walletAddress) => {
    return cache.subAccountDiscovery[walletAddress] || null;
  }
);

export const selectHasValidDiscovery = createSelector(
  [selectDiscoveryResult],
  (discoveryResult) => {
    if (!discoveryResult) return false;
    
    const now = Date.now();
    const isValid = (now - discoveryResult.lastDiscoveryTime) < (10 * 60 * 1000); // 10 minutes
    return isValid;
  }
);

export const selectDiscoveredSubAccounts = createSelector(
  [selectDiscoveryResult],
  (discoveryResult) => {
    return discoveryResult?.discoveredSubAccounts || [];
  }
);

// Orders selectors
export const selectOrdersForMarket = createSelector(
  [selectAccountCache, (_: RootState, walletAddress: string, marketIndex: number) => ({ walletAddress, marketIndex })],
  (cache, { walletAddress, marketIndex }) => {
    const key = `${walletAddress}_${marketIndex}`;
    return cache.ordersCache[key] || null;
  }
);

export const selectHasValidOrders = createSelector(
  [selectOrdersForMarket],
  (ordersEntry) => {
    if (!ordersEntry) return false;
    
    const now = Date.now();
    const isValid = (now - ordersEntry.timestamp) < (30 * 1000); // 30 seconds
    return isValid;
  }
);

export const selectOrdersForWallet = createSelector(
  [selectAccountCache, (_: RootState, walletAddress: string) => walletAddress],
  (cache, walletAddress) => {
    const orders: Record<number, OrdersCacheEntry> = {};
    
    Object.entries(cache.ordersCache).forEach(([key, entry]) => {
      if (key.startsWith(walletAddress)) {
        orders[entry.marketIndex] = entry;
      }
    });
    
    return orders;
  }
);

// Cache stats selectors
export const selectCacheStats = createSelector(
  [selectAccountCache],
  (cache) => ({
    ...cache.cacheStats,
    totalCachedVerifications: Object.keys(cache.verificationResults).length,
    totalCachedDiscoveries: Object.keys(cache.subAccountDiscovery).length,
    totalCachedOrders: Object.keys(cache.ordersCache).length,
  })
);

export const selectRateLimitingStatus = createSelector(
  [selectAccountCache],
  (cache) => {
    const now = Date.now();
    const timeSinceLastCall = now - cache.rateLimiting.lastVerificationCall;
    const canCallNow = timeSinceLastCall >= 100; // 100ms rate limit
    
    return {
      lastCall: cache.rateLimiting.lastVerificationCall,
      timeSinceLastCall,
      canCallNow,
      queueLength: cache.rateLimiting.verificationQueue.length,
    };
  }
);

// Utility selectors for quick checks
export const selectShouldFetchVerification = createSelector(
  [selectVerificationResult, selectRateLimitingStatus],
  (verificationResult, rateLimitStatus) => {
    if (!rateLimitStatus.canCallNow) return false; // Rate limited
    if (!verificationResult) return true; // No cached result
    
    const now = Date.now();
    const cacheAge = now - verificationResult.timestamp;
    return cacheAge > (5 * 60 * 1000); // Older than 5 minutes
  }
);

export const selectShouldFetchDiscovery = createSelector(
  [selectDiscoveryResult],
  (discoveryResult) => {
    if (!discoveryResult) return true; // No cached result
    
    const now = Date.now();
    const cacheAge = now - discoveryResult.lastDiscoveryTime;
    return cacheAge > (10 * 60 * 1000); // Older than 10 minutes
  }
);

export const selectShouldFetchOrders = createSelector(
  [selectOrdersForMarket],
  (ordersEntry) => {
    if (!ordersEntry) return true; // No cached result
    
    const now = Date.now();
    const cacheAge = now - ordersEntry.timestamp;
    return cacheAge > (30 * 1000); // Older than 30 seconds
  }
);

// Debug selectors
export const selectCacheHealth = createSelector(
  [selectAccountCache],
  (cache) => {
    const now = Date.now();
    let validVerifications = 0;
    let expiredVerifications = 0;
    let validOrders = 0;
    let expiredOrders = 0;
    let validDiscoveries = 0;
    let expiredDiscoveries = 0;
    
    // Check verification cache health
    Object.values(cache.verificationResults).forEach(result => {
      const age = now - result.timestamp;
      if (age < (5 * 60 * 1000)) validVerifications++;
      else expiredVerifications++;
    });
    
    // Check orders cache health
    Object.values(cache.ordersCache).forEach(entry => {
      const age = now - entry.timestamp;
      if (age < (30 * 1000)) validOrders++;
      else expiredOrders++;
    });
    
    // Check discovery cache health
    Object.values(cache.subAccountDiscovery).forEach(discovery => {
      const age = now - discovery.lastDiscoveryTime;
      if (age < (10 * 60 * 1000)) validDiscoveries++;
      else expiredDiscoveries++;
    });
    
    return {
      verifications: { valid: validVerifications, expired: expiredVerifications },
      orders: { valid: validOrders, expired: expiredOrders },
      discoveries: { valid: validDiscoveries, expired: expiredDiscoveries },
      totalMemoryUsage: Object.keys(cache.verificationResults).length + 
                       Object.keys(cache.ordersCache).length + 
                       Object.keys(cache.subAccountDiscovery).length,
    };
  }
);
