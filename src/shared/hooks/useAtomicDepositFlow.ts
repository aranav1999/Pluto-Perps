/**
 * Atomic Deposit Flow Hook
 * 
 * Enhanced version of useDepositFlow that uses the atomic transaction system
 * for guaranteed reliability and coordinated state management.
 */

import { useCallback, useRef, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { AtomicDepositFlowManager, AtomicDepositParams, AtomicDepositResult } from '@/services/atomicDepositFlowManager';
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
  setDepositFlowState,
  setDepositFlowProgress,
  setDepositFlowError,
  clearDepositFlowError,
  DepositFlowState,
} from '@/shared/state/portfolio/reducer';

export interface UseAtomicDepositFlowResult {
  // Core functions
  executeDeposit: (params: AtomicDepositParams) => Promise<AtomicDepositResult>;
  cancelDeposit: () => Promise<void>;
  
  // State
  isReady: boolean;
  isExecuting: boolean;
  canStartNewDeposit: boolean;
  
  // Progress tracking
  currentProgress: number;
  currentStage: string;
  depositFlowState: DepositFlowState;
  
  // Error handling
  error: string | null;
  clearError: () => void;
  
  // Transaction management
  activeTransactions: any[];
  
  // System health
  systemHealthy: boolean;
}

/**
 * Hook for atomic deposit operations with guaranteed reliability
 */
export const useAtomicDepositFlow = (): UseAtomicDepositFlowResult => {
  const dispatch = useDispatch();
  const { driftService, signTransaction } = useDrift();
  const { user } = usePrivy();
  
  // Redux state
  const walletAddress = useSelector((state: RootState) => state.auth.address);
  const depositFlowState = useSelector((state: RootState) => state.portfolio.depositFlowState);
  const depositFlowProgress = useSelector((state: RootState) => state.portfolio.depositFlowProgress);
  const depositFlowError = useSelector((state: RootState) => state.portfolio.depositFlowError);
  const activeTransactions = useSelector((state: RootState) => 
    walletAddress ? selectActiveTransactionsByWallet(state, walletAddress) : []
  );
  const canStartNewTransaction = useSelector(selectCanStartNewTransaction);
  
  // Refs for managers and state
  const transactionContextRef = useRef<TransactionContext | null>(null);
  const flowManagerRef = useRef<AtomicDepositFlowManager | null>(null);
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
        flowManagerRef.current = new AtomicDepositFlowManager(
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
        dispatch(setDepositFlowState('validating'));
        dispatch(setDepositFlowProgress(10));
        break;
        
      case 'VALIDATION_COMPLETED':
        if (data?.validationResult?.success) {
          dispatch(setDepositFlowState('checking_account'));
          dispatch(setDepositFlowProgress(30));
        } else {
          dispatch(setDepositFlowState('failed'));
          dispatch(setDepositFlowError({
            error: 'Validation failed',
            errorType: 'VALIDATION_FAILED',
            canRetry: true,
          }));
        }
        break;
        
      case 'EXECUTION_STARTED':
        // Determine if this is a swap or direct deposit
        const isDirectUSDC = data?.details?.isDirectUSDC;
        dispatch(setDepositFlowState(isDirectUSDC ? 'depositing' : 'swapping'));
        dispatch(setDepositFlowProgress(50));
        break;
        
      case 'EXECUTION_COMPLETED':
        dispatch(setDepositFlowState('depositing'));
        dispatch(setDepositFlowProgress(70));
        break;
        
      case 'STATE_UPDATE_STARTED':
        dispatch(setDepositFlowState('depositing'));
        dispatch(setDepositFlowProgress(90));
        break;
        
      case 'TRANSACTION_COMPLETED':
        dispatch(setDepositFlowState('completed'));
        dispatch(setDepositFlowProgress(100));
        
        // Trigger coordinated state refresh
        if (walletAddress) {
          dispatch(triggerBalanceRefresh({
            walletAddress,
            transactionType: 'deposit',
          }));
        }
        break;
        
      case 'TRANSACTION_FAILED':
        dispatch(setDepositFlowState('failed'));
        dispatch(setDepositFlowError({
          error: data?.error?.message || 'Transaction failed',
          errorType: data?.error?.code || 'UNKNOWN_ERROR',
          canRetry: data?.error?.recoverable !== false,
        }));
        break;
    }
  }, [dispatch, walletAddress]);
  
  /**
   * Execute atomic deposit operation
   */
  const executeDeposit = useCallback(async (params: AtomicDepositParams): Promise<AtomicDepositResult> => {
    if (!flowManagerRef.current || !walletAddress) {
      throw new Error('Deposit flow not ready');
    }
    
    if (!canStartNewTransaction) {
      throw new Error('Cannot start new transaction - system busy or unhealthy');
    }
    
    console.log('🚀 useAtomicDepositFlow: Starting atomic deposit');
    
    // Clear any previous errors
    dispatch(clearDepositFlowError());
    
    try {
      // Start transaction tracking
      const transactionId = `deposit-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      currentTransactionIdRef.current = transactionId;
      
      dispatch(startTransaction({
        id: transactionId,
        type: 'deposit',
        walletAddress,
        metadata: {
          amount: params.amount,
          token: params.token.symbol,
          isDirectUSDC: params.token.symbol === 'USDC',
        },
      }));
      
      // Execute atomic deposit
      const result = await flowManagerRef.current.executeAtomicDeposit({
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
          code: 'DEPOSIT_ERROR',
          message: result.error || 'Unknown error',
          recoverable: result.canRetry !== false,
          rollbackSuccessful: false, // Will be updated by transaction context
        },
      }));
      
      console.log(result.success ? '✅' : '❌', 'useAtomicDepositFlow: Deposit completed', {
        success: result.success,
        transactionId: result.transactionId,
      });
      
      return result;
      
    } catch (error) {
      console.error('❌ useAtomicDepositFlow: Deposit failed', error);
      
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
   * Cancel current deposit operation
   */
  const cancelDeposit = useCallback(async (): Promise<void> => {
    if (!flowManagerRef.current) return;
    
    console.log('🛑 useAtomicDepositFlow: Cancelling deposit');
    
    try {
      await flowManagerRef.current.cancelOperation();
      
      // Reset state
      dispatch(setDepositFlowState('idle'));
      dispatch(setDepositFlowProgress(0));
      dispatch(clearDepositFlowError());
      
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
      console.error('❌ useAtomicDepositFlow: Cancel failed', error);
    } finally {
      currentTransactionIdRef.current = null;
    }
  }, [dispatch]);
  
  /**
   * Clear error state
   */
  const clearError = useCallback(() => {
    dispatch(clearDepositFlowError());
  }, [dispatch]);
  
  // Derived state
  const isReady = Boolean(
    flowManagerRef.current && 
    driftService && 
    signTransaction && 
    walletAddress
  );
  
  const isExecuting = activeTransactions.some(tx => tx.type === 'deposit');
  const currentProgress = depositFlowProgress;
  const currentStage = depositFlowState;
  const error = depositFlowError;
  const systemHealthy = canStartNewTransaction;
  
  return {
    // Core functions
    executeDeposit,
    cancelDeposit,
    
    // State
    isReady,
    isExecuting,
    canStartNewDeposit: isReady && canStartNewTransaction && !isExecuting,
    
    // Progress tracking
    currentProgress,
    currentStage,
    depositFlowState,
    
    // Error handling
    error,
    clearError,
    
    // Transaction management
    activeTransactions,
    
    // System health
    systemHealthy,
  };
};