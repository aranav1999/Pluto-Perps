/**
 * DriftRecoveryService - Emergency recovery mechanisms for stuck drift states
 * 
 * This service provides:
 * 1. Manual reset functionality for stuck users
 * 2. Cache validation and auto-invalidation
 * 3. Emergency fallback mechanisms
 * 4. User-actionable error reporting
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { store } from '@/shared/state/store';
import { unifiedDriftManager } from './unifiedDriftManager';
import { driftBalanceCache } from './driftBalanceCache';
import { maxLeveragePrefetchService } from './maxLeveragePrefetchService';
import { minOrderSizePrefetchService } from './minOrderSizePrefetchService';

// Redux actions
import { resetDriftService, setServiceStatus } from '@/shared/state/driftService/reducer';
import { resetPersistentState, invalidatePersistentState } from '@/shared/state/driftServicePersistent/reducer';
import { clearPerpBalance, setPerpBalanceLoading } from '@/shared/state/portfolio/reducer';
import { invalidateCache as invalidateAccountCache } from '@/shared/state/accountCache/reducer';
import { clearAllPositions, setDriftServiceReady } from '@/shared/state/perpsPositions/reducer';

export interface DriftRecoveryReport {
  success: boolean;
  actions: string[];
  errors: string[];
  cacheCleared: boolean;
  servicesReset: boolean;
  reduxStateCleared: boolean;
  recommendations: string[];
}

export interface DriftHealthCheck {
  isHealthy: boolean;
  issues: string[];
  criticalIssues: string[];
  lastInitTime: number | null;
  cacheCorrupted: boolean;
  stuckInLoading: boolean;
  circuitBreakerOpen: boolean;
  recommendations: string[];
}

class DriftRecoveryService {
  private static instance: DriftRecoveryService;
  
  static getInstance(): DriftRecoveryService {
    if (!DriftRecoveryService.instance) {
      DriftRecoveryService.instance = new DriftRecoveryService();
    }
    return DriftRecoveryService.instance;
  }

  /**
   * Perform comprehensive health check of drift system
   */
  async performHealthCheck(walletAddress?: string): Promise<DriftHealthCheck> {
    const state = store.getState();
    const issues: string[] = [];
    const criticalIssues: string[] = [];
    const recommendations: string[] = [];

    console.log('🏥 DriftRecoveryService: Starting health check...');

    // Check 1: Loading state validation
    const isStuckInLoading = this.checkStuckInLoading(state);
    if (isStuckInLoading) {
      criticalIssues.push('Stuck in loading state');
      recommendations.push('Perform manual reset to clear stuck loading state');
    }

    // Check 2: Circuit breaker status
    const circuitBreakerOpen = this.checkCircuitBreakerStatus(state);
    if (circuitBreakerOpen) {
      criticalIssues.push('Circuit breaker is open, blocking initialization');
      recommendations.push('Reset circuit breaker or wait for timeout');
    }

    // Check 3: Cache corruption validation
    const cacheCorrupted = await this.validateCacheIntegrity();
    if (cacheCorrupted) {
      criticalIssues.push('Persistent cache is corrupted');
      recommendations.push('Clear corrupted cache and restart initialization');
    }

    // Check 4: Service state consistency
    const stateInconsistent = this.checkStateConsistency(state);
    if (stateInconsistent) {
      issues.push('Redux state is inconsistent across slices');
      recommendations.push('Synchronize state across all drift-related slices');
    }

    // Check 5: Background service health
    const managerHealthy = unifiedDriftManager.isReady();
    if (!managerHealthy && state.driftService.isReady) {
      criticalIssues.push('Redux says ready but UnifiedDriftManager is not ready');
      recommendations.push('Reset drift service to synchronize state');
    }

    // Check 6: Account cache staleness
    if (walletAddress) {
      const accountCacheStale = this.checkAccountCacheStale(state, walletAddress);
      if (accountCacheStale) {
        issues.push('Account cache may contain stale data');
        recommendations.push('Invalidate account cache and refresh');
      }
    }

    const isHealthy = criticalIssues.length === 0;

    const healthCheck: DriftHealthCheck = {
      isHealthy,
      issues,
      criticalIssues,
      lastInitTime: state.driftService.lastInitializationTime,
      cacheCorrupted,
      stuckInLoading: isStuckInLoading,
      circuitBreakerOpen,
      recommendations
    };

    console.log('🏥 Health check results:', {
      isHealthy,
      criticalIssues: criticalIssues.length,
      issues: issues.length,
      recommendations: recommendations.length
    });

    return healthCheck;
  }

  /**
   * Emergency nuclear reset - clears everything and forces fresh start
   */
  async performEmergencyReset(walletAddress?: string): Promise<DriftRecoveryReport> {
    const report: DriftRecoveryReport = {
      success: false,
      actions: [],
      errors: [],
      cacheCleared: false,
      servicesReset: false,
      reduxStateCleared: false,
      recommendations: []
    };

    console.log('🚨 DriftRecoveryService: Starting emergency reset...');

    try {
      // Step 1: Stop all drift services
      report.actions.push('Stopping all drift services');
      try {
        unifiedDriftManager.clear();
        report.servicesReset = true;
        report.actions.push('✅ UnifiedDriftManager cleared');
      } catch (error) {
        const errorMsg = `Failed to clear UnifiedDriftManager: ${error}`;
        report.errors.push(errorMsg);
        console.error('❌', errorMsg);
      }

      // Step 2: Clear all caches
      report.actions.push('Clearing all drift-related caches');
      try {
        // Clear drift balance cache
        if (walletAddress) {
          await driftBalanceCache.clearCache(walletAddress);
        } else {
          await driftBalanceCache.clearAllCache();
        }

        // Clear prefetch service caches
        maxLeveragePrefetchService.cleanup();
        minOrderSizePrefetchService.cleanup();

        // Clear AsyncStorage persistent state
        await this.clearPersistentStorage();

        report.cacheCleared = true;
        report.actions.push('✅ All caches cleared');
      } catch (error) {
        const errorMsg = `Failed to clear caches: ${error}`;
        report.errors.push(errorMsg);
        console.error('❌', errorMsg);
      }

      // Step 3: Reset Redux state
      report.actions.push('Resetting Redux state');
      try {
        // Reset all drift-related Redux slices
        store.dispatch(resetDriftService());
        store.dispatch(resetPersistentState());
        store.dispatch(clearPerpBalance());
        store.dispatch(setPerpBalanceLoading(false));
        store.dispatch(setDriftServiceReady(false));
        store.dispatch(clearAllPositions());
        
        if (walletAddress) {
          store.dispatch(invalidateAccountCache({ walletAddress, reason: 'manual' }));
        }

        report.reduxStateCleared = true;
        report.actions.push('✅ Redux state reset');
      } catch (error) {
        const errorMsg = `Failed to reset Redux state: ${error}`;
        report.errors.push(errorMsg);
        console.error('❌', errorMsg);
      }

      // Step 4: Force update service status
      try {
        store.dispatch(setServiceStatus('idle'));
        report.actions.push('✅ Service status reset to idle');
      } catch (error) {
        const errorMsg = `Failed to reset service status: ${error}`;
        report.errors.push(errorMsg);
        console.error('❌', errorMsg);
      }

      // Step 5: Add recovery recommendations
      if (walletAddress) {
        report.recommendations.push('Restart the app to ensure clean state');
        report.recommendations.push('Check network connection before retrying');
        report.recommendations.push('If issues persist, check Solana network status');
      } else {
        report.recommendations.push('Log out and log back in to trigger fresh initialization');
        report.recommendations.push('Restart the app for complete clean slate');
      }

      // Determine overall success
      report.success = report.cacheCleared && report.servicesReset && report.reduxStateCleared;

      if (report.success) {
        console.log('✅ Emergency reset completed successfully');
        report.actions.push('🎉 Emergency reset completed successfully');
      } else {
        console.error('❌ Emergency reset completed with errors');
        report.recommendations.push('Manual app restart may be required');
      }

    } catch (error) {
      const errorMsg = `Emergency reset failed: ${error}`;
      report.errors.push(errorMsg);
      console.error('🚨 Emergency reset failed:', error);
      
      report.recommendations.push('Force close and restart the app');
      report.recommendations.push('Contact support if issues persist');
    }

    return report;
  }

  /**
   * Smart recovery - attempts targeted fixes based on detected issues
   */
  async performSmartRecovery(walletAddress: string): Promise<DriftRecoveryReport> {
    const report: DriftRecoveryReport = {
      success: false,
      actions: [],
      errors: [],
      cacheCleared: false,
      servicesReset: false,
      reduxStateCleared: false,
      recommendations: []
    };

    console.log('🧠 DriftRecoveryService: Starting smart recovery...');

    // First, perform health check to identify specific issues
    const healthCheck = await this.performHealthCheck(walletAddress);
    
    if (healthCheck.isHealthy) {
      report.success = true;
      report.actions.push('System is healthy, no recovery needed');
      return report;
    }

    // Apply targeted fixes based on identified issues
    for (const issue of healthCheck.criticalIssues) {
      if (issue.includes('Stuck in loading')) {
        await this.fixStuckLoading(report);
      } else if (issue.includes('Circuit breaker')) {
        await this.fixCircuitBreaker(report);
      } else if (issue.includes('corrupted')) {
        await this.fixCorruptedCache(walletAddress, report);
      } else if (issue.includes('Redux says ready but UnifiedDriftManager')) {
        await this.fixStateMismatch(report);
      }
    }

    // Apply non-critical fixes
    for (const issue of healthCheck.issues) {
      if (issue.includes('inconsistent')) {
        await this.fixStateInconsistency(report);
      } else if (issue.includes('stale data')) {
        await this.fixStaleAccountCache(walletAddress, report);
      }
    }

    // Determine if recovery was successful
    const postRecoveryCheck = await this.performHealthCheck(walletAddress);
    report.success = postRecoveryCheck.isHealthy;

    if (report.success) {
      report.actions.push('✅ Smart recovery completed successfully');
      report.recommendations.push('Monitor system for stability over next few minutes');
    } else {
      report.actions.push('⚠️ Smart recovery partially successful');
      report.recommendations.push('Consider emergency reset if issues persist');
      report.recommendations.push('Remaining issues: ' + postRecoveryCheck.criticalIssues.join(', '));
    }

    return report;
  }

  /**
   * Validate cache integrity on startup
   */
  async validateStartupCache(): Promise<boolean> {
    console.log('🔍 DriftRecoveryService: Validating startup cache...');

    try {
      const cacheCorrupted = await this.validateCacheIntegrity();
      
      if (cacheCorrupted) {
        console.warn('⚠️ Corrupted cache detected on startup, clearing...');
        
        // Clear corrupted cache
        await this.clearPersistentStorage();
        
        // Reset persistent state in Redux
        store.dispatch(invalidatePersistentState({
          reason: 'cache_corruption',
        }));

        console.log('✅ Corrupted cache cleared on startup');
        return false; // Cache was corrupted and cleared
      }

      console.log('✅ Startup cache validation passed');
      return true; // Cache is valid

    } catch (error) {
      console.error('❌ Startup cache validation failed:', error);
      
      // On validation failure, clear cache as safety measure
      try {
        await this.clearPersistentStorage();
        store.dispatch(resetPersistentState());
      } catch (clearError) {
        console.error('❌ Failed to clear cache after validation error:', clearError);
      }

      return false;
    }
  }

  // Private helper methods

  private checkStuckInLoading(state: any): boolean {
    const driftLoading = state.driftService.isInitializing;
    const portfolioLoading = state.portfolio.perpBalanceLoading;
    const lastInitTime = state.driftService.lastInitializationTime;

    // Consider stuck if loading for more than 2 minutes
    const isStuckByTime = lastInitTime && (Date.now() - lastInitTime) > 120000;
    
    // Or if multiple loading states are active
    const multipleLoadingStates = driftLoading && portfolioLoading;

    return !!(isStuckByTime || multipleLoadingStates);
  }

  private checkCircuitBreakerStatus(state: any): boolean {
    const { circuitBreakerOpen, circuitBreakerOpenUntil } = state.driftService;
    
    if (!circuitBreakerOpen || !circuitBreakerOpenUntil) {
      return false;
    }

    return Date.now() < circuitBreakerOpenUntil;
  }

  private async validateCacheIntegrity(): Promise<boolean> {
    try {
      // Check if persistent state exists in AsyncStorage
      const persistentStateString = await AsyncStorage.getItem('persist:root');
      if (!persistentStateString) {
        return false; // No cache to validate
      }

      const persistentState = JSON.parse(persistentStateString);
      const driftPersistent = persistentState.driftServicePersistent;
      
      if (!driftPersistent) {
        return false; // No drift persistent state
      }

      const driftState = JSON.parse(driftPersistent);
      
      // Validate version compatibility
      const currentVersion = require('@/shared/state/driftServicePersistent/types').DRIFT_PERSISTENCE_VERSION;
      if (driftState.core?.initVersion !== currentVersion) {
        console.warn('Cache version mismatch:', driftState.core?.initVersion, 'vs', currentVersion);
        return true; // Corrupted due to version mismatch
      }

      // Validate timestamps
      const lastInit = driftState.core?.lastSuccessfulInit;
      if (lastInit && (Date.now() - lastInit) > 24 * 60 * 60 * 1000) { // 24 hours
        console.warn('Cache is older than 24 hours');
        return true; // Corrupted due to age
      }

      // Validate structure integrity
      if (!driftState.core || !driftState.connection || !driftState.accounts) {
        console.warn('Cache structure is incomplete');
        return true; // Corrupted due to structure
      }

      return false; // Cache is valid

    } catch (error) {
      console.error('Cache validation error:', error);
      return true; // Assume corrupted on error
    }
  }

  private checkStateConsistency(state: any): boolean {
    const driftReady = state.driftService.isReady;
    const perpsReady = state.perpsPositions.isDriftServiceReady;
    const hasUserAccount = state.driftService.hasUserAccount;
    const hasPerpAccount = state.portfolio.hasPerpUserAccount;

    // Check for inconsistencies
    return driftReady !== perpsReady || hasUserAccount !== hasPerpAccount;
  }

  private checkAccountCacheStale(state: any, walletAddress: string): boolean {
    const accountCache = state.accountCache;
    const results = accountCache.verificationResults;

    // Check if we have any verification results for this wallet
    const walletResults = Object.keys(results).filter(key => key.startsWith(walletAddress));
    
    if (walletResults.length === 0) {
      return false; // No cache to be stale
    }

    // Check if any results are older than 5 minutes
    const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
    return walletResults.some(key => results[key].timestamp < fiveMinutesAgo);
  }

  private async clearPersistentStorage(): Promise<void> {
    try {
      // Get current persistent state
      const persistentStateString = await AsyncStorage.getItem('persist:root');
      if (!persistentStateString) {
        return; // Nothing to clear
      }

      const persistentState = JSON.parse(persistentStateString);
      
      // Clear only drift-related persistent data
      delete persistentState.driftServicePersistent;
      
      // Save back the cleaned state
      await AsyncStorage.setItem('persist:root', JSON.stringify(persistentState));
      
      console.log('✅ Drift persistent storage cleared');
    } catch (error) {
      console.error('❌ Failed to clear persistent storage:', error);
      throw error;
    }
  }

  // Recovery fix methods

  private async fixStuckLoading(report: DriftRecoveryReport): Promise<void> {
    try {
      report.actions.push('Fixing stuck loading state');
      
      // Clear all loading states
      store.dispatch(setPerpBalanceLoading(false));
      store.dispatch(setServiceStatus('idle'));
      
      report.actions.push('✅ Loading states cleared');
    } catch (error) {
      report.errors.push(`Failed to fix stuck loading: ${error}`);
    }
  }

  private async fixCircuitBreaker(report: DriftRecoveryReport): Promise<void> {
    try {
      report.actions.push('Resetting circuit breaker');
      
      const { resetCircuitBreaker } = require('@/shared/state/driftService/reducer');
      store.dispatch(resetCircuitBreaker());
      
      report.actions.push('✅ Circuit breaker reset');
    } catch (error) {
      report.errors.push(`Failed to reset circuit breaker: ${error}`);
    }
  }

  private async fixCorruptedCache(walletAddress: string, report: DriftRecoveryReport): Promise<void> {
    try {
      report.actions.push('Clearing corrupted cache');
      
      await this.clearPersistentStorage();
      store.dispatch(invalidatePersistentState({
        reason: 'cache_corruption',
        walletAddress,
      }));
      
      report.cacheCleared = true;
      report.actions.push('✅ Corrupted cache cleared');
    } catch (error) {
      report.errors.push(`Failed to clear corrupted cache: ${error}`);
    }
  }

  private async fixStateMismatch(report: DriftRecoveryReport): Promise<void> {
    try {
      report.actions.push('Fixing state mismatch');
      
      // Reset drift service to synchronize with UnifiedDriftManager
      unifiedDriftManager.clear();
      store.dispatch(resetDriftService());
      
      report.actions.push('✅ State mismatch resolved');
    } catch (error) {
      report.errors.push(`Failed to fix state mismatch: ${error}`);
    }
  }

  private async fixStateInconsistency(report: DriftRecoveryReport): Promise<void> {
    try {
      report.actions.push('Synchronizing inconsistent state');
      
      // Get the authoritative state from UnifiedDriftManager
      const isReady = unifiedDriftManager.isReady();
      
      // Synchronize all slices
      store.dispatch(setDriftServiceReady(isReady));
      store.dispatch(setServiceStatus(isReady ? 'ready' : 'idle'));
      
      report.actions.push('✅ State synchronized across slices');
    } catch (error) {
      report.errors.push(`Failed to fix state inconsistency: ${error}`);
    }
  }

  private async fixStaleAccountCache(walletAddress: string, report: DriftRecoveryReport): Promise<void> {
    try {
      report.actions.push('Refreshing stale account cache');
      
      store.dispatch(invalidateAccountCache({ 
        walletAddress, 
        reason: 'manual' 
      }));
      
      report.actions.push('✅ Account cache invalidated');
    } catch (error) {
      report.errors.push(`Failed to refresh account cache: ${error}`);
    }
  }
}

export const driftRecoveryService = DriftRecoveryService.getInstance();
