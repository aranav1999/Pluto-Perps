import { useState, useEffect, useRef, useCallback } from 'react';
import { Alert } from 'react-native';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { 
  selectIsDriftServiceReady,
  selectHasDriftUserAccount
} from '@/shared/state/driftService';
import { setPerpBalance, setPerpBalanceLoading } from '@/shared/state/portfolio/reducer';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';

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
  const isDriftServiceReady = useAppSelector(selectIsDriftServiceReady);
  const hasDriftUserAccount = useAppSelector(selectHasDriftUserAccount);
  
  // State for wallet balances - simplified format
  const [walletBalances, setWalletBalances] = useState<{ sol: number; usdc: number }>({ sol: 0, usdc: 0 });
  
  // State for processing
  const [isProcessingDeposit, setIsProcessingDeposit] = useState(false);
  const [isProcessingWithdraw, setIsProcessingWithdraw] = useState(false);
  
  // Track if we've fetched initial balance
  const hasInitialFetch = useRef(false);
  
  // Refresh balance function
  const refreshBalance = useCallback(async () => {
    if (!driftService || isInitializing || !isDriftServiceReady) {
      console.log('⏭️ Skipping balance refresh - service not ready');
      return;
    }

    try {
      dispatch(setPerpBalanceLoading(true));

      // Check if user account exists with retry logic for network failures
      let userExists = false;
      try {
        userExists = await driftService.hasUserAccountWithRetry();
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
        const totalCollateralBN = await driftService.getTotalCollateral();
        const freeCollateralBN = await driftService.getFreeCollateral();
        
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
  }, [driftService, isInitializing, isDriftServiceReady, dispatch]);
  
  // Initial fetch when drift service becomes ready
  useEffect(() => {
    if (!isDriftServiceReady || !walletAddress) {
      hasInitialFetch.current = false;
      return;
    }
    
    if (!hasInitialFetch.current && driftService) {
      console.log('🚀 Initial perp balance fetch');
      hasInitialFetch.current = true;
      refreshBalance();
    }
  }, [isDriftServiceReady, walletAddress, driftService, refreshBalance]);
  
  // Reset when wallet changes
  useEffect(() => {
    hasInitialFetch.current = false;
  }, [walletAddress]);
  
  // Simplified wallet balances (placeholder)
  useEffect(() => {
    setWalletBalances({ sol: 0.05, usdc: 100 }); // Placeholder values
  }, []);
  
  // Handle deposit
  const handleDeposit = useCallback(async (amount: number) => {
    if (!driftService || amount <= 0) return;

    setIsProcessingDeposit(true);
    
    try {
      if (!checkCanCreateDriftUserAccount(driftService)) {
        Alert.alert('Error', 'Drift service not available');
        return;
      }

      if (!hasPerpUserAccount) {
        console.log('No drift user account, creating one...');
        const initResult = await driftService.initializeUserAccount();
        if (initResult?.userAccountTxSig) {
          console.log('User account created:', initResult.userAccountTxSig);
        }
        if (initResult?.swiftAccountPublicKey) {
          console.log('Swift account public key:', initResult.swiftAccountPublicKey?.toBase58());
        }
      }

      // Deposit USDC (spotMarketIndex 0 for USDC)
      const txSig = await driftService.deposit(amount, 0, false);
      console.log('Deposit successful:', txSig);
      
      Alert.alert('Success', 'Deposit successful!');
      await refreshAfterPerpOperation('deposit', amount, txSig);
      await refreshBalance();
    } catch (error: any) {
      console.error('Error depositing:', error);
      Alert.alert('Error', error.message || 'Failed to deposit');
    } finally {
      setIsProcessingDeposit(false);
    }
  }, [driftService, hasPerpUserAccount, refreshAfterPerpOperation, refreshBalance]);
  
  // Handle withdraw
  const handleWithdraw = useCallback(async (amount: number) => {
    if (!driftService || amount <= 0) return;

    if (amount > perpBalance) {
      Alert.alert('Error', 'Insufficient balance');
      return;
    }

    setIsProcessingWithdraw(true);
    
    try {
      // Withdraw USDC (spotMarketIndex 0 for USDC)
      const txSig = await driftService.withdraw(amount, 0, false);
      console.log('Withdrawal successful:', txSig);
      
      Alert.alert('Success', 'Withdrawal successful!');
      await refreshAfterPerpOperation('withdraw', amount, txSig);
      await refreshBalance();
    } catch (error: any) {
      console.error('Error withdrawing:', error);
      Alert.alert('Error', error.message || 'Failed to withdraw');
    } finally {
      setIsProcessingWithdraw(false);
    }
  }, [driftService, perpBalance, refreshAfterPerpOperation, refreshBalance]);
  
  // Debug logging (can be removed later)
  console.log('🔍 usePerpsBalances:', {
    perpBalance,
    freeCollateral,
    perpBalanceLoading,
    hasPerpUserAccount
  });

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