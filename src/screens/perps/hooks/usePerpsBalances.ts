import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { setPerpBalance, setPerpBalanceLoading } from '@/shared/state/portfolio/reducer';
import { calculateTokenBalances } from '../utils/perpsUtils';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';
import { driftBalanceCache } from '@/shared/services/driftBalanceCache';
import { earlyDriftInitializer } from '@/shared/services/earlyDriftInitializer';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';

export const usePerpsBalances = () => {
  const dispatch = useAppDispatch();
  const { driftService, isInitializing } = useDrift();
  const { refreshAfterPerpOperation } = useBalanceRefresh();
  const walletAddress = useAppSelector((state) => state.auth.address);
  
  // Get portfolio data from Redux state including perp balance
  const portfolioState = useAppSelector((state) => state.portfolio);
  const { 
    birdeyeData, 
    solBalance, 
    solPrice, 
    perpBalance, 
    hasPerpUserAccount, 
    perpBalanceLoading 
  } = portfolioState;

  // Check for prefetched data immediately to set initial loading state
  const prefetchedData = dataPrefetchService.getPrefetchedData();
  const hasInitialData = prefetchedData.isReady && 
    prefetchedData.driftBalance !== undefined && 
    prefetchedData.hasUserAccount !== undefined;

  // Use Redux state as primary source, fallback to prefetched data, then defaults
  const [balance, setBalance] = useState<number>(
    perpBalance !== undefined ? perpBalance : 
    hasInitialData ? prefetchedData.driftBalance! : 0
  );
  const [hasUserAccount, setHasUserAccount] = useState(
    hasPerpUserAccount !== undefined ? hasPerpUserAccount : 
    hasInitialData ? prefetchedData.hasUserAccount! : false
  );
  const [isLoadingBalance, setIsLoadingBalance] = useState(
    perpBalanceLoading !== undefined ? perpBalanceLoading : !hasInitialData
  );
  
  // Add freeCollateral state - exactly like in HomeScreen.tsx
  const [freeCollateral, setFreeCollateral] = useState<number>(0);
  
  const [isProcessingDeposit, setIsProcessingDeposit] = useState(false);
  const [isProcessingWithdraw, setIsProcessingWithdraw] = useState(false);
  const [walletBalances, setWalletBalances] = useState<Record<string, { balance: string, usdValue: number }>>({});

  // Update local state when Redux state changes
  useEffect(() => {
    if (perpBalance !== undefined) {
      setBalance(perpBalance);
      console.log('✅ Updated balance from Redux state:', perpBalance);
    }
  }, [perpBalance]);

  useEffect(() => {
    if (hasPerpUserAccount !== undefined) {
      setHasUserAccount(hasPerpUserAccount);
      console.log('✅ Updated hasUserAccount from Redux state:', hasPerpUserAccount);
    }
  }, [hasPerpUserAccount]);

  useEffect(() => {
    if (perpBalanceLoading !== undefined) {
      setIsLoadingBalance(perpBalanceLoading);
      console.log('✅ Updated isLoadingBalance from Redux state:', perpBalanceLoading);
    }
  }, [perpBalanceLoading]);

  // Set initial Redux state if we have prefetched data but Redux is empty
  useEffect(() => {
    if (hasInitialData && perpBalance === undefined) {
      console.log('✅ Setting initial Redux state from prefetched data:', prefetchedData.driftBalance);
      dispatch(setPerpBalance({ 
        balance: prefetchedData.driftBalance!, 
        hasUserAccount: prefetchedData.hasUserAccount! 
      }));
      dispatch(setPerpBalanceLoading(false));
    }
  }, [hasInitialData, perpBalance, dispatch]);

  // Calculate wallet balances
  const getTokenBalances = useCallback(() => {
    const balances = calculateTokenBalances(birdeyeData, solBalance, solPrice);
    setWalletBalances(balances);
  }, [birdeyeData, solBalance, solPrice]);

  // Update wallet balances when portfolio data changes
  useEffect(() => {
    getTokenBalances();
  }, [getTokenBalances]);

  // Refresh drift balance
  const refreshDriftBalance = useCallback(async () => {
    if (!driftService || isInitializing) return;

    try {
      setIsLoadingBalance(true);
      dispatch(setPerpBalanceLoading(true));

      // Check if user account exists
      const userExists = await driftService.hasUserAccount();
      setHasUserAccount(userExists);

      if (userExists) {
        // Get financial data from drift - exactly like in HomeScreen.tsx
        const [
          totalCollateral,
          freeCollateralBN,
        ] = await Promise.all([
          driftService.getTotalCollateral(),
          driftService.getFreeCollateral(),
        ]);

        // Convert from BN to number (assuming USDC with 6 decimals) - exactly like in HomeScreen.tsx
        const totalCollateralUsd = totalCollateral.toNumber() / 1e6;
        const freeCollateralUsd = freeCollateralBN.toNumber() / 1e6;

        setBalance(totalCollateralUsd);
        setFreeCollateral(freeCollateralUsd);

        // Update Redux state
        dispatch(setPerpBalance({ balance: totalCollateralUsd, hasUserAccount: true }));
      } else {
        setBalance(0);
        setFreeCollateral(0);
        dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
      }
    } catch (error) {
      console.error('Error refreshing drift balance:', error);
      setBalance(0);
      setFreeCollateral(0);
      dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
    } finally {
      setIsLoadingBalance(false);
      dispatch(setPerpBalanceLoading(false));
    }
  }, [driftService, isInitializing, dispatch]);

  // Helper function to load data from any drift service - exactly like HomeScreen.tsx
  const loadFreshDriftDataFromService = useCallback(async (service: any) => {
    try {
      dispatch(setPerpBalanceLoading(true));
      setIsLoadingBalance(true);

      const userExists = await service.hasUserAccount();

      if (userExists) {
        const [
          totalCollateral,
          freeCollateralBN,
        ] = await Promise.all([
          service.getTotalCollateral(),
          service.getFreeCollateral(),
        ]);

        const totalCollateralUsd = totalCollateral.toNumber() / 1e6;
        const freeCollateralUsd = freeCollateralBN.toNumber() / 1e6;

        dispatch(setPerpBalance({ balance: totalCollateralUsd, hasUserAccount: true }));
        setBalance(totalCollateralUsd);
        setFreeCollateral(freeCollateralUsd);
        setHasUserAccount(true);
      } else {
        dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
        setBalance(0);
        setFreeCollateral(0);
        setHasUserAccount(false);
      }
    } catch (error) {
      console.error('Error loading drift data from service:', error);
      dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
      setBalance(0);
      setFreeCollateral(0);
      setHasUserAccount(false);
    } finally {
      dispatch(setPerpBalanceLoading(false));
      setIsLoadingBalance(false);
    }
  }, [dispatch]);

  // Load drift balance on init - prioritize cached data EXACTLY like HomeScreen.tsx
  useEffect(() => {
    const loadDriftData = async () => {
      // ⚡ PRIORITY 0: Check for cached balances first for instant display - EXACTLY like HomeScreen.tsx
      if (walletAddress && (perpBalance === undefined || perpBalanceLoading)) {
        try {
          // Load cached perp balance
          const cachedBalance = await driftBalanceCache.getCachedBalance(walletAddress);
          
          if (cachedBalance) {
            // Show cached data immediately
            dispatch(setPerpBalance({
              balance: cachedBalance.balance,
              hasUserAccount: cachedBalance.hasUserAccount
            }));
            setBalance(cachedBalance.balance);
            setFreeCollateral(cachedBalance.freeCollateral); // Use cached freeCollateral
            setHasUserAccount(cachedBalance.hasUserAccount);
            setIsLoadingBalance(false);

            // Continue to load fresh data in background without showing loading
            // The fresh data will update when ready
          } else {
            // Check if there's any cached data (even expired) for debugging
            const lastKnownBalance = await driftBalanceCache.getLastKnownBalance(walletAddress);
            if (lastKnownBalance) {
              // Use expired data temporarily while loading fresh data
              setFreeCollateral(lastKnownBalance.freeCollateral);
              setBalance(lastKnownBalance.balance);
              setHasUserAccount(lastKnownBalance.hasUserAccount);
            }
          }
        } catch (error) {
          console.warn('⚠️ PerpsScreen: Error loading cached balance:', error);
        }
      }

      // PRIORITY 1: If Redux already has the perp balance from early initialization, use it
      if (perpBalance !== undefined && hasPerpUserAccount !== undefined && !perpBalanceLoading) {
        // Get additional balance data from early initializer if available
        const additionalData = earlyDriftInitializer.getAdditionalBalanceData();
        
        if (additionalData) {
          setFreeCollateral(additionalData.freeCollateral || 0);
        } else {
          setFreeCollateral(0);
        }

        setHasUserAccount(hasPerpUserAccount);
        setIsLoadingBalance(false);
        return;
      }

      // PRIORITY 2: Check for early initialized drift service
      if (earlyDriftInitializer.isDriftServiceReady()) {
        const additionalData = earlyDriftInitializer.getAdditionalBalanceData();

        if (additionalData) {
          setFreeCollateral(additionalData.freeCollateral || 0);
          setHasUserAccount(perpBalance > 0 || hasPerpUserAccount);
          setIsLoadingBalance(false);
          return;
        } else {
          // Service is ready but balance not loaded yet, load it
          try {
            const earlyDriftService = await earlyDriftInitializer.getDriftService();
            if (earlyDriftService) {
              await loadFreshDriftDataFromService(earlyDriftService);
              return;
            }
          } catch (error) {
            console.warn('⚠️ PerpsScreen: Error getting early drift service for balance load:', error);
          }
        }
      }

      // PRIORITY 3: Check if early initialization is in progress
      if (earlyDriftInitializer.isCurrentlyInitializing()) {
        setIsLoadingBalance(true);

        // Wait for early initialization to complete
        try {
          const earlyDriftService = await earlyDriftInitializer.getDriftService();
          if (earlyDriftService) {
            const additionalData = earlyDriftInitializer.getAdditionalBalanceData();

            if (additionalData) {
              setFreeCollateral(additionalData.freeCollateral || 0);
              setHasUserAccount(perpBalance > 0 || hasPerpUserAccount);
              setIsLoadingBalance(false);
            } else {
              await loadFreshDriftDataFromService(earlyDriftService);
            }
            return;
          }
        } catch (error) {
          console.warn('⚠️ PerpsScreen: Error waiting for early drift initialization:', error);
        }
      }

      // PRIORITY 4: Check for prefetched data as fallback
      const prefetchedData = dataPrefetchService.getPrefetchedData();
      if (prefetchedData.isReady && prefetchedData.driftBalance !== undefined && prefetchedData.hasUserAccount !== undefined) {
        dispatch(setPerpBalance({
          balance: prefetchedData.driftBalance,
          hasUserAccount: prefetchedData.hasUserAccount
        }));
        dispatch(setPerpBalanceLoading(false));

        setBalance(prefetchedData.driftBalance);
        setFreeCollateral(prefetchedData.driftBalance); // Use balance as fallback for freeCollateral
        setHasUserAccount(prefetchedData.hasUserAccount);
        setIsLoadingBalance(false);
        return;
      }

      // PRIORITY 5: Fallback to regular drift service
      if (isInitializing) {
        dispatch(setPerpBalanceLoading(true));
        setIsLoadingBalance(true);
        return;
      }

      if (!driftService) {
        dispatch(setPerpBalanceLoading(false));
        dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
        setBalance(0);
        setFreeCollateral(0);
        setHasUserAccount(false);
        setIsLoadingBalance(false);
        return;
      }

      await refreshDriftBalance();
    };

    loadDriftData();
  }, [driftService, isInitializing, dispatch, refreshDriftBalance, perpBalance, hasPerpUserAccount, perpBalanceLoading, walletAddress, loadFreshDriftDataFromService]);

  // Deposit handler
  const handleDriftDeposit = useCallback(async (depositAmount: string) => {
    if (!driftService) {
      Alert.alert('Error', 'Drift service not initialized');
      return;
    }

    const amount = parseFloat(depositAmount);
    if (amount < 10) {
      Alert.alert('Error', 'Minimum deposit amount is $10');
      return;
    }

    setIsProcessingDeposit(true);

    try {
      // Check if user account exists, if not, initialize it
      const userExists = await driftService.hasUserAccount();
      if (!userExists) {
        console.log('Initializing drift user account and Swift account...');
        const initResult = await driftService.initializeUserAccount();
        console.log('User account initialized:', initResult.userAccountTxSig);
        if (initResult.swiftAccountTxSig) {
          console.log('Swift account initialized:', initResult.swiftAccountTxSig);
          console.log('Swift account public key:', initResult.swiftAccountPublicKey?.toBase58());
        }
        setHasUserAccount(true);

        // Wait for the account to be confirmed and available
        console.log('Waiting for account to be available...');
        let accountReady = false;
        for (let i = 0; i < 10; i++) {
          await new Promise(resolve => setTimeout(resolve, 1000));
          try {
            const stillExists = await driftService.hasUserAccount();
            if (stillExists) {
              accountReady = true;
              break;
            }
          } catch (error) {
            console.log(`Account check attempt ${i + 1} failed:`, error);
          }
        }

        if (!accountReady) {
          throw new Error('Account initialization timed out');
        }
      }

      // Perform the deposit (USDC is spot market index 0)
      const txSignature = await driftService.deposit(amount, 0);
      console.log('Deposit successful:', txSignature);

      // Refresh balance after deposit with transaction signature
      refreshAfterPerpOperation('deposit', amount, txSignature);

      Alert.alert('Success', `Deposited $${amount.toFixed(2)} successfully`);
    } catch (error: any) {
      console.error('Deposit error:', error);
      Alert.alert('Deposit Failed', error.message || 'An error occurred during deposit');
    } finally {
      setIsProcessingDeposit(false);
    }
  }, [driftService, refreshAfterPerpOperation]);

  // Withdraw handler
  const handleWithdraw = useCallback(async (withdrawAmount: string) => {
    if (!driftService) {
      Alert.alert('Error', 'Drift service not initialized');
      return;
    }

    const amount = parseFloat(withdrawAmount);
    if (amount <= 0) {
      Alert.alert('Error', 'Withdraw amount must be greater than 0');
      return;
    }

    if (amount > balance) {
      Alert.alert('Error', 'Insufficient balance');
      return;
    }

    setIsProcessingWithdraw(true);

    try {
      // Perform the withdrawal (USDC is spot market index 0)
      const txSignature = await driftService.withdraw(amount, 0);
      console.log('Withdrawal successful:', txSignature);

      // Refresh balance after withdrawal with transaction signature
      refreshAfterPerpOperation('withdraw', amount, txSignature);

      Alert.alert('Success', `Withdrew $${amount.toFixed(2)} successfully`);
    } catch (error: any) {
      console.error('Withdrawal error:', error);
      Alert.alert('Withdrawal Failed', error.message || 'An error occurred during withdrawal');
    } finally {
      setIsProcessingWithdraw(false);
    }
  }, [driftService, balance, refreshAfterPerpOperation]);

  // Remove manual refresh function since the issue is fixed
  // const forceRefreshBalance = useCallback(async () => { ... }, []);

  return {
    balance,
    hasUserAccount,
    isLoadingBalance,
    isProcessingDeposit,
    isProcessingWithdraw,
    walletBalances,
    freeCollateral,
    handleDriftDeposit,
    handleWithdraw,
    // Remove forceRefreshBalance from return - no longer needed
  };
}; 