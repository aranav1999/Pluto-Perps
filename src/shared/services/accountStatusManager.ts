/**
 * 🎯 AccountStatusManager - Centralized Account Status Coordination
 * 
 * This service ensures all Redux slices stay synchronized regarding user account status.
 * It prevents the "Account Connection Issue" screen by maintaining consistent state.
 * 
 * CRITICAL: This is the single source of truth for account status updates.
 * All account status changes MUST go through this service.
 */

import { store } from '@/shared/state/store';
import { updateUserAccountStatus } from '@/shared/state/driftService';
import { batch } from 'react-redux';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface AccountStatus {
  hasUserAccount: boolean;
  hasSwiftAccount: boolean;
  walletAddress: string;
  source: 'fetchPositions' | 'initializeAccount' | 'accountCreation' | 'validation' | 'recovery';
  timestamp: number;
}

export interface AccountStatusValidation {
  isConsistent: boolean;
  inconsistencies: string[];
  perpsHasAccount: boolean;
  driftServiceHasAccount: boolean;
  walletAddress: string;
}

class AccountStatusManager {
  private static instance: AccountStatusManager;
  private validationCache = new Map<string, AccountStatusValidation>();
  private lastValidation = 0;
  private readonly VALIDATION_CACHE_DURATION = 5000; // 5 seconds

  public static getInstance(): AccountStatusManager {
    if (!AccountStatusManager.instance) {
      AccountStatusManager.instance = new AccountStatusManager();
    }
    return AccountStatusManager.instance;
  }

  /**
   * ✅ CRITICAL: Update account status across ALL Redux slices
   * This ensures perpsPositions and driftService stay synchronized
   */
  public updateAccountStatus(status: AccountStatus): void {
    console.log('🎯 AccountStatusManager: Updating account status across all slices', {
      walletAddress: status.walletAddress.substring(0, 8) + '...',
      hasUserAccount: status.hasUserAccount,
      hasSwiftAccount: status.hasSwiftAccount,
      source: status.source,
      timestamp: status.timestamp
    });

    try {
      // Use batch to ensure atomic updates across all slices
      batch(() => {
        // 1. Update driftService slice (this was missing!)
        store.dispatch(updateUserAccountStatus({
          hasUserAccount: status.hasUserAccount,
          hasSwiftAccount: status.hasSwiftAccount
        }));

        // Note: perpsPositions state is already updated by fetchUserPositions
        // We just need to ensure the driftService state is synchronized
      });

      // 2. Store in persistent cache for startup validation
      this.cacheAccountStatus(status);

      console.log('✅ AccountStatusManager: All slices synchronized successfully');
    } catch (error) {
      console.error('❌ AccountStatusManager: Failed to update account status:', error);
      throw error;
    }
  }

  /**
   * ✅ Validate consistency between Redux slices
   */
  public validateAccountStatusConsistency(walletAddress: string): AccountStatusValidation {
    const cacheKey = walletAddress;
    const now = Date.now();

    // Check cache first
    if (this.validationCache.has(cacheKey) && (now - this.lastValidation) < this.VALIDATION_CACHE_DURATION) {
      return this.validationCache.get(cacheKey)!;
    }

    const state = store.getState();
    
    // Get status from both slices
    const perpsHasAccount = state.perpsPositions.hasUserAccount[walletAddress] || false;
    const driftServiceHasAccount = state.driftService.hasUserAccount;
    
    const inconsistencies: string[] = [];
    
    if (perpsHasAccount !== driftServiceHasAccount) {
      inconsistencies.push(`perpsPositions.hasUserAccount[${walletAddress.substring(0, 8)}...] = ${perpsHasAccount}, but driftService.hasUserAccount = ${driftServiceHasAccount}`);
    }

    const validation: AccountStatusValidation = {
      isConsistent: inconsistencies.length === 0,
      inconsistencies,
      perpsHasAccount,
      driftServiceHasAccount,
      walletAddress
    };

    // Cache the validation result
    this.validationCache.set(cacheKey, validation);
    this.lastValidation = now;

    if (!validation.isConsistent) {
      console.error('❌ AccountStatusManager: State inconsistency detected!', validation);
    }

    return validation;
  }

  /**
   * ✅ EMERGENCY: Fix state inconsistencies automatically
   */
  public async fixStateInconsistencies(walletAddress: string): Promise<boolean> {
    console.log('🔧 AccountStatusManager: Attempting to fix state inconsistencies for', walletAddress.substring(0, 8) + '...');

    const validation = this.validateAccountStatusConsistency(walletAddress);
    
    if (validation.isConsistent) {
      console.log('✅ AccountStatusManager: No inconsistencies found');
      return true;
    }

    try {
      // Strategy: Use the most authoritative source (perpsPositions) as source of truth
      // because it reflects the actual on-chain state
      const authoritativeHasAccount = validation.perpsHasAccount;
      
      console.log('🔧 Using perpsPositions as source of truth:', authoritativeHasAccount);

      // Update account status to sync all slices
      this.updateAccountStatus({
        hasUserAccount: authoritativeHasAccount,
        hasSwiftAccount: false, // We'll determine this from the drift service if needed
        walletAddress,
        source: 'recovery',
        timestamp: Date.now()
      });

      // Validate the fix worked
      const postFixValidation = this.validateAccountStatusConsistency(walletAddress);
      
      if (postFixValidation.isConsistent) {
        console.log('✅ AccountStatusManager: State inconsistencies fixed successfully');
        return true;
      } else {
        console.error('❌ AccountStatusManager: Failed to fix inconsistencies:', postFixValidation);
        return false;
      }
    } catch (error) {
      console.error('❌ AccountStatusManager: Error while fixing inconsistencies:', error);
      return false;
    }
  }

  /**
   * ✅ Startup validation to detect and fix issues on app launch
   */
  public async performStartupValidation(walletAddress: string): Promise<boolean> {
    console.log('🔍 AccountStatusManager: Performing startup validation for', walletAddress.substring(0, 8) + '...');

    try {
      // 1. Check for cached account status
      const cachedStatus = await this.getCachedAccountStatus(walletAddress);
      
      if (cachedStatus) {
        console.log('📋 Found cached account status:', cachedStatus);
        
        // Apply cached status to ensure consistency
        this.updateAccountStatus({
          ...cachedStatus,
          source: 'validation',
          timestamp: Date.now()
        });
      }

      // 2. Validate current state consistency
      const validation = this.validateAccountStatusConsistency(walletAddress);
      
      if (!validation.isConsistent) {
        console.warn('⚠️ Inconsistencies detected during startup validation');
        
        // Attempt to fix automatically
        const fixResult = await this.fixStateInconsistencies(walletAddress);
        
        if (!fixResult) {
          // If auto-fix fails, clear all state and force fresh discovery
          console.warn('🔄 Auto-fix failed, clearing state for fresh discovery');
          await this.clearAccountStatusCache(walletAddress);
          
          batch(() => {
            store.dispatch(updateUserAccountStatus({
              hasUserAccount: false,
              hasSwiftAccount: false
            }));
          });
        }
      }

      console.log('✅ AccountStatusManager: Startup validation completed');
      return true;
    } catch (error) {
      console.error('❌ AccountStatusManager: Startup validation failed:', error);
      return false;
    }
  }

  /**
   * ✅ Cache account status for startup validation
   */
  private async cacheAccountStatus(status: AccountStatus): Promise<void> {
    try {
      const cacheKey = `accountStatus_${status.walletAddress}`;
      await AsyncStorage.setItem(cacheKey, JSON.stringify(status));
    } catch (error) {
      console.warn('⚠️ Failed to cache account status:', error);
    }
  }

  /**
   * ✅ Get cached account status
   */
  private async getCachedAccountStatus(walletAddress: string): Promise<AccountStatus | null> {
    try {
      const cacheKey = `accountStatus_${walletAddress}`;
      const cached = await AsyncStorage.getItem(cacheKey);
      
      if (!cached) return null;
      
      const status: AccountStatus = JSON.parse(cached);
      
      // Check if cache is too old (24 hours)
      const maxAge = 24 * 60 * 60 * 1000; // 24 hours
      if (Date.now() - status.timestamp > maxAge) {
        await AsyncStorage.removeItem(cacheKey);
        return null;
      }
      
      return status;
    } catch (error) {
      console.warn('⚠️ Failed to get cached account status:', error);
      return null;
    }
  }

  /**
   * ✅ Clear account status cache
   */
  public async clearAccountStatusCache(walletAddress: string): Promise<void> {
    try {
      const cacheKey = `accountStatus_${walletAddress}`;
      await AsyncStorage.removeItem(cacheKey);
      console.log('🗑️ Cleared account status cache for', walletAddress.substring(0, 8) + '...');
    } catch (error) {
      console.warn('⚠️ Failed to clear account status cache:', error);
    }
  }

  /**
   * ✅ Get current account status summary for debugging
   */
  public getAccountStatusSummary(walletAddress: string): {
    validation: AccountStatusValidation;
    driftServiceReady: boolean;
    lastCacheUpdate: number | null;
  } {
    const state = store.getState();
    const validation = this.validateAccountStatusConsistency(walletAddress);

    return {
      validation,
      driftServiceReady: state.driftService.isReady,
      lastCacheUpdate: this.lastValidation || null
    };
  }
}

// Export singleton instance
export const accountStatusManager = AccountStatusManager.getInstance();

/**
 * 🎯 CRITICAL INTEGRATION POINT
 * 
 * Use this function in fetchUserPositions thunk to ensure state synchronization:
 * 
 * ```typescript
 * // After successful position fetch in thunk
 * syncAccountStatusAfterPositionsFetch(walletAddress, hasUserAccount, hasSwiftAccount);
 * ```
 */
export function syncAccountStatusAfterPositionsFetch(
  walletAddress: string, 
  hasUserAccount: boolean, 
  hasSwiftAccount: boolean = false
): void {
  accountStatusManager.updateAccountStatus({
    hasUserAccount,
    hasSwiftAccount,
    walletAddress,
    source: 'fetchPositions',
    timestamp: Date.now()
  });
}

/**
 * 🎯 CRITICAL INTEGRATION POINT
 * 
 * Use this function after account creation:
 * 
 * ```typescript
 * // After successful account creation
 * syncAccountStatusAfterAccountCreation(walletAddress, true, hasSwiftAccount);
 * ```
 */
export function syncAccountStatusAfterAccountCreation(
  walletAddress: string, 
  hasUserAccount: boolean, 
  hasSwiftAccount: boolean = false
): void {
  accountStatusManager.updateAccountStatus({
    hasUserAccount,
    hasSwiftAccount,
    walletAddress,
    source: 'accountCreation',
    timestamp: Date.now()
  });
}

/**
 * 🎯 STARTUP INTEGRATION POINT
 * 
 * Call this during app initialization:
 * 
 * ```typescript
 * // In unifiedDriftManager or app startup
 * await validateAndFixAccountStatusOnStartup(walletAddress);
 * ```
 */
export async function validateAndFixAccountStatusOnStartup(walletAddress: string): Promise<boolean> {
  return accountStatusManager.performStartupValidation(walletAddress);
}
