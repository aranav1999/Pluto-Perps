import { useState, useEffect, useRef, useCallback } from 'react';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { 
  selectIsDriftServiceReady,
  selectHasDriftUserAccount
} from '@/shared/state/driftService';
import { 
  selectHasUserAccountByWallet
} from '@/shared/state/perpsPositions';
import { setPerpBalance, setPerpBalanceLoading } from '@/shared/state/portfolio/reducer';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';

const checkCanCreateDriftUserAccount = (driftService: any): boolean => {
  if (!driftService) {
    console.warn('No drift service available');
    return false;
  }
  return true;
};

export const usePerpsBalances = () => {
  const dispatch = useAppDispatch();
  const { driftService, isInitializing } = useDrift();
  const { refreshAfterPerpOperation } = useBalanceRefresh();
  const walletAddress = useAppSelector((state) => state.auth.address);
  
  // Get state from Redux
  const perpBalance = useAppSelector((state) => state.portfolio.perpBalance) || 0;
  const perpBalanceLoading = useAppSelector((state) => state.portfolio.perpBalanceLoading ?? true);
  const hasPerpUserAccount = useAppSelector((state) => state.portfolio.hasPerpUserAccount ?? false);
  const freeCollateral = useAppSelector((state) => state.portfolio.freeCollateral) || 0;
  const portfolioState = useAppSelector((state) => state.portfolio);
  
  // Get drift service state from Redux using perpsPositions selectors
  const isDriftServiceReadyRedux = useAppSelector(selectIsDriftServiceReady);
  const hasDriftUserAccountRedux = useAppSelector((state) => 
    walletAddress ? selectHasUserAccountByWallet(state, walletAddress) : false
  );
  
  // Check drift service readiness directly from UnifiedDriftManager as fallback
  const isDriftServiceReadyDirect = unifiedDriftManager.isReady();
  
  // Use the more permissive check - either Redux or direct check
  const isDriftServiceReady = isDriftServiceReadyRedux || isDriftServiceReadyDirect;
  const hasDriftUserAccount = hasDriftUserAccountRedux || (driftService !== null);

  // Get drift service with robust fallback - this is the key fix
  const getActiveDriftService = useCallback(() => {
    // Always use unifiedDriftManager as the single source of truth
    const managerService = unifiedDriftManager.getDriftService();
    if (managerService) {
      return managerService;
    }
    
    // If manager doesn't have service, it means drift is not initialized
    console.warn('Drift service not available from unifiedDriftManager');
    return null;
  }, []);
  
  // State for wallet balances - simplified format
  const [walletBalances, setWalletBalances] = useState<{ sol: number; usdc: number }>({ sol: 0, usdc: 0 });
  
  // State for processing
  const [isProcessingDeposit, setIsProcessingDeposit] = useState(false);
  const [isProcessingWithdraw, setIsProcessingWithdraw] = useState(false);
  
  // Track if we've fetched initial balance
  const hasInitialFetch = useRef(false);
  
  // Refresh balance function
  const refreshBalance = useCallback(async () => {
    const activeDriftService = getActiveDriftService();
    if (!activeDriftService || !isDriftServiceReady) {
      console.log('⏭️ Skipping balance refresh - service not ready');
      return;
    }

    try {
      dispatch(setPerpBalanceLoading(true));

      // Check if user account exists with retry logic for network failures
      let userExists = false;
      try {
        userExists = await activeDriftService.hasUserAccountWithRetry();
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        if (errorMessage.includes('Network error')) {
          console.warn('⚠️ Network error during balance refresh, will retry later:', error);
          // Don't update state on network errors, keep existing state
          return;
        }
        // For non-network errors, treat as account doesn't exist
        console.warn('❌ Error checking user account:', error);
        userExists = false;
      }

      if (userExists) {
        const totalCollateralBN = await activeDriftService.getTotalCollateral();
        const freeCollateralBN = await activeDriftService.getFreeCollateral();
        
        const totalCollateralUsd = totalCollateralBN.toNumber() / 1e6;
        const freeCollateralUsd = freeCollateralBN.toNumber() / 1e6;

        // Update Redux state with both balance and freeCollateral
        dispatch(setPerpBalance({ 
          balance: totalCollateralUsd, 
          hasUserAccount: true,
          freeCollateral: freeCollateralUsd 
        }));
        
        console.log('✅ Balance refreshed:', { totalCollateralUsd, freeCollateralUsd });
      } else {
        // Update Redux state for no account
        dispatch(setPerpBalance({ 
          balance: 0, 
          hasUserAccount: false,
          freeCollateral: 0 
        }));
        console.log('⚠️ No user account found');
      }
    } catch (error) {
      console.error('❌ Error refreshing drift balance:', error);
      // Update Redux state to reset balance and freeCollateral on error
      dispatch(setPerpBalance({ 
        balance: 0, 
        hasUserAccount: false,
        freeCollateral: 0 
      }));
    } finally {
      dispatch(setPerpBalanceLoading(false));
    }
  }, [getActiveDriftService, isDriftServiceReady, dispatch]);
  
  // Initial fetch when drift service becomes ready
  useEffect(() => {
    if (!isDriftServiceReady || !walletAddress) {
      hasInitialFetch.current = false;
      return;
    }
    
    if (!hasInitialFetch.current) {
      console.log('🚀 Initial perp balance fetch');
      hasInitialFetch.current = true;
      refreshBalance();
    }
  }, [isDriftServiceReady, walletAddress, refreshBalance]);
  
  // Reset when wallet changes
  useEffect(() => {
    hasInitialFetch.current = false;
  }, [walletAddress]);
  
  // Simplified wallet balances (placeholder)
  useEffect(() => {
    setWalletBalances({ sol: 0.05, usdc: 100 }); // Placeholder values
  }, []);
  
  // Handle deposit
  const handleDeposit = useCallback(async (amount: number): Promise<boolean> => {
    console.log('🚀 handleDeposit called with amount:', amount);
    
    // Get the single drift service instance
    const effectiveDriftService = getActiveDriftService();
    
    if (!effectiveDriftService || amount <= 0) {
      console.error('❌ No drift service available or invalid amount');
      throw new Error('Trading service not available. Please try again.');
    }

    // Final readiness validation using unifiedDriftManager
    const managerStatus = unifiedDriftManager.getStatus();
    if (!managerStatus.isReady) {
      console.error('❌ UnifiedDriftManager not ready:', managerStatus);
      throw new Error('Trading service initializing. Please wait.');
    }

    console.log('🔄 Setting isProcessingDeposit to true');
    setIsProcessingDeposit(true);
    
    try {
      if (!checkCanCreateDriftUserAccount(effectiveDriftService)) {
        throw new Error('Drift service not available');
      }

      if (!hasPerpUserAccount) {
        console.log('🔧 No drift user account, creating one...');
        const initResult = await effectiveDriftService.initializeUserAccount();
        if (initResult?.userAccountTxSig) {
          console.log('✅ User account created:', initResult.userAccountTxSig);
        }
        if (initResult?.swiftAccountPublicKey) {
          console.log('📝 Swift account public key:', initResult.swiftAccountPublicKey?.toBase58());
        }
      }

      console.log('💰 Initiating deposit transaction...');
      // Deposit USDC (spotMarketIndex 0 for USDC)
      const txSig = await effectiveDriftService.deposit(amount, 0, false);
      console.log('✅ Deposit transaction successful:', txSig);
      
      // Start balance refresh in background - don't wait for it
      console.log('🔄 Starting background balance refresh...');
      refreshAfterPerpOperation('deposit', amount, txSig).catch(error => {
        console.warn('⚠️ Background balance refresh failed:', error);
        // Don't throw - this shouldn't affect the UI success state
      });
      
      console.log('🎉 handleDeposit completing successfully - returning true');
      return true; // Return success immediately after transaction
    } catch (error) {
      console.error('❌ Error in handleDeposit:', error);
      console.log('🔍 Error details:', {
        errorType: typeof error,
        errorConstructor: error?.constructor?.name,
        errorMessage: error instanceof Error ? error.message : String(error)
      });
      
      // Re-throw the original error to preserve simulation details for parsing
      throw error;
    } finally {
      console.log('🔄 Setting isProcessingDeposit to false');
      setIsProcessingDeposit(false);
    }
  }, [getActiveDriftService, hasPerpUserAccount, refreshAfterPerpOperation]);
  
  // Handle withdraw
  const handleWithdraw = useCallback(async (amount: number): Promise<boolean> => {
    console.log('🚀 handleWithdraw called with amount:', amount);
    
    // Get the single drift service instance
    const effectiveDriftService = getActiveDriftService();
    
    if (!effectiveDriftService || amount <= 0) {
      console.error('❌ No drift service available or invalid amount');
      throw new Error('Trading service not available. Please try again.');
    }

    if (amount > perpBalance) {
      throw new Error('Insufficient balance');
    }

    // Final readiness validation using unifiedDriftManager
    const managerStatus = unifiedDriftManager.getStatus();
    if (!managerStatus.isReady) {
      console.error('❌ UnifiedDriftManager not ready:', managerStatus);
      throw new Error('Trading service initializing. Please wait.');
    }

    console.log('🔄 Setting isProcessingWithdraw to true');
    setIsProcessingWithdraw(true);
    
    try {
      console.log('💸 Initiating withdrawal transaction...');
      // Withdraw USDC (spotMarketIndex 0 for USDC)
      const txSig = await effectiveDriftService.withdraw(amount, 0, false);
      console.log('✅ Withdrawal transaction successful:', txSig);
      
      // Start balance refresh in background - don't wait for it
      console.log('🔄 Starting background balance refresh...');
      refreshAfterPerpOperation('withdraw', amount, txSig).catch(error => {
        console.warn('⚠️ Background balance refresh failed:', error);
        // Don't throw - this shouldn't affect the UI success state
      });
      
      console.log('🎉 handleWithdraw completing successfully - returning true');
      return true; // Return success immediately after transaction
    } catch (error) {
      console.error('❌ Error in handleWithdraw:', error);
      console.log('🔍 Error details:', {
        errorType: typeof error,
        errorConstructor: error?.constructor?.name,
        errorMessage: error instanceof Error ? error.message : String(error)
      });
      
      // Re-throw the original error to preserve simulation details for parsing
      throw error;
    } finally {
      console.log('🔄 Setting isProcessingWithdraw to false');
      setIsProcessingWithdraw(false);
    }
  }, [getActiveDriftService, perpBalance, refreshAfterPerpOperation]);
  
  return {
    perpBalance,
    perpBalanceLoading,
    hasPerpUserAccount,
    totalPortfolioValue: portfolioState.totalPortfolioValue || 0,
    refreshBalance,
    // Additional balance data from Redux state
    freeCollateral: freeCollateral,
    marginRequirement: 0, // These can be added to Redux state later if needed
    unrealizedPnl: 0,
    unrealizedFundingPnl: 0,
    // Processing states
    isProcessingDeposit,
    isProcessingWithdraw,
    // Actions
    handleDeposit,
    handleWithdraw,
    // Wallet balances
    walletBalances
  };
}; 