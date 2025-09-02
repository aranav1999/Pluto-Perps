import { useEffect, useState, useCallback } from 'react';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useAnalytics } from '@/shared/services/analyticsService';
import { 
  fetchUserPositions, 
  fetchTPSLOrders,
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
  selectIsPollingActive,
  selectTPSLOrders,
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
import { simplePositionPoller } from '@/shared/services/simplePositionPoller';
import { ordersPollingService } from '@/shared/services/ordersPollingService';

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
  
  // ✅ SIMPLIFIED: Basic polling indicators
  const positionCount = useAppSelector((state: RootState) => 
    walletAddress ? selectPositionCount(state, walletAddress) : 0
  );
  // Calculate real position count from positions
  const realPositionCount = positions.filter(pos => !pos.isOptimistic).length;
  const isPollingActive = useAppSelector((state: RootState) => 
    walletAddress ? selectIsPollingActive(state, walletAddress) : false
  );
  
  // ✅ NEW: TPSL orders from cache
  const tpslOrders = useAppSelector((state: RootState) => 
    walletAddress ? selectTPSLOrders(state, walletAddress) : []
  );

  // ✅ SIMPLIFIED: Remove complex local state - use Redux only
  const [closingPositions, setClosingPositions] = useState<Record<number, boolean>>({});
  
  // ✅ NEW: Track if initial fetch has been attempted
  const [hasAttemptedInitialFetch, setHasAttemptedInitialFetch] = useState(false);

  // ✅ ENHANCED: Fetch positions function with improved resilience to timing issues
  const refreshUserPositions = useCallback(async (forceRefresh: boolean = false, source: 'manual' | 'polling' | 'initial' | 'background' = 'background') => {
    if (!walletAddress) {
      return;
    }

    // ✅ IMPROVED: More resilient drift service readiness check with retry logic
    if (!driftServiceReady && !forceRefresh) {
      // Wait briefly for drift service to become ready (for timing race conditions)
      let waitAttempts = 0;
      const maxWaitAttempts = source === 'initial' ? 10 : 3; // More patience for initial loads
      
      while (!driftServiceReady && waitAttempts < maxWaitAttempts) {
        await new Promise(resolve => setTimeout(resolve, 200)); // Wait 200ms
        waitAttempts++;
        
        // Check if service became ready
        const currentState = store.getState();
        const currentDriftReady = currentState.perpsPositions.isDriftServiceReady;
        
        if (currentDriftReady) {
          break;
        }
      }
      
      // Final check - if still not ready and not force refresh, skip
      const finalState = store.getState();
      if (!finalState.perpsPositions.isDriftServiceReady && !forceRefresh) {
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
      return result;
    } catch (error) {
      console.error('❌ Error fetching positions:', error);
      throw error;
    }
  }, [walletAddress, dispatch, driftServiceReady]);

  // ✅ NEW: Simplified position close using state machine
  const handleClosePosition = useCallback(async (marketIndex: number) => {
    if (!walletAddress) {
      return { success: false, message: 'Wallet not connected' };
    }

    // Find the position to close
    const targetPosition = positions.find(p => p.marketIndex === marketIndex);
    if (!targetPosition) {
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
        console.log('✅ Position close transaction confirmed on-chain');
        
        // ✅ NEW: Update to PENDING state and start polling verification
        dispatch(updatePositionClosingState({
          walletAddress,
          marketIndex,
          state: PositionClosingState.PENDING
        }));
        
        // ✅ ENHANCED: Invalidate TPSL cache and trigger immediate cleanup
        simplePositionPoller.refreshTPSLCache(walletAddress, 'position_closed');
        
        // ✅ ENHANCED: Multiple cleanup attempts after position close
        // Immediate cleanup
        setImmediate(async () => {
          try {
            const { unifiedDriftManager } = require('@/shared/services/unifiedDriftManager');
            await unifiedDriftManager.triggerImmediateHealthCheck();
          } catch (error) {
            console.warn('⚠️ Position close immediate cleanup failed:', error);
          }
        });
        
        // ✅ FAST BACKUP: Reduced delay for quicker cleanup
        setTimeout(async () => {
          try {
            const { unifiedDriftManager } = require('@/shared/services/unifiedDriftManager');
            await unifiedDriftManager.triggerImmediateHealthCheck();
          } catch (error) {
            console.warn('⚠️ Position close backup cleanup failed:', error);
          }
        }, 200);
        
        // ✅ ANALYTICS: Track successful position close with enhanced volume and performance metrics
        analytics.trackEnhancedPerpsTradeAction({
          action: 'position_closed',
          market_symbol: targetPosition.market,
          market_index: marketIndex,
          amount_usd: targetPosition.collateral, // Legacy field for backward compatibility
          leverage: targetPosition.leverage,
          direction: targetPosition.direction,
          success: true,
          execution_time_ms: Date.now() - closeStartTime,
          realized_pnl: targetPosition.pnlValue, // Current unrealized PnL - will be updated when actually closed
          realized_pnl_percentage: targetPosition.pnlPercentage,
          position_duration_hours: positionDurationHours,
          
          // ✅ NEW: Enhanced Volume Metrics
          base_volume_usd: targetPosition.collateral,                              // Actual collateral that was invested
          leveraged_volume_usd: targetPosition.notionalValue,                      // Total position size being closed
          leverage_multiplier: targetPosition.leverage,                            // For easy filtering
          
          // ✅ NEW: Performance Metrics
          position_hold_time_minutes: positionDurationHours ? positionDurationHours * 60 : undefined,
          liquidation_distance_percentage: targetPosition.liquidationRiskLevel ? 
            (targetPosition.liquidationRiskLevel === 'critical' ? 5 : 
             targetPosition.liquidationRiskLevel === 'risky' ? 15 :
             targetPosition.liquidationRiskLevel === 'moderate' ? 30 : 50) : undefined,
          liquidation_risk_level: targetPosition.liquidationRiskLevel,
          portfolio_percentage_risked: targetPosition.collateral > 0 ? 
            (targetPosition.collateral / (targetPosition.collateral * 10)) * 100 : undefined, // Rough estimate
          order_fill_time_ms: Date.now() - closeStartTime,
          
          // ✅ NEW: User Behavior Metrics
          using_stop_loss: targetPosition.stopLossPrice !== null,
          using_take_profit: targetPosition.takeProfitPrice !== null,
          trade_automation_level: (targetPosition.stopLossPrice || targetPosition.takeProfitPrice) ? 'semi_auto' : 'manual',
        });
        
        // Return success - transaction has been confirmed on-chain
        return { 
          success: true, 
          message: 'Position close transaction confirmed successfully!'
        };
      } else {
        // ✅ ENHANCED: Better error handling for different failure types
        let errorMessage = result.payload || 'Failed to close position';
        let errorType = 'drift_service';
        
        // Parse specific error types for better user feedback
        if (typeof errorMessage === 'string') {
          if (errorMessage.includes('Transaction confirmation failed')) {
            errorMessage = 'Transaction timed out. Please check your position status and try again if needed.';
            errorType = 'network';
          } else if (errorMessage.includes('insufficient')) {
            errorMessage = 'Insufficient balance for transaction fees. Please ensure you have enough SOL for gas.';
            errorType = 'insufficient_funds';
          } else if (errorMessage.includes('User rejected')) {
            errorMessage = 'Transaction cancelled by user.';
            errorType = 'user_error';
          } else if (errorMessage.includes('Network')) {
            errorMessage = 'Network error. Please check your connection and try again.';
            errorType = 'network';
          }
        }
        
        console.error('❌ Error closing position:', errorMessage);
        
        // Update to FAILED state
        dispatch(updatePositionClosingState({
          walletAddress,
          marketIndex,
          state: PositionClosingState.FAILED,
          errorMessage
        }));
        
        // ✅ ANALYTICS: Track failed position close with enhanced metrics
        analytics.trackEnhancedPerpsTradeAction({
          action: 'position_closed',
          market_symbol: targetPosition.market,
          market_index: marketIndex,
          amount_usd: targetPosition.collateral, // Legacy field for backward compatibility
          leverage: targetPosition.leverage,
          direction: targetPosition.direction,
          success: false,
          execution_time_ms: Date.now() - closeStartTime,
          error_type: errorType as any,
          error_message: errorMessage,
          
          // ✅ NEW: Enhanced Volume Metrics
          base_volume_usd: targetPosition.collateral,              // Actual collateral attempted to close
          leveraged_volume_usd: targetPosition.notionalValue,      // Total position size attempted to close
          leverage_multiplier: targetPosition.leverage,            // For easy filtering
          
          // ✅ NEW: Performance Metrics
          position_hold_time_minutes: positionDurationHours ? positionDurationHours * 60 : undefined,
          liquidation_distance_percentage: targetPosition.liquidationRiskLevel ? 
            (targetPosition.liquidationRiskLevel === 'critical' ? 5 : 
             targetPosition.liquidationRiskLevel === 'risky' ? 15 :
             targetPosition.liquidationRiskLevel === 'moderate' ? 30 : 50) : undefined,
          liquidation_risk_level: targetPosition.liquidationRiskLevel,
          order_fill_time_ms: Date.now() - closeStartTime,
          
          // ✅ NEW: User Behavior Metrics  
          using_stop_loss: targetPosition.stopLossPrice !== null,
          using_take_profit: targetPosition.takeProfitPrice !== null,
          trade_automation_level: (targetPosition.stopLossPrice || targetPosition.takeProfitPrice) ? 'semi_auto' : 'manual',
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
      
      // ✅ ANALYTICS: Track error during position close with enhanced metrics
      analytics.trackEnhancedPerpsTradeAction({
        action: 'position_closed',
        market_symbol: targetPosition.market,
        market_index: marketIndex,
        amount_usd: targetPosition.collateral, // Legacy field for backward compatibility
        leverage: targetPosition.leverage,
        direction: targetPosition.direction,
        success: false,
        execution_time_ms: Date.now() - closeStartTime,
        error_type: error instanceof Error && error.message.toLowerCase().includes('network') ? 'network' : 'other',
        error_message: errorMessage,
        
        // ✅ NEW: Enhanced Volume Metrics
        base_volume_usd: targetPosition.collateral,              // Actual collateral attempted to close
        leveraged_volume_usd: targetPosition.notionalValue,      // Total position size attempted to close
        leverage_multiplier: targetPosition.leverage,            // For easy filtering
        
        // ✅ NEW: Performance Metrics
        position_hold_time_minutes: positionDurationHours ? positionDurationHours * 60 : undefined,
        liquidation_distance_percentage: targetPosition.liquidationRiskLevel ? 
          (targetPosition.liquidationRiskLevel === 'critical' ? 5 : 
           targetPosition.liquidationRiskLevel === 'risky' ? 15 :
           targetPosition.liquidationRiskLevel === 'moderate' ? 30 : 50) : undefined,
        liquidation_risk_level: targetPosition.liquidationRiskLevel,
        order_fill_time_ms: Date.now() - closeStartTime,
        
        // ✅ NEW: User Behavior Metrics
        using_stop_loss: targetPosition.stopLossPrice !== null,
        using_take_profit: targetPosition.takeProfitPrice !== null,
        trade_automation_level: (targetPosition.stopLossPrice || targetPosition.takeProfitPrice) ? 'semi_auto' : 'manual',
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
      setHasAttemptedInitialFetch(true);
      
      // Attempt initial fetch with 'initial' source for better waiting logic
      refreshUserPositions(true, 'initial').then(() => {
        // ✅ CRITICAL FIX: Ensure polling starts after positions are fetched
        const currentState = store.getState();
        const currentPositions = currentState.perpsPositions.positions[walletAddress] || [];
        const realCount = currentPositions.filter(p => !p.isOptimistic).length;
        
        if (realCount > 0) {
          simplePositionPoller.startPolling(walletAddress, realCount);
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

  // ✅ FIXED: Manage simple 100ms polling based on ANY position count (including optimistic)
  useEffect(() => {
    if (!walletAddress || !driftServiceReady) {
      return;
    }
    
    const totalPositionCount = positions.length; // Include optimistic positions
    
    if (totalPositionCount > 0) {
      // Start 100ms polling when ANY positions exist (real or optimistic)
      if (!isPollingActive) {
        simplePositionPoller.startPolling(walletAddress, totalPositionCount);
        
        // ✅ FIXED: Event-driven TPSL fetch only when starting with positions
        // This ensures we have TPSL data when the app starts with existing positions
        ordersPollingService.fetchTPSLOrders(walletAddress, 'startup', false); // Use cache if available
      }
    } else {
      // Stop polling when no positions at all
      if (isPollingActive) {
        simplePositionPoller.stopPolling(walletAddress);
      }
    }
  }, [walletAddress, positions.length, realPositionCount, isPollingActive, driftServiceReady, dispatch]);

  // ✅ CLEANUP: Stop polling when component unmounts
  useEffect(() => {
    return () => {
      if (walletAddress) {
        simplePositionPoller.stopPolling(walletAddress);
      }
    };
  }, [walletAddress]);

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
    
    // ✅ SIMPLIFIED: Polling-related state
    positionCount,
    realPositionCount,
    isPollingActive,
    
    // ✅ NEW: TPSL orders from cache
    tpslOrders,
    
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