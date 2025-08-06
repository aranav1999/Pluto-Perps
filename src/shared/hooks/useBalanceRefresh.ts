import { useCallback } from 'react';
import { useAppSelector } from './useReduxHooks';
import { balanceCoordinator } from '@/shared/services/balanceCoordinator';
import { useUnifiedBalances } from './useUnifiedBalances';

/**
 * ✅ ENHANCED: Hook for unified balance refresh operations
 * Provides a clean interface for triggering coordinated balance refresh across the app
 */
export const useBalanceRefresh = () => {
  const walletAddress = useAppSelector((state) => state.auth.address);
  const { refreshAfterTransaction, manualRefresh, backgroundRefresh } = useUnifiedBalances();

  /**
   * ✅ SIMPLIFIED: Enhanced refresh after perp operations using unified system
   */

  const refreshAfterPerpOperation = useCallback(async (
    operationType: 'deposit' | 'withdraw' | 'position_closed',
    amount: number,
    txSignature?: string
  ): Promise<void> => {
    if (!walletAddress) {
      console.warn('No wallet address available for balance refresh');
      return;
    }

    console.log(`🔄 Starting unified balance refresh after perp ${operationType}: ${amount}`);
    
    try {
      // ✅ SIMPLIFIED: Use unified refresh system
      await refreshAfterTransaction(operationType as any, amount, txSignature);
      console.log('✅ Unified balance refresh completed');
    } catch (error) {
      console.error('❌ Error during unified balance refresh:', error);
    }
  }, [walletAddress, refreshAfterTransaction]);

  /**
   * ✅ UNIFIED: Use direct balance coordinator for advanced operations
   */
  const forceRefreshAllBalances = useCallback(async () => {
    return manualRefresh();
  }, [manualRefresh]);

  const refreshAllData = useCallback(async () => {
    return manualRefresh();
  }, [manualRefresh]);

  const refreshPerpBalanceOnly = useCallback(async () => {
    if (!walletAddress) return;
    
    try {
      await balanceCoordinator.refreshBalances(walletAddress, {
        source: 'manual',
        priority: 'normal',
        forceRefresh: true
      });
    } catch (error) {
      console.error('❌ Error during perp balance refresh:', error);
    }
  }, [walletAddress]);

  return {
    refreshAfterPerpOperation,
    forceRefreshAllBalances,
    refreshAllData,
    refreshPerpBalanceOnly,
    walletAddress,
    
    // ✅ NEW: Additional unified refresh methods
    manualRefresh,
    backgroundRefresh,
    refreshAfterTransaction
  };
}; 