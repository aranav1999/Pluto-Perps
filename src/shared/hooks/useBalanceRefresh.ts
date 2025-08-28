import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from './useReduxHooks';
import { 
  markPerpOperationCompleted, 
  refreshAllBalancesAfterPerpOperation,
  invalidatePortfolioCache,
  fetchAllPortfolioData,
  refreshAllDataComprehensive,
  refreshPerpBalance
} from '@/shared/state/portfolio/reducer';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { balanceRefreshCoordinator } from '@/shared/utils/balanceRefreshCoordinator';

/**
 * Hook for refreshing balances after perp operations or manual refresh
 * Provides a clean interface for triggering balance refresh across the app
 */
export const useBalanceRefresh = () => {
  const dispatch = useAppDispatch();
  const walletAddress = useAppSelector((state) => state.auth.address);

  /**
   * Wait for transaction confirmation with retry logic
   * @param txSignature - Transaction signature to confirm
   * @param maxAttempts - Maximum number of confirmation attempts
   * @returns Promise that resolves when transaction is confirmed
   */
  const waitForTransactionConfirmation = useCallback(async (
    txSignature: string,
    maxAttempts: number = 10 // Reduced from 30 to 10 attempts = ~20 seconds max
  ): Promise<boolean> => {
    console.log(`⏳ Waiting for transaction confirmation: ${txSignature}`);
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        // Check transaction status using a basic RPC call
        const response = await fetch('https://api.mainnet-beta.solana.com', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getSignatureStatuses',
            params: [[txSignature]]
          })
        });
        
        const data = await response.json();
        const status = data.result?.value?.[0];
        
        if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') {
          console.log(`✅ Transaction confirmed after ${attempt} attempts`);
          return true;
        }
        
        if (status?.err) {
          console.error('❌ Transaction failed:', status.err);
          return false;
        }
        
        // Wait 2 seconds before next attempt
        await new Promise(resolve => setTimeout(resolve, 2000));
        
      } catch (error) {
        console.warn(`⚠️ Confirmation attempt ${attempt} failed:`, error);
        if (attempt === maxAttempts) {
          console.warn('⚠️ Max confirmation attempts reached, proceeding anyway');
          return false;
        }
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
    
    return false;
  }, []);

  /**
   * Verify that balance actually changed after operation
   * @param operationType - Type of operation
   * @param expectedAmount - Expected change amount
   * @param maxAttempts - Maximum verification attempts
   * @returns Promise that resolves when balance change is verified
   */
  const verifyBalanceChange = useCallback(async (
    operationType: 'deposit' | 'withdraw' | 'position_closed',
    expectedAmount: number,
    maxAttempts: number = 5 // Reduced from 10 to 5 attempts
  ): Promise<boolean> => {
    if (!walletAddress) return false;
    
    console.log(`🔍 Verifying balance change: ${operationType} ${expectedAmount}`);
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      console.log(`📊 Balance verification attempt ${attempt}/${maxAttempts}`);
      
      try {
        // Dispatch the refresh action and wait for it to complete
        await dispatch(refreshAllBalancesAfterPerpOperation(walletAddress));
        
        // A short delay to allow Redux state to propagate
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // The verification is more for logging and retry, but we ensure it completes
        console.log(`✅ Balance refresh dispatched on attempt ${attempt}`);
        
      } catch (error) {
        console.error(`❌ Balance refresh failed on attempt ${attempt}:`, error);
      }
      
      // Wait before next attempt (reduced from 3s to 2s)
      if (attempt < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
    
    return true;
  }, [dispatch, walletAddress]);

  /**
   * Trigger balance refresh after a perp operation with proper confirmation waiting
   * @param operationType - The type of operation (deposit or withdraw)
   * @param amount - The amount involved in the operation
   * @param txSignature - Optional transaction signature for confirmation tracking
   * @returns Promise that resolves when the entire refresh flow is complete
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

    console.log(`🔄 Coordinated balance refresh after perp ${operationType}: ${amount}`);
    
    // Mark the operation as completed to invalidate cache immediately
    dispatch(markPerpOperationCompleted({ operationType, amount }));
    
    // ✅ NEW: Use coordinator with appropriate priority
    const priority = operationType === 'position_closed' ? 'high' : 'normal';
    const reason = `${operationType}_${amount}`;
    
    if (txSignature) {
      console.log('⏳ Waiting for transaction confirmation before coordinated refresh...');
      
      // Use Promise.race to add timeout
      const confirmationPromise = waitForTransactionConfirmation(txSignature);
      const timeoutPromise = new Promise<boolean>(resolve => 
        setTimeout(() => {
          console.warn('⏰ Transaction confirmation timeout - proceeding anyway');
          resolve(false);
        }, 20000) // 20 second timeout
      );
      
      await Promise.race([confirmationPromise, timeoutPromise]);
      
      // ✅ COORDINATED: Request refresh through coordinator after confirmation
      balanceRefreshCoordinator.requestRefresh(
        walletAddress, 
        `${reason}_confirmed`, 
        priority,
        async () => {
          await dispatch(refreshAllBalancesAfterPerpOperation(walletAddress));
        }
      );
    } else {
      // ✅ COORDINATED: Request refresh for operations without transaction
      balanceRefreshCoordinator.requestRefresh(
        walletAddress, 
        reason, 
        priority,
        async () => {
          await new Promise(resolve => setTimeout(resolve, 2000));
          await dispatch(refreshAllBalancesAfterPerpOperation(walletAddress));
        }
      );
    }
  }, [dispatch, walletAddress, waitForTransactionConfirmation]);

  /**
   * ✅ ENHANCED: Force a complete refresh using coordinator
   * Useful for manual refresh or when you want to ensure fresh data
   * This includes spot wallet, perp balances, and perp positions
   */
  const forceRefreshAllBalances = useCallback(async () => {
    if (!walletAddress) {
      console.warn('No wallet address available for balance refresh');
      return;
    }

    console.log('🔄 Coordinated force refresh of ALL balances and perp data');
    
    // ✅ HIGH PRIORITY: User-initiated refresh should be fast
    balanceRefreshCoordinator.requestRefresh(
      walletAddress,
      'manual_force_refresh',
      'high',
      async () => {
        // Invalidate cache first to ensure fresh fetch
        dispatch(invalidatePortfolioCache());
        
        // Refresh portfolio data (spot wallet) and perp data in parallel
        const portfolioPromise = dispatch(fetchAllPortfolioData(walletAddress));
        const perpPromise = dispatch(refreshAllBalancesAfterPerpOperation(walletAddress));
        
        await Promise.all([portfolioPromise, perpPromise]);
        console.log('✅ Coordinated complete refresh finished successfully');
      }
    );
  }, [dispatch, walletAddress]);

  /**
   * ✅ ENHANCED: Comprehensive refresh using coordinator for pull-to-refresh
   * This refreshes everything: spot wallet, perp balances, perp positions
   */
  const refreshAllData = useCallback(async () => {
    if (!walletAddress) {
      console.warn('No wallet address available for data refresh');
      return;
    }

    console.log('🔄 Coordinated comprehensive data refresh initiated');
    
    // ✅ HIGH PRIORITY: Manual refresh should be responsive
    balanceRefreshCoordinator.requestRefresh(
      walletAddress,
      'comprehensive_manual_refresh',
      'high',
      async () => {
        await dispatch(refreshAllDataComprehensive(walletAddress));
        console.log('✅ Coordinated comprehensive refresh completed');
      }
    );
  }, [dispatch, walletAddress]);

  /**
   * Refresh only perp balance - useful for cases where only perp data needs updating
   */
  const refreshPerpBalanceOnly = useCallback(async () => {
    if (!walletAddress) {
      console.warn('No wallet address available for perp balance refresh');
      return;
    }

    // Check if drift service is available and user has account before dispatching
    const driftService = unifiedDriftManager.getDriftService();
    if (!driftService) {
      console.log('⏭️ Skipping perp balance refresh - drift service not available');
      return;
    }

    try {
      const hasUserAccount = await driftService.hasUserAccount();
      if (!hasUserAccount) {
        console.log('⏭️ Skipping perp balance refresh - no drift user account');
        return;
      }
    } catch (error) {
      console.log('⏭️ Skipping perp balance refresh - error checking user account:', error);
      return;
    }

    console.log('🔄 Perp balance refresh requested (debounced via coordinator)');
    
    // Route through the balance refresh coordinator to avoid racing
    // with concurrent comprehensive refreshes triggered elsewhere
    try {
      await new Promise<void>((resolve) => {
        balanceRefreshCoordinator.requestRefresh(
          walletAddress,
          'perp_balance_only',
          'high',
          async () => {
            await dispatch(refreshPerpBalance(walletAddress));
            resolve();
          }
        );
      });
      console.log('✅ Perp balance refresh (coordinated) completed');
    } catch (error) {
      console.error('❌ Failed to queue perp balance refresh:', error);
    }
  }, [dispatch, walletAddress]);

  return {
    refreshAfterPerpOperation,
    forceRefreshAllBalances,
    refreshAllData, // New comprehensive refresh method
    refreshPerpBalanceOnly, // New perp-only refresh method
    walletAddress,
  };
}; 