import { unifiedDriftManager } from './unifiedDriftManager';
import { store } from '@/shared/state/store';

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
      
    } catch (error) {
      console.error('❌ Background drift initialization failed:', error);
      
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
}

export const driftBackgroundInitializer = DriftBackgroundInitializer.getInstance(); 