import { useAppSelector } from './useReduxHooks';
import {
  selectWarmStartEligibility,
} from '@/shared/state/driftServicePersistent';

/**
 * Hook for checking if warm start is available
 */
export const useIsWarmStartAvailable = (walletAddress?: string): boolean => {
  const eligibility = useAppSelector(state => 
    walletAddress ? selectWarmStartEligibility(state, walletAddress) : null
  );
  
  return eligibility?.eligible ?? false;
};
