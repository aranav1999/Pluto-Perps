import { useState, useCallback, useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { 
  selectPositionsByWallet,
  selectLoadingByWallet,
  selectErrorByWallet,
  selectHasUserAccountByWallet,
  selectIsDataStaleByWallet
} from '@/shared/state/perpsPositions/selectors';
import { 
  fetchUserPositions,
  closePosition
} from '@/shared/state/perpsPositions/reducer';
import { 
  selectIsDriftServiceReady, 
  selectHasDriftUserAccount 
} from '@/shared/state/driftService/selectors';
import { Position } from '@/shared/state/perpsPositions/types';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';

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
  
  // Get drift service state from Redux
  const isDriftServiceReadyRedux = useAppSelector(selectIsDriftServiceReady);
  const hasDriftUserAccountRedux = useAppSelector(selectHasDriftUserAccount);
  
  // Check drift service readiness directly from UnifiedDriftManager as fallback
  const isDriftServiceReadyDirect = unifiedDriftManager.isReady();
  
  // Use the more permissive check - either Redux or direct check
  const isDriftServiceReady = isDriftServiceReadyRedux || isDriftServiceReadyDirect;
  const hasDriftUserAccount = hasDriftUserAccountRedux || (driftService !== null);
  
  // Debug logging
  useEffect(() => {
    console.log('🔍 usePerpsPositions Debug:', {
      walletAddress,
      isDriftServiceReadyRedux,
      isDriftServiceReadyDirect,
      isDriftServiceReady,
      hasDriftUserAccountRedux,
      hasDriftUserAccount,
      driftService: !!driftService,
      positions: positions?.length || 0,
      isLoadingPositions,
      unifiedDriftManagerStatus: unifiedDriftManager.getStatus()
    });
  }, [
    walletAddress,
    isDriftServiceReadyRedux,
    isDriftServiceReadyDirect,
    isDriftServiceReady,
    hasDriftUserAccountRedux,
    hasDriftUserAccount,
    driftService,
    positions,
    isLoadingPositions
  ]);
  
  // Local state for position actions
  const [closingPositions, setClosingPositions] = useState<{ [marketIndex: number]: boolean }>({});
  
  // Track initial fetch
  const hasInitialFetch = useRef(false);
  const lastFetchTime = useRef<number>(0);
  
  // Create stable fetch function
  const fetchUserPositionsStable = useCallback(() => {
    if (!isDriftServiceReady || !hasDriftUserAccount || !walletAddress) {
      console.log('Cannot fetch positions: service not ready, no user account, or no wallet');
      return;
    }
    
    // Prevent rapid successive fetches
    const now = Date.now();
    if (now - lastFetchTime.current < 1000) {
      console.log('Skipping positions fetch - too soon after last fetch');
      return;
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
  const handleClosePosition = useCallback(async (marketIndex: number) => {
    if (!driftService || !walletAddress) {
      Alert.alert('Error', 'Service not ready');
      return;
    }

    Alert.alert(
      'Close Position',
      'Are you sure you want to close this position at market price?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Close',
          onPress: async () => {
            setClosingPositions(prev => ({ ...prev, [marketIndex]: true }));
            
            try {
              console.log(`Closing position for market ${marketIndex}...`);
              
              // Dispatch the close position action with proper payload
              const result = await dispatch(closePosition({ 
                walletAddress, 
                marketIndex 
              }) as any);
              
              if (result.meta.requestStatus === 'fulfilled') {
                Alert.alert('Success', 'Position closed successfully');
                // Refresh positions after closing
                refreshUserPositions();
              } else {
                throw new Error(result.payload || 'Failed to close position');
              }
            } catch (error) {
              console.error('Error closing position:', error);
              Alert.alert(
                'Error',
                error instanceof Error ? error.message : 'Failed to close position'
              );
            } finally {
              setClosingPositions(prev => ({ ...prev, [marketIndex]: false }));
            }
          },
          style: 'destructive'
        }
      ]
    );
  }, [driftService, walletAddress, dispatch, refreshUserPositions]);
  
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