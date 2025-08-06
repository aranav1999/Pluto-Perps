/**
 * Unified Balance Hook
 * 
 * Single hook for all balance operations with coordination and consistency.
 * Replaces individual balance hooks with a unified, coordinated approach.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { useAppDispatch, useAppSelector } from './useReduxHooks';
import { balanceCoordinator } from '@/shared/services/balanceCoordinator';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { useAnalytics } from '@/shared/services/analyticsService';
import { 
  selectIsDriftServiceReady,
  selectHasUserAccountByWallet 
} from '@/shared/state/perpsPositions';

interface UnifiedBalanceState {
  // Balance data
  spotBalance: number;
  perpBalance: number;
  freeCollateral: number;
  totalPortfolioValue: number;
  
  // Account status
  hasPerpUserAccount: boolean;
  isDriftServiceReady: boolean;
  
  // Loading states
  isLoading: boolean;
  isManualLoading: boolean;
  isRefreshing: boolean;
  
  // Individual token balances
  solBalance: number;
  usdcBalance: number;
  sendBalance: number;
  
  // Prices
  solPrice: number;
  usdcPrice: number;
  sendPrice: number;
  
  // Last update info
  lastUpdated: number | null;
  source: string | null;
}

interface BalanceOperationOptions {
  priority?: 'high' | 'normal' | 'low';
  skipCache?: boolean;
  expectedChange?: {
    spotDelta?: number;
    perpDelta?: number;
    operation: string;
  };
}

export const useUnifiedBalances = () => {
  const dispatch = useAppDispatch();
  const { signTransaction } = useWallet();
  const analytics = useAnalytics();
  const walletAddress = useAppSelector((state) => state.auth.address);
  
  // Redux state selectors - single source of truth
  const portfolioState = useAppSelector((state) => state.portfolio);
  const perpsState = useAppSelector((state) => state.perpsPositions);
  const driftState = useAppSelector((state) => state.driftService);
  
  // Service readiness
  const isDriftServiceReady = useAppSelector(selectIsDriftServiceReady);
  const hasPerpUserAccount = useAppSelector((state) => 
    walletAddress ? selectHasUserAccountByWallet(state, walletAddress) : false
  );
  
  // Local state for coordination
  const [lastRefreshResult, setLastRefreshResult] = useState<{
    success: boolean;
    timestamp: number;
    source: string;
  } | null>(null);
  
  const refreshCallbackRef = useRef<(() => void) | null>(null);
  
  // Initialize refresh callback
  useEffect(() => {
    if (!walletAddress) return;
    
    refreshCallbackRef.current = balanceCoordinator.onRefresh((result) => {
      setLastRefreshResult({
        success: result.success,
        timestamp: result.timestamp,
        source: result.source
      });
    });
    
    return () => {
      if (refreshCallbackRef.current) {
        refreshCallbackRef.current();
        refreshCallbackRef.current = null;
      }
    };
  }, [walletAddress]);
  
  // Cleanup on wallet change
  useEffect(() => {
    return () => {
      if (walletAddress) {
        balanceCoordinator.clearWalletData(walletAddress);
      }
    };
  }, [walletAddress]);

  // Calculate derived balances
  const spotBalance = portfolioState.totalPortfolioValue - portfolioState.perpBalance;
  const totalPortfolioValue = portfolioState.totalPortfolioValue;
  
  // Extract individual token balances
  const birdeyeTokens = portfolioState.birdeyeData.tokens || [];
  const usdcToken = birdeyeTokens.find(token => 
    token.symbol === 'USDC' || token.address === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
  );
  const sendToken = birdeyeTokens.find(token => 
    token.symbol === 'SEND' || token.address === 'SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa'
  );

  /**
   * Unified refresh function with coordination
   */
  const refreshBalances = useCallback(async (
    source: 'deposit' | 'withdraw' | 'swap' | 'manual' | 'transaction' | 'background' = 'manual',
    options: BalanceOperationOptions = {}
  ) => {
    if (!walletAddress) {
      throw new Error('No wallet connected');
    }

    console.log(`🔄 Initiating unified balance refresh: ${source}`);
    
    try {
      const result = await balanceCoordinator.refreshBalances(walletAddress, {
        source,
        forceRefresh: options.skipCache,
        priority: options.priority || 'normal',
        expectedChange: options.expectedChange
      });

      if (result.success) {
        console.log(`✅ Unified balance refresh completed: ${source}`);
      } else {
        console.error(`❌ Unified balance refresh failed: ${source}`, result.error);
      }

      return result;
    } catch (error) {
      console.error(`❌ Error in unified balance refresh: ${source}`, error);
      throw error;
    }
  }, [walletAddress]);

  /**
   * Refresh balances after a transaction with signature tracking (simplified)
   */
  const refreshAfterTransaction = useCallback(async (
    operation: 'deposit' | 'withdraw' | 'swap',
    amount: number,
    txSignature?: string,
    expectedChange?: BalanceOperationOptions['expectedChange']
  ) => {
    if (!walletAddress) {
      throw new Error('No wallet connected');
    }

    console.log(`🔄 Post-transaction balance refresh: ${operation} ${amount}`);
    
    try {
      // ✅ SIMPLIFIED: Use normal priority and don't force refresh to prevent loops
      const result = await balanceCoordinator.refreshBalances(walletAddress, {
        source: operation,
        priority: 'normal', // ✅ Reduced from 'high'
        forceRefresh: false, // ✅ Don't force to respect caching
        transactionSignature: txSignature,
        expectedChange: expectedChange || {
          operation: `${operation} ${amount}`,
          ...(operation === 'deposit' && { perpDelta: amount }),
          ...(operation === 'withdraw' && { perpDelta: -amount }),
          ...(operation === 'swap' && { spotDelta: 0 })
        }
      });

      return result;
    } catch (error) {
      console.error(`❌ Error in refreshAfterTransaction: ${operation}`, error);
      throw error;
    }
  }, [walletAddress]);

  /**
   * Manual refresh with user feedback
   * ✅ CRITICAL FIX: Force fresh data for manual refresh
   */
  const manualRefresh = useCallback(async () => {
    return refreshBalances('manual', { 
      priority: 'high', 
      skipCache: true, 
      forceRefresh: true // ✅ CRITICAL: Always force fresh data for manual refresh
    });
  }, [refreshBalances]);

  /**
   * Background refresh (low priority)
   */
  const backgroundRefresh = useCallback(async () => {
    return refreshBalances('background', { priority: 'low' });
  }, [refreshBalances]);

  // Unified balance state
  const unifiedState: UnifiedBalanceState = {
    // Balance data
    spotBalance,
    perpBalance: portfolioState.perpBalance,
    freeCollateral: portfolioState.freeCollateral,
    totalPortfolioValue,
    
    // Account status
    hasPerpUserAccount,
    isDriftServiceReady,
    
    // Loading states
    isLoading: portfolioState.perpBalanceLoading || portfolioState.heliusLoading || portfolioState.birdeyeLoading,
    isManualLoading: perpsState.manualLoading[walletAddress] || false,
    isRefreshing: balanceCoordinator.isRefreshing(walletAddress),
    
    // Individual token balances
    solBalance: portfolioState.solBalance,
    usdcBalance: parseFloat(usdcToken?.balance || '0'),
    sendBalance: parseFloat(sendToken?.balance || '0'),
    
    // Prices
    solPrice: portfolioState.solPrice,
    usdcPrice: usdcToken?.priceInUSD || 1,
    sendPrice: sendToken?.priceInUSD || 0,
    
    // Last update info
    lastUpdated: lastRefreshResult?.timestamp || portfolioState.lastUpdated,
    source: lastRefreshResult?.source || null
  };

  return {
    // State
    ...unifiedState,
    
    // Actions
    refreshBalances,
    refreshAfterTransaction,
    manualRefresh,
    backgroundRefresh,
    
    // Utilities
    isDataStale: (maxAgeMs: number = 60000) => {
      if (!unifiedState.lastUpdated) return true;
      return Date.now() - unifiedState.lastUpdated > maxAgeMs;
    },
    
    // Legacy compatibility
    refreshAfterPerpOperation: refreshAfterTransaction,
    forceRefreshAllBalances: manualRefresh,
    refreshAllData: manualRefresh
  };
};