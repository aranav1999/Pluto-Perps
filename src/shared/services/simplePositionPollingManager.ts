/**
 * Optimized Position Polling Manager
 * High-performance polling system for position monitoring and verification
 */

import { store } from '@/shared/state/store';
import { 
  fetchUserPositions,
  showPnLModal,
  confirmOptimisticPosition,
  updatePollingState,
  confirmPositionClose
} from '@/shared/state/perpsPositions/reducer';
import { refreshPerpBalance } from '@/shared/state/portfolio/reducer';
import { PollingState } from '@/shared/state/perpsPositions/pollingTypes';

interface VerificationTask {
  id: string;
  type: 'ORDER_PLACEMENT' | 'POSITION_CLOSE';
  walletAddress: string;
  marketIndex?: number;
  startTime: number;
  interval: NodeJS.Timeout;
  maxAttempts: number;
  currentAttempts: number;
  metadata?: any;
}

export class SimplePositionPollingManager {
  private static instance: SimplePositionPollingManager;
  
  // Background monitoring
  private monitoringIntervals: Map<string, NodeJS.Timeout> = new Map();
  private monitoringStates: Map<string, 'IDLE' | 'MONITORING'> = new Map();
  
  // Active verifications
  private activeVerifications: Map<string, VerificationTask> = new Map();
  
  // ✅ NEW: API polling intervals for accurate PnL data after position close
  private apiPollingIntervals: Map<string, NodeJS.Timeout> = new Map();
  
  // Position counts for verification
  private lastKnownPositionCounts: Map<string, number> = new Map();
  
  // Configuration
  private config = {
    monitoringInterval: 8000, // 8s for background monitoring
    verificationInterval: 1000, // 1s for order/close verification
    maxVerificationAttempts: 8, // ✅ REDUCED: 8 seconds max (was 30s)
  };
  
  // Singleton
  public static getInstance(): SimplePositionPollingManager {
    if (!SimplePositionPollingManager.instance) {
      SimplePositionPollingManager.instance = new SimplePositionPollingManager();
    }
    return SimplePositionPollingManager.instance;
  }
  
  private constructor() {
    // Silent initialization for performance
  }
  
  /**
   * ✅ ENHANCED: Smart position-aware monitoring with DISABLED state
   */
  public startMonitoring(walletAddress: string, positionCount: number): void {
    // Check for warm start and defer if needed
    try {
      const state = store.getState();
      const persistentState = state?.driftServicePersistent;
      
      if (persistentState?.core?.walletAddress === walletAddress && 
          persistentState?.core?.isValid &&
          (Date.now() - persistentState.core.lastSuccessfulInit) < 3000) {
        setTimeout(() => {
          this.startMonitoring(walletAddress, positionCount);
        }, 1000);
        return;
      }
    } catch (error) {
      // Proceed normally if check fails
    }
    
    // ✅ CRITICAL: If no positions, disable all polling completely
    if (positionCount <= 0) {
      this.disableMonitoring(walletAddress);
      return;
    }
    
    // ✅ PREVENT OVERLAP: Stop any active verification before starting monitoring
    this.cleanupActiveVerifications(walletAddress);
    
    // Update position count
    const previousCount = this.lastKnownPositionCounts.get(walletAddress) || 0;
    this.lastKnownPositionCounts.set(walletAddress, positionCount);
    
    // ✅ OPTIMIZATION: Only start if not already monitoring or position count changed
    const currentState = this.monitoringStates.get(walletAddress);
    if (currentState === 'MONITORING' && previousCount === positionCount) {
      return; // Already monitoring with same position count
    }
    
    // Clear any existing interval
    this.stopMonitoring(walletAddress);
    
    // Start monitoring with positions
    this.monitoringStates.set(walletAddress, 'MONITORING');
    
    // Update Redux state
    store.dispatch(updatePollingState({
      walletAddress,
      state: PollingState.POSITION_MONITORING
    }));
    
    // Start interval
    const interval = setInterval(async () => {
      await this.pollPositions(walletAddress, false);
    }, this.config.monitoringInterval);
    
    this.monitoringIntervals.set(walletAddress, interval);
    
    console.log(`📊 Smart Polling: Started monitoring for ${positionCount} positions (${walletAddress.slice(0,8)}...)`);
  }

  /**
   * ✅ NEW: Completely disable monitoring when no positions exist
   */
  private disableMonitoring(walletAddress: string): void {
    // Stop all polling activity
    this.stopMonitoring(walletAddress);
    this.cleanupActiveVerifications(walletAddress);
    
    // Set to DISABLED state
    this.monitoringStates.set(walletAddress, 'IDLE');
    this.lastKnownPositionCounts.set(walletAddress, 0);
    
    // Update Redux to DISABLED state
    store.dispatch(updatePollingState({
      walletAddress,
      state: PollingState.DISABLED
    }));
    
    console.log(`⏸️  Smart Polling: Disabled monitoring (no positions) for ${walletAddress.slice(0,8)}...`);
  }
  
  /**
   * Stop background monitoring
   */
  public stopMonitoring(walletAddress: string): void {
    const interval = this.monitoringIntervals.get(walletAddress);
    if (interval) {
      clearInterval(interval);
      this.monitoringIntervals.delete(walletAddress);
    }
    
    this.monitoringStates.set(walletAddress, 'IDLE');
    
    // Update Redux state
    store.dispatch(updatePollingState({
      walletAddress,
      state: PollingState.IDLE
    }));
  }
  
  /**
   * Start order placement verification
   */
  public startOrderVerification(
    orderId: string, 
    walletAddress: string,
    metadata?: any
  ): void {
    // ✅ STOP MONITORING: Stop monitoring before starting verification
    if (this.monitoringStates.get(walletAddress) === 'MONITORING') {
      this.stopMonitoring(walletAddress);
    }
    
    // Update Redux state
    store.dispatch(updatePollingState({
      walletAddress,
      state: PollingState.ORDER_VERIFICATION
    }));
    
    const task: VerificationTask = {
      id: orderId,
      type: 'ORDER_PLACEMENT',
      walletAddress,
      startTime: Date.now(),
      maxAttempts: this.config.maxVerificationAttempts,
      currentAttempts: 0,
      metadata,
      interval: setInterval(() => {
        this.verifyOrderPlacement(task);
      }, this.config.verificationInterval)
    };
    
    this.activeVerifications.set(orderId, task);
  }
  
  /**
   * Start position close verification
   */
  public startCloseVerification(
    marketIndex: number,
    walletAddress: string,
    positionData: any
  ): void {
    const verificationId = `close_${marketIndex}_${Date.now()}`;
    
    // ✅ STOP MONITORING: Stop monitoring before starting verification
    if (this.monitoringStates.get(walletAddress) === 'MONITORING') {
      this.stopMonitoring(walletAddress);
    }
    
    // Update Redux state
    store.dispatch(updatePollingState({
      walletAddress,
      state: PollingState.CLOSE_VERIFICATION
    }));
    
    const task: VerificationTask = {
      id: verificationId,
      type: 'POSITION_CLOSE',
      walletAddress,
      marketIndex,
      startTime: Date.now(),
      maxAttempts: this.config.maxVerificationAttempts,
      currentAttempts: 0,
      metadata: positionData,
      interval: setInterval(() => {
        this.verifyPositionClose(task);
      }, this.config.verificationInterval)
    };
    
    this.activeVerifications.set(verificationId, task);
  }
  
  /**
   * Verify order placement
   */
  private async verifyOrderPlacement(task: VerificationTask): Promise<void> {
    task.currentAttempts++;
    
    try {
      // Fetch fresh positions
      const result = await store.dispatch(fetchUserPositions({
        walletAddress: task.walletAddress,
        forceRefresh: true,
        source: 'polling'
      }));
      
      if (fetchUserPositions.fulfilled.match(result)) {
        const positions = result.payload.positions || [];
        const realPositions = positions.filter(p => !p.isOptimistic);
        const currentCount = realPositions.length;
        
        // ✅ IMPROVED: More reliable verification logic
        let orderConfirmed = false;
        
        // Strategy 1: Check if optimistic position is no longer optimistic
        if (task.metadata?.optimisticId) {
          const confirmedPosition = positions.find(p => 
            !p.isOptimistic && 
            p.marketIndex === task.metadata?.marketIndex
          );
          
          if (confirmedPosition) {
            orderConfirmed = true;
            store.dispatch(confirmOptimisticPosition({
              walletAddress: task.walletAddress,
              optimisticId: task.metadata.optimisticId,
              confirmedPosition
            }));
          }
        }
        
        // Strategy 2: Check for position changes (fallback)
        if (!orderConfirmed && task.currentAttempts >= 3) {
          // After 3 attempts, assume any non-optimistic positions indicate success
          orderConfirmed = realPositions.length > 0;
        }
        
        if (orderConfirmed) {
          // ✅ SUCCESS: Order confirmed
          this.lastKnownPositionCounts.set(task.walletAddress, currentCount);
          this.cleanupVerification(task);
          
          // ✅ PREVENT DOUBLE POLLING: Only start monitoring if not already active
          if (currentCount > 0 && this.monitoringStates.get(task.walletAddress) !== 'MONITORING') {
            this.startMonitoring(task.walletAddress, currentCount);
          }
        } else if (task.currentAttempts >= this.config.maxVerificationAttempts) {
          // ✅ TIMEOUT: Stop verification after max attempts
          this.cleanupVerification(task);
          
          // Return to appropriate state
          if (currentCount > 0 && this.monitoringStates.get(task.walletAddress) !== 'MONITORING') {
            this.startMonitoring(task.walletAddress, currentCount);
          } else if (currentCount === 0) {
            this.stopMonitoring(task.walletAddress);
          }
        }
      }
    } catch (error) {
      console.error('Order verification error:', error);
      if (task.currentAttempts >= this.config.maxVerificationAttempts) {
        this.cleanupVerification(task);
      }
    }
  }
  
  /**
   * Verify position close
   */
  private async verifyPositionClose(task: VerificationTask): Promise<void> {
    task.currentAttempts++;
    
    try {
      // Fetch fresh positions
      const result = await store.dispatch(fetchUserPositions({
        walletAddress: task.walletAddress,
        forceRefresh: true,
        source: 'polling'
      }));
      
      if (fetchUserPositions.fulfilled.match(result)) {
        const positions = result.payload.positions || [];
        const targetPosition = positions.find(p => p.marketIndex === task.marketIndex);
        
        // Check if position is gone
        if (!targetPosition) {
          // Update position count
          const currentCount = positions.filter(p => !p.isOptimistic).length;
          this.lastKnownPositionCounts.set(task.walletAddress, currentCount);
          
          // Confirm position close in Redux
          store.dispatch(confirmPositionClose({
            walletAddress: task.walletAddress,
            marketIndex: task.marketIndex!
          }));
          
          // ✅ NEW: Fetch accurate position data from API for PnL modal (like HistoryScreen)
          if (task.metadata && task.marketIndex !== undefined) {
            try {
              await this.showPnLModalWithApiData(task.walletAddress, task.marketIndex, task.metadata);
            } catch (error) {
              console.warn('Failed to fetch API data for PnL modal, using cached data:', error);
              // Fallback to cached data if API fails
              store.dispatch(showPnLModal({
                walletAddress: task.walletAddress,
                positionData: task.metadata,
                successMessage: `Closed ${task.metadata.direction} ${task.metadata.market} position`,
                sourceComponent: 'position_close',
                displayMode: 'celebration',
                isRealizedPnL: true
              }));
            }
          }
          
          // Refresh balance
          store.dispatch(refreshPerpBalance(task.walletAddress));
          
          // Clean up verification and API polling
          this.cleanupVerification(task);
          this.cleanupApiPolling(`${task.walletAddress}_${task.marketIndex}`);
          
          // Update monitoring state
          if (currentCount > 0) {
            this.startMonitoring(task.walletAddress, currentCount);
          } else {
            this.stopMonitoring(task.walletAddress);
          }
        } else if (task.currentAttempts >= task.maxAttempts) {
          this.cleanupVerification(task);
          this.cleanupApiPolling(`${task.walletAddress}_${task.marketIndex}`);
          
          // Return to monitoring
          const currentCount = positions.filter(p => !p.isOptimistic).length;
          if (currentCount > 0) {
            this.startMonitoring(task.walletAddress, currentCount);
          }
        }
      }
    } catch (error) {
      console.error('Position close verification error:', error);
      if (task.currentAttempts >= task.maxAttempts) {
        this.cleanupVerification(task);
        this.cleanupApiPolling(`${task.walletAddress}_${task.marketIndex}`);
      }
    }
  }
  
  /**
   * Poll positions for background monitoring
   */
  private async pollPositions(walletAddress: string, forceRefresh: boolean): Promise<void> {
    try {
      const result = await store.dispatch(fetchUserPositions({
        walletAddress,
        forceRefresh: true, // Always force refresh for real-time data during monitoring
        source: 'polling'
      }));
      
      if (fetchUserPositions.fulfilled.match(result)) {
        const positions = result.payload.positions || [];
        const currentCount = positions.filter(p => !p.isOptimistic).length;
        const previousCount = this.lastKnownPositionCounts.get(walletAddress) || 0;
        
        // Update count
        this.lastKnownPositionCounts.set(walletAddress, currentCount);
        
        // Check if we should stop monitoring
        if (currentCount === 0 && previousCount > 0) {
          this.stopMonitoring(walletAddress);
        }
      }
    } catch (error) {
      console.error('Position polling error:', error);
    }
  }
  
  /**
   * Clean up verification task
   */
  private cleanupVerification(task: VerificationTask): void {
    clearInterval(task.interval);
    this.activeVerifications.delete(task.id);
    
    // Check if there are other active verifications
    const hasOtherVerifications = Array.from(this.activeVerifications.values())
      .some(t => t.walletAddress === task.walletAddress);
    
    if (!hasOtherVerifications) {
      // No other verifications, return to appropriate state
      const positionCount = this.lastKnownPositionCounts.get(task.walletAddress) || 0;
      if (positionCount > 0) {
        // Return to monitoring
        store.dispatch(updatePollingState({
          walletAddress: task.walletAddress,
          state: PollingState.POSITION_MONITORING
        }));
      } else {
        // Return to idle
        store.dispatch(updatePollingState({
          walletAddress: task.walletAddress,
          state: PollingState.IDLE
        }));
      }
    }
  }
  
  /**
   * Get current status
   */
  public getStatus(walletAddress: string): {
    monitoringState: 'IDLE' | 'MONITORING';
    activeVerifications: number;
    positionCount: number;
  } {
    const verifications = Array.from(this.activeVerifications.values())
      .filter(t => t.walletAddress === walletAddress);
    
    return {
      monitoringState: this.monitoringStates.get(walletAddress) || 'IDLE',
      activeVerifications: verifications.length,
      positionCount: this.lastKnownPositionCounts.get(walletAddress) || 0
    };
  }
  
  /**
   * Force a single poll (for testing or manual refresh)
   */
  public async forcePoll(walletAddress: string): Promise<void> {
    await this.pollPositions(walletAddress, true);
  }
  
  /**
   * Clean up API polling for a specific key
   */
  private cleanupApiPolling(pollingKey: string): void {
    const interval = this.apiPollingIntervals.get(pollingKey);
    if (interval) {
      clearInterval(interval);
      this.apiPollingIntervals.delete(pollingKey);
      console.log(`🧹 Cleaned up API polling for ${pollingKey}`);
    }
  }
  
  /**
   * Clean up all resources
   */
  public cleanup(): void {
    // Clear all monitoring intervals
    this.monitoringIntervals.forEach(interval => clearInterval(interval));
    this.monitoringIntervals.clear();
    
    // Clear all verification tasks
    this.activeVerifications.forEach(task => clearInterval(task.interval));
    this.activeVerifications.clear();
    
    // ✅ NEW: Clear all API polling intervals
    this.apiPollingIntervals.forEach(interval => clearInterval(interval));
    this.apiPollingIntervals.clear();
    
    // Clear states
    this.monitoringStates.clear();
    this.lastKnownPositionCounts.clear();
  }
  
  /**
   * Clean up all active verifications for a specific wallet
   */
  private cleanupActiveVerifications(walletAddress: string): void {
    const toCleanup: VerificationTask[] = [];
    
    // Find all verifications for this wallet
    this.activeVerifications.forEach(task => {
      if (task.walletAddress === walletAddress) {
        toCleanup.push(task);
      }
    });
    
    // Clean them up
    toCleanup.forEach(task => {
      this.cleanupVerification(task);
      // Also cleanup any API polling for this task
      if (task.marketIndex !== undefined) {
        this.cleanupApiPolling(`${walletAddress}_${task.marketIndex}`);
      }
    });
  }
  
  /**
   * Start continuous API polling for accurate PnL data after position close
   * Polls every 500ms until closed position appears in positions API
   */
  private async showPnLModalWithApiData(
    walletAddress: string, 
    marketIndex: number, 
    fallbackData: any
  ): Promise<void> {
    const pollingKey = `${walletAddress}_${marketIndex}`;
    let attempts = 0;
    const maxAttempts = 30; // 30 attempts × 500ms = 15 seconds max
    const pollingInterval = 500; // 500ms as requested
    
    console.log(`🔄 Starting 500ms API polling for accurate PnL data (market ${marketIndex})`);
    
    return new Promise((resolve, reject) => {
      const pollForPositionData = async () => {
        attempts++;
        
        try {
          // Get drift service to access positions API
          const { unifiedDriftManager } = require('@/shared/services/unifiedDriftManager');
          const driftService = unifiedDriftManager.getDriftService();
          
          if (!driftService) {
            console.warn(`⚠️ Drift service not available on attempt ${attempts}`);
            if (attempts >= maxAttempts) {
              this.cleanupApiPolling(pollingKey);
              reject(new Error('Drift service not available'));
              return;
            }
            return; // Continue polling
          }
          
          console.log(`📊 API polling attempt ${attempts}/${maxAttempts} for market ${marketIndex}...`);
          
          // Fetch fresh position data from API (same pattern as HistoryScreen)
          const positionsApiData = await driftService.getUserPositionsFromApi();
          
          if (positionsApiData?.success && Array.isArray(positionsApiData.records)) {
            // ✅ ENHANCED: Find the most recent closed position for this market (last 30 seconds)
            const thirtySecondsAgo = Date.now() / 1000 - 30; // 30 seconds ago in unix timestamp
            const recentClosedPosition = positionsApiData.records
              .filter((record: any) => {
                const isCorrectMarket = record.marketIndex === marketIndex;
                const isRecent = (record.ts || 0) > thirtySecondsAgo; // Only recent positions
                
                console.log(`🔍 Filtering position record:`, {
                  marketIndex: record.marketIndex,
                  timestamp: record.ts,
                  isCorrectMarket,
                  isRecent,
                  symbol: record.symbol
                });
                
                return isCorrectMarket && isRecent;
              })
              .sort((a: any, b: any) => (b.ts || 0) - (a.ts || 0))[0]; // Most recent first
            
            if (recentClosedPosition) {
              console.log(`✅ Found accurate position data in API on attempt ${attempts}!`, {
                marketIndex,
                timestamp: recentClosedPosition.ts,
                pnlData: {
                  baseAmount: recentClosedPosition.baseAssetAmountFilled,
                  entryQuote: recentClosedPosition.takerExistingQuoteEntryAmount,
                  exitQuote: recentClosedPosition.quoteAssetAmountFilled,
                  fee: recentClosedPosition.userFee
                }
              });
              
              // Create position data from API data (same pattern as ActionDetailModal)
              const apiPositionData = this.createPositionFromApiData(recentClosedPosition, fallbackData);
              
              if (apiPositionData) {
                // SUCCESS - stop polling and show modal with accurate data
                this.cleanupApiPolling(pollingKey);
                
                store.dispatch(showPnLModal({
                  walletAddress,
                  positionData: apiPositionData,
                  successMessage: `Closed ${apiPositionData.direction} ${apiPositionData.market} position`,
                  sourceComponent: 'position_close_api_polled',
                  displayMode: 'celebration',
                  isRealizedPnL: true
                }));
                
                console.log(`🎉 PnL modal shown with accurate API data after ${attempts} attempts`);
                resolve();
                return;
              }
            } else {
              console.log(`⏳ Attempt ${attempts}: Closed position not yet in API, continuing polling...`);
            }
          } else {
            console.log(`⏳ Attempt ${attempts}: Invalid API response, continuing polling...`);
          }
          
          // Check if we've exceeded max attempts
          if (attempts >= maxAttempts) {
            console.warn(`❌ API polling timeout after ${attempts} attempts (${attempts * pollingInterval}ms)`);
            this.cleanupApiPolling(pollingKey);
            reject(new Error('API polling timeout - position data not found'));
            return;
          }
          
        } catch (error) {
          console.warn(`⚠️ API polling attempt ${attempts} failed:`, error);
          
          if (attempts >= maxAttempts) {
            this.cleanupApiPolling(pollingKey);
            reject(error);
            return;
          }
        }
      };
      
      // Start continuous polling every 500ms
      const intervalId = setInterval(pollForPositionData, pollingInterval);
      this.apiPollingIntervals.set(pollingKey, intervalId);
      
      // Run first attempt immediately
      pollForPositionData();
    });
  }
  
  /**
   * Create position data from API response (same pattern as ActionDetailModal.createPositionFromPerpData)
   */
  private createPositionFromApiData(apiRecord: any, fallbackData: any): any {
    try {
      // Extract data from API record (same structure as HistoryScreen uses)
      const baseAmount = typeof apiRecord.baseAssetAmountFilled === 'number'
        ? apiRecord.baseAssetAmountFilled
        : parseFloat(apiRecord.baseAssetAmountFilled) || 0;
      
      const entryQuoteAmount = typeof apiRecord.takerExistingQuoteEntryAmount === 'number'
        ? apiRecord.takerExistingQuoteEntryAmount
        : parseFloat(apiRecord.takerExistingQuoteEntryAmount) || 0;
      
      const exitQuoteAmount = typeof apiRecord.quoteAssetAmountFilled === 'number'
        ? apiRecord.quoteAssetAmountFilled
        : parseFloat(apiRecord.quoteAssetAmountFilled) || 0;
      
      const userFee = typeof apiRecord.userFee === 'number'
        ? apiRecord.userFee
        : parseFloat(apiRecord.userFee) || 0;
      
      // Calculate entry and exit prices (same logic as ActionDetailModal)
      const entryPrice = baseAmount > 0 && entryQuoteAmount > 0
        ? Math.abs(entryQuoteAmount / baseAmount)
        : fallbackData.entryPrice || 0;
      
      const exitPrice = baseAmount > 0 && exitQuoteAmount > 0
        ? Math.abs(exitQuoteAmount / baseAmount)
        : fallbackData.currentPrice || 0;
      
      // ✅ ACCURATE: Use exact same direction logic as ActionsPage.tsx (lines 475-476)
      const directionText = apiRecord.takerOrderDirection?.toLowerCase() === 'long' ? 'SHORT' : 'LONG';
      const isLong = apiRecord.takerOrderDirection?.toLowerCase() === 'short';
      
      // ✅ ACCURATE: Calculate PnL using exact same logic as ActionsPage.tsx (line 505)
      const pnlValue = isLong 
        ? exitQuoteAmount - entryQuoteAmount - userFee  // LONG UI = SHORT API: exit - entry - fee
        : entryQuoteAmount - exitQuoteAmount - userFee; // SHORT UI = LONG API: entry - exit - fee
      
      const pnlPercentage = entryQuoteAmount > 0 
        ? (pnlValue / entryQuoteAmount) * 100 
        : 0;
      
      console.log(`🎯 Accurate PnL calculation for ${directionText} position:`, {
        apiDirection: apiRecord.takerOrderDirection,
        uiDirection: directionText,
        isLongUI: isLong,
        entryQuote: entryQuoteAmount,
        exitQuote: exitQuoteAmount,
        fee: userFee,
        calculatedPnL: pnlValue,
        pnlPercentage
      });
      
      // Create position object compatible with PnLSummaryModal
      return {
        marketIndex: apiRecord.marketIndex || fallbackData.marketIndex,
        market: (apiRecord.symbol || fallbackData.market || 'SOL').replace('-PERP', ''),
        direction: directionText as 'LONG' | 'SHORT', // Use processed direction
        leverage: fallbackData.leverage || 1,
        collateral: Math.abs(entryQuoteAmount) || fallbackData.collateral || 0,
        entryPrice,
        currentPrice: exitPrice, // For closed positions, current price = exit price
        pnlValue,
        pnlPercentage,
        takeProfitPrice: fallbackData.takeProfitPrice || null,
        stopLossPrice: fallbackData.stopLossPrice || null,
        liquidationPrice: fallbackData.liquidationPrice || 0,
        baseAssetAmount: Math.abs(baseAmount) || fallbackData.baseAssetAmount || 0,
        notionalValue: Math.abs(entryQuoteAmount) || fallbackData.notionalValue || 0,
      };
    } catch (error) {
      console.warn('Error creating position from API data:', error);
      return null;
    }
  }
}

// Export singleton instance
export const simplePositionPollingManager = SimplePositionPollingManager.getInstance();
