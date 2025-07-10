// src/modules/drift/hooks/useDriftClient.ts
import { useEffect, useState } from 'react';
import { Connection, PublicKey } from '@solana/web3.js';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { HELIUS_STAKED_URL } from '@env';
import { DriftService } from '@/shared/services/driftService';
import { StandardWallet } from '@/modules/wallet-providers/types';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';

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

      console.log('Starting Drift service setup...');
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
        
        console.log('Drift service setup completed');
      } catch (error) {
        console.error('Failed to initialize Drift service:', error);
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
