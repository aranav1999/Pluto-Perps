/**
 * ✅ Optimized Perps State Hook
 * Provides stable, memoized state values to prevent unnecessary re-renders
 * Replaces direct useAppSelector calls with optimized, stable selectors
 */

import { useMemo } from 'react';
import { useAppSelector } from './useReduxHooks';
import { usePerpsPositions } from '@/screens/perps/hooks/usePerpsPositions';
import { PollingState } from '@/shared/state/perpsPositions/pollingTypes';
import { 
  selectIsDriftServiceReady, 
  selectHasDriftUserAccount, 
  selectServerDriftAccountStatus, 
  selectShouldShowBalanceSection 
} from '@/shared/state/driftService/selectors';

interface OptimizedPerpsState {
  // Core state (stable)
  walletAddress: string | null;
  driftServiceReady: boolean;
  hasDriftUserAccount: boolean;
  isDriftInitializing: boolean;
  showBalanceSection: boolean;
  
  // Position state (optimized)
  positions: any[];
  realPositionCount: number;
  isLoadingPositions: boolean;
  pollingState: string;
  
  // Loading states (computed)
  showPerpsTabSkeleton: boolean;
  showPositionsLoadingShimmer: boolean;
  
  // Balance state (stable)
  spotBalance: number;
  perpBalance: number;
  balanceSectionLoading: boolean;
}

interface UseOptimizedPerpsStateProps {
  activeTab: 'holdings' | 'perps';
  spotBalance: number;
  perpBalance: number;
  balanceSectionLoading: boolean;
}

export const useOptimizedPerpsState = ({
  activeTab,
  spotBalance,
  perpBalance,
  balanceSectionLoading
}: UseOptimizedPerpsStateProps): OptimizedPerpsState => {
  
  // ✅ STABLE: Core wallet state (changes rarely)
  const walletAddress = useAppSelector(state => state.auth.address);
  
  // ✅ STABLE: Drift service states (changes only during initialization)
  const driftServiceReady = useAppSelector(selectIsDriftServiceReady);
  const hasDriftUserAccount = useAppSelector(selectHasDriftUserAccount);
  const isDriftInitializing = useAppSelector(state => state.portfolio.perpBalanceLoading);
  const showBalanceSection = useAppSelector(selectShouldShowBalanceSection);
  
  // ✅ OPTIMIZED: Position state with minimal re-render triggers
  const {
    positions,
    isLoadingPositions,
    realPositionCount,
    pollingState
  } = usePerpsPositions();

  // ✅ COMPUTED: Stable loading states
  const loadingStates = useMemo(() => {
    const showPerpsTabSkeleton = activeTab === 'perps' && isDriftInitializing;
    const showPositionsLoadingShimmer = activeTab === 'perps' && 
      driftServiceReady && 
      hasDriftUserAccount && 
      pollingState === PollingState.IDLE && 
      (!positions || positions.length === 0);

    return {
      showPerpsTabSkeleton,
      showPositionsLoadingShimmer
    };
  }, [activeTab, isDriftInitializing, driftServiceReady, hasDriftUserAccount, pollingState, positions?.length]);

  // ✅ MEMOIZED: Return stable state object
  return useMemo(() => ({
    // Core state
    walletAddress,
    driftServiceReady,
    hasDriftUserAccount,
    isDriftInitializing,
    showBalanceSection,
    
    // Position state
    positions,
    realPositionCount,
    isLoadingPositions,
    pollingState,
    
    // Loading states
    showPerpsTabSkeleton: loadingStates.showPerpsTabSkeleton,
    showPositionsLoadingShimmer: loadingStates.showPositionsLoadingShimmer,
    
    // Balance state (passed through)
    spotBalance,
    perpBalance,
    balanceSectionLoading
  }), [
    // ✅ MINIMAL DEPENDENCIES: Only include values that actually matter for re-renders
    walletAddress,
    driftServiceReady,
    hasDriftUserAccount,
    isDriftInitializing,
    showBalanceSection,
    positions?.length, // Only length, not full array
    realPositionCount,
    isLoadingPositions,
    pollingState,
    loadingStates.showPerpsTabSkeleton,
    loadingStates.showPositionsLoadingShimmer,
    spotBalance,
    perpBalance,
    balanceSectionLoading
  ]);
};
