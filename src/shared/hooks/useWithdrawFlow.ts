import { useEffect, useRef, useCallback, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useAppDispatch } from '@/shared/hooks';
import { RootState } from '@/shared/state/store';
import { 
  setWithdrawFlowState, 
  setWithdrawFlowError, 
  clearWithdrawFlowState, 
  setWithdrawFlowProgress,
  markPerpOperationCompleted,
  refreshAllBalancesAfterPerpOperation
} from '@/shared/state/portfolio/reducer';
import { 
  WithdrawFlowManager, 
  WithdrawParams, 
  WithdrawResult, 
  WithdrawFlowError,
  WithdrawFlowServices
} from '@/services/withdrawFlowManager';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { showSuccessNotification, showErrorNotification } from '@/shared/state/notification/reducer';
import { refreshPerpBalance } from '@/shared/state/portfolio/reducer';

/**
 * Enhanced withdrawal flow hook that provides a clean interface for withdrawal operations
 * 
 * Features:
 * - Centralized state management via Redux
 * - Automatic error handling and classification
 * - Progress tracking and UI feedback
 * - Clean lifecycle management
 * - Toast notifications with proper UX
 */
export const useWithdrawFlow = () => {
  const dispatch = useAppDispatch();
  const { publicKey, signTransaction } = useWallet();
  const { driftService } = useDrift();
  
  // Redux state
  const {
    withdrawFlowState,
    withdrawFlowProgress,
    withdrawFlowError,
    withdrawFlowErrorType,
    withdrawFlowCanRetry
  } = useSelector((state: RootState) => state.portfolio);
  
  // Manager instance ref
  const managerRef = useRef<WithdrawFlowManager | null>(null);
  
  // Current operation ref for cleanup
  const currentOperationRef = useRef<Promise<WithdrawResult> | null>(null);
  
  /**
   * Initialize the WithdrawFlowManager when dependencies are ready
   */
  const initializeManager = useCallback((): WithdrawFlowManager | null => {
    if (!driftService || !signTransaction || !publicKey) {
      return null;
    }
    
    const services: WithdrawFlowServices = {
      driftService,
      signTransaction,
      walletAddress: publicKey.toString()
    };
    
    const manager = new WithdrawFlowManager(services);
    
    // Set up event listeners
    manager.on('stateChange', (state, context) => {
      console.log('🔄 WithdrawFlow: State changed', { state, context });
      dispatch(setWithdrawFlowState({ 
        state, 
        progress: context.progress,
        currentStep: context.currentStep 
      }));
    });
    
    manager.on('progress', (progress, step) => {
      console.log('📊 WithdrawFlow: Progress updated', { progress, step });
      dispatch(setWithdrawFlowProgress(progress));
    });
    
    manager.on('error', (error: WithdrawFlowError) => {
      console.error('❌ WithdrawFlow: Error occurred', error);
      dispatch(setWithdrawFlowError({
        error: error.userMessage,
        errorType: error.type,
        canRetry: error.isRetryable
      }));
      
      // Show notifications for different error types
      if (error.type === 'SWAP_FAILED' && error.userMessage.includes('USDC withdrawal was successful')) {
        dispatch(showErrorNotification({
          message: `Partial Success: ${error.userMessage}`
        }));
      } else if (error.isRetryable) {
        dispatch(showErrorNotification({
          message: `Transaction Failed: ${error.userMessage}${error.suggestedAction ? ` ${error.suggestedAction}` : ''}`
        }));
      } else {
        dispatch(showErrorNotification({
          message: `Transaction Failed: ${error.userMessage}`
        }));
      }
    });
    
    manager.on('aborted', () => {
      console.log('🛑 WithdrawFlow: Operation aborted');
      dispatch(clearWithdrawFlowState());
    });
    
    // ✅ ENHANCED: Handle balance refresh requests with comprehensive refresh (same as deposit flow)
    manager.on('balanceRefreshRequested', async (data) => {
      console.log('🔄 WithdrawFlow: Comprehensive balance refresh requested', data);
      try {
        // ✅ ENHANCED: Use comprehensive refresh to update both spot and perp balances (same as deposit)
        await dispatch(refreshAllBalancesAfterPerpOperation(data.walletAddress));
        console.log('✅ WithdrawFlow: Comprehensive balance refresh completed (spot + perp)');
      } catch (error) {
        console.warn('⚠️ WithdrawFlow: Balance refresh failed:', error);
      }
    });
    
    return manager;
  }, [driftService, signTransaction, publicKey, dispatch]);
  
  /**
   * Execute withdrawal with the specified parameters
   */
  const executeWithdraw = useCallback(async (params: WithdrawParams): Promise<WithdrawResult> => {
    console.log('🚀 useWithdrawFlow: Starting withdrawal execution', params);
    
    // Clear any previous state
    dispatch(clearWithdrawFlowState());
    
    // Initialize manager
    const manager = initializeManager();
    if (!manager) {
      const error = 'Wallet or trading service not available. Please ensure your wallet is connected and try again.';
      dispatch(setWithdrawFlowError({
        error,
        errorType: 'SERVICE_UNAVAILABLE',
        canRetry: true
      }));
      return { success: false, error, canRetry: true };
    }
    
    managerRef.current = manager;
    
    try {
      // Store the operation promise for potential cleanup
      const operationPromise = manager.executeWithdraw(params);
      currentOperationRef.current = operationPromise;
      
      const result = await operationPromise;
      
      if (result.success) {
        console.log('✅ useWithdrawFlow: Withdrawal completed successfully', result);
        
        // Show success notification
        dispatch(showSuccessNotification({
          message: `Successfully withdrew ${result.finalAmount?.toFixed(2)} USDC`
        }));
        
        // ✅ ENHANCED: Trigger comprehensive balance refresh immediately for optimal UX
        console.log('🔄 useWithdrawFlow: Triggering immediate comprehensive balance refresh...');
        dispatch(refreshAllBalancesAfterPerpOperation(params.walletAddress));
        
        // Also mark perp operation as completed for cache invalidation
        dispatch(markPerpOperationCompleted({
          operationType: 'withdraw',
          amount: params.amount
        }));
        
        console.log('✅ useWithdrawFlow: Comprehensive refresh initiated for immediate UX update');
        
        // Clear state after success
        setTimeout(() => {
          dispatch(clearWithdrawFlowState());
        }, 1000);
        
      } else {
        console.error('❌ useWithdrawFlow: Withdrawal failed', result);
        

      }
      
      return result;
      
    } catch (error) {
      console.error('💥 useWithdrawFlow: Unexpected error during withdrawal', error);
      
      const errorMessage = error instanceof Error ? error.message : 'An unexpected error occurred during withdrawal';
      dispatch(setWithdrawFlowError({
        error: errorMessage,
        errorType: 'SERVICE_UNAVAILABLE',
        canRetry: true
      }));
      
      return { 
        success: false, 
        error: errorMessage, 
        canRetry: true 
      };
      
    } finally {
      currentOperationRef.current = null;
      if (managerRef.current) {
        managerRef.current.cleanup();
        managerRef.current = null;
      }
    }
  }, [initializeManager, dispatch]);
  
  /**
   * Cancel the current withdrawal operation
   */
  const cancelWithdraw = useCallback(() => {
    console.log('🛑 useWithdrawFlow: Cancelling withdrawal operation');
    
    if (managerRef.current) {
      managerRef.current.abort();
    }
    
    dispatch(clearWithdrawFlowState());
    
    dispatch(showErrorNotification({
      message: 'Withdrawal operation has been cancelled'
    }));
  }, [dispatch]);
  
  /**
   * Retry the last failed operation
   */
  const retryWithdraw = useCallback(async (): Promise<WithdrawResult | null> => {
    if (!withdrawFlowCanRetry) {
      console.warn('⚠️ useWithdrawFlow: Cannot retry - operation not retryable');
      return null;
    }
    
    console.log('🔄 useWithdrawFlow: Retrying withdrawal operation');
    
    // Clear error state
    dispatch(clearWithdrawFlowState());
    
    dispatch(showSuccessNotification({
      message: 'Retrying withdrawal operation...'
    }));
    
    // Note: We don't have the original params here, so the UI component
    // should call executeWithdraw again with the same params
    return null;
  }, [withdrawFlowCanRetry, dispatch]);
  
  /**
   * Clear withdrawal state manually
   */
  const clearState = useCallback(() => {
    dispatch(clearWithdrawFlowState());
  }, [dispatch]);
  
  /**
   * Check if services are available
   */
  const isReady = useMemo(() => {
    return !!(driftService && publicKey);
  }, [driftService, publicKey]);
  
  /**
   * Get user-friendly state description
   */
  const getStateDescription = useCallback(() => {
    switch (withdrawFlowState) {
      case 'idle':
        return null;
      case 'validating':
        return 'Validating withdrawal...';
      case 'withdrawing_usdc':
        return 'Processing withdrawal...';
      case 'confirming_withdraw':
        return 'Confirming transaction...';

      case 'completed':
        return 'Withdrawal completed!';
      case 'failed':
        return 'Withdrawal failed';
      case 'recovering':
        return 'Retrying withdrawal...';
      default:
        return null;
    }
  }, [withdrawFlowState]);
  
  /**
   * Check if operation is in progress
   */
  const isProcessing = useMemo(() => {
    return ['validating', 'withdrawing_usdc', 'confirming_withdraw', 'recovering'].includes(withdrawFlowState);
  }, [withdrawFlowState]);
  
  /**
   * Check if operation completed successfully
   */
  const isCompleted = useMemo(() => {
    return withdrawFlowState === 'completed';
  }, [withdrawFlowState]);
  
  /**
   * Check if operation failed
   */
  const hasFailed = useMemo(() => {
    return withdrawFlowState === 'failed';
  }, [withdrawFlowState]);
  
  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (managerRef.current) {
        managerRef.current.cleanup();
      }
    };
  }, []);
  
  return {
    // Core functions
    executeWithdraw,
    cancelWithdraw,
    retryWithdraw,
    clearState,
    
    // State
    withdrawFlowState,
    withdrawFlowProgress,
    withdrawFlowError,
    withdrawFlowErrorType,
    withdrawFlowCanRetry,
    
    // Computed state
    isReady,
    isProcessing,
    isCompleted,
    hasFailed,
    stateDescription: getStateDescription(),
    
    // Utils
    canRetry: withdrawFlowCanRetry && hasFailed,
  };
}; 