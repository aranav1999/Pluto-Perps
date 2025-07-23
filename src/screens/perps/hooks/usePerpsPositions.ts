import { useState, useCallback, useEffect, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { 
  selectPositionsByWallet,
  selectLoadingByWallet,
  selectErrorByWallet,
  selectHasUserAccountByWallet,
  selectIsDataStaleByWallet,
  selectIsDriftServiceReady
} from '@/shared/state/perpsPositions/selectors';
import { 
  fetchUserPositions,
  closePosition
} from '@/shared/state/perpsPositions/reducer';
import { Position } from '@/shared/state/perpsPositions/types';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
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
  
  // 🔍 LOG: Positions data in usePerpsPositions hook
  React.useEffect(() => {
    console.log(`🔍 usePerpsPositions - Hook state update:`, {
      walletAddress,
      positionsCount: positions.length,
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
        baseAssetAmount: pos.baseAssetAmount
      })),
      dataFlow: 'Redux selectors → usePerpsPositions hook → Components'
    });
  }, [positions, isLoadingPositions, hasPerpUserAccount, isDataStale, walletAddress, positionsError]);
  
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
  
  // Track initial fetch
  const hasInitialFetch = useRef(false);
  const lastFetchTime = useRef<number>(0);
  
  // ✅ PERFORMANCE: Add debouncing to prevent overlapping position fetches
  const positionFetchDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const POSITION_FETCH_DEBOUNCE_MS = 1500; // Wait 1.5 seconds between fetches
  
  // Create stable fetch function with enhanced validation
  const fetchUserPositionsStable = useCallback(async () => {
    if (!isDriftServiceReady || !hasDriftUserAccount || !walletAddress) {
      console.log('Cannot fetch positions: service not ready, no user account, or no wallet');
      return;
    }
    
    // ✅ NEW: Additional validation using the enhanced DriftService validation
    const activeDriftService = unifiedDriftManager.getDriftService();
    if (!activeDriftService) {
      console.log('Cannot fetch positions: no drift service available');
      return;
    }
    
    // ✅ Quick validation to prevent fetching from invalid subaccounts
    try {
      const hasValidAccount = await activeDriftService.hasValidActiveUserAccount();
      if (!hasValidAccount) {
        console.log('Cannot fetch positions: no valid active subaccount');
        return;
      }
    } catch (validationError) {
      console.warn('Position fetch validation failed, skipping:', validationError);
      return;
    }
    
    // ✅ PERFORMANCE: Enhanced debouncing with cleanup of overlapping requests
    const now = Date.now();
    if (now - lastFetchTime.current < POSITION_FETCH_DEBOUNCE_MS) {
      console.log('⏳ Positions fetch debounced - too soon after last fetch');
      return;
    }
    
    // Clear any pending debounced fetches
    if (positionFetchDebounceRef.current) {
      clearTimeout(positionFetchDebounceRef.current);
      positionFetchDebounceRef.current = null;
    }
    
    lastFetchTime.current = now;
    console.log('🔄 Fetching perp positions...');
    dispatch(fetchUserPositions({ walletAddress, forceRefresh: false }) as any);
  }, [isDriftServiceReady, hasDriftUserAccount, walletAddress, dispatch]);
  
  // Initial fetch when drift service becomes ready
  useEffect(() => {
    if (!isDriftServiceReady || !hasDriftUserAccount || !walletAddress) {
      hasInitialFetch.current = false;
      return;
    }
    
    if (!hasInitialFetch.current && driftService) {
      console.log('🚀 Initial positions fetch');
      hasInitialFetch.current = true;
      fetchUserPositionsStable();
    }
  }, [isDriftServiceReady, hasDriftUserAccount, walletAddress, driftService, fetchUserPositionsStable]);
  
  // Refresh stale data
  useEffect(() => {
    if (isDataStale && hasInitialFetch.current && !isLoadingPositions) {
      console.log('🔄 Refreshing stale positions data');
      fetchUserPositionsStable();
    }
  }, [isDataStale, hasInitialFetch.current, isLoadingPositions, fetchUserPositionsStable]);
  
  // Reset when drift service or wallet changes
  useEffect(() => {
    hasInitialFetch.current = false;
    lastFetchTime.current = 0;
  }, [isDriftServiceReady, walletAddress]);
  
  // Refresh positions function with force refresh
  const refreshUserPositions = useCallback(() => {
    if (!walletAddress) return;
    
    lastFetchTime.current = 0; // Reset to allow immediate refresh
    dispatch(fetchUserPositions({ walletAddress, forceRefresh: true }) as any);
  }, [walletAddress, dispatch]);
  
  // Close position handler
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
      
      // Dispatch the close position action with proper payload
      const result = await dispatch(closePosition({ 
        walletAddress, 
        marketIndex 
      }) as any);
      
      if (result.meta.requestStatus === 'fulfilled') {
        console.log('Position closed successfully');
        // Refresh positions after closing
        refreshUserPositions();
        return { success: true, message: 'Position closed successfully' };
      } else {
        const errorMessage = result.payload || 'Failed to close position';
        console.error('Error closing position:', errorMessage);
        return { success: false, message: errorMessage };
      }
    } catch (error) {
      console.error('Error closing position:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to close position';
      return { success: false, message: errorMessage };
    } finally {
      setClosingPositions(prev => ({ ...prev, [marketIndex]: false }));
    }
  }, [walletAddress, dispatch, refreshUserPositions]);
  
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

  // ✅ PERFORMANCE: Cleanup debounce timeout on unmount
  useEffect(() => {
    return () => {
      if (positionFetchDebounceRef.current) {
        clearTimeout(positionFetchDebounceRef.current);
      }
    };
  }, []);

  return {
    // Positions data
    positions,
    isLoadingPositions,
    positionsError,
    hasPerpUserAccount,
    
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