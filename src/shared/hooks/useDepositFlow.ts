import { useEffect, useRef, useCallback, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useAppDispatch } from '@/shared/hooks';
import { RootState } from '@/shared/state/store';
import { 
  setDepositFlowState, 
  setDepositFlowError, 
  clearDepositFlowState, 
  setDepositFlowProgress,
  markPerpOperationCompleted
} from '@/shared/state/portfolio/reducer';
import { 
  DepositFlowManager, 
  DepositParams, 
  DepositResult, 
  DepositFlowError,
  DepositFlowServices
} from '@/services/depositFlowManager';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { showSuccessNotification, showErrorNotification } from '@/shared/state/notification/reducer';
import { fetchTokenBalance } from '@/modules/data-module/services/tokenService';
import { refreshPerpBalance } from '@/shared/state/portfolio/reducer';

/**
 * Enhanced deposit flow hook that provides a clean interface for deposit operations
 * 
 * Features:
 * - Centralized state management via Redux
 * - Automatic error handling and classification
 * - Progress tracking and UI feedback
 * - Clean lifecycle management
 * - Toast notifications with proper UX
 */
export const useDepositFlow = () => {
  const dispatch = useAppDispatch();
  const { publicKey, signTransaction } = useWallet();
  const { driftService } = useDrift();
  
  // Redux state - we'll need to add these to the portfolio reducer
  const {
    depositFlowState,
    depositFlowProgress,
    depositFlowError,
    depositFlowErrorType,
    depositFlowCanRetry
  } = useSelector((state: RootState) => state.portfolio);
  
  // Manager instance ref
  const managerRef = useRef<DepositFlowManager | null>(null);
  
  // Current operation ref for cleanup
  const currentOperationRef = useRef<Promise<DepositResult> | null>(null);
  
  /**
   * Initialize the DepositFlowManager when dependencies are ready
   */
  const initializeManager = useCallback((): DepositFlowManager | null => {
    if (!driftService || !signTransaction || !publicKey) {
      return null;
    }
    
    const services: DepositFlowServices = {
      driftService,
      signTransaction,
      walletAddress: publicKey.toString(),
      fetchTokenBalance
    };
    
    const manager = new DepositFlowManager(services);
    
    // Set up event listeners
    manager.on('stateChange', (state, context) => {
      console.log('🔄 DepositFlow: State changed', { state, context });
      dispatch(setDepositFlowState({ 
        state, 
        progress: context.progress,
        currentStep: context.currentStep 
      }));
    });
    
    manager.on('progress', (progress, step) => {
      console.log('📊 DepositFlow: Progress updated', { progress, step });
      dispatch(setDepositFlowProgress(progress));
    });
    
    manager.on('error', (error: DepositFlowError) => {
      console.error('❌ DepositFlow: Error occurred', error);
      dispatch(setDepositFlowError({
        error: error.message,
        errorType: error.code,
        canRetry: ['NETWORK_ERROR', 'TIMEOUT', 'SERVICE_UNAVAILABLE'].includes(error.code)
      }));
      
      // Show error notification with special handling for account creation required
      if (error.code === 'ACCOUNT_CREATION_REQUIRED') {
        dispatch(showErrorNotification({
          message: error.message // Show the full helpful message
        }));
      } else {
        dispatch(showErrorNotification({
          message: `Deposit Failed: ${error.message}`
        }));
      }
    });
    
    // ✅ ADDED: Handle balance refresh requests
    manager.on('balanceRefreshRequested', async (data) => {
      console.log('🔄 DepositFlow: Balance refresh requested', data);
      try {
        await dispatch(refreshPerpBalance(data.walletAddress));
        console.log('✅ DepositFlow: Balance refresh completed');
      } catch (error) {
        console.warn('⚠️ DepositFlow: Balance refresh failed:', error);
      }
    });
    
    return manager;
  }, [driftService, signTransaction, publicKey, dispatch]);
  
  /**
   * Execute deposit with the specified parameters
   */
  const executeDeposit = useCallback(async (params: DepositParams): Promise<DepositResult> => {
    console.log('🚀 useDepositFlow: Starting deposit execution', params);
    
    // Clear any previous state
    dispatch(clearDepositFlowState());
    
    // Initialize manager
    const manager = initializeManager();
    if (!manager) {
      const error = 'Wallet or trading service not available. Please ensure your wallet is connected and try again.';
      dispatch(setDepositFlowError({
        error,
        errorType: 'SERVICE_UNAVAILABLE',
        canRetry: true
      }));
      return { success: false, error, canRetry: true };
    }
    
    managerRef.current = manager;
    
    try {
      // Store the operation promise for potential cleanup
      const operationPromise = manager.executeDeposit(params);
      currentOperationRef.current = operationPromise;
      
      const result = await operationPromise;
      
      if (result.success) {
        console.log('✅ useDepositFlow: Deposit completed successfully', result);
        
        // Show success notification
        const isDirectUSDC = params.token.symbol === 'USDC';
        dispatch(showSuccessNotification({
          message: isDirectUSDC 
            ? `Successfully deposited ${params.amount} USDC` 
            : `Successfully deposited and swapped ${params.amount} ${params.token.symbol} to USDC`
        }));
        
        // Mark perp operation as completed to trigger balance refresh
        dispatch(markPerpOperationCompleted({
          operationType: 'deposit',
          amount: params.amount
        }));
        
        // Clear state after success
        setTimeout(() => {
          dispatch(clearDepositFlowState());
        }, 1000);
        
      } else {
        console.error('❌ useDepositFlow: Deposit failed', result);
      }
      
      return result;
      
    } catch (error) {
      console.error('💥 useDepositFlow: Unexpected error during deposit', error);
      
      const errorMessage = error instanceof Error ? error.message : 'An unexpected error occurred during deposit';
      dispatch(setDepositFlowError({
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
   * Cancel the current deposit operation
   */
  const cancelDeposit = useCallback(() => {
    console.log('🛑 useDepositFlow: Cancelling deposit operation');
    
    dispatch(clearDepositFlowState());
    
    dispatch(showErrorNotification({
      message: 'Deposit operation has been cancelled'
    }));
  }, [dispatch]);
  
  /**
   * Clear deposit state manually
   */
  const clearState = useCallback(() => {
    dispatch(clearDepositFlowState());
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
    switch (depositFlowState) {
      case 'idle':
        return null;
      case 'validating':
        return 'Validating deposit...';
      case 'checking_account':
        return 'Checking account...';
      case 'creating_account':
        return 'Creating account...';
      case 'swapping':
        return 'Processing deposit...'; // Hide swapping details
      case 'depositing':
        return 'Finalizing deposit...';
      case 'completed':
        return 'Deposit completed!';
      case 'failed':
        return 'Deposit failed';
      default:
        return null;
    }
  }, [depositFlowState]);
  
  /**
   * Check if operation is in progress
   */
  const isProcessing = useMemo(() => {
    return ['validating', 'checking_account', 'creating_account', 'swapping', 'depositing'].includes(depositFlowState);
  }, [depositFlowState]);
  
  /**
   * Check if operation completed successfully
   */
  const isCompleted = useMemo(() => {
    return depositFlowState === 'completed';
  }, [depositFlowState]);
  
  /**
   * Check if operation failed
   */
  const hasFailed = useMemo(() => {
    return depositFlowState === 'failed';
  }, [depositFlowState]);
  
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
    executeDeposit,
    cancelDeposit,
    clearState,
    
    // State
    depositFlowState: depositFlowState || 'idle',
    depositFlowProgress: depositFlowProgress || 0,
    depositFlowError,
    depositFlowErrorType,
    depositFlowCanRetry,
    
    // Computed state
    isReady,
    isProcessing,
    isCompleted,
    hasFailed,
    stateDescription: getStateDescription(),
    
    // Utils
    canRetry: depositFlowCanRetry && hasFailed,
  };
}; 