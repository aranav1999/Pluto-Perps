import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { setPerpBalance, setPerpBalanceLoading } from '@/shared/state/portfolio/reducer';
import { calculateTokenBalances } from '../utils/perpsUtils';

export const usePerpsBalances = () => {
  const dispatch = useAppDispatch();
  const { driftService, isInitializing } = useDrift();
  
  // Get portfolio data from Redux state
  const portfolioState = useAppSelector((state) => state.portfolio);
  const { birdeyeData, solBalance, solPrice } = portfolioState;

  // Local state
  const [balance, setBalance] = useState<number>(0);
  const [hasUserAccount, setHasUserAccount] = useState(false);
  const [isLoadingBalance, setIsLoadingBalance] = useState(true);
  const [isProcessingDeposit, setIsProcessingDeposit] = useState(false);
  const [isProcessingWithdraw, setIsProcessingWithdraw] = useState(false);
  const [walletBalances, setWalletBalances] = useState<Record<string, { balance: string, usdValue: number }>>({});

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

  // Load drift balance on init
  useEffect(() => {
    const loadDriftBalance = async () => {
      if (isInitializing) {
        setIsLoadingBalance(true);
        dispatch(setPerpBalanceLoading(true));
        return;
      }

      if (!driftService) {
        setIsLoadingBalance(false);
        setBalance(0);
        setHasUserAccount(false);
        dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
        dispatch(setPerpBalanceLoading(false));
        return;
      }

      await refreshDriftBalance();
    };

    loadDriftBalance();
  }, [driftService, isInitializing, dispatch, refreshDriftBalance]);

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