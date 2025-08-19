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
  cleanupStaleClosingStates,
  showPnLModal
} from '@/shared/state/perpsPositions/reducer';
import { refreshPerpBalance } from '@/shared/state/portfolio/reducer';
import { SERVER_URL } from '@env';
import { pollingLogger } from '@/shared/utils/logger';

/**
 * Centralized Position Polling Manager with Enhanced Closing State Machine
 * 
 * ✅ HYBRID SDK + API APPROACH:
 * - PRIMARY: SDK polling detects position count changes (open/close detection)
 * - ENHANCEMENT: API data fetched for accurate PnL calculation in modals
 * - BENEFIT: Reliable close detection + precise PnL display for PnLSummaryModal
 * 
 * Manages intelligent position polling with the following behavior:
 * - IDLE: No positions, no polling
 * - ORDER_VERIFICATION: 1s polling after order placed until position count increases
 * - POSITION_MONITORING: 10s polling when active positions exist
 * - CLOSE_VERIFICATION: 1s polling after close order until position count decreases
 * 
 * ✅ POSITION CLOSING FLOW (Multiple Position Support):
 * 1. Close button clicked → INITIATING state
 * 2. API call succeeds → PENDING state, start close verification
 * 3. SDK polling detects position count decrease → confirmPositionClose()
 * 4. API data fetched for accurate PnL → PnLSummaryModal shown
 * 5. State cleaned up → CONFIRMED
 * 
 * Each position close gets its own modal, even with multiple simultaneous closes.
 */
export class PositionPollingManager {
  private static instance: PositionPollingManager;
  
  // Configuration
  private config: PollingConfig = {
    idleInterval: 0, // No polling when idle
    verificationInterval: 1000, // ✅ POSITION CLOSE FIX: Fast 1s polling for close verification  
    monitoringInterval: 8000, // ✅ POSITION CLOSE FIX: 8s polling for position monitoring - faster close detection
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

  // ✅ NEW: Enhanced TPSL execution detection - track position sizes for each market
  private positionSizes: Map<string, Map<number, number>> = new Map(); // walletAddress -> marketIndex -> baseAssetAmount
  private tpslExecutionDetector: Map<string, Set<number>> = new Map(); // walletAddress -> Set<marketIndex> with pending TPSL cleanup
  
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
      
      // ✅ POSITION CLOSE FIX: Trigger rapid polling sequence to detect close faster
      const rapidPollSequence = [100, 200, 300, 500]; // Poll at 1s, 2s, 3s, 5s intervals
      rapidPollSequence.forEach((delay, index) => {
        setTimeout(async () => {
          console.log(`🚀 Rapid poll ${index + 1}/${rapidPollSequence.length} for position close detection (${delay}ms)`);
          try {
            await this.forcePoll(walletAddress);
          } catch (error) {
            console.error(`❌ Error in rapid poll ${index + 1}:`, error);
          }
        }, delay);
      });
      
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
   * ✅ NEW: Update position data and detect TPSL execution via position size changes
   * Enhanced to detect both position closes AND partial position size changes (TPSL execution)
   * @param walletAddress - Wallet address
   * @param newCount - New position count  
   * @param positionData - Array of position data with market indices and sizes
   */
  public async updatePositionData(
    walletAddress: string, 
    newCount: number, 
    positionData: Array<{marketIndex: number, baseAssetAmount: number}> = []
  ): Promise<void> {
    const oldCount = this.positionCounts.get(walletAddress) || 0;
    const currentState = this.getPollingState(walletAddress);
    
    // ✅ NEW: Get previous position sizes for comparison
    const previousSizes = this.positionSizes.get(walletAddress) || new Map();
    const currentSizes = new Map<number, number>();
    
    // Build current position size map
    positionData.forEach(pos => {
      currentSizes.set(pos.marketIndex, Math.abs(pos.baseAssetAmount));
    });

    // ✅ DEBUG: Log position size changes for TPSL detection analysis
    if (previousSizes.size > 0) {
      console.log(`🔍 TPSL Detection Analysis for ${walletAddress.substring(0, 8)}...`, {
        previousMarketsCount: previousSizes.size,
        currentMarketsCount: currentSizes.size,
        previousSizes: Array.from(previousSizes.entries()).map(([k, v]) => `${k}:${v.toFixed(6)}`),
        currentSizes: Array.from(currentSizes.entries()).map(([k, v]) => `${k}:${v.toFixed(6)}`),
        source: 'position-size-tracking'
      });
    }
    
    console.log(`📊 Enhanced position data update for ${walletAddress.substring(0, 8)}...`, {
      oldCount,
      newCount,
      currentState,
      previousMarketsCount: previousSizes.size,
      currentMarketsCount: currentSizes.size,
      hasInterval: this.pollingIntervals.has(walletAddress),
      source: 'sdk-polling-enhanced'
    });

    // ✅ NEW: Detect TPSL execution via position size changes (same market, different size)
    const tpslExecutions = this.detectTPSLExecution(walletAddress, previousSizes, currentSizes);
    
    if (tpslExecutions.length > 0) {
      console.log(`🎯 TPSL EXECUTION DETECTED for ${walletAddress.substring(0, 8)}...!`, {
        executedMarkets: tpslExecutions.map(t => ({
          market: t.marketIndex,
          previousSize: t.previousSize,
          currentSize: t.currentSize,
          executionType: t.executionType,
          reason: t.reason
        })),
        source: 'position-size-analysis',
        positionCountChange: `${oldCount} → ${newCount}`
      });

      // Handle each TPSL execution
      for (const execution of tpslExecutions) {
        await this.handleTPSLExecution(walletAddress, execution);
      }
    } else if (previousSizes.size > 0 && newCount === 0) {
      // ✅ FALLBACK: If position count went to 0 but no TPSL execution was detected,
      // there might still be orphaned TPSL orders that need cleanup
      console.log(`🧹 Position closed but no TPSL execution detected - checking for orphaned orders`, {
        walletAddress: walletAddress.substring(0, 8) + '...',
        previousMarkets: Array.from(previousSizes.keys()),
        source: 'fallback-cleanup'
      });
      
      // Check each previously active market for orphaned TPSL orders
      for (const [marketIndex] of previousSizes) {
        await this.handleTPSLExecution(walletAddress, {
          marketIndex,
          previousSize: previousSizes.get(marketIndex) || 0,
          currentSize: 0,
          executionType: 'unknown',
          reason: 'Fallback cleanup - position closed without detected TPSL execution'
        });
      }
    }

    // Update stored position sizes
    this.positionSizes.set(walletAddress, currentSizes);
    
    // Continue with existing position count logic
    await this.updatePositionCount(walletAddress, newCount);
  }

  /**
   * Update position count and trigger state changes if needed  
   * ✅ SDK-BASED: This is the primary mechanism for detecting position closes via SDK polling
   */
  public async updatePositionCount(walletAddress: string, newCount: number): Promise<void> {
    const oldCount = this.positionCounts.get(walletAddress) || 0;
    const currentState = this.getPollingState(walletAddress);
    
    console.log(`📊 SDK Position count update for ${walletAddress.substring(0, 8)}...`, {
      oldCount,
      newCount,
      currentState,
      hasInterval: this.pollingIntervals.has(walletAddress),
      source: 'sdk-polling'
    });
    
    if (oldCount !== newCount) {
      console.log(`📊 SDK Position count changed for ${walletAddress.substring(0, 8)}...: ${oldCount} → ${newCount}`);
      
      // ✅ SIMPLIFIED: More reliable close confirmation for SDK polling
      if (newCount < oldCount) {
        console.log(`✅ SDK Position close detected: ${oldCount} → ${newCount} positions`);
        
        // ✅ IMMEDIATE CONFIRMATION: Trust SDK polling data and confirm immediately
        // This ensures PnL modals show for all position closes, including multiple positions
        this.positionCounts.set(walletAddress, newCount);
        this.closeConfirmations.delete(walletAddress); // Clear any pending confirmations
        
        console.log(`✅ SDK Position close CONFIRMED immediately - ${oldCount}→${newCount} positions`);
        await this.handleConfirmedPositionCountChange(walletAddress, oldCount, newCount);
        
      } else {
        // Position count stayed same or increased - reset close confirmations
        this.closeConfirmations.delete(walletAddress);
        this.positionCounts.set(walletAddress, newCount);
        await this.handleConfirmedPositionCountChange(walletAddress, oldCount, newCount);
      }
    } else {
      console.log(`📊 SDK Position count unchanged (${newCount}) for ${walletAddress.substring(0, 8)}... - checking if polling needs to be started`);
      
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
    
    const currentState = this.getPollingState(walletAddress);
    const currentPositionCount = this.positionCounts.get(walletAddress) || 0;
    
    console.log(`📊 Close verification context:`, {
      currentState,
      currentPositionCount,
      marketIndex,
      hasPendingClose: !!store.getState().perpsPositions.positionClosingStates[`${walletAddress}:${marketIndex}`]
    });
    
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
    
    // ✅ POSITION CLOSE FIX: Always transition to CLOSE_VERIFICATION for faster polling
    // This ensures both single and multiple positions get rapid close verification
    console.log(`🔄 Transitioning to CLOSE_VERIFICATION for faster position close detection (${currentPositionCount} positions)`);
    this.transitionToState(walletAddress, PollingState.CLOSE_VERIFICATION, context);
  }

  /**
   * ✅ HYBRID APPROACH: Confirm position close detected by SDK polling + enhance with API data
   * 
   * Flow:
   * 1. SDK polling detects position count decrease (primary detection mechanism)
   * 2. This method is called to confirm the close and show PnL modal
   * 3. API data is fetched to enhance PnL accuracy for the modal display
   * 4. PnLSummaryModal is shown with the most accurate data available
   */
  public async confirmPositionClose(walletAddress: string, marketIndex: number, finalPositionData?: any): Promise<void> {
    console.log(`✅ SDK+API Confirming position close for market ${marketIndex} wallet ${walletAddress.substring(0, 8)}`, {
      source: 'sdk-detection-api-enhancement',
      hasApiDataFallback: !!finalPositionData
    });
    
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
          
          // ✅ HYBRID: Start with SDK data, then enhance with API data for accurate PnL display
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
            baseAssetAmountPrecise: String(closingInfo.positionData.baseAssetAmount),
          };

          // ✅ API ENHANCEMENT: Fetch accurate position data from API for PnLSummaryModal display
          try {
            console.log('📊 Fetching fresh position data from API for accurate PnL display...');
            const { unifiedDriftManager } = require('@/shared/services/unifiedDriftManager');
            const driftService = unifiedDriftManager.getDriftService();
            
            if (driftService) {
              const targetMarket = closingInfo.positionData.market;
              let positionsApiResponse = null;
              let closedPosition = null;
              let successfulAttempt = 0;
              const maxRetries = 3;
              const retryDelays = [500, 500]; // Quick delays: 500ms, 1000ms
              
              // Quick retry loop with short delays
              for (let attempt = 1; attempt <= maxRetries; attempt++) {
                console.log(`📊 Attempt ${attempt}/${maxRetries}: Fetching position data for ${targetMarket}...`);
                
                try {
                  positionsApiResponse = await driftService.getUserPositionsFromApi();
                  console.log(`📊 API Response attempt ${attempt}:`, { 
                    hasData: !!positionsApiResponse,
                    isSuccess: positionsApiResponse?.success,
                    recordsCount: positionsApiResponse?.records?.length || 0
                  });

                  if (positionsApiResponse?.success && Array.isArray(positionsApiResponse.records)) {
                    // Find the most recent position record for this market
                    closedPosition = positionsApiResponse.records
                      .filter((record: any) => {
                        const recordMarket = record.symbol?.replace('-PERP', '') || record.marketSymbol;
                        return recordMarket === targetMarket;
                      })
                      .sort((a: any, b: any) => (b.ts || 0) - (a.ts || 0))[0]; // Most recent first

                    if (closedPosition) {
                      console.log(`✅ Found position data on attempt ${attempt}!`);
                      successfulAttempt = attempt;
                      break; // Success - exit retry loop
                    } else {
                      console.log(`⚠️ Attempt ${attempt}: No matching position found, retrying...`);
                    }
                  } else {
                    console.log(`⚠️ Attempt ${attempt}: Invalid API response, retrying...`);
                  }
                } catch (apiError) {
                  console.warn(`⚠️ Attempt ${attempt}: API error:`, apiError);
                }
                
                // Quick delay before next attempt (only if not the last attempt)
                if (attempt < maxRetries && !closedPosition) {
                  const delay = retryDelays[attempt - 1] || 1000;
                  console.log(`⏳ Quick retry in ${delay}ms...`);
                  await new Promise(resolve => setTimeout(resolve, delay));
                }
              }

              // Process the result if we found position data
              if (closedPosition) {
                // ✅ Log fresh position data with calculation inputs
                console.log('✅ Found fresh position data for calculation:', {
                  symbol: closedPosition.symbol,
                  action: closedPosition.action,
                  takerOrderDirection: closedPosition.takerOrderDirection,
                  baseAssetAmountFilled: closedPosition.baseAssetAmountFilled,
                  quoteAssetAmountFilled: closedPosition.quoteAssetAmountFilled,
                  takerExistingQuoteEntryAmount: closedPosition.takerExistingQuoteEntryAmount,
                  userFee: closedPosition.userFee,
                  dataSource: 'drift-api-quick-retry'
                });
                
                // ✅ DEBUG: Log all available fields to identify correct PnL field
                console.log('🔍 Full API position record fields:', Object.keys(closedPosition));
                console.log('🔍 PnL-related fields from API:', {
                  pnl: closedPosition.pnl,
                  realizedPnl: closedPosition.realizedPnl,
                  unrealizedPnl: closedPosition.unrealizedPnl,
                  profit: closedPosition.profit,
                  netProfit: closedPosition.netProfit,
                  totalPnl: closedPosition.totalPnl,
                  positionPnl: closedPosition.positionPnl
                });

                // ✅ Calculate entry and exit prices using exact same logic as ActionDetailModal.tsx
                const baseAmount = parseFloat(closedPosition.baseAssetAmountFilled) || 0;
                const entryQuoteAmount = parseFloat(closedPosition.takerExistingQuoteEntryAmount) || 0;
                const exitQuoteAmount = parseFloat(closedPosition.quoteAssetAmountFilled) || 0;
                
                // Entry Price Formula: entryPrice = takerExistingQuoteEntryAmount / baseAssetAmountFilled
                // (Same as ActionDetailModal.tsx lines 1086-1112)
                let accurateEntryPrice = positionDataForModal.entryPrice; // fallback
                if (baseAmount > 0 && entryQuoteAmount > 0) {
                  accurateEntryPrice = entryQuoteAmount / baseAmount;
                }
                
                // Exit Price Formula: exitPrice = quoteAssetAmountFilled / baseAssetAmountFilled  
                // (Same as ActionDetailModal.tsx lines 1121-1147)
                let accurateExitPrice = positionDataForModal.currentPrice; // fallback
                if (baseAmount > 0 && exitQuoteAmount > 0) {
                  accurateExitPrice = exitQuoteAmount / baseAmount;
                }
                
                // ✅ CALCULATE PnL using exact same logic as ActionsPage.tsx and ActionDetailModal.tsx
                let accuratePnL = positionDataForModal.pnlValue; // fallback default
                
                // Extract required fields for PnL calculation (same as ActionsPage.tsx line 487-496)
                const quoteAssetAmountFilled = parseFloat(closedPosition.quoteAssetAmountFilled) || 0;
                const takerExistingQuoteEntryAmount = parseFloat(closedPosition.takerExistingQuoteEntryAmount) || 0;
                const userFee = parseFloat(closedPosition.userFee) || 0;
                const direction = closedPosition.takerOrderDirection?.toLowerCase();
                
                console.log('📊 PnL calculation inputs:', {
                  quoteAssetAmountFilled,
                  takerExistingQuoteEntryAmount,
                  userFee,
                  direction,
                  baseAmount
                });
                
                // Calculate PnL using exact same formula as ActionsPage.tsx (lines 487-496)
                if (quoteAssetAmountFilled && 
                    takerExistingQuoteEntryAmount !== undefined && 
                    userFee !== undefined) {
                  
                  // Note: ActionsPage.tsx line 466 shows isLong = direction.toLowerCase() === 'short'
                  const isLong = direction === 'short';
                  
                  if (isLong) {
                    accuratePnL = quoteAssetAmountFilled - takerExistingQuoteEntryAmount - userFee;
                  } else {
                    accuratePnL = takerExistingQuoteEntryAmount - quoteAssetAmountFilled - userFee;
                  }
                  
                  console.log('✅ Calculated PnL using ActionsPage formula:', { 
                    isLong,
                    calculatedPnL: accuratePnL.toFixed(4),
                    source: 'drift-actions-formula'
                  });
                } else {
                  console.log('⚠️ Missing required fields for PnL calculation, using fallback SDK data');
                }
                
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

                console.log('✅ Updated position data using ActionsPage/ActionDetailModal calculations:', {
                  entryPrice: accurateEntryPrice.toFixed(4),
                  exitPrice: accurateExitPrice.toFixed(4),
                  pnl: accuratePnL.toFixed(4),
                  leverage: leverage.toFixed(2),
                  totalRetryTime: `~${retryDelays.slice(0, Math.max(0, successfulAttempt - 1)).reduce((a, b) => a + b, 0)}ms`,
                  succeededOnAttempt: successfulAttempt,
                  calculationMethod: 'drift-actions-formulas',
                  dataSource: 'api-calculated-pnl'
                });
              } else {
                console.log('⚠️ Quick retry failed - no position data found after all attempts, using pre-close data');
              }
            } else {
              console.log('⚠️ Drift service not available, using pre-close data');
            }
          } catch (apiError) {
            console.warn('⚠️ Error in quick retry mechanism (using fallback):', apiError);
            // Continue with pre-close data as fallback
          }
          
          // ✅ MULTIPLE POSITION SUPPORT: Show PnL modal for each closed position
          // This ensures all position closes trigger their own celebration modal,
          // even when multiple positions are being closed simultaneously
          store.dispatch(showPnLModal({
            walletAddress,
            positionData: positionDataForModal,
            successMessage,
            sourceComponent: 'PositionPollingManager-HybridSDK+API',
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
   * ✅ NEW: Detect TPSL execution by analyzing position size changes
   * Detects partial closes (TPSL) vs full closes vs increases
   */
  private detectTPSLExecution(
    walletAddress: string, 
    previousSizes: Map<number, number>, 
    currentSizes: Map<number, number>
  ): Array<{
    marketIndex: number;
    previousSize: number;
    currentSize: number;
    executionType: 'take_profit' | 'stop_loss' | 'partial_close' | 'unknown';
    reason: string;
  }> {
    const executions: Array<{
      marketIndex: number;
      previousSize: number;
      currentSize: number;
      executionType: 'take_profit' | 'stop_loss' | 'partial_close' | 'unknown';
      reason: string;
    }> = [];

    // Check each market that existed previously
    for (const [marketIndex, previousSize] of previousSizes) {
      const currentSize = currentSizes.get(marketIndex) || 0;
      
      // Skip if no size change
      if (currentSize === previousSize) {
        continue;
      }

      // ✅ DETECT: Position size decreased = TPSL execution (includes full closes)
      if (currentSize < previousSize && previousSize > 0) {
        const reductionPercentage = ((previousSize - currentSize) / previousSize) * 100;
        
        console.log(`🎯 Position size reduction detected on market ${marketIndex}:`, {
          previousSize: previousSize.toFixed(6),
          currentSize: currentSize.toFixed(6),
          reduction: (previousSize - currentSize).toFixed(6),
          reductionPercentage: reductionPercentage.toFixed(2) + '%',
          walletAddress: walletAddress.substring(0, 8) + '...'
        });

        // Classify the execution type based on reduction amount
        let executionType: 'take_profit' | 'stop_loss' | 'partial_close' | 'unknown';
        let reason: string;

        if (currentSize === 0) {
          // ✅ COMPLETE CLOSE: Position fully closed - definitely TPSL execution
          executionType = 'take_profit'; // Assume TP (more common) - both trigger cleanup anyway
          reason = `Complete position close (100%) - TPSL order execution detected`;
        } else if (reductionPercentage >= 90) {
          // Near-complete close (90%+ reduction) - likely stop loss
          executionType = 'stop_loss';
          reason = `Large reduction (${reductionPercentage.toFixed(1)}%) suggests stop loss execution`;
        } else if (reductionPercentage >= 20 && reductionPercentage < 90) {
          // Significant partial close - likely take profit
          executionType = 'take_profit';
          reason = `Moderate reduction (${reductionPercentage.toFixed(1)}%) suggests take profit execution`;
        } else {
          // Small reduction - general partial close
          executionType = 'partial_close';
          reason = `Small reduction (${reductionPercentage.toFixed(1)}%) indicates partial close`;
        }

        executions.push({
          marketIndex,
          previousSize,
          currentSize,
          executionType,
          reason
        });
      }
    }

    return executions;
  }

  /**
   * ✅ NEW: Handle TPSL execution by cleaning up orphaned orders
   */
  private async handleTPSLExecution(
    walletAddress: string, 
    execution: {
      marketIndex: number;
      previousSize: number; 
      currentSize: number;
      executionType: 'take_profit' | 'stop_loss' | 'partial_close' | 'unknown';
      reason: string;
    }
  ): Promise<void> {
    console.log(`🧹 Handling TPSL execution cleanup for market ${execution.marketIndex}:`, {
      executionType: execution.executionType,
      reason: execution.reason,
      sizeChange: `${execution.previousSize.toFixed(6)} → ${execution.currentSize.toFixed(6)}`
    });

    try {
      // Mark this market for TPSL cleanup tracking
      if (!this.tpslExecutionDetector.has(walletAddress)) {
        this.tpslExecutionDetector.set(walletAddress, new Set());
      }
      this.tpslExecutionDetector.get(walletAddress)!.add(execution.marketIndex);

      // Get drift service for TPSL cleanup
      const { unifiedDriftManager } = require('@/shared/services/unifiedDriftManager');
      const driftService = unifiedDriftManager.getDriftService();
      
      if (driftService) {
        console.log(`⚡ Triggering automatic TPSL cleanup for market ${execution.marketIndex}...`);
        
        // Use existing optimized TPSL cancellation method - run in background for better UX
        const result = await driftService.cancelTPSLOrdersOptimized(execution.marketIndex, false, 'execution_detected');
        
        if (result.success && result.cancelledCount > 0) {
          console.log(`✅ Auto-cleaned ${result.cancelledCount} orphaned TPSL orders after ${execution.executionType} execution on market ${execution.marketIndex}`);
          
          // Trigger balance refresh to reflect changes
          try {
            store.dispatch(refreshPerpBalance(walletAddress));
            console.log(`💰 Balance refresh triggered after TPSL cleanup`);
          } catch (refreshError) {
            console.warn('⚠️ Failed to trigger balance refresh after TPSL cleanup (non-critical):', refreshError);
          }
        } else if (result.success && result.cancelledCount === 0) {
          console.log(`ℹ️ No orphaned TPSL orders found for market ${execution.marketIndex} (already clean)`);
        } else {
          console.warn(`⚠️ TPSL cleanup failed for market ${execution.marketIndex}:`, result.error);
        }
      } else {
        console.warn(`⚠️ Drift service not available for TPSL cleanup on market ${execution.marketIndex}`);
      }

      // Remove from tracking after processing
      setTimeout(() => {
        const marketSet = this.tpslExecutionDetector.get(walletAddress);
        if (marketSet) {
          marketSet.delete(execution.marketIndex);
          if (marketSet.size === 0) {
            this.tpslExecutionDetector.delete(walletAddress);
          }
        }
      }, 5000); // Clear tracking after 5 seconds

    } catch (error) {
      console.error(`❌ Error handling TPSL execution for market ${execution.marketIndex}:`, error);
    }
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
    
    // ✅ NEW: Clear TPSL execution detection tracking
    this.positionSizes.delete(walletAddress);
    this.tpslExecutionDetector.delete(walletAddress);
    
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
      pollingLogger.warn('Polling callback not registered yet, skipping polling start', 'PositionPolling', { 
        wallet: walletAddress.substring(0, 8), 
        positionCount 
      });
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
      pollingLogger.info('Position count updated', 'PositionPolling', { 
        wallet: walletAddress.substring(0, 8),
        from: currentPositionCount, 
        to: positionCount 
      });
      this.positionCounts.set(walletAddress, positionCount);
    }
    
    if (positionCount > 0 && currentState === PollingState.IDLE) {
      pollingLogger.info('Starting position monitoring', 'PositionPolling', { 
        wallet: walletAddress.substring(0, 8), 
        positionCount 
      });
      this.startPositionMonitoring(walletAddress);
    } else if (positionCount > 0 && currentState === PollingState.POSITION_MONITORING && !hasActiveInterval) {
      pollingLogger.warn('Restarting broken polling interval', 'PositionPolling', { 
        wallet: walletAddress.substring(0, 8), 
        state: currentState 
      });
      this.startPositionMonitoring(walletAddress);
    } else if (positionCount === 0 && currentState !== PollingState.IDLE) {
      pollingLogger.info('No positions found, stopping polling', 'PositionPolling', { 
        wallet: walletAddress.substring(0, 8) 
      });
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
    
    // Handle position count increase (order filled OR new position opened)
    if (newCount > oldCount) {
      console.log(`✅ Position count increased: ${oldCount} → ${newCount} positions`);
      
      // ✅ NEW: Clear any stale position closing states when new positions are detected
      // This prevents the "Processing..." button bug when opening new positions after closing old ones
      try {
        const state = store.getState();
        const allClosingStates = Object.entries(state.perpsPositions.positionClosingStates)
          .filter(([key]) => key.startsWith(`${walletAddress}:`));
        
        if (allClosingStates.length > 0) {
          console.log(`🧹 Checking ${allClosingStates.length} closing states for cleanup (position count increased)`);
          
          // Get current position market indices to check which closing states are stale
          const currentPositions = state.perpsPositions.positions[walletAddress] || [];
          const currentMarketIndices = new Set(currentPositions.map(pos => pos.marketIndex));
          
          for (const [stateKey, closingInfo] of allClosingStates) {
            const marketIndex = parseInt(stateKey.split(':')[1]);
            if (!isNaN(marketIndex)) {
              // Check if this closing state is for a market that now has a position
              const hasCurrentPosition = currentMarketIndices.has(marketIndex);
              const isOldClosingState = Date.now() - closingInfo.startTime > 15000; // 15 seconds old
              
              if (hasCurrentPosition || isOldClosingState) {
                console.log(`🧹 Clearing stale closing state for market ${marketIndex} (hasPosition: ${hasCurrentPosition}, isOld: ${isOldClosingState})`);
                store.dispatch(updatePositionClosingState({
                  walletAddress,
                  marketIndex,
                  state: PositionClosingState.CONFIRMED // Mark as confirmed to clear the state
                }));
              }
            }
          }
        }
      } catch (error) {
        console.warn('⚠️ Failed to clear stale position closing states (non-critical):', error);
      }
      
      // ✅ NEW: Trigger balance refresh when positions increase to update available collateral
      try {
        console.log('💰 Position count increased - triggering balance refresh to update available collateral');
        store.dispatch(refreshPerpBalance(walletAddress));
      } catch (error) {
        console.warn('⚠️ Failed to trigger balance refresh after position increase (non-critical):', error);
      }
      
      // ✅ Only transition state if we're in ORDER_VERIFICATION (new order filled)
      if (currentState === PollingState.ORDER_VERIFICATION) {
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
    }
    
    // Handle position count decrease (position closed)
    // ✅ SDK-BASED: Position close detection from SDK polling in any active state
    // This ensures PnL modals show for all position closes, including multiple positions
    else if (newCount < oldCount && (currentState === PollingState.CLOSE_VERIFICATION || currentState === PollingState.POSITION_MONITORING)) {
      console.log(`✅ SDK Position close detected: ${oldCount} → ${newCount} positions`);
      
      // ✅ ROBUST: Handle position closes with comprehensive pending state detection
      const state = store.getState();
      const closingStates = Object.entries(state.perpsPositions.positionClosingStates)
        .filter(([key]) => key.startsWith(`${walletAddress}:`))
        .filter(([, closingInfo]) => closingInfo.state === PositionClosingState.PENDING);
      
      console.log(`📊 SDK Found ${closingStates.length} pending position closures to confirm`, {
        currentState: currentState,
        oldCount,
        newCount,
        positionDecrease: oldCount - newCount,
        closingStates: closingStates.map(([key, info]) => ({ key, marketIndex: info.marketIndex, state: info.state })),
        source: 'sdk-close-detection'
      });
      
      // ✅ FLEXIBLE: Handle both explicit pending closes and unexpected closes
      if (closingStates.length === 0) {
        console.log(`⚠️ No pending position closes found but SDK detected decrease - position may have been closed externally`);
        
        // ✅ GRACEFUL: Still trigger balance refresh for external closes
        try {
          console.log('💰 External position close detected - triggering balance refresh');
          store.dispatch(refreshPerpBalance(walletAddress));
        } catch (error) {
          console.warn('⚠️ Failed to trigger balance refresh after external close (non-critical):', error);
        }
        
        // Check if there are any current positions to determine next state
        if (newCount > 0) {
          this.transitionToState(walletAddress, PollingState.POSITION_MONITORING);
        } else {
          this.transitionToState(walletAddress, PollingState.IDLE);
        }
        return;
      }
      
      // ✅ ENHANCED: Handle multiple position closes with parallel processing
      // Each close will get its own PnLSummaryModal with SDK detection + API-enhanced data
      console.log(`🎉 Processing ${closingStates.length} position close confirmations with SDK data + API enhancement`);
      
      // Process all pending closes in parallel for better UX
      // Each confirmPositionClose() call will:
      // 1. Use SDK-detected close data as base
      // 2. Enhance with fresh API data for accurate PnL
      // 3. Show individual PnLSummaryModal for that position
      const closePromises = closingStates.map(async ([key, closingInfo]) => {
        console.log(`🎉 Confirming position close for market ${closingInfo.marketIndex} - triggering enhanced PnL modal`);
        try {
          await this.confirmPositionClose(walletAddress, closingInfo.marketIndex, closingInfo.positionData);
          console.log(`✅ Successfully confirmed close for market ${closingInfo.marketIndex} with PnL modal`);
        } catch (error) {
          console.error(`❌ Error confirming position close for market ${closingInfo.marketIndex}:`, error);
        }
      });
      
      // Wait for all confirmations to complete
      await Promise.allSettled(closePromises);
      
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
        
        pollingLogger.debug('Polling position data', 'PositionPolling', {
          wallet: walletAddress.substring(0, 8),
          state: stateInfo.state,
          attempt: stateInfo.attempts,
          interval: stateInfo.interval,
          timeSinceLast: timeSinceLastCall
        });
        
        // ✅ ENHANCED: Rate limiting with more aggressive thresholds
        if (stateInfo.state === PollingState.POSITION_MONITORING && timeSinceLastCall > 0 && timeSinceLastCall < 4000) {
          pollingLogger.warn('Polling rate limited - too frequent', 'PositionPolling', {
            expected: stateInfo.interval,
            actual: timeSinceLastCall
          });
          return;
        }
        
        // ✅ NEW: Additional rate limiting for all states
        if (timeSinceLastCall > 0 && timeSinceLastCall < 800) {
          pollingLogger.warn('Extreme rate limiting - skipping call', 'PositionPolling', {
            timeSinceLast: timeSinceLastCall,
            state: stateInfo.state
          });
          return;
        }
        
        if (this.pollingCallback) {
          // ✅ FIXED: Force refresh during all active polling states to get real-time data
          const shouldForceRefresh = stateInfo.state === PollingState.ORDER_VERIFICATION || 
                                   stateInfo.state === PollingState.CLOSE_VERIFICATION ||
                                   stateInfo.state === PollingState.POSITION_MONITORING;
          
          await this.pollingCallback(walletAddress, shouldForceRefresh);
        } else {
          pollingLogger.error('No polling callback available during polling interval', 'PositionPolling');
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