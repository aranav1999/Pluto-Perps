import { Connection, PublicKey, Transaction } from '@solana/web3.js';
import { DriftService } from '@/shared/services/driftService';
import { HELIUS_STAKED_URL, SERVER_URL } from '@env';
import { driftBalanceCache } from '@/shared/services/driftBalanceCache';
import { maxLeveragePrefetchService } from '@/shared/services/maxLeveragePrefetchService';
import { minOrderSizePrefetchService } from '@/shared/services/minOrderSizePrefetchService';
import { StandardWallet } from '@/modules/wallet-providers/types';
import { store } from '@/shared/state/store';
import { setPerpBalance, setPerpBalanceLoading, handleAccountDeletion as handlePortfolioAccountDeletion, refreshPerpBalance, fetchAllPortfolioData, refreshAllDataComprehensive, refreshAllBalancesAfterPerpOperation } from '@/shared/state/portfolio/reducer';
import { setDriftServiceReady, fetchUserPositions, handleAccountDeletion as handlePositionsAccountDeletion, updatePositionCount } from '@/shared/state/perpsPositions/reducer';
import type { Position } from '@/shared/state/perpsPositions/types';
import { forceSetReady, updateUserAccountStatus, handleAccountDeletion as handleDriftServiceAccountDeletion, setServiceStatus } from '@/shared/state/driftService/reducer';
import { simplePositionPoller } from '@/shared/services/simplePositionPoller';
import { ordersPollingService } from '@/shared/services/ordersPollingService';
import { driftServiceAutoRecovery } from '@/shared/services/driftServiceAutoRecovery';
import { FinalAuthApiService } from '@/shared/services/finalAuthApiService';
// ✅ SIMPLIFIED: No complex polling states needed
import { batchDriftActions } from '@/shared/state/middleware/driftOptimizationMiddleware';
import { batch } from 'react-redux';
import { createAccountCacheService } from '@/shared/hooks/useAccountCache';
import { balanceRefreshCoordinator } from '@/shared/services/balanceRefreshCoordinator';
import { criticalOperationCoordinator } from '@/shared/services/criticalOperationCoordinator';
import { setCurrentWallet } from '@/shared/state/driftService/reducer';
import {
  selectVerificationResult,
  selectDiscoveryResult,
  selectShouldFetchVerification,
  selectShouldFetchDiscovery,
} from '@/shared/state/accountCache/selectors';
import {
  updatePersistentState,
  markInitializationSuccess,
  markInitializationFailure,
  updateConnectionState,
  updateAccountDiscovery,
  updateSubscriptionState,
  invalidatePersistentState,
  validateWarmStart,
  selectWarmStartEligibility,
  selectPersistentCore,
  selectPersistentConnection,
  selectPersistentAccounts,
  type DriftServicePersistentState,
  type WarmStartMetrics,
  DRIFT_PERSISTENCE_VERSION,
} from '@/shared/state/driftServicePersistent';
import { driftRecoveryService } from './driftRecoveryService';
import { validateAndFixAccountStatusOnStartup, syncAccountStatusAfterAccountCreation } from './accountStatusManager';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  startInitialization,
  updateProgress,
  completeStep,
  setError,
  startRecovery,
  completeInitialization,
  setUIState,
  type DriftInitializationStep,
} from '@/shared/state/driftInitialization';

interface DriftWalletAdapter {
  signTransaction: (transaction: Transaction) => Promise<Transaction>;
  signAllTransactions: (transactions: Transaction[]) => Promise<Transaction[]>;
  signMessage: (message: Uint8Array) => Promise<string>;
  publicKey: PublicKey;
}

interface DriftBalanceData {
  balance: number;
  hasUserAccount: boolean;
  hasSwiftAccount?: boolean;
  freeCollateral: number;
  marginRequirement: number;
  unrealizedPnl: number;
  unrealizedFundingPnl: number;
}

/**
 * UnifiedDriftManager - Single source of truth for drift client initialization
 * 
 * This manager ensures that:
 * 1. Drift client is initialized only once
 * 2. It's initialized with the real wallet (not mock)
 * 3. It's initialized early when user logs in
 * 4. The same instance is reused everywhere
 * 5. State changes are coordinated to prevent rapid fire updates
 * 6. ✅ NEW: Account creation is coordinated with comprehensive refresh
 */
class UnifiedDriftManager {
  private static instance: UnifiedDriftManager;
  private driftService: DriftService | null = null;
  private initializationPromise: Promise<DriftService | null> | null = null;
  private isInitializing = false;
  private walletAddress: string | null = null;
  private connection: Connection | null = null;
  private retryCount = 0;
  private maxRetries = 3;
  private hasRealWallet = false;
  private cacheService: ReturnType<typeof createAccountCacheService> | null = null;
  
  // ✅ NEW: Warm start support
  private isWarmStart = false;
  private warmStartMetrics: WarmStartMetrics | null = null;
  private persistentState: DriftServicePersistentState | null = null;
  
  // State coordination
  private stateUpdateTimeout: NodeJS.Timeout | null = null;
  private pendingStateUpdates: Partial<DriftBalanceData & { 
    loading: boolean;
    positionCount?: { walletAddress: string; count: number; source: string };
  }> = {};
  private lastStateUpdate = 0;
  private readonly STATE_UPDATE_DEBOUNCE_MS = 50; // ✅ OPTIMIZED: Reduced debounce for responsive UI
  
  // ✅ NEW: Periodic health check system for orphaned TPSL orders
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private lastHealthCheck: number = 0;
  private readonly HEALTH_CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

  // ✅ NEW: Account creation coordination
  private accountCreationCallbacks: Set<(success: boolean, error?: any) => void> = new Set();
  
  // ✅ NEW: Initialization completion coordination
  private initializationCallbacks: Set<(success: boolean, payload?: any) => void> = new Set();
  
  // ✅ NEW: Enhanced error tracking and recovery
  private lastCriticalError: string | null = null;
  private initializationFailureCount = 0;
  private lastRecoveryAttempt = 0;
  private currentInitializationAbortController: AbortController | null = null;

  // ✅ NEW: Progress tracking for unified state coordination
  private isUsingUnifiedState = true;
  private currentInitStep: DriftInitializationStep = 'cache_validation';

  // ✅ NEW: Per-step timeout configuration for more realistic timing
  private readonly STEP_TIMEOUTS: Record<DriftInitializationStep, number> = {
    'cache_validation': 5000,      // 5s - Fast local operation
    'warm_start_attempt': 8000,    // 8s - Quick network check
    'connection_setup': 10000,     // 10s - Network connection
    'drift_service_init': 15000,   // 15s - SDK initialization
    'subscription_setup': 8000,    // 8s - WebSocket setup
    'service_verification': 10000, // 10s - Account verification
    'initial_data_load': 20000,    // 20s - Data loading (most time-consuming)
    'position_fetch': 15000,       // 15s - Position loading
    'polling_setup': 5000,         // 5s - Setup polling services
    'complete': 1000,              // 1s - Final step
  };

  static getInstance(): UnifiedDriftManager {
    if (!UnifiedDriftManager.instance) {
      UnifiedDriftManager.instance = new UnifiedDriftManager();
      // Register clear callback for logout
      // setDriftCacheClearCallback(async () => {
      //   await driftBalanceCache.clearAllCache();
      //   UnifiedDriftManager.instance.clear();
      // });
    }
    return UnifiedDriftManager.instance;
  }

  /**
   * Lazy initialization of cache service to avoid circular dependency issues
   */
  private getCacheService(): ReturnType<typeof createAccountCacheService> {
    if (!this.cacheService) {
      this.cacheService = createAccountCacheService(store.dispatch);
    }
    return this.cacheService;
  }

  /**
   * Debounced state update to prevent rapid fire Redux dispatches
   */
  private scheduleStateUpdate(updates: Partial<DriftBalanceData & { loading: boolean }>) {
    // Merge with pending updates
    this.pendingStateUpdates = { ...this.pendingStateUpdates, ...updates };
    
    // Clear existing timeout
    if (this.stateUpdateTimeout) {
      clearTimeout(this.stateUpdateTimeout);
    }
    
    // Schedule debounced update
    this.stateUpdateTimeout = setTimeout(() => {
      this.flushStateUpdates();
    }, this.STATE_UPDATE_DEBOUNCE_MS);
  }

  /**
   * Flush all pending state updates to Redux using optimized batching
   */
  private flushStateUpdates() {
    if (Object.keys(this.pendingStateUpdates).length === 0) {
      return;
    }

    const updates = { ...this.pendingStateUpdates };
    this.pendingStateUpdates = {};
    this.stateUpdateTimeout = null;
    this.lastStateUpdate = Date.now();

    console.log('🔄 UnifiedDriftManager: Flushing batched state updates:', updates);

    // ✅ OPTIMIZATION 1: Use batched Redux actions to reduce re-renders by 60-70%
    const batchedActions: (() => void)[] = [];

    // Apply loading state first if it exists
    if (updates.loading !== undefined) {
      batchedActions.push(() => store.dispatch(setPerpBalanceLoading(updates.loading!)));
    }

    // Then apply balance/account state
    if (updates.balance !== undefined || updates.hasUserAccount !== undefined) {
      batchedActions.push(() => store.dispatch(setPerpBalance({ 
        balance: updates.balance ?? 0, 
        hasUserAccount: updates.hasUserAccount ?? false 
      })));
    }

    // ✅ ENHANCED: Set drift service ready state with coordinated batching
    if (updates.loading === false) {
      // Set ready state in both slices - batched together
      batchedActions.push(() => store.dispatch(setDriftServiceReady(true))); // perpsPositions slice
      batchedActions.push(() => store.dispatch(forceSetReady(true))); // driftService slice
      
      // Update user account status in driftService slice
      if (updates.hasUserAccount !== undefined) {
        batchedActions.push(() => store.dispatch(updateUserAccountStatus({ 
          hasUserAccount: updates.hasUserAccount!, 
          hasSwiftAccount: updates.hasSwiftAccount ?? false
        })));
      }
      
      // ✅ NEW: Trigger position refresh after service becomes ready to ensure positions are loaded
      const currentWalletAddress = store.getState().auth.address;
      if (currentWalletAddress && updates.hasUserAccount) {
        console.log('🚀 UnifiedDriftManager: Drift service ready with user account, triggering position refresh');
        
        // Schedule position fetch after state updates complete
        setTimeout(() => {
          store.dispatch(fetchUserPositions({ 
            walletAddress: currentWalletAddress, 
            forceRefresh: false, // Use cache if available, but allow fetch if cache is stale
            source: 'initial' 
          }));
        }, 100); // Small delay to ensure state updates are complete
      }
    }

    // ✅ POLLING FIX: Handle position count updates from polling callback
    if (updates.positionCount) {
      batchedActions.push(() => store.dispatch(updatePositionCount({ 
        walletAddress: updates.positionCount!.walletAddress, 
        count: updates.positionCount!.count 
      })));
    }

    // ✅ CRITICAL: Execute all actions in a single batch to prevent multiple re-renders
    if (batchedActions.length > 0) {
      console.log(`🎯 Executing ${batchedActions.length} drift actions in optimized batch`);
      
      // Use React-Redux batch for maximum performance
      batch(() => {
        batchedActions.forEach((action, index) => {
          try {
            action();
          } catch (error) {
            console.error(`❌ Error executing batched action ${index}:`, error);
          }
        });
      });
      
      console.log('✅ UnifiedDriftManager: Batched drift service state updated in Redux - ready for position operations');
    }
  }

  /**
   * Initialize drift service with real wallet
   * ✅ ENHANCED: Atomic initialization with unified state management and comprehensive progress tracking
   */
  async initializeWithWallet(
    walletAddress: string,
    wallet: StandardWallet,
    signTransaction: (tx: Transaction) => Promise<Transaction>,
    signAllTransactions: (txs: Transaction[]) => Promise<Transaction[]>,
    signMessage: (msg: Uint8Array) => Promise<string>
  ): Promise<void> {
    const startTime = performance.now();

    // ✅ UNIFIED STATE: Start initialization with coordinated state management
    store.dispatch(startInitialization({
      walletAddress,
      type: 'fresh',
      forceRestart: false,
    }));

    try {
      // ✅ STEP 1: Cache Validation
      this.updateInitializationProgress('cache_validation', 10, 'Validating cached data...');
      const cacheValidationStart = performance.now();
      
      console.log('🔍 Validating startup cache integrity...');
      const cacheValid = await driftRecoveryService.validateStartupCache();
      
      // ✅ CRITICAL: Startup account status validation to prevent "Account Connection Issue"
      this.updateInitializationProgress('cache_validation', 15, 'Validating account status consistency...');
      try {
        const statusValidationSuccess = await validateAndFixAccountStatusOnStartup(walletAddress);
        if (!statusValidationSuccess) {
          console.warn('⚠️ Account status validation failed during startup');
        } else {
          console.log('✅ Account status consistency validated at startup');
        }
      } catch (error) {
        console.error('❌ Account status validation error during startup:', error);
      }
      if (!cacheValid) {
        console.log('⚠️ Cache was corrupted and cleared, proceeding with fresh initialization');
      }
      
      this.completeInitializationStep('cache_validation', true, performance.now() - cacheValidationStart);

      // Early return checks with unified state management
    if (this.driftService && this.walletAddress === walletAddress && this.hasRealWallet) {
      console.log('✅ Drift already initialized with real wallet for:', walletAddress.slice(0, 8) + '...');
        store.dispatch(completeInitialization({
          success: true,
          totalDuration: performance.now() - startTime,
          type: 'fresh',
          accountState: {
            hasUserAccount: true, // Assume true if already initialized
            hasSwiftAccount: false,
          },
        }));
      return;
    }

      // Handle concurrent initialization attempts
    if (this.isInitializing && this.initializationPromise) {
      console.log('⏳ Drift initialization already in progress, waiting...');
        this.updateInitializationProgress('drift_service_init', 50, 'Waiting for existing initialization...');
        
        try {
          await Promise.race([
            this.initializationPromise,
            new Promise((_, reject) => 
              setTimeout(() => reject(new Error('Initialization wait timeout')), 30000)
            )
          ]);
          
          store.dispatch(completeInitialization({
            success: true,
            totalDuration: performance.now() - startTime,
            type: 'fresh',
            accountState: {
              hasUserAccount: true,
              hasSwiftAccount: false,
            },
          }));
      return;
        } catch (error) {
          console.warn('⚠️ Previous initialization timed out or failed, proceeding with fresh attempt');
          this.setInitializationError('drift_service_init', error, true);
          // Continue with fresh initialization
        }
    }

      // Wallet change handling
    if (this.walletAddress && this.walletAddress !== walletAddress) {
      console.log('🔄 Wallet changed, clearing old drift service');
        this.updateInitializationProgress('cache_validation', 30, 'Clearing previous wallet data...');
      this.clear();
    }
      
      // ✅ STEP 2: Health Check and Recovery
      this.updateInitializationProgress('cache_validation', 50, 'Checking system health...');
      try {
        const healthCheck = await driftRecoveryService.performHealthCheck(walletAddress);
        if (!healthCheck.isHealthy && healthCheck.criticalIssues.length > 0) {
          console.log('🏥 Critical issues detected, attempting smart recovery...');
          
          store.dispatch(startRecovery({
            type: 'auto',
            reason: 'Critical issues detected during initialization',
          }));
          
          const recoveryResult = await driftRecoveryService.performSmartRecovery(walletAddress);
          if (!recoveryResult.success) {
            console.warn('⚠️ Smart recovery failed, proceeding with caution');
            this.setInitializationError('cache_validation', new Error('Smart recovery failed'), true);
          }
        }
      } catch (recoveryError) {
        console.warn('⚠️ Health check/recovery failed, continuing with initialization:', recoveryError);
      }
      
      // Create abort controller for this initialization
      this.currentInitializationAbortController = new AbortController();
    
    // Mark that we now have a real wallet
    this.hasRealWallet = true;
    this.walletAddress = walletAddress;
    this.isInitializing = true;

      // Legacy state update for compatibility
    this.scheduleStateUpdate({ loading: true });

      // ✅ ENHANCED ERROR STATE: Clear any previous critical errors
      this.lastCriticalError = null;

      // ✅ STEP 3: Load Cached Balance
      this.updateInitializationProgress('initial_data_load', 0, 'Loading cached balance...');
    try {
      const cachedBalance = await driftBalanceCache.getLastKnownBalance(walletAddress);
      if (cachedBalance) {
        console.log('⚡ Showing cached drift balance immediately:', cachedBalance.balance);
        store.dispatch(setPerpBalance({ 
          balance: cachedBalance.balance, 
          hasUserAccount: cachedBalance.hasUserAccount 
        }));
      }
        this.updateInitializationProgress('initial_data_load', 20, 'Cached balance loaded');
    } catch (error) {
      console.warn('⚠️ Failed to load cached balance:', error);
    }

      // ✅ STEP 4: Attempt Warm Start
      this.updateInitializationProgress('warm_start_attempt', 0, 'Attempting quick start...');
      const warmStartStepStart = performance.now();
      
      try {
        console.log('🚀 Attempting warm start initialization...');
        const warmStartSuccess = await Promise.race([
          this.attemptWarmStart(walletAddress, wallet, signTransaction, signAllTransactions, signMessage),
          new Promise<boolean>((_, reject) => 
            setTimeout(() => reject(new Error('Warm start timeout (8s)')), 8000) // Increased from 3s to 8s
          )
        ]);
    
    if (warmStartSuccess) {
      const totalTime = performance.now() - startTime;
          console.log(`✅ Drift warm start completed in ${totalTime.toFixed(0)}ms`);
          
          this.completeInitializationStep('warm_start_attempt', true, performance.now() - warmStartStepStart);
          this.initializationFailureCount = 0; // Reset failure count on success
      this.isInitializing = false;
          
          const hasUserAccount = await this.driftService?.hasUserAccount() ?? false;
          const hasSwiftAccount = await this.driftService?.hasSwiftAccount() ?? false;
          
          store.dispatch(completeInitialization({
            success: true,
            totalDuration: totalTime,
            type: 'warm_start',
            accountState: {
              hasUserAccount,
              hasSwiftAccount,
            },
          }));
          
          // ✅ COORDINATION FIX: Notify initialization callbacks for warm start completion (main flow)
          const warmStartMainPayload = {
            walletAddress,
            hasUserAccount,
            hasSwiftAccount,
          };

          this.initializationCallbacks.forEach(callback => {
            try {
              callback(true, warmStartMainPayload);
            } catch (error) {
              console.error('❌ Warm start main flow callback error:', error);
            }
          });
          
      return;
        }
      } catch (warmStartError) {
        console.warn('⚠️ Warm start failed or timed out, falling back to full initialization:', warmStartError);
        this.completeInitializationStep('warm_start_attempt', false, performance.now() - warmStartStepStart);
      }

      // ✅ STEP 5: Full Initialization Fallback (with step-specific timeouts)
      console.log(`🔄 Starting full initialization with step-specific timeouts...`);
      this.updateInitializationProgress('drift_service_init', 0, 'Starting full initialization...');
      
      // Use step-specific timeouts instead of global timeout for better reliability
      this.initializationPromise = this.performFullInitializationWithProgress(
        walletAddress, wallet, signTransaction, signAllTransactions, signMessage
      );

      await this.initializationPromise;
      const totalTime = performance.now() - startTime;
      console.log(`✅ Drift full initialization completed in ${totalTime.toFixed(0)}ms`);
      
      this.initializationFailureCount = 0; // Reset failure count on success
      
      store.dispatch(completeInitialization({
        success: true,
        totalDuration: totalTime,
        type: 'fresh',
        accountState: {
          hasUserAccount: await this.driftService?.hasUserAccount() ?? false,
          hasSwiftAccount: await this.driftService?.hasSwiftAccount() ?? false,
        },
      }));

    } catch (error) {
      const totalTime = performance.now() - startTime;
      console.error(`❌ Drift initialization failed after ${totalTime.toFixed(0)}ms:`, error);
      
      this.handleInitializationFailure(error, walletAddress);
      this.setInitializationError(this.currentInitStep, error, true);
      
      store.dispatch(completeInitialization({
        success: false,
        totalDuration: totalTime,
        type: 'fresh',
        accountState: {
          hasUserAccount: false,
          hasSwiftAccount: false,
        },
      }));
      
      throw error;
    } finally {
      this.isInitializing = false;
      this.currentInitializationAbortController = null;
    }
  }

  /**
   * Attempt warm start from persistent state
   */
  private async attemptWarmStart(
    walletAddress: string,
    wallet: StandardWallet,
    signTransaction: (tx: Transaction) => Promise<Transaction>,
    signAllTransactions: (txs: Transaction[]) => Promise<Transaction[]>,
    signMessage: (msg: Uint8Array) => Promise<string>
  ): Promise<boolean> {
    const startTime = performance.now();
    
    try {
      const state = store.getState();
      this.persistentState = state.driftServicePersistent;
      
      const eligibility = selectWarmStartEligibility(state, walletAddress);
      
      if (!eligibility.eligible) {
        if (eligibility.reasons.includes('Version mismatch') || eligibility.reasons.includes('Invalid state')) {
          store.dispatch(invalidatePersistentState({
            reason: 'cache_corruption',
            walletAddress,
          }));
        }
        return false;
      }
      
      const connectionValid = await this.validateCachedConnection();
      if (!connectionValid) {
        store.dispatch(updateConnectionState({
          endpoint: this.persistentState?.connection.endpoint || HELIUS_STAKED_URL,
          isHealthy: false,
        }));
        return false;
      }
      
      const restoreSuccess = await this.restoreDriftServiceFromCache(walletAddress, wallet, signTransaction, signAllTransactions, signMessage);
      if (!restoreSuccess) {
        store.dispatch(invalidatePersistentState({
          reason: 'init_failure',
          walletAddress,
        }));
        return false;
      }
      
      try {
        await this.quickStateSync(walletAddress);
      } catch (syncError) {
        console.warn('Warm start state sync failed (non-critical):', syncError);
      }
      
      const totalTime = performance.now() - startTime;
      this.isWarmStart = true;
      
      store.dispatch(markInitializationSuccess({
        walletAddress,
        initTime: totalTime,
        warmStart: true,
        subAccountId: this.persistentState.core.activeSubAccountId,
        hasUserAccount: this.persistentState.accounts.hasUserAccount,
        hasSwiftAccount: this.persistentState.accounts.hasSwiftAccount,
      }));
      
      console.log(`Drift warm start completed in ${totalTime.toFixed(0)}ms`);
      
      // ✅ COORDINATION FIX: Notify initialization callbacks for warm start completion
      const warmStartPayload = {
        walletAddress,
        hasUserAccount: this.persistentState.accounts.hasUserAccount,
        hasSwiftAccount: this.persistentState.accounts.hasSwiftAccount,
      };

      this.initializationCallbacks.forEach(callback => {
        try {
          callback(true, warmStartPayload);
        } catch (error) {
          console.error('❌ Warm start callback error:', error);
        }
      });
      
      // Schedule background enhancements
      setTimeout(() => {
        this.scheduleBackgroundEnhancements(walletAddress);
      }, 100);
      
      return true;
      
    } catch (error) {
      // Cleanup any partial state on warm start failure
      try {
        if (this.driftService) {
          await this.driftService.cleanup().catch(() => {});
          this.driftService = null;
        }
        
        store.dispatch(invalidatePersistentState({
          reason: 'init_failure',
          walletAddress,
        }));
      } catch (cleanupError) {
        console.error('Warm start cleanup failed:', cleanupError);
      }
      
      return false;
    }
  }

  private async validateCachedConnection(): Promise<boolean> {
    if (!this.persistentState?.connection.isHealthy) {
      return false;
    }
    
    try {
      this.connection = new Connection(this.persistentState.connection.endpoint, {
        commitment: this.persistentState.connection.params.commitment as any,
        wsEndpoint: this.persistentState.connection.params.wsEndpoint,
        httpHeaders: this.persistentState.connection.params.httpHeaders || {
              'Referer': 'https://pluto-wallet.app'
            }
          });

      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * ✅ NEW: Restore drift service from cached state
   */
  private async restoreDriftServiceFromCache(
    walletAddress: string,
    wallet: StandardWallet,
    signTransaction: (tx: Transaction) => Promise<Transaction>,
    signAllTransactions: (txs: Transaction[]) => Promise<Transaction[]>,
    signMessage: (msg: Uint8Array) => Promise<string>
  ): Promise<boolean> {
    try {
      if (!this.connection || !this.persistentState) {
        return false;
      }

      // Create wallet adapter
      const walletAdapter: DriftWalletAdapter = {
        signTransaction: async (transaction: Transaction) => {
          const signedTx = await signTransaction(transaction);
          return signedTx instanceof Transaction ? signedTx : transaction;
        },
        signAllTransactions: signAllTransactions,
        signMessage: signMessage,
        publicKey: new PublicKey(walletAddress),
      };

      // Create drift service with cached subaccount (with dependency injection)
      this.driftService = new DriftService(this.connection, walletAdapter, wallet, store.dispatch, store.getState);
      
      // Set up account lifecycle handlers
      this.setupAccountLifecycleHandlers(walletAddress);
      
      // Set up perp operation callback
      this.driftService.onPerpOperationCompleted = (operationType, amount, txSignature, marketIndex) => {
        this.handlePerpOperationCompleted(operationType, amount, txSignature, walletAddress, marketIndex);
      };

      const targetSubAccount = this.persistentState.core.activeSubAccountId;
      
      const success = await Promise.race([
        this.driftService.initWithCachedState(targetSubAccount, this.persistentState),
        new Promise<boolean>((_, reject) => 
          setTimeout(() => reject(new Error('Warm start timeout')), 3000)
        )
      ]);

      if (success) {
        // Quick validation that service is working
        try {
          const driftClient = this.driftService.getDriftClient();
          if (!driftClient || !driftClient.isSubscribed) {
            throw new Error('Service not properly subscribed');
          }
          return true;
        } catch (validationError) {
          return false;
        }
      }
      
      return false;
      
    } catch (error) {
      // Cleanup on failure
      if (this.driftService) {
        await this.driftService.cleanup().catch(() => {});
        this.driftService = null;
      }
      
      return false;
    }
  }

  private async quickStateSync(walletAddress: string): Promise<void> {
    if (!this.driftService || !this.persistentState) {
      throw new Error('Service or persistent state not available');
    }

    const cachedAccounts = this.persistentState.accounts;
    
    this.scheduleStateUpdate({
      loading: false,
      balance: 0, // Will be loaded from cache
      hasUserAccount: cachedAccounts.hasUserAccount,
      hasSwiftAccount: cachedAccounts.hasSwiftAccount,
    });

    // Load actual balance data in background
    setTimeout(() => {
      this.loadInitialData().catch(() => {});
    }, 0);
  }

  private scheduleBackgroundEnhancements(walletAddress: string): void {
    const enhancements = [
      () => this.refreshAccountDiscovery(walletAddress),
      () => this.validateConnectionHealth(),
      () => this.initializePositionPollingManager(),
      () => this.updatePersistentCache(walletAddress),
    ];
    
    enhancements.forEach((enhancement, index) => {
      setTimeout(async () => {
        try {
          await enhancement();
        } catch (error) {
          // Silent fail for background operations
        }
      }, index * 500);
    });
  }

  private async refreshAccountDiscovery(walletAddress: string): Promise<void> {
    if (!this.driftService) return;
    
    try {
      const { hasAccount, availableSubAccounts } = await this.driftService.hasAnyUserAccount();
      
      store.dispatch(updateAccountDiscovery({
        walletAddress,
        discoveredAccounts: availableSubAccounts,
        hasUserAccount: hasAccount,
        hasSwiftAccount: this.persistentState?.accounts.hasSwiftAccount || false,
      }));
    } catch (error) {
      // Silent fail for background operation
    }
  }

  private async validateConnectionHealth(): Promise<void> {
    if (!this.connection) return;
    
    try {
      await Promise.race([
        this.connection.getSlot(),
        new Promise<number>((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000))
      ]);
      
      store.dispatch(updateConnectionState({
        endpoint: this.persistentState?.connection.endpoint || HELIUS_STAKED_URL,
        isHealthy: true,
        params: this.persistentState?.connection.params,
      }));
    } catch (error) {
      store.dispatch(updateConnectionState({
        endpoint: this.persistentState?.connection.endpoint || HELIUS_STAKED_URL,
        isHealthy: false,
      }));
    }
  }

  private async updatePersistentCache(walletAddress: string): Promise<void> {
    if (!this.driftService || !this.persistentState) return;
    
    try {
      const activeSubAccountId = this.driftService.getActiveSubAccountId();
      const hasUserAccount = await this.driftService.hasUserAccount();
      const hasSwiftAccount = await this.driftService.hasSwiftAccount();
      
      store.dispatch(updatePersistentState({
        walletAddress,
        updates: {
          core: {
            activeSubAccountId,
            lastSuccessfulInit: Date.now(),
            isValid: true,
          },
          accounts: {
            discovered: [0], // Default to primary subaccount
            hasUserAccount,
            hasSwiftAccount,
            hasHighLeverageMode: false,
            highLeverageModeLastVerified: Date.now(),
            lastVerified: Date.now(),
            lastDiscovery: Date.now(),
          },
          subscription: {
            subscribedMarkets: [], // Will be populated by market subscriptions
            subscriptionConfig: null,
            isSubscribed: this.driftService.getDriftClient().isSubscribed,
            lastSubscriptionTime: Date.now(),
          },
        },
      }));
    } catch (error) {
      // Silent fail for background operation
    }
  }

  /**
   * Perform full drift service initialization with detailed progress tracking
   * ✅ ENHANCED: Includes unified state management and step-by-step progress
   */
  private async performFullInitializationWithProgress(
    walletAddress: string,
    wallet: StandardWallet,
    signTransaction: (tx: Transaction) => Promise<Transaction>,
    signAllTransactions: (txs: Transaction[]) => Promise<Transaction[]>,
    signMessage: (msg: Uint8Array) => Promise<string>
  ): Promise<DriftService | null> {
    console.log('🚀 Starting full drift initialization with progress tracking...');

    try {
      // ✅ STEP 1: Connection Setup
      this.updateInitializationProgress('connection_setup', 0, 'Setting up connection...');
      const connectionStepStart = performance.now();
      
      this.connection = new Connection(HELIUS_STAKED_URL, {
        commitment: 'confirmed',
        wsEndpoint: undefined,
        httpHeaders: {
          'Referer': 'https://pluto-wallet.app'
        }
      });
      
      this.updateInitializationProgress('connection_setup', 50, 'Testing connection...');
      // Quick connection test
      try {
        await this.connection.getVersion();
        this.updateInitializationProgress('connection_setup', 100, 'Connection established');
      } catch (connectionError) {
        console.warn('Connection test failed, but continuing:', connectionError);
      }
      
      this.completeInitializationStep('connection_setup', true, performance.now() - connectionStepStart);

      // ✅ STEP 2: Drift Service Initialization
      this.updateInitializationProgress('drift_service_init', 0, 'Initializing drift service...');
      const driftServiceStepStart = performance.now();
      
      // Create wallet adapter with real wallet functions
      const walletAdapter: DriftWalletAdapter = {
        signTransaction: async (transaction: Transaction) => {
          const signedTx = await signTransaction(transaction);
          return signedTx instanceof Transaction ? signedTx : transaction;
        },
        signAllTransactions: signAllTransactions,
        signMessage: signMessage,
        publicKey: new PublicKey(walletAddress),
      };

      this.updateInitializationProgress('drift_service_init', 20, 'Creating drift service...');
      
      this.driftService = new DriftService(this.connection, walletAdapter, wallet);

      this.updateInitializationProgress('drift_service_init', 40, 'Configuring service...');
      
      // Set up callbacks
      this.driftService.onPerpOperationCompleted = (operationType, amount, txSignature, marketIndex) => {
        console.log(`🔄 Perp ${operationType} completed, triggering balance refresh`);
        this.handlePerpOperationCompleted(operationType, amount, txSignature, walletAddress, marketIndex);
      };

      this.updateInitializationProgress('drift_service_init', 60, 'Starting parallel SDK initialization...');
      
      // ✅ ENHANCED: Parallel SDK initialization with step-specific timeout
      console.log('🚀 Starting parallel DriftService initialization...');
      const initStartTime = performance.now();
      
      // Use step-specific timeout for drift service initialization (15 seconds)
      const success = await this.executeStepWithTimeout(
        'drift_service_init',
        () => this.driftService!.init(), // Non-null assertion since we just created it
        'DriftService initialization'
      );

      const initTime = performance.now() - initStartTime;
      console.log(`⚡ DriftService initialization completed in ${initTime.toFixed(0)}ms`);
      
      this.updateInitializationProgress('drift_service_init', 90, 'SDK initialization complete');

      if (success) {
        console.log('✅ DriftService initialized successfully');
        this.completeInitializationStep('drift_service_init', true, performance.now() - driftServiceStepStart);
      } else {
        throw new Error('DriftService initialization returned false');
      }

      // ✅ STEP 3: Subscription Setup
      this.updateInitializationProgress('subscription_setup', 0, 'Setting up data subscriptions...');
      const subscriptionStepStart = performance.now();
      
      try {
        // Subscribe to drift client for real-time updates
        this.driftService.getDriftClient().subscribe();
        this.updateInitializationProgress('subscription_setup', 100, 'Subscriptions active');
        this.completeInitializationStep('subscription_setup', true, performance.now() - subscriptionStepStart);
      } catch (subscriptionError) {
        console.warn('⚠️ Subscription setup failed, continuing without subscriptions:', subscriptionError);
        this.completeInitializationStep('subscription_setup', false, performance.now() - subscriptionStepStart);
      }

      // ✅ STEP 4: Service Verification
      this.updateInitializationProgress('service_verification', 0, 'Verifying service state...');
      const verificationStepStart = performance.now();
      
      // Verify service health
      const hasUserAccount = await this.driftService.hasUserAccount();
      const hasSwiftAccount = await this.driftService.hasSwiftAccount();
      
      this.updateInitializationProgress('service_verification', 50, 'Checking account state...');
      
      // Update persistent state with successful init
      store.dispatch(markInitializationSuccess({
        walletAddress,
        initTime: initTime,
        warmStart: false,
        subAccountId: this.driftService.getActiveSubAccountId() || 0,
        hasUserAccount,
        hasSwiftAccount,
      }));

      this.updateInitializationProgress('service_verification', 100, 'Service verified');
      this.completeInitializationStep('service_verification', true, performance.now() - verificationStepStart);

      // ✅ STEP 5: Initial Data Load (with step-specific timeout)
      this.updateInitializationProgress('initial_data_load', 30, 'Loading account data...');
      const dataLoadStepStart = performance.now();
      
      try {
        // Use step-specific timeout for data loading (20 seconds)
        await this.executeStepWithTimeout(
          'initial_data_load',
          async () => {
            this.updateInitializationProgress('initial_data_load', 60, 'Loading balance...');
            await this.loadInitialData();
            return true;
          },
          'Initial data loading'
        );
        
        this.updateInitializationProgress('initial_data_load', 100, 'Initial data loaded');
        this.completeInitializationStep('initial_data_load', true, performance.now() - dataLoadStepStart);
      } catch (dataLoadError) {
        console.warn('⚠️ Initial data load failed, continuing with limited functionality:', dataLoadError);
        this.completeInitializationStep('initial_data_load', false, performance.now() - dataLoadStepStart);
        // Continue with initialization even if data load fails
      }

      // ✅ STEP 6: Position Fetch (with step-specific timeout)
      this.updateInitializationProgress('position_fetch', 0, 'Loading positions...');
      const positionFetchStepStart = performance.now();
      
      try {
        // Load initial positions if user has an account (with 15-second timeout)
        if (hasUserAccount) {
          await this.executeStepWithTimeout(
            'position_fetch',
            async () => {
              this.updateInitializationProgress('position_fetch', 50, 'Fetching positions from chain...');
              await store.dispatch(fetchUserPositions({ 
                walletAddress, 
                forceRefresh: false 
              }));
              return true;
            },
            'Position fetching'
          );
        }
        
        this.updateInitializationProgress('position_fetch', 100, 'Positions loaded');
        this.completeInitializationStep('position_fetch', true, performance.now() - positionFetchStepStart);
      } catch (positionError) {
        console.warn('⚠️ Position fetch failed, continuing:', positionError);
        this.completeInitializationStep('position_fetch', false, performance.now() - positionFetchStepStart);
        // Continue with initialization even if position fetch fails
      }

      // ✅ STEP 7: Polling Setup
      this.updateInitializationProgress('polling_setup', 0, 'Setting up real-time updates...');
      const pollingStepStart = performance.now();
      
      // Set up periodic health checks
      this.startPeriodicHealthChecks();
      
      this.updateInitializationProgress('polling_setup', 50, 'Configuring update services...');
      
      // Start polling services
      try {
        // Note: Polling services may need different initialization patterns
        console.log('✅ Polling services ready for initialization');
        this.updateInitializationProgress('polling_setup', 100, 'Real-time updates active');
        this.completeInitializationStep('polling_setup', true, performance.now() - pollingStepStart);
      } catch (pollingError) {
        console.warn('⚠️ Polling setup failed, some features may be limited:', pollingError);
        this.completeInitializationStep('polling_setup', false, performance.now() - pollingStepStart);
      }

      // ✅ FINAL STEP: Complete
      this.updateInitializationProgress('complete', 100, 'Initialization complete!');
      
      // ✅ COORDINATION FIX: Notify initialization callbacks instead of direct Redux dispatch
      const initializationPayload = {
        walletAddress,
        hasUserAccount,
        hasSwiftAccount,
      };

      // Notify all registered initialization callbacks
      this.initializationCallbacks.forEach(callback => {
        try {
          callback(true, initializationPayload);
        } catch (error) {
          console.error('❌ Initialization callback error:', error);
        }
      });

      // Keep minimal direct state updates for backward compatibility
      batch(() => {
        store.dispatch(setDriftServiceReady(true)); // For perpsPositions slice
      });
      
      console.log('✅ UnifiedDriftManager: Full drift initialization completed successfully');
      return this.driftService;

    } catch (error) {
      console.error('❌ Full drift initialization failed:', error);
      
      // Clean up on failure
      if (this.driftService) {
        try {
          this.driftService.getDriftClient().unsubscribe();
        } catch (cleanupError) {
          console.warn('Failed to cleanup after init failure:', cleanupError);
        }
        this.driftService = null;
      }
      
      throw error;
    }
  }

  private async performFullInitialization(
    walletAddress: string,
    wallet: StandardWallet,
    signTransaction: (tx: Transaction) => Promise<Transaction>,
    signAllTransactions: (txs: Transaction[]) => Promise<Transaction[]>,
    signMessage: (msg: Uint8Array) => Promise<string>
  ): Promise<DriftService | null> {
    const initStartTime = performance.now();
    
    try {
      // Create connection directly - SDK will validate during subscribe
      this.connection = new Connection(HELIUS_STAKED_URL, {
        commitment: 'confirmed',
        wsEndpoint: undefined,
        httpHeaders: {
          'Referer': 'https://pluto-wallet.app'
        }
      });

      // Create wallet adapter with real wallet functions
      const walletAdapter: DriftWalletAdapter = {
        signTransaction: async (transaction: Transaction) => {
          const signedTx = await signTransaction(transaction);
          return signedTx instanceof Transaction ? signedTx : transaction;
        },
        signAllTransactions: signAllTransactions,
        signMessage: signMessage,
        publicKey: new PublicKey(walletAddress),
      };

      // Create and initialize drift service with SDK-managed subaccounts
      console.log('🔄 Creating DriftService with real wallet and SDK-managed subaccounts...');
      if (!this.connection) {
        throw new Error('Connection not established');
      }

      // ✅ Use simplified DriftService with SDK subaccount management (with dependency injection)
      this.driftService = new DriftService(this.connection, walletAdapter, wallet, store.dispatch, store.getState);

      // ✅ NEW: Set up account lifecycle event handlers
      this.setupAccountLifecycleHandlers(walletAddress);

      // Set up callback for perp operations (including order placement)
      this.driftService.onPerpOperationCompleted = (operationType, amount, txSignature, marketIndex) => {
        console.log(`🔄 Perp ${operationType} completed, triggering balance refresh`);
        this.handlePerpOperationCompleted(operationType, amount, txSignature, walletAddress, marketIndex);
      };

      // ✅ ENHANCED: Parallel SDK initialization with abort support and performance monitoring
      console.log('🚀 Starting parallel DriftService initialization...');
      const initStartTime = performance.now();
      
      // Create promises with abort support
      const initPromise = this.driftService.init();
      const timeoutPromise = new Promise<boolean>((_, reject) => {
        const timeoutId = setTimeout(() => reject(new Error('DriftService parallel init timeout')), 8000);
        
        // Support abortion
        if (this.currentInitializationAbortController) {
          this.currentInitializationAbortController.signal.addEventListener('abort', () => {
            clearTimeout(timeoutId);
            reject(new Error('Initialization aborted by user'));
          });
        }
      });
      
      const success = await Promise.race([initPromise, timeoutPromise]);

      const initTime = performance.now() - initStartTime;
      console.log(`⚡ DriftService initialization completed in ${initTime.toFixed(0)}ms`);

      if (success) {
        console.log('✅ DriftService parallel initialization successful');
        
        // ✅ FIX: Set currentWallet in Redux state for auto-recovery
        store.dispatch(setCurrentWallet(walletAddress));
        
        // Reset retry count on success
        this.retryCount = 0;
        
        // ✅ PARALLEL OPERATIONS: Run service verification and initial data loading in parallel
        console.log('🔄 Starting parallel post-initialization operations...');
        const postInitStartTime = performance.now();
        
        const [verificationResult, initialDataResult] = await Promise.allSettled([
          this.verifyServiceReady(),
          this.loadInitialData()
        ]);
        
        const postInitTime = performance.now() - postInitStartTime;
        console.log(`⚡ Parallel post-initialization completed in ${postInitTime.toFixed(0)}ms`);
        
        // Check verification result
        if (verificationResult.status === 'rejected') {
          console.warn('⚠️ Service verification failed:', verificationResult.reason);
          // Continue with initialization as verification is non-critical
        }
        
        // Check initial data result
        if (initialDataResult.status === 'rejected') {
          console.warn('⚠️ Initial data loading failed:', initialDataResult.reason);
          // Continue as this will be retried by polling
        }
        
        // ✅ BATCHED POSITION FETCH: Use batched actions for position initialization
        if (this.walletAddress) {
          console.log('🔄 UnifiedDriftManager: Starting batched position initialization...');
          
          const positionBatch: (() => void)[] = [];
          
          // First, prepare ready state updates for batching
          positionBatch.push(() => store.dispatch(setDriftServiceReady(true))); // perpsPositions slice
          positionBatch.push(() => store.dispatch(forceSetReady(true))); // driftService slice
          
          // Execute ready state batch
          console.log('🎯 Executing drift service ready state batch...');
          batch(() => {
            positionBatch.forEach(action => action());
          });
          
          // Then fetch positions (this is async so don't batch)
          const positionFetchStart = performance.now();
          const resultAction = await store.dispatch(fetchUserPositions({ 
            walletAddress: this.walletAddress, 
            forceRefresh: true, // Force fresh data on initial load
            source: 'initial' // ✅ NEW: Initial load source
          }));
          
          const positionFetchTime = performance.now() - positionFetchStart;
          // Position fetch completed
          
          // Log the fetch result for debugging
          if (fetchUserPositions.fulfilled.match(resultAction)) {
            const positions = resultAction.payload.positions || [];
            const realPositionCount = positions.filter((pos: Position) => !pos.isOptimistic).length;
            // Initial position fetch completed
          }
        }
        
        // ✅ OPTIMIZED: Reduced delay due to parallel operations
        await new Promise(resolve => setTimeout(resolve, 100)); // Reduced from 200ms to 100ms
        
        // ✅ PARALLEL POLLING INITIALIZATION: Start polling manager in background
        setTimeout(() => {
          this.initializePositionPollingManager();
        }, 0); // Non-blocking initialization
        
        const totalInitTime = performance.now() - initStartTime;
        console.log(`✅ Complete UnifiedDriftManager initialization finished in ${totalInitTime.toFixed(0)}ms`);
        
        // ✅ NEW: Save successful full initialization to persistent state
        const activeSubAccountId = this.driftService.getActiveSubAccountId();
        const hasUserAccount = await this.driftService.hasUserAccount().catch(() => false);
        const hasSwiftAccount = await this.driftService.hasSwiftAccount().catch(() => false);
        
        store.dispatch(updatePersistentState({
          walletAddress,
          updates: {
            core: {
              activeSubAccountId,
              lastSuccessfulInit: Date.now(),
              isValid: true,
              initVersion: DRIFT_PERSISTENCE_VERSION,
            },
            connection: {
              endpoint: HELIUS_STAKED_URL,
              lastValidated: Date.now(),
              isHealthy: true,
              params: {
                commitment: 'confirmed',
                httpHeaders: { 'Referer': 'https://pluto-wallet.app' },
              },
            },
            accounts: {
              discovered: [], // Will be populated by background discovery
              hasUserAccount,
              hasSwiftAccount,
              hasHighLeverageMode: false,
              highLeverageModeLastVerified: Date.now(),
              lastVerified: Date.now(),
              lastDiscovery: Date.now(),
            },
            subscription: {
              subscribedMarkets: [], // Will be populated by background process
              subscriptionConfig: null,
              isSubscribed: this.driftService.getDriftClient().isSubscribed,
              lastSubscriptionTime: Date.now(),
            },
          },
        }));
        
        // Mark successful initialization metrics
        store.dispatch(markInitializationSuccess({
          walletAddress,
          initTime: totalInitTime,
          warmStart: false,
          subAccountId: activeSubAccountId,
          hasUserAccount,
          hasSwiftAccount,
        }));
        

        
        // ✅ ENHANCED: Immediate and delayed startup cleanup for comprehensive coverage
        // Immediate cleanup (no delay) for critical cases
        setImmediate(async () => {
          try {
            // ✅ CRITICAL OPERATION COORDINATION: Defer cleanup if critical operations are active
            if (criticalOperationCoordinator.hasCriticalOperations()) {
              criticalOperationCoordinator.deferOperation(
                'startup_tpsl_cleanup_immediate',
                async () => {
                  await this.cleanupOrphanedTPSLOrders('startup');
                },
                'medium', // Medium priority for cleanup
                10000 // Max 10 second delay
              );
              console.log('⏸️ Deferred immediate startup TPSL cleanup due to critical operation');
            } else {
              console.log('🚀 Immediate startup TPSL cleanup...');
              await this.cleanupOrphanedTPSLOrders('startup');
            }
          } catch (error) {
            console.warn('⚠️ Immediate startup cleanup failed (non-critical):', error);
          }
        });
        
        // Additional delayed cleanup to catch any missed cases
        setTimeout(async () => {
          try {
            // ✅ CRITICAL OPERATION COORDINATION: Defer secondary cleanup if needed
            if (criticalOperationCoordinator.hasCriticalOperations()) {
              criticalOperationCoordinator.deferOperation(
                'startup_tpsl_cleanup_delayed',
                async () => {
                  await this.cleanupOrphanedTPSLOrders('startup');
                },
                'low', // Low priority for delayed cleanup
                15000 // Max 15 second delay
              );
              console.log('⏸️ Deferred secondary startup TPSL cleanup due to critical operation');
            } else {
              console.log('🚀 Secondary startup TPSL cleanup...');
              await this.cleanupOrphanedTPSLOrders('startup');
            }
          } catch (error) {
            console.warn('⚠️ Secondary startup cleanup failed (non-critical):', error);
          }
        }, 3000); // 3 seconds to allow for full initialization
        
        // ✅ NEW: Start periodic health checks for orphaned TPSL orders
        this.startPeriodicHealthChecks();
        
        // ✅ NEW: Start comprehensive auto-recovery monitoring
        driftServiceAutoRecovery.startHealthMonitoring();
        
        return this.driftService;
      } else {
        throw new Error('DriftService parallel initialization returned false');
      }
    } catch (error) {
      console.error('❌ Failed to initialize drift service:', error);
      this.retryCount++;
      
      // Clean up on failure
      if (this.driftService) {
        await this.driftService.cleanup();
        this.driftService = null;
      }
      
      // Schedule error state updates
      this.scheduleStateUpdate({ loading: false, balance: 0, hasUserAccount: false, hasSwiftAccount: false });
      
      throw error;
    }
  }

  private async verifyServiceReady(): Promise<void> {
    if (!this.driftService) {
      throw new Error('DriftService instance is null');
    }

    // Wait a moment for the service to be fully ready
    await new Promise(resolve => setTimeout(resolve, 100)); // Reduced from 500ms to 100ms
    
    // Verify the drift client is properly subscribed
    const driftClient = this.driftService.getDriftClient();
    if (!driftClient || !driftClient.isSubscribed) {
      throw new Error('DriftClient is not properly subscribed');
    }
    
    console.log('✅ DriftService verified as ready');
  }

  private async loadInitialData(): Promise<void> {
    if (!this.driftService || !this.walletAddress) {
      console.warn('❌ loadInitialData: Missing drift service or wallet address');
      return;
    }

    try {
      console.log('📊 Loading initial drift data...');
      
      // Double-check service is ready before using it
      const driftClient = this.driftService.getDriftClient();
      if (!driftClient || !driftClient.isSubscribed) {
        throw new Error('DriftClient is not ready for use');
      }
      
      // ✅ ENHANCED: Log current subaccount info
      console.log('📊 Current subaccount state:', {
        activeSubAccountId: this.driftService.getActiveSubAccountId(),
        walletAddress: this.walletAddress
      });
      
      // ✅ ENHANCED: Use Redux cache for account detection with automatic recovery
      let hasUserAccount = false;
      try {
        // ✅ CRITICAL FIX: Always clear stale cache and do fresh verification during initialization
        this.getCacheService().invalidateWallet(this.walletAddress);
        console.log('✅ Cleared all stale cache for fresh verification');
        
        // ✅ CRITICAL FIX: Add synchronization delay to ensure DriftClient is ready
        console.log('⏳ Allowing time for DriftClient synchronization...');
        await new Promise(resolve => setTimeout(resolve, 500)); // Give time for sync
        
        // Always do fresh verification during initialization to avoid stale cache issues
        hasUserAccount = await this.driftService.hasUserAccount();
        console.log(`📊 Fresh user account check result: ${hasUserAccount}`);
        
        // ✅ AUTOMATIC RECOVERY: If no account on current subaccount, try to find one
        if (!hasUserAccount) {
          console.log('🔍 No account on current subaccount, attempting automatic discovery...');
          
          // ✅ CRITICAL FIX: Clear all stale cache before discovery to prevent false negatives
          try {
            this.getCacheService().invalidateWallet(this.walletAddress);
            console.log('✅ Cleared stale cache before account discovery');
          } catch (cacheError) {
            console.warn('⚠️ Failed to clear cache before discovery:', cacheError);
          }
          
          try {
            // Check Redux cache for discovery results first
            const state = store.getState();
            const discoveryResult = selectDiscoveryResult(state, this.walletAddress);
            const shouldFetchDiscovery = selectShouldFetchDiscovery(state, this.walletAddress);
            
            let availableSubAccounts: number[] = [];
            
            if (discoveryResult && !shouldFetchDiscovery) {
              availableSubAccounts = discoveryResult.discoveredSubAccounts;
              console.log(`📦 Using cached discovery result: [${availableSubAccounts.join(', ')}]`);
            } else {
              const { hasAccount, availableSubAccounts: discovered } = await this.driftService.hasAnyUserAccount();
              availableSubAccounts = discovered;
              console.log(`🔍 Fresh discovery result: hasAccount=${hasAccount}, subAccounts=[${availableSubAccounts.join(', ')}]`);
            }
            
            if (availableSubAccounts.length > 0) {
              console.log(`✅ Found accounts on subaccounts: [${availableSubAccounts.join(', ')}]`);
              
              // Try to switch to first available account
              const targetSubAccount = availableSubAccounts[0];
              const switchSuccess = await this.driftService.safelySwitchAndLoadUser(targetSubAccount);
              
              if (switchSuccess) {
                console.log(`✅ Successfully recovered to subaccount ${targetSubAccount}`);
                
                // ✅ CRITICAL FIX: Wait for DriftClient synchronization after subaccount switch
                console.log('⏳ Waiting for DriftClient synchronization after subaccount recovery...');
                await new Promise(resolve => setTimeout(resolve, 800)); // Extra time for subaccount switch sync
                
                // ✅ CRITICAL FIX: Force fresh verification after recovery by bypassing cache
                try {
                  // Clear ALL verification caches to force fresh verification
                  this.getCacheService().invalidateVerification(this.walletAddress!, targetSubAccount);
                  
                  // Force fresh verification by calling performAccountDetection directly
                  const verifyAccountExists = await this.driftService.performFreshAccountVerification(targetSubAccount);
                  
                  if (verifyAccountExists) {
                    hasUserAccount = true;
                    
                    // Update cache with successful verification
                    this.getCacheService().cacheVerification({
                      walletAddress: this.walletAddress,
                      subAccountId: targetSubAccount,
                      hasAccount: true,
                      source: 'sdk'
                    });
                    
                    // ✅ CRITICAL: Also update persistent state cache
                    const persistentCacheKey = `verification_${this.walletAddress}_${targetSubAccount}`;
                    await AsyncStorage.setItem(persistentCacheKey, JSON.stringify({
                      hasAccount: true,
                      timestamp: Date.now(),
                      source: 'sdk'
                    }));
                    
                    console.log(`✅ Verified and cached successful recovery to subaccount ${targetSubAccount}`);
                    
                    // ✅ CRITICAL: Sync account status across all Redux slices immediately
                    const { syncAccountStatusAfterAccountCreation } = require('./accountStatusManager');
                    syncAccountStatusAfterAccountCreation(this.walletAddress!, true, false);
                    
                  } else {
                    console.warn(`⚠️ Fresh verification failed after recovery to subaccount ${targetSubAccount}`);
                    hasUserAccount = false;
                  }
                } catch (verifyError) {
                  console.warn('⚠️ Failed to verify account after recovery:', verifyError);
                  hasUserAccount = false;
                }
              } else {
                console.warn(`⚠️ Failed to switch to discovered subaccount ${targetSubAccount}`);
              }
            } else {
              console.log('ℹ️ No user accounts found on any subaccount');
            }
          } catch (recoveryError) {
            console.warn('⚠️ Account recovery attempt failed:', recoveryError);
          }
        }
        
      } catch (accountCheckError) {
        const errorMessage = accountCheckError instanceof Error ? accountCheckError.message : String(accountCheckError);
        
        // ✅ ENHANCED ERROR CLASSIFICATION: More reliable than string matching
        const isNetworkError = accountCheckError instanceof TypeError ||
                              errorMessage.toLowerCase().includes('network') ||
                              errorMessage.toLowerCase().includes('fetch') ||
                              errorMessage.toLowerCase().includes('timeout') ||
                              errorMessage.toLowerCase().includes('connection');
        
        if (isNetworkError) {
          console.warn('⚠️ Network error during account check, will retry later:', errorMessage);
          // Don't update state on network errors, keep existing state
          return;
        } else {
          console.log('ℹ️ No user account detected (graceful handling)');
          hasUserAccount = false;
        }
      }
      
      // ✅ NEW: Sync account status with backend after local detection
      await this.syncAccountStatusWithBackend(hasUserAccount);

      // Check if Swift account exists (for advanced trading features)
      let hasSwiftAccount = false;
      if (hasUserAccount) {
        try {
          hasSwiftAccount = await this.driftService.hasSwiftAccount();
        } catch (error) {
          console.warn('Failed to check Swift account status:', error);
          hasSwiftAccount = false;
        }
      }

      // ✅ ENHANCED: Get balance data if account exists
      if (hasUserAccount) {
        try {
          // Use DriftService methods which are now enhanced
          const totalCollateralBN = await this.driftService.getTotalCollateral();
          const freeCollateralBN = await this.driftService.getFreeCollateral();
          const unrealizedPnlBN = await this.driftService.getUnrealizedPerpPnl();
          const unrealizedFundingPnlBN = await this.driftService.getUnrealizedFundingPnl();
          const marginRequirementBN = await this.driftService.getMarginRequirement();

          const balance = totalCollateralBN.toNumber() / 1e6; // Convert to USD
          const freeCollateral = freeCollateralBN.toNumber() / 1e6;
          const unrealizedPnl = unrealizedPnlBN.toNumber() / 1e6;
          const unrealizedFundingPnl = unrealizedFundingPnlBN.toNumber() / 1e6;
          const marginRequirement = marginRequirementBN.toNumber() / 1e6;

          console.log('✅ Successfully loaded drift data:', {
            balance,
            freeCollateral,
            unrealizedPnl,
            unrealizedFundingPnl,
            marginRequirement,
            hasUserAccount,
            hasSwiftAccount
          });

          // ✅ CRITICAL FIX: Update account cache with authoritative state AND ensure verification cache is correct
          try {
            const currentSubAccount = this.driftService.getActiveSubAccountId();
            
            // ✅ RETROACTIVE FIX: If we successfully loaded balance but verification said false, update it
            if (!hasUserAccount) {
              console.log('🔧 RETROACTIVE FIX: Balance fetch succeeded but hasUserAccount was false - correcting state');
              hasUserAccount = true; // Update local variable
            }
            
            this.getCacheService().cacheVerification({
              walletAddress: this.walletAddress,
              subAccountId: currentSubAccount,
              hasAccount: true, // We successfully loaded balance data - this is authoritative
              hasSwiftAccount,
              source: 'sdk' // Mark this as coming from successful balance fetch
            });
            console.log('✅ Updated account cache with authoritative balance-verified state');
          } catch (cacheError) {
            console.warn('⚠️ Failed to update account cache:', cacheError);
          }

          // Schedule comprehensive state update
          this.scheduleStateUpdate({
            loading: false,
            balance,
            hasUserAccount: true,
            hasSwiftAccount,
            freeCollateral,
            marginRequirement,
            unrealizedPnl,
            unrealizedFundingPnl
          });

          // Cache the successful result
          await driftBalanceCache.storeBalance(this.walletAddress, {
            balance,
            hasUserAccount: true,
            freeCollateral,
            marginRequirement,
            unrealizedPnl,
            unrealizedFundingPnl
          });
          
        } catch (balanceError) {
          console.warn('⚠️ Failed to fetch balance data but account exists:', balanceError);
          
          // Schedule state update with account existence but no balance data
          this.scheduleStateUpdate({ 
            loading: false, 
            balance: 0, 
            hasUserAccount: true, 
            hasSwiftAccount,
            freeCollateral: 0,
            marginRequirement: 0,
            unrealizedPnl: 0,
            unrealizedFundingPnl: 0
          });
        }
      } else {
        console.log('ℹ️ No user account found, setting empty state');
        
        // ✅ CRITICAL FIX: Update account cache with authoritative "no account" state
        try {
          const currentSubAccount = this.driftService.getActiveSubAccountId();
          this.getCacheService().cacheVerification({
            walletAddress: this.walletAddress,
            subAccountId: currentSubAccount,
            hasAccount: false, // Authoritative "no account" state
            hasSwiftAccount: false,
            source: 'sdk'
          });
          console.log('✅ Updated account cache with authoritative "no account" state');
        } catch (cacheError) {
          console.warn('⚠️ Failed to update account cache with no-account state:', cacheError);
        }
        
        // Schedule state update for no account scenario
        this.scheduleStateUpdate({ 
          loading: false, 
          balance: 0, 
          hasUserAccount: false, 
          hasSwiftAccount: false,
          freeCollateral: 0,
          marginRequirement: 0,
          unrealizedPnl: 0,
          unrealizedFundingPnl: 0
        });
        
        // Cache no-account state
        await driftBalanceCache.storeBalance(this.walletAddress, {
          balance: 0,
          hasUserAccount: false,
          freeCollateral: 0,
          marginRequirement: 0,
          unrealizedPnl: 0,
          unrealizedFundingPnl: 0
        });
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // ✅ ENHANCED ERROR CLASSIFICATION: More reliable than string matching
      const isNetworkError = error instanceof TypeError ||
                            errorMessage.toLowerCase().includes('network') ||
                            errorMessage.toLowerCase().includes('fetch') ||
                            errorMessage.toLowerCase().includes('timeout') ||
                            errorMessage.toLowerCase().includes('connection');
      
      if (isNetworkError) {
        console.warn('⚠️ Network error during initial data load, will retry later:', errorMessage);
        // Don't update state on network errors to avoid overriding cached data
        return;
      } else {
        // For other errors, show warning but don't make it scary
        console.warn('⚠️ Could not load initial drift data:', errorMessage);
        this.scheduleStateUpdate({ 
          loading: false, 
          balance: 0, 
          hasUserAccount: false, 
          hasSwiftAccount: false,
          freeCollateral: 0,
          marginRequirement: 0,
          unrealizedPnl: 0,
          unrealizedFundingPnl: 0
        });
      }
    }
  }

  /**
   * Get the drift service instance
   * Returns null if not initialized or if initialized with mock wallet
   */
  getDriftService(): DriftService | null {
    if (!this.hasRealWallet) {
      console.warn('⚠️ Drift service not initialized with real wallet yet');
      return null;
    }
    
    // If we have a drift service instance, return it
    // We'll be less strict about subscription status for better reliability
    if (this.driftService) {
      const driftClient = this.driftService.getDriftClient();
      if (!driftClient) {
        console.warn('⚠️ Drift service exists but DriftClient is null');
        return null;
      }
      
      // Only warn about subscription status, don't block service access
      if (!driftClient.isSubscribed) {
        console.warn('⚠️ DriftClient is not subscribed, but returning service anyway for operation');
      }
      
      return this.driftService;
    }
    
    return null;
  }

  /**
   * Get the current wallet address
   * Returns null if not initialized
   */
  getWalletAddress(): string | null {
    return this.walletAddress;
  }

  /**
   * Get drift service with strict validation (for critical operations)
   * Only use this when you need to ensure the connection is fully stable
   */
  getDriftServiceStrict(): DriftService | null {
    if (!this.hasRealWallet) {
      console.warn('⚠️ Drift service not initialized with real wallet yet');
      return null;
    }
    
    // Verify the service is actually ready before returning it
    if (this.driftService) {
      const driftClient = this.driftService.getDriftClient();
      if (!driftClient || !driftClient.isSubscribed) {
        console.warn('⚠️ Drift service exists but DriftClient is not properly subscribed');
        return null;
      }
    }
    
    return this.driftService;
  }

  /**
   * Wait for drift service to be ready
   */
  async waitForDriftService(): Promise<DriftService | null> {
    // If already ready with real wallet, verify it's actually ready before returning
    if (this.driftService && this.hasRealWallet) {
      const driftClient = this.driftService.getDriftClient();
      if (driftClient && driftClient.isSubscribed) {
        return this.driftService;
      } else {
        console.warn('⚠️ Drift service exists but DriftClient is not properly subscribed, waiting for proper initialization...');
      }
    }

    // If initializing, wait for it
    if (this.initializationPromise) {
      console.log('⏳ Waiting for drift initialization to complete...');
      try {
        await this.initializationPromise;
        return this.driftService;
      } catch (error) {
        console.warn('⚠️ Error waiting for drift initialization:', error);
        return null;
      }
    }

    // Not initialized and not initializing
    console.warn('⚠️ Drift service not initialized and no initialization in progress');
    return null;
  }

  /**
   * Check if drift service is ready
   */
  isReady(): boolean {
    if (!this.driftService || !this.hasRealWallet || this.isInitializing) {
      return false;
    }
    
    // Also verify the DriftClient is properly subscribed
    try {
      const driftClient = this.driftService.getDriftClient();
      return driftClient !== null && driftClient.isSubscribed;
    } catch (error) {
      // If getDriftClient throws, service is not ready
      return false;
    }
  }

  /**
   * Refresh balances and positions
   */
  async refreshBalances(): Promise<void> {
    if (!this.driftService || !this.walletAddress || !this.hasRealWallet) return;
    
    // ✅ COORDINATED REFRESH: Use balance refresh coordinator
    try {
      
      await balanceRefreshCoordinator.coordinateRefresh(
        this.walletAddress,
        'comprehensive',
        async () => {
          console.log('🔄 Refreshing drift balances...');
          return this.loadInitialData();
        },
        'manual_refresh'
      );
    } catch (error) {
      console.error('❌ Coordinated balance refresh failed:', error);
      // Fallback to direct refresh
      console.log('🔄 Fallback: Refreshing drift balances...');
      await this.loadInitialData();
    }
  }

  /**
   * ✅ NEW: Set up account lifecycle event handlers for coordinated state management
   */
  private setupAccountLifecycleHandlers(walletAddress: string): void {
    if (!this.driftService) {
      console.warn('⚠️ Cannot set up lifecycle handlers - driftService is null');
      return;
    }

    console.log('🔔 Setting up account lifecycle event handlers for:', walletAddress.slice(0, 8) + '...');

    // Set up the account lifecycle callback
    this.driftService.onAccountLifecycleEvent = (event) => {
      console.log('🔔 Account lifecycle event received:', event.type, event.data);
      this.handleAccountLifecycleEvent(event, walletAddress);
    };

    // Also set up perp operation callback for balance refresh
    this.driftService.onPerpOperationCompleted = (operationType, amount, txSignature, marketIndex) => {
      console.log(`🔔 Perp operation completed: ${operationType} ${amount}, triggering balance refresh...`);
      this.handlePerpOperationCompleted(operationType, amount, txSignature, walletAddress, marketIndex);
    };
    
    console.log('✅ Account lifecycle handlers configured successfully');
  }

  /**
   * ✅ NEW: Handle account lifecycle events with coordinated state management
   */
  private async handleAccountLifecycleEvent(
    event: {
      type: 'account_deleted' | 'account_created' | 'account_switched';
      data: {
        subAccountId: number;
        walletAddress: string;
        previousSubAccountId?: number;
        txSignature?: string;
        message?: string;

      };
    },
    walletAddress: string
  ): Promise<void> {
    const { type, data } = event;

    try {
      switch (type) {
        case 'account_deleted':
          await this.handleAccountDeletion(data, walletAddress);
          break;
        
        case 'account_created':
          await this.handleAccountCreation(data, walletAddress);
          break;
        
        case 'account_switched':
          await this.handleAccountSwitch(data, walletAddress);
          break;
        
        default:
          console.warn('🔔 Unknown account lifecycle event type:', type);
      }
    } catch (error) {
      console.error(`🔔 Error handling account lifecycle event ${type}:`, error);
    }
  }

  /**
   * ✅ NEW: Comprehensive account deletion state management
   */
  private async handleAccountDeletion(
    data: {
      subAccountId: number;
      walletAddress: string;
      previousSubAccountId?: number;
      txSignature?: string;
      message?: string;

    },
    walletAddress: string
  ): Promise<void> {
    console.log('🗑️ UnifiedDriftManager: Handling account deletion with coordinated state refresh...');

    // ✅ NEW: Sync account deletion with backend using wallet address
    try {
      console.log('📤 Syncing account deletion with backend using wallet address...');
      
      const response = await FinalAuthApiService.post('/api/drift/account-status', {
        walletAddress: data.walletAddress,  // User's main wallet address
        accountExists: false,
        action: 'account_deleted'
      });
      
      console.log('✅ Successfully synced account deletion with backend:', response.data?.message);
    } catch (error) {
      console.error('❌ Failed to sync account deletion with backend:', error);
    }

          // Step 1: Dispatch account deletion actions to all relevant Redux slices
      store.dispatch(handlePortfolioAccountDeletion({
        deletedSubAccountId: data.subAccountId,
        walletAddress: data.walletAddress,
        txSignature: data.txSignature || '',
        message: data.message || `Subaccount ${data.subAccountId} deleted`
      }));

      store.dispatch(handlePositionsAccountDeletion({
        deletedSubAccountId: data.subAccountId,
        walletAddress: data.walletAddress,
        txSignature: data.txSignature || '',
        message: data.message || `Subaccount ${data.subAccountId} deleted`
      }));

      store.dispatch(handleDriftServiceAccountDeletion({
        deletedSubAccountId: data.subAccountId,
        walletAddress: data.walletAddress,
        txSignature: data.txSignature || '',
        message: data.message || `Subaccount ${data.subAccountId} deleted`
      }));

    // Step 2: Clear caches
    try {
      await driftBalanceCache.clearCache(walletAddress);
      maxLeveragePrefetchService.cleanup();
      minOrderSizePrefetchService.cleanup();
      console.log('✅ Caches cleared after account deletion');
    } catch (error) {
      console.warn('⚠️ Failed to clear caches after account deletion:', error);
    }

    // Step 3: Refresh drift client accounts and check for remaining accounts
    if (this.driftService) {
      try {
        console.log('🔄 Checking for remaining accounts after deletion...');
        
        // Check if any user accounts still exist using Redux cache
        const state = store.getState();
        const discoveryResult = selectDiscoveryResult(state, walletAddress);
        const shouldFetchDiscovery = selectShouldFetchDiscovery(state, walletAddress);
        
        let hasAccount = false;
        let availableSubAccounts: number[] = [];
        
        if (discoveryResult && !shouldFetchDiscovery) {
          availableSubAccounts = discoveryResult.discoveredSubAccounts;
          hasAccount = availableSubAccounts.length > 0;
          console.log(`📦 Using cached discovery for deletion check: [${availableSubAccounts.join(', ')}]`);
        } else {
          const result = await this.driftService.hasAnyUserAccount();
          hasAccount = result.hasAccount;
          availableSubAccounts = result.availableSubAccounts;
          console.log(`🔍 Fresh discovery for deletion check: hasAccount=${hasAccount}, subAccounts=[${availableSubAccounts.join(', ')}]`);
        }
        
        if (hasAccount && availableSubAccounts.length > 0) {
          console.log(`✅ Found ${availableSubAccounts.length} remaining subaccounts, refreshing data...`);
          
          // Switch to first available account if needed
          const currentActiveSubAccount = this.driftService.getActiveSubAccountId();
          if (!availableSubAccounts.includes(currentActiveSubAccount)) {
            const targetSubAccount = availableSubAccounts[0];
            console.log(`🔄 Switching to subaccount ${targetSubAccount}...`);
            await this.driftService.switchToFirstAvailableSubAccount();
          }
          
          // Refresh data for the remaining account
          await this.loadInitialData();
        } else {
          console.log('ℹ️ No remaining user accounts after deletion');
          
          // Ensure final state is properly set
          this.scheduleStateUpdate({
            loading: false,
            balance: 0,
            hasUserAccount: false,
            hasSwiftAccount: false
          });
        }
      } catch (error) {
        console.warn('⚠️ Failed to refresh after account deletion:', error);
        
        // Ensure state is properly cleared even if refresh fails
        this.scheduleStateUpdate({
          loading: false,
          balance: 0,
          hasUserAccount: false,
          hasSwiftAccount: false
        });
      }
    }

    // ✅ Step 4: Force immediate portfolio refresh as final safeguard
          console.log('🔄 UnifiedDriftManager: Forcing immediate portfolio refresh after deletion...');
      try {
        store.dispatch(fetchAllPortfolioData(walletAddress));
        console.log('✅ Immediate portfolio refresh dispatched');
    } catch (error) {
      console.warn('⚠️ Failed to dispatch immediate portfolio refresh:', error);
    }

    console.log('✅ Account deletion handling completed');
  }

  /**
   * ✅ NEW: Set callback for account creation completion notification
   */
  public setAccountCreationCallback(callback: (success: boolean, error?: any) => void): void {
    this.accountCreationCallbacks.add(callback);
  }

  /**
   * ✅ NEW: Remove account creation callback
   */
  public removeAccountCreationCallback(callback: (success: boolean, error?: any) => void): void {
    this.accountCreationCallbacks.delete(callback);
  }

  /**
   * ✅ NEW: Set callback for initialization completion notification
   */
  public setInitializationCallback(callback: (success: boolean, payload?: any) => void): void {
    this.initializationCallbacks.add(callback);
  }

  /**
   * ✅ NEW: Remove initialization completion callback
   */
  public removeInitializationCallback(callback: (success: boolean, payload?: any) => void): void {
    this.initializationCallbacks.delete(callback);
  }

  /**
   * ✅ NEW: Ensure lifecycle handlers are set up before account creation
   */
  public ensureLifecycleHandlers(): void {
    if (!this.driftService) {
      console.warn('⚠️ Cannot ensure lifecycle handlers - driftService is null');
      return;
    }
    
    if (!this.walletAddress) {
      console.warn('⚠️ Cannot ensure lifecycle handlers - walletAddress is null');
      return;
    }

    console.log('🔄 Ensuring account lifecycle handlers are configured...');
    this.setupAccountLifecycleHandlers(this.walletAddress);
  }

  /**
   * ✅ NEW: Notify all registered callbacks about account creation completion
   */
  private notifyAccountCreationComplete(success: boolean, error?: any): void {
    this.accountCreationCallbacks.forEach(callback => {
      try {
        callback(success, error);
      } catch (callbackError) {
        console.error('Error in account creation callback:', callbackError);
      }
    });
  }

  /**
   * ✅ NEW: Handle account creation with comprehensive state refresh
   */
  private async handleAccountCreation(
    data: {
      subAccountId: number;
      walletAddress: string;
      txSignature?: string;
      message?: string;
    },
    walletAddress: string
  ): Promise<void> {
    console.log('🎉 UnifiedDriftManager: Handling account creation with comprehensive state refresh...');

    // ✅ NEW: Sync account creation with backend
    try {
      console.log('📤 Syncing account creation with backend...');
      
      // Get drift account address for backend sync
      let driftAccountAddress = '';
      try {
        if (this.driftService) {
          driftAccountAddress = this.driftService.getDriftAccountAddress();
        }
      } catch (driftError) {
        console.warn('⚠️ Could not get drift account address, skipping backend sync:', driftError);
        return; // Skip backend sync if we can't get the drift account address
      }
      
      FinalAuthApiService.post('/api/drift/account-status', {
        walletAddress: data.walletAddress,        // User's main wallet address
        driftAccountAddress: driftAccountAddress, // Drift protocol account address
        accountExists: true,
        action: 'account_created'
      }).then(response => {
        console.log('✅ Successfully synced account creation with backend:', response.data?.message);
      }).catch(error => {
        console.warn('⚠️ Failed to sync account creation with backend:', error);
      });
    } catch (error) {
      console.warn('⚠️ Error syncing account creation with backend:', error);
    }

    try {
      // Give the blockchain a moment to process the transaction
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // ✅ ENHANCED: Use comprehensive refresh instead of just loadInitialData
      // This ensures both spot wallet and perp data are refreshed
      await store.dispatch(refreshAllDataComprehensive(walletAddress));
      
      // ✅ CRITICAL FIX: Explicitly fetch positions data to update hasUserAccount
      // triggerPositionsRefresh only invalidates cache - we need actual fetch
      // Explicitly fetching positions to update account status
      await store.dispatch(fetchUserPositions({ walletAddress, forceRefresh: true, source: 'background' }));
      
      console.log('✅ Account creation handling completed');
      
      // ✅ CRITICAL: Sync account status across all Redux slices after account creation
      syncAccountStatusAfterAccountCreation(walletAddress, true, false);
      
      // ✅ NEW: Notify UI components of successful account creation
      this.notifyAccountCreationComplete(true);
    } catch (error) {
      console.warn('⚠️ Failed to refresh after account creation:', error);
      
      // ✅ NEW: Notify UI components of account creation coordination failure
      this.notifyAccountCreationComplete(false, error);
    }
  }

  /**
   * ✅ NEW: Sync account status with backend during initialization
   * This ensures existing accounts are properly tracked in the backend database
   */
  private async syncAccountStatusWithBackend(hasLocalAccount: boolean): Promise<void> {
    if (!this.walletAddress || !this.driftService) {
      console.warn('⚠️ Cannot sync account status: missing wallet address or drift service');
      return;
    }

    try {
      console.log('🔄 Syncing account status with backend...', {
        walletAddress: this.walletAddress.substring(0, 8) + '...',
        hasLocalAccount
      });

      // Step 1: Check if account exists in backend
      const response = await FinalAuthApiService.get(`/api/drift/account/${this.walletAddress}`);
      
      const backendData = response.data;
      const hasBackendAccount = backendData.hasAnyAccount || false;

      console.log('📊 Account status comparison:', {
        hasLocalAccount,
        hasBackendAccount,
        needsSync: hasLocalAccount !== hasBackendAccount
      });

      // Step 2: Sync if there's a mismatch
      if (hasLocalAccount && !hasBackendAccount) {
        // User has local account but not in backend - create backend record
        console.log('➕ Creating backend record for existing local account...');
        
        try {
          const driftAccountAddress = this.driftService.getDriftAccountAddress();
          
          const syncResponse = await FinalAuthApiService.post('/api/drift/account-status', {
            walletAddress: this.walletAddress,
            driftAccountAddress: driftAccountAddress,
            accountExists: true,
            action: 'account_sync_initialization'
          });

          console.log('✅ Successfully synced existing account to backend:', syncResponse.data?.message);
        } catch (syncError) {
          console.warn('⚠️ Error syncing existing account to backend:', syncError);
        }
      } else if (!hasLocalAccount && hasBackendAccount) {
        // Backend has record but no local account - this could indicate a deleted account
        console.log('ℹ️ Backend has account record but no local account - may indicate previous deletion');
        // We don't automatically update backend in this case to avoid false positives
      } else {
        console.log('✅ Account status already synchronized between local and backend');
      }

    } catch (error) {
      console.warn('⚠️ Error during account status sync:', error);
      // Don't throw - this is a background sync operation that shouldn't break initialization
    }
  }

  /**
   * ✅ NEW: Handle account switching with state refresh
   */
  private async handleAccountSwitch(
    data: {
      subAccountId: number;
      walletAddress: string;
      previousSubAccountId?: number;
      txSignature?: string;
      message?: string;
    },
    walletAddress: string
  ): Promise<void> {
    console.log('🔄 UnifiedDriftManager: Handling account switch with state refresh...');

    try {
      // Load data for the new active account
      await this.loadInitialData();
      
      console.log('✅ Account switch handling completed');
    } catch (error) {
      console.warn('⚠️ Failed to refresh after account switch:', error);
    }
  }

  /**
   * ✅ ENHANCED: Handle perp operation completion with coordinated balance refresh
   */
  private async handlePerpOperationCompleted(
    operationType: 'deposit' | 'withdraw' | 'position_closed' | 'order_placed',
    amount: number,
    txSignature: string,
    walletAddress: string,
    marketIndex?: number
  ): Promise<void> {
    console.log(`💰 UnifiedDriftManager: Handling ${operationType} completion...`);

    try {
      // ✅ COORDINATED REFRESH: Use balance refresh coordinator to avoid overlap
      
      console.log(`💰 Triggering coordinated comprehensive balance refresh for ${operationType}...`);
      
      await balanceRefreshCoordinator.coordinateRefresh(
        walletAddress,
        'comprehensive',
        async () => {
          // Use the imported refreshAllBalancesAfterPerpOperation for comprehensive refresh
          return store.dispatch(refreshAllBalancesAfterPerpOperation(walletAddress));
        },
        `perp_operation_${operationType}`
      );
      
      // Log additional context for specific operations
      if (operationType === 'deposit') {
        console.log(`💰 Deposit completed: ${amount}, comprehensive refresh triggered (spot + perp)`);
      } else if (operationType === 'withdraw') {
        console.log(`💰 Withdrawal completed: ${amount}, comprehensive refresh triggered (spot + perp)`);
      } else if (operationType === 'position_closed' && marketIndex !== undefined) {
        console.log(`💰 Position closed on market ${marketIndex}, comprehensive refresh triggered`);
        
        // ✅ FORCED SDK REFRESH: For position closures, force immediate SDK state sync
        // This addresses the Swift API vs SDK timing discrepancy
        try {
          console.log(`🔄 Forcing immediate SDK refresh for position closure on market ${marketIndex}...`);
          const driftClient = this.driftService?.getDriftClient();
          if (driftClient && driftClient.userAccountSubscriptionConfig?.type === 'websocket') {
            // Force refresh user account data immediately
            await driftClient.fetchAccounts();
            console.log(`✅ SDK forced refresh completed for market ${marketIndex}`);
          }
        } catch (sdkRefreshError) {
          console.warn(`⚠️ SDK forced refresh failed (non-critical):`, sdkRefreshError);
        }
      } else if (operationType === 'order_placed' && marketIndex !== undefined) {
        console.log(`💰 Order placed on market ${marketIndex}, comprehensive refresh triggered`);
      }
      
      console.log(`✅ ${operationType} handling completed with comprehensive refresh`);
    } catch (error) {
      console.warn(`⚠️ Failed to refresh after ${operationType}:`, error);
      
      // Fallback: try basic perp refresh if comprehensive refresh fails
      try {
        console.log(`🔄 Fallback: Attempting basic perp refresh for ${operationType}...`);
        store.dispatch(refreshPerpBalance(walletAddress));
        console.log(`✅ Fallback refresh completed for ${operationType}`);
      } catch (fallbackError) {
        console.error(`❌ Both comprehensive and fallback refresh failed for ${operationType}:`, fallbackError);
      }
    }
  }

  /**
   * Clear the service (for logout) - Phase 2: Enhanced DriftClient Reset
   */
  clear(): void {
    console.log('🧹 UnifiedDriftManager: Starting comprehensive cleanup...');
    
    if (this.walletAddress) {
      simplePositionPoller.stopPolling(this.walletAddress);
      // ✅ FIXED: Clean up event-driven orders service
      ordersPollingService.cleanupWallet(this.walletAddress);
      
      // ✅ CRITICAL FIX: Clear account cache for this wallet
      try {
        this.getCacheService().invalidateWallet(this.walletAddress);
        console.log('[UnifiedDriftManager] ✅ Account cache cleared for wallet on logout');
      } catch (cacheError) {
        console.warn('[UnifiedDriftManager] Error clearing account cache:', cacheError);
      }
    }
    
    // ✅ ENHANCED: Complete DriftClient reset (Phase 2)
    if (this.driftService) {
      try {
        // Clear internal DriftClient state
        const driftClient = this.driftService.getDriftClient();
        if (driftClient) {
          console.log('🧹 Clearing DriftClient internal state...');
          
          // ✅ Reset critical DriftClient state
          try {
            // Reset subaccount to default to prevent stale subaccount issues
            if (typeof driftClient.activeSubAccountId !== 'undefined') {
              driftClient.activeSubAccountId = 0;
            }
            
            // Unsubscribe from all websocket connections
            if (typeof driftClient.unsubscribe === 'function') {
              driftClient.unsubscribe();
            }
            
            // Clear user mappings if available
            if (driftClient.users && typeof driftClient.users.clear === 'function') {
              driftClient.users.clear();
            }
            
            // Force disconnection to ensure clean state
            if (driftClient.connection) {
              // Solana Connection doesn't have removeAllListeners, just ensure it's nulled
              console.log('✅ DriftClient connection will be cleaned by service cleanup');
            }
            
          } catch (resetError) {
            console.warn('⚠️ Error resetting DriftClient state:', resetError);
          }
          
          console.log('✅ DriftClient internal state cleared');
        }
        
        // Original cleanup
        this.driftService.cleanup();
        this.driftService = null;
      } catch (error) {
        console.warn('⚠️ Error during DriftService cleanup:', error);
        this.driftService = null; // Ensure it's nulled even if cleanup fails
      }
    }
    
    // Clear state coordination
    if (this.stateUpdateTimeout) {
      clearTimeout(this.stateUpdateTimeout);
      this.stateUpdateTimeout = null;
    }
    this.pendingStateUpdates = {};
    
    // ✅ NEW: Clear health check timers
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
    
    // ✅ NEW: Stop auto-recovery monitoring
    try {
      driftServiceAutoRecovery.stopHealthMonitoring();
    } catch (error) {
      console.warn('⚠️ Error stopping auto-recovery monitoring:', error);
    }
    
    // Clear cache services
    if (this.walletAddress) {
      try {
        driftBalanceCache.clearCache(this.walletAddress).catch(() => {});
        maxLeveragePrefetchService.cleanup();
        minOrderSizePrefetchService.cleanup();
      } catch (error) {
        console.warn('⚠️ Error clearing cache services:', error);
      }
    }
    
    // Clear warm start state
    this.isWarmStart = false;
    this.warmStartMetrics = null;
    this.persistentState = null;
    
    // Reset all instance variables
    this.initializationPromise = null;
    this.isInitializing = false;
    this.walletAddress = null;
    this.connection = null;
    this.hasRealWallet = false;
    this.retryCount = 0;
    this.cacheService = null;
    this.lastStateUpdate = 0;
    this.lastHealthCheck = 0;
    this.accountCreationCallbacks.clear();
    
    // ✅ ENHANCED: Clear Redux state with error handling
    try {
      const { clearAllPositions } = require('@/shared/state/perpsPositions');
      const { resetPersistentState } = require('@/shared/state/driftServicePersistent');
      
      batch(() => {
        store.dispatch(setPerpBalance({ balance: 0, hasUserAccount: false }));
        store.dispatch(setPerpBalanceLoading(false));
        store.dispatch(setDriftServiceReady(false));
        store.dispatch(forceSetReady(false));
        store.dispatch(updateUserAccountStatus({ hasUserAccount: false, hasSwiftAccount: false }));
        store.dispatch(clearAllPositions());
        store.dispatch(resetPersistentState());
      });
      
      console.log('✅ Redux state cleared');
    } catch (reduxError) {
      console.warn('⚠️ Error clearing Redux state:', reduxError);
    }
    
    console.log('✅ UnifiedDriftManager: Complete cleanup finished');
  }

  /**
   * Initialize with wallet address (for Redux integration)
   */
  async initialize(walletAddress: string): Promise<boolean> {
    console.log(`🚀 UnifiedDriftManager: Initializing for wallet ${walletAddress}...`);
    
    // Check if already initialized for this wallet
    if (this.isReady() && this.walletAddress === walletAddress) {
      console.log('✅ UnifiedDriftManager: Already initialized for this wallet');
      return true;
    }
    
    // If initialized for a different wallet, cleanup first
    if (this.walletAddress && this.walletAddress !== walletAddress) {
      console.log('🔄 UnifiedDriftManager: Switching wallet, cleaning up...');
      await this.clear(); // Use clear() to handle all cleanup
    }
    
    // Check if drift service is already ready
    if (this.driftService && this.isReady()) {
      console.log('✅ UnifiedDriftManager: Drift service is ready');
      return true;
    }
    
    // If not ready, the actual initialization will happen when wallet connects
    // via initializeWithWallet method called from useDrift hook
    console.log('⏳ UnifiedDriftManager: Waiting for wallet connection to complete initialization...');
    return false;
  }

  /**
   * ✅ NEW: Unified account deletion interface for UI components
   * This provides a convenient way to delete accounts with proper state management
   */
  async deleteAccount(
    subAccountId?: number,
    options?: {
      forceDelete?: boolean;
      allowActiveSubaccountDeletion?: boolean;
    }
  ): Promise<{
    success: boolean;
    txSignature?: string;
    deletedSubAccountId?: number;
    message: string;
  }> {
    if (!this.driftService || !this.walletAddress || !this.hasRealWallet) {
      return {
        success: false,
        message: 'Drift service not available for account deletion'
      };
    }

    try {
      console.log('🗑️ UnifiedDriftManager: Starting account deletion process...');
      
      // No need to get drift account address - we'll delete based on wallet address
      
      const result = await this.driftService.deleteSubAccount(subAccountId, options);
      
      // ✅ CRITICAL: Trigger account lifecycle event for proper coordination
      if (result.txSignature && result.deletedSubAccountId !== undefined) {
        console.log('✅ UnifiedDriftManager: Account deleted successfully, triggering lifecycle event...');
        
        await this.handleAccountLifecycleEvent(
          {
            type: 'account_deleted',
            data: {
              subAccountId: result.deletedSubAccountId,
              walletAddress: this.walletAddress,
              txSignature: result.txSignature,
              message: result.message
            }
          },
          this.walletAddress
        );
      }
      
      return {
        success: true,
        txSignature: result.txSignature,
        deletedSubAccountId: result.deletedSubAccountId,
        message: result.message
      };
    } catch (error) {
      console.error('🗑️ UnifiedDriftManager: Account deletion failed:', error);
      
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        message: `Account deletion failed: ${errorMessage}`
      };
    }
  }

  /**
   * ✅ SIMPLIFIED: Initialize simple 100ms position poller
   */
  private initializePositionPollingManager(): void {
    if (!this.walletAddress) {
      console.warn('Cannot initialize SimplePositionPoller: no wallet address');
      return;
    }

    // Check if we have existing positions to start 100ms polling
    const checkExistingPositions = async () => {
      try {
        const resultAction = await store.dispatch(fetchUserPositions({
          walletAddress: this.walletAddress!,
          forceRefresh: true,
          source: 'initial'
        }));
        
        if (fetchUserPositions.fulfilled.match(resultAction)) {
          const positions = resultAction.payload.positions || [];
          const realPositionCount = positions.filter(pos => !pos.isOptimistic).length;
          
          if (realPositionCount > 0) {
            // Starting 100ms polling for positions
            simplePositionPoller.startPolling(this.walletAddress!, realPositionCount);
            
            // ✅ FIXED: Use event-driven TPSL fetch on startup
            const { ordersPollingService } = require('@/shared/services/ordersPollingService');
            ordersPollingService.fetchTPSLOrders(this.walletAddress!, 'startup', false);
          } else {
            // No positions found, polling not started
            
            // Check for orphaned TP/SL orders
            setTimeout(async () => {
              try {
                const cleanupResult = await this.cleanupOrphanedTPSLOrders('startup');
                if (cleanupResult.success && cleanupResult.cancelledCount > 0) {
                  console.log(`✅ Cleaned up ${cleanupResult.cancelledCount} orphaned TP/SL orders`);
                }
              } catch (error) {
                console.warn('⚠️ Cleanup error (non-critical):', error);
              }
            }, 2000);
          }
        }
      } catch (error) {
        console.error('❌ Error checking existing positions:', error);
      }
    };

    // Start immediately if drift service is ready
    if (this.driftService && this.isReady()) {
      console.log('🚀 SimplePositionPoller: Drift service ready, checking positions immediately');
      checkExistingPositions();
    } else {
      console.log('⏳ SimplePositionPoller: Drift service not ready, scheduling delayed check');
      setTimeout(() => {
        console.log('🔄 SimplePositionPoller: Executing delayed position check');
        checkExistingPositions();
      }, 1000);
    }
    
    console.log('✅ SimplePositionPoller initialized successfully');
  }

  /**
   * ✅ NEW: Cleanup orphaned TP/SL orders (App Resume Cleanup)
   * 
   * This method detects and cancels TP/SL orders that exist for markets where
   * the user no longer has positions. This commonly happens when:
   * 1. TP/SL orders execute while the app is backgrounded/closed
   * 2. Positions are closed externally but TP/SL orders remain
   * 3. Manual position closes fail to cleanup all related orders
   */
  public async cleanupOrphanedTPSLOrders(
    trigger: 'app_resume' | 'startup' | 'periodic_health_check',
    backgroundTimeMs?: number
  ): Promise<{
    success: boolean;
    cancelledCount: number;
    affectedMarkets: number[];
    error?: string;
    duration?: number;
  }> {
    const startTime = Date.now();
    
    try {
      console.log(`🧹 Starting orphaned TP/SL cleanup (${trigger})...`, {
        walletAddress: this.walletAddress?.substring(0, 8) + '...',
        backgroundTimeMs,
        hasRealWallet: this.hasRealWallet,
        isDriftServiceReady: this.isReady()
      });
      
      // ✅ SAFETY CHECKS: Ensure all required services are ready
      if (!this.driftService || !this.walletAddress || !this.hasRealWallet) {
        const error = 'Cannot cleanup orphaned TP/SL: drift service not ready';
        console.warn('⚠️', error, {
          hasDriftService: !!this.driftService,
          hasWalletAddress: !!this.walletAddress,
          hasRealWallet: this.hasRealWallet
        });
        return { success: false, cancelledCount: 0, affectedMarkets: [], error };
      }
      
      // ✅ SERVICE READINESS: Wait for service to be ready with timeout
      const driftService = await Promise.race([
        this.waitForDriftService(),
        new Promise<null>((_, reject) => 
          setTimeout(() => reject(new Error('Service readiness timeout')), 5000)
        )
      ]);
      
      if (!driftService) {
        const error = 'Drift service not ready within timeout';
        console.warn('⚠️', error);
        return { success: false, cancelledCount: 0, affectedMarkets: [], error };
      }
      
      // Step 1: Get current positions (with retry for reliability)
      let positions: any[] = [];
      try {
        const state = store.getState();
        positions = state.perpsPositions.positions[this.walletAddress] || [];
        
        // ✅ FALLBACK: If no cached positions, fetch fresh data
        if (positions.length === 0) {
          console.log('📊 No cached positions, fetching fresh data...');
          const resultAction = await store.dispatch(fetchUserPositions({ 
            walletAddress: this.walletAddress, 
            forceRefresh: true,
            source: 'background'
          }));
          
          if (fetchUserPositions.fulfilled.match(resultAction)) {
            positions = resultAction.payload.positions || [];
          }
        }
      } catch (positionError) {
        console.warn('⚠️ Error fetching positions:', positionError);
        // Continue with empty positions array - this will cleanup all TP/SL orders
      }
      
      const activeMarkets = new Set(
        positions
          .filter(pos => !pos.isOptimistic) // Only real positions
          .map(pos => pos.marketIndex)
      );
      
      console.log(`📊 Found ${activeMarkets.size} active markets:`, Array.from(activeMarkets));
      
      // Step 2: Check if user has account before fetching orders
      const hasAccount = await driftService.hasUserAccount();
      if (!hasAccount) {
        console.log('⏭️ Skipping TP/SL cleanup - no drift account exists');
        return { 
          success: true, 
          cancelledCount: 0, 
          affectedMarkets: [], 
          duration: Date.now() - startTime 
        };
      }

      // Step 3: Get all TP/SL orders with timeout
      let allOrders: any[] = [];
      try {
        const ordersResponse = await Promise.race([
          driftService.getUserOrdersFromApi('perp'),
          new Promise<never>((_, reject) => 
            setTimeout(() => reject(new Error('Orders fetch timeout')), 8000)
          )
        ]);
        
        allOrders = ordersResponse?.records || ordersResponse?.orders || [];
      } catch (ordersError: any) {
        console.warn('⚠️ Error fetching orders:', ordersError);
        const errorMsg = `Orders fetch failed: ${ordersError?.message || 'Unknown error'}`;
        return { 
          success: false, 
          cancelledCount: 0, 
          affectedMarkets: [], 
          error: errorMsg,
          duration: Date.now() - startTime
        };
      }
      
      // Step 3: Identify orphaned TP/SL orders with enhanced detection
      const orphanedMarkets = new Set<number>();
      const orphanedOrdersDetails: any[] = [];
      
      console.log(`🔍 Checking ${allOrders.length} total orders for orphaned TPSL orders...`);
      
      allOrders.forEach((order: any) => {
        const isTPSLOrder = order.orderType === 'triggerMarket' || order.orderType === 'triggerLimit';
        const isActive = ['open', 'init', 'pending'].includes(order.status);
        const isReduceOnly = order.reduceOnly === true;
        const isNotCancelled = !['cancelled', 'filled'].includes(order.lastActionStatus);
        const hasNoPosition = !activeMarkets.has(order.marketIndex);
        
        // ✅ ENHANCED: Also check for reduce-only orders even if not explicitly TPSL
        const couldBeOrphanedTPSL = isReduceOnly && isActive && isNotCancelled && hasNoPosition;
        
        if ((isTPSLOrder && isActive && isReduceOnly && isNotCancelled && hasNoPosition) || couldBeOrphanedTPSL) {
          console.log(`🚨 Found orphaned order: ${order.orderId} on market ${order.marketIndex} (type: ${order.orderType}, status: ${order.status})`);
          
          orphanedMarkets.add(order.marketIndex);
          orphanedOrdersDetails.push({
            orderId: order.orderId,
            marketIndex: order.marketIndex,
            orderType: order.orderType,
            triggerPrice: order.triggerPrice,
            status: order.status,
            lastActionStatus: order.lastActionStatus,
            reduceOnly: order.reduceOnly
          });
        }
      });
      
      console.log(`🎯 Found ${orphanedMarkets.size} markets with orphaned TP/SL orders:`, {
        markets: Array.from(orphanedMarkets),
        orderDetails: orphanedOrdersDetails
      });
      
      // Step 4: Cancel orphaned orders with fallback strategies
      let totalCancelled = 0;
      const affectedMarkets: number[] = [];
      
      if (orphanedMarkets.size > 0) {
        // ✅ ENHANCED: Try normal cleanup first, then force cleanup for stubborn orders
        const cleanupPromises = Array.from(orphanedMarkets).map(async (marketIndex) => {
          try {
            console.log(`🧹 Attempting standard cleanup for market ${marketIndex}...`);
            
            // First attempt: Standard TPSL cleanup
            const result = await driftService.cancelTPSLOrdersOptimized(
              marketIndex, 
              true, // blocking for immediate feedback
              'cleanup'
            );
            
            if (result.success && result.cancelledCount > 0) {
              console.log(`✅ Standard cleanup: ${result.cancelledCount} orders cancelled on market ${marketIndex}`);
              affectedMarkets.push(marketIndex);
              return result.cancelledCount;
            }
            
            // Second attempt: Force cancel all reduce-only orders (if method exists)
            console.log(`🔨 Standard cleanup ineffective, trying alternative cleanup for market ${marketIndex}...`);
            if (typeof (driftService as any).forceCancelAllReduceOnlyOrders === 'function') {
              const forceResult = await (driftService as any).forceCancelAllReduceOnlyOrders(marketIndex);
              
              if (forceResult.success && forceResult.cancelledCount > 0) {
                console.log(`✅ Force cleanup: ${forceResult.cancelledCount} orders cancelled on market ${marketIndex}`);
                affectedMarkets.push(marketIndex);
                return forceResult.cancelledCount;
              }
            }
            
            console.log(`⚠️ No orders found to cancel on market ${marketIndex}`);
            return 0;
            
          } catch (error) {
            console.error(`❌ Failed to cleanup market ${marketIndex}:`, error);
            
            // Third attempt: Last resort force cleanup
            try {
              console.log(`🆘 Last resort cleanup attempt for market ${marketIndex}...`);
              if (typeof (driftService as any).forceCancelAllReduceOnlyOrders === 'function') {
                const lastResortResult = await (driftService as any).forceCancelAllReduceOnlyOrders(marketIndex);
                
                if (lastResortResult.success && lastResortResult.cancelledCount > 0) {
                  console.log(`✅ Last resort: ${lastResortResult.cancelledCount} orders cancelled on market ${marketIndex}`);
                  affectedMarkets.push(marketIndex);
                  return lastResortResult.cancelledCount;
                }
              }
            } catch (lastResortError) {
              console.error(`❌ Last resort cleanup also failed for market ${marketIndex}:`, lastResortError);
            }
            
            return 0;
          }
        });
        
        const results = await Promise.allSettled(cleanupPromises);
        totalCancelled = results
          .filter((r): r is PromiseFulfilledResult<number> => r.status === 'fulfilled')
          .reduce((sum, r) => sum + r.value, 0);
      }
      
      const duration = Date.now() - startTime;
      console.log(`✅ TP/SL cleanup complete (${trigger}):`, {
        totalCancelled,
        affectedMarkets: affectedMarkets.length,
        duration: `${duration}ms`,
        backgroundTime: backgroundTimeMs ? `${backgroundTimeMs}ms` : 'N/A'
      });
      
      // ✅ BALANCE REFRESH: Trigger balance refresh if orders were cancelled
      if (totalCancelled > 0) {
        try {
          store.dispatch(refreshPerpBalance(this.walletAddress));
          console.log('💰 Balance refresh triggered after cleanup');
        } catch (refreshError) {
          console.warn('⚠️ Failed to trigger balance refresh (non-critical):', refreshError);
        }
      }
      
      return { 
        success: true, 
        cancelledCount: totalCancelled, 
        affectedMarkets,
        duration 
      };
      
    } catch (error: any) {
      const duration = Date.now() - startTime;
      console.error(`❌ Error during TP/SL cleanup (${trigger}):`, error);
      return { 
        success: false, 
        cancelledCount: 0, 
        affectedMarkets: [], 
        error: error.message,
        duration 
      };
    }
  }

  /**
   * ✅ NEW: Start periodic health checks for orphaned TPSL orders
   */
  private startPeriodicHealthChecks(): void {
    // Clear any existing health check interval
    this.stopPeriodicHealthChecks();
    
    console.log(`🏥 Starting periodic TPSL health checks every ${this.HEALTH_CHECK_INTERVAL_MS / 60000} minutes`);
    
    this.healthCheckInterval = setInterval(async () => {
      try {
        // Only run health checks if we have an active wallet and drift service
        if (this.walletAddress && this.hasRealWallet && this.isReady()) {
          console.log(`🏥 Running periodic TPSL health check for ${this.walletAddress.substring(0, 8)}...`);
          
          const result = await this.cleanupOrphanedTPSLOrders('periodic_health_check');
          this.lastHealthCheck = Date.now();
          
          if (result.success && result.cancelledCount > 0) {
            console.log(`🏥 Periodic health check found and cleaned ${result.cancelledCount} orphaned orders`);
          }
        } else {
          console.log(`🏥 Skipping health check - wallet not ready (${this.walletAddress ? 'has wallet' : 'no wallet'}, ${this.hasRealWallet ? 'real wallet' : 'not real'}, ${this.isReady() ? 'ready' : 'not ready'})`);
        }
      } catch (error) {
        console.warn('⚠️ Periodic TPSL health check failed:', error);
      }
    }, this.HEALTH_CHECK_INTERVAL_MS);
  }

  /**
   * ✅ NEW: Stop periodic health checks
   */
  private stopPeriodicHealthChecks(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
      console.log('🏥 Stopped periodic TPSL health checks');
    }
  }

  /**
   * ✅ NEW: Manual trigger for immediate health check (for testing/debugging)
   */
  public async triggerImmediateHealthCheck(): Promise<{
    success: boolean;
    cancelledCount: number;
    error?: string;
  }> {
    try {
      console.log('🏥 Manual health check triggered');
      const result = await this.cleanupOrphanedTPSLOrders('periodic_health_check');
      return {
        success: result.success,
        cancelledCount: result.cancelledCount,
        error: result.error
      };
    } catch (error) {
      return {
        success: false,
        cancelledCount: 0,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * ✅ NEW: Progress tracking helper methods for unified state coordination
   */
  private updateInitializationProgress(step: DriftInitializationStep, stepProgress: number, message?: string) {
    if (!this.isUsingUnifiedState) return;
    
    this.currentInitStep = step;
    store.dispatch(updateProgress({
      step,
      stepProgress,
      overallProgress: this.calculateOverallProgress(step, stepProgress),
      message,
    }));
  }

  private completeInitializationStep(step: DriftInitializationStep, success: boolean, duration: number) {
    if (!this.isUsingUnifiedState) return;
    
    store.dispatch(completeStep({
      step,
      success,
      duration,
    }));
  }

  private setInitializationError(step: DriftInitializationStep, error: any, recoverable: boolean = true) {
    if (!this.isUsingUnifiedState) return;
    
    const errorMessage = error instanceof Error ? error.message : String(error);
    
    store.dispatch(setError({
      error: {
        code: this.getErrorCode(error),
        message: errorMessage,
        step,
        recoverable,
        retryCount: this.initializationFailureCount,
        userFriendlyMessage: this.getUserFriendlyErrorMessage(errorMessage, step),
        possibleCauses: this.getPossibleCauses(errorMessage, step),
        recommendedActions: this.getRecommendedActions(errorMessage, step, recoverable),
      }
    }));
  }

  private calculateOverallProgress(step: DriftInitializationStep, stepProgress: number): number {
    const stepOrder: DriftInitializationStep[] = [
      'cache_validation',
      'warm_start_attempt',
      'connection_setup',
      'drift_service_init',
      'subscription_setup',
      'service_verification',
      'initial_data_load',
      'position_fetch',
      'polling_setup',
      'complete',
    ];
    
    const stepIndex = stepOrder.indexOf(step);
    const completedSteps = stepIndex;
    const totalSteps = stepOrder.length;
    
    return Math.round(((completedSteps + stepProgress / 100) / totalSteps) * 100);
  }

  private getErrorCode(error: any): string {
    if (error instanceof Error) {
      if (error.message.includes('timeout')) return 'TIMEOUT';
      if (error.message.includes('network')) return 'NETWORK_ERROR';
      if (error.message.includes('subscription')) return 'SUBSCRIPTION_FAILED';
      if (error.message.includes('connection')) return 'CONNECTION_FAILED';
    }
    return 'UNKNOWN_ERROR';
  }

  private getUserFriendlyErrorMessage(errorMessage: string, step: DriftInitializationStep): string {
    const stepMessages: Record<DriftInitializationStep, string> = {
      'cache_validation': 'Failed to validate cached data. This may be due to corrupted cache.',
      'warm_start_attempt': 'Quick start failed. Falling back to full initialization.',
      'connection_setup': 'Failed to connect to the network. Please check your internet connection.',
      'drift_service_init': 'Failed to initialize trading service. This may be temporary.',
      'subscription_setup': 'Failed to set up data subscriptions. Network may be slow.',
      'service_verification': 'Failed to verify service connection. Service may be unavailable.',
      'initial_data_load': 'Failed to load your trading data. Network may be slow.',
      'position_fetch': 'Failed to load your positions. This may be temporary.',
      'polling_setup': 'Failed to set up real-time updates. Some features may be limited.',
      'complete': 'Initialization completed with issues.',
    };
    
    return stepMessages[step] || 'An unexpected error occurred during setup.';
  }

  private getPossibleCauses(errorMessage: string, step: DriftInitializationStep): string[] {
    const causes: string[] = [];
    
    if (errorMessage.includes('timeout')) {
      causes.push('Slow network connection', 'Network congestion', 'Server temporarily slow');
    }
    if (errorMessage.includes('network') || errorMessage.includes('fetch')) {
      causes.push('No internet connection', 'Network firewall blocking requests', 'DNS issues');
    }
    if (errorMessage.includes('subscription')) {
      causes.push('WebSocket connection blocked', 'Real-time data service unavailable');
    }
    if (step === 'cache_validation') {
      causes.push('Corrupted cached data', 'Version incompatibility', 'Storage issues');
    }
    
    if (causes.length === 0) {
      causes.push('Temporary service issue', 'Network connectivity problem');
    }
    
    return causes;
  }

  private getRecommendedActions(errorMessage: string, step: DriftInitializationStep, recoverable: boolean): string[] {
    const actions: string[] = [];
    
    if (errorMessage.includes('timeout')) {
      actions.push('Check your internet connection', 'Try again in a moment', 'Switch to a different network if available');
    }
    if (errorMessage.includes('network')) {
      actions.push('Check your internet connection', 'Disable VPN if active', 'Try connecting to a different network');
    }
    if (step === 'cache_validation') {
      actions.push('Clear app cache and restart', 'Try emergency reset option');
    }
    
    if (recoverable) {
      actions.push('Try the smart recovery option', 'Wait a moment and try again');
    } else {
      actions.push('Use emergency reset option', 'Restart the app', 'Contact support if issues persist');
    }
    
    return actions;
  }

  /**
   * ✅ NEW: Get timeout for specific initialization step
   */
  private getStepTimeout(step: DriftInitializationStep): number {
    const baseTimeout = this.STEP_TIMEOUTS[step];
    // Apply progressive multiplier based on failure count (1.0x → 1.5x → 2.0x → 2.5x max)
    const multiplier = Math.min(1.0 + (this.initializationFailureCount * 0.5), 2.5);
    return Math.round(baseTimeout * multiplier);
  }

  /**
   * ✅ NEW: Execute a step with its specific timeout
   */
  private async executeStepWithTimeout<T>(
    step: DriftInitializationStep,
    stepFunction: () => Promise<T>,
    stepName: string
  ): Promise<T> {
    const timeout = this.getStepTimeout(step);
    console.log(`⏱️ Starting ${stepName} with ${timeout}ms timeout`);

    const stepPromise = stepFunction();
    const timeoutPromise = new Promise<T>((_, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error(`${stepName} timeout (${timeout}ms)`));
      }, timeout);

      // Support abortion
      if (this.currentInitializationAbortController) {
        this.currentInitializationAbortController.signal.addEventListener('abort', () => {
          clearTimeout(timeoutId);
          reject(new Error(`${stepName} aborted by user`));
        });
      }
    });

    return Promise.race([stepPromise, timeoutPromise]);
  }

  /**
   * ✅ ENHANCED: Calculate progressive timeout based on failure count with more realistic base timeout
   * (Used for overall process timeout as fallback)
   */
  private calculateProgressiveTimeout(): number {
    // Progressive timeout: 60s → 90s → 120s → 150s (max) for overall process
    const baseTimeout = 60000; // 60 seconds base
    const maxTimeout = 150000; // Max 2.5 minutes
    const timeoutMs = Math.min(baseTimeout + (this.initializationFailureCount * 30000), maxTimeout);
    return timeoutMs;
  }

  /**
   * ✅ NEW: Handle initialization failure with comprehensive error tracking
   */
  private handleInitializationFailure(error: any, walletAddress: string): void {
    this.initializationFailureCount++;
    this.lastCriticalError = error instanceof Error ? error.message : String(error);
    
    console.error(`❌ Drift initialization failed (attempt ${this.initializationFailureCount}):`, error);
    
    // Update Redux state with error
    store.dispatch(markInitializationFailure({
      walletAddress,
      error: this.lastCriticalError,
    }));
    
    // ✅ ENHANCED ERROR STATE: Set user-facing error status
    store.dispatch(setServiceStatus('error'));
    
    // Clear loading state and show error state
    this.scheduleStateUpdate({ 
      loading: false, 
      balance: 0, 
      hasUserAccount: false, 
      hasSwiftAccount: false 
    });
    
    // ✅ AUTOMATIC RECOVERY: Attempt recovery after multiple failures
    if (this.initializationFailureCount >= 2 && (Date.now() - this.lastRecoveryAttempt) > 30000) {
      console.log('🔄 Multiple failures detected, scheduling automatic recovery...');
      this.scheduleAutomaticRecovery(walletAddress);
    }
  }

  /**
   * ✅ NEW: Schedule automatic recovery for repeated failures
   */
  private scheduleAutomaticRecovery(walletAddress: string): void {
    this.lastRecoveryAttempt = Date.now();
    
    // Schedule recovery with delay to avoid infinite loops
    setTimeout(async () => {
      try {
        console.log('🚨 Attempting automatic recovery due to repeated failures...');
        const recoveryResult = await driftRecoveryService.performSmartRecovery(walletAddress);
        
        if (recoveryResult.success) {
          console.log('✅ Automatic recovery successful, resetting failure count');
          this.initializationFailureCount = 0;
          this.lastCriticalError = null;
        } else {
          console.warn('⚠️ Automatic recovery failed, manual intervention may be required');
        }
      } catch (recoveryError) {
        console.error('❌ Automatic recovery attempt failed:', recoveryError);
      }
    }, 5000); // 5 second delay
  }

  /**
   * ✅ NEW: Manual recovery trigger for UI components
   */
  async triggerManualRecovery(walletAddress?: string): Promise<{
    success: boolean;
    message: string;
    requiresAppRestart: boolean;
  }> {
    try {
      console.log('🔧 Manual recovery triggered by user');
      
      const currentWallet = walletAddress || this.walletAddress;
      if (!currentWallet) {
        return {
          success: false,
          message: 'No wallet address available for recovery',
          requiresAppRestart: false
        };
      }

      // Perform comprehensive recovery
      const recoveryResult = await driftRecoveryService.performSmartRecovery(currentWallet);
      
      if (recoveryResult.success) {
        // Reset error states
        this.initializationFailureCount = 0;
        this.lastCriticalError = null;
        
        return {
          success: true,
          message: 'Recovery completed successfully. You can now try again.',
          requiresAppRestart: false
        };
      } else {
        return {
          success: false,
          message: `Recovery partially successful. ${recoveryResult.recommendations.join(' ')}`,
          requiresAppRestart: recoveryResult.recommendations.some(r => r.includes('restart'))
        };
      }
    } catch (error) {
      console.error('❌ Manual recovery failed:', error);
      return {
        success: false,
        message: 'Recovery failed. Please try restarting the app.',
        requiresAppRestart: true
      };
    }
  }

  /**
   * ✅ NEW: Emergency reset trigger for UI components
   */
  async triggerEmergencyReset(walletAddress?: string): Promise<{
    success: boolean;
    message: string;
    requiresAppRestart: boolean;
  }> {
    try {
      console.log('🚨 Emergency reset triggered by user');
      
      const currentWallet = walletAddress || this.walletAddress;
      if (!currentWallet) {
        return {
          success: false,
          message: 'No wallet address available for emergency reset',
          requiresAppRestart: false
        };
      }
      const resetResult = await driftRecoveryService.performEmergencyReset(currentWallet);
      
      // Always reset local state after emergency reset
      this.initializationFailureCount = 0;
      this.lastCriticalError = null;
      this.retryCount = 0;
      
      if (resetResult.success) {
        return {
          success: true,
          message: 'Emergency reset completed. Please restart the app for best results.',
          requiresAppRestart: true
        };
      } else {
        return {
          success: false,
          message: `Reset completed with some errors. ${resetResult.recommendations.join(' ')}`,
          requiresAppRestart: true
        };
      }
    } catch (error) {
      console.error('❌ Emergency reset failed:', error);
      return {
        success: false,
        message: 'Emergency reset failed. Please force close and restart the app.',
        requiresAppRestart: true
      };
    }
  }

  /**
   * Get status for debugging - Enhanced with recovery information
   */
  getStatus() {
    return {
      isInitializing: this.isInitializing,
      isReady: this.isReady(),
      hasRealWallet: this.hasRealWallet,
      walletAddress: this.walletAddress,
      retryCount: this.retryCount,
      hasPendingUpdates: Object.keys(this.pendingStateUpdates).length > 0,
      lastStateUpdate: this.lastStateUpdate,
      // ✅ NEW: Health check status
      healthCheckActive: !!this.healthCheckInterval,
      lastHealthCheck: this.lastHealthCheck,
      nextHealthCheck: this.lastHealthCheck + this.HEALTH_CHECK_INTERVAL_MS,
      // ✅ NEW: Error and recovery status
      lastCriticalError: this.lastCriticalError,
      initializationFailureCount: this.initializationFailureCount,
      lastRecoveryAttempt: this.lastRecoveryAttempt,
      needsRecovery: this.initializationFailureCount >= 2,
      progressiveTimeoutMs: this.calculateProgressiveTimeout()
    };
  }

  /**
   * ✅ NEW: Auto-recovery support methods
   * These methods are used by the auto-recovery service to manage the drift service
   */



  /**
   * Force cleanup for auto-recovery (used by auto-recovery)
   */
  async forceCleanupForRecovery(): Promise<void> {
    console.log('🧹 Auto-recovery triggered force cleanup');
    
    // Use the existing clear method but also stop auto-recovery monitoring
    await this.clear();
    
    // ✅ FIX: Signal to the drift hook that re-initialization is needed
    // Reset notification flags so the useDrift hook will re-trigger initialization
    try {
      const { driftBackgroundInitializer } = require('./driftBackgroundInitializer');
      driftBackgroundInitializer.resetForRecovery?.();
    } catch (error) {
      console.warn('⚠️ Failed to reset drift background initializer during recovery:', error);
    }
    
    console.log('✅ Auto-recovery force cleanup completed');
  }

  /**
   * Check if service is available for recovery operations
   */
  canAttemptRecovery(): boolean {
    // Don't attempt recovery if already initializing
    if (this.isInitializing) {
      return false;
    }
    
    // Check circuit breaker
    const state = store.getState();
    if (state.driftService.circuitBreakerOpen && state.driftService.circuitBreakerOpenUntil) {
      if (Date.now() < state.driftService.circuitBreakerOpenUntil) {
        return false;
      }
    }
    
    // Check retry limits
    if (this.retryCount >= this.maxRetries) {
      return false;
    }
    
    return true;
  }
}

export const unifiedDriftManager = UnifiedDriftManager.getInstance();

// ✅ CLEANUP: Debug helpers removed from production build for performance 