import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { 
  PerpsPositionsState, 
  Position, 
  ClosePositionPayload, 
  FetchPositionsPayload,
  OptimisticPositionPayload,
  ConfirmOptimisticPositionPayload,
  UpdateOptimisticStatusPayload,
  UpdatePositionCountPayload,
  UpdatePollingStatePayload,
  UpdateOrderTimestampPayload
} from './types';
import { PollingState } from './pollingTypes';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { DriftMarket } from '@/shared/types/drift';
import { RootState } from '../store';
import { getBaseSymbolByMarketIndex } from '@/shared/config/markets';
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
  error: {},
  lastFetched: {},
  isDriftServiceReady: false,
  hasUserAccount: {},
  // ✅ NEW: Enhanced polling support
  positionCounts: {},
  pollingStates: {},
  lastOrderTimestamp: {},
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
    { walletAddress, forceRefresh = false }: FetchPositionsPayload,
    { getState, rejectWithValue }
  ) => {
    try {
      // Get current state
      const state = getState() as RootState;
      const positionsState = state.perpsPositions;
      
      // Check cache unless force refresh
      if (!forceRefresh && positionsState.lastFetched[walletAddress]) {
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
      } else {
        console.log('🔄 No cache found, fetching fresh data');
      }

      // Get drift service
      const driftService = unifiedDriftManager.isReady() 
        ? await unifiedDriftManager.waitForDriftService() 
        : null;

      if (!driftService) {
        console.log('Drift service not available');
        return {
          walletAddress,
          positions: [],
          hasUserAccount: false,
          fromCache: false,
        };
      }

      // ✅ NEW: Enhanced account validation to prevent fetching from invalid subaccounts
      try {
        const hasValidActiveAccount = await driftService.hasValidActiveUserAccount();
        if (!hasValidActiveAccount) {
          console.log('No valid active subaccount for positions fetch');
          return {
            walletAddress,
            positions: [],
            hasUserAccount: false,
            fromCache: false,
          };
        }
      } catch (validationError) {
        console.warn('⚠️ Active account validation failed, falling back to general account check:', validationError);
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
        perpPositions.map(async (position) => {
          const marketIndex = position.marketIndex;
          const perpMarket = driftService.getPerpMarketAccount(marketIndex);

          if (!perpMarket) {
            console.log(`⚠️ No perp market found for index ${marketIndex}`);
            return null;
          }

          // Calculate position details using Drift SDK precision
          const baseAssetAmount = convertToNumber(position.baseAssetAmount, new BN(1e9));
          const quoteAssetAmount = convertToNumber(position.quoteAssetAmount, QUOTE_PRECISION);

          console.log(`📈 Position ${marketIndex}: baseAsset=${baseAssetAmount}, quoteAsset=${quoteAssetAmount}`);
          
          // 🔍 LOG: Raw position data from Drift SDK
          console.log(`🔍 PerpsPositions.fetchUserPositions - Raw position data from Drift SDK:`, {
            marketIndex,
            baseAssetAmountRaw: position.baseAssetAmount.toString(),
            baseAssetAmountHuman: baseAssetAmount,
            quoteAssetAmountRaw: position.quoteAssetAmount.toString(),
            quoteAssetAmountHuman: quoteAssetAmount,
            fromDriftSDK: 'getActivePerpPositions()'
          });

          // CRITICAL: Filter out positions with zero or very small base asset amounts
          if (Math.abs(baseAssetAmount) < 0.0001) {
            console.log(`❌ Skipping position ${marketIndex} - base asset amount too small: ${baseAssetAmount}`);
            return null;
          }

          // Also check for positions that are effectively closed
          if (Math.abs(quoteAssetAmount) < 0.01) {
            console.log(`❌ Skipping position ${marketIndex} - quote asset amount too small: ${quoteAssetAmount}`);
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

          // Get accurate position value and leverage from Drift SDK
          const positionValueBN = user.getPerpPositionValue(marketIndex, oracleInfo);
          const notionalValue = convertToNumber(positionValueBN, QUOTE_PRECISION);
          
          const leverageBN = user.getLeverage();
          const leverage = leverageBN.toNumber() / TEN_THOUSAND.toNumber();

          // Calculate PnL percentage based on used collateral (notional / leverage)
          const usedCollateral = Math.abs(notionalValue) / leverage;
          const pnlPercentage = usedCollateral > 0 ? (pnlValue / usedCollateral) * 100 : 0;
          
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
            
            // Filter for open trigger orders for this market, excluding any that have been cancelled.
            const relevantOrders = apiOrders.filter((order: any) => 
              order.marketIndex === marketIndex && 
              order.status === 'open' && 
              order.orderType === 'triggerMarket' &&
              order.reduceOnly === true &&
              order.lastActionStatus !== 'cancelled' // Explicitly exclude cancelled orders
            );

            console.log(`📊 Found ${relevantOrders.length} relevant trigger orders:`, relevantOrders.map((o: any) => ({
              orderId: o.orderId,
              direction: o.direction,
              triggerPrice: o.triggerPrice,
              triggerCondition: o.triggerCondition,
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
            baseAssetAmount,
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
      // Get drift service
      const driftService = unifiedDriftManager.isReady() 
        ? await unifiedDriftManager.waitForDriftService() 
        : null;

      if (!driftService) {
        return rejectWithValue('Service not ready');
      }

      console.log(`Closing position for market index: ${marketIndex}`);

      const result = await driftService.closePosition(marketIndex);
      console.log('Position closed successfully:', result);

      return {
        walletAddress,
        marketIndex,
        result,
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
  },
  extraReducers: (builder) => {
    // Fetch positions
    builder
      .addCase(fetchUserPositions.pending, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        state.loading[walletAddress] = true;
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
        const realPositions = positions; // New real positions from API
        
        // Merge logic: Replace optimistic positions with real ones when they match, preserve unmatched optimistic
        const mergedPositions: Position[] = [];
        const usedOptimisticIndices = new Set<number>();
        
        // First, add all real positions (they take priority)
        realPositions.forEach(realPos => {
          // Check if this real position matches any optimistic position
          const matchingOptimisticIndex = optimisticPositions.findIndex(optPos => 
            optPos.marketIndex === realPos.marketIndex && 
            optPos.direction === realPos.direction &&
            Math.abs(optPos.baseAssetAmount) > 0.001 // Ensure meaningful position size
          );
          
          if (matchingOptimisticIndex !== -1) {
            // Real position matches optimistic - mark optimistic as used and add real position
            usedOptimisticIndices.add(matchingOptimisticIndex);
            console.log('✅ Replacing optimistic position with real position:', {
              optimistic: optimisticPositions[matchingOptimisticIndex].optimisticId,
              real: { marketIndex: realPos.marketIndex, direction: realPos.direction }
            });
          }
          
          // Always add the real position
          mergedPositions.push(realPos);
        });
        
        // Then, add optimistic positions that don't have real counterparts yet
        optimisticPositions.forEach((optPos, index) => {
          if (!usedOptimisticIndices.has(index)) {
            // This optimistic position doesn't have a real counterpart yet
            mergedPositions.unshift(optPos); // Add at beginning to maintain order
            console.log('✅ Preserving unmatched optimistic position:', optPos.optimisticId);
          }
        });
        
        console.log('🔄 Smart merge completed:', {
          existingOptimistic: optimisticPositions.length,
          newReal: realPositions.length,
          merged: mergedPositions.length,
          preservedOptimistic: optimisticPositions.length
        });
        
        state.positions[walletAddress] = mergedPositions;
        state.hasUserAccount[walletAddress] = hasUserAccount;
        
        // ✅ NEW: Update position count for polling logic
        const nonOptimisticPositions = mergedPositions.filter(pos => !pos.isOptimistic);
        state.positionCounts[walletAddress] = nonOptimisticPositions.length;
        
        if (!fromCache) {
          state.lastFetched[walletAddress] = Date.now();
        }
        
        state.loading[walletAddress] = false;
      })
      .addCase(fetchUserPositions.rejected, (state, action) => {
        const walletAddress = action.meta.arg.walletAddress;
        state.loading[walletAddress] = false;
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
        
        // Remove the closed position from state
        const positions = state.positions[walletAddress];
        if (positions) {
          state.positions[walletAddress] = positions.filter(p => p.marketIndex !== marketIndex);
        }
        
        // Mark cache as stale to force refresh
        state.lastFetched[walletAddress] = 0;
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
  // ✅ NEW: Polling-related actions
  updatePositionCount,
  updatePollingState,
  updateOrderTimestamp,
} = perpsPositionsSlice.actions;

export default perpsPositionsSlice.reducer; 