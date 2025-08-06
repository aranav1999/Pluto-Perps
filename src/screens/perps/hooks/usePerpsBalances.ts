import React, { useState, useCallback, useEffect } from 'react';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { useAnalytics } from '@/shared/services/analyticsService';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { useWithdrawFlow } from '@/shared/hooks/useWithdrawFlow';
import { useDepositFlow } from '@/shared/hooks/useDepositFlow';
import { useUnifiedBalances } from '@/shared/hooks/useUnifiedBalances';

const checkCanCreateDriftUserAccount = (driftService: any): boolean => {
  if (!driftService) {
    console.warn('No drift service available');
    return false;
  }
  return true;
};

export const usePerpsBalances = () => {
  const { signTransaction } = useWallet();
  const analytics = useAnalytics();
  
  // ✅ NEW: Use unified balance system
  const {
    perpBalance,
    freeCollateral,
    hasPerpUserAccount,
    isDriftServiceReady,
    isLoading: perpBalanceLoading,
    totalPortfolioValue,
    solBalance: actualSolBalance,
    usdcBalance: actualUsdcBalance,
    sendBalance: actualSendBalance,
    solPrice,
    usdcPrice,
    sendPrice,
    refreshAfterTransaction,
    manualRefresh
  } = useUnifiedBalances();
  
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
  
  // State for wallet balances - using actual data
  const [walletBalances, setWalletBalances] = useState<{ sol: number; usdc: number }>({ 
    sol: actualSolBalance, 
    usdc: actualUsdcBalance 
  });
  
  // Update wallet balances when actual values change
  useEffect(() => {
    setWalletBalances({ 
      sol: actualSolBalance, 
      usdc: actualUsdcBalance
    });
  }, [actualSolBalance, actualUsdcBalance]);
  
  // ✅ SIMPLIFIED: Use unified refresh system  
  const refreshBalance = useCallback(async () => {
    try {
      await manualRefresh();
    } catch (error) {
      console.error('❌ Error refreshing balance:', error);
    }
  }, [manualRefresh]);
  
  // ✅ SIMPLIFIED: Enhanced handleDeposit using unified system
  const handleDeposit = useCallback(async (amount: number, token?: TokenInfo): Promise<boolean> => {
    console.log('🚀 Enhanced handleDeposit called with amount:', amount, 'token:', token?.symbol);
    
    const depositStartTime = Date.now();
    
    // Validation checks
    if (!isDepositFlowReady) {
      throw new Error('Wallet or trading service not available. Please ensure your wallet is connected and try again.');
    }
    
    if (amount <= 0) {
      throw new Error('Invalid amount: must be greater than 0');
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
        walletAddress: '', // Will be handled by flow
        minUsdValue: 10
      });

      // ✅ NEW: Trigger unified balance refresh after successful deposit
      if (result.success) {
        await refreshAfterTransaction('deposit', amount, result.signature);
      }

      // Analytics tracking
      analytics.trackPerpsTradeAction({
        action: 'deposit',
        market_symbol: 'FUNDING',
        amount_usd: amount,
        success: result.success,
        execution_time_ms: Date.now() - depositStartTime,
        user_portfolio_value: totalPortfolioValue,
        error_type: result.success ? undefined : 'other',
        error_message: result.success ? undefined : 'Deposit flow failed',
      });
      
      return result.success;
      
    } catch (error) {
      // Analytics for error
      analytics.trackPerpsTradeAction({
        action: 'deposit',
        market_symbol: 'FUNDING',
        amount_usd: amount,
        success: false,
        execution_time_ms: Date.now() - depositStartTime,
        error_type: error instanceof Error && error.message.toLowerCase().includes('network') ? 'network' : 'user_error',
        error_message: error instanceof Error ? error.message : String(error),
      });
      
      throw error;
    }
  }, [isDepositFlowReady, executeDepositFlow, analytics, totalPortfolioValue, refreshAfterTransaction]);
  
  // ✅ SIMPLIFIED: Enhanced handleWithdraw using unified system
  const handleWithdraw = useCallback(async (usdAmount: number, token?: TokenInfo): Promise<boolean> => {
    console.log('🚀 Enhanced handleWithdraw called with USD amount:', usdAmount, 'target token:', token?.symbol);
    
    const withdrawStartTime = Date.now();
    
    // Validation checks
    if (!isWithdrawFlowReady) {
      throw new Error('Wallet or trading service not available. Please ensure your wallet is connected and try again.');
    }
    
    if (usdAmount <= 0) {
      throw new Error('Invalid amount: must be greater than 0');
    }

    if (usdAmount > perpBalance) {
      throw new Error('Insufficient balance');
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
      // Execute withdrawal using the enhanced flow
      const result = await executeWithdrawFlow({
        amount: usdAmount,
        targetToken,
        walletAddress: ''  // Will be handled by flow
      });
      
      // ✅ NEW: Trigger unified balance refresh after successful withdrawal
      if (result.success || result.partialSuccess?.withdrawalCompleted) {
        await refreshAfterTransaction('withdraw', usdAmount, result.withdrawSignature);
      }
      
      // Analytics tracking
      analytics.trackPerpsTradeAction({
        action: 'withdraw',
        market_symbol: 'FUNDING',
        amount_usd: usdAmount,
        success: result.success || !!result.partialSuccess?.withdrawalCompleted,
        execution_time_ms: Date.now() - withdrawStartTime,
        user_portfolio_value: totalPortfolioValue,
        error_type: result.success ? undefined : 'other',
        error_message: result.success ? undefined : result.error,
      });
        
      return result.success || !!result.partialSuccess?.withdrawalCompleted;
      
    } catch (error) {
      // Analytics for error
      analytics.trackPerpsTradeAction({
        action: 'withdraw',
        market_symbol: 'FUNDING',
        amount_usd: usdAmount,
        success: false,
        execution_time_ms: Date.now() - withdrawStartTime,
        error_type: error instanceof Error && error.message.toLowerCase().includes('network') ? 'network' : 'user_error',
        error_message: error instanceof Error ? error.message : String(error),
      });
      
      throw error;
    }
  }, [isWithdrawFlowReady, perpBalance, executeWithdrawFlow, analytics, totalPortfolioValue, refreshAfterTransaction]);
  
  return {
    // ✅ UNIFIED: Core balance data
    perpBalance,
    perpBalanceLoading,
    hasPerpUserAccount,
    totalPortfolioValue,
    freeCollateral,
    refreshBalance,
    
    // ✅ UNIFIED: Processing states
    isProcessingDeposit: isProcessingDepositFlow,
    isProcessingWithdraw: isProcessingWithdrawFlow,
    
    // ✅ UNIFIED: Flow states
    depositStateDescription,
    clearDepositState,
    withdrawStateDescription,
    clearWithdrawState,
    
    // ✅ UNIFIED: Actions
    handleDeposit,
    handleWithdraw,
    
    // ✅ UNIFIED: Token balances and prices
    walletBalances,
    actualSolBalance,
    actualUsdcBalance,
    actualSendBalance,
    solPrice,
    usdcPrice,
    sendPrice,
    
    // ✅ UNIFIED: Service readiness
    isDriftServiceReady,
    
    // Legacy compatibility
    marginRequirement: 0,
    unrealizedPnl: 0,
    unrealizedFundingPnl: 0
  };
}; 