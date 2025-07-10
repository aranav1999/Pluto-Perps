import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { setPerpBalance, setPerpBalanceLoading } from '@/shared/state/portfolio/reducer';
import { calculateTokenBalances } from '../utils/perpsUtils';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';

export const usePerpsBalances = () => {
  const dispatch = useAppDispatch();
  const { driftService, isInitializing } = useDrift();
  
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
        // Get total collateral (balance) from drift
        const totalCollateral = await driftService.getTotalCollateral();
        // Convert from BN to number (assuming USDC with 6 decimals)
        const balanceNumber = totalCollateral.toNumber() / 1e6;
        setBalance(balanceNumber);

        // Update Redux state
        dispatch(setPerpBalance({ balance: balanceNumber, hasUserAccount: true }));
      } else {
        setBalance(0);
        dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
      }
    } catch (error) {
      console.error('Error refreshing drift balance:', error);
      dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
    } finally {
      setIsLoadingBalance(false);
      dispatch(setPerpBalanceLoading(false));
    }
  }, [driftService, isInitializing, dispatch]);

  // Load drift balance on init - prioritize Redux state
  useEffect(() => {
    const loadDriftBalance = async () => {
      // PRIORITY 1: If Redux already has the data, don't load anything
      if (perpBalance !== undefined && hasPerpUserAccount !== undefined && !perpBalanceLoading) {
        console.log('✅ Using Redux state - balance already loaded:', perpBalance);
        return;
      }

      if (isInitializing) {
        console.log('🔄 Drift is initializing, setting loading state');
        return; // Don't set loading states here, they're handled by Redux effects
      }

      // PRIORITY 2: Check prefetched data if Redux is empty
      const prefetchedData = dataPrefetchService.getPrefetchedData();
      if (prefetchedData.isReady && prefetchedData.driftBalance !== undefined && prefetchedData.hasUserAccount !== undefined) {
        console.log('✅ Using prefetched Drift balance:', prefetchedData.driftBalance);
        dispatch(setPerpBalance({ 
          balance: prefetchedData.driftBalance, 
          hasUserAccount: prefetchedData.hasUserAccount 
        }));
        dispatch(setPerpBalanceLoading(false));
        
        // Refresh in background if we have drift service
        if (driftService) {
          refreshDriftBalance().catch(console.error);
        }
        return;
      }

      // PRIORITY 3: Fetch fresh data if nothing else is available
      if (driftService) {
        console.log('⚠️ No existing data, fetching fresh balance');
        await refreshDriftBalance();
      } else {
        console.log('⚠️ No drift service and no cached data, setting defaults');
        dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
        dispatch(setPerpBalanceLoading(false));
      }
    };

    loadDriftBalance();
  }, [driftService, isInitializing, dispatch, refreshDriftBalance, perpBalance, hasPerpUserAccount, perpBalanceLoading]);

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
        let retries = 0;
        const maxRetries = 10;

        while (!accountReady && retries < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 1000));
          accountReady = await driftService.hasUserAccount();
          retries++;
          console.log(`Account check attempt ${retries}: ${accountReady}`);
        }

        if (!accountReady) {
          throw new Error('Account initialization took too long. Please try again.');
        }

        console.log('Account is ready for deposit');
      }

      // Perform deposit - assuming USDC (spot market index 0)
      const spotMarketIndex = 0; // USDC
      console.log(`Depositing ${amount} USDC to Drift...`);
      const txSig = await driftService.deposit(amount, spotMarketIndex);
      console.log('Deposit successful:', txSig);

      // Update balance after successful deposit
      await refreshDriftBalance();

      Alert.alert('Success', `Successfully deposited $${amount}!`);
      return true;
    } catch (error) {
      console.error('Deposit error:', error);
      Alert.alert(
        'Deposit Failed',
        error instanceof Error ? error.message : 'An error occurred during deposit'
      );
      return false;
    } finally {
      setIsProcessingDeposit(false);
    }
  }, [driftService, refreshDriftBalance]);

  // Withdraw handler
  const handleWithdraw = useCallback(async (withdrawAmount: string) => {
    if (!withdrawAmount || parseFloat(withdrawAmount) <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid withdrawal amount.');
      return false;
    }

    if (!driftService || !driftService.getDriftClient()) {
      Alert.alert('Service Error', 'Drift service is not available.');
      return false;
    }

    try {
      setIsProcessingWithdraw(true);

      // Get spot market index for the selected token (defaulting to SOL)
      const spotMarketIndex = 0; // SOL = 0, USDC = 1

      // Perform withdrawal
      const signature = await driftService.withdraw(
        parseFloat(withdrawAmount),
        spotMarketIndex
      );

      Alert.alert(
        'Withdrawal Successful',
        `Your withdrawal has been processed successfully.\n\nTransaction: ${signature}`,
      );

      // Refresh data after successful withdrawal
      await refreshDriftBalance();
      return true;
    } catch (error) {
      console.error('Withdrawal error:', error);
      Alert.alert(
        'Withdrawal Failed',
        error instanceof Error ? error.message : 'An error occurred during withdrawal.'
      );
      return false;
    } finally {
      setIsProcessingWithdraw(false);
    }
  }, [driftService, refreshDriftBalance]);

  return {
    balance,
    hasUserAccount,
    isLoadingBalance,
    isProcessingDeposit,
    isProcessingWithdraw,
    walletBalances,
    refreshDriftBalance,
    handleDriftDeposit,
    handleWithdraw,
  };
}; 