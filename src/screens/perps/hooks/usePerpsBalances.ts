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
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { PublicKey } from '@solana/web3.js';
import { TransactionService } from '@/modules/wallet-providers/services/transaction/transactionService';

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
  const { signTransaction } = useWallet();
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
  
  // Get actual wallet balances from portfolio Redux state
  const actualSolBalance = useAppSelector((state) => state.portfolio.solBalance) || 0;
  const birdeyeTokens = useAppSelector((state) => state.portfolio.birdeyeData.tokens) || [];
  const solPrice = useAppSelector((state) => state.portfolio.solPrice) || 0;
  
  // Calculate actual token balances and prices
  const usdcToken = birdeyeTokens.find(token => 
    token.symbol === 'USDC' || token.address === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
  );
  const actualUsdcBalance = usdcToken?.balance || '0';
  const usdcPrice = usdcToken?.priceInUSD || 1; // USDC should be ~$1
  
  const sendToken = birdeyeTokens.find(token => 
    token.symbol === 'SEND' || token.address === 'SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa'
  );
  const actualSendBalance = sendToken?.balance || '0';
  const sendPrice = sendToken?.priceInUSD || 0;
  
  // State for wallet balances - using actual data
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
  
  // Update wallet balances with actual portfolio data
  useEffect(() => {
    setWalletBalances({ 
      sol: actualSolBalance, 
      usdc: parseFloat(actualUsdcBalance) || 0 
    });
  }, [actualSolBalance, actualUsdcBalance]);
  
  // Handle deposit with token support
  const handleDeposit = useCallback(async (amount: number, token?: TokenInfo): Promise<boolean> => {
    console.log('🚀 handleDeposit called with amount:', amount, 'token:', token?.symbol);
    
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
    
    // Track if we created an account in this session to avoid double init
    let accountCreatedInThisSession = false;
    
    try {
      if (!checkCanCreateDriftUserAccount(effectiveDriftService)) {
        throw new Error('Drift service not available');
      }

      // Check account status before attempting to create
      let userHasAccount = hasPerpUserAccount;
      
      if (!userHasAccount) {
        try {
          // Double-check account existence to avoid "already exists" errors
          const accountExists = await effectiveDriftService.hasUserAccount();
          if (accountExists) {
            console.log('🔍 Account already exists (detected via service check)');
            userHasAccount = true;
            // Update Redux state immediately
            dispatch(setPerpBalance({ 
              balance: perpBalance, 
              hasUserAccount: true,
              freeCollateral: freeCollateral 
            }));
          }
        } catch (checkError) {
          console.warn('⚠️ Error checking account existence, proceeding with creation:', checkError);
        }
      }

      if (!userHasAccount) {
        console.log('🔧 No drift user account found, creating one...');
        try {
          const initResult = await effectiveDriftService.initializeUserAccount();
          if (initResult?.userAccountTxSig) {
            console.log('✅ User account created successfully:', initResult.userAccountTxSig);
            accountCreatedInThisSession = true;
            
            // Immediately update Redux state to reflect account creation
            dispatch(setPerpBalance({ 
              balance: 0, // Will be updated after deposit
              hasUserAccount: true,
              freeCollateral: 0 
            }));
            
            console.log('🔄 Updated Redux state - user now has account');
            console.log('✅ Account creation completed with robust verification');
          }
          if (initResult?.swiftAccountPublicKey) {
            console.log('📝 Swift account public key:', initResult.swiftAccountPublicKey?.toBase58());
          }
        } catch (initError) {
          // Handle case where account was created between our check and initialization
          const errorMessage = initError instanceof Error ? initError.message : String(initError);
          if (errorMessage.includes('already in use') || errorMessage.includes('already exists')) {
            console.log('🔍 Account already exists (detected during creation), continuing with deposit...');
            // Update Redux state to reflect existing account
            dispatch(setPerpBalance({ 
              balance: perpBalance, 
              hasUserAccount: true,
              freeCollateral: freeCollateral 
            }));
          } else {
            // Re-throw other initialization errors
            throw initError;
          }
        }
      }

      console.log('💰 Initiating deposit transaction...');
      
      // Check if we need to swap the token to USDC first
      const USDC_ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
      let txSig: string;
      
      if (token && token.address !== USDC_ADDRESS) {
        console.log('🔄 Token is not USDC, performing atomic swap and deposit in Jito bundle:', token.symbol);
        
        if (!signTransaction || !walletAddress) {
          throw new Error('Wallet not connected for swap operation');
        }
        
        try {
          // Perform atomic swap and deposit using Jito bundle for MEV protection
          console.log(`🔄 Atomic swap and deposit: ${amount} ${token.symbol} -> USDC -> Drift`);
          txSig = await effectiveDriftService.swapAndDeposit(
            amount,
            token,
            0, // spotMarketIndex 0 for USDC
            new PublicKey(walletAddress),
            signTransaction
          );
          
          console.log(`✅ Atomic swap and deposit successful! Bundle ID: ${txSig}`);
          
        } catch (swapError) {
          console.error('❌ Atomic swap and deposit failed:', swapError);
          throw new Error(`Failed to swap ${token.symbol} to USDC and deposit: ${swapError instanceof Error ? swapError.message : String(swapError)}`);
        }
      } else {
        console.log('💰 Token is USDC, proceeding with direct deposit via Jito bundle');
        // Deposit USDC directly (spotMarketIndex 0 for USDC) - this already uses Jito bundles
        txSig = await effectiveDriftService.deposit(amount, 0, false);
      }
      console.log('✅ Deposit transaction successful:', txSig);
      
      // Show success notification using the global transaction notification system
      TransactionService.showSuccess(txSig, 'token');
      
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
        errorMessage: error instanceof Error ? error.message : String(error),
        accountCreatedInThisSession
      });
      
      // Re-throw the original error to preserve simulation details for parsing
      throw error;
    } finally {
      console.log('🔄 Setting isProcessingDeposit to false');
      setIsProcessingDeposit(false);
    }
  }, [getActiveDriftService, hasPerpUserAccount, refreshAfterPerpOperation, dispatch, perpBalance, freeCollateral, signTransaction, walletAddress]);
  
  // Handle withdraw with token support
  const handleWithdraw = useCallback(async (usdAmount: number, token?: TokenInfo): Promise<boolean> => {
    console.log('🚀 handleWithdraw called with USD amount:', usdAmount, 'target token:', token?.symbol);
    
    // Get the single drift service instance
    const effectiveDriftService = getActiveDriftService();
    
    if (!effectiveDriftService || usdAmount <= 0) {
      console.error('❌ No drift service available or invalid amount');
      throw new Error('Trading service not available. Please try again.');
    }

    if (usdAmount > perpBalance) {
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
      // Check if we need to swap USDC to target token
      const USDC_ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
      
      let txSig: string;

      if (token && token.address !== USDC_ADDRESS) {
        console.log('🔄 Target token is not USDC, attempting atomic withdraw + swap:', token.symbol);
        
        if (!signTransaction || !walletAddress) {
          throw new Error('Wallet not connected for swap operation');
        }
        
        // Try Jito bundle approach first, with fallback to separate operations
        try {
          console.log('📦 Attempting Jito bundle for withdraw + swap...');
          txSig = await effectiveDriftService.attemptWithdrawAndSwapBundle(
            usdAmount,
            0, // spotMarketIndex 0 for USDC
            token,
            new PublicKey(walletAddress),
            signTransaction
          );
          console.log(`✅ Jito bundle successful! Bundle ID: ${txSig}`);
        } catch (bundleError) {
          const errorMessage = bundleError instanceof Error ? bundleError.message : String(bundleError);
          console.log('⚠️ Jito bundle failed, falling back to separate operations:', errorMessage);
          
          // Fallback: Use separate Jito-protected transactions
          txSig = await effectiveDriftService.withdrawAndSwapSeparately(
            usdAmount,
            0, // spotMarketIndex 0 for USDC
            token,
            new PublicKey(walletAddress),
            signTransaction
          );
          console.log(`✅ Separate operations successful! Final signature: ${txSig}`);
        }
      } else {
        console.log('💰 Target token is USDC, proceeding with direct withdrawal');
        // Withdraw USDC directly (spotMarketIndex 0 for USDC)
        txSig = await effectiveDriftService.withdraw(usdAmount, 0, false);
        console.log('✅ Withdrawal transaction successful:', txSig);
      }
      
      // Show success notification using the global transaction notification system
      TransactionService.showSuccess(txSig, 'token');
      
      // Start balance refresh in background - don't wait for it
      console.log('🔄 Starting background balance refresh...');
      refreshAfterPerpOperation('withdraw', usdAmount, txSig).catch(error => {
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
  }, [getActiveDriftService, perpBalance, refreshAfterPerpOperation, signTransaction, walletAddress]);
  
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
    walletBalances,
    // Individual token balances for easy access
    actualSolBalance,
    actualUsdcBalance,
    actualSendBalance,
    // Token prices for USD conversion
    solPrice,
    usdcPrice,
    sendPrice
  };
}; 