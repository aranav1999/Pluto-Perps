/**
 * ✅ Unified Perps Coordinator Hook
 * Replaces multiple scattered useEffect hooks with a single coordinated initialization system
 * Prevents race conditions, duplicate API calls, and excessive re-renders
 */

import { useRef, useEffect, useCallback } from 'react';
import { useAppDispatch, useAppSelector } from './useReduxHooks';
import { fetchUserPositions } from '@/shared/state/perpsPositions';
import { balanceRefreshCoordinator } from '@/shared/utils/balanceRefreshCoordinator';
import { useBalanceRefresh } from './useBalanceRefresh';

interface InitializationState {
  hasInitialized: boolean;
  lastWallet: string | null;
  lastActiveTab: string | null;
  isInitializing: boolean;
  initializationTimestamp: number;
}

interface UsePerpsCoordinatorProps {
  walletAddress: string | null;
  activeTab: 'holdings' | 'perps';
  driftServiceReady: boolean;
  hasDriftUserAccount: boolean;
}

export const usePerpsCoordinator = ({
  walletAddress,
  activeTab,
  driftServiceReady,
  hasDriftUserAccount
}: UsePerpsCoordinatorProps) => {
  const dispatch = useAppDispatch();
  const { refreshAllData } = useBalanceRefresh();
  
  // ✅ STABLE: Persistent state across re-renders
  const initStateRef = useRef<InitializationState>({
    hasInitialized: false,
    lastWallet: null,
    lastActiveTab: null,
    isInitializing: false,
    initializationTimestamp: 0
  });

  // ✅ OPTIMIZED: Get portfolio initialization state
  const isPortfolioInitialized = useAppSelector((state) => state.portfolio.isInitialized);

  /**
   * ✅ UNIFIED: Single initialization function replacing multiple scattered effects
   */
  const initializePerpsData = useCallback(async (reason: string) => {
    const state = initStateRef.current;
    
    // Skip if already initializing
    if (state.isInitializing) {
      console.log(`⏭️ Perps initialization already in progress (${reason})`);
      return;
    }

    // Skip if recently initialized for same context
    const contextKey = `${walletAddress}_${activeTab}`;
    const sameContext = state.lastWallet === walletAddress && state.lastActiveTab === activeTab;
    const recentlyInitialized = sameContext && (Date.now() - state.initializationTimestamp) < 10000; // 10s cooldown

    if (state.hasInitialized && recentlyInitialized) {
      console.log(`⏭️ Perps already initialized recently for same context (${reason})`);
      return;
    }

    console.log(`🚀 Perps Coordinator: Initializing (${reason}) for ${contextKey}`);
    state.isInitializing = true;

    try {
      if (activeTab === 'perps' && walletAddress) {
        // ✅ COORDINATED: Use balance refresh coordinator for comprehensive refresh
        balanceRefreshCoordinator.requestRefresh(
          walletAddress,
          `perps_init_${reason}`,
          'high', // High priority for user-facing initialization
          async () => {
            await refreshAllData();
          }
        );

        // ✅ POSITIONS: Fetch positions if drift account exists
        if (driftServiceReady && hasDriftUserAccount) {
          console.log('📊 Fetching initial positions for perps tab');
          dispatch(fetchUserPositions({ 
            walletAddress, 
            forceRefresh: true, 
            source: 'coordinator_init' 
          }));
        }
      }

      // Update state
      state.hasInitialized = true;
      state.lastWallet = walletAddress;
      state.lastActiveTab = activeTab;
      state.initializationTimestamp = Date.now();

      console.log(`✅ Perps Coordinator: Initialization completed (${reason})`);
    } catch (error) {
      console.error(`❌ Perps Coordinator: Initialization failed (${reason})`, error);
    } finally {
      state.isInitializing = false;
    }
  }, [walletAddress, activeTab, driftServiceReady, hasDriftUserAccount, dispatch, refreshAllData]);

  /**
   * ✅ RESET: Reset initialization when wallet changes
   */
  const resetInitialization = useCallback(() => {
    const state = initStateRef.current;
    if (state.lastWallet !== walletAddress) {
      console.log('🔄 Perps Coordinator: Resetting for new wallet');
      state.hasInitialized = false;
      state.lastWallet = null;
      state.lastActiveTab = null;
      state.isInitializing = false;
      state.initializationTimestamp = 0;
    }
  }, [walletAddress]);

  // ✅ EFFECT 1: Reset when wallet changes
  useEffect(() => {
    resetInitialization();
  }, [resetInitialization]);

  // ✅ EFFECT 2: Initialize when perps tab becomes active
  useEffect(() => {
    if (activeTab === 'perps' && walletAddress && driftServiceReady) {
      initializePerpsData('tab_activation');
    }
  }, [activeTab, walletAddress, driftServiceReady, initializePerpsData]);

  // ✅ EFFECT 3: Initialize when portfolio becomes ready (but only once)
  useEffect(() => {
    if (walletAddress && !isPortfolioInitialized && driftServiceReady) {
      initializePerpsData('portfolio_ready');
    }
  }, [walletAddress, isPortfolioInitialized, driftServiceReady, initializePerpsData]);

  // ✅ EFFECT 4: Initialize when drift service becomes ready
  useEffect(() => {
    if (walletAddress && driftServiceReady && activeTab === 'perps') {
      initializePerpsData('drift_ready');
    }
  }, [walletAddress, driftServiceReady, activeTab, initializePerpsData]);

  // Return coordinator state for components to use
  return {
    isInitializing: initStateRef.current.isInitializing,
    hasInitialized: initStateRef.current.hasInitialized,
    initializeManually: (reason: string) => initializePerpsData(reason),
    resetInitialization
  };
};
