/**
 * State Coordinator Service
 * 
 * Coordinates state updates across all Redux slices to ensure perfect consistency
 * after transaction completions, preventing any partial state scenarios.
 */

import { Dispatch } from '@reduxjs/toolkit';
import { RootState } from '@/shared/state/store';

export interface StateCoordinationConfig {
  maxRetries: number;
  retryDelayMs: number;
  timeoutMs: number;
  enableLogging: boolean;
}

export interface StateRefreshParams {
  walletAddress: string;
  transactionType: 'deposit' | 'withdraw';
  transactionId: string;
  forceRefresh?: boolean;
}

export interface StateRefreshResult {
  success: boolean;
  completedSlices: string[];
  failedSlices: string[];
  duration: number;
  errors: string[];
}

/**
 * Coordinates state updates across all Redux slices
 */
export class StateCoordinator {
  private static instance: StateCoordinator | null = null;
  private config: StateCoordinationConfig;
  
  private constructor(config: Partial<StateCoordinationConfig> = {}) {
    this.config = {
      maxRetries: 3,
      retryDelayMs: 1000,
      timeoutMs: 30000,
      enableLogging: true,
      ...config
    };
  }
  
  static getInstance(config?: Partial<StateCoordinationConfig>): StateCoordinator {
    if (!this.instance) {
      this.instance = new StateCoordinator(config);
    }
    return this.instance;
  }
  
  /**
   * Execute coordinated state refresh across all relevant slices
   */
  async coordinateStateRefresh(
    dispatch: Dispatch,
    getState: () => RootState,
    params: StateRefreshParams
  ): Promise<StateRefreshResult> {
    const startTime = performance.now();
    const { walletAddress, transactionType, transactionId, forceRefresh = true } = params;
    
    if (this.config.enableLogging) {
      console.log(`🔄 StateCoordinator: Starting coordinated refresh for ${transactionType} (${transactionId})`);
    }
    
    const completedSlices: string[] = [];
    const failedSlices: string[] = [];
    const errors: string[] = [];
    
    // Define refresh order - critical slices first
    const refreshOrder = [
      { name: 'portfolio', critical: true },
      { name: 'driftService', critical: true },
      { name: 'perpsPositions', critical: false },
      { name: 'transactionHistory', critical: false },
    ];
    
    // Execute refreshes with proper error handling
    for (const slice of refreshOrder) {
      try {
        await this.refreshSlice(dispatch, slice.name, walletAddress, transactionType, forceRefresh);
        completedSlices.push(slice.name);
        
        if (this.config.enableLogging) {
          console.log(`✅ StateCoordinator: ${slice.name} refresh completed`);
        }
        
      } catch (error) {
        const errorMessage = `${slice.name} refresh failed: ${error.message}`;
        errors.push(errorMessage);
        failedSlices.push(slice.name);
        
        console.error(`❌ StateCoordinator: ${errorMessage}`);
        
        // If critical slice fails, attempt retry
        if (slice.critical) {
          const retryResult = await this.retrySliceRefresh(
            dispatch, 
            slice.name, 
            walletAddress, 
            transactionType, 
            forceRefresh
          );
          
          if (retryResult.success) {
            completedSlices.push(slice.name);
            // Remove from failed slices
            const index = failedSlices.indexOf(slice.name);
            if (index > -1) failedSlices.splice(index, 1);
            
            // Remove error
            const errorIndex = errors.findIndex(e => e.includes(slice.name));
            if (errorIndex > -1) errors.splice(errorIndex, 1);
            
            console.log(`✅ StateCoordinator: ${slice.name} refresh succeeded on retry`);
          }
        }
      }
    }
    
    const duration = performance.now() - startTime;
    const success = failedSlices.filter(slice => 
      refreshOrder.find(r => r.name === slice)?.critical
    ).length === 0;
    
    if (this.config.enableLogging) {
      console.log(`🏁 StateCoordinator: Refresh completed in ${duration.toFixed(0)}ms`, {
        success,
        completed: completedSlices,
        failed: failedSlices,
        transactionId
      });
    }
    
    return {
      success,
      completedSlices,
      failedSlices,
      duration,
      errors,
    };
  }
  
  /**
   * Refresh a specific Redux slice
   */
  private async refreshSlice(
    dispatch: Dispatch,
    sliceName: string,
    walletAddress: string,
    transactionType: 'deposit' | 'withdraw',
    forceRefresh: boolean
  ): Promise<void> {
    switch (sliceName) {
      case 'portfolio':
        await this.refreshPortfolioSlice(dispatch, walletAddress, forceRefresh);
        break;
        
      case 'driftService':
        await this.refreshDriftServiceSlice(dispatch, walletAddress);
        break;
        
      case 'perpsPositions':
        await this.refreshPerpsPositionsSlice(dispatch, walletAddress, forceRefresh);
        break;
        
      case 'transactionHistory':
        await this.refreshTransactionHistorySlice(dispatch, walletAddress);
        break;
        
      default:
        throw new Error(`Unknown slice: ${sliceName}`);
    }
  }
  
  /**
   * Refresh portfolio slice
   */
  private async refreshPortfolioSlice(
    dispatch: Dispatch,
    walletAddress: string,
    forceRefresh: boolean
  ): Promise<void> {
    try {
      // Dynamically import to avoid circular dependencies
      const { refreshAllDataComprehensive } = await import('@/shared/state/portfolio/reducer');
      
      const result = await dispatch(refreshAllDataComprehensive(walletAddress));
      
      // Check if the refresh was successful
      if (result.meta.requestStatus === 'rejected') {
        throw new Error(result.error?.message || 'Portfolio refresh failed');
      }
      
    } catch (error) {
      throw new Error(`Portfolio refresh failed: ${error.message}`);
    }
  }
  
  /**
   * Refresh drift service slice
   */
  private async refreshDriftServiceSlice(
    dispatch: Dispatch,
    walletAddress: string
  ): Promise<void> {
    try {
      // Dynamically import to avoid circular dependencies
      const { fetchDriftAccountFromServer } = await import('@/shared/state/driftService/reducer');
      
      const result = await dispatch(fetchDriftAccountFromServer(walletAddress));
      
      // Check if the refresh was successful
      if (result.meta.requestStatus === 'rejected') {
        throw new Error(result.error?.message || 'Drift service refresh failed');
      }
      
    } catch (error) {
      throw new Error(`Drift service refresh failed: ${error.message}`);
    }
  }
  
  /**
   * Refresh perps positions slice
   */
  private async refreshPerpsPositionsSlice(
    dispatch: Dispatch,
    walletAddress: string,
    forceRefresh: boolean
  ): Promise<void> {
    try {
      // Dynamically import to avoid circular dependencies
      const { fetchUserPositions } = await import('@/shared/state/perpsPositions/reducer');
      
      const result = await dispatch(fetchUserPositions({
        walletAddress,
        forceRefresh: forceRefresh,
        source: 'atomic_transaction'
      }));
      
      // Check if the refresh was successful
      if (result.meta.requestStatus === 'rejected') {
        throw new Error(result.error?.message || 'Perps positions refresh failed');
      }
      
    } catch (error) {
      throw new Error(`Perps positions refresh failed: ${error.message}`);
    }
  }
  
  /**
   * Refresh transaction history slice
   */
  private async refreshTransactionHistorySlice(
    dispatch: Dispatch,
    walletAddress: string
  ): Promise<void> {
    try {
      // Dynamically import to avoid circular dependencies
      const { fetchTransactionHistory } = await import('@/shared/state/transactionHistory/reducer');
      
      const result = await dispatch(fetchTransactionHistory({ 
        walletAddress, 
        forceRefresh: true 
      }));
      
      // Check if the refresh was successful
      if (result.meta.requestStatus === 'rejected') {
        throw new Error(result.error?.message || 'Transaction history refresh failed');
      }
      
    } catch (error) {
      throw new Error(`Transaction history refresh failed: ${error.message}`);
    }
  }
  
  /**
   * Retry slice refresh with exponential backoff
   */
  private async retrySliceRefresh(
    dispatch: Dispatch,
    sliceName: string,
    walletAddress: string,
    transactionType: 'deposit' | 'withdraw',
    forceRefresh: boolean
  ): Promise<{ success: boolean; attempts: number }> {
    let attempts = 0;
    
    while (attempts < this.config.maxRetries) {
      attempts++;
      
      try {
        // Wait before retry (exponential backoff)
        const delay = this.config.retryDelayMs * Math.pow(2, attempts - 1);
        await new Promise(resolve => setTimeout(resolve, delay));
        
        console.log(`🔄 StateCoordinator: Retrying ${sliceName} refresh (attempt ${attempts})`);
        
        await this.refreshSlice(dispatch, sliceName, walletAddress, transactionType, forceRefresh);
        
        return { success: true, attempts };
        
      } catch (error) {
        console.warn(`⚠️ StateCoordinator: ${sliceName} retry ${attempts} failed:`, error.message);
        
        // If this was the last attempt, don't continue
        if (attempts >= this.config.maxRetries) {
          break;
        }
      }
    }
    
    return { success: false, attempts };
  }
  
  /**
   * Validate state consistency after refresh
   */
  async validateStateConsistency(
    getState: () => RootState,
    walletAddress: string,
    transactionType: 'deposit' | 'withdraw'
  ): Promise<{
    isConsistent: boolean;
    issues: string[];
    recommendations: string[];
  }> {
    const state = getState();
    const issues: string[] = [];
    const recommendations: string[] = [];
    
    try {
      // Check authentication state
      if (!state.auth.isLoggedIn || state.auth.address !== walletAddress) {
        issues.push('Authentication state mismatch');
        recommendations.push('Re-authenticate user');
      }
      
      // Check portfolio vs drift service consistency
      const portfolioBalance = state.portfolio?.perpBalance || 0;
      const driftHasAccount = state.driftService?.hasUserAccount || false;
      const serverHasAccount = state.driftService?.serverAccountStatus?.hasAccount || false;
      
      // For deposits, ensure account exists after completion
      if (transactionType === 'deposit') {
        if (!serverHasAccount) {
          issues.push('Server account status not updated after deposit');
          recommendations.push('Manually refresh drift service state');
        }
        
        if (portfolioBalance <= 0 && serverHasAccount) {
          issues.push('Portfolio balance not updated after deposit');
          recommendations.push('Force refresh portfolio data');
        }
      }
      
      // Check timestamp consistency
      const now = Date.now();
      const portfolioLastUpdate = state.portfolio?.lastUpdated || 0;
      const driftLastCheck = state.driftService?.serverAccountStatus?.lastChecked || 0;
      
      if (now - portfolioLastUpdate > 60000) { // 1 minute
        issues.push('Portfolio data appears stale');
        recommendations.push('Refresh portfolio data');
      }
      
      if (now - driftLastCheck > 60000) { // 1 minute
        issues.push('Drift service data appears stale');
        recommendations.push('Refresh drift service data');
      }
      
    } catch (error) {
      issues.push(`State validation error: ${error.message}`);
      recommendations.push('Perform full state refresh');
    }
    
    const isConsistent = issues.length === 0;
    
    if (this.config.enableLogging && !isConsistent) {
      console.warn('🔍 StateCoordinator: Consistency issues detected:', {
        walletAddress: walletAddress.substring(0, 8) + '...',
        transactionType,
        issues,
        recommendations
      });
    }
    
    return {
      isConsistent,
      issues,
      recommendations,
    };
  }
  
  /**
   * Emergency state recovery
   */
  async emergencyStateRecovery(
    dispatch: Dispatch,
    getState: () => RootState,
    walletAddress: string
  ): Promise<void> {
    console.warn('🚨 StateCoordinator: Performing emergency state recovery');
    
    try {
      // Clear potentially inconsistent state
      const { resetPortfolio } = await import('@/shared/state/portfolio/reducer');
      const { resetDriftService } = await import('@/shared/state/driftService/reducer');
      const { clearAllPositions } = await import('@/shared/state/perpsPositions/reducer');
      
      dispatch(resetPortfolio());
      dispatch(resetDriftService());
      dispatch(clearAllPositions());
      
      // Wait a moment for state to clear
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Perform fresh data fetch
      await this.coordinateStateRefresh(dispatch, getState, {
        walletAddress,
        transactionType: 'withdraw', // Use withdraw as it's more conservative
        transactionId: `emergency-${Date.now()}`,
        forceRefresh: true,
      });
      
      console.log('✅ StateCoordinator: Emergency recovery completed');
      
    } catch (error) {
      console.error('❌ StateCoordinator: Emergency recovery failed:', error);
      throw new Error(`Emergency state recovery failed: ${error.message}`);
    }
  }
}