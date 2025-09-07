// ✅ PERFORMANCE: Use lazy imports to avoid circular dependencies
/**
 * DriftBackgroundInitializer - Handles drift initialization in the background
 * This ensures drift initializes immediately without blocking the UI
 */
class DriftBackgroundInitializer {
  private static instance: DriftBackgroundInitializer;
  private isInitializing = false;
  private initPromise: Promise<void> | null = null;
  private checkInterval: NodeJS.Timeout | null = null;
  private walletReadyCallback: ((wallet: any) => void) | null = null;
  
  static getInstance(): DriftBackgroundInitializer {
    if (!DriftBackgroundInitializer.instance) {
      DriftBackgroundInitializer.instance = new DriftBackgroundInitializer();
    }
    return DriftBackgroundInitializer.instance;
  }
  
  /**
   * Start background initialization immediately
   */
  startBackgroundInit() {
    if (this.isInitializing || this.initPromise) {
      console.log('⏳ Drift background init already in progress');
      return;
    }
    
    console.log('🚀 Starting drift background initialization...');
    this.isInitializing = true;
    
    // Start checking for wallet availability immediately
    this.checkInterval = setInterval(() => {
      this.checkForWallet();
    }, 2000); // Check every 2000ms for wallet
    
    // Also run once immediately
    this.checkForWallet();
  }
  
  private checkForWallet() {
    try {
      // ✅ PERFORMANCE: Use require to avoid circular dependencies
      const { unifiedDriftManager } = require('./unifiedDriftManager');
      const { store } = require('@/shared/state/store');
      
      // Check if drift is already initialized
      if (unifiedDriftManager.isReady()) {
        console.log('✅ Drift already initialized');
        this.cleanup();
        return;
      }
      
      // Check if wallet is available in Redux
      const state = store.getState();
      const { address, isLoggedIn } = state.auth;
      
      if (!address || !isLoggedIn) {
        // Wallet not ready yet, will retry on next interval
        return;
      }
      
      // Wallet address is ready, but we need the wallet provider
      // The wallet provider will call our callback when ready
      console.log('📊 Wallet address detected:', address.slice(0, 8) + '...');
    } catch (error) {
      console.warn('⚠️ Error checking wallet state:', error);
    }
  }
  
  /**
   * Called by wallet provider when wallet is ready
   */
  async onWalletReady(
    walletAddress: string,
    wallet: any,
    signTransaction: any,
    signAllTransactions: any,
    signMessage: any
  ) {
    try {
      // ✅ PERFORMANCE: Use require to avoid circular dependencies
      const { unifiedDriftManager } = require('./unifiedDriftManager');
      
      // Check if already initialized
      if (unifiedDriftManager.isReady()) {
        console.log('✅ Drift already initialized');
        this.cleanup();
        return;
      }
      
      // Check if already initializing
      if (this.initPromise) {
        console.log('⏳ Drift initialization already in progress');
        return;
      }
      
      // Start initialization in background
      this.initPromise = this.initializeInBackground(
        walletAddress,
        wallet,
        signTransaction,
        signAllTransactions,
        signMessage
      );
    } catch (error) {
      console.warn('⚠️ Error in onWalletReady:', error);
    }
  }
  
  private async initializeInBackground(
    walletAddress: string,
    wallet: any,
    signTransaction: any,
    signAllTransactions: any,
    signMessage: any
  ) {
    try {
      console.log('🔄 Background drift initialization starting for:', walletAddress.slice(0, 8) + '...');
      
      // ✅ PERFORMANCE: Use require to avoid circular dependencies
      const { unifiedDriftManager } = require('./unifiedDriftManager');
      
      // ✅ PERFORMANCE: Defer initialization to prevent blocking UI
      await new Promise(resolve => {
        const { InteractionManager } = require('react-native');
        InteractionManager.runAfterInteractions(async () => {
            try {
              // Initialize drift service without blocking
              await unifiedDriftManager.initializeWithWallet(
                walletAddress,
                wallet,
                signTransaction,
                signAllTransactions,
                signMessage
              );
              
              console.log('✅ Background drift initialization completed successfully');
              this.cleanup();
              resolve(void 0);
            } catch (error) {
              console.error('❌ Background drift initialization failed:', error);
              
              // ✅ ENHANCED: Comprehensive error handling with recovery integration
              try {
                const { store } = require('@/shared/state/store');
                const { setServiceStatus } = require('@/shared/state/driftService/reducer');
                const { setPerpBalanceLoading } = require('@/shared/state/portfolio/reducer');
                
                // Clear loading states and set error status
                store.dispatch(setServiceStatus('error'));
                store.dispatch(setPerpBalanceLoading(false));
                
                console.log('🔄 Updated drift service status to error for UI handling');
                
                // ✅ ENHANCED: Schedule recovery check for persistent errors
                setTimeout(async () => {
                  try {
                    const { driftRecoveryService } = require('./driftRecoveryService');
                    const healthCheck = await driftRecoveryService.performHealthCheck(walletAddress);
                    
                    if (!healthCheck.isHealthy && healthCheck.criticalIssues.length > 0) {
                      console.log('🚨 Critical issues detected after initialization failure, recovery may be needed');
                    }
                  } catch (healthCheckError) {
                    console.warn('⚠️ Post-failure health check failed:', healthCheckError);
                  }
                }, 2000);
                
              } catch (reduxError) {
                console.warn('⚠️ Failed to update drift service status:', reduxError);
              }
              
              resolve(void 0);
            }
          });
      });
      
    } catch (error) {
      console.error('❌ Background drift initialization failed:', error);
      
      // ✅ FIX: Update Redux state to error so UI can show proper error message
      try {
        const { store } = require('@/shared/state/store');
        const { setServiceStatus } = require('@/shared/state/driftService/reducer');
        store.dispatch(setServiceStatus('error'));
        console.log('🔄 Updated drift service status to error for UI handling');
      } catch (reduxError) {
        console.warn('⚠️ Failed to update drift service status:', reduxError);
      }
      
      // Retry after a short delay
      setTimeout(() => {
        this.initPromise = null;
        // Will retry when wallet provider calls onWalletReady again
      }, 2000);
    }
  }
  
  private cleanup() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    this.isInitializing = false;
    this.initPromise = null;
  }
  
  /**
   * Stop background initialization
   */
  stop() {
    this.cleanup();
  }
  
  /**
   * Reset for recovery - clear init promise so it can be re-triggered
   */
  resetForRecovery() {
    console.log('🔄 Resetting drift background initializer for recovery...');
    this.initPromise = null;
    // This will allow the useDrift hook to re-trigger initialization
  }
  
  /**
   * Directly check for wallet - used by recovery system
   */
  checkForWalletDirectly() {
    console.log('🔍 Direct wallet check triggered for recovery...');
    this.checkForWallet();
  }
}

export const driftBackgroundInitializer = DriftBackgroundInitializer.getInstance(); 