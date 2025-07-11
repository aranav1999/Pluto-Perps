import { Connection, PublicKey } from '@solana/web3.js';
import { DriftService } from '@/shared/services/driftService';
import { store } from '@/shared/state/store';
import { setPerpBalance, setPerpBalanceLoading } from '@/shared/state/portfolio/reducer';
import { setEarlyDriftClearCallback, setDriftCacheClearCallback } from '@/shared/state/auth/reducer';
import { HELIUS_STAKED_URL } from '@env';
import { driftBalanceCache } from '@/shared/services/driftBalanceCache';
import { getDriftDatafeedInstance } from '@/services/driftDatafeedService';

interface MockWallet {
  publicKey: PublicKey;
  signTransaction: () => Promise<never>;
  signAllTransactions: () => Promise<never>;
  signMessage: () => Promise<never>;
}

/**
 * EarlyDriftInitializer - Provides read-only drift service for early balance loading
 * 
 * ⚠️ IMPORTANT: This service uses a mock wallet and is ONLY for read-only operations
 * like balance checking, position viewing, etc. It CANNOT be used for trading operations.
 * 
 * For trading operations, use the drift service from useDriftClient hook which
 * provides a service with a real wallet that can sign transactions.
 */
class EarlyDriftInitializer {
  private static instance: EarlyDriftInitializer;
  private initializationPromise: Promise<DriftService | null> | null = null;
  private driftService: DriftService | null = null;
  private isInitializing = false;
  private walletAddress: string | null = null;
  private connection: Connection | null = null;
  private isDisabled = false; // Flag to disable early init if it fails repeatedly

  static getInstance(): EarlyDriftInitializer {
    if (!EarlyDriftInitializer.instance) {
      EarlyDriftInitializer.instance = new EarlyDriftInitializer();
      // ✅ Register clear callbacks for logout
      setEarlyDriftClearCallback(() => {
        EarlyDriftInitializer.instance.clear();
      });
      setDriftCacheClearCallback(async () => {
        await driftBalanceCache.clearAllCache();
      });
    }
    return EarlyDriftInitializer.instance;
  }

  /**
   * Start drift initialization immediately when wallet address is available
   * This is non-blocking and runs in background
   */
  async startEarlyInitialization(walletAddress: string): Promise<void> {
    if (this.isDisabled) {
      console.log('⏭️ Early Drift initialization disabled due to previous failures');
      return;
    }

    if (this.isInitializing || this.driftService) {
      console.log('🚀 Drift early init: Already initializing or initialized');
      return;
    }

    // Validate wallet address
    if (!walletAddress || walletAddress.length < 32) {
      console.error('❌ Invalid wallet address provided:', walletAddress);
      return;
    }

    console.log('🚀 Starting early Drift initialization (READ-ONLY) for:', walletAddress.slice(0, 8) + '...');
    this.isInitializing = true;
    this.walletAddress = walletAddress;

    // ✅ FIRST: Try to show cached balance immediately for instant display
    try {
      const cachedBalance = await driftBalanceCache.getLastKnownBalance(walletAddress);
      if (cachedBalance) {
        console.log('⚡ Showing cached drift balance immediately:', cachedBalance.balance);
        
        // Show cached data immediately in Redux - but mark as loading
        store.dispatch(setPerpBalance({ 
          balance: cachedBalance.balance, 
          hasUserAccount: cachedBalance.hasUserAccount 
        }));
        store.dispatch(setPerpBalanceLoading(true)); // Still loading fresh data
        
        // Store additional data for HomeScreen to use immediately
        this.storeAdditionalBalanceData({
          freeCollateral: cachedBalance.freeCollateral,
          marginRequirement: cachedBalance.marginRequirement,
          unrealizedPnl: cachedBalance.unrealizedPnl,
          unrealizedFundingPnl: cachedBalance.unrealizedFundingPnl
        });
      } else {
        console.log('📊 No cached balance found, starting fresh');
        store.dispatch(setPerpBalanceLoading(true));
      }
    } catch (error) {
      console.warn('⚠️ Failed to load cached balance:', error);
      // Set loading state if cache fails
      store.dispatch(setPerpBalanceLoading(true));
    }

    // Add timeout to prevent hanging indefinitely
    const INITIALIZATION_TIMEOUT = 30000; // 30 seconds
    
    // Create timeout promise
    const timeoutPromise = new Promise<DriftService | null>((_, reject) => {
      setTimeout(() => reject(new Error('Drift initialization timeout after 30 seconds')), INITIALIZATION_TIMEOUT);
    });

    // Race between initialization and timeout
    this.initializationPromise = Promise.race([
      this.initializeDriftService(walletAddress),
      timeoutPromise
    ]);

    // Don't await - let it run in background
    this.initializationPromise
      .then(async (service) => {
        if (service) {
          this.driftService = service;
          console.log('✅ Early Drift initialization (READ-ONLY) completed successfully');
          getDriftDatafeedInstance(); // Initialize datafeed early for chart real-time
          console.log('✅ Early initialization of Drift datafeed completed');
          // Load balance immediately after initialization
          await this.loadInitialBalance();
        } else {
          console.log('❌ Early Drift initialization returned null service');
          store.dispatch(setPerpBalanceLoading(false));
          store.dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
        }
      })
      .catch((error) => {
        console.warn('⚠️ Early Drift initialization failed:', error.message);
        
        // If this is an RPC disabled error or all endpoints failed, disable early init
        if (error.message?.includes('410') || error.message?.includes('All RPC endpoints failed')) {
          console.log('🚫 Disabling early Drift initialization due to RPC issues');
          this.isDisabled = true;
        }
        
        // Don't crash the app - gracefully handle the failure
        store.dispatch(setPerpBalanceLoading(false));
        store.dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
      })
      .finally(() => {
        this.isInitializing = false;
      });
  }

  /**
   * Get the initialized drift service (wait if still initializing)
   * ⚠️ WARNING: This service has a mock wallet and is READ-ONLY
   * Do NOT use for trading operations - use useDriftClient hook instead
   */
  async getDriftService(): Promise<DriftService | null> {
    if (this.driftService) {
      return this.driftService;
    }

    if (this.initializationPromise) {
      console.log('⏳ Waiting for early drift initialization to complete...');
      try {
        return await this.initializationPromise;
      } catch (error) {
        console.warn('⚠️ Error while waiting for drift initialization:', error);
        return null;
      }
    }

    return null;
  }

  /**
   * Check if drift service is ready without waiting
   */
  isDriftServiceReady(): boolean {
    return this.driftService !== null && !this.isInitializing;
  }

  /**
   * Check if drift is currently initializing
   */
  isCurrentlyInitializing(): boolean {
    return this.isInitializing;
  }

  /**
   * Get the wallet address being used
   */
  getWalletAddress(): string | null {
    return this.walletAddress;
  }

  /**
   * Initialize the drift service with mock wallet (READ-ONLY)
   */
  private async initializeDriftService(walletAddress: string): Promise<DriftService | null> {
    // List of RPC endpoints to try in order of preference
    const rpcEndpoints = [
      HELIUS_STAKED_URL, // Primary: Use same as regular drift client
      process.env.EXPO_PUBLIC_RPC_URL, // Secondary: Custom endpoint
      'https://api.mainnet-beta.solana.com', // Fallback: Default Solana RPC
    ].filter((url): url is string => Boolean(url)); // Remove any undefined values with type guard

    console.log('🔧 Available RPC endpoints:', rpcEndpoints.map(url => `${url.substring(0, 30)}...`));

    let lastError: Error | null = null;

    for (let i = 0; i < rpcEndpoints.length; i++) {
      const rpcUrl = rpcEndpoints[i];
      try {
        console.log(`🔄 Attempting Drift service connection with RPC ${i + 1}/${rpcEndpoints.length}:`, rpcUrl.substring(0, 50) + '...');
        
        // Create connection with the current RPC endpoint
        this.connection = new Connection(rpcUrl, {
          commitment: 'confirmed',
          wsEndpoint: undefined, // Let it auto-detect WebSocket endpoint
        });

        // Test the connection first with a simple call
        console.log('🔄 Testing RPC connection...');
        const slot = await this.connection.getSlot();
        console.log('✅ RPC connection test successful, current slot:', slot);
        
        // Create a mock wallet for initialization - READ-ONLY operations only
        const mockWallet: MockWallet = {
          publicKey: new PublicKey(walletAddress),
          signTransaction: async () => { 
            throw new Error('Early Drift service is READ-ONLY - use useDriftClient hook for trading operations'); 
          },
          signAllTransactions: async () => { 
            throw new Error('Early Drift service is READ-ONLY - use useDriftClient hook for trading operations'); 
          },
          signMessage: async () => { 
            throw new Error('Early Drift service is READ-ONLY - use useDriftClient hook for trading operations'); 
          },
        };

        console.log('🔄 Creating READ-ONLY DriftService instance...');
        const driftService = new DriftService(this.connection, mockWallet as any);
        
        console.log('🔄 Initializing DriftClient (this may take a few seconds)...');
        // Initialize the service (this is the expensive part - blockchain subscription)
        const success = await driftService.init();
        
        if (success) {
          console.log('✅ READ-ONLY DriftService initialization completed successfully with RPC:', rpcUrl.substring(0, 50) + '...');
          return driftService;
        } else {
          console.log('❌ DriftService initialization returned false');
          lastError = new Error('DriftService initialization returned false');
        }
      } catch (error: any) {
        const errorType = this.categorizeError(error);
        console.warn(`⚠️ RPC endpoint ${i + 1} failed [${errorType}]:`, error.message?.substring(0, 100) || error.toString().substring(0, 100));
        lastError = error;
        
        // Clean up connection if it was created
        if (this.connection) {
          try {
            // Don't await this as it might hang
            this.connection = null;
          } catch (cleanupError) {
            console.warn('Error cleaning up connection:', cleanupError);
          }
        }
        
        // If this wasn't the last endpoint, continue to next one
        if (i < rpcEndpoints.length - 1) {
          console.log(`🔄 Trying next RPC endpoint...`);
          continue;
        }
      }
    }

    // If we get here, all endpoints failed
    console.error('❌ All RPC endpoints failed. Last error:', lastError?.message);
    return null;
  }

  /**
   * Load initial balance after drift service is ready
   */
  private async loadInitialBalance(): Promise<void> {
    if (!this.driftService || !this.walletAddress) {
      console.log('❌ Cannot load balance: missing drift service or wallet address');
      return;
    }

    try {
      console.log('📊 Loading initial perp balance...');
      
      // Check if user account exists
      const hasUserAccount = await this.driftService.hasUserAccount();
      
      if (hasUserAccount) {
        console.log('✅ User account exists, fetching balance data...');
        
        // Get balance data in parallel for better performance
        const [
          totalCollateral,
          freeCollateral,
          marginRequirement,
          unrealizedPnl,
          unrealizedFundingPnl
        ] = await Promise.all([
          this.driftService.getTotalCollateral(),
          this.driftService.getFreeCollateral(),
          this.driftService.getMarginRequirement(),
          this.driftService.getUnrealizedPerpPnl(),
          this.driftService.getUnrealizedFundingPnl()
        ]);

        // Convert from BN to number (assuming USDC with 6 decimals)
        const totalCollateralUsd = totalCollateral.toNumber() / 1e6;
        const freeCollateralUsd = freeCollateral.toNumber() / 1e6;
        const marginRequirementUsd = marginRequirement.toNumber() / 1e6;
        const unrealizedPnlUsd = unrealizedPnl.toNumber() / 1e6;
        const unrealizedFundingPnlUsd = unrealizedFundingPnl.toNumber() / 1e6;
        
        // Update Redux state with complete balance data
        store.dispatch(setPerpBalance({ balance: totalCollateralUsd, hasUserAccount: true }));
        
        console.log('✅ Initial perp balance loaded successfully:', {
          totalCollateral: totalCollateralUsd,
          freeCollateral: freeCollateralUsd,
          marginRequirement: marginRequirementUsd,
          unrealizedPnl: unrealizedPnlUsd,
          unrealizedFundingPnl: unrealizedFundingPnlUsd
        });

        // Store additional data for HomeScreen to use
        this.storeAdditionalBalanceData({
          freeCollateral: freeCollateralUsd,
          marginRequirement: marginRequirementUsd,
          unrealizedPnl: unrealizedPnlUsd,
          unrealizedFundingPnl: unrealizedFundingPnlUsd
        });

        // ✅ Cache the balance data for future immediate loading
        try {
          await driftBalanceCache.storeBalance(this.walletAddress!, {
            balance: totalCollateralUsd,
            hasUserAccount: true,
            freeCollateral: freeCollateralUsd,
            marginRequirement: marginRequirementUsd,
            unrealizedPnl: unrealizedPnlUsd,
            unrealizedFundingPnl: unrealizedFundingPnlUsd
          });
        } catch (error) {
          console.warn('⚠️ Failed to cache drift balance:', error);
        }
        
      } else {
        console.log('ℹ️ No perp user account found');
        // No user account
        store.dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
        
        // ✅ Cache the no-account state as well
        try {
          await driftBalanceCache.storeBalance(this.walletAddress!, {
            balance: 0,
            hasUserAccount: false,
            freeCollateral: 0,
            marginRequirement: 0,
            unrealizedPnl: 0,
            unrealizedFundingPnl: 0
          });
        } catch (error) {
          console.warn('⚠️ Failed to cache no-account state:', error);
        }
      }
    } catch (error) {
      console.error('❌ Failed to load initial perp balance:', error);
      store.dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
    } finally {
      store.dispatch(setPerpBalanceLoading(false));
      console.log('📊 Perp balance loading completed');
    }
  }

  /**
   * Store additional balance data for HomeScreen
   */
  private additionalBalanceData: any = null;

  private storeAdditionalBalanceData(data: any): void {
    this.additionalBalanceData = data;
  }

  /**
   * ✅ Method to update additional balance data from outside
   */
  public setAdditionalBalanceData(data: any): void {
    console.log('🔄 EarlyDriftInitializer: Updating additional balance data from external source', data);
    this.storeAdditionalBalanceData(data);
  }

  /**
   * Get additional balance data for HomeScreen
   */
  getAdditionalBalanceData(): any {
    return this.additionalBalanceData;
  }

  /**
   * Force refresh balance data
   */
  async refreshBalance(): Promise<void> {
    if (this.driftService && this.walletAddress) {
      console.log('🔄 Refreshing perp balance...');
      await this.loadInitialBalance();
    }
  }

  /**
   * Clear the initialized service (for logout)
   */
  clear(): void {
    console.log('🧹 Clearing early drift initializer...');
    
    if (this.driftService) {
      this.driftService.cleanup();
    }
    
    // Clear cache for current wallet
    if (this.walletAddress) {
      driftBalanceCache.clearCache(this.walletAddress).catch(error => {
        console.warn('⚠️ Failed to clear drift balance cache:', error);
      });
    }
    
    this.driftService = null;
    this.initializationPromise = null;
    this.isInitializing = false;
    this.walletAddress = null;
    this.additionalBalanceData = null;
    this.connection = null;
    this.isDisabled = false; // Reset disabled flag on logout so it can retry
    
    // Clear Redux state
    store.dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
    store.dispatch(setPerpBalanceLoading(false));
  }

  /**
   * Categorize error for better debugging
   */
  private categorizeError(error: any): string {
    const errorStr = error.toString() || '';
    const messageStr = error.message || '';
    
    if (errorStr.includes('410') || messageStr.includes('410')) {
      return 'RPC_DISABLED';
    }
    if (errorStr.includes('429') || messageStr.includes('429')) {
      return 'RATE_LIMITED';
    }
    if (errorStr.includes('timeout') || messageStr.includes('timeout')) {
      return 'TIMEOUT';
    }
    if (errorStr.includes('network') || messageStr.includes('network')) {
      return 'NETWORK';
    }
    if (errorStr.includes('ENOTFOUND') || messageStr.includes('ENOTFOUND')) {
      return 'DNS_ERROR';
    }
    if (errorStr.includes('subscription') || messageStr.includes('subscription')) {
      return 'SUBSCRIPTION_ERROR';
    }
    return 'UNKNOWN';
  }

  /**
   * Get initialization status for debugging
   */
  getStatus(): {
    isInitializing: boolean;
    isReady: boolean;
    walletAddress: string | null;
    hasAdditionalData: boolean;
    isDisabled: boolean;
  } {
    return {
      isInitializing: this.isInitializing,
      isReady: this.isDriftServiceReady(),
      walletAddress: this.walletAddress,
      hasAdditionalData: this.additionalBalanceData !== null,
      isDisabled: this.isDisabled,
    };
  }
}

export const earlyDriftInitializer = EarlyDriftInitializer.getInstance(); 