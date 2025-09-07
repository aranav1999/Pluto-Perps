import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { 
  PerpsPositionsState, 
  Position, 
  ClosePositionPayload, 
  FetchPositionsPayload,
  FetchContext,
  OptimisticPositionPayload,
  ConfirmOptimisticPositionPayload,
  UpdateOptimisticStatusPayload,
  UpdatePositionCountPayload,
  UpdateOrderTimestampPayload,
  PnLModalState,
  ShowPnLModalPayload,
  InitiatePositionClosePayload,
  UpdatePositionClosingStatePayload,
  ConfirmPositionClosePayload,
  MarkPositionAsClosingPayload,
  RollbackPositionClosePayload,
  TPSLOrder,
  TPSLOrdersState,
  FetchTPSLOrdersPayload,
  CacheTPSLOrdersPayload,
  InvalidateTPSLCachePayload,
  UpdatePollingActivePayload,
  // ✅ NEW: Position Close Polling types
  StartPositionClosePollingPayload,
  StopPositionClosePollingPayload,
  PositionClosePollingTickPayload,
  PositionClosePollingState,
  // ✅ NEW: Optimistic TPSL types
  AddOptimisticTPSLPayload,
  ConfirmOptimisticTPSLPayload,
  UpdateOptimisticTPSLStatusPayload
} from './types';
import { PositionClosingState } from './pollingTypes';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { syncAccountStatusAfterPositionsFetch } from '@/shared/services/accountStatusManager';
import { RootState } from '../store';
import { getBaseSymbolByMarketIndex } from '@/shared/config/markets';
import {
  selectVerificationResult,
  selectShouldFetchVerification,
} from '../accountCache/selectors';
import { 
  calculateEntryPrice,
  convertToNumber,
  QUOTE_PRECISION,
  PRICE_PRECISION,
  TEN_THOUSAND,
  BN
} from '@drift-labs/sdk';
import { 
  processDriftPositionApiResponse,
  findNewPositionEntries,
  isPositionCloseEntry 
} from '@/shared/utils/driftPositionUtils';

const initialState: PerpsPositionsState = {
  positions: {},
  loading: {},
  manualLoading: {}, // ✅ NEW: Manual loading state
  error: {},
  lastFetched: {},
  lastFetchContext: {}, // ✅ NEW: Fetch context tracking
  isDriftServiceReady: false,
  hasUserAccount: {},
  // ✅ NEW: TPSL Orders caching
  tpslOrders: {},
  // ✅ NEW: Optimistic TPSL updates for immediate UI feedback
  optimisticTPSL: {},
  // ✅ SIMPLIFIED: Basic polling support  
  isPollingActive: {},
  positionCounts: {},
  // ✅ NEW: Position Close Polling for PnL Modal
  positionClosePolling: {},
  // ✅ KEEP: Essential states
  positionClosingStates: {},
  pnlModal: {
    isVisible: false,
    positionData: null,
    successMessage: null,
    sourceComponent: null,
    timestamp: null,
    walletAddress: null,
    displayMode: 'celebration',
    isRealizedPnL: false,
  },
};

// Helper to create closing state key
const createClosingStateKey = (walletAddress: string, marketIndex: number): string => {
  return `${walletAddress}:${marketIndex}`;
};

// Cache duration (2 minutes for positions, 15 seconds for TPSL orders - optimized for real-time UX)
const CACHE_DURATION = 2 * 60 * 1000;
const TPSL_CACHE_DURATION = 15 * 1000; // ✅ REDUCED: 15 seconds for immediate TPSL updates

// Helper to check if cache is valid
const isCacheValid = (lastFetched: number): boolean => {
  return Date.now() - lastFetched < CACHE_DURATION;
};

const isTPSLCacheValid = (lastFetched: number): boolean => {
  return Date.now() - lastFetched < TPSL_CACHE_DURATION;
};

// Async thunk to fetch user positions
export const fetchUserPositions = createAsyncThunk(
  'perpsPositions/fetchUserPositions',
  async (
    { walletAddress, forceRefresh = false, source = 'background' }: FetchPositionsPayload,
    { getState, rejectWithValue }
  ) => {
    try {
      // Get current state
      const state = getState() as RootState;
      const positionsState = state.perpsPositions;
      
      // Check cache unless force refresh or critical source
      const isCriticalSource = source === 'initial';
      if (!forceRefresh && !isCriticalSource && positionsState.lastFetched[walletAddress]) {
        if (isCacheValid(positionsState.lastFetched[walletAddress])) {
          const cachedHasUserAccount = positionsState.hasUserAccount[walletAddress] || false;
          
          // ✅ SYNC: Ensure account status is synchronized (cached result)
          syncAccountStatusAfterPositionsFetch(walletAddress, cachedHasUserAccount, false);
          
          return {
            walletAddress,
            positions: positionsState.positions[walletAddress] || [],
            hasUserAccount: cachedHasUserAccount,
            fromCache: true,
          };
        }
      }

      // Get drift service with timeout - always try to wait
      let driftService: any = null;
      try {
        // Always try to wait for drift service, with a reasonable timeout
        driftService = await Promise.race([
          unifiedDriftManager.waitForDriftService(),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Timeout')), 3000)
          )
        ]);
      } catch (error) {
        // ✅ SYNC: Ensure account status is synchronized (timeout case)
        syncAccountStatusAfterPositionsFetch(walletAddress, false, false);
        
        return {
          walletAddress,
          positions: [],
          hasUserAccount: false,
          fromCache: false,
        };
      }

      if (!driftService) {
        // ✅ SYNC: Ensure account status is synchronized (no drift service)
        syncAccountStatusAfterPositionsFetch(walletAddress, false, false);
        
        return {
          walletAddress,
          positions: [],
          hasUserAccount: false,
          fromCache: false,
        };
      }

      // ✅ REDUX CACHE: Enhanced account validation using cached results
      try {
        const state = getState() as RootState;
        const currentSubAccount = driftService.getActiveSubAccountId();
        const cachedResult = selectVerificationResult(state, walletAddress, currentSubAccount);
        const shouldFetch = selectShouldFetchVerification(state, walletAddress, currentSubAccount);
        
        if (cachedResult && !shouldFetch && !cachedResult.hasAccount) {
          return {
            walletAddress,
            positions: [],
            hasUserAccount: false,
            fromCache: false,
          };
        }
      } catch (validationError) {
        console.warn('⚠️ Cache validation failed, falling back to general account check:', validationError);
      }

      // ✅ FIX: Use authoritative account state from UnifiedDriftManager
      // Don't do independent account verification that can conflict
      let hasUserAccount = false;
      
      try {
        // First check if UnifiedDriftManager has authoritative account info
        const driftManagerWallet = unifiedDriftManager.getWalletAddress();
        if (driftManagerWallet === walletAddress && unifiedDriftManager.isReady()) {
          // If UnifiedDriftManager is ready for this wallet, trust its initialization
          hasUserAccount = true;
        } else {
          // Fallback to service verification only if manager isn't ready
          hasUserAccount = await driftService.hasUserAccount();
          console.log('🔍 Fallback account verification:', hasUserAccount);
        }
      } catch (accountError) {
        console.warn('⚠️ Account verification failed, assuming no account:', accountError);
        hasUserAccount = false;
      }
      
      if (!hasUserAccount) {
        // ✅ SYNC: Ensure account status is synchronized (account verification failed)
        syncAccountStatusAfterPositionsFetch(walletAddress, false, false);
        
        return {
          walletAddress,
          positions: [],
          hasUserAccount: false,
          fromCache: false,
        };
      }


      // ✅ ENHANCED: Get active perpetual positions with robust error handling
      let perpPositions;
      let user;
      try {
        user = driftService.getUser();
        
        // Double-check that the user actually exists before calling methods on it
        const userExists = await user.exists();
        if (!userExists) {
          // ✅ SYNC: Ensure account status is synchronized (user doesn't exist)
          syncAccountStatusAfterPositionsFetch(walletAddress, false, false);
          
          return {
            walletAddress,
            positions: [],
            hasUserAccount: false,
            fromCache: false,
          };
        }
        
        perpPositions = user.getActivePerpPositions();
      } catch (error) {
        console.error('❌ Error fetching positions:', error);
        
        // Check if this is the "DriftClient has no user" error
        const errorMessage = error instanceof Error ? error.message : String(error);
        if (errorMessage.includes('DriftClient has no user') || errorMessage.includes('user account')) {
          // ✅ SYNC: Ensure account status is synchronized (no user account error)
          syncAccountStatusAfterPositionsFetch(walletAddress, false, false);
          
          return {
            walletAddress,
            positions: [],
            hasUserAccount: false,
            fromCache: false,
          };
        }
        
        // Re-throw other unexpected errors
        throw error;
      }

      // Filter and convert positions to display format
      const formattedPositions = await Promise.all(
        perpPositions.map(async (position: any) => {
          const marketIndex = position.marketIndex;
          const perpMarket = driftService.getPerpMarketAccount(marketIndex);

          if (!perpMarket) {
            return null;
          }

          // ✅ PRECISION FIX: Keep BN precise for TPSL, convert to number for UI display
          const baseAssetAmountPrecise = position.baseAssetAmount; // Keep original BN
          const baseAssetAmount = convertToNumber(position.baseAssetAmount, new BN(1e9)); // For display only
          const quoteAssetAmount = convertToNumber(position.quoteAssetAmount, QUOTE_PRECISION);


          // CRITICAL: Filter out positions with zero or very small base asset amounts
          // ✅ DUST FIX: More aggressive filtering to prevent polling loops from dust amounts
          if (Math.abs(baseAssetAmount) < 0.0001) {
            // Check if this position is being closed - significantly higher threshold for dust filtering
            const isBeingClosed = Math.abs(quoteAssetAmount) > 1.0; // Must have at least $1 remaining quote
            
            if (!isBeingClosed) {
              return null;
            }
          }

          // Also check for positions that are effectively closed (both base and quote are minimal)
          // ✅ DUST FIX: More aggressive threshold - anything under $1 is considered closed
          if (Math.abs(baseAssetAmount) < 0.0001 && Math.abs(quoteAssetAmount) < 1.0) {
            return null;
          }

          // Get oracle price data for accurate calculations
          const oracleInfo = driftService.getDriftClient().getOracleDataForPerpMarket(marketIndex);
          if (!oracleInfo?.price) {
            return null;
          }

          const currentPrice = convertToNumber(oracleInfo.price, PRICE_PRECISION);
          const direction = baseAssetAmount > 0 ? 'LONG' : 'SHORT';

          // Use Drift SDK methods for accurate calculations
          const entryPriceBN = calculateEntryPrice(position);
          const entryPrice = convertToNumber(entryPriceBN, PRICE_PRECISION);

          // Get accurate unrealized PnL from DriftService (includes funding)
          const unrealizedPnlBN = await driftService.getUnrealizedPerpPnl(marketIndex);
          const pnlValue = convertToNumber(unrealizedPnlBN, QUOTE_PRECISION);

          // Get accurate position value and leverage from Drift SDK
          const positionValueBN = user.getPerpPositionValue(marketIndex, oracleInfo);
          
          const notionalValue = convertToNumber(positionValueBN, QUOTE_PRECISION);
          const leverageBN = user.getLeverage();
          const leverage = leverageBN.toNumber() / TEN_THOUSAND.toNumber();
          // Calculate PnL percentage based on used collateral (notional / leverage)
          const usedCollateral = Math.abs(notionalValue) / leverage;
          const pnlPercentage = notionalValue > 0 ? (pnlValue / usedCollateral) * 100 : 0;

          // Get actual stop loss and take profit orders for this position
          let actualStopLossPrice = null;
          let actualTakeProfitPrice = null;
          let stopLossOrderId = 0;
          let takeProfitOrderId = 0;

          try {
            // ✅ NEW: First check for optimistic TPSL updates (highest priority)
            const currentState = getState() as RootState;
            const optimisticTPSL = currentState.perpsPositions.optimisticTPSL[walletAddress];
            
            const optimisticUpdate = optimisticTPSL?.find(opt => 
              opt.marketIndex === marketIndex && 
              ['placing', 'confirming'].includes(opt.status)
            );
            
            if (optimisticUpdate) {
              // Use optimistic data for immediate UI feedback
              actualStopLossPrice = optimisticUpdate.stopLossPrice || null;
              actualTakeProfitPrice = optimisticUpdate.takeProfitPrice || null;
              console.log(`⚡ Using optimistic TPSL for position ${marketIndex}:`, { 
                actualStopLossPrice, 
                actualTakeProfitPrice,
                status: optimisticUpdate.status 
              });
            } else {
              // ✅ ENHANCED: Use cached TPSL orders from Redux state
              const tpslState = currentState.perpsPositions.tpslOrders[walletAddress];
              
              let apiOrders: any[] = [];
              
              if (tpslState && isTPSLCacheValid(tpslState.lastFetched) && tpslState.orders.length > 0) {
                // Use cached orders
                apiOrders = tpslState.orders;
              } else {
                // No valid cache - use empty array, TPSL will be fetched separately
                apiOrders = [];
              }
            
            
            // ✅ FIXED: Unified filter logic matching driftService.cancelTPSLOrdersForMarket
            // Filter for truly active TPSL orders using comprehensive criteria
            const relevantOrders = apiOrders.filter((order: any) => {
              const isCorrectMarket = order.marketIndex === marketIndex;
              const isActiveStatus = order.status === 'open' || order.status === 'init' || order.status === 'pending';
              const isTriggerOrder = order.orderType === 'triggerMarket' || order.orderType === 'triggerLimit';
              const isReduceOnly = order.reduceOnly === true;
              const isNotCancelled = order.lastActionStatus !== 'cancelled' && order.lastActionStatus !== 'filled';
              
              return isCorrectMarket && isActiveStatus && isTriggerOrder && isReduceOnly && isNotCancelled;
            });

            for (const order of relevantOrders) {
              const triggerPrice = parseFloat((order as any).triggerPrice);
              const orderId = (order as any).orderId;
              const isLongPosition = baseAssetAmount > 0;
              // ✅ FIXED: Handle case sensitivity - cached orders use 'LONG'/'SHORT', need lowercase
              const orderDirection = (order as any).direction?.toLowerCase(); // "long" or "short"
              const triggerCondition = (order as any).triggerCondition; // "above" or "below"
                          // ✅ ENHANCED: Check if this is a closing order OR an orphaned TPSL order
            const isClosingOrder = (isLongPosition && orderDirection === 'short') || (!isLongPosition && orderDirection === 'long');
            
            // ✅ NEW: Also process TPSL orders when position is closed (orphaned orders)
            const isTriggerOrder = (order as any).orderType === 'triggerMarket' || (order as any).orderType === 'triggerLimit';
            const isReduceOnly = (order as any).reduceOnly === true;
            const isOrphanedTPSLOrder = baseAssetAmount === 0 && isTriggerOrder && isReduceOnly;
            
            if (isClosingOrder || isOrphanedTPSLOrder) {
              if (isOrphanedTPSLOrder) {
                console.log(`🚨 Order ${orderId} is an ORPHANED TPSL order - triggering immediate cleanup...`);
                
                // ✅ IMMEDIATE CLEANUP: Trigger orphaned order cleanup with zero delay
                setImmediate(async () => {
                  try {
                    console.log(`🚨 IMMEDIATE orphaned order cleanup for market ${marketIndex}...`);
                    const { unifiedDriftManager } = require('@/shared/services/unifiedDriftManager');
                    const result = await unifiedDriftManager.triggerImmediateHealthCheck();
                    
                    if (result.success && result.cancelledCount > 0) {
                      console.log(`🧹 Orphaned order cleanup: removed ${result.cancelledCount} orders from market ${marketIndex}`);
                    }
                  } catch (error) {
                    console.warn('⚠️ Orphaned TPSL cleanup failed:', error);
                  }
                });
                
                // Don't set TP/SL prices for orphaned orders, just trigger cleanup
                return;
              }
                
                // --- CORRECTED LOGIC ---
                // Use triggerCondition for accurate identification, not current price.
                if (isLongPosition) {
                  // For a LONG position, a SHORT order triggered BELOW is a STOP LOSS.
                  if (triggerCondition === 'below') {
                    if (!actualStopLossPrice || orderId > stopLossOrderId) {
                      actualStopLossPrice = triggerPrice;
                      stopLossOrderId = orderId;
                    }
                  // For a LONG position, a SHORT order triggered ABOVE is a TAKE PROFIT.
                  } else if (triggerCondition === 'above') {
                    if (!actualTakeProfitPrice || orderId > takeProfitOrderId) {
                      actualTakeProfitPrice = triggerPrice;
                      takeProfitOrderId = orderId;
                    }
                  }
                } else { // This is a SHORT position
                  // For a SHORT position, a LONG order triggered ABOVE is a STOP LOSS.
                  if (triggerCondition === 'above') {
                    if (!actualStopLossPrice || orderId > stopLossOrderId) {
                      actualStopLossPrice = triggerPrice;
                      stopLossOrderId = orderId;
                    }
                  // For a SHORT position, a LONG order triggered BELOW is a TAKE PROFIT.
                  } else if (triggerCondition === 'below') {
                    if (!actualTakeProfitPrice || orderId > takeProfitOrderId) {
                      console.log(`🟢 Setting TAKE PROFIT for SHORT position: $${triggerPrice}`);
                      actualTakeProfitPrice = triggerPrice;
                      takeProfitOrderId = orderId;
                    }
                  }
                }
              } else {
                console.log(`❌ Order ${orderId} is NOT a closing order - skipping`);
              }
            }
            }

          } catch (error) {
            console.warn(`⚠️ Could not fetch trigger orders for position ${marketIndex}:`, error);
          }

          // Get actual liquidation price from Drift's margin calculations
          const liquidationPrice = await driftService.getLiquidationPrice(marketIndex);

          // Get market symbol from Drift service
          const marketSymbol = getMarketSymbol(marketIndex, driftService);

          return {
            marketIndex,
            market: marketSymbol,
            direction,
            leverage: Math.round(leverage),
            collateral: Math.abs(quoteAssetAmount),
            entryPrice,
            currentPrice,
            pnlValue,
            pnlPercentage,
            takeProfitPrice: actualTakeProfitPrice,
            stopLossPrice: actualStopLossPrice,
            liquidationPrice: liquidationPrice || 0,
            baseAssetAmount, // Keep for backward compatibility  
            baseAssetAmountPrecise: baseAssetAmountPrecise.toString(), // Store BN as string for Redux
            notionalValue,
          };
        })
      );

      // Filter out null positions and positions with invalid data
      const validPositions = formattedPositions.filter((pos): pos is Position => {
        if (!pos) return false;

        // Additional validation to ensure position has meaningful values
        if (Math.abs(pos.baseAssetAmount) < 0.0001) return false;
        if (Math.abs(pos.collateral) < 0.01) return false;
        if (pos.entryPrice <= 0 || !isFinite(pos.entryPrice)) return false;
        if (pos.currentPrice <= 0 || !isFinite(pos.currentPrice)) return false;

        return true;
      });

      // ✅ CRITICAL FIX: Sync account status across all Redux slices
      // This prevents the "Account Connection Issue" screen by ensuring
      // perpsPositions and driftService slices stay synchronized
      syncAccountStatusAfterPositionsFetch(walletAddress, true, false);
      
      return {
        walletAddress,
        positions: validPositions,
        hasUserAccount: true,
        fromCache: false,
      };

    } catch (error: any) {
      console.error('❌ Error fetching positions:', error);
      return rejectWithValue(error.message || 'Failed to fetch positions');
    }
  }
);

// Async thunk to close a position
export const closePosition = createAsyncThunk(
  'perpsPositions/closePosition',
  async ({ walletAddress, marketIndex }: ClosePositionPayload, { rejectWithValue }) => {
    try {
      // Get drift service with timeout - always try to wait
      let driftService: any = null;
      try {
        driftService = await Promise.race([
          unifiedDriftManager.waitForDriftService(),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Timeout')), 3000)
          )
        ]);
      } catch (error) {
        return rejectWithValue('Service not ready or timeout: ' + (error as Error).message);
      }

      if (!driftService) {
        return rejectWithValue('Service not ready');
      }

      console.log(`Closing position for market index: ${marketIndex}`);

      // Get position data before closing for immediate feedback
      const positionBeforeClose = await driftService.getPerpPosition(marketIndex);
      const perpMarket = driftService.getPerpMarketAccount(marketIndex);
      const oracleInfo = driftService.getDriftClient().getOracleDataForPerpMarket(marketIndex);
      
      // Calculate position details for feedback
      let positionFeedback = null;
      if (positionBeforeClose && perpMarket && oracleInfo) {
        const baseAssetAmount = positionBeforeClose.baseAssetAmount.toNumber() / 1e9;
        const quoteAssetAmount = positionBeforeClose.quoteAssetAmount.toNumber() / 1e6;
        const currentPrice = oracleInfo.price.toNumber() / 1e6;
        const isLong = positionBeforeClose.baseAssetAmount.gt(new BN(0));
        const notionalValue = Math.abs(baseAssetAmount) * currentPrice;
        
        // Get unrealized PnL before closing
        const unrealizedPnlBN = await driftService.getUnrealizedPerpPnl(marketIndex);
        const unrealizedPnl = unrealizedPnlBN.toNumber() / 1e6;
        
        // Get market symbol for display
        const marketSymbol = getMarketSymbol(marketIndex, driftService);
        
        positionFeedback = {
          marketSymbol,
          marketIndex,
          direction: isLong ? 'LONG' : 'SHORT',
          size: Math.abs(baseAssetAmount),
          notionalValue,
          realizedPnl: unrealizedPnl, // This becomes realized PnL when position closes
          currentPrice,
          collateral: Math.abs(quoteAssetAmount),
        };
      }

      // Use parallel TPSL cancellation for balanced performance
      const closeResult = await driftService.closePosition(marketIndex, 'parallel');

      return {
        walletAddress,
        marketIndex,
        result: closeResult.positionResult, // Extract position result for backward compatibility
        tpslCancellation: closeResult.tpslCancellation, // Include TPSL cancellation info
        positionFeedback, // Include position data for immediate feedback
      };

    } catch (error: any) {
      console.error('Error closing position:', error);
      return rejectWithValue(error.message || 'An error occurred while closing the position');
    }
  }
);

// ✅ NEW: Async thunk to fetch TPSL orders with global caching
export const fetchTPSLOrders = createAsyncThunk(
  'perpsPositions/fetchTPSLOrders',
  async (
    { walletAddress, forceRefresh = false }: FetchTPSLOrdersPayload,
    { getState, rejectWithValue }
  ) => {
    try {
      const state = getState() as RootState;
      const tpslState = state.perpsPositions.tpslOrders[walletAddress];
      
      // Check cache unless force refresh
      if (!forceRefresh && tpslState && isTPSLCacheValid(tpslState.lastFetched)) {
        return {
          walletAddress,
          orders: tpslState.orders,
          fromCache: true,
        };
      }

      // Get drift service
      const driftService = await unifiedDriftManager.waitForDriftService();
      if (!driftService) {
        return rejectWithValue('Drift service not available');
      }

      // Check if user has drift account before fetching orders
      const hasAccount = await driftService.hasUserAccount();
      if (!hasAccount) {
        return rejectWithValue('No drift account found');
      }

      // Fetch fresh orders from API
      const ordersResponse = await driftService.getUserOrdersFromApi('perp');
      
      if (!ordersResponse || !ordersResponse.success) {
        return rejectWithValue('Failed to fetch orders from API');
      }

      const allOrders = ordersResponse.records || [];
      
      // Filter for TPSL orders and convert to our format
      const tpslOrders: TPSLOrder[] = allOrders
        .filter((order: any) => {
          const isActiveStatus = order.status === 'open' || order.status === 'init' || order.status === 'pending';
          const isTriggerOrder = order.orderType === 'triggerMarket' || order.orderType === 'triggerLimit';
          const isReduceOnly = order.reduceOnly === true;
          const isNotCancelled = order.lastActionStatus !== 'cancelled' && order.lastActionStatus !== 'filled';
          
          return isActiveStatus && isTriggerOrder && isReduceOnly && isNotCancelled;
        })
        .map((order: any) => ({
          orderId: order.orderId,
          marketIndex: order.marketIndex,
          orderType: order.orderType,
          triggerPrice: parseFloat(order.triggerPrice || '0'),
          direction: order.direction?.toUpperCase() === 'LONG' ? 'LONG' : 'SHORT',
          triggerCondition: order.triggerCondition,
          reduceOnly: order.reduceOnly,
          status: order.status,
          baseAssetAmount: parseFloat(order.baseAssetAmount || '0'),
          createdAt: order.ts || Date.now(),
          lastActionStatus: order.lastActionStatus,
        }));

      // Fetched TPSL orders from API

      return {
        walletAddress,
        orders: tpslOrders,
        fromCache: false,
      };

    } catch (error: any) {
      console.error('❌ Error fetching TPSL orders:', error);
      return rejectWithValue(error.message || 'Failed to fetch TPSL orders');
    }
  }
);

// ✅ NEW: Position Close Polling - polls drift positions API until new closed position entry is found
export const pollForClosedPosition = createAsyncThunk(
  'perpsPositions/pollForClosedPosition',
  async (
    { walletAddress, marketIndex }: PositionClosePollingTickPayload,
    { getState, dispatch, rejectWithValue }
  ) => {
    try {
      const state = getState() as RootState;
      const pollingKey = `${walletAddress}:${marketIndex}`;
      const pollingState = state.perpsPositions.positionClosePolling[pollingKey];
      
      if (!pollingState || !pollingState.isPolling) {
        return rejectWithValue('Polling not active for this position');
      }
      
      // Check if we've exceeded max polling duration (30 seconds)
      const now = Date.now();
      if (now - pollingState.startTime > pollingState.maxPollingDuration) {
        console.log(`⏰ Position close polling timeout for market ${marketIndex}`);
        
        // ✅ FALLBACK: Show PnL modal with best-effort data instead of leaving user stuck
        const closingStateKey = `${walletAddress}:${marketIndex}`;
        const closingState = (getState() as RootState).perpsPositions.positionClosingStates[closingStateKey];
        if (closingState?.positionData) {
          dispatch(showPnLModal({
            walletAddress,
            positionData: {
              ...closingState.positionData,
              baseAssetAmountPrecise: closingState.positionData.baseAssetAmount.toString()
            },
            successMessage: `${closingState.positionData.market} ${closingState.positionData.direction} position closed successfully!`,
            sourceComponent: 'PollingTimeout',
            displayMode: 'celebration',
            isRealizedPnL: false // Mark as estimated since we couldn't get API confirmation
          }));
          console.log(`🎉 Showing fallback PnL modal after polling timeout for market ${marketIndex}`);
        }
        
        dispatch(stopPositionClosePolling({
          walletAddress,
          marketIndex,
          reason: 'timeout'
        }));
        
        // ✅ CRITICAL FIX: Force remove any lingering position cards after timeout
        setTimeout(() => {
          try {
            const currentState = getState() as RootState;
            const positions = currentState.perpsPositions.positions[walletAddress] || [];
            const hasLingeringCard = positions.some(p => p.marketIndex === marketIndex);
            
            if (hasLingeringCard) {
              console.log(`🧹 Force removing lingering position card for market ${marketIndex}`);
              // Trigger a positions refresh to clean up stale state
              dispatch(invalidatePositionsCache({ walletAddress }));
            }
          } catch (error) {
            console.warn('⚠️ Failed to clean up lingering position card:', error);
          }
        }, 1000);
        
        return rejectWithValue('Polling timeout - no new position entry found');
      }
      
      // Get drift service
      const driftService = await unifiedDriftManager.waitForDriftService();
      if (!driftService) {
        dispatch(stopPositionClosePolling({
          walletAddress,
          marketIndex,
          reason: 'error'
        }));
        return rejectWithValue('Drift service not available');
      }
      
      console.log(`🔍 Polling for closed position entry (market ${marketIndex}, attempt ${Math.floor((now - pollingState.startTime) / 500)})`);
      
      // Call the same API that HistoryScreen uses
      const positionsApiResponse = await driftService.getUserPositionsFromApi();
      
      if (!positionsApiResponse || !positionsApiResponse.success) {
        return rejectWithValue('Failed to fetch positions from API');
      }
      
      // Look for new position entries after the close was initiated
      const newEntries = findNewPositionEntries(
        positionsApiResponse,
        pollingState.closeInitiatedTimestamp,
        marketIndex
      );
      
      // Check if any of the new entries represent a position closure
      const closedPositionEntry = newEntries.find(entry => isPositionCloseEntry(entry));
      
      if (closedPositionEntry) {
        console.log(`✅ Found closed position entry for market ${marketIndex}`);
        
        // Stop polling - we found what we were looking for
        dispatch(stopPositionClosePolling({
          walletAddress,
          marketIndex,
          reason: 'found_entry'
        }));
        
        // Process the position data using the same logic as HistoryScreen
        const { action, modalPosition: positionData } = processDriftPositionApiResponse(closedPositionEntry);
        
        if (positionData) {
          console.log(`🎉 Showing PnL modal with accurate API data for market ${marketIndex}`);
          
          // Show PnL modal with the actual position data
          dispatch(showPnLModal({
            walletAddress,
            positionData,
            successMessage: `${positionData.market} ${positionData.direction} position closed successfully!`,
            sourceComponent: 'PositionClosePolling',
            displayMode: 'celebration',
            isRealizedPnL: true
          }));
        }
        
        return {
          walletAddress,
          marketIndex,
          foundEntry: true,
          positionData,
          apiEntry: closedPositionEntry
        };
      }
      
      // No new closed position found yet, update last checked timestamp
      const updatedPollingState = {
        ...pollingState,
        lastCheckedTimestamp: now
      };
      
      // Continue polling
      return {
        walletAddress,
        marketIndex,
        foundEntry: false,
        continuePolling: true,
        nextCheckTime: now + 500
      };
      
    } catch (error: any) {
      console.error(`❌ Error in position close polling for market ${marketIndex}:`, error);
      
      // Stop polling on error
      dispatch(stopPositionClosePolling({
        walletAddress,
        marketIndex,
        reason: 'error'
      }));
      
      return rejectWithValue(error.message || 'Position close polling failed');
    }
  }
);

// Helper to get market symbol from Drift market account
const getMarketSymbol = (marketIndex: number, driftService: any): string => {
  try {
    const perpMarket = driftService.getPerpMarketAccount(marketIndex);
    if (perpMarket && perpMarket.name) {
      // Convert byte array to string properly
      let baseAssetSymbol = '';
      
      if (Array.isArray(perpMarket.name)) {
        // If it's an array of bytes, convert to string
        baseAssetSymbol = String.fromCharCode(...perpMarket.name.filter((byte: number) => byte !== 0));
      } else if (Buffer.isBuffer(perpMarket.name)) {
        // If it's a Buffer, convert to string
        baseAssetSymbol = perpMarket.name.toString('utf8').replace(/\0/g, '');
             } else if (typeof perpMarket.name === 'object' && perpMarket.name.toString) {
         // If it's a Uint8Array or similar, try to convert properly
         const bytes = Array.from(perpMarket.name as any) as number[];
         baseAssetSymbol = String.fromCharCode(...bytes.filter((byte: number) => byte !== 0 && byte !== 32));
      } else {
        // Fallback to toString
        baseAssetSymbol = perpMarket.name.toString();
      }
      
      if (baseAssetSymbol && baseAssetSymbol.length > 0) {
        // Clean up the symbol (remove padding, spaces, and -PERP suffix)
        const cleanSymbol = baseAssetSymbol
          .trim()
          .replace(/\0/g, '') // Remove null bytes
          .replace(/\s+/g, '') // Remove spaces
          .replace('-PERP', ''); // Remove -PERP suffix
        
        return cleanSymbol;
      }
    }
  } catch (error) {
    console.warn(`Failed to get market symbol for index ${marketIndex}:`, error);
  }
  
  // Try centralized market mapping first
  const centralizedSymbol = getBaseSymbolByMarketIndex(marketIndex);
  if (centralizedSymbol) {
    return centralizedSymbol;
  }

  // Fallback to legacy hardcoded map for unsupported markets
  const legacyMarketMap: Record<number, string> = {
    3: 'APT',
    5: 'AVAX', // Note: was POL in SDK
    6: 'MATIC', 
    7: 'OP',
    10: 'JTO',
    11: 'RENDER',
    12: 'JUP',
    14: 'HNT',
    15: 'INJ',
    16: 'LINK',
    17: 'RLB',
    18: 'PYTH',
    19: 'TIA',
    20: 'JTO',
    21: 'WEN',
    22: 'TNSR',
  };
  
  return legacyMarketMap[marketIndex] || 'UNKNOWN';
};

const perpsPositionsSlice = createSlice({
  name: 'perpsPositions',
  initialState,
  reducers: {
    // Set drift service ready state
    setDriftServiceReady: (state, action: PayloadAction<boolean>) => {
      state.isDriftServiceReady = action.payload;
    },

    // ✅ NEW: Add optimistic position immediately
    addOptimisticPosition: (state, action: PayloadAction<OptimisticPositionPayload>) => {
      const { walletAddress, position } = action.payload;
      
      if (!state.positions[walletAddress]) {
        state.positions[walletAddress] = [];
      }
      
      // Add optimistic position at the beginning of the array
      state.positions[walletAddress].unshift({
        ...position,
        isOptimistic: true,
        optimisticId: position.optimisticId || `opt_${Date.now()}_${Math.random()}`,
        optimisticTimestamp: Date.now(),
        orderStatus: 'placing'
      });
      
    },

    // ✅ NEW: Confirm optimistic position (replace with real data or remove)
    confirmOptimisticPosition: (state, action: PayloadAction<ConfirmOptimisticPositionPayload>) => {
      const { walletAddress, optimisticId, confirmedPosition } = action.payload;
      
      if (!state.positions[walletAddress]) return;
      
      const positions = state.positions[walletAddress];
      const optimisticIndex = positions.findIndex(
        pos => pos.isOptimistic && pos.optimisticId === optimisticId
      );
      
      if (optimisticIndex !== -1) {
        if (confirmedPosition) {
          // Replace optimistic position with confirmed position
          state.positions[walletAddress][optimisticIndex] = {
            ...confirmedPosition,
            isOptimistic: false,
            optimisticId: undefined,
            optimisticTimestamp: undefined,
            orderStatus: 'confirmed'
          };
        } else {
          // Remove optimistic position (order failed or cancelled)
          state.positions[walletAddress].splice(optimisticIndex, 1);
        }
      }
    },

    // ✅ NEW: Update optimistic position status
    updateOptimisticStatus: (state, action: PayloadAction<UpdateOptimisticStatusPayload>) => {
      const { walletAddress, optimisticId, status } = action.payload;
      
      if (!state.positions[walletAddress]) return;
      
      const position = state.positions[walletAddress].find(
        pos => pos.isOptimistic && pos.optimisticId === optimisticId
      );
      
      if (position) {
        position.orderStatus = status;
      }
    },

    // Invalidate positions cache to force fresh fetch
    invalidatePositionsCache: (state, action: PayloadAction<{ walletAddress: string }>) => {
      const { walletAddress } = action.payload;
      
      // Clear the lastFetched timestamp to bypass cache on next fetch
      if (state.lastFetched[walletAddress]) {
        delete state.lastFetched[walletAddress];
      }
    },

    // Clear positions for a wallet
    clearPositions: (state, action: PayloadAction<string>) => {
      const walletAddress = action.payload;
      delete state.positions[walletAddress];
      delete state.loading[walletAddress];
      delete state.error[walletAddress];
      delete state.lastFetched[walletAddress];
      delete state.hasUserAccount[walletAddress];
      // Clear TPSL orders cache
      delete state.tpslOrders[walletAddress];
      // ✅ NEW: Clear optimistic TPSL
      delete state.optimisticTPSL[walletAddress];
      // Clear simplified polling state
      delete state.positionCounts[walletAddress];
      delete state.isPollingActive[walletAddress];
      
      // ✅ NEW: Clear position close polling states
      Object.keys(state.positionClosePolling).forEach(key => {
        if (key.startsWith(`${walletAddress}:`)) {
          delete state.positionClosePolling[key];
        }
      });
      
      // Clear position closing states for this wallet
      Object.keys(state.positionClosingStates).forEach(key => {
        if (key.startsWith(`${walletAddress}:`)) {
          delete state.positionClosingStates[key];
        }
      });
    },

    // Clear all positions data
    clearAllPositions: (state) => {
      state.positions = {};
      state.loading = {};
      state.error = {};
      state.lastFetched = {};
      state.hasUserAccount = {};
      // Clear TPSL orders cache
      state.tpslOrders = {};
      // ✅ NEW: Clear optimistic TPSL
      state.optimisticTPSL = {};
      // Clear simplified polling state
      state.positionCounts = {};
      state.isPollingActive = {};
      // ✅ NEW: Clear position close polling
      state.positionClosePolling = {};
      // Clear position closing states
      state.positionClosingStates = {};
      // Clear PnL modal state
      state.pnlModal = {
        isVisible: false,
        positionData: null,
        successMessage: null,
        sourceComponent: null,
        timestamp: null,
        walletAddress: null,
        displayMode: 'celebration',
        isRealizedPnL: false,
      };
    },

    // ✅ NEW: Clean up stale optimistic positions
    cleanupStaleOptimisticPositions: (state, action: PayloadAction<string>) => {
      const walletAddress = action.payload;
      const positions = state.positions[walletAddress];
      
      if (positions) {
        const now = Date.now();
        const OPTIMISTIC_TIMEOUT = 30000; // 30 seconds
        
        // Remove optimistic positions older than timeout
        const filteredPositions = positions.filter(position => {
          if (position.isOptimistic && position.optimisticTimestamp) {
            const age = now - position.optimisticTimestamp;
            if (age > OPTIMISTIC_TIMEOUT) {
              return false;
            }
          }
          return true;
        });
        
        if (filteredPositions.length !== positions.length) {
          state.positions[walletAddress] = filteredPositions;
          
          // Update position count
          const realPositionCount = filteredPositions.filter(pos => !pos.isOptimistic).length;
          state.positionCounts[walletAddress] = realPositionCount;
        }
      }
    },

    // ✅ NEW: Mark position as closing optimistically for immediate UX feedback
    markPositionAsClosing: (state, action: PayloadAction<MarkPositionAsClosingPayload>) => {
      const { walletAddress, marketIndex, closingOptimisticId } = action.payload;
      
      if (!state.positions[walletAddress]) return;
      
      const position = state.positions[walletAddress].find(p => p.marketIndex === marketIndex);
      if (position && !position.isClosingOptimistically) {
        position.isClosingOptimistically = true;
        position.closingOptimisticId = closingOptimisticId;
        position.closingStartTime = Date.now();
        
      }
    },

    // Rollback optimistic position close on error
    rollbackPositionClose: (state, action: PayloadAction<RollbackPositionClosePayload>) => {
      const { walletAddress, marketIndex, closingOptimisticId } = action.payload;
      
      if (!state.positions[walletAddress]) return;
      
      const position = state.positions[walletAddress].find(p => 
        p.marketIndex === marketIndex && 
        p.closingOptimisticId === closingOptimisticId
      );
      
      if (position && position.isClosingOptimistically) {
        position.isClosingOptimistically = false;
        position.closingOptimisticId = undefined;
        position.closingStartTime = undefined;
        
      }
    },

    // Update position prices (for when stop loss/take profit are updated)
    updatePositionPrices: (state, action: PayloadAction<{
      walletAddress: string;
      marketIndex: number;
      stopLoss: number | null;
      takeProfit: number | null;
    }>) => {
      const { walletAddress, marketIndex, stopLoss, takeProfit } = action.payload;
      const positions = state.positions[walletAddress];
      
      if (positions) {
        const position = positions.find(p => p.marketIndex === marketIndex);
        if (position) {
          position.stopLossPrice = stopLoss;
          position.takeProfitPrice = takeProfit;
        }
      }
    },

    // Force refresh positions
    triggerPositionsRefresh: (state, action: PayloadAction<string>) => {
      const walletAddress = action.payload;
      // Reset last fetched to force refresh on next fetch
      state.lastFetched[walletAddress] = 0;
    },
    
    // Handle account deletion state clearing
    handleAccountDeletion: (state, action: PayloadAction<{ 
      deletedSubAccountId: number; 
      walletAddress: string; 
      txSignature: string; 
      message: string 
    }>) => {
      const { walletAddress } = action.payload;
      
      // Clear all positions and states for this wallet
      delete state.positions[walletAddress];
      delete state.loading[walletAddress];
      delete state.error[walletAddress];
      delete state.lastFetched[walletAddress];
      state.hasUserAccount[walletAddress] = false;
      // Clear TPSL orders cache
      delete state.tpslOrders[walletAddress];
      // ✅ NEW: Clear optimistic TPSL
      delete state.optimisticTPSL[walletAddress];
      // Clear simplified polling state
      delete state.positionCounts[walletAddress];
      delete state.isPollingActive[walletAddress];
      
      // ✅ NEW: Clear position close polling states
      Object.keys(state.positionClosePolling).forEach(key => {
        if (key.startsWith(`${walletAddress}:`)) {
          delete state.positionClosePolling[key];
        }
      });
      
      // Clear position closing states for this wallet
      Object.keys(state.positionClosingStates).forEach(key => {
        if (key.startsWith(`${walletAddress}:`)) {
          delete state.positionClosingStates[key];
        }
      });
      
      // Clear PnL modal if it belongs to this wallet
      if (state.pnlModal.walletAddress === walletAddress) {
        state.pnlModal = {
          isVisible: false,
          positionData: null,
          successMessage: null,
          sourceComponent: null,
          timestamp: null,
          walletAddress: null,
          displayMode: 'celebration',
          isRealizedPnL: false,
        };
      }
    },

    // ✅ NEW: Update position count for polling logic
    updatePositionCount: (state, action: PayloadAction<UpdatePositionCountPayload>) => {
      const { walletAddress, count } = action.payload;
      state.positionCounts[walletAddress] = count;
    },

    // ✅ NEW: Optimistic TPSL actions for immediate UI feedback
    addOptimisticTPSL: (state, action: PayloadAction<AddOptimisticTPSLPayload>) => {
      const { walletAddress, marketIndex, stopLossPrice, takeProfitPrice, optimisticId } = action.payload;
      
      if (!state.optimisticTPSL[walletAddress]) {
        state.optimisticTPSL[walletAddress] = [];
      }
      
      // Remove any existing optimistic TPSL for this market
      state.optimisticTPSL[walletAddress] = state.optimisticTPSL[walletAddress].filter(
        opt => opt.marketIndex !== marketIndex
      );
      
      // Add new optimistic TPSL
      state.optimisticTPSL[walletAddress].push({
        marketIndex,
        stopLossPrice,
        takeProfitPrice,
        optimisticId,
        status: 'placing',
        timestamp: Date.now(),
      });
      
      console.log(`✅ Added optimistic TPSL for market ${marketIndex}:`, { stopLossPrice, takeProfitPrice });
    },

    confirmOptimisticTPSL: (state, action: PayloadAction<ConfirmOptimisticTPSLPayload>) => {
      const { walletAddress, optimisticId, success, errorMessage } = action.payload;
      
      if (!state.optimisticTPSL[walletAddress]) return;
      
      const optimisticIndex = state.optimisticTPSL[walletAddress].findIndex(
        opt => opt.optimisticId === optimisticId
      );
      
      if (optimisticIndex !== -1) {
        if (success) {
          // Remove optimistic entry - real data will come from polling
          state.optimisticTPSL[walletAddress].splice(optimisticIndex, 1);
          console.log(`✅ Confirmed optimistic TPSL ${optimisticId}`);
        } else {
          // Mark as failed
          state.optimisticTPSL[walletAddress][optimisticIndex].status = 'failed';
          console.log(`❌ Failed optimistic TPSL ${optimisticId}:`, errorMessage);
        }
      }
    },

    updateOptimisticTPSLStatus: (state, action: PayloadAction<UpdateOptimisticTPSLStatusPayload>) => {
      const { walletAddress, optimisticId, status } = action.payload;
      
      if (!state.optimisticTPSL[walletAddress]) return;
      
      const optimistic = state.optimisticTPSL[walletAddress].find(
        opt => opt.optimisticId === optimisticId
      );
      
      if (optimistic) {
        optimistic.status = status;
      }
    },

    // ✅ NEW: Clean up stale optimistic TPSL entries
    cleanupStaleOptimisticTPSL: (state, action: PayloadAction<string>) => {
      const walletAddress = action.payload;
      
      if (!state.optimisticTPSL[walletAddress]) return;
      
      const now = Date.now();
      const OPTIMISTIC_TIMEOUT = 30000; // 30 seconds
      
      state.optimisticTPSL[walletAddress] = state.optimisticTPSL[walletAddress].filter(opt => {
        const age = now - opt.timestamp;
        return age <= OPTIMISTIC_TIMEOUT;
      });
    },

    // ✅ NEW: TPSL Orders caching actions
    cacheTPSLOrders: (state, action: PayloadAction<CacheTPSLOrdersPayload>) => {
      const { walletAddress, orders } = action.payload;
      
      state.tpslOrders[walletAddress] = {
        orders,
        loading: false,
        lastFetched: Date.now(),
        error: null,
      };
      
      // Cached TPSL orders
    },

    invalidateTPSLCache: (state, action: PayloadAction<InvalidateTPSLCachePayload>) => {
      const { walletAddress, reason } = action.payload;
      
      if (state.tpslOrders[walletAddress]) {
        state.tpslOrders[walletAddress].lastFetched = 0; // Force refresh on next fetch
      }
      
      // Invalidated TPSL cache
    },

    // ✅ SIMPLIFIED: Basic polling state  
    updatePollingActive: (state, action: PayloadAction<UpdatePollingActivePayload>) => {
      const { walletAddress, isActive } = action.payload;
      state.isPollingActive[walletAddress] = isActive;
    },

    // ✅ NEW: Position Close Polling Actions
    startPositionClosePolling: (state, action: PayloadAction<StartPositionClosePollingPayload>) => {
      const { walletAddress, marketIndex, closeInitiatedTimestamp } = action.payload;
      const pollingKey = `${walletAddress}:${marketIndex}`;
      
      // Create unique interval ID for tracking
      const intervalId = `poll_${walletAddress}_${marketIndex}_${Date.now()}`;
      
      state.positionClosePolling[pollingKey] = {
        marketIndex,
        isPolling: true,
        startTime: Date.now(),
        closeInitiatedTimestamp,
        intervalId,
        lastCheckedTimestamp: Date.now(),
        maxPollingDuration: 30000, // 30 seconds max
      };
      
      // Started position close polling
    },

    stopPositionClosePolling: (state, action: PayloadAction<StopPositionClosePollingPayload>) => {
      const { walletAddress, marketIndex, reason } = action.payload;
      const pollingKey = `${walletAddress}:${marketIndex}`;
      
      if (state.positionClosePolling[pollingKey]) {
        delete state.positionClosePolling[pollingKey];
        // Stopped position close polling
      }
    },

    // Clean up stale position close polling states
    cleanupStalePositionClosePolling: (state, action: PayloadAction<{ walletAddress: string }>) => {
      const { walletAddress } = action.payload;
      const now = Date.now();
      const STALE_THRESHOLD = 60000; // 60 seconds
      
      Object.keys(state.positionClosePolling).forEach(key => {
        if (key.startsWith(`${walletAddress}:`)) {
          const pollingState = state.positionClosePolling[key];
          const age = now - pollingState.startTime;
          
          if (age > STALE_THRESHOLD) {
            delete state.positionClosePolling[key];
            // Cleaned up stale position close polling
          }
        }
      });
    },

    // ✅ NEW: Enhanced PnL Modal Actions
    showPnLModal: (state, action: PayloadAction<ShowPnLModalPayload>) => {
      const { 
        walletAddress, 
        positionData, 
        successMessage, 
        sourceComponent,
        displayMode = 'celebration',
        isRealizedPnL = true
      } = action.payload;
      
      state.pnlModal = {
        isVisible: true,
        positionData,
        successMessage,
        sourceComponent,
        timestamp: Date.now(),
        walletAddress,
        displayMode,
        isRealizedPnL,
      };
    },

    hidePnLModal: (state) => {
      
      state.pnlModal = {
        isVisible: false,
        positionData: null,
        successMessage: null,
        sourceComponent: null,
        timestamp: null,
        walletAddress: null,
        displayMode: 'celebration',
        isRealizedPnL: false,
      };
    },

    clearPnLModal: (state) => {
      state.pnlModal = {
        isVisible: false,
        positionData: null,
        successMessage: null,
        sourceComponent: null,
        timestamp: null,
        walletAddress: null,
        displayMode: 'celebration',
        isRealizedPnL: false,
      };
    },

          // ✅ NEW: Initiate position close
      initiatePositionClose: (state, action: PayloadAction<InitiatePositionClosePayload>) => {
        const { walletAddress, marketIndex, positionData } = action.payload;
        const key = createClosingStateKey(walletAddress, marketIndex);
        
        state.positionClosingStates[key] = {
          state: PositionClosingState.INITIATING,
          marketIndex,
          direction: positionData.direction,
          market: positionData.market,
          startTime: Date.now(),
          positionData: {
            marketIndex: positionData.marketIndex,
            market: positionData.market,
            direction: positionData.direction,
            leverage: positionData.leverage,
            collateral: positionData.collateral,
            entryPrice: positionData.entryPrice,
            currentPrice: positionData.currentPrice,
            pnlValue: positionData.pnlValue,
            pnlPercentage: positionData.pnlPercentage,
            takeProfitPrice: positionData.takeProfitPrice,
            stopLossPrice: positionData.stopLossPrice,
            liquidationPrice: positionData.liquidationPrice,
            baseAssetAmount: positionData.baseAssetAmount,
            notionalValue: positionData.notionalValue,
          },
          confirmationAttempts: 0,
        };
      },

      // ✅ NEW: Update position closing state
      updatePositionClosingState: (state, action: PayloadAction<UpdatePositionClosingStatePayload>) => {
        const { walletAddress, marketIndex, state: newState, errorMessage } = action.payload;
        const key = createClosingStateKey(walletAddress, marketIndex);
        
        if (state.positionClosingStates[key]) {
          state.positionClosingStates[key].state = newState;
          if (errorMessage) {
            state.positionClosingStates[key].errorMessage = errorMessage;
          }
          if (newState === PositionClosingState.CONFIRMING) {
            state.positionClosingStates[key].confirmationAttempts = (state.positionClosingStates[key].confirmationAttempts || 0) + 1;
            state.positionClosingStates[key].lastConfirmationTime = Date.now();
          }
          
          // Clear closing state when confirmed
          if (newState === PositionClosingState.CONFIRMED) {
            delete state.positionClosingStates[key];
            return;
          }
        }
      },

      // ✅ NEW: Clean up stale position closing states
      cleanupStaleClosingStates: (state, action: PayloadAction<{ walletAddress: string; maxAgeMs?: number }>) => {
        const { walletAddress, maxAgeMs = 60000 } = action.payload; // Default 60 seconds
        const now = Date.now();
        let cleanedCount = 0;
        
        Object.keys(state.positionClosingStates).forEach(key => {
          if (key.startsWith(`${walletAddress}:`)) {
            const closingInfo = state.positionClosingStates[key];
            const age = now - closingInfo.startTime;
            
            if (age > maxAgeMs) {
              delete state.positionClosingStates[key];
              cleanedCount++;
            }
          }
        });
      },

      // ✅ ENHANCED: Confirm position close with celebration modal support
      confirmPositionClose: (state, action: PayloadAction<ConfirmPositionClosePayload>) => {
        try {
          const { 
            walletAddress, 
            marketIndex, 
            finalPositionData, 
            realizedPnL, 
            showCelebrationModal = true 
          } = action.payload;
          
          if (!walletAddress || marketIndex == null) {
            console.warn('⚠️ Invalid payload for confirmPositionClose');
            return;
          }
          
          const key = createClosingStateKey(walletAddress, marketIndex);
          
          // Clear position closing state
          if (state.positionClosingStates && state.positionClosingStates[key]) {
            delete state.positionClosingStates[key];
          }
          
          // ✅ NEW: Show celebration modal with realized PnL if requested
          if (showCelebrationModal && finalPositionData) {
            const celebrationPosition = {
              ...finalPositionData,
              pnlValue: realizedPnL ?? finalPositionData.pnlValue,
              pnlPercentage: finalPositionData.collateral > 0 
                ? ((realizedPnL ?? finalPositionData.pnlValue) / finalPositionData.collateral) * 100 
                : 0,
            };
            
            state.pnlModal = {
              isVisible: true,
              positionData: celebrationPosition,
              successMessage: `${finalPositionData.market} ${finalPositionData.direction} position closed successfully!`,
              sourceComponent: 'PositionPollingManager',
              timestamp: Date.now(),
              walletAddress,
              displayMode: 'celebration',
              isRealizedPnL: true,
            };
            
          }
        } catch (error) {
          console.error('❌ Error in confirmPositionClose reducer:', error);
        }
      },
  },
  extraReducers: (builder) => {
    // Fetch positions
    builder
      .addCase(fetchUserPositions.pending, (state, action) => {
        const { walletAddress, source = 'background', forceRefresh = false } = action.meta.arg;
        
        // Always set global loading for system tracking
        state.loading[walletAddress] = true;
        
        // Only set manual loading for user-initiated actions
        if (source === 'manual') {
          state.manualLoading[walletAddress] = true;
        }
        
        // Track fetch context for debugging and analytics
        state.lastFetchContext[walletAddress] = {
          source,
          timestamp: Date.now(),
          forceRefresh
        };
        
        state.error[walletAddress] = null;
        // Don't clear existing positions to prevent flicker
        // Keep showing cached data while loading new data
      })
      .addCase(fetchUserPositions.fulfilled, (state, action) => {
        const { walletAddress, positions, hasUserAccount, fromCache } = action.payload;
        
        
        // ✅ CRITICAL FIX: Smart merge to preserve optimistic positions during real data updates
        // This prevents the race condition where fetchUserPositions() would wipe out optimistic positions
        // before they could be confirmed by the polling system
        const existingPositions = state.positions[walletAddress] || [];
        const closingPositions = existingPositions.filter(pos => (pos as any).isClosing);
        const realPositions = positions; // New real positions from API
        
        // Clean up stale position closing states for markets where new positions are detected
        realPositions.forEach(realPos => {
          const key = createClosingStateKey(walletAddress, realPos.marketIndex);
          if (state.positionClosingStates[key]) {
            // Check if this is actually a stale closing state (position wasn't really closing)
            const hasClosingPosition = closingPositions.some(closingPos => 
              closingPos.marketIndex === realPos.marketIndex && 
              closingPos.direction === realPos.direction
            );
            
            if (!hasClosingPosition) {
              // No matching closing position - this is a stale closing state, clear it
              delete state.positionClosingStates[key];
            }
          }
        });
        
        // Check for successfully closed positions (marked as closing but not in blockchain response)
        // ✅ SMOOTH UX: Do NOT remove the closing card while close polling is active
        const successfullyClosedPositions: Position[] = [];
        closingPositions.forEach(closingPos => {
          const positionExistsInResponse = realPositions.some(realPos => 
            realPos.marketIndex === closingPos.marketIndex
          );
          
          if (!positionExistsInResponse) {
            const pollingKey = createClosingStateKey(walletAddress, closingPos.marketIndex);
            const isPollingActive = !!state.positionClosePolling[pollingKey]?.isPolling;
            
            // Only consider it closed if polling is NOT active anymore
            if (!isPollingActive) {
              successfullyClosedPositions.push(closingPos);
            }
          }
        });
        
        // Filter out successfully closed positions from the existing positions
        // ✅ SMOOTH UX: Keep positions with isClosing=true while polling is active to prevent flicker
        const remainingExistingPositions = existingPositions.filter(pos => {
          const wasSuccessfullyClosed = successfullyClosedPositions.some(closedPos =>
            closedPos.marketIndex === pos.marketIndex && 
            closedPos.direction === pos.direction
          );
          
          if (!wasSuccessfullyClosed) return true;
          
          const pollingKey = createClosingStateKey(walletAddress, (pos as any).marketIndex);
          const pollingState = state.positionClosePolling[pollingKey];
          const isPollingActive = !!pollingState?.isPolling;
          
          if (isPollingActive) {
            // ✅ FIX: Add time-based removal to prevent infinite loading cards
            const now = Date.now();
            const pollingDuration = now - pollingState.startTime;
            const maxShowTime = 35000; // Show loading card for max 35 seconds
            
            // If we've been showing the loading card too long, remove it
            if (pollingDuration > maxShowTime) {
              console.log(`🕰️ Removing loading card after ${pollingDuration}ms (timeout)`);
              return false;
            }
            
            return true; // Keep showing loading card
          }
          
          // If polling is not active, remove the card
          return false;
        });
        
        // Update the position arrays to exclude successfully closed positions
        const remainingOptimisticPositions = remainingExistingPositions.filter(pos => pos.isOptimistic);
        const remainingClosingPositions = remainingExistingPositions.filter(pos => (pos as any).isClosing);
        
        // Smart merge logic with position netting support for opposite direction orders
        const mergedPositions: Position[] = [];
        const usedOptimisticIndices = new Set<number>();
        
        // First, add all real positions (they take priority)
        realPositions.forEach(realPos => {
          // Check for exact match first (same direction)
          const exactMatchIndex = remainingOptimisticPositions.findIndex(optPos => 
            optPos.marketIndex === realPos.marketIndex && 
            optPos.direction === realPos.direction &&
            Math.abs(optPos.baseAssetAmount) > 0.001 // Ensure meaningful position size
          );
          
          if (exactMatchIndex !== -1) {
            // Exact match found - mark optimistic as used
            usedOptimisticIndices.add(exactMatchIndex);
          } else {
            // Check for position netting scenario (opposite direction optimistic position)
            const nettingOptimisticIndex = remainingOptimisticPositions.findIndex(optPos => 
              optPos.marketIndex === realPos.marketIndex && 
              optPos.direction !== realPos.direction && // Opposite direction
              Math.abs(optPos.baseAssetAmount) > 0.001
            );
            
            if (nettingOptimisticIndex !== -1) {
              // Position netting detected - Drift combined positions internally
              usedOptimisticIndices.add(nettingOptimisticIndex);
            }
          }
          
          // Don't add positions that are marked as closing and still exist
          const isMarkedAsClosing = remainingClosingPositions.some(closingPos =>
            closingPos.marketIndex === realPos.marketIndex && 
            closingPos.direction === realPos.direction
          );
          
          if (!isMarkedAsClosing) {
            // Only add positions that aren't in the process of being closed
            mergedPositions.push(realPos);
          } else {
            // Keep the closing position (with isClosing flag) instead of the fresh real position
            const closingPosition = remainingClosingPositions.find(closingPos =>
              closingPos.marketIndex === realPos.marketIndex && 
              closingPos.direction === realPos.direction
            );
            if (closingPosition) {
              mergedPositions.push(closingPosition);
            }
          }
        });
        
        // Handle orphaned optimistic positions with additional cleanup logic
        remainingOptimisticPositions.forEach((optPos, index) => {
          if (!usedOptimisticIndices.has(index)) {
            // Check if this optimistic position is orphaned due to position netting
            const hasRealPositionInSameMarket = realPositions.some(realPos => 
              realPos.marketIndex === optPos.marketIndex
            );
            
            if (!hasRealPositionInSameMarket) {
              // This optimistic position doesn't have a real counterpart yet - preserve it
              mergedPositions.unshift(optPos); // Add at beginning to maintain order
            }
          }
        });
        
        // ✅ CRITICAL UX: Always keep visibly "closing" positions while polling is active
        // If the real position disappeared from API but we still have a closing card, make sure it's included
        remainingClosingPositions.forEach((closingPos: any) => {
          const exists = mergedPositions.some(p =>
            p.marketIndex === closingPos.marketIndex &&
            (p as any).direction === (closingPos as any).direction
          );
          if (!exists) {
            mergedPositions.push(closingPos);
          }
        });
        
        
        state.positions[walletAddress] = mergedPositions;
        
        // ✅ CRITICAL FIX: Only update hasUserAccount if we have authoritative information
        // Don't override existing true state with potentially stale false state
        const currentAccountState = state.hasUserAccount[walletAddress];
        if (hasUserAccount || !currentAccountState) {
          // Only update if:
          // 1. We found account (hasUserAccount = true), OR
          // 2. Current state is false/undefined (safe to update)
          state.hasUserAccount[walletAddress] = hasUserAccount;
        } else {
          console.log(`⏭️ Preserving existing hasUserAccount state (${currentAccountState}) over potentially stale false result`);
        }
        
        // Update position count for polling logic
        // ✅ FIX: Exclude positions that are being closed/polled from count to prevent restart loops
        const realActivePositions = mergedPositions.filter(pos => {
          if (pos.isOptimistic) return false;
          
          // Check if this position is being closed via polling
          const pollingKey = `${walletAddress}:${pos.marketIndex}`;
          const isBeingPolledForClosure = !!state.positionClosePolling[pollingKey]?.isPolling;
          
          // Exclude positions that are actively being polled for closure
          if (isBeingPolledForClosure) return false;
          
          return true;
        });
        const oldCount = state.positionCounts[walletAddress] || 0;
        const newCount = realActivePositions.length;
        state.positionCounts[walletAddress] = newCount;
        
        // ✅ SIMPLIFIED: Notify simple poller of position count changes
        if (successfullyClosedPositions.length > 0 && oldCount !== newCount) {
          // Defer polling updates to avoid Redux state errors
          setTimeout(() => {
            try {
              const { simplePositionPoller } = require('@/shared/services/simplePositionPoller');
              if (newCount > 0) {
                simplePositionPoller.startPolling(walletAddress, newCount);
              } else {
                simplePositionPoller.stopPolling(walletAddress);
              }
            } catch (error) {
              console.error('Error syncing position count with SimplePoller:', error);
            }
          }, 0);
        }
        
        if (!fromCache) {
          state.lastFetched[walletAddress] = Date.now();
        }
        
        // Clear both loading states
        state.loading[walletAddress] = false;
        state.manualLoading[walletAddress] = false;
      })
      .addCase(fetchUserPositions.rejected, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        // Clear both loading states on error
        state.loading[walletAddress] = false;
        state.manualLoading[walletAddress] = false;
        state.error[walletAddress] = action.payload as string;
        // Keep existing positions on error to prevent data loss
      });

    // Close position
    builder
      .addCase(closePosition.pending, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        const marketIndex = action.meta.arg.marketIndex;
        
        // Mark specific position as closing to show appropriate UI
        const positions = state.positions[walletAddress];
        if (positions) {
          const position = positions.find(p => p.marketIndex === marketIndex);
          if (position) {
            // Add a closing flag to the position (we'll need to update the type)
            (position as any).isClosing = true;
          }
        }
        
        // Don't set global loading to true, just mark the specific position
      })
      .addCase(closePosition.fulfilled, (state, action) => {
        const { walletAddress, marketIndex } = action.payload;
        
        // Don't immediately remove position - mark as closing instead
        const positions = state.positions[walletAddress];
        if (positions) {
          const position = positions.find(p => p.marketIndex === marketIndex);
          if (position) {
            // Mark position as closing but keep it in state for polling to detect
            (position as any).isClosing = true;
          }
        }
        
        // ✅ NEW: Start position close polling immediately after successful close
        const closeInitiatedTimestamp = Date.now();
        const pollingKey = `${walletAddress}:${marketIndex}`;
        
        // Initialize polling state in Redux
        state.positionClosePolling[pollingKey] = {
          marketIndex,
          isPolling: true,
          startTime: closeInitiatedTimestamp,
          closeInitiatedTimestamp,
          intervalId: `poll_${walletAddress}_${marketIndex}_${closeInitiatedTimestamp}`,
          lastCheckedTimestamp: closeInitiatedTimestamp,
          maxPollingDuration: 30000, // 30 seconds max
        };
        
        console.log(`🚀 Position close successful - starting polling for market ${marketIndex}`);
        
        // ✅ NEW: Start actual polling service
        setTimeout(() => {
          try {
            const { positionClosePollingService } = require('@/shared/services/positionClosePollingService');
            positionClosePollingService.startPolling(walletAddress, marketIndex, closeInitiatedTimestamp);
          } catch (error) {
            console.error('❌ Failed to start position close polling service:', error);
          }
        }, 0);
        
        // Force cache invalidation to ensure fresh polling data
        state.lastFetched[walletAddress] = 0;
      })
      .addCase(closePosition.rejected, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        const marketIndex = action.meta.arg.marketIndex;
        
        // Remove closing flag on error
        const positions = state.positions[walletAddress];
        if (positions) {
          const position = positions.find(p => p.marketIndex === marketIndex);
          if (position) {
            delete (position as any).isClosing;
          }
        }
        
        state.error[walletAddress] = action.payload as string;
      });

    // ✅ NEW: TPSL Orders fetching
    builder
      .addCase(fetchTPSLOrders.pending, (state, action) => {
        const { walletAddress } = action.meta.arg;
        
        if (!state.tpslOrders[walletAddress]) {
          state.tpslOrders[walletAddress] = {
            orders: [],
            loading: false,
            lastFetched: 0,
            error: null,
          };
        }
        
        state.tpslOrders[walletAddress].loading = true;
        state.tpslOrders[walletAddress].error = null;
      })
      .addCase(fetchTPSLOrders.fulfilled, (state, action) => {
        const { walletAddress, orders, fromCache } = action.payload;
        
        if (!state.tpslOrders[walletAddress]) {
          state.tpslOrders[walletAddress] = {
            orders: [],
            loading: false,
            lastFetched: 0,
            error: null,
          };
        }
        
        state.tpslOrders[walletAddress].orders = orders;
        state.tpslOrders[walletAddress].loading = false;
        
        if (!fromCache) {
          state.tpslOrders[walletAddress].lastFetched = Date.now();
        }
        
        // Updated TPSL orders cache
        
        // ✅ CRITICAL FIX: Trigger position re-processing when TPSL orders are updated
        // This ensures positions get updated with fresh TPSL data
        if (orders.length > 0 && !fromCache) {
          // Don't immediately invalidate cache - let current optimistic state persist
          // The delayed refresh will naturally pick up the new TPSL data without disrupting optimistic state
        }
      })
      .addCase(fetchTPSLOrders.rejected, (state, action) => {
        const { walletAddress } = action.meta.arg;
        
        if (!state.tpslOrders[walletAddress]) {
          state.tpslOrders[walletAddress] = {
            orders: [],
            loading: false,
            lastFetched: 0,
            error: null,
          };
        }
        
        state.tpslOrders[walletAddress].loading = false;
        state.tpslOrders[walletAddress].error = action.payload as string;
        
        console.error(`❌ TPSL orders fetch failed for ${walletAddress.substring(0, 8)}...:`, action.payload);
      });

    // ✅ NEW: Position Close Polling
    builder
      .addCase(pollForClosedPosition.pending, (state, action) => {
        const { walletAddress, marketIndex } = action.meta.arg;
        const pollingKey = `${walletAddress}:${marketIndex}`;
        
        // Update last checked timestamp
        if (state.positionClosePolling[pollingKey]) {
          state.positionClosePolling[pollingKey].lastCheckedTimestamp = Date.now();
        }
      })
      .addCase(pollForClosedPosition.fulfilled, (state, action) => {
        const { walletAddress, marketIndex, foundEntry } = action.payload;
        
        if (foundEntry) {
          // Position close polling completed - found entry
          // Polling is stopped by the thunk itself when entry is found
        } else {
          // Continue polling - update timestamp
          const pollingKey = `${walletAddress}:${marketIndex}`;
          if (state.positionClosePolling[pollingKey]) {
            state.positionClosePolling[pollingKey].lastCheckedTimestamp = Date.now();
          }
        }
      })
      .addCase(pollForClosedPosition.rejected, (state, action) => {
        const { walletAddress, marketIndex } = action.meta.arg;
        console.warn(`⚠️ Position close polling error for market ${marketIndex}:`, action.payload);
        // Polling is stopped by the thunk itself on error
      });
  },
});

export const {
  setDriftServiceReady,
  clearPositions,
  clearAllPositions,
  updatePositionPrices,
  triggerPositionsRefresh,
  handleAccountDeletion,
  addOptimisticPosition,
  confirmOptimisticPosition,
  updateOptimisticStatus,
  cleanupStaleOptimisticPositions,
  // ✅ NEW: Optimistic position closing actions
  markPositionAsClosing,
  rollbackPositionClose,
  // ✅ NEW: Optimistic TPSL actions
  addOptimisticTPSL,
  confirmOptimisticTPSL,
  updateOptimisticTPSLStatus,
  cleanupStaleOptimisticTPSL,
  // ✅ NEW: TPSL Orders caching actions
  cacheTPSLOrders,
  invalidateTPSLCache,
  // ✅ SIMPLIFIED: Basic polling actions
  updatePositionCount,
  updatePollingActive,
  invalidatePositionsCache,
  // ✅ NEW: PnL Modal actions
  showPnLModal,
  hidePnLModal,
  clearPnLModal,
  // ✅ NEW: Position closing state actions
  initiatePositionClose,
  updatePositionClosingState,
  cleanupStaleClosingStates,
  confirmPositionClose,
  // ✅ NEW: Position close polling actions
  startPositionClosePolling,
  stopPositionClosePolling,
  cleanupStalePositionClosePolling,
} = perpsPositionsSlice.actions;

export default perpsPositionsSlice.reducer; 