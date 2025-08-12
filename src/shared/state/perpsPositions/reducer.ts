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
  UpdatePollingStatePayload,
  UpdateOrderTimestampPayload,
  PnLModalState,
  ShowPnLModalPayload,
  HidePnLModalPayload,
  InitiatePositionClosePayload,
  UpdatePositionClosingStatePayload,
  ConfirmPositionClosePayload,
  MarkPositionAsClosingPayload,
  RollbackPositionClosePayload
} from './types';
import { PollingState, PositionClosingState } from './pollingTypes';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { DriftMarket } from '@/shared/types/drift';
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

const initialState: PerpsPositionsState = {
  positions: {},
  loading: {},
  manualLoading: {}, // ✅ NEW: Manual loading state
  error: {},
  lastFetched: {},
  lastFetchContext: {}, // ✅ NEW: Fetch context tracking
  isDriftServiceReady: false,
  hasUserAccount: {},
  // ✅ NEW: Enhanced polling support
  positionCounts: {},
  pollingStates: {},
  lastOrderTimestamp: {},
  // ✅ NEW: Position Closing State Management
  positionClosingStates: {},
  // ✅ NEW: PnL Modal State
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

// Cache duration (2 minutes)
const CACHE_DURATION = 2 * 60 * 1000;

// Helper to check if cache is valid
const isCacheValid = (lastFetched: number): boolean => {
  return Date.now() - lastFetched < CACHE_DURATION;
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
      const isCriticalSource = source === 'drift_ready' || source === 'initial';
      if (!forceRefresh && !isCriticalSource && positionsState.lastFetched[walletAddress]) {
        if (isCacheValid(positionsState.lastFetched[walletAddress])) {
          console.log('✅ Using cached positions data (cache is still valid)');
          return {
            walletAddress,
            positions: positionsState.positions[walletAddress] || [],
            hasUserAccount: positionsState.hasUserAccount[walletAddress] || false,
            fromCache: true,
          };
        } else {
          console.log('🔄 Cache expired, fetching fresh data');
        }
      } else if (forceRefresh) {
        console.log('🔄 Force refresh requested, bypassing cache');
      } else if (isCriticalSource) {
        console.log(`🔄 Critical source (${source}) - bypassing cache for fresh data`);
      } else {
        console.log('🔄 No cache found, fetching fresh data');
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
        console.log('Drift service not available or timeout:', (error as Error).message);
        return {
          walletAddress,
          positions: [],
          hasUserAccount: false,
          fromCache: false,
        };
      }

      if (!driftService) {
        console.log('Drift service not available');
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
          console.log('No valid active subaccount for positions fetch (cached result)');
          return {
            walletAddress,
            positions: [],
            hasUserAccount: false,
            fromCache: false,
          };
        }
        
        // If no cached result or cache indicates we should fetch, proceed with validation
        if (!cachedResult || shouldFetch) {
          console.log('🔍 No cached verification result for positions fetch, proceeding');
        }
      } catch (validationError) {
        console.warn('⚠️ Cache validation failed, falling back to general account check:', validationError);
      }

      // Check if user has account (fallback validation)
      const hasUserAccount = await driftService.hasUserAccount();
      
      if (!hasUserAccount) {
        console.log('No drift user account');
        return {
          walletAddress,
          positions: [],
          hasUserAccount: false,
          fromCache: false,
        };
      }

      console.log('🔍 Fetching user positions...');

      // ✅ ENHANCED: Get active perpetual positions with robust error handling
      let perpPositions;
      let user;
      try {
        user = driftService.getUser();
        
        // Double-check that the user actually exists before calling methods on it
        const userExists = await user.exists();
        if (!userExists) {
          console.log('❌ User account does not exist at fetch time, returning empty positions');
          return {
            walletAddress,
            positions: [],
            hasUserAccount: false,
            fromCache: false,
          };
        }
        
        perpPositions = user.getActivePerpPositions();
        console.log(`📊 Found ${perpPositions.length} perpetual positions from DriftService`);
      } catch (error) {
        console.error('❌ Error fetching positions:', error);
        
        // Check if this is the "DriftClient has no user" error
        const errorMessage = error instanceof Error ? error.message : String(error);
        if (errorMessage.includes('DriftClient has no user') || errorMessage.includes('user account')) {
          console.log('❌ No user account error detected, returning empty positions');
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
            console.log(`⚠️ No perp market found for index ${marketIndex}`);
            return null;
          }

          // ✅ PRECISION FIX: Keep BN precise for TPSL, convert to number for UI display
          const baseAssetAmountPrecise = position.baseAssetAmount; // Keep original BN
          const baseAssetAmount = convertToNumber(position.baseAssetAmount, new BN(1e9)); // For display only
          const quoteAssetAmount = convertToNumber(position.quoteAssetAmount, QUOTE_PRECISION);

          console.log(`📈 Position ${marketIndex}: baseAsset=${baseAssetAmount}, quoteAsset=${quoteAssetAmount}`);
          
          // 🔍 LOG: Raw position data from Drift SDK with precision tracking
          console.log(`🔍 PerpsPositions.fetchUserPositions - Raw position data from Drift SDK:`, {
            marketIndex,
            baseAssetAmountRaw: position.baseAssetAmount.toString(),
            baseAssetAmountHuman: baseAssetAmount,
            baseAssetAmountPrecise: baseAssetAmountPrecise.toString(), // ✅ NEW: Track precise BN
            precisionPreserved: 'BN kept for TPSL accuracy',
            quoteAssetAmountRaw: position.quoteAssetAmount.toString(),
            quoteAssetAmountHuman: quoteAssetAmount,
            fromDriftSDK: 'getActivePerpPositions()'
          });

          // CRITICAL: Filter out positions with zero or very small base asset amounts
          // ✅ FIX: Don't filter positions during closing process - they might have zero base but existing quote
          if (Math.abs(baseAssetAmount) < 0.0001) {
            // Check if this position is being closed - if so, keep it for proper close detection
            const isBeingClosed = Math.abs(quoteAssetAmount) > 0.01; // Has remaining quote amount
            
            if (isBeingClosed) {
              console.log(`⚠️ Position ${marketIndex} has zero base but existing quote (${quoteAssetAmount}) - likely being closed, keeping for verification`);
              // Don't filter out - let the closing logic handle this position
            } else {
              console.log(`❌ Skipping position ${marketIndex} - base asset amount too small: ${baseAssetAmount}`);
              return null;
            }
          }

          // Also check for positions that are effectively closed (both base and quote are minimal)
          if (Math.abs(baseAssetAmount) < 0.0001 && Math.abs(quoteAssetAmount) < 0.01) {
            console.log(`❌ Skipping position ${marketIndex} - both base (${baseAssetAmount}) and quote (${quoteAssetAmount}) amounts too small`);
            return null;
          }

          // Get oracle price data for accurate calculations
          const oracleInfo = driftService.getDriftClient().getOracleDataForPerpMarket(marketIndex);
          if (!oracleInfo?.price) {
            console.log(`⚠️ No valid oracle price for market ${marketIndex}`);
            return null;
          }

          const currentPrice = convertToNumber(oracleInfo.price, PRICE_PRECISION);
          const direction = baseAssetAmount > 0 ? 'LONG' : 'SHORT';

          // Use Drift SDK methods for accurate calculations
          const entryPriceBN = calculateEntryPrice(position);
          const entryPrice = convertToNumber(entryPriceBN, PRICE_PRECISION);

          // ✅ CENTRALIZED: Get accurate unrealized PnL from DriftService (includes funding)
          const unrealizedPnlBN = await driftService.getUnrealizedPerpPnl(marketIndex);
          const pnlValue = convertToNumber(unrealizedPnlBN, QUOTE_PRECISION);
          console.log('///////////////////////////////////////', pnlValue);

          // Get accurate position value and leverage from Drift SDK
          const positionValueBN = user.getPerpPositionValue(marketIndex, oracleInfo);
          
          const notionalValue = convertToNumber(positionValueBN, QUOTE_PRECISION);
          const leverageBN = user.getLeverage();
          const leverage = leverageBN.toNumber() / TEN_THOUSAND.toNumber();
          console.log("--------------------------------", leverage);
          // Calculate PnL percentage based on used collateral (notional / leverage)
          const usedCollateral = Math.abs(notionalValue) / leverage;
          const pnlPercentage = notionalValue > 0 ? (pnlValue / usedCollateral) * 100 : 0;
          
          // 🔍 LOG: Centralized calculations with funding PnL included
          console.log(`🔍 PerpsPositions.fetchUserPositions - CENTRALIZED calculations with FUNDING:`, {
            marketIndex,
            entryPriceFromSDK: entryPrice,
            entryPriceMethod: 'calculateEntryPrice(position)',
            direction: direction,
            directionLogic: 'baseAssetAmount > 0 ? LONG : SHORT',
            pnlValueFromService: pnlValue,
            pnlMethod: 'driftService.getUnrealizedPerpPnl(marketIndex) [INCLUDES FUNDING]',
            pnlPercentageCalculated: pnlPercentage,
            pnlPercentageFormula: '(pnlValue / usedCollateral) * 100',
            usedCollateral: usedCollateral,
            usedCollateralFormula: 'notionalValue / leverage',
            leverageFromSDK: leverage,
            leverageMethod: 'user.getLeverage() / TEN_THOUSAND',
            notionalValueFromSDK: notionalValue,
            notionalMethod: 'user.getPerpPositionValue(marketIndex, oracleInfo)',
            currentPriceFromOracle: currentPrice,
            centralized: true,
            includesFunding: true
          });

          // Get actual stop loss and take profit orders for this position
          let actualStopLossPrice = null;
          let actualTakeProfitPrice = null;
          let stopLossOrderId = 0;
          let takeProfitOrderId = 0;

          try {
            // Use API to get orders since it shows trigger orders more reliably
            const ordersResponse = await driftService.getUserOrdersFromApi('perp');
            const apiOrders = ordersResponse?.records || [];
            
            console.log(`🔍 Checking ${apiOrders.length} API orders for position ${marketIndex}`);
            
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

            console.log(`📊 Found ${relevantOrders.length} relevant trigger orders:`, relevantOrders.map((o: any) => ({
              orderId: o.orderId,
              direction: o.direction,
              triggerPrice: o.triggerPrice,
              triggerCondition: o.triggerCondition,
              orderType: o.orderType,
              status: o.status,
              lastActionStatus: o.lastActionStatus,
              reduceOnly: o.reduceOnly
            })));

            for (const order of relevantOrders) {
              const triggerPrice = parseFloat((order as any).triggerPrice);
              const orderId = (order as any).orderId;
              const isLongPosition = baseAssetAmount > 0;
              const orderDirection = (order as any).direction; // "long" or "short"
              const triggerCondition = (order as any).triggerCondition; // "above" or "below"

              console.log(`🔍 Analyzing order ${orderId}:`, {
                triggerPrice,
                isLongPosition,
                currentPrice,
                orderDirection,
                triggerCondition
              });

              // Check if this is a closing order for the position
              const isClosingOrder = (isLongPosition && orderDirection === 'short') || (!isLongPosition && orderDirection === 'long');
              
              if (isClosingOrder) {
                console.log(`🔍 This is a closing order for ${isLongPosition ? 'LONG' : 'SHORT'} position`);
                
                // --- CORRECTED LOGIC ---
                // Use triggerCondition for accurate identification, not current price.
                if (isLongPosition) {
                  // For a LONG position, a SHORT order triggered BELOW is a STOP LOSS.
                  if (triggerCondition === 'below') {
                    if (!actualStopLossPrice || orderId > stopLossOrderId) {
                      actualStopLossPrice = triggerPrice;
                      stopLossOrderId = orderId;
                      console.log(`📉 Set SL for LONG: $${triggerPrice.toFixed(3)} (Order ${orderId})`);
                    }
                  // For a LONG position, a SHORT order triggered ABOVE is a TAKE PROFIT.
                  } else if (triggerCondition === 'above') {
                    if (!actualTakeProfitPrice || orderId > takeProfitOrderId) {
                      actualTakeProfitPrice = triggerPrice;
                      takeProfitOrderId = orderId;
                      console.log(`📈 Set TP for LONG: $${triggerPrice.toFixed(3)} (Order ${orderId})`);
                    }
                  }
                } else { // This is a SHORT position
                  // For a SHORT position, a LONG order triggered ABOVE is a STOP LOSS.
                  if (triggerCondition === 'above') {
                    if (!actualStopLossPrice || orderId > stopLossOrderId) {
                      actualStopLossPrice = triggerPrice;
                      stopLossOrderId = orderId;
                      console.log(`📈 Set SL for SHORT: $${triggerPrice.toFixed(3)} (Order ${orderId})`);
                    }
                  // For a SHORT position, a LONG order triggered BELOW is a TAKE PROFIT.
                  } else if (triggerCondition === 'below') {
                    if (!actualTakeProfitPrice || orderId > takeProfitOrderId) {
                      actualTakeProfitPrice = triggerPrice;
                      takeProfitOrderId = orderId;
                      console.log(`📉 Set TP for SHORT: $${triggerPrice.toFixed(3)} (Order ${orderId})`);
                    }
                  }
                }
              }
            }

            console.log(`✅ Final results for position ${marketIndex}:`, {
              actualStopLossPrice,
              actualTakeProfitPrice,
              stopLossOrderId,
              takeProfitOrderId
            });

          } catch (error) {
            console.warn(`⚠️ Could not fetch trigger orders for position ${marketIndex}:`, error);
          }

          // Get actual liquidation price from Drift's margin calculations
          const liquidationPrice = await driftService.getLiquidationPrice(marketIndex);

          // Get market symbol from Drift service
          const marketSymbol = getMarketSymbol(marketIndex, driftService);
          
          console.log(`✅ Valid position ${marketIndex}: ${direction} ${Math.abs(baseAssetAmount).toFixed(4)} ${marketSymbol}`);
          
          if (liquidationPrice) {
            console.log(`🎯 Liquidation price: $${liquidationPrice.toFixed(3)}`);
          } else {
            console.log(`⚠️ Could not calculate liquidation price for position ${marketIndex}`);
          }

          // 🔍 LOG: Final position object stored in Redux state
          const finalPosition = {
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
            baseAssetAmountPrecise: baseAssetAmountPrecise.toString(), // ✅ PRECISION FIX: Store BN as string for Redux
            notionalValue,
          };
          
          console.log(`🔍 PerpsPositions.fetchUserPositions - Final position object for Redux:`, {
            marketIndex,
            finalPosition,
            dataFlow: 'Centralized DriftService (with funding) → Position calculations → Redux state',
            includesFunding: true
          });
          
          return finalPosition;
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

      // ✅ OPTIMIZED: Use parallel TPSL cancellation for balanced performance
      const closeResult = await driftService.closePosition(marketIndex, 'parallel');
      console.log('✅ Position closed with optimized TPSL cancellation:', {
        positionClosed: !!closeResult.positionResult,
        tpslCancelled: closeResult.tpslCancellation.cancelledCount,
        tpslSuccess: closeResult.tpslCancellation.success
      });

      return {
        walletAddress,
        marketIndex,
        result: closeResult.positionResult, // Extract position result for backward compatibility
        tpslCancellation: closeResult.tpslCancellation, // Include TPSL cancellation info
        positionFeedback, // ✅ NEW: Include position data for immediate feedback
      };

    } catch (error: any) {
      console.error('Error closing position:', error);
      return rejectWithValue(error.message || 'An error occurred while closing the position');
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
        
        console.log(`✅ Extracted market symbol for index ${marketIndex}: "${cleanSymbol}"`);
        return cleanSymbol;
      }
    }
  } catch (error) {
    console.warn(`Failed to get market symbol for index ${marketIndex}:`, error);
  }
  
  // Try centralized market mapping first
  const centralizedSymbol = getBaseSymbolByMarketIndex(marketIndex);
  if (centralizedSymbol) {
    console.log(`📋 Using centralized symbol for market index ${marketIndex}: ${centralizedSymbol}`);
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
  
  console.log(`📋 Using legacy fallback symbol for market index ${marketIndex}: ${legacyMarketMap[marketIndex] || 'UNKNOWN'}`);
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
      
      console.log('✅ Added optimistic position:', {
        walletAddress,
        marketIndex: position.marketIndex,
        direction: position.direction,
        optimisticId: position.optimisticId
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
          console.log('✅ Confirmed optimistic position with real data:', optimisticId);
        } else {
          // Remove optimistic position (order failed or cancelled)
          state.positions[walletAddress].splice(optimisticIndex, 1);
          console.log('✅ Removed failed optimistic position:', optimisticId);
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
        console.log('✅ Updated optimistic position status:', { optimisticId, status });
      }
    },

    // ✅ NEW: Invalidate positions cache to force fresh fetch
    invalidatePositionsCache: (state, action: PayloadAction<{ walletAddress: string; reason?: string }>) => {
      const { walletAddress, reason = 'Manual invalidation' } = action.payload;
      
      // Clear the lastFetched timestamp to bypass cache on next fetch
      if (state.lastFetched[walletAddress]) {
        console.log(`🗑️ Invalidating positions cache for ${walletAddress} - Reason: ${reason}`);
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
      // ✅ Clear new polling-related state
      delete state.positionCounts[walletAddress];
      delete state.pollingStates[walletAddress];
      delete state.lastOrderTimestamp[walletAddress];
      
      // ✅ Clear position closing states for this wallet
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
      // ✅ Clear new polling-related state
      state.positionCounts = {};
      state.pollingStates = {};
      state.lastOrderTimestamp = {};
      // ✅ Clear position closing states
      state.positionClosingStates = {};
      // ✅ Clear PnL modal state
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
              console.log(`🧹 Removing stale optimistic position: ${position.optimisticId} (${age}ms old)`);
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
          
          console.log(`🧹 Cleaned up stale optimistic positions for ${walletAddress}, ${filteredPositions.length} remaining`);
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
        
        console.log('✅ Marked position as closing optimistically:', {
          walletAddress: walletAddress.substring(0, 8) + '...',
          marketIndex,
          market: position.market,
          direction: position.direction,
          closingOptimisticId
        });
      }
    },

    // ✅ NEW: Rollback optimistic position close on error
    rollbackPositionClose: (state, action: PayloadAction<RollbackPositionClosePayload>) => {
      const { walletAddress, marketIndex, closingOptimisticId, errorMessage } = action.payload;
      
      if (!state.positions[walletAddress]) return;
      
      const position = state.positions[walletAddress].find(p => 
        p.marketIndex === marketIndex && 
        p.closingOptimisticId === closingOptimisticId
      );
      
      if (position && position.isClosingOptimistically) {
        position.isClosingOptimistically = false;
        position.closingOptimisticId = undefined;
        position.closingStartTime = undefined;
        
        console.log('🔄 Rolled back optimistic position close:', {
          walletAddress: walletAddress.substring(0, 8) + '...',
          marketIndex,
          market: position.market,
          direction: position.direction,
          closingOptimisticId,
          errorMessage
        });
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
    
    // ✅ NEW: Handle account deletion state clearing
    handleAccountDeletion: (state, action: PayloadAction<{ 
      deletedSubAccountId: number; 
      walletAddress: string; 
      txSignature: string; 
      message: string 
    }>) => {
      const { deletedSubAccountId, walletAddress, txSignature, message } = action.payload;
      console.log(`🗑️ Redux PerpsPositions: Handling account deletion for subaccount ${deletedSubAccountId}:`, message);
      
      // Clear all positions and states for this wallet
      delete state.positions[walletAddress];
      delete state.loading[walletAddress];
      delete state.error[walletAddress];
      delete state.lastFetched[walletAddress];
      state.hasUserAccount[walletAddress] = false;
      // ✅ Clear new polling-related state
      delete state.positionCounts[walletAddress];
      delete state.pollingStates[walletAddress];
      delete state.lastOrderTimestamp[walletAddress];
      
      // ✅ Clear position closing states for this wallet
      Object.keys(state.positionClosingStates).forEach(key => {
        if (key.startsWith(`${walletAddress}:`)) {
          delete state.positionClosingStates[key];
        }
      });
      
      // ✅ Clear PnL modal if it belongs to this wallet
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
      
      console.log('🗑️ Redux PerpsPositions: Account deletion state cleared', {
        deletedSubAccountId,
        walletAddress,
        hasUserAccount: state.hasUserAccount[walletAddress],
        txSignature
      });
    },

    // ✅ NEW: Update position count for polling logic
    updatePositionCount: (state, action: PayloadAction<UpdatePositionCountPayload>) => {
      const { walletAddress, count } = action.payload;
      state.positionCounts[walletAddress] = count;
      console.log(`📊 Updated position count for ${walletAddress}: ${count}`);
    },

    // ✅ NEW: Update polling state
    updatePollingState: (state, action: PayloadAction<UpdatePollingStatePayload>) => {
      const { walletAddress, state: pollingState } = action.payload;
      state.pollingStates[walletAddress] = pollingState;
      console.log(`🔄 Updated polling state for ${walletAddress}: ${pollingState}`);
    },

    // ✅ NEW: Update order timestamp
    updateOrderTimestamp: (state, action: PayloadAction<UpdateOrderTimestampPayload>) => {
      const { walletAddress, timestamp } = action.payload;
      state.lastOrderTimestamp[walletAddress] = timestamp;
      console.log(`📝 Updated order timestamp for ${walletAddress}: ${new Date(timestamp).toISOString()}`);
    },

    // ✅ NEW: Enhanced PnL Modal Actions
    showPnLModal: (state, action: PayloadAction<ShowPnLModalPayload>) => {
      const { 
        walletAddress, 
        positionData, 
        successMessage, 
        sourceComponent,
        displayMode = 'celebration',
        isRealizedPnL = true,
        delayMs = 0
      } = action.payload;
      
      // ✅ NEW: Enhanced modal state with display mode tracking
      const modalState = {
        isVisible: true,
        positionData,
        successMessage,
        sourceComponent,
        timestamp: Date.now(),
        walletAddress,
        displayMode,
        isRealizedPnL,
      };
      
      // ✅ NEW: Apply delay if specified (for proper data flow)
      if (delayMs > 0) {
        // Note: In a real implementation, we'd use middleware for async delays
        // For now, we'll set the state immediately and handle delay in components
        console.log(`⏱️ Redux: PnL modal scheduled with ${delayMs}ms delay`);
      }
      
      state.pnlModal = modalState;
      
      console.log('🎉 Redux: Enhanced PnL modal shown:', {
        market: positionData.market,
        direction: positionData.direction,
        pnlValue: positionData.pnlValue,
        sourceComponent,
        walletAddress,
        displayMode,
        isRealizedPnL,
        delayMs,
      });
    },

    hidePnLModal: (state, action: PayloadAction<HidePnLModalPayload>) => {
      const { walletAddress } = action.payload;
      
      // Log the closure for debugging
      console.log('🎯 Redux: PnL modal hidden by user action:', {
        wasVisible: state.pnlModal.isVisible,
        walletAddress: walletAddress || 'any',
        previousData: state.pnlModal.positionData ? {
          market: state.pnlModal.positionData.market,
          direction: state.pnlModal.positionData.direction
        } : null
      });
      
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
      console.log('🧹 Redux: PnL modal cleared (cleanup action)');
      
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
        console.log(`🔄 Initiating position close for market ${marketIndex} wallet ${walletAddress.substring(0, 8)}`);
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
          
          // ✅ NEW: Clear closing state when confirmed
          if (newState === PositionClosingState.CONFIRMED) {
            delete state.positionClosingStates[key];
            console.log(`✅ Cleared position closing state for market ${marketIndex} (marked as confirmed)`);
            return;
          }
        }
        console.log(`🔄 Updated position closing state for market ${marketIndex}: ${newState}`);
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
              console.log(`🧹 Cleaned up stale closing state: ${key} (age: ${Math.round(age/1000)}s)`);
            }
          }
        });
        
        if (cleanedCount > 0) {
          console.log(`🧹 Cleaned up ${cleanedCount} stale position closing states for ${walletAddress.substring(0, 8)}...`);
        }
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
          
          // ✅ Clear position closing state
          if (state.positionClosingStates && state.positionClosingStates[key]) {
            delete state.positionClosingStates[key];
            console.log(`✅ Confirmed position close for market ${marketIndex} wallet ${walletAddress.substring(0, 8)}...`);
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
            
            console.log('🎉 Redux: Celebration modal triggered for confirmed close:', {
              market: finalPositionData.market,
              direction: finalPositionData.direction,
              realizedPnL: realizedPnL ?? finalPositionData.pnlValue,
              isFromPolling: true,
            });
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
        
        // ✅ NEW: Only set manual loading for user-initiated actions
        if (source === 'manual') {
          state.manualLoading[walletAddress] = true;
        }
        
        // ✅ NEW: Track fetch context for debugging and analytics
        state.lastFetchContext[walletAddress] = {
          source,
          timestamp: Date.now(),
          forceRefresh
        };
        
        state.error[walletAddress] = null;
        // ✅ IMPORTANT: Don't clear existing positions to prevent flicker
        // Keep showing cached data while loading new data
      })
      .addCase(fetchUserPositions.fulfilled, (state, action) => {
        const { walletAddress, positions, hasUserAccount, fromCache } = action.payload;
        
        // 🔍 LOG: Positions data being stored in Redux state
        console.log(`🔍 PerpsPositions.reducer.fulfilled - Storing positions in Redux:`, {
          walletAddress,
          positionsCount: positions.length,
          hasUserAccount,
          fromCache,
          positions: positions.map(pos => ({
            marketIndex: pos.marketIndex,
            market: pos.market,
            direction: pos.direction,
            pnlValue: pos.pnlValue,
            collateral: pos.collateral,
            leverage: pos.leverage,
            entryPrice: pos.entryPrice,
            currentPrice: pos.currentPrice,
            liquidationPrice: pos.liquidationPrice,
            baseAssetAmount: pos.baseAssetAmount
          })),
          dataFlow: 'Drift SDK → Reducer calculations → Redux state storage'
        });
        
        // ✅ CRITICAL FIX: Smart merge to preserve optimistic positions during real data updates
        // This prevents the race condition where fetchUserPositions() would wipe out optimistic positions
        // before they could be confirmed by the polling system
        const existingPositions = state.positions[walletAddress] || [];
        const optimisticPositions = existingPositions.filter(pos => pos.isOptimistic);
        const closingPositions = existingPositions.filter(pos => (pos as any).isClosing);
        const realPositions = positions; // New real positions from API
        
        // ✅ NEW: Clean up stale position closing states for markets where new positions are detected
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
              console.log(`🧹 Clearing stale closing state for market ${realPos.marketIndex} (new position detected without corresponding closing position)`);
              delete state.positionClosingStates[key];
            }
          }
        });
        
        // ✅ NEW: Check for successfully closed positions (marked as closing but not in blockchain response)
        const successfullyClosedPositions: Position[] = [];
        closingPositions.forEach(closingPos => {
          const stillExists = realPositions.some(realPos => 
            realPos.marketIndex === closingPos.marketIndex && 
            realPos.direction === closingPos.direction &&
            Math.abs(realPos.baseAssetAmount) > 0.001 // More than 0.001 tokens
          );
          
          // ✅ NEW: More robust closure detection - require position to be completely absent
          // Don't just check baseAssetAmount, require the position to not exist at all in the response
          const positionExistsInResponse = realPositions.some(realPos => 
            realPos.marketIndex === closingPos.marketIndex
          );
          
          if (!positionExistsInResponse) {
            // Only consider it closed if the market position doesn't exist at all
            successfullyClosedPositions.push(closingPos);
            console.log('✅ Position successfully closed - market completely absent from blockchain:', {
              marketIndex: closingPos.marketIndex,
              direction: closingPos.direction,
              market: closingPos.market
            });
          } else {
            // ✅ FIX: Position still exists in response - check if it's actually meaningful
            const remainingPosition = realPositions.find(realPos => 
              realPos.marketIndex === closingPos.marketIndex && 
              realPos.direction === closingPos.direction
            );
            
            if (remainingPosition && Math.abs(remainingPosition.baseAssetAmount) < 0.001) {
              // Very small position size - might be dust or temporary state, keep as closing for now
              console.log('⚠️ Position shows very small size, keeping as closing for additional verification:', {
                marketIndex: closingPos.marketIndex,
                direction: closingPos.direction,
                baseAssetAmount: remainingPosition.baseAssetAmount
              });
            } else if (!stillExists) {
              // Position direction doesn't match but market exists - this is likely a new position
              console.log('ℹ️ Different position direction detected, not a close:', {
                marketIndex: closingPos.marketIndex,
                closingDirection: closingPos.direction,
                newPositions: realPositions.filter(p => p.marketIndex === closingPos.marketIndex)
              });
            }
          }
        });
        
        // ✅ NEW: Filter out successfully closed positions from the existing positions
        const remainingExistingPositions = existingPositions.filter(pos => {
          const wasSuccessfullyClosed = successfullyClosedPositions.some(closedPos =>
            closedPos.marketIndex === pos.marketIndex && 
            closedPos.direction === pos.direction
          );
          return !wasSuccessfullyClosed;
        });
        
        // Update the position arrays to exclude successfully closed positions
        const remainingOptimisticPositions = remainingExistingPositions.filter(pos => pos.isOptimistic);
        const remainingClosingPositions = remainingExistingPositions.filter(pos => (pos as any).isClosing);
        
        // ✅ ENHANCED: Smart merge logic with position netting support for opposite direction orders
        const mergedPositions: Position[] = [];
        const usedOptimisticIndices = new Set<number>();
        
        // First, add all real positions (they take priority)
        realPositions.forEach(realPos => {
          // ✅ ENHANCED: Check for exact match first (same direction)
          const exactMatchIndex = remainingOptimisticPositions.findIndex(optPos => 
            optPos.marketIndex === realPos.marketIndex && 
            optPos.direction === realPos.direction &&
            Math.abs(optPos.baseAssetAmount) > 0.001 // Ensure meaningful position size
          );
          
          if (exactMatchIndex !== -1) {
            // Exact match found - mark optimistic as used
            usedOptimisticIndices.add(exactMatchIndex);
            console.log('✅ Replacing optimistic position with exact match:', {
              optimistic: remainingOptimisticPositions[exactMatchIndex].optimisticId,
              real: { marketIndex: realPos.marketIndex, direction: realPos.direction }
            });
          } else {
            // ✅ NEW: Check for position netting scenario (opposite direction optimistic position)
            const nettingOptimisticIndex = remainingOptimisticPositions.findIndex(optPos => 
              optPos.marketIndex === realPos.marketIndex && 
              optPos.direction !== realPos.direction && // Opposite direction
              Math.abs(optPos.baseAssetAmount) > 0.001
            );
            
            if (nettingOptimisticIndex !== -1) {
              // Position netting detected - Drift combined positions internally
              usedOptimisticIndices.add(nettingOptimisticIndex);
              console.log('🔄 Position netting detected - removing opposite direction optimistic position:', {
                optimistic: {
                  id: remainingOptimisticPositions[nettingOptimisticIndex].optimisticId,
                  direction: remainingOptimisticPositions[nettingOptimisticIndex].direction,
                  marketIndex: remainingOptimisticPositions[nettingOptimisticIndex].marketIndex
                },
                real: { 
                  marketIndex: realPos.marketIndex, 
                  direction: realPos.direction,
                  baseAssetAmount: realPos.baseAssetAmount
                },
                explanation: 'Drift Protocol netted positions internally, optimistic position cleaned up'
              });
            }
          }
          
          // ✅ NEW: Don't add positions that are marked as closing and still exist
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
              console.log('🔄 Keeping closing position in state for UI feedback:', {
                marketIndex: closingPosition.marketIndex,
                direction: closingPosition.direction
              });
            }
          }
        });
        
        // ✅ ENHANCED: Handle orphaned optimistic positions with additional cleanup logic
        remainingOptimisticPositions.forEach((optPos, index) => {
          if (!usedOptimisticIndices.has(index)) {
            // Check if this optimistic position is orphaned due to position netting
            const hasRealPositionInSameMarket = realPositions.some(realPos => 
              realPos.marketIndex === optPos.marketIndex
            );
            
            if (hasRealPositionInSameMarket) {
              // ✅ FIX: Orphaned optimistic position due to netting - remove it
              console.log('🧹 Removing orphaned optimistic position due to position netting:', {
                optimisticId: optPos.optimisticId,
                marketIndex: optPos.marketIndex,
                direction: optPos.direction,
                reason: 'Real position exists in same market but different direction - likely netted by Drift'
              });
              // Don't add this optimistic position to merged array
            } else {
              // This optimistic position doesn't have a real counterpart yet - preserve it
              mergedPositions.unshift(optPos); // Add at beginning to maintain order
              console.log('✅ Preserving unmatched optimistic position:', {
                optimisticId: optPos.optimisticId,
                marketIndex: optPos.marketIndex,
                direction: optPos.direction,
                reason: 'No real position in same market yet'
              });
            }
          }
        });
        
        // ✅ FINAL SAFETY CHECK: Count optimistic positions that were preserved vs cleaned up
        const optimisticPositionsPreserved = mergedPositions.filter(pos => pos.isOptimistic).length;
        const optimisticPositionsCleaned = remainingOptimisticPositions.length - optimisticPositionsPreserved;
        
        console.log('🔄 Smart merge completed:', {
          existingOptimistic: remainingOptimisticPositions.length,
          existingClosing: remainingClosingPositions.length,
          successfullyClosed: successfullyClosedPositions.length,
          newReal: realPositions.length,
          merged: mergedPositions.length,
          optimisticPreserved: optimisticPositionsPreserved,
          optimisticCleaned: optimisticPositionsCleaned,
          // ✅ NEW: Position netting detection stats
          positionNettingScenarios: remainingOptimisticPositions.filter(optPos => 
            realPositions.some(realPos => 
              realPos.marketIndex === optPos.marketIndex && 
              realPos.direction !== optPos.direction
            )
          ).length
        });
        
        state.positions[walletAddress] = mergedPositions;
        state.hasUserAccount[walletAddress] = hasUserAccount;
        
        // ✅ NEW: Update position count for polling logic
        const nonOptimisticPositions = mergedPositions.filter(pos => !pos.isOptimistic);
        const oldCount = state.positionCounts[walletAddress] || 0;
        const newCount = nonOptimisticPositions.length;
        state.positionCounts[walletAddress] = newCount;
        
        // ✅ NEW: Notify PollingManager of position count changes for successfully closed positions
        if (successfullyClosedPositions.length > 0 && oldCount !== newCount) {
          console.log(`📊 Position count changed due to successful closes: ${oldCount} → ${newCount}`);
          
          // ✅ FIX: Defer PollingManager sync to avoid Redux state errors
          setTimeout(() => {
            try {
              // Import at the top level would cause circular dependency, so we import here
              const { positionPollingManager } = require('@/shared/services/positionPollingManager');
              positionPollingManager.updatePositionCount(walletAddress, newCount)
                .catch((error: any) => console.error('Error in async updatePositionCount:', error));
              console.log(`✅ Synced position count with PollingManager: ${walletAddress} count=${newCount}`);
            } catch (error) {
              console.error('Error syncing position count with PollingManager:', error);
            }
          }, 0);
        }
        
        if (!fromCache) {
          state.lastFetched[walletAddress] = Date.now();
        }
        
        // ✅ NEW: Clear both loading states
        state.loading[walletAddress] = false;
        state.manualLoading[walletAddress] = false;
      })
      .addCase(fetchUserPositions.rejected, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        // ✅ NEW: Clear both loading states on error
        state.loading[walletAddress] = false;
        state.manualLoading[walletAddress] = false;
        state.error[walletAddress] = action.payload as string;
        // ✅ Keep existing positions on error to prevent data loss
      });

    // Close position
    builder
      .addCase(closePosition.pending, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        const marketIndex = action.meta.arg.marketIndex;
        
        // ✅ Mark specific position as closing to show appropriate UI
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
        
        // ✅ FIX: Don't immediately remove position - mark as closing instead
        const positions = state.positions[walletAddress];
        if (positions) {
          const position = positions.find(p => p.marketIndex === marketIndex);
          if (position) {
            // Mark position as closing but keep it in state for polling to detect
            (position as any).isClosing = true;
            console.log(`📊 Position marked as closing for market ${marketIndex}, keeping in state for polling verification`);
          }
        }
        
        // ✅ FIX: Don't update position count yet - let PollingManager detect the real change
        // state.positionCounts[walletAddress] = newCount;
        
        // Force cache invalidation to ensure fresh polling data
        state.lastFetched[walletAddress] = 0;
        console.log(`🚀 Marked position as closing and invalidated cache for fresh polling verification`);
      })
      .addCase(closePosition.rejected, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        const marketIndex = action.meta.arg.marketIndex;
        
        // ✅ Remove closing flag on error
        const positions = state.positions[walletAddress];
        if (positions) {
          const position = positions.find(p => p.marketIndex === marketIndex);
          if (position) {
            delete (position as any).isClosing;
          }
        }
        
        state.error[walletAddress] = action.payload as string;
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
  // ✅ NEW: Polling-related actions
  updatePositionCount,
  updatePollingState,
  updateOrderTimestamp,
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
} = perpsPositionsSlice.actions;

export default perpsPositionsSlice.reducer; 