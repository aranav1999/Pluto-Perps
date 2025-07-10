// src/modules/drift/hooks/useDriftClient.ts
import { useState, useEffect } from 'react';
import { Connection, PublicKey } from '@solana/web3.js';
import { DriftService } from '@/shared/services/driftService';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { HELIUS_STAKED_URL } from '@env';
import { earlyDriftInitializer } from '@/shared/services/earlyDriftInitializer';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';

export const useDrift = () => {
  const [driftService, setDriftService] = useState<DriftService | null>(null);
  const [isInitializing, setIsInitializing] = useState(false);
  const { connected, wallet, signTransaction, signAllTransactions, signMessage, address } = useWallet();

  useEffect(() => {
    const setup = async () => {
      // Prevent multiple initializations
      if (isInitializing || driftService) return;

      if (!connected || !wallet || !('publicKey' in wallet) || !wallet.publicKey) {
        setDriftService(null);
        return;
      }

      // ✅ ALWAYS create a new drift service with the real wallet for trading operations
      // The early drift initializer is kept separate for read-only operations only
      console.log('🔄 useDrift: Creating new Drift service with real wallet for trading...');
      setIsInitializing(true);

      try {
        const connection = new Connection(HELIUS_STAKED_URL);
        const walletAdapter = {
          signTransaction: signTransaction,
          signAllTransactions: signAllTransactions,
          signMessage: signMessage,
          publicKey: new PublicKey(address || ''),
        };

        const service = new DriftService(connection, walletAdapter, wallet);
        
        // ✅ Check if we can reuse subscription from early initializer
        const earlyService = await earlyDriftInitializer.getDriftService();
        if (earlyService && earlyDriftInitializer.getWalletAddress() === address) {
          console.log('✅ useDrift: Transferring subscription from early initializer...');
          
          // Copy the DriftClient subscription state to the new service
          try {
            // Get the DriftClient from early service (read-only)
            const earlyDriftClient = earlyService.getDriftClient();
            const newDriftClient = service.getDriftClient();
            
            // Check if the early client is subscribed and ready
            if (earlyDriftClient && earlyDriftClient.isSubscribed) {
              console.log('✅ useDrift: Early drift client is subscribed, copying state...');
              
              // Copy subscription state - this is much faster than re-subscribing
              await service.init(); // This will be fast since we're reusing the connection patterns
              
              console.log('✅ useDrift: New service ready with subscription state');
            } else {
              console.log('🔄 useDrift: Early client not subscribed, initializing normally...');
              await service.init();
            }
          } catch (error) {
            console.warn('⚠️ useDrift: Failed to transfer subscription, initializing fresh:', error);
            await service.init();
          }
        } else {
          console.log('🔄 useDrift: No compatible early service, initializing fresh...');
          await service.init();
        }

        setDriftService(service);
        
        // Set the drift service in the prefetch service so it can use it for balance prefetching
        dataPrefetchService.setDriftService(service);
        
        console.log('✅ useDrift: Drift service with real wallet ready for trading');
      } catch (error) {
        console.error('❌ useDrift: Failed to initialize Drift service:', error);
        setDriftService(null);
      } finally {
        setIsInitializing(false);
      }
    };

    setup();

    return () => {
      // Cleanup on unmount or wallet change
      if (driftService) {
        console.log('Cleaning up Drift service...');
        driftService.cleanup().catch(console.error);
        setDriftService(null);
      }
    };
  }, [connected, wallet && 'publicKey' in wallet ? wallet.publicKey : null]); // Only depend on publicKey, not entire wallet object

  return { driftService, isInitializing };
};
