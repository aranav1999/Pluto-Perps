import { useState, useEffect, useRef, useCallback } from 'react';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { useAnalytics } from '@/shared/services/analyticsService';
import BN from 'bn.js';
import { lamportsToUsdc } from '@/shared/utils/precisionMath';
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
import { store } from '@/shared/state/store';
import { JupiterService } from '@/modules/swap/services/jupiterService';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { useAccountCache } from '@/shared/hooks/useAccountCache';
import {
  selectVerificationResult,
  selectShouldFetchVerification,
} from '@/shared/state/accountCache/selectors';
import { PublicKey } from '@solana/web3.js';
import { DepositFlowManager } from '@/shared/services/depositFlowManager';
import { useWithdrawFlow } from '@/shared/hooks/useWithdrawFlow';
import { useDepositFlow } from '@/shared/hooks/useDepositFlow';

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
  const analytics = useAnalytics();
  const { getVerificationResult, shouldFetchVerification } = useAccountCache();
  
  // ✅ NEW: Use the enhanced withdrawal flow
  const {
    executeWithdraw: executeWithdrawFlow,
    isProcessing: isProcessingWithdrawFlow,
    isReady: isWithdrawFlowReady,
    stateDescription: withdrawStateDescription,
    clearState: clearWithdrawState
  } = useWithdrawFlow();
  
  // ✅ NEW: Use the enhanced deposit flow
  const {
    executeDeposit: executeDepositFlow,
    isProcessing: isProcessingDepositFlow,
    isReady: isDepositFlowReady,
    stateDescription: depositStateDescription,
    clearState: clearDepositState
  } = useDepositFlow();
  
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
  // ✅ FIXED: Only use Redux state for account status - drift service existence doesn't mean user has account
  const hasDriftUserAccount = hasDriftUserAccountRedux;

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
  
  // ✅ REMOVED: Old deposit processing state (now handled by DepositFlowManager)
  // ✅ REMOVED: Old isProcessingWithdraw state (now handled by WithdrawFlowManager)
  
  // Track if we've fetched initial balance
  const hasInitialFetch = useRef(false);
  
  // ✅ PERFORMANCE: Add debouncing to prevent excessive refresh calls
  const refreshDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const lastRefreshTimeRef = useRef<number>(0);
  const REFRESH_DEBOUNCE_MS = 2000; // Wait 2 seconds between refreshes
  
  // Refresh balance function
  const refreshBalance = useCallback(async () => {
    const activeDriftService = getActiveDriftService();
    if (!activeDriftService || !isDriftServiceReady) {
      console.log('⏭️ Skipping balance refresh - service not ready');
      return;
    }

    // ✅ PERFORMANCE: Debounce rapid successive calls
    const now = Date.now();
    if (now - lastRefreshTimeRef.current < REFRESH_DEBOUNCE_MS) {
      console.log('⏳ Balance refresh debounced - too soon after last refresh');
      return;
    }
    
    // Clear any pending debounced calls
    if (refreshDebounceRef.current) {
      clearTimeout(refreshDebounceRef.current);
      refreshDebounceRef.current = null;
    }
    
    lastRefreshTimeRef.current = now;

    try {
      dispatch(setPerpBalanceLoading(true));

      // ✅ REDUX CACHE: Quick validation using cached results
      try {
        const state = store.getState();
        const currentSubAccount = activeDriftService.getActiveSubAccountId();
        const cachedResult = selectVerificationResult(state, walletAddress!, currentSubAccount);
        const shouldFetch = selectShouldFetchVerification(state, walletAddress!, currentSubAccount);
        
        if (cachedResult && !shouldFetch && !cachedResult.hasAccount) {
          console.log('⏭️ Skipping balance refresh - cached result shows no valid account');
          dispatch(setPerpBalance({ 
            balance: 0, 
            hasUserAccount: false,
            freeCollateral: 0 
          }));
          return;
        }
        
        // If no cached result or cache indicates we should fetch, proceed with verification
        if (!cachedResult || shouldFetch) {
          console.log('🔍 No cached verification result, proceeding with fresh check');
        }
      } catch (validationError) {
        console.warn('⚠️ Cache validation failed, proceeding with fallback checks:', validationError);
      }

      // Check if user account exists with Redux cache + retry logic for network failures  
      let userExists = false;
      try {
        // First check Redux cache
        const state = store.getState();
        const currentSubAccount = activeDriftService.getActiveSubAccountId();
        const cachedResult = selectVerificationResult(state, walletAddress!, currentSubAccount);
        const shouldFetch = selectShouldFetchVerification(state, walletAddress!, currentSubAccount);
        
        if (cachedResult && !shouldFetch) {
          userExists = cachedResult.hasAccount;
          console.log(`📦 Using cached user account verification: ${userExists}`);
        } else {
          // Fall back to service call with retry logic
          userExists = await activeDriftService.hasUserAccountWithRetry();
          console.log(`🔍 Fresh user account verification: ${userExists}`);
        }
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

        // Update Redux state with both balance and freeCollateral, including raw BN values
        dispatch(setPerpBalance({ 
          balance: totalCollateralUsd,
          balanceRaw: totalCollateralBN.toString(),
          hasUserAccount: true,
          freeCollateral: freeCollateralUsd,
          freeCollateralRaw: freeCollateralBN.toString()
        }));
        
        console.log('✅ Balance refreshed:', { totalCollateralUsd, freeCollateralUsd });
      } else {
        // ✅ CONSERVATIVE: Update Redux state for no account ONLY if we're certain
        console.log('⚠️ No user account found - setting account status to false');
        dispatch(setPerpBalance({ 
          balance: 0,
          balanceRaw: '0',
          hasUserAccount: false,
          freeCollateral: 0,
          freeCollateralRaw: '0'
        }));
        console.log('⚠️ No user account found');
      }
    } catch (error) {
      console.error('❌ Error refreshing drift balance:', error);
      // ✅ CONSERVATIVE: On error, don't change account status - preserve existing state
      const currentState = store.getState()?.portfolio;
      if (currentState) {
        console.log('⚠️ Error occurred, preserving existing account status:', currentState.hasPerpUserAccount);
        dispatch(setPerpBalance({ 
          balance: currentState.perpBalance || 0,
          balanceRaw: currentState.perpBalanceRaw || '0',
          hasUserAccount: currentState.hasPerpUserAccount || false,
          freeCollateral: currentState.freeCollateral || 0,
          freeCollateralRaw: currentState.freeCollateralRaw || '0'
        }));
      } else {
        // Fallback if can't get current state
        dispatch(setPerpBalance({ 
          balance: 0,
          balanceRaw: '0',
          hasUserAccount: false,
          freeCollateral: 0,
          freeCollateralRaw: '0'
        }));
      }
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
  
  // ✅ NEW: Enhanced handleDeposit using DepositFlowManager
  const handleDeposit = useCallback(async (amount: number, token?: TokenInfo): Promise<boolean> => {
    console.log('🚀 Enhanced handleDeposit called with amount:', amount, 'token:', token?.symbol);
    
    // ✅ ANALYTICS: Track deposit execution time (re-render safe - only fires on button press)
    const depositStartTime = Date.now();
    
    // Validation checks
    if (!isDepositFlowReady) {
      console.error('❌ Deposit service not ready');
      throw new Error('Wallet or trading service not available. Please ensure your wallet is connected and try again.');
    }
    
    if (amount <= 0) {
      console.error('❌ Invalid amount:', amount);
      throw new Error('Invalid amount: must be greater than 0');
    }

    if (!walletAddress) {
      console.error('❌ No wallet address available');
      throw new Error('Wallet not connected');
    }

    // Use default USDC token if none specified
    const depositToken = token || {
      address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      symbol: 'USDC',
      name: 'USDC',
      decimals: 6,
      logoURI: ''
    };

    try {
      // Execute using the enhanced deposit flow
      const result = await executeDepositFlow({
        amount,
        token: depositToken,
        walletAddress,
        minUsdValue: 10 // $10 minimum
      });

      console.log('📤 Enhanced executeDepositFlow completed with result:', result);
      
      // ✅ ANALYTICS: Track funding operation with enhanced volume metrics
      analytics.trackEnhancedPerpsTradeAction({
        action: 'deposit',
        market_symbol: 'FUNDING', // Special marker for funding operations
        amount_usd: amount, // Legacy field for backward compatibility
        success: result.success,
        execution_time_ms: Date.now() - depositStartTime,
        user_portfolio_value: perpBalance, // Current balance before deposit
        error_type: result.success ? undefined : 'other',
        error_message: result.success ? undefined : 'Deposit flow failed',
        
        // ✅ NEW: Enhanced Volume Metrics (for deposits, no leverage involved)
        base_volume_usd: amount,           // Actual USD deposited
        leveraged_volume_usd: amount,      // Same as base for deposits (no leverage)
        leverage_multiplier: 1,            // No leverage on deposits
        
        // ✅ NEW: Performance Metrics
        order_fill_time_ms: Date.now() - depositStartTime,
        portfolio_percentage_risked: perpBalance > 0 ? (amount / perpBalance) * 100 : 100, // % portfolio increase
        
        // ✅ NEW: User Behavior Metrics
        trade_automation_level: 'manual', // All deposits are manual
      });
      
      return result.success;
      
    } catch (error) {
      console.error('❌ Enhanced handleDeposit error:', error);
      
      // ✅ ANALYTICS: Track deposit error with enhanced metrics
      analytics.trackEnhancedPerpsTradeAction({
        action: 'deposit',
        market_symbol: 'FUNDING',
        amount_usd: amount, // Legacy field for backward compatibility
        success: false,
        execution_time_ms: Date.now() - depositStartTime,
        error_type: error instanceof Error && error.message.toLowerCase().includes('network') ? 'network' : 'user_error',
        error_message: error instanceof Error ? error.message : String(error),
        
        // ✅ NEW: Enhanced Volume Metrics (for deposits, no leverage involved)
        base_volume_usd: amount,           // Actual USD attempted to deposit
        leveraged_volume_usd: amount,      // Same as base for deposits (no leverage)
        leverage_multiplier: 1,            // No leverage on deposits
        
        // ✅ NEW: Performance Metrics
        order_fill_time_ms: Date.now() - depositStartTime,
        portfolio_percentage_risked: perpBalance > 0 ? (amount / perpBalance) * 100 : 100, // % portfolio attempted increase
        
        // ✅ NEW: User Behavior Metrics
        trade_automation_level: 'manual', // All deposits are manual
      });
      
      // Re-throw to let the UI handle error parsing
      throw error;
    }
  }, [isDepositFlowReady, executeDepositFlow, walletAddress, analytics, perpBalance]);
  
  // ✅ NEW: Enhanced handleWithdraw using precise BN amounts
  const handleWithdraw = useCallback(async (amountLamports: BN, token?: TokenInfo): Promise<boolean> => {
    const usdAmount = parseFloat(lamportsToUsdc(amountLamports));
    console.log('🚀 Enhanced handleWithdraw called with precise amount:', {
      lamports: amountLamports.toString(),
      usdDecimal: usdAmount,
      targetToken: token?.symbol
    });
    
    // ✅ ANALYTICS: Track withdrawal execution time (re-render safe - only fires on button press)
    const withdrawStartTime = Date.now();
    
    // Validation checks
    if (!isWithdrawFlowReady) {
      console.error('❌ Withdrawal service not ready');
      throw new Error('Wallet or trading service not available. Please ensure your wallet is connected and try again.');
    }
    
    if (amountLamports.isZero()) {
      console.error('❌ Invalid amount: zero lamports');
      throw new Error('Invalid amount: must be greater than 0');
    }

    if (usdAmount > perpBalance) {
      console.error('❌ Insufficient balance:', { requested: usdAmount, available: perpBalance });
      throw new Error('Insufficient balance');
    }

    if (!walletAddress) {
      console.error('❌ No wallet address available');
      throw new Error('Wallet not connected');
    }

    // Use default USDC token if none specified
    const targetToken = token || {
      address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      symbol: 'USDC',
      name: 'USDC',
      decimals: 6,
      logoURI: ''
    };
    
    try {
      console.log('🚀 Executing withdrawal with WithdrawFlowManager...');
      
      // ✅ NEW: Execute withdrawal using precise BN amount
      const result = await executeWithdrawFlow({
        amountLamports,
        amount: usdAmount, // Keep for backward compatibility
        walletAddress
      });
      
      if (result.success) {
        console.log('✅ Enhanced withdrawal completed successfully!', {
          withdrawSignature: result.withdrawSignature,
          finalAmount: result.finalAmount,
          finalAmountLamports: result.finalAmountLamports?.toString()
        });
        
        // ✅ ANALYTICS: Track successful withdrawal with enhanced volume metrics
        analytics.trackEnhancedPerpsTradeAction({
          action: 'withdraw',
          market_symbol: 'FUNDING', // Special marker for funding operations
          amount_usd: usdAmount, // Legacy field for backward compatibility
          success: true,
          execution_time_ms: Date.now() - withdrawStartTime,
          user_portfolio_value: perpBalance, // Balance before withdrawal
          
          // ✅ NEW: Enhanced Volume Metrics (for withdrawals, no leverage involved)
          base_volume_usd: usdAmount,        // Actual USD withdrawn
          leveraged_volume_usd: usdAmount,   // Same as base for withdrawals (no leverage)
          leverage_multiplier: 1,            // No leverage on withdrawals
          
          // ✅ NEW: Performance Metrics
          order_fill_time_ms: Date.now() - withdrawStartTime,
          portfolio_percentage_risked: perpBalance > 0 ? (usdAmount / perpBalance) * 100 : 0, // % portfolio decrease
          
          // ✅ NEW: User Behavior Metrics
          trade_automation_level: 'manual', // All withdrawals are manual
        });
        
        return true;
      } else {
        console.error('❌ Enhanced withdrawal failed:', result.error);
        
        // ✅ ANALYTICS: Track withdrawal failure with enhanced metrics
        analytics.trackEnhancedPerpsTradeAction({
          action: 'withdraw',
          market_symbol: 'FUNDING',
          amount_usd: usdAmount, // Legacy field for backward compatibility
          success: false,
          execution_time_ms: Date.now() - withdrawStartTime,
          error_type: 'other',
          error_message: result.error || 'Withdrawal failed',
          
          // ✅ NEW: Enhanced Volume Metrics (for withdrawals, no leverage involved)
          base_volume_usd: usdAmount,        // Actual USD attempted to withdraw
          leveraged_volume_usd: usdAmount,   // Same as base for withdrawals (no leverage)
          leverage_multiplier: 1,            // No leverage on withdrawals
          
          // ✅ NEW: Performance Metrics
          order_fill_time_ms: Date.now() - withdrawStartTime,
          portfolio_percentage_risked: perpBalance > 0 ? (usdAmount / perpBalance) * 100 : 0, // % portfolio attempted decrease
          
          // ✅ NEW: User Behavior Metrics
          trade_automation_level: 'manual', // All withdrawals are manual
        });
        
        // Throw error with proper context
        throw new Error(result.error || 'Withdrawal failed');
      }
      
    } catch (error) {
      console.error('❌ Error in enhanced handleWithdraw:', error);
      
      // ✅ ANALYTICS: Track withdrawal error with enhanced metrics
      analytics.trackEnhancedPerpsTradeAction({
        action: 'withdraw',
        market_symbol: 'FUNDING',
        amount_usd: usdAmount, // Legacy field for backward compatibility
        success: false,
        execution_time_ms: Date.now() - withdrawStartTime,
        error_type: error instanceof Error && error.message.toLowerCase().includes('network') ? 'network' : 'user_error',
        error_message: error instanceof Error ? error.message : String(error),
        
        // ✅ NEW: Enhanced Volume Metrics (for withdrawals, no leverage involved)
        base_volume_usd: usdAmount,        // Actual USD attempted to withdraw
        leveraged_volume_usd: usdAmount,   // Same as base for withdrawals (no leverage)
        leverage_multiplier: 1,            // No leverage on withdrawals
        
        // ✅ NEW: Performance Metrics
        order_fill_time_ms: Date.now() - withdrawStartTime,
        portfolio_percentage_risked: perpBalance > 0 ? (usdAmount / perpBalance) * 100 : 0, // % portfolio attempted decrease
        
        // ✅ NEW: User Behavior Metrics
        trade_automation_level: 'manual', // All withdrawals are manual
      });
      
      // Re-throw with preserved error details
      if (error instanceof Error) {
        throw error;
      } else {
        throw new Error('An unexpected error occurred during withdrawal');
      }
    }
  }, [isWithdrawFlowReady, perpBalance, walletAddress, executeWithdrawFlow, analytics]);
  
  // ✅ PERFORMANCE: Cleanup debounce timeout on unmount
  useEffect(() => {
    return () => {
      if (refreshDebounceRef.current) {
        clearTimeout(refreshDebounceRef.current);
      }
    };
  }, []);
  
  return {
    perpBalance,
    perpBalanceRaw: portfolioState.perpBalanceRaw || '0', // ✅ NEW: Expose raw BN value
    perpBalanceLoading,
    hasPerpUserAccount,
    totalPortfolioValue: portfolioState.totalPortfolioValue || 0,
    refreshBalance,
    // Additional balance data from Redux state
    freeCollateral: freeCollateral,
    freeCollateralRaw: portfolioState.freeCollateralRaw || '0', // ✅ NEW: Expose raw BN value
    marginRequirement: 0, // These can be added to Redux state later if needed
    unrealizedPnl: 0,
    unrealizedFundingPnl: 0,
    // Processing states
    isProcessingDeposit: isProcessingDepositFlow, // ✅ NEW: Use DepositFlowManager processing state
    isProcessingWithdraw: isProcessingWithdrawFlow, // ✅ NEW: Use WithdrawFlowManager processing state
    // ✅ NEW: Enhanced deposit flow state
    depositStateDescription,
    clearDepositState,
    // ✅ NEW: Enhanced withdrawal flow state
    withdrawStateDescription,
    clearWithdrawState,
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