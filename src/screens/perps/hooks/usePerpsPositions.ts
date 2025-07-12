import { useCallback, useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { DriftMarket } from '@/shared/types/drift';
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';
import {
  fetchUserPositions,
  triggerPositionsRefresh,
  updatePositionPrices,
  setDriftServiceReady,
} from '@/shared/state/perpsPositions';
import {
  selectPositionsByWallet,
  selectLoadingByWallet,
  selectErrorByWallet,
  selectHasUserAccountByWallet,
  selectIsDataStaleByWallet,
} from '@/shared/state/perpsPositions';
import { Position } from '@/shared/state/perpsPositions/types';

export const usePerpsPositions = (
  markets: DriftMarket[],
  hasUserAccount: boolean,
  refreshOrders?: () => void
) => {
  const navigation = useNavigation();
  const dispatch = useAppDispatch();
  const walletAddress = useAppSelector(state => state.auth.address);
  const { driftService, isInitializing } = useDrift();
  const { refreshPerpBalanceOnly } = useBalanceRefresh();

  // Get data from Redux
  const positions = useAppSelector(state => 
    walletAddress ? selectPositionsByWallet(state, walletAddress) : []
  );
  const isLoadingPositions = useAppSelector(state => 
    walletAddress ? selectLoadingByWallet(state, walletAddress) : false
  );
  const error = useAppSelector(state => 
    walletAddress ? selectErrorByWallet(state, walletAddress) : null
  );
  const hasPerpUserAccount = useAppSelector(state => 
    walletAddress ? selectHasUserAccountByWallet(state, walletAddress) : false
  );
  const isDataStale = useAppSelector(state => 
    walletAddress ? selectIsDataStaleByWallet(state, walletAddress) : true
  );



  // Update drift service ready state
  useEffect(() => {
    if (!isInitializing && driftService) {
      dispatch(setDriftServiceReady(true));
    } else {
      dispatch(setDriftServiceReady(false));
    }
  }, [driftService, isInitializing, dispatch]);

  // Fetch user positions with optional force refresh
  const fetchUserPositionsCallback = useCallback(async (forceRefresh: boolean = false) => {
    if (!walletAddress || !driftService || isInitializing) {
      console.log('Cannot fetch positions: missing requirements', {
        walletAddress: !!walletAddress,
        driftService: !!driftService,
        isInitializing
      });
      return;
    }

    console.log(`🔄 Fetching positions (forceRefresh: ${forceRefresh})`);

    try {
      // Dispatch the thunk with force refresh parameter
      const result = await dispatch(fetchUserPositions({ 
        walletAddress, 
        forceRefresh 
      })).unwrap();
      
      // Return the fetched positions
      return result.positions || [];
    } catch (error) {
      console.error('❌ Failed to fetch positions:', error);
      // Return empty array on error to prevent undefined
      return [];
    }
  }, [dispatch, walletAddress, driftService, isInitializing]);

  // ✅ NEW: Fetch positions when drift service becomes ready
  useEffect(() => {
    if (!isInitializing && driftService && walletAddress && hasUserAccount) {
      // Check if we need to fetch positions
      const shouldFetch = isDataStale || (!positions || positions.length === 0);
      
      if (shouldFetch && !isLoadingPositions) {
        console.log('🚀 Drift service ready, fetching positions...');
        fetchUserPositionsCallback();
      }
    }
  }, [driftService, isInitializing, walletAddress, hasUserAccount, isDataStale, positions, isLoadingPositions, fetchUserPositionsCallback]);

  // Handle closing a position
  const handleClosePosition = useCallback(async (marketIndex: number): Promise<{ success: boolean; message?: string }> => {
    if (!walletAddress || !driftService) {
      return { success: false, message: 'Service not ready' };
    }

    // Ensure we're not using the read-only drift service
    if (isInitializing) {
      return { success: false, message: 'Drift service is still initializing' };
    }

    try {
      console.log(`Closing position for market ${marketIndex} using active drift service`);

      // Use the driftService directly to close the position
      const result = await driftService.closePosition(marketIndex);
      console.log('Position closed successfully:', result);

      // Refresh positions and balances after closing
      await Promise.all([
        fetchUserPositionsCallback(),
        refreshPerpBalanceOnly()
      ]);

      // Refresh orders if function is provided
      if (refreshOrders) {
        refreshOrders();
      }

      return { success: true, message: 'Position closed successfully!' };
    } catch (error) {
      console.error(`Error closing position for market ${marketIndex}:`, error);
      return { 
        success: false, 
        message: error instanceof Error ? error.message : 'An error occurred while closing the position' 
      };
    }
  }, [walletAddress, driftService, isInitializing, refreshOrders, fetchUserPositionsCallback, refreshPerpBalanceOnly]);

  // Handle editing stop loss and take profit
  const handleEditStopLoss = useCallback((position: Position) => {
    console.log('Opening StopLossScreen for position:', position);
    
    (navigation as any).navigate('StopLossScreen', {
      marketIndex: position.marketIndex,
      currentPrice: position.currentPrice,
      positionSize: Math.abs(position.baseAssetAmount),
      isLong: position.direction === 'LONG',
      symbol: `${position.market}-PERP`,
      existingStopLoss: position.stopLossPrice, // Will be null if no stop loss order exists
      existingTakeProfit: position.takeProfitPrice, // Will be null if no take profit order exists
      onPricesSet: (stopLoss: number | null, takeProfit: number | null) => {
        console.log('Prices set in StopLossScreen:', { stopLoss, takeProfit });
        if (walletAddress) {
          // Update the position prices in Redux
          dispatch(updatePositionPrices({
            walletAddress,
            marketIndex: position.marketIndex,
            stopLoss,
            takeProfit,
          }));
        }
      },
    });
  }, [navigation, dispatch, walletAddress]);

  // ✅ IMPROVED: Remove the duplicate effect that was causing multiple fetches
  // The new effect above handles all cases more efficiently
  // (Remove the old effect that was fetching based on hasUserAccount)

  return {
    positions,
    isLoadingPositions,
    fetchUserPositions: fetchUserPositionsCallback,
    handleClosePosition,
    handleEditStopLoss,
  };
}; 