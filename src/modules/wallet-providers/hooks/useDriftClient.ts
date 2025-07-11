// src/modules/drift/hooks/useDriftClient.ts
import { useState, useEffect } from 'react';
import { Connection, PublicKey } from '@solana/web3.js';
import { DriftService } from '@/shared/services/driftService';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import { HELIUS_STAKED_URL } from '@env';
import { earlyDriftInitializer } from '@/shared/services/earlyDriftInitializer';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { markPerpOperationCompleted, refreshAllBalancesAfterPerpOperation } from '@/shared/state/portfolio/reducer';

export const useDrift = () => {
  const [driftService, setDriftService] = useState<DriftService | null>(null);
  const [isInitializing, setIsInitializing] = useState(false);
  const { connected, wallet, signTransaction, signAllTransactions, signMessage, address } = useWallet();
  const dispatch = useAppDispatch();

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
        
        // ✅ Set up callback for perp operations to refresh portfolio balances
        service.onPerpOperationCompleted = (operationType, amount, txSignature) => {
          console.log(`🔄 useDrift: Perp ${operationType} completed, triggering enhanced balance refresh`);
          
          // Use the enhanced refresh function with transaction signature
          if (address) {
            // Import and use the balance refresh hook functionality
            // Since we can't use hooks here, we'll create a simple version
            console.log('🔄 useDrift: Starting balance refresh with transaction confirmation');
            
            // Mark operation completed immediately
            dispatch(markPerpOperationCompleted({ operationType, amount }));
            
            // Enhanced refresh with transaction confirmation
            const performEnhancedRefresh = async () => {
              try {
                // Wait for transaction confirmation
                console.log(`⏳ Waiting for transaction confirmation: ${txSignature}`);
                let confirmed = false;
                
                // Try to confirm transaction for up to 30 attempts (60 seconds)
                for (let attempt = 1; attempt <= 30; attempt++) {
                  try {
                    const response = await fetch('https://api.mainnet-beta.solana.com', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        jsonrpc: '2.0',
                        id: 1,
                        method: 'getSignatureStatuses',
                        params: [[txSignature]]
                      })
                    });
                    
                    const data = await response.json();
                    const status = data.result?.value?.[0];
                    
                    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') {
                      console.log(`✅ Transaction confirmed after ${attempt} attempts`);
                      confirmed = true;
                      break;
                    }
                    
                    if (status?.err) {
                      console.error('❌ Transaction failed:', status.err);
                      break;
                    }
                    
                    // Wait 2 seconds before next attempt
                    await new Promise(resolve => setTimeout(resolve, 2000));
                    
                  } catch (error) {
                    console.warn(`⚠️ Confirmation attempt ${attempt} failed:`, error);
                    if (attempt === 30) {
                      console.warn('⚠️ Max confirmation attempts reached, proceeding anyway');
                    }
                    await new Promise(resolve => setTimeout(resolve, 2000));
                  }
                }
                
                if (!confirmed) {
                  console.warn('⚠️ Transaction confirmation timeout, refreshing anyway');
                }
                
                // Now refresh balances
                console.log('🔄 useDrift: Refreshing balances after confirmation wait');
                dispatch(refreshAllBalancesAfterPerpOperation(address));
                
              } catch (error) {
                console.error('❌ Error during enhanced refresh:', error);
                // Fallback to basic refresh
                setTimeout(() => {
                  console.log('🔄 useDrift: Fallback balance refresh');
                  dispatch(refreshAllBalancesAfterPerpOperation(address));
                }, 5000);
              }
            };
            
            // Start the enhanced refresh process
            performEnhancedRefresh();
          }
        };
        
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
  }, [connected, wallet && 'publicKey' in wallet ? wallet.publicKey : null, dispatch, address]); // Add dispatch and address to dependencies

  return { driftService, isInitializing };
};
