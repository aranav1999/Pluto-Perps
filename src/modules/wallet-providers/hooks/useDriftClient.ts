// src/modules/drift/hooks/useDriftClient.ts
import { useEffect, useState } from 'react';
import { Connection, PublicKey } from '@solana/web3.js';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { HELIUS_STAKED_URL } from '@env';
import { DriftService } from '@/shared/services/driftService';
import { StandardWallet } from '@/modules/wallet-providers/types';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';
import { earlyDriftInitializer } from '@/shared/services/earlyDriftInitializer';

export const useDrift = () => {
  const { wallet, connected, signAllTransactions, signTransaction, signMessage, address } = useWallet();
  const [driftService, setDriftService] = useState<DriftService | null>(null);
  const [isInitializing, setIsInitializing] = useState(false);

  useEffect(() => {
    const setup = async () => {
      // Prevent multiple initializations
      if (isInitializing || driftService) return;

      if (!connected || !wallet || !('publicKey' in wallet) || !wallet.publicKey) {
        setDriftService(null);
        return;
      }

      // ✅ PRIORITY 1: Check for early initialized drift service first
      if (earlyDriftInitializer.isDriftServiceReady()) {
        const currentAddress = earlyDriftInitializer.getWalletAddress();
        
        // Make sure the early initialized service is for the same wallet
        if (currentAddress === address || currentAddress === wallet.publicKey) {
          console.log('✅ useDrift: Using early initialized Drift service');
          const earlyService = await earlyDriftInitializer.getDriftService();
          
          if (earlyService) {
            setDriftService(earlyService);
            dataPrefetchService.setDriftService(earlyService);
            console.log('✅ useDrift: Early initialized service ready immediately');
            return;
          }
        } else {
          console.log('⚠️ useDrift: Early initialized service is for different wallet, clearing it');
          earlyDriftInitializer.clear();
        }
      }

      // ✅ PRIORITY 2: Check if early initialization is in progress for the same wallet
      if (earlyDriftInitializer.isCurrentlyInitializing()) {
        const currentAddress = earlyDriftInitializer.getWalletAddress();
        
        if (currentAddress === address || currentAddress === wallet.publicKey) {
          console.log('⏳ useDrift: Waiting for early drift initialization to complete...');
          setIsInitializing(true);
          
          try {
            const earlyService = await earlyDriftInitializer.getDriftService();
            if (earlyService) {
              console.log('✅ useDrift: Early initialization completed, using service');
              setDriftService(earlyService);
              dataPrefetchService.setDriftService(earlyService);
              return;
            }
          } catch (error) {
            console.warn('⚠️ useDrift: Early initialization failed, falling back to regular init:', error);
          } finally {
            setIsInitializing(false);
          }
        }
      }

      // ✅ PRIORITY 3: Fallback to regular drift service initialization
      console.log('🔄 useDrift: Starting regular Drift service setup...');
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
        await service.init();

        setDriftService(service);
        
        // Set the drift service in the prefetch service so it can use it for balance prefetching
        dataPrefetchService.setDriftService(service);
        
        console.log('✅ useDrift: Regular drift service setup completed');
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
