import { createSelector } from '@reduxjs/toolkit';
import { RootState } from '../store';
import { Position } from './types';
import { PositionClosingState } from './pollingTypes';

// Base selector
const selectPerpsPositionsState = (state: RootState) => state.perpsPositions;

// Position selectors
export const selectPositions = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => {
    // ✅ FIXED: Add null checks to prevent proxy handler errors during cleanup
    try {
      if (!perpsState?.positions || !walletAddress) {
        return [];
      }
      return perpsState.positions[walletAddress] || [];
    } catch (error) {
      console.warn('⚠️ Error accessing positions, returning empty array');
      return [];
    }
  }
);

export const selectPositionsLoading = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.loading[walletAddress] || false
);

// ✅ NEW: Manual loading selector for user-initiated refreshes only
export const selectManualLoading = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.manualLoading[walletAddress] || false
);

// ✅ NEW: Fetch context selector for debugging and analytics
export const selectLastFetchContext = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.lastFetchContext[walletAddress] || null
);

// ✅ NEW: Combined selector for manual refresh state
export const selectIsManualRefreshInProgress = createSelector(
  [selectManualLoading, selectLastFetchContext],
  (manualLoading, lastContext) => 
    manualLoading && lastContext?.source === 'manual'
);

export const selectPositionsError = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.error[walletAddress] || null
);

export const selectHasUserAccount = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.hasUserAccount[walletAddress] || false
);

export const selectIsDriftServiceReady = createSelector(
  [selectPerpsPositionsState],
  (perpsState) => perpsState.isDriftServiceReady
);

// ✅ NEW: TPSL Orders selectors
export const selectTPSLOrders = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => {
    try {
      const tpslState = perpsState.tpslOrders?.[walletAddress];
      return tpslState?.orders || [];
    } catch (error) {
      console.warn('⚠️ Error accessing TPSL orders, returning empty array');
      return [];
    }
  }
);

export const selectTPSLOrdersForMarket = createSelector(
  [selectTPSLOrders, (state: RootState, walletAddress: string, marketIndex: number) => marketIndex],
  (tpslOrders, marketIndex) => 
    tpslOrders.filter(order => order.marketIndex === marketIndex)
);

export const selectTPSLOrdersLoading = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => {
    try {
      return perpsState.tpslOrders?.[walletAddress]?.loading || false;
    } catch (error) {
      return false;
    }
  }
);

export const selectIsTPSLCacheValid = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => {
    try {
      const tpslState = perpsState.tpslOrders?.[walletAddress];
      if (!tpslState) return false;
      
      const TPSL_CACHE_DURATION = 15 * 1000; // ✅ REDUCED: 15 seconds for immediate TPSL updates
      return Date.now() - tpslState.lastFetched < TPSL_CACHE_DURATION;
    } catch (error) {
      return false;
    }
  }
);

// ✅ SIMPLIFIED: Basic polling selectors
export const selectPositionCount = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.positionCounts[walletAddress] || 0
);

export const selectIsPollingActive = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => perpsState.isPollingActive[walletAddress] || false
);

export const selectRealPositionCount = createSelector(
  [selectPositions],
  (positions) => positions.filter(pos => !pos.isOptimistic).length
);

// ✅ NEW: Position closing state selectors with stale state detection
export const selectPositionClosingState = createSelector(
  [selectPerpsPositionsState, selectPositions, (state: RootState, walletAddress: string, marketIndex: number) => ({ walletAddress, marketIndex })],
  (perpsState, positions, { walletAddress, marketIndex }) => {
    // ✅ FIXED: Add null checks to prevent proxy handler errors
    try {
      if (!perpsState?.positionClosingStates || !walletAddress || marketIndex == null) {
        return null;
      }
      const key = `${walletAddress}:${marketIndex}`;
      const closingState = perpsState.positionClosingStates[key];
      
      if (!closingState) {
        return null;
      }
      
      // ✅ NEW: Detect stale closing states - if position exists and is not marked as closing, clear the state
      const currentPosition = positions.find(pos => pos.marketIndex === marketIndex);
      if (currentPosition && !(currentPosition as any).isClosing) {
        // Position exists but is not marked as closing - this is a stale closing state
        const staleAge = Date.now() - closingState.startTime;
        if (staleAge > 30000) { // 30 seconds - reasonable timeout for position close operations
          console.warn(`🧹 Detected stale closing state for market ${marketIndex} (age: ${Math.round(staleAge/1000)}s), clearing...`);
          // Note: We can't directly mutate Redux state here, but we can return null to ignore the stale state
          // The cleanup will happen in the next position fetch cycle
          return null;
        }
      }
      
      return closingState;
    } catch (error) {
      console.warn('⚠️ Error accessing position closing state, returning null');
      return null;
    }
  }
);

export const selectIsPositionClosing = createSelector(
  [selectPositionClosingState],
  (closingState) => {
    if (!closingState) return false;
    return [
      PositionClosingState.INITIATING,
      PositionClosingState.PENDING,
      PositionClosingState.CONFIRMING
    ].includes(closingState.state);
  }
);

export const selectPositionCloseConfirmed = createSelector(
  [selectPositionClosingState],
  (closingState) => {
    return closingState?.state === PositionClosingState.CONFIRMED;
  }
);

export const selectAllClosingPositions = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => {
    const closingStates = Object.entries(perpsState.positionClosingStates)
      .filter(([key]) => key.startsWith(`${walletAddress}:`))
      .map(([, closingInfo]) => closingInfo);
    return closingStates;
  }
);

// PnL Modal selectors - ✅ FIXED: Added null checks to prevent proxy errors
export const selectPnLModalState = createSelector(
  [selectPerpsPositionsState],
  (perpsState) => {
    try {
      return perpsState?.pnlModal || {
        isVisible: false,
        positionData: null,
        successMessage: '',
        sourceComponent: '',
        timestamp: 0,
        walletAddress: '',
        displayMode: 'celebration',
        isRealizedPnL: false,
      };
    } catch (error) {
      console.warn('⚠️ Error accessing PnL modal state, returning default');
      return {
        isVisible: false,
        positionData: null,
        successMessage: '',
        sourceComponent: '',
        timestamp: 0,
        walletAddress: '',
        displayMode: 'celebration',
        isRealizedPnL: false,
      };
    }
  }
);

export const selectShouldShowPnLModalForWallet = createSelector(
  [selectPnLModalState, (state: RootState, walletAddress: string) => walletAddress],
  (pnlModalState, walletAddress) => {
    return pnlModalState.isVisible && pnlModalState.walletAddress === walletAddress;
  }
);

// Combined selectors for component use
export const selectPositionsData = createSelector(
  [selectPositions, selectPositionsLoading, selectPositionsError, selectHasUserAccount, selectRealPositionCount, selectIsPollingActive],
  (positions, loading, error, hasUserAccount, realPositionCount, isPollingActive) => ({
    positions,
    loading,
    error,
    hasUserAccount,
    realPositionCount,
    isPollingActive
  })
);

// Get loading state for a specific wallet
export const selectLoadingByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.loading[walletAddress] || false
);

// Get error state for a specific wallet
export const selectErrorByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.error[walletAddress] || null
);

// Get if user has account for a specific wallet
export const selectHasUserAccountByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.hasUserAccount[walletAddress] || false
);

// ✅ REMOVED: Duplicate selectIsDriftServiceReady - already declared above

// Get last fetched timestamp for a specific wallet
export const selectLastFetchedByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.lastFetched[walletAddress] || 0
);

// Get if data is stale for a specific wallet (older than 2 minutes)
export const selectIsDataStaleByWallet = createSelector(
  [selectLastFetchedByWallet],
  (lastFetched) => {
    const CACHE_DURATION = 2 * 60 * 1000; // 2 minutes
    return Date.now() - lastFetched > CACHE_DURATION;
  }
);

// Get position by market index for a specific wallet
export const selectPositionByMarketIndex = createSelector(
  [
    selectPositions,
    (state: RootState, walletAddress: string, marketIndex: number) => marketIndex
  ],
  (positions, marketIndex) => positions.find((p: Position) => p.marketIndex === marketIndex) || null
);

// Get total PnL for a wallet
export const selectTotalPnlByWallet = createSelector(
  [selectPositions],
  (positions) => positions.reduce((total: number, position: Position) => total + position.pnlValue, 0)
);

// Get total collateral for a wallet
export const selectTotalCollateralByWallet = createSelector(
  [selectPositions],
  (positions) => positions.reduce((total: number, position: Position) => total + position.collateral, 0)
);

// ✅ NEW: Polling-related selectors

// Get position count for a specific wallet
export const selectPositionCountByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.positionCounts[walletAddress] || 0
);

// ✅ SIMPLIFIED: Basic polling state selectors
export const selectIsPollingActiveByWallet = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsPositions, walletAddress) => perpsPositions.isPollingActive[walletAddress] || false
);

// ✅ SIMPLIFIED: Remove complex timestamp tracking

// Get non-optimistic position count for accurate polling logic
export const selectRealPositionCountByWallet = createSelector(
  [selectPositions],
  (positions) => positions.filter(pos => !pos.isOptimistic).length
);

// Get optimistic position count
export const selectOptimisticPositionCountByWallet = createSelector(
  [selectPositions],
  (positions) => positions.filter(pos => pos.isOptimistic).length
);

// ✅ NEW: Optimistic TPSL selectors
export const selectOptimisticTPSL = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => {
    try {
      return perpsState.optimisticTPSL?.[walletAddress] || [];
    } catch (error) {
      console.warn('⚠️ Error accessing optimistic TPSL, returning empty array');
      return [];
    }
  }
);

export const selectOptimisticTPSLForMarket = createSelector(
  [selectOptimisticTPSL, (state: RootState, walletAddress: string, marketIndex: number) => marketIndex],
  (optimisticTPSL, marketIndex) => 
    optimisticTPSL.find(opt => opt.marketIndex === marketIndex)
);

export const selectHasOptimisticTPSL = createSelector(
  [selectOptimisticTPSL],
  (optimisticTPSL) => optimisticTPSL.length > 0
);

// ✅ FIXED: Combined TPSL selector (optimistic + real data) - NOW POSITION-AWARE
export const selectCombinedTPSLForMarket = createSelector(
  [
    selectTPSLOrdersForMarket,
    selectOptimisticTPSLForMarket,
    (state: RootState, walletAddress: string, marketIndex: number) => ({ walletAddress, marketIndex }),
    // ✅ CRITICAL FIX: Get position direction to determine correct TPSL assignment
    (state: RootState, walletAddress: string, marketIndex: number) => {
      const positions = state.perpsPositions.positions[walletAddress] || [];
      const position = positions.find(p => p.marketIndex === marketIndex);
      return position?.direction || 'LONG';
    }
  ],
  (realTPSL, optimisticTPSL, { walletAddress, marketIndex }, positionDirection) => {
    // ✅ CRITICAL FIX: Return optimistic data if available and active (prioritize over any real data)
    if (optimisticTPSL && optimisticTPSL.timestamp) {
      const now = Date.now();
      const age = now - optimisticTPSL.timestamp;
      
      // Use optimistic data if it's recent (within 5 seconds) or explicitly in placing/confirming state
      const isRecentOptimistic = age < 5000; // 5 seconds
      const isActiveOptimistic = ['placing', 'confirming'].includes(optimisticTPSL.status);
      
      if (isRecentOptimistic || isActiveOptimistic) {
        if (__DEV__) {
          console.log('🎯 Combined Selector: Using optimistic TPSL data', {
            age: `${age}ms`,
            status: optimisticTPSL.status,
            isRecent: isRecentOptimistic,
            isActive: isActiveOptimistic,
            stopLoss: optimisticTPSL.stopLossPrice,
            takeProfit: optimisticTPSL.takeProfitPrice
          });
        }
        
        return {
          stopLossPrice: optimisticTPSL.stopLossPrice,
          takeProfitPrice: optimisticTPSL.takeProfitPrice,
          isOptimistic: true,
          status: optimisticTPSL.status,
          optimisticId: optimisticTPSL.optimisticId
        };
      }
    }
    
    // ✅ CRITICAL FIX: Position-aware TPSL assignment (same logic as reducer)
    let stopLossPrice = null;
    let takeProfitPrice = null;
    
    const isLongPosition = positionDirection === 'LONG';
    
    // ✅ REDUCED DEBUG: Only log when there are actual changes to avoid excessive logging
    if (__DEV__ && realTPSL.length > 0) {
      const currentTime = Date.now();
      const lastLogKey = `tpsl_selector_log_${marketIndex}`;
      const lastLogTime = (global as any)[lastLogKey] || 0;
      
      // Only log once every 5 seconds per market to reduce noise
      if (currentTime - lastLogTime > 5000) {
        console.log('🔍 Combined TPSL Selector - Position-Aware Processing:', {
          marketIndex,
          positionDirection,
          isLongPosition,
          ordersCount: realTPSL.length,
          orders: realTPSL.map(o => ({ triggerCondition: o.triggerCondition, triggerPrice: o.triggerPrice }))
        });
        (global as any)[lastLogKey] = currentTime;
      }
    }
    
    realTPSL.forEach(order => {
      if (isLongPosition) {
        // For LONG position: below = stop loss, above = take profit
        if (order.triggerCondition === 'below') {
          stopLossPrice = order.triggerPrice;
        } else if (order.triggerCondition === 'above') {
          takeProfitPrice = order.triggerPrice;
        }
      } else {
        // For SHORT position: above = stop loss, below = take profit
        if (order.triggerCondition === 'above') {
          stopLossPrice = order.triggerPrice;
        } else if (order.triggerCondition === 'below') {
          takeProfitPrice = order.triggerPrice;
        }
      }
    });
    
    return {
      stopLossPrice,
      takeProfitPrice,
      isOptimistic: false,
      status: 'confirmed'
    };
  }
);

// ✅ REMOVED: Duplicate PnL Modal Selectors - already declared above

// ✅ NEW: Position Close Polling selectors
export const selectPositionClosePollingState = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string, marketIndex: number) => ({ walletAddress, marketIndex })],
  (perpsState, { walletAddress, marketIndex }) => {
    try {
      if (!perpsState?.positionClosePolling || !walletAddress || marketIndex == null) {
        return null;
      }
      const pollingKey = `${walletAddress}:${marketIndex}`;
      return perpsState.positionClosePolling[pollingKey] || null;
    } catch (error) {
      console.warn('⚠️ Error accessing position close polling state, returning null');
      return null;
    }
  }
);

export const selectIsPositionClosePollingActive = createSelector(
  [selectPositionClosePollingState],
  (pollingState) => {
    return pollingState?.isPolling || false;
  }
);

export const selectPositionClosePollingProgress = createSelector(
  [selectPositionClosePollingState],
  (pollingState) => {
    if (!pollingState) return null;
    
    const now = Date.now();
    const elapsed = now - pollingState.startTime;
    const progress = Math.min(100, (elapsed / pollingState.maxPollingDuration) * 100);
    
    return {
      elapsed,
      progress,
      maxDuration: pollingState.maxPollingDuration,
      remainingTime: Math.max(0, pollingState.maxPollingDuration - elapsed)
    };
  }
);

export const selectActivePositionClosePolling = createSelector(
  [selectPerpsPositionsState, (state: RootState, walletAddress: string) => walletAddress],
  (perpsState, walletAddress) => {
    try {
      if (!perpsState?.positionClosePolling) return [];
      
      return Object.entries(perpsState.positionClosePolling)
        .filter(([key]) => key.startsWith(`${walletAddress}:`))
        .map(([key, pollingState]) => ({
          key,
          ...pollingState
        }));
    } catch (error) {
      console.warn('⚠️ Error accessing active position close polling, returning empty array');
      return [];
    }
  }
);

// Legacy selectors for backward compatibility if needed:
// - selectPnLModalState (use new one above)
// - selectShouldShowPnLModalForWallet (use new one above)
// - Additional granular selectors available above for specific PnL modal properties 