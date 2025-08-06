/**
 * Atomic Withdraw Flow Hook
 * 
 * Enhanced version of useWithdrawFlow that uses the atomic transaction system
 * for guaranteed reliability and coordinated state management.
 */

import { useCallback, useRef, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { AtomicWithdrawFlowManager, AtomicWithdrawParams, AtomicWithdrawResult } from '@/services/atomicWithdrawFlowManager';
import { TransactionContext } from '@/shared/services/transactionContext/TransactionContext';
import { StateCoordinator } from '@/shared/services/stateCoordinator';
import { useDrift } from '@/shared/hooks/useDrift';
import { usePrivy } from '@privy-io/react-native';
import { RootState } from '@/shared/state/store';
import {
  startTransaction,
  updateTransactionProgress,
  completeTransaction,
  triggerBalanceRefresh,
  selectActiveTransactionsByWallet,
  selectCanStartNewTransaction,
} from '@/shared/state/atomicTransactions';
import {
  setWithdrawFlowState,
  setWithdrawFlowProgress,
  setWithdrawFlowError,
  clearWithdrawFlowError,
  WithdrawFlowState,
} from '@/shared/state/portfolio/reducer';

export interface UseAtomicWithdrawFlowResult {
  // Core functions
  executeWithdraw: (params: AtomicWithdrawParams) => Promise<AtomicWithdrawResult>;
  cancelWithdraw: () => Promise<void>;
  
  // State
  isReady: boolean;
  isExecuting: boolean;
  canStartNewWithdraw: boolean;
  
  // Progress tracking
  currentProgress: number;
  currentStage: string;
  withdrawFlowState: WithdrawFlowState;
  
  // Error handling
  error: string | null;
  clearError: () => void;
  
  // Transaction management
  activeTransactions: any[];
  
  // System health
  systemHealthy: boolean;
}

/**
 * Hook for atomic withdraw operations with guaranteed reliability
 */
export const useAtomicWithdrawFlow = (): UseAtomicWithdrawFlowResult => {
  const dispatch = useDispatch();
  const { driftService, signTransaction } = useDrift();
  const { user } = usePrivy();
  
  // Redux state
  const walletAddress = useSelector((state: RootState) => state.auth.address);
  const withdrawFlowState = useSelector((state: RootState) => state.portfolio.withdrawFlowState);
  const withdrawFlowProgress = useSelector((state: RootState) => state.portfolio.withdrawFlowProgress);
  const withdrawFlowError = useSelector((state: RootState) => state.portfolio.withdrawFlowError);
  const activeTransactions = useSelector((state: RootState) => 
    walletAddress ? selectActiveTransactionsByWallet(state, walletAddress) : []
  );
  const canStartNewTransaction = useSelector(selectCanStartNewTransaction);
  
  // Refs for managers and state
  const transactionContextRef = useRef<TransactionContext | null>(null);
  const flowManagerRef = useRef<AtomicWithdrawFlowManager | null>(null);
  const stateCoordinatorRef = useRef<StateCoordinator | null>(null);
  const currentTransactionIdRef = useRef<string | null>(null);
  
  // Initialize managers
  useEffect(() => {
    if (driftService && signTransaction && walletAddress) {
      // Initialize transaction context
      if (!transactionContextRef.current) {
        transactionContextRef.current = new TransactionContext({
          maxConcurrentTransactions: 2,
          enableTelemetry: true,
          enableDetailedLogging: process.env.NODE_ENV === 'development',
        });
        
        // Listen to transaction events for progress updates
        transactionContextRef.current.on('transactionEvent', (event) => {
          handleTransactionEvent(event);
        });
      }
      
      // Initialize flow manager
      if (!flowManagerRef.current) {
        flowManagerRef.current = new AtomicWithdrawFlowManager(
          { driftService, signTransaction, walletAddress },
          transactionContextRef.current
        );
      }
      
      // Initialize state coordinator
      if (!stateCoordinatorRef.current) {
        stateCoordinatorRef.current = StateCoordinator.getInstance({
          enableLogging: process.env.NODE_ENV === 'development',
        });
      }
    }
    
    return () => {
      // Cleanup on unmount
      if (flowManagerRef.current) {
        flowManagerRef.current.cleanup();
        flowManagerRef.current = null;
      }
      if (transactionContextRef.current) {
        transactionContextRef.current.cleanup();
        transactionContextRef.current = null;
      }
    };
  }, [driftService, signTransaction, walletAddress]);
  
  /**
   * Handle transaction events for progress tracking
   */
  const handleTransactionEvent = useCallback((event: any) => {
    const { transactionId, event: eventType, data } = event;
    
    if (transactionId !== currentTransactionIdRef.current) return;
    
    switch (eventType) {
      case 'TRANSACTION_STARTED':
        dispatch(setWithdrawFlowState('validating'));
        dispatch(setWithdrawFlowProgress(10));
        break;
        
      case 'VALIDATION_COMPLETED':
        if (data?.validationResult?.success) {
          dispatch(setWithdrawFlowState('withdrawing_usdc'));
          dispatch(setWithdrawFlowProgress(30));
        } else {
          dispatch(setWithdrawFlowState('failed'));
          dispatch(setWithdrawFlowError({
            error: 'Validation failed',
            errorType: 'VALIDATION_FAILED',
            canRetry: true,
          }));
        }
        break;
        
      case 'EXECUTION_STARTED':
        dispatch(setWithdrawFlowState('withdrawing_usdc'));
        dispatch(setWithdrawFlowProgress(50));
        break;
        
      case 'EXECUTION_COMPLETED':
        dispatch(setWithdrawFlowState('swapping_token'));
        dispatch(setWithdrawFlowProgress(70));
        break;
        
      case 'STATE_UPDATE_STARTED':
        dispatch(setWithdrawFlowState('confirming_swap'));
        dispatch(setWithdrawFlowProgress(90));
        break;
        
      case 'TRANSACTION_COMPLETED':
        dispatch(setWithdrawFlowState('completed'));
        dispatch(setWithdrawFlowProgress(100));
        
        // Trigger coordinated state refresh
        if (walletAddress) {
          dispatch(triggerBalanceRefresh({
            walletAddress,
            transactionType: 'withdraw',
          }));
        }
        break;
        
      case 'TRANSACTION_FAILED':
        dispatch(setWithdrawFlowState('failed'));
        dispatch(setWithdrawFlowError({
          error: data?.error?.message || 'Transaction failed',
          errorType: data?.error?.code || 'UNKNOWN_ERROR',
          canRetry: data?.error?.recoverable !== false,
        }));
        break;
    }
  }, [dispatch, walletAddress]);
  
  /**
   * Execute atomic withdraw operation
   */
  const executeWithdraw = useCallback(async (params: AtomicWithdrawParams): Promise<AtomicWithdrawResult> => {
    if (!flowManagerRef.current || !walletAddress) {
      throw new Error('Withdraw flow not ready');
    }
    
    if (!canStartNewTransaction) {
      throw new Error('Cannot start new transaction - system busy or unhealthy');
    }
    
    console.log('🚀 useAtomicWithdrawFlow: Starting atomic withdraw');
    
    // Clear any previous errors
    dispatch(clearWithdrawFlowError());
    
    try {
      // Start transaction tracking
      const transactionId = `withdraw-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      currentTransactionIdRef.current = transactionId;
      
      dispatch(startTransaction({
        id: transactionId,
        type: 'withdraw',
        walletAddress,
        metadata: {
          amount: params.amount,
          targetToken: params.targetToken?.symbol,
        },
      }));
      
      // Execute atomic withdraw
      const result = await flowManagerRef.current.executeAtomicWithdraw({
        ...params,
        walletAddress,
      });
      
      // Complete transaction tracking
      dispatch(completeTransaction({
        id: transactionId,
        status: result.success ? 'completed' : 'failed',
        endTime: Date.now(),
        totalDuration: result.stageTimings.total || 0,
        finalStateChanges: result.finalStateChanges,
        error: result.success ? undefined : {
          code: result.errorType || 'UNKNOWN_ERROR',
          message: result.error || 'Unknown error',
          recoverable: result.canRetry !== false,
          rollbackSuccessful: false, // Will be updated by transaction context
        },
      }));
      
      console.log(result.success ? '✅' : '❌', 'useAtomicWithdrawFlow: Withdraw completed', {
        success: result.success,
        transactionId: result.transactionId,
      });
      
      return result;
      
    } catch (error) {
      console.error('❌ useAtomicWithdrawFlow: Withdraw failed', error);
      
      // Complete transaction tracking with error
      if (currentTransactionIdRef.current) {
        dispatch(completeTransaction({
          id: currentTransactionIdRef.current,
          status: 'failed',
          endTime: Date.now(),
          totalDuration: 0,
          finalStateChanges: {},
          error: {
            code: 'EXECUTION_ERROR',
            message: error.message || 'Unknown error',
            recoverable: true,
            rollbackSuccessful: false,
          },
        }));
      }
      
      throw error;
    } finally {
      currentTransactionIdRef.current = null;
    }
  }, [dispatch, walletAddress, canStartNewTransaction]);
  
  /**
   * Cancel current withdraw operation
   */
  const cancelWithdraw = useCallback(async (): Promise<void> => {
    if (!flowManagerRef.current) return;
    
    console.log('🛑 useAtomicWithdrawFlow: Cancelling withdraw');
    
    try {
      await flowManagerRef.current.cancelOperation();
      
      // Reset state
      dispatch(setWithdrawFlowState('idle'));
      dispatch(setWithdrawFlowProgress(0));
      dispatch(clearWithdrawFlowError());
      
      if (currentTransactionIdRef.current) {
        dispatch(completeTransaction({
          id: currentTransactionIdRef.current,
          status: 'rolled_back',
          endTime: Date.now(),
          totalDuration: 0,
          finalStateChanges: {},
        }));
      }
      
    } catch (error) {
      console.error('❌ useAtomicWithdrawFlow: Cancel failed', error);
    } finally {
      currentTransactionIdRef.current = null;
    }
  }, [dispatch]);
  
  /**
   * Clear error state
   */
  const clearError = useCallback(() => {
    dispatch(clearWithdrawFlowError());
  }, [dispatch]);
  
  // Derived state
  const isReady = Boolean(
    flowManagerRef.current && 
    driftService && 
    signTransaction && 
    walletAddress
  );
  
  const isExecuting = activeTransactions.some(tx => tx.type === 'withdraw');
  const currentProgress = withdrawFlowProgress;
  const currentStage = withdrawFlowState;
  const error = withdrawFlowError;
  const systemHealthy = canStartNewTransaction;
  
  return {
    // Core functions
    executeWithdraw,
    cancelWithdraw,
    
    // State
    isReady,
    isExecuting,
    canStartNewWithdraw: isReady && canStartNewTransaction && !isExecuting,
    
    // Progress tracking
    currentProgress,
    currentStage,
    withdrawFlowState,
    
    // Error handling
    error,
    clearError,
    
    // Transaction management
    activeTransactions,
    
    // System health
    systemHealthy,
  };
};