import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { setPerpBalance, setPerpBalanceLoading } from '@/shared/state/portfolio/reducer';
import { calculateTokenBalances } from '../utils/perpsUtils';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';
import { driftBalanceCache } from '@/shared/services/driftBalanceCache';
import { earlyDriftInitializer } from '@/shared/services/earlyDriftInitializer';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { TradeService } from '@/modules/swap/services/tradeService';
import { JupiterService } from '@/modules/swap/services/jupiterService';
import { PublicKey, Transaction, VersionedTransaction, Connection } from '@solana/web3.js';
import { HELIUS_STAKED_URL } from '@env';

// Define token info for swapping
const USDC_TOKEN: TokenInfo = {
  address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  symbol: 'USDC',
  name: 'USD Coin',
  decimals: 6,
  logoURI: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/logo.png',
};

const SOL_TOKEN: TokenInfo = {
  address: 'So11111111111111111111111111111111111111112',
  symbol: 'SOL',
  name: 'Solana',
  decimals: 9,
  logoURI: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
};

const SEND_TOKEN: TokenInfo = {
  address: 'SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa',
  symbol: 'SEND',
  name: 'Send',
  decimals: 6,
  logoURI: '',
};

// Helper function to verify transaction signature
const verifyTransactionSignature = async (signature: string, connection: Connection, maxRetries: number = 10): Promise<boolean> => {
  let retries = 0;
  
  while (retries < maxRetries) {
    try {
      console.log(`Verifying transaction signature ${signature}, attempt ${retries + 1}`);
      const status = await connection.getSignatureStatus(signature, { searchTransactionHistory: true });
      
      if (status?.value?.confirmationStatus === 'confirmed' || status?.value?.confirmationStatus === 'finalized') {
        console.log(`Transaction ${signature} confirmed with status: ${status.value.confirmationStatus}`);
        return true;
      }
      
      if (status?.value?.err) {
        console.error(`Transaction ${signature} failed with error:`, status.value.err);
        return false;
      }
      
      // Transaction is still pending, wait and retry
      await new Promise(resolve => setTimeout(resolve, 2000));
      retries++;
    } catch (error) {
      console.error(`Error verifying signature ${signature}:`, error);
      retries++;
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  
  console.warn(`Transaction ${signature} verification timed out after ${maxRetries} attempts`);
  return false;
};

export const usePerpsBalances = () => {
  const dispatch = useAppDispatch();
  const { driftService, isInitializing } = useDrift();
  const { refreshAfterPerpOperation } = useBalanceRefresh();
  const walletAddress = useAppSelector((state) => state.auth.address);
  const { publicKey, signTransaction, connected } = useWallet();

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
  const handleDriftDeposit = useCallback(async (depositAmount: string, selectedToken: TokenInfo) => {
    if (!driftService) {
      Alert.alert('Error', 'Drift service not initialized');
      return;
    }

    if (!connected || !publicKey) {
      Alert.alert('Error', 'Wallet not connected');
      return;
    }

    const amount = parseFloat(depositAmount);
    if (selectedToken.symbol !== 'SOL' && amount < 10) {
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

        // Create connection instance for signature verification
        const connection = new Connection(HELIUS_STAKED_URL);

        // Verify transaction signatures before proceeding
        console.log('Verifying transaction signatures...');
        const signatures = [initResult.userAccountTxSig];
        if (initResult.swiftAccountTxSig) {
          signatures.push(initResult.swiftAccountTxSig);
        }

        // Verify all signatures in parallel
        const verificationPromises = signatures.map(sig => 
          verifyTransactionSignature(sig, connection, 5) // 5 retries for each signature
        );
        
        const verificationResults = await Promise.all(verificationPromises);
        const allSignaturesVerified = verificationResults.every(result => result === true);

        if (!allSignaturesVerified) {
          console.error('One or more transaction signatures failed verification');
          throw new Error('Account initialization transactions could not be verified. Please try again.');
        }

        console.log('All transaction signatures verified successfully');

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

      // Handle different token types with switch statement
      switch (selectedToken.symbol) {
        case 'SEND': {
          console.log(`Attempting to swap ${amount} SEND to USDC before depositing...`);

          try {


            let finalUsdcAmount = 0;

            console.log('[Deposit] Direct SEND -> USDC route available, proceeding...');

            // Execute direct swap from SEND to USDC
            const swapResponse = await TradeService.executeSwap(
              selectedToken,
              USDC_TOKEN,
              depositAmount,
              publicKey,
              signTransaction,
              {
                statusCallback: (status) => {
                  console.log('[Deposit] Swap status:', status);
                },
                isComponentMounted: () => true
              },
              'Jupiter'
            );

            if (!swapResponse.success) {
              const errorMessage = typeof swapResponse.error === 'string'
                ? swapResponse.error
                : swapResponse.error?.message || 'Direct swap failed';
              throw new Error(errorMessage);
            }

            finalUsdcAmount = swapResponse.outputAmount / Math.pow(10, USDC_TOKEN.decimals);
            console.log(`[Deposit] Direct swap successful: ${finalUsdcAmount} USDC received`);


            // Now deposit the USDC to Drift
            console.log(`[Deposit] Depositing ${finalUsdcAmount} USDC to Drift...`);
            const txSig = await driftService.deposit(finalUsdcAmount, 0, false); // spotMarketIndex 2 for USDC, not SOL
            console.log('[Deposit] USDC deposit successful:', txSig);

            // Update balance after successful deposit
            await refreshDriftBalance();

            Alert.alert('Success', `Successfully swapped ${amount} SEND to ${finalUsdcAmount.toFixed(6)} USDC and deposited to Drift!`);
            return true;
          } catch (swapError) {
            console.error('SEND swap error:', swapError);
            const errorMsg = swapError instanceof Error ? swapError.message : 'Unknown error';

            // Provide more specific error message
            if (errorMsg.includes('route not available') || errorMsg.includes('No route found')) {
              throw new Error('SEND token cannot be swapped to USDC at this time. Please try using SOL or USDC directly.');
            } else if (errorMsg.includes('insufficient liquidity')) {
              throw new Error('Insufficient liquidity for SEND swap. Try reducing the amount or use SOL/USDC instead.');
            } else {
              throw new Error(`Failed to swap SEND to USDC: ${errorMsg}`);
            }
          }
        }

        case 'SOL': {
          console.log(`Depositing ${amount} SOL to Drift...`);
          const txSig = await driftService.deposit(amount, 1, true); // spotMarketIndex 1 for SOL, isSol = true
          console.log('SOL deposit successful:', txSig);

          // Update balance after successful deposit
          await refreshDriftBalance();

          Alert.alert('Success', `Successfully deposited ${amount} SOL!`);
          return true;
        }

        case 'USDC': {
          console.log(`Depositing ${amount} USDC to Drift...`);
          const txSig = await driftService.deposit(amount, 0, false); // spotMarketIndex 0 for USDC, isSol = false
          console.log('USDC deposit successful:', txSig);

          // Update balance after successful deposit
          await refreshDriftBalance();

          Alert.alert('Success', `Successfully deposited ${amount} USDC!`);
          return true;
        }

        default:
          Alert.alert('Error', `Unsupported token for deposit: ${selectedToken.symbol}`);
          return false;
      }
    } catch (error: any) {
      console.error('Deposit error:', error);
      Alert.alert('Deposit Failed', error.message || 'An error occurred during deposit');
    } finally {
      setIsProcessingDeposit(false);
    }
  }, [driftService, refreshAfterPerpOperation, connected, publicKey, signTransaction]);

  // Withdraw handler
  const handleWithdraw = useCallback(async (withdrawAmount: string, token: TokenInfo) => {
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

    if (!connected || !publicKey) {
      Alert.alert('Error', 'Wallet not connected');
      return false;
    }

      setIsProcessingWithdraw(true);

    try {
      // Handle different token types with switch statement
      switch (token.symbol) {
        case 'SEND': {
          console.log(`Withdrawing ${amount} ${token.symbol} from Drift...`);

          try {
            // Step 1: Get a quote for an exact-out swap from USDC to SEND
            console.log(`[Withdraw] Getting quote to receive ${amount} ${token.symbol}...`);
            const quote = await JupiterService.getQuoteFromTokenInfo(
              USDC_TOKEN,
              SEND_TOKEN,
              amount.toString(),
              'ExactOut'
            );

            console.log('quote', quote);

            if (!quote || !quote.inAmount) {
              throw new Error('Could not get a swap quote. The token pair may not be available.');
            }

            const usdcToWithdraw = parseFloat(quote.inAmount) / Math.pow(10, USDC_TOKEN.decimals);
            console.log(`[Withdraw] Required USDC: ${usdcToWithdraw}`);

            // Step 2: Withdraw the required USDC amount from Drift
            console.log(`[Withdraw] Withdrawing ${usdcToWithdraw} USDC from Drift...`);
            const withdrawSig = await driftService.withdraw(usdcToWithdraw, 0, false); // spotMarketIndex 0 for USDC
            console.log('[Withdraw] USDC withdrawal successful:', withdrawSig);

            // Wait a moment for the withdrawal to settle
            await new Promise(resolve => setTimeout(resolve, 2000));

            // Step 3: Swap the withdrawn USDC to SEND
            console.log(`[Withdraw] Swapping ${usdcToWithdraw} USDC to SEND...`);
            const swapResponse = await TradeService.executeSwap(
              USDC_TOKEN,
              SEND_TOKEN,
              usdcToWithdraw.toString(),
              publicKey,
              signTransaction,
              {
                statusCallback: (status) => {
                  console.log('[Withdraw] Swap status:', status);
                },
                isComponentMounted: () => true
              },
              'Jupiter'
            );

            if (!swapResponse.success) {
              const errorMessage = typeof swapResponse.error === 'string'
                ? swapResponse.error
                : swapResponse.error?.message || 'USDC to SEND swap failed';
              throw new Error(errorMessage);
            }

            const finalSendAmount = swapResponse.outputAmount / Math.pow(10, SEND_TOKEN.decimals);
            console.log(`[Withdraw] Swap successful: ${finalSendAmount} SEND received`);

            // Update balance after successful withdrawal and swap
            await refreshDriftBalance();

            Alert.alert('Success', `Successfully withdrew and swapped to ${finalSendAmount.toFixed(6)} SEND!`);
            return true;

          } catch (swapError) {
            console.error('SEND withdrawal/swap error:', swapError);
            const errorMsg = swapError instanceof Error ? swapError.message : 'Unknown error';

            // Provide more specific error message
            if (errorMsg.includes('route not available') || errorMsg.includes('No route found')) {
              throw new Error('USDC cannot be swapped to SEND at this time. Please try withdrawing USDC or SOL directly.');
            } else if (errorMsg.includes('insufficient liquidity')) {
              throw new Error('Insufficient liquidity for USDC to SEND swap. Try reducing the amount or withdraw USDC/SOL instead.');
            } else {
              throw new Error(`Failed to swap USDC to SEND: ${errorMsg}`);
            }
          }
        }

        case 'SOL': {
          console.log(`Withdrawing ${amount} SOL from Drift...`);
          const signature = await driftService.withdraw(amount, 1, true); // spotMarketIndex 1 for SOL, isSol = true
          console.log('SOL withdrawal successful:', signature);

          Alert.alert(
            'Withdrawal Successful',
            `Your withdrawal of ${amount} SOL has been processed successfully.\n\nTransaction: ${signature}`,
          );

          // Update balance after successful withdrawal
          await refreshDriftBalance();
          return true;
        }

        case 'USDC': {
          console.log(`Withdrawing ${amount} USDC from Drift...`);
          const signature = await driftService.withdraw(amount, 0, false); // spotMarketIndex 0 for USDC, isSol = false
          console.log('USDC withdrawal successful:', signature);

      Alert.alert(
        'Withdrawal Successful',
            `Your withdrawal of ${amount} USDC has been processed successfully.\n\nTransaction: ${signature}`,
      );

          // Update balance after successful withdrawal
      await refreshDriftBalance();
      return true;
        }

        default:
          Alert.alert('Error', `Unsupported token for withdrawal: ${token.symbol}`);
          return false;
      }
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