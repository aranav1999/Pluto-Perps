import { 
  PollingState, 
  PollingContext, 
  StateTransition, 
  PollingConfig, 
  PollingStateInfo,
  StateTransitionCallback,
  PollingCallback,
  PositionCountChangeCallback,
  PositionClosingState,
  PositionClosingInfo,
  PositionClosingCallback
} from '@/shared/state/perpsPositions/pollingTypes';
import { store } from '@/shared/state/store';
import { 
  updatePollingState, 
  updatePositionCount, 
  updateOrderTimestamp, 
  invalidatePositionsCache,
  updatePositionClosingState,
  confirmPositionClose,
  showPnLModal
} from '@/shared/state/perpsPositions/reducer';
import { refreshPerpBalance } from '@/shared/state/portfolio/reducer';
import { SERVER_URL } from '@env';

/**
 * Centralized Position Polling Manager with Enhanced Closing State Machine
 * 
 * Manages intelligent position polling with the following behavior:
 * - IDLE: No positions, no polling
 * - ORDER_VERIFICATION: 1s polling after order placed until position count increases
 * - POSITION_MONITORING: 10s polling when active positions exist
 * - CLOSE_VERIFICATION: 1s polling after close order until position count decreases
 * 
 * ✅ NEW: Position Closing State Machine Integration:
 * - INITIATING: Close button clicked, API call in progress
 * - PENDING: API success, waiting for blockchain confirmation via polling
 * - CONFIRMING: Polling detected position removal
 * - CONFIRMED: Position fully closed, trigger celebration
 */
export class PositionPollingManager {
  private static instance: PositionPollingManager;
  
  // Configuration
  private config: PollingConfig = {
    idleInterval: 0, // No polling when idle
    verificationInterval: 500, // ✅ FIX: Increased to 1s to reduce excessive polling and prevent performance issues
    monitoringInterval: 8000, // ✅ FIXED: 8 seconds for position monitoring (as requested)
    maxVerificationAttempts: 30, // ✅ FIX: Reduced attempts since we now have slower polling
    verificationTimeoutMs: 60000, // ✅ FIX: Increased timeout to 60s since polling is slower
    // ✅ NEW: Position closing specific config
    closeConfirmationRequired: 3, // Number of consecutive confirmations needed
    closeConfirmationIntervalMs: 500, // Interval between confirmation checks
    closeTimeoutMs: 30000 // Max time to wait for close confirmation
  };
  
  // State management per wallet
  private pollingStates: Map<string, PollingStateInfo> = new Map();
  private pollingIntervals: Map<string, NodeJS.Timeout> = new Map();
  private positionCounts: Map<string, number> = new Map();
  
  // ✅ NEW: Track consecutive close confirmations to avoid RPC inconsistencies
  private closeConfirmations: Map<string, number> = new Map();
  private requiredCloseConfirmations = 3; // Require 3 consecutive confirmations
  
  // Callbacks
  private stateTransitionCallbacks: Set<StateTransitionCallback> = new Set();
  private pollingCallback: PollingCallback | null = null;
  private positionCountChangeCallbacks: Set<PositionCountChangeCallback> = new Set();
  
  // ✅ NEW: Position closing callbacks
  private positionClosingCallbacks: Set<PositionClosingCallback> = new Set();
  
  // Singleton pattern
  public static getInstance(): PositionPollingManager {
    if (!PositionPollingManager.instance) {
      PositionPollingManager.instance = new PositionPollingManager();
    }
    return PositionPollingManager.instance;
  }
  
  private constructor() {
    console.log('🏗️ PositionPollingManager initialized');
  }
  
  /**
   * Initialize the polling manager with configuration and callbacks
   */
  public initialize(
    pollingCallback: PollingCallback,
    config?: Partial<PollingConfig>
  ): void {
    this.pollingCallback = pollingCallback;
    if (config) {
      this.config = { ...this.config, ...config };
    }
    console.log('✅ PositionPollingManager initialized with config:', this.config);
  }

  // ✅ NEW: Position closing state machine methods
  public initiatePositionClose(walletAddress: string, marketIndex: number, positionData: any): void {
    console.log(`🔄 Initiating position close for market ${marketIndex} wallet ${walletAddress.substring(0, 8)}`);
    
    try {
      // Update Redux state
      store.dispatch(updatePositionClosingState({
        walletAddress,
        marketIndex,
        state: PositionClosingState.PENDING
      }));
      
      // Start close verification polling
      this.startCloseVerification(walletAddress, marketIndex, positionData);
      
      // Notify callbacks
      this.notifyPositionClosingCallbacks({
        state: PositionClosingState.PENDING,
        marketIndex,
        direction: positionData.direction,
        market: positionData.market,
        startTime: Date.now(),
        positionData,
        confirmationAttempts: 0
      });
      
    } catch (error) {
      console.error('❌ Error initiating position close:', error);
      store.dispatch(updatePositionClosingState({
        walletAddress,
        marketIndex,
        state: PositionClosingState.FAILED,
        errorMessage: error instanceof Error ? error.message : 'Unknown error'
      }));
    }
  }
  
  /**
   * Register a callback for state transitions
   */
  public onStateTransition(callback: StateTransitionCallback): () => void {
    this.stateTransitionCallbacks.add(callback);
    return () => this.stateTransitionCallbacks.delete(callback);
  }
  
  /**
   * Register a callback for position count changes
   */
  public onPositionCountChange(callback: PositionCountChangeCallback): () => void {
    this.positionCountChangeCallbacks.add(callback);
    return () => this.positionCountChangeCallbacks.delete(callback);
  }
  
  /**
   * Update position count and trigger state changes if needed
   */
  public async updatePositionCount(walletAddress: string, newCount: number): Promise<void> {
    const oldCount = this.positionCounts.get(walletAddress) || 0;
    const currentState = this.getPollingState(walletAddress);
    
    console.log(`📊 Position count update for ${walletAddress.substring(0, 8)}...`, {
      oldCount,
      newCount,
      currentState,
      hasInterval: this.pollingIntervals.has(walletAddress)
    });
    
    if (oldCount !== newCount) {
      console.log(`📊 Position count changed for ${walletAddress.substring(0, 8)}...: ${oldCount} → ${newCount}`);
      
      // ✅ NEW: Handle close confirmation tracking
      if (newCount < oldCount) {
        // Position count decreased - track consecutive confirmations
        const currentConfirmations = this.closeConfirmations.get(walletAddress) || 0;
        const newConfirmations = currentConfirmations + 1;
        this.closeConfirmations.set(walletAddress, newConfirmations);
        
        console.log(`🔍 Close confirmation ${newConfirmations}/${this.requiredCloseConfirmations} for ${walletAddress.substring(0, 8)}...`);
        
        if (newConfirmations >= this.requiredCloseConfirmations) {
          // Confirmed close after multiple checks
          console.log(`✅ Position close CONFIRMED after ${newConfirmations} consecutive checks`);
          this.positionCounts.set(walletAddress, newCount);
          this.closeConfirmations.delete(walletAddress); // Reset confirmations
          
          // Proceed with normal close handling
          await this.handleConfirmedPositionCountChange(walletAddress, oldCount, newCount);
        } else {
          // Not enough confirmations yet, don't update position count
          console.log(`⏳ Waiting for more confirmations before confirming close (${newConfirmations}/${this.requiredCloseConfirmations})`);
          return; // Don't proceed with state changes yet
        }
      } else {
        // Position count stayed same or increased - reset close confirmations
        this.closeConfirmations.delete(walletAddress);
        this.positionCounts.set(walletAddress, newCount);
        await this.handleConfirmedPositionCountChange(walletAddress, oldCount, newCount);
      }
    } else {
      console.log(`📊 Position count unchanged (${newCount}) for ${walletAddress.substring(0, 8)}... - checking if polling needs to be started`);
      
      // ✅ NEW: Even if count unchanged, ensure polling is active if we have positions
      if (newCount > 0 && currentState === PollingState.IDLE) {
        console.log(`🚀 Starting monitoring for existing ${newCount} positions (was IDLE)`);
        this.startPositionMonitoring(walletAddress);
      }
    }
  }
  
  /**
   * Start order verification polling
   */
  public startOrderVerification(walletAddress: string, context: Omit<PollingContext, 'walletAddress'>): void {
    const fullContext: PollingContext = { ...context, walletAddress };
    
    // ✅ NEW: Sync order timestamp with Redux
    try {
      store.dispatch(updateOrderTimestamp({ walletAddress, timestamp: context.timestamp }));
    } catch (error) {
      console.error('Error syncing order timestamp with Redux:', error);
    }
    
    // ✅ NEW: Invalidate cache to ensure fresh data during verification
    try {
      store.dispatch(invalidatePositionsCache({ 
        walletAddress, 
        reason: 'Starting order verification - need fresh data' 
      }));
    } catch (error) {
      console.error('Error invalidating positions cache:', error);
    }
    
    this.transitionToState(walletAddress, PollingState.ORDER_VERIFICATION, fullContext);
  }
  
  /**
   * Start position close verification polling
   */
  public startCloseVerification(walletAddress: string, marketIndex: number, positionData: any): void {
    console.log(`🔍 Starting close verification for market ${marketIndex} wallet ${walletAddress.substring(0, 8)}`);
    
    const context: PollingContext = {
      walletAddress,
      triggeredBy: 'position_close',
      marketIndex,
      expectedChange: 'decrease',
      timestamp: Date.now(),
      positionClosingInfo: {
        state: PositionClosingState.PENDING,
        marketIndex,
        direction: positionData.direction,
        market: positionData.market,
        startTime: Date.now(),
        positionData,
        confirmationAttempts: 0
      }
    };
    
    this.transitionToState(walletAddress, PollingState.CLOSE_VERIFICATION, context);
  }

  public async confirmPositionClose(walletAddress: string, marketIndex: number, finalPositionData?: any): Promise<void> {
    console.log(`✅ Confirming position close for market ${marketIndex} wallet ${walletAddress.substring(0, 8)}`);
    
    try {
      // ✅ FIXED: Add safety checks to prevent proxy handler errors
      let state;
      let closingInfo;
      
      try {
        state = store.getState();
        const closingStateKey = `${walletAddress}:${marketIndex}`;
        closingInfo = state?.perpsPositions?.positionClosingStates?.[closingStateKey];
      } catch (stateError) {
        console.warn('⚠️ Could not access Redux state safely, using fallback data');
        closingInfo = null;
      }
      
      // Update Redux state to CONFIRMED with error handling
      try {
        store.dispatch(updatePositionClosingState({
          walletAddress,
          marketIndex,
          state: PositionClosingState.CONFIRMED
        }));
      } catch (dispatchError) {
        console.error('❌ Error updating position closing state:', dispatchError);
      }
      
      // ✅ ENHANCED: Show celebration modal with accurate realized PnL from fresh API data
      if (closingInfo?.positionData) {
        try {
          const successMessage = `${closingInfo.positionData.market} ${closingInfo.positionData.direction} position closed successfully!`;
          
          // ✅ NEW: Fetch fresh position data from API to get accurate entry/exit prices and PnL
          let positionDataForModal = {
            marketIndex: closingInfo.positionData.marketIndex,
            market: closingInfo.positionData.market,
            direction: closingInfo.positionData.direction,
            leverage: closingInfo.positionData.leverage,
            collateral: closingInfo.positionData.collateral,
            entryPrice: closingInfo.positionData.entryPrice,
            currentPrice: closingInfo.positionData.currentPrice,
            pnlValue: closingInfo.positionData.pnlValue,
            pnlPercentage: closingInfo.positionData.pnlPercentage,
            takeProfitPrice: closingInfo.positionData.takeProfitPrice,
            stopLossPrice: closingInfo.positionData.stopLossPrice,
            liquidationPrice: closingInfo.positionData.liquidationPrice,
            baseAssetAmount: closingInfo.positionData.baseAssetAmount,
            notionalValue: closingInfo.positionData.notionalValue,
          };

          // ✅ NEW: Fetch accurate position data from positions API
          try {
            console.log('📊 Fetching fresh position data from API for accurate PnL display...');
            const { unifiedDriftManager } = require('@/shared/services/unifiedDriftManager');
            const driftService = unifiedDriftManager.getDriftService();
            
            if (driftService) {
              const positionsApiResponse = await driftService.getUserPositionsFromApi();
              console.log('📊 Positions API response:', { 
                hasData: !!positionsApiResponse,
                isSuccess: positionsApiResponse?.success,
                recordsCount: positionsApiResponse?.records?.length || 0
              });

              if (positionsApiResponse?.success && Array.isArray(positionsApiResponse.records)) {
                // Find the most recent position record for this market
                const closedPosition = positionsApiResponse.records
                  .filter((record: any) => {
                    const recordMarket = record.symbol?.replace('-PERP', '') || record.marketSymbol;
                    const targetMarket = closingInfo.positionData.market;
                    return recordMarket === targetMarket;
                  })
                  .sort((a: any, b: any) => (b.ts || 0) - (a.ts || 0))[0]; // Most recent first

                if (closedPosition) {
                  console.log('✅ Found fresh position data:', {
                    symbol: closedPosition.symbol,
                    action: closedPosition.action,
                    entryPrice: closedPosition.takerExistingQuoteEntryAmount && closedPosition.baseAssetAmountFilled 
                      ? (closedPosition.takerExistingQuoteEntryAmount / closedPosition.baseAssetAmountFilled) : null,
                    exitPrice: closedPosition.quoteAssetAmountFilled && closedPosition.baseAssetAmountFilled 
                      ? (closedPosition.quoteAssetAmountFilled / closedPosition.baseAssetAmountFilled) : null,
                    pnl: closedPosition.pnl
                  });

                  // Extract accurate prices from API data
                  const baseAmount = parseFloat(closedPosition.baseAssetAmountFilled) || 0;
                  const entryQuoteAmount = parseFloat(closedPosition.takerExistingQuoteEntryAmount) || 0;
                  const exitQuoteAmount = parseFloat(closedPosition.quoteAssetAmountFilled) || 0;
                  
                  // Calculate entry and exit prices
                  const accurateEntryPrice = baseAmount > 0 && entryQuoteAmount > 0 
                    ? entryQuoteAmount / baseAmount 
                    : positionDataForModal.entryPrice;
                  
                  const accurateExitPrice = baseAmount > 0 && exitQuoteAmount > 0 
                    ? exitQuoteAmount / baseAmount 
                    : positionDataForModal.currentPrice;
                  
                  // Get PnL from API (more accurate than calculated)
                  const accuratePnL = parseFloat(closedPosition.pnl) || positionDataForModal.pnlValue;
                  
                  // Calculate leverage from API data (notional / collateral)
                  const notional = Math.abs(exitQuoteAmount || entryQuoteAmount);
                  const leverage = notional > 0 && positionDataForModal.collateral > 0 
                    ? notional / positionDataForModal.collateral 
                    : positionDataForModal.leverage;

                  // Update modal data with fresh API values
                  positionDataForModal = {
                    ...positionDataForModal,
                    entryPrice: accurateEntryPrice,
                    currentPrice: accurateExitPrice, // This is now the exit price
                    pnlValue: accuratePnL,
                    leverage: leverage,
                    // Keep other fields as they were
                  };

                  console.log('✅ Updated position data for modal with API values:', {
                    entryPrice: accurateEntryPrice,
                    exitPrice: accurateExitPrice,
                    pnl: accuratePnL,
                    leverage: leverage
                  });
                } else {
                  console.log('⚠️ No matching position found in API response, using pre-close data');
                }
              } else {
                console.log('⚠️ Invalid API response format, using pre-close data');
              }
            } else {
              console.log('⚠️ Drift service not available, using pre-close data');
            }
          } catch (apiError) {
            console.warn('⚠️ Error fetching fresh position data from API (using fallback):', apiError);
            // Continue with pre-close data as fallback
          }
          
          store.dispatch(showPnLModal({
            walletAddress,
            positionData: positionDataForModal,
            successMessage,
            sourceComponent: 'PositionPollingManager',
            // ✅ NEW: This is a celebration modal with confirmed/realized PnL
            displayMode: 'celebration',
            isRealizedPnL: true,
            delayMs: 0 // Show immediately since this is the confirmed close
          }));
          
          console.log('🎉 Enhanced celebration modal shown after confirmed position close:', {
            market: closingInfo.positionData.market,
            direction: closingInfo.positionData.direction,
            realizedPnL: closingInfo.positionData.pnlValue,
            displayMode: 'celebration',
            isRealizedPnL: true,
            sourceComponent: 'PositionPollingManager'
          });
        } catch (modalError) {
          console.error('❌ Error showing PnL modal:', modalError);
        }
      }

      // ✅ NEW: Store closed position data in backend
      if (closingInfo?.positionData) {
        try {
          console.log('📤 Storing closed position data in backend...');
          
          // Get current market price for close price (fallback to currentPrice if not available)
          const closePrice = finalPositionData?.currentPrice || closingInfo.positionData.currentPrice;
          
          fetch(`${SERVER_URL}/api/perps/position-closed`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              walletAddress: walletAddress, // User's main wallet address (primary identifier)
              marketIndex: closingInfo.positionData.marketIndex,
              marketSymbol: closingInfo.positionData.market,
              direction: closingInfo.positionData.direction,
              entryPrice: closingInfo.positionData.entryPrice,
              closePrice: closePrice,
              size: Math.abs(closingInfo.positionData.baseAssetAmount),
              leverage: closingInfo.positionData.leverage,
              realizedPnl: closingInfo.positionData.pnlValue,
              openedAt: new Date(Date.now() - (24 * 60 * 60 * 1000)).toISOString(), // Fallback: 24h ago
              closedAt: new Date().toISOString(),
              closeTransactionSignature: null // Will be populated if available
            })
          }).then(response => {
            if (response.ok) {
              console.log('✅ Position history stored in backend successfully');
            } else {
              console.warn('⚠️ Failed to store position history in backend:', response.status);
            }
          }).catch(error => {
            console.warn('⚠️ Error storing position history in backend:', error);
          });
        } catch (backendError) {
          console.warn('⚠️ Error preparing position data for backend:', backendError);
        }
      }
      
      // ✅ FIXED: Cleanup with better timing and error handling
      setTimeout(() => {
        try {
          store.dispatch(confirmPositionClose({ 
            walletAddress, 
            marketIndex, 
            showCelebrationModal: false // ✅ FIX: Don't trigger another modal during cleanup
          }));
          console.log('🧹 Position closing state cleaned up');
        } catch (cleanupError) {
          console.error('❌ Error during cleanup:', cleanupError);
        }
      }, 2000); // Reduced delay for faster cleanup
      
      // ✅ FIXED: Transition polling state with safety checks
      try {
        const currentPositionCount = this.positionCounts.get(walletAddress) || 0;
        if (currentPositionCount > 0) {
          this.transitionToState(walletAddress, PollingState.POSITION_MONITORING);
        } else {
          console.log(`🛑 No positions remaining after close, transitioning to IDLE`);
          this.transitionToState(walletAddress, PollingState.IDLE);
        }
      } catch (transitionError) {
        console.error('❌ Error transitioning polling state:', transitionError);
      }
      
      // ✅ FIXED: Notify callbacks with error handling
      try {
        this.notifyPositionClosingCallbacks({
          state: PositionClosingState.CONFIRMED,
          marketIndex,
          direction: finalPositionData?.direction || 'LONG',
          market: finalPositionData?.market || '',
          startTime: Date.now(),
          positionData: finalPositionData || {},
          confirmationAttempts: 0
        });
      } catch (callbackError) {
        console.error('❌ Error in position closing callbacks:', callbackError);
      }
      
    } catch (error) {
      console.error('❌ Error confirming position close:', error);
      try {
        store.dispatch(updatePositionClosingState({
          walletAddress,
          marketIndex,
          state: PositionClosingState.FAILED,
          errorMessage: error instanceof Error ? error.message : 'Confirmation failed'
        }));
      } catch (failStateError) {
        console.error('❌ Error setting failed state:', failStateError);
      }
    }
  }

  // ✅ NEW: Callback management for position closing
  public addPositionClosingCallback(callback: PositionClosingCallback): void {
    this.positionClosingCallbacks.add(callback);
  }

  public removePositionClosingCallback(callback: PositionClosingCallback): void {
    this.positionClosingCallbacks.delete(callback);
  }

  private notifyPositionClosingCallbacks(closingInfo: PositionClosingInfo): void {
    this.positionClosingCallbacks.forEach(callback => {
      try {
        callback(closingInfo);
      } catch (error) {
        console.error('Error in position closing callback:', error);
      }
    });
  }
  
  /**
   * Manually trigger position monitoring (for active positions)
   */
  public startPositionMonitoring(walletAddress: string): void {
    const context: PollingContext = {
      walletAddress,
      triggeredBy: 'background_sync',
      timestamp: Date.now()
    };
    
    this.transitionToState(walletAddress, PollingState.POSITION_MONITORING, context);
  }
  
  /**
   * Stop all polling for a wallet (e.g., when wallet disconnects)
   */
  public stopPolling(walletAddress: string): void {
    this.clearPollingInterval(walletAddress);
    this.pollingStates.delete(walletAddress);
    this.positionCounts.delete(walletAddress);
    
    // ✅ NEW: Clear close confirmation tracking
    this.closeConfirmations.delete(walletAddress);
    
    // ✅ NEW: Sync with Redux state
    try {
      store.dispatch(updatePollingState({ walletAddress, state: PollingState.IDLE }));
      store.dispatch(updatePositionCount({ walletAddress, count: 0 }));
    } catch (error) {
      console.error('Error syncing polling stop with Redux:', error);
    }
    
    console.log(`🛑 Stopped all polling for wallet: ${walletAddress}`);
  }
  
  /**
   * Stop all polling for all wallets
   */
  public stopAllPolling(): void {
    const walletAddresses = Array.from(this.pollingStates.keys());
    for (const walletAddress of walletAddresses) {
      this.stopPolling(walletAddress);
    }
    
    // ✅ NEW: Clear all confirmation tracking
    this.closeConfirmations.clear();
    
    console.log('🛑 Stopped all polling for all wallets');
  }
  
  /**
   * Get current polling state for a wallet
   */
  public getPollingState(walletAddress: string): PollingState {
    return this.pollingStates.get(walletAddress)?.state || PollingState.IDLE;
  }
  
  /**
   * Get detailed polling info for a wallet
   */
  public getPollingInfo(walletAddress: string): PollingStateInfo | null {
    return this.pollingStates.get(walletAddress) || null;
  }

  /**
   * Check if an active polling interval exists for a wallet
   */
  public hasActiveInterval(walletAddress: string): boolean {
    return this.pollingIntervals.has(walletAddress);
  }
  
  /**
   * Force a manual poll for a wallet
   */
  public async forcePoll(walletAddress: string): Promise<void> {
    if (this.pollingCallback) {
      console.log(`🔄 Manual poll triggered for ${walletAddress.substring(0, 8)}...`);
      await this.pollingCallback(walletAddress, true);
    }
  }

  /**
   * ✅ NEW: Check if polling is active for a wallet and force start if needed
   */
  public ensurePollingActive(walletAddress: string, positionCount: number): void {
    // ✅ FIX: Check if polling callback is registered before trying to start polling
    if (!this.pollingCallback) {
      console.warn(`⚠️ Polling callback not registered yet, skipping polling start for ${walletAddress.substring(0, 8)}... (${positionCount} positions)`);
      return;
    }
    
    const currentState = this.getPollingState(walletAddress);
    const hasActiveInterval = this.pollingIntervals.has(walletAddress);
    const currentPositionCount = this.positionCounts.get(walletAddress) || 0;
    
    console.log(`🔍 Polling status check for ${walletAddress.substring(0, 8)}...`, {
      currentState,
      hasActiveInterval,
      positionCount,
      currentPositionCount,
      intervalCount: this.pollingIntervals.size
    });
    
    // ✅ CRITICAL FIX: Always update position count first to ensure consistency
    if (currentPositionCount !== positionCount) {
      console.log(`📊 Updating position count in polling manager: ${currentPositionCount} → ${positionCount}`);
      this.positionCounts.set(walletAddress, positionCount);
    }
    
    if (positionCount > 0 && currentState === PollingState.IDLE) {
      console.log(`🚀 Forcing position monitoring start for ${walletAddress.substring(0, 8)}... (${positionCount} positions)`);
      this.startPositionMonitoring(walletAddress);
    } else if (positionCount > 0 && currentState === PollingState.POSITION_MONITORING && !hasActiveInterval) {
      console.log(`🔧 Restarting broken polling interval for ${walletAddress.substring(0, 8)}... in ${currentState} state`);
      this.startPositionMonitoring(walletAddress);
    } else if (positionCount === 0 && currentState !== PollingState.IDLE) {
      console.log(`🛑 No positions found, stopping polling for ${walletAddress.substring(0, 8)}...`);
      this.stopPolling(walletAddress);
    }
  }

  /**
   * Get comprehensive status for debugging and UI
   */
  public getComprehensiveStatus(): {
    activeWallets: number;
    totalPollingStates: Record<string, PollingState>;
    positionCounts: Record<string, number>;
    hasActivePolling: boolean;
  } {
    const activeWallets = this.pollingStates.size;
    const totalPollingStates: Record<string, PollingState> = {};
    const positionCounts: Record<string, number> = {};
    
    for (const [walletAddress, stateInfo] of this.pollingStates) {
      totalPollingStates[walletAddress] = stateInfo.state;
    }
    
    for (const [walletAddress, count] of this.positionCounts) {
      positionCounts[walletAddress] = count;
    }
    
    const hasActivePolling = Array.from(this.pollingStates.values()).some(
      info => info.state !== PollingState.IDLE
    );
    
    return {
      activeWallets,
      totalPollingStates,
      positionCounts,
      hasActivePolling
    };
  }
  
  /**
   * Handle state transitions based on position count changes
   */
  private async handlePositionCountChange(walletAddress: string, oldCount: number, newCount: number): Promise<void> {
    const currentState = this.getPollingState(walletAddress);
    
    // Handle position count increase (order filled)
    if (newCount > oldCount && currentState === PollingState.ORDER_VERIFICATION) {
      console.log(`✅ Order filled detected: ${oldCount} → ${newCount} positions`);
      
      // ✅ NEW: Trigger balance refresh when order fills to update available collateral
      try {
        console.log('💰 Order filled - triggering balance refresh to update available collateral');
        store.dispatch(refreshPerpBalance(walletAddress));
      } catch (error) {
        console.warn('⚠️ Failed to trigger balance refresh after order fill (non-critical):', error);
      }
      
      if (newCount > 0) {
        // Switch to position monitoring
        const context: PollingContext = {
          walletAddress,
          triggeredBy: 'background_sync',
          timestamp: Date.now()
        };
        this.transitionToState(walletAddress, PollingState.POSITION_MONITORING, context);
      } else {
        // No positions, go idle
        this.transitionToState(walletAddress, PollingState.IDLE);
      }
    }
    
    // Handle position count decrease (position closed)
    else if (newCount < oldCount && currentState === PollingState.CLOSE_VERIFICATION) {
      console.log(`✅ Position close detected: ${oldCount} → ${newCount} positions`);
      
      // ✅ NEW: Trigger position close confirmation for all closing positions
      const state = store.getState();
      const closingStates = Object.entries(state.perpsPositions.positionClosingStates)
        .filter(([key]) => key.startsWith(`${walletAddress}:`))
        .filter(([, closingInfo]) => closingInfo.state === PositionClosingState.PENDING);
      
      // Handle async confirmPositionClose calls
      for (const [key, closingInfo] of closingStates) {
        console.log(`🎉 Confirming position close for market ${closingInfo.marketIndex}`);
        try {
          await this.confirmPositionClose(walletAddress, closingInfo.marketIndex, closingInfo.positionData);
        } catch (error) {
          console.error(`❌ Error confirming position close for market ${closingInfo.marketIndex}:`, error);
        }
      }
      
      // ✅ NEW: Trigger balance refresh when position closes to update available collateral
      try {
        console.log('💰 Position closed - triggering balance refresh to update available collateral');
        store.dispatch(refreshPerpBalance(walletAddress));
      } catch (error) {
        console.warn('⚠️ Failed to trigger balance refresh after position close (non-critical):', error);
      }
      
      // ✅ FIX: Force immediate additional verification to ensure position is really gone
      console.log('🚀 Triggering immediate verification after position close detection');
      if (this.pollingCallback) {
        this.pollingCallback(walletAddress, true).catch(error => {
          console.warn('Failed immediate verification after close detection:', error);
        });
      }
      
      if (newCount > 0) {
        // Still have positions, continue monitoring
        const context: PollingContext = {
          walletAddress,
          triggeredBy: 'background_sync',
          timestamp: Date.now()
        };
        this.transitionToState(walletAddress, PollingState.POSITION_MONITORING, context);
      } else {
        // No positions left, go idle
        console.log(`🛑 Position close verified - no positions remaining for ${walletAddress}, stopping polling and going IDLE`);
        this.transitionToState(walletAddress, PollingState.IDLE);
      }
    }
    
    // Handle general position state changes
    else if (currentState === PollingState.IDLE && newCount > 0) {
      // Positions appeared while idle, start monitoring
      console.log(`🚀 Detected ${newCount} positions while IDLE - starting position monitoring`);
      const context: PollingContext = {
        walletAddress,
        triggeredBy: 'background_sync',
        timestamp: Date.now()
      };
      this.transitionToState(walletAddress, PollingState.POSITION_MONITORING, context);
    }
    
    else if (currentState === PollingState.POSITION_MONITORING && newCount === 0) {
      // All positions gone, go idle
      console.log(`🛑 All positions closed for ${walletAddress}, stopping polling and going IDLE`);
      this.transitionToState(walletAddress, PollingState.IDLE);
    }
  }

  /**
   * Handle confirmed position count changes (after validation)
   */
  private async handleConfirmedPositionCountChange(walletAddress: string, oldCount: number, newCount: number): Promise<void> {
    // ✅ NEW: Sync with Redux state
    try {
      store.dispatch(updatePositionCount({ walletAddress, count: newCount }));
    } catch (error) {
      console.error('Error syncing position count with Redux:', error);
    }
    
    // Notify position count change callbacks
    this.positionCountChangeCallbacks.forEach(callback => {
      try {
        callback(walletAddress, oldCount, newCount);
      } catch (error) {
        console.error('Error in position count change callback:', error);
      }
    });
    
    // Handle state transitions based on count changes
    await this.handlePositionCountChange(walletAddress, oldCount, newCount);
  }
  
  /**
   * Core state transition logic
   */
  private transitionToState(
    walletAddress: string, 
    newState: PollingState, 
    context?: PollingContext
  ): void {
    const currentInfo = this.pollingStates.get(walletAddress);
    const currentState = currentInfo?.state || PollingState.IDLE;
    
    if (currentState === newState) {
      console.log(`⚡ Already in state ${newState} for ${walletAddress}`);
      return;
    }
    
    console.log(`🔄 State transition for ${walletAddress.substring(0, 8)}...: ${currentState} → ${newState}`);
    
    // Clear existing polling
    this.clearPollingInterval(walletAddress);
    
    // Create new state info
    const stateInfo: PollingStateInfo = {
      state: newState,
      interval: this.getIntervalForState(newState),
      startTime: Date.now(),
      lastPollTime: 0,
      attempts: 0,
      context
    };
    
    this.pollingStates.set(walletAddress, stateInfo);
    
    // ✅ NEW: Sync polling state with Redux
    try {
      store.dispatch(updatePollingState({ walletAddress, state: newState }));
    } catch (error) {
      console.error('Error syncing polling state with Redux:', error);
    }
    
    // Start new polling if needed
    if (newState !== PollingState.IDLE) {
      this.startPollingInterval(walletAddress, stateInfo);
    } else {
      console.log(`⏸️ Entered IDLE state for ${walletAddress} - polling stopped, no active intervals`);
    }
    
    // Notify state transition callbacks
    const transition: StateTransition = {
      from: currentState,
      to: newState,
      context: context || {
        walletAddress,
        triggeredBy: 'background_sync',
        timestamp: Date.now()
      },
      reason: `Position count: ${this.positionCounts.get(walletAddress) || 0}`
    };
    
    this.stateTransitionCallbacks.forEach(callback => {
      try {
        callback(transition);
      } catch (error) {
        console.error('Error in state transition callback:', error);
      }
    });
  }
  
  /**
   * Get polling interval for a given state
   */
  private getIntervalForState(state: PollingState): number {
    switch (state) {
      case PollingState.IDLE:
        return this.config.idleInterval;
      case PollingState.ORDER_VERIFICATION:
      case PollingState.CLOSE_VERIFICATION:
        return this.config.verificationInterval;
      case PollingState.POSITION_MONITORING:
        return this.config.monitoringInterval;
      default:
        return this.config.monitoringInterval;
    }
  }
  
  /**
   * Start polling interval for a wallet
   */
  private startPollingInterval(walletAddress: string, stateInfo: PollingStateInfo): void {
    if (!this.pollingCallback) {
      console.error('No polling callback registered');
      return;
    }
    
    // ✅ DEBUG: Add timing check to ensure 5-second intervals
    let lastCallTime = 0;
    
    const pollFunction = async () => {
      try {
        const currentTime = Date.now();
        const timeSinceLastCall = lastCallTime ? currentTime - lastCallTime : 0;
        
        stateInfo.attempts++;
        stateInfo.lastPollTime = currentTime;
        lastCallTime = currentTime;
        
        console.log(`🔄 Polling ${walletAddress.substring(0, 8)}... in ${stateInfo.state} state (attempt ${stateInfo.attempts}) - interval: ${stateInfo.interval}ms - time since last: ${timeSinceLastCall}ms`);
        
        // ✅ SAFETY: Only proceed if enough time has passed for POSITION_MONITORING
        if (stateInfo.state === PollingState.POSITION_MONITORING && timeSinceLastCall > 0 && timeSinceLastCall < 4000) {
          console.warn(`⚠️ Polling too fast! Expected ${stateInfo.interval}ms but got ${timeSinceLastCall}ms - skipping this call`);
          return;
        }
        
        if (this.pollingCallback) {
          // ✅ FIXED: Force refresh during all active polling states to get real-time data
          const shouldForceRefresh = stateInfo.state === PollingState.ORDER_VERIFICATION || 
                                   stateInfo.state === PollingState.CLOSE_VERIFICATION ||
                                   stateInfo.state === PollingState.POSITION_MONITORING;
          
          await this.pollingCallback(walletAddress, shouldForceRefresh);
        } else {
          console.error('No polling callback available during polling interval');
          return;
        }
        
        // Check for verification timeout
        if ((stateInfo.state === PollingState.ORDER_VERIFICATION || 
             stateInfo.state === PollingState.CLOSE_VERIFICATION) &&
            (Date.now() - stateInfo.startTime) > this.config.verificationTimeoutMs) {
          
          console.warn(`⏰ Verification timeout for ${walletAddress}, switching to monitoring`);
          
          const positionCount = this.positionCounts.get(walletAddress) || 0;
          if (positionCount > 0) {
            this.startPositionMonitoring(walletAddress);
          } else {
            this.transitionToState(walletAddress, PollingState.IDLE);
          }
        }
        
      } catch (error) {
        console.error(`Error in polling for ${walletAddress}:`, error);
      }
    };
    
    // ✅ SAFETY: Ensure no existing interval is running
    if (this.pollingIntervals.has(walletAddress)) {
      console.warn(`⚠️ Clearing existing polling interval for ${walletAddress.substring(0, 8)}... before starting new one`);
      this.clearPollingInterval(walletAddress);
    }
    
    // Start interval
    const interval = setInterval(pollFunction, stateInfo.interval);
    this.pollingIntervals.set(walletAddress, interval);
    
    console.log(`⏰ Started ${stateInfo.state} polling for ${walletAddress.substring(0, 8)}... every ${stateInfo.interval}ms (${stateInfo.interval/1000}s) - Active intervals: ${this.pollingIntervals.size}`);
    
    // ✅ FIXED: Only run immediate poll for verification states, not monitoring
    if (stateInfo.state === PollingState.ORDER_VERIFICATION || stateInfo.state === PollingState.CLOSE_VERIFICATION) {
      setTimeout(() => {
        console.log(`🚀 Triggering immediate first poll for ${walletAddress.substring(0, 8)}... in ${stateInfo.state} state`);
        pollFunction().catch(error => {
          console.error(`❌ Error in immediate first poll:`, error);
        });
      }, 100);
    } else {
      console.log(`⏸️ ${stateInfo.state} state - waiting for natural interval to start polling`);
    }
  }
  
  /**
   * Clear polling interval for a wallet
   */
  private clearPollingInterval(walletAddress: string): void {
    const interval = this.pollingIntervals.get(walletAddress);
    if (interval) {
      clearInterval(interval);
      this.pollingIntervals.delete(walletAddress);
      console.log(`🛑 Cleared polling interval for ${walletAddress}`);
    }
  }
}

// Export singleton instance
export const positionPollingManager = PositionPollingManager.getInstance();

// ✅ DEBUG: Global debug helper (only in development)
if (typeof __DEV__ !== 'undefined' && __DEV__) {
  try {
    (global as any).debugPollingManager = () => {
      const status = positionPollingManager.getComprehensiveStatus();
      console.log('🔍 Position Polling Manager Debug Status:', {
        ...status,
        timestamp: new Date().toISOString()
      });
      
      // List all wallet states
      Object.entries(status.totalPollingStates).forEach(([wallet, state]) => {
        const info = positionPollingManager.getPollingInfo(wallet);
        console.log(`📱 Wallet ${wallet.slice(0, 8)}... State: ${state}`, info);
      });
      
      return status;
    };

    // ✅ NEW: Debug helper to force start polling
    (global as any).forceStartPolling = (walletAddress: string) => {
      const store = require('@/shared/state/store').store;
      const state = store.getState();
      const positions = state.perpsPositions?.positions?.[walletAddress] || [];
      
      console.log(`🚀 Forcing polling start for ${walletAddress.substring(0, 8)}... with ${positions.length} positions`);
      
      if (positions.length > 0) {
        positionPollingManager.ensurePollingActive(walletAddress, positions.length);
      } else {
        console.log('⚠️ No positions found, cannot start polling');
      }
    };

    // ✅ NEW: Quick status check helper
    (global as any).checkPollingStatus = (walletAddress?: string) => {
      const status = positionPollingManager.getComprehensiveStatus();
      console.log('🔍 Quick Polling Status:', {
        activeWallets: status.activeWallets,
        hasActivePolling: status.hasActivePolling,
        states: status.totalPollingStates,
        positionCounts: status.positionCounts
      });

      if (walletAddress) {
        const info = positionPollingManager.getPollingInfo(walletAddress);
        const hasInterval = positionPollingManager.hasActiveInterval(walletAddress);
        console.log(`📱 Wallet ${walletAddress.substring(0, 8)}... specific status:`, {
          info,
          hasInterval,
          currentState: positionPollingManager.getPollingState(walletAddress)
        });
      }
    };
  } catch (error) {
    console.warn('Could not set up debug helper:', error);
  }
} 