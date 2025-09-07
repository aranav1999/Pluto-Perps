// src/modules/drift/hooks/useDriftClient.ts
import { useEffect, useRef, useCallback, useMemo } from 'react';
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useReduxHooks';
import { 
  selectDriftServiceInfo,
  selectCanInitializeDriftService,
  initializeDriftService,
  cleanupDriftService,
  resetDriftService,
  updateUserAccountStatus
} from '@/shared/state/driftService';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { DriftService } from '@/shared/services/driftService';
import { driftBackgroundInitializer } from '@/shared/services/driftBackgroundInitializer';

export const useDrift = () => {
  const { connected, wallet, signTransaction, signAllTransactions, signMessage, address, isPrivyReady } = useWallet();
  const dispatch = useAppDispatch();
  
  // Get drift service state from Redux
  const driftServiceInfo = useAppSelector(selectDriftServiceInfo);
  const canInitialize = useAppSelector(selectCanInitializeDriftService);
  
  // Keep a stable reference to the drift service instance
  const driftServiceRef = useRef<DriftService | null>(null);
  
  // Track if we've notified background initializer
  const notifiedBackgroundInitRef = useRef(false);
  
  // Get the actual drift service instance when ready
  useEffect(() => {
    if (driftServiceInfo.isReady && !driftServiceRef.current) {
      const service = unifiedDriftManager.getDriftService();
      driftServiceRef.current = service || null;
    } else if (!driftServiceInfo.isReady) {
      driftServiceRef.current = null;
      // ✅ FIX: Reset notification flag when service becomes not ready (for recovery scenarios)
      notifiedBackgroundInitRef.current = false;
    }
  }, [driftServiceInfo.isReady]);

  // ✅ COORDINATION FIX: Register initialization completion callback
  useEffect(() => {
    if (!address || driftServiceInfo.isReady) return;

    const initializationCallback = (success: boolean, payload?: any) => {
      if (success && payload) {
        console.log('📊 useDrift: Initialization completed via callback, updating Redux state');
        // Proper Redux action dispatch instead of direct state manipulation
        dispatch(initializeDriftService.fulfilled(payload, '', { walletAddress: payload.walletAddress }));
      }
    };

    console.log('📊 useDrift: Registering initialization completion callback');
    unifiedDriftManager.setInitializationCallback(initializationCallback);
    
    return () => {
      console.log('📊 useDrift: Removing initialization completion callback');
      unifiedDriftManager.removeInitializationCallback(initializationCallback);
    };
  }, [address, dispatch, driftServiceInfo.isReady]);

  // Notify background initializer when wallet is ready AND Privy is ready
  useEffect(() => {
    if (!address || !connected || !wallet || !signTransaction) {
      notifiedBackgroundInitRef.current = false;
      return;
    }

    // ✅ FIX: More resilient Privy readiness check with retry mechanism
    const initializeDriftWhenReady = async () => {
      // If Privy is not ready, wait a bit before retrying (for app resume scenarios)
      if (!isPrivyReady) {
        console.log('📊 useDrift: Waiting for Privy to be ready before initializing drift...');
        notifiedBackgroundInitRef.current = false;
        
        // ✅ FIX: For app resume scenarios, wait a bit and retry
        setTimeout(() => {
          // Re-check Privy readiness after a short delay
          if (isPrivyReady && address && connected && wallet && signTransaction) {
            console.log('📊 useDrift: Privy became ready after delay, proceeding with initialization');
            if (!notifiedBackgroundInitRef.current && 'publicKey' in wallet && wallet.publicKey) {
              notifiedBackgroundInitRef.current = true;
              driftBackgroundInitializer.onWalletReady(
                address,
                wallet,
                signTransaction,
                signAllTransactions,
                signMessage
              );
            }
          }
        }, 1000); // 1 second delay for app resume scenarios
        return;
      }

      // Check if already notified
      if (notifiedBackgroundInitRef.current) {
        return;
      }

      // Check if wallet is a StandardWallet with publicKey
      if ('publicKey' in wallet && wallet.publicKey) {
        console.log('📊 useDrift: Privy ready, notifying background initializer of wallet readiness');
        notifiedBackgroundInitRef.current = true;
        
        // Notify background initializer
        driftBackgroundInitializer.onWalletReady(
          address,
          wallet,
          signTransaction,
          signAllTransactions,
          signMessage
        );
      }
    };

    initializeDriftWhenReady();
  }, [address, connected, wallet, signTransaction, signAllTransactions, signMessage, isPrivyReady]);

  // Cleanup when wallet disconnects
  useEffect(() => {
    if (!address && driftServiceInfo.isReady) {
      console.log('🧹 Wallet disconnected, cleaning up drift service...');
      dispatch(cleanupDriftService());
    }
  }, [address, driftServiceInfo.isReady, dispatch]);

  // Create stable callbacks using refs
  const createUserAccount = useCallback(async () => {
    const service = driftServiceRef.current;
    if (!service) {
      throw new Error('Drift service not available');
    }
    const result = await service.initializeUserAccount();
    // Update Redux state after account creation
    dispatch(updateUserAccountStatus({ hasUserAccount: true, hasSwiftAccount: !!result.swiftAccountPublicKey }));
    return result;
  }, [dispatch]);

  const createSwiftAccount = useCallback(async () => {
    const service = driftServiceRef.current;
    if (!service) {
      throw new Error('Drift service not available');
    }
    const result = await service.initializeSwiftAccount();
    // Update Redux state after swift account creation
    dispatch(updateUserAccountStatus({ hasUserAccount: true, hasSwiftAccount: true }));
    return result;
  }, [dispatch]);

  // Return stable object reference
  const result = useMemo(() => {
    // Always get the current service from unifiedDriftManager to avoid stale references
    const currentDriftService = driftServiceInfo.isReady ? unifiedDriftManager.getDriftService() : null;
    
    return {
      driftService: currentDriftService,
      isInitializing: driftServiceInfo.isInitializing,
      hasUserAccount: driftServiceInfo.hasUserAccount,
      hasSwiftAccount: driftServiceInfo.hasSwiftAccount,
      error: driftServiceInfo.error,
      createUserAccount,
      createSwiftAccount,
    };
  }, [
    driftServiceInfo.isReady,
    driftServiceInfo.isInitializing,
    driftServiceInfo.hasUserAccount,
    driftServiceInfo.hasSwiftAccount,
    driftServiceInfo.error,
    createUserAccount,
    createSwiftAccount
  ]);

  return result;
};
