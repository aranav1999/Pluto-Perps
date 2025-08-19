import { useEffect, useState, useCallback } from 'react';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useAnalytics } from '@/shared/services/analyticsService';
import { 
  fetchUserPositions, 
  closePosition, 
  setDriftServiceReady,
  initiatePositionClose,
  updatePositionClosingState,
  invalidatePositionsCache
} from '@/shared/state/perpsPositions/reducer';
import { 
  selectPositions,
  selectPositionsLoading,
  selectManualLoading,
  selectPositionsError,
  selectHasUserAccount,
  selectPositionCount,
  selectRealPositionCount,
  selectPollingState,
  selectPositionClosingState,
  selectIsPositionClosing
} from '@/shared/state/perpsPositions/selectors';
import { 
  Position, 
  PerpsPositionsState,
  FetchPositionsPayload 
} from '@/shared/state/perpsPositions/types';
import { PositionClosingState } from '@/shared/state/perpsPositions/pollingTypes';
import { RootState, store } from '@/shared/state/store';
import { simplePositionPollingManager } from '@/shared/services/simplePositionPollingManager';

export const usePerpsPositions = () => {
  const dispatch = useAppDispatch();
  const walletAddress = useAppSelector((state: RootState) => state.auth.address);
  const analytics = useAnalytics();
  
  // ✅ ENHANCED: Enhanced drift service state tracking
  const driftServiceReady = useAppSelector((state: RootState) => state.perpsPositions.isDriftServiceReady);
  
  // ✅ NEW: Use new selectors for position data
  const positions = useAppSelector((state: RootState) => 
    walletAddress ? selectPositions(state, walletAddress) : []
  );
  const isLoadingPositions = useAppSelector((state: RootState) => 
    walletAddress ? selectPositionsLoading(state, walletAddress) : false
  );
  // ✅ NEW: Manual loading state for user-initiated refreshes only
  const isManualRefreshLoading = useAppSelector((state: RootState) => 
    walletAddress ? selectManualLoading(state, walletAddress) : false
  );
  const positionsError = useAppSelector((state: RootState) => 
    walletAddress ? selectPositionsError(state, walletAddress) : null
  );
  const hasPerpUserAccount = useAppSelector((state: RootState) => 
    walletAddress ? selectHasUserAccount(state, walletAddress) : false
  );
  
  // ✅ NEW: Polling state indicators
  const positionCount = useAppSelector((state: RootState) => 
    walletAddress ? selectPositionCount(state, walletAddress) : 0
  );
  // Calculate real position count from positions
  const realPositionCount = positions.filter(pos => !pos.isOptimistic).length;
  const pollingState = useAppSelector((state: RootState) => 
    walletAddress ? selectPollingState(state, walletAddress) : 'idle'
  );

  // ✅ SIMPLIFIED: Remove complex local state - use Redux only
  const [closingPositions, setClosingPositions] = useState<Record<number, boolean>>({});
  
  // ✅ NEW: Track if initial fetch has been attempted
  const [hasAttemptedInitialFetch, setHasAttemptedInitialFetch] = useState(false);

  // ✅ ENHANCED: Fetch positions function with improved resilience to timing issues
  const refreshUserPositions = useCallback(async (forceRefresh: boolean = false, source: 'manual' | 'polling' | 'initial' | 'background' = 'background') => {
    if (!walletAddress) {
      console.log('⏭️ No wallet address, skipping position fetch');
      return;
    }

    // ✅ IMPROVED: More resilient drift service readiness check with retry logic
    if (!driftServiceReady && !forceRefresh) {
      console.log(`⏳ Drift service not ready for ${source} fetch, attempting to wait for readiness...`);
      
      // ✅ NEW: Wait briefly for drift service to become ready (for timing race conditions)
      let waitAttempts = 0;
      const maxWaitAttempts = source === 'initial' ? 10 : 3; // More patience for initial loads
      
      while (!driftServiceReady && waitAttempts < maxWaitAttempts) {
        await new Promise(resolve => setTimeout(resolve, 200)); // Wait 200ms
        waitAttempts++;
        
        // Check if service became ready
        const currentState = store.getState();
        const currentDriftReady = currentState.perpsPositions.isDriftServiceReady;
        
        if (currentDriftReady) {
          console.log(`✅ Drift service became ready after ${waitAttempts * 200}ms wait`);
          break;
        }
      }
      
      // Final check - if still not ready and not force refresh, skip
      const finalState = store.getState();
      if (!finalState.perpsPositions.isDriftServiceReady && !forceRefresh) {
        console.log(`⏭️ Drift service still not ready after waiting, skipping ${source} fetch`);
        return;
      }
    }

    // Optimized position fetching without excessive logging
    
    const payload: FetchPositionsPayload = {
      walletAddress,
      forceRefresh,
      source // ✅ NEW: Include source context
    };
    
    try {
      const result = await dispatch(fetchUserPositions(payload));
      console.log(`✅ Positions fetched successfully for ${walletAddress.substring(0, 8)} ${forceRefresh ? '(fresh data)' : '(cached data)'} from ${source}`);
      return result;
    } catch (error) {
      console.error('❌ Error fetching positions:', error);
      throw error;
    }
  }, [walletAddress, dispatch, driftServiceReady]);

  // ✅ NEW: Simplified position close using state machine
  const handleClosePosition = useCallback(async (marketIndex: number) => {
    if (!walletAddress) {
      console.log('⏭️ No wallet address, cannot close position');
      return { success: false, message: 'Wallet not connected' };
    }

    // Find the position to close
    const targetPosition = positions.find(p => p.marketIndex === marketIndex);
    if (!targetPosition) {
      console.log('🟡 Position not found for marketIndex:', marketIndex);
      return { success: false, message: 'Position not found' };
    }

    console.log(`🔄 Starting position close for market ${marketIndex} wallet ${walletAddress.substring(0, 8)}`);
    
    // ✅ ANALYTICS: Track position close execution time (re-render safe - only fires on button press)
    const closeStartTime = Date.now();
    const positionDurationHours = targetPosition.optimisticTimestamp 
      ? (Date.now() - targetPosition.optimisticTimestamp) / (1000 * 60 * 60)
      : undefined;
    
    // Set local closing state for immediate UI feedback
    setClosingPositions(prev => ({ ...prev, [marketIndex]: true }));
    
    try {
      // ✅ NEW: Initiate position close in Redux first (for UI state)
      dispatch(initiatePositionClose({
        walletAddress,
        marketIndex,
        positionData: targetPosition
      }));
      
      // Call the actual close position API
      const result = await dispatch(closePosition({ 
        walletAddress, 
        marketIndex 
      }) as any);
      
      if (result.meta.requestStatus === 'fulfilled') {
        console.log('✅ Position close API call successful');
        
        // ✅ NEW: Update to PENDING state and start polling verification
        dispatch(updatePositionClosingState({
          walletAddress,
          marketIndex,
          state: PositionClosingState.PENDING
        }));
        
        // ✅ NEW: Start close verification via SimplePositionPollingManager
        simplePositionPollingManager.startCloseVerification(marketIndex, walletAddress, targetPosition);
        
        // ✅ ANALYTICS: Track successful position close initiation (re-render safe - only fires once per close)
        analytics.trackPerpsTradeAction({
          action: 'position_closed',
          market_symbol: targetPosition.market,
          market_index: marketIndex,
          amount_usd: targetPosition.collateral,
          leverage: targetPosition.leverage,
          direction: targetPosition.direction,
          success: true,
          execution_time_ms: Date.now() - closeStartTime,
          realized_pnl: targetPosition.pnlValue, // Current unrealized PnL - will be updated when actually closed
          realized_pnl_percentage: targetPosition.pnlPercentage,
          position_duration_hours: positionDurationHours,
          liquidation_distance_percentage: targetPosition.liquidationRiskLevel ? 
            (targetPosition.liquidationRiskLevel === 'critical' ? 5 : 
             targetPosition.liquidationRiskLevel === 'risky' ? 15 :
             targetPosition.liquidationRiskLevel === 'moderate' ? 30 : 50) : undefined,
        });
        
        // Return immediate success - PnL modal will be shown after polling confirmation
        return { 
          success: true, 
          message: 'Position close initiated, waiting for confirmation...'
        };
      } else {
        const errorMessage = result.payload || 'Failed to close position';
        console.error('❌ Error closing position:', errorMessage);
        
        // Update to FAILED state
        dispatch(updatePositionClosingState({
          walletAddress,
          marketIndex,
          state: PositionClosingState.FAILED,
          errorMessage
        }));
        
        // ✅ ANALYTICS: Track failed position close (re-render safe - only fires once per error)
        analytics.trackPerpsTradeAction({
          action: 'position_closed',
          market_symbol: targetPosition.market,
          market_index: marketIndex,
          amount_usd: targetPosition.collateral,
          leverage: targetPosition.leverage,
          direction: targetPosition.direction,
          success: false,
          execution_time_ms: Date.now() - closeStartTime,
          error_type: 'drift_service',
          error_message: errorMessage,
        });
        
        return { success: false, message: errorMessage };
      }
    } catch (error) {
      console.error('❌ Error closing position:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to close position';
      
      // Update to FAILED state
      dispatch(updatePositionClosingState({
        walletAddress,
        marketIndex,
        state: PositionClosingState.FAILED,
        errorMessage
      }));
      
      // ✅ ANALYTICS: Track error during position close (re-render safe - only fires once per error)
      analytics.trackPerpsTradeAction({
        action: 'position_closed',
        market_symbol: targetPosition.market,
        market_index: marketIndex,
        amount_usd: targetPosition.collateral,
        leverage: targetPosition.leverage,
        direction: targetPosition.direction,
        success: false,
        execution_time_ms: Date.now() - closeStartTime,
        error_type: error instanceof Error && error.message.toLowerCase().includes('network') ? 'network' : 'other',
        error_message: errorMessage,
      });
      
      return { success: false, message: errorMessage };
    } finally {
      // Clear local closing state
      setClosingPositions(prev => ({ ...prev, [marketIndex]: false }));
    }
  }, [walletAddress, dispatch, positions, analytics]);

  // ✅ NEW: Helper to check if specific position is closing
  const isPositionClosing = useCallback((marketIndex: number): boolean => {
    if (!walletAddress) return false;
    
    // Check local state
    const localClosing = closingPositions[marketIndex] || false;
    
    // Check Redux closing state 
    const state = store.getState();
    const closingStateKey = `${walletAddress}:${marketIndex}`;
    const closingState = state.perpsPositions.positionClosingStates[closingStateKey];
    const reduxClosing = closingState && [
      PositionClosingState.INITIATING,
      PositionClosingState.PENDING,
      PositionClosingState.CONFIRMING
    ].includes(closingState.state);
    
    return localClosing || reduxClosing;
  }, [walletAddress, closingPositions]);

  // Calculate total unrealized PnL
  const calculateTotalUnrealizedPnl = useCallback(() => {
    if (!positions || positions.length === 0) return 0;
    
    const totalPnl = positions.reduce((total: number, position: Position) => {
      const pnl = position.pnlValue || 0;
      return total + pnl;
    }, 0);
    
    return totalPnl;
  }, [positions]);
  
  // Get position by market index
  const getPositionByMarketIndex = useCallback((marketIndex: number) => {
    return positions.find((p: Position) => p.marketIndex === marketIndex);
  }, [positions]);

  // ✅ NEW: Auto-initialization effect for consistent behavior across all entry points
  useEffect(() => {
    if (walletAddress && !hasAttemptedInitialFetch && driftServiceReady) {
      console.log(`🚀 usePerpsPositions: Auto-initializing positions for ${walletAddress.substring(0, 8)}...`);
      setHasAttemptedInitialFetch(true);
      
      // Attempt initial fetch with 'initial' source for better waiting logic
      refreshUserPositions(true, 'initial').then(() => {
        // ✅ CRITICAL FIX: Ensure polling starts after positions are fetched
        const currentState = store.getState();
        const currentPositions = currentState.perpsPositions.positions[walletAddress] || [];
        const realCount = currentPositions.filter(p => !p.isOptimistic).length;
        
        if (realCount > 0) {
          console.log(`🚀 usePerpsPositions: Force-starting monitoring after initial fetch (${realCount} positions)`);
          simplePositionPollingManager.startMonitoring(walletAddress, realCount);
        }
      }).catch((error) => {
        console.warn('⚠️ Initial positions fetch failed:', error);
        // Don't throw - let component continue functioning
      });
    }
  }, [walletAddress, hasAttemptedInitialFetch, driftServiceReady, refreshUserPositions]);

  // ✅ RESET: Reset initial fetch flag when wallet changes
  useEffect(() => {
    setHasAttemptedInitialFetch(false);
  }, [walletAddress]);

  // ✅ REMOVED: Complex optimistic position cleanup - handled by Redux
  // ✅ REMOVED: Manual polling cleanup - handled by PositionPollingManager

  return {
    // Positions data
    positions,
    isLoadingPositions,
    // ✅ NEW: Manual loading state for refresh button
    isManualRefreshLoading,
    positionsError,
    hasPerpUserAccount,
    
    // ✅ NEW: Drift service state
    isDriftServiceReady: driftServiceReady,
    
    // ✅ NEW: Polling-related state
    positionCount,
    realPositionCount,
    pollingState,
    
    // Position actions state  
    closingPositions,
    isPositionClosing,
    
    // Calculated values
    totalUnrealizedPnl: calculateTotalUnrealizedPnl(),
    
    // Actions
    fetchUserPositions: refreshUserPositions,
    handleClosePosition,
    getPositionByMarketIndex,
  };
}; 