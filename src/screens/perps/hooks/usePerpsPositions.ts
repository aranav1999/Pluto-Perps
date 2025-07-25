import { useState, useCallback, useEffect, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { 
  selectPositionsByWallet,
  selectLoadingByWallet,
  selectErrorByWallet,
  selectHasUserAccountByWallet,
  selectIsDataStaleByWallet,
  selectIsDriftServiceReady,
  selectPositionCountByWallet,
  selectPollingStateByWallet,
  selectRealPositionCountByWallet
} from '@/shared/state/perpsPositions/selectors';
import { 
  fetchUserPositions,
  closePosition,
  updatePositionCount,
  cleanupStaleOptimisticPositions,
  invalidatePositionsCache
} from '@/shared/state/perpsPositions/reducer';
import { Position } from '@/shared/state/perpsPositions/types';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { positionPollingManager } from '@/shared/services/positionPollingManager';
import { PollingState } from '@/shared/state/perpsPositions/pollingTypes';
import React from 'react'; // Added missing import for React

export const usePerpsPositions = () => {
  const dispatch = useAppDispatch();
  const { driftService } = useDrift();
  const walletAddress = useAppSelector((state) => state.auth.address);
  
  // Get state from Redux using proper selectors with wallet address
  const positions = useAppSelector((state) => 
    walletAddress ? selectPositionsByWallet(state, walletAddress) : []
  );
  const isLoadingPositions = useAppSelector((state) => 
    walletAddress ? selectLoadingByWallet(state, walletAddress) : false
  );
  const positionsError = useAppSelector((state) => 
    walletAddress ? selectErrorByWallet(state, walletAddress) : null
  );
  const hasPerpUserAccount = useAppSelector((state) => 
    walletAddress ? selectHasUserAccountByWallet(state, walletAddress) : false
  );
  const isDataStale = useAppSelector((state) => 
    walletAddress ? selectIsDataStaleByWallet(state, walletAddress) : true
  );
  
  // ✅ NEW: Polling-related state
  const positionCount = useAppSelector((state) => 
    walletAddress ? selectPositionCountByWallet(state, walletAddress) : 0
  );
  const pollingState = useAppSelector((state) => 
    walletAddress ? selectPollingStateByWallet(state, walletAddress) : PollingState.IDLE
  );
  const realPositionCount = useAppSelector((state) => 
    walletAddress ? selectRealPositionCountByWallet(state, walletAddress) : 0
  );
  
  // 🔍 LOG: Positions data in usePerpsPositions hook
  React.useEffect(() => {
    console.log(`🔍 usePerpsPositions - Hook state update:`, {
      walletAddress,
      positionsCount: positions.length,
      realPositionCount,
      positionCount,
      pollingState,
      isLoadingPositions,
      hasPerpUserAccount,
      isDataStale,
      positionsError,
      positions: positions.map(pos => ({
        marketIndex: pos.marketIndex,
        market: pos.market,
        direction: pos.direction,
        pnlValue: pos.pnlValue,
        collateral: pos.collateral,
        baseAssetAmount: pos.baseAssetAmount,
        isOptimistic: pos.isOptimistic
      })),
      dataFlow: 'Redux selectors → usePerpsPositions hook → Components'
    });
  }, [positions, realPositionCount, positionCount, pollingState, isLoadingPositions, hasPerpUserAccount, isDataStale, walletAddress, positionsError]);
  
  // Get drift service state from Redux
  const isDriftServiceReadyRedux = useAppSelector(selectIsDriftServiceReady);
  const hasDriftUserAccountRedux = useAppSelector((state) => 
    walletAddress ? selectHasUserAccountByWallet(state, walletAddress) : false
  );
  
  // Check drift service readiness directly from UnifiedDriftManager as fallback
  const isDriftServiceReadyDirect = unifiedDriftManager.isReady();
  
  // Use the more permissive check - either Redux or direct check
  const isDriftServiceReady = isDriftServiceReadyRedux || isDriftServiceReadyDirect;
  // ✅ FIXED: Only use Redux state for account status - drift service existence doesn't mean user has account
  const hasDriftUserAccount = hasDriftUserAccountRedux;
  
  // Debug logging
  // useEffect(() => {
  //   console.log('🔍 usePerpsPositions Debug:', {
  //     walletAddress,
  //     isDriftServiceReadyRedux,
  //     isDriftServiceReadyDirect,
  //     isDriftServiceReady,
  //     hasDriftUserAccountRedux,
  //     hasDriftUserAccount,
  //     driftService: !!driftService,
  //     positions: positions?.length || 0,
  //     isLoadingPositions,
  //     unifiedDriftManagerStatus: unifiedDriftManager.getStatus()
  //   });
  // }, [
  //   walletAddress,
  //   isDriftServiceReadyRedux,
  //   isDriftServiceReadyDirect,
  //   isDriftServiceReady,
  //   hasDriftUserAccountRedux,
  //   hasDriftUserAccount,
  //   driftService,
  //   positions,
  //   isLoadingPositions
  // ]);
  
  // Local state for position actions
  const [closingPositions, setClosingPositions] = useState<{ [marketIndex: number]: boolean }>({});
  
  // ✅ NEW: Smart polling integration with position count monitoring
  useEffect(() => {
    if (!walletAddress) return;

    // Start appropriate polling based on position count
    if (realPositionCount > 0 && pollingState === PollingState.IDLE) {
      console.log('🔄 Starting position monitoring for existing positions');
      positionPollingManager.startPositionMonitoring(walletAddress);
    }
    
    // Update position count in polling manager when it changes
    const currentPollingCount = positionPollingManager.updatePositionCount(walletAddress, realPositionCount);
    
  }, [walletAddress, realPositionCount, pollingState]);

  // ✅ NEW: Manual refresh function (replaces fetchUserPositionsStable)
  const refreshUserPositions = useCallback(async () => {
    if (!isDriftServiceReady || !walletAddress) {
      console.log('Cannot refresh positions: service not ready or no wallet');
      return;
    }

    console.log('🔄 Manual positions refresh triggered');
    await positionPollingManager.forcePoll(walletAddress);
  }, [isDriftServiceReady, walletAddress]);

  // ✅ NEW: Initial position monitoring setup
  useEffect(() => {
    if (!walletAddress || !isDriftServiceReady) return;

    // Set up position monitoring when drift service becomes ready
    if (realPositionCount > 0) {
      console.log('🚀 Setting up position monitoring for wallet with existing positions');
      positionPollingManager.startPositionMonitoring(walletAddress);
    }
  }, [walletAddress, isDriftServiceReady, realPositionCount]);
  
  // ✅ REMOVED: Duplicate refreshUserPositions declaration and unused refs cleanup
  
  // ✅ NEW: Enhanced close position with polling manager integration
  const handleClosePosition = useCallback(async (marketIndex: number): Promise<{ success: boolean; message?: string }> => {
    if (!walletAddress) {
      return { success: false, message: 'Wallet not connected' };
    }

    // Use the same readiness check as the reducer - check unifiedDriftManager directly
    const driftService = unifiedDriftManager.isReady() 
      ? await unifiedDriftManager.waitForDriftService() 
      : null;

    if (!driftService) {
      return { success: false, message: 'Service not ready' };
    }

    setClosingPositions(prev => ({ ...prev, [marketIndex]: true }));
    
    try {
      console.log(`Closing position for market ${marketIndex}...`);
      
      // ✅ NEW: Invalidate cache before close verification to ensure fresh data
      dispatch(invalidatePositionsCache({ 
        walletAddress, 
        reason: 'Position closing - need fresh verification data' 
      }));
      
      // ✅ NEW: Start close verification polling
      positionPollingManager.startCloseVerification(walletAddress, {
        triggeredBy: 'position_close',
        marketIndex,
        expectedChange: 'decrease',
        timestamp: Date.now()
      });
      
      // Dispatch the close position action with proper payload
      const result = await dispatch(closePosition({ 
        walletAddress, 
        marketIndex 
      }) as any);
      
      if (result.meta.requestStatus === 'fulfilled') {
        console.log('✅ Position close order placed successfully');
        
        // ✅ NEW: Show immediate success feedback with PnL data
        const positionFeedback = result.payload.positionFeedback;
        if (positionFeedback) {
          const { marketSymbol, direction, size, realizedPnl, notionalValue } = positionFeedback;
          const pnlText = realizedPnl >= 0 ? `+$${realizedPnl.toFixed(2)}` : `-$${Math.abs(realizedPnl).toFixed(2)}`;
          const pnlColor = realizedPnl >= 0 ? 'profit' : 'loss';
          
          const successMessage = `${direction} ${size.toFixed(4)} ${marketSymbol} closed\nRealized P&L: ${pnlText}\nPosition Value: $${notionalValue.toFixed(2)}`;
          
          // Show detailed success toast (components will handle this via showToast prop)
          console.log('🎉 Position closed with details:', successMessage);
          
          return { 
            success: true, 
            message: 'Position closed successfully',
            positionFeedback: {
              ...positionFeedback,
              pnlText,
              pnlColor,
              successMessage
            }
          };
        }
        
        // Fallback message if no feedback data
        return { success: true, message: 'Position close order placed successfully' };
      } else {
        const errorMessage = result.payload || 'Failed to close position';
        console.error('❌ Error closing position:', errorMessage);
        
        // Stop close verification polling on error
        if (realPositionCount > 0) {
          positionPollingManager.startPositionMonitoring(walletAddress);
        } else {
          positionPollingManager.stopPolling(walletAddress);
        }
        
        return { success: false, message: errorMessage };
      }
    } catch (error) {
      console.error('❌ Error closing position:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to close position';
      
      // Stop close verification polling on error
      if (realPositionCount > 0) {
        positionPollingManager.startPositionMonitoring(walletAddress);
      } else {
        positionPollingManager.stopPolling(walletAddress);
      }
      
      return { success: false, message: errorMessage };
    } finally {
      setClosingPositions(prev => ({ ...prev, [marketIndex]: false }));
    }
  }, [walletAddress, dispatch, realPositionCount]);
  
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

  // ✅ NEW: Periodic cleanup of stale optimistic positions
  useEffect(() => {
    if (!walletAddress) return;

    const cleanupInterval = setInterval(() => {
      dispatch(cleanupStaleOptimisticPositions(walletAddress));
    }, 10000); // Check every 10 seconds

    return () => {
      clearInterval(cleanupInterval);
    };
  }, [walletAddress, dispatch]);

  // ✅ NEW: Cleanup polling on unmount
  useEffect(() => {
    return () => {
      if (walletAddress) {
        // Note: Don't stop polling on unmount as other components may still need it
        // The polling manager handles lifecycle automatically
        console.log('🧹 usePerpsPositions cleanup - polling manager will continue running');
      }
    };
  }, [walletAddress]);

  return {
    // Positions data
    positions,
    isLoadingPositions,
    positionsError,
    hasPerpUserAccount,
    
    // ✅ NEW: Polling-related state
    positionCount,
    realPositionCount,
    pollingState,
    
    // Position actions state
    closingPositions,
    
    // Calculated values
    totalUnrealizedPnl: calculateTotalUnrealizedPnl(),
    
    // Actions
    fetchUserPositions: refreshUserPositions,
    handleClosePosition,
    getPositionByMarketIndex,
  };
}; 