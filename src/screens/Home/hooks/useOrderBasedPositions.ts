import { useState, useCallback, useEffect } from 'react';
import { Alert } from 'react-native';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { DriftMarket } from '@/shared/types/drift';

interface Position {
  marketIndex: number;
  market: string;
  direction: 'LONG' | 'SHORT';
  leverage: number;
  collateral: number;
  entryPrice: number;
  currentPrice: number;
  pnlValue: number;
  pnlPercentage: number;
  takeProfitPrice: number | null;
  stopLossPrice: number | null;
  liquidationPrice: number;
  baseAssetAmount: number;
  notionalValue: number;
}

interface OrderRecord {
  marketIndex: number;
  symbol: string;
  direction: 'long' | 'short';
  baseAssetAmount: string;
  quoteAssetAmountFilled: string;
  lastActionStatus: string;
  status: string;
  orderType: string;
  triggerPrice: string;
  reduceOnly: boolean;
  orderId: number;
}

export const useOrderBasedPositions = (
  markets: DriftMarket[],
  hasUserAccount: boolean
) => {
  const { driftService, isInitializing } = useDrift();
  const [positions, setPositions] = useState<Position[]>([]);
  const [isLoadingPositions, setIsLoadingPositions] = useState(false);

  const calculatePositionsFromOrders = useCallback(async (orders: OrderRecord[]) => {
    const positionMap: Record<number, {
      longAmount: number;
      shortAmount: number;
      longValue: number;
      shortValue: number;
      takeProfitPrice: number | null;
      stopLossPrice: number | null;
    }> = {};

    // Process filled orders to calculate net positions
    const filledOrders = orders.filter(order => 
      order.lastActionStatus === 'filled' && 
      (order.orderType === 'market' || order.orderType === 'oracle')
    );

    console.log(`📊 Processing ${filledOrders.length} filled orders`);

    filledOrders.forEach(order => {
      const marketIndex = order.marketIndex;
      if (!positionMap[marketIndex]) {
        positionMap[marketIndex] = {
          longAmount: 0,
          shortAmount: 0,
          longValue: 0,
          shortValue: 0,
          takeProfitPrice: null,
          stopLossPrice: null
        };
      }

      const baseAmount = parseFloat(order.baseAssetAmount);
      const quoteValue = parseFloat(order.quoteAssetAmountFilled);

      if (order.direction === 'long') {
        positionMap[marketIndex].longAmount += baseAmount;
        positionMap[marketIndex].longValue += quoteValue;
      } else {
        positionMap[marketIndex].shortAmount += baseAmount;
        positionMap[marketIndex].shortValue += quoteValue;
      }

      console.log(`📈 Order ${order.orderId}: ${order.direction.toUpperCase()} ${baseAmount} (${order.symbol}) for $${quoteValue} ${order.reduceOnly ? '(REDUCE ONLY)' : ''} - Type: ${order.orderType}`);
    });

    // Log the final position calculations
    console.log(`📋 Position Summary for all markets:`, positionMap);

    // Process trigger orders for take profit/stop loss (exclude cancelled orders)
    const triggerOrders = orders.filter(order => 
      order.status === 'open' && 
      order.orderType === 'triggerMarket' && 
      order.reduceOnly === true &&
      order.lastActionStatus !== 'cancelled'
    );

    console.log(`🎯 Processing ${triggerOrders.length} active trigger orders (excluding ${orders.filter(o => o.orderType === 'triggerMarket' && o.lastActionStatus === 'cancelled').length} cancelled trigger orders)`);

    triggerOrders.forEach(order => {
      const marketIndex = order.marketIndex;
      if (positionMap[marketIndex]) {
        const triggerPrice = parseFloat(order.triggerPrice);
        
        // Calculate current price to determine if trigger is take profit or stop loss
        const market = markets.find(m => m.contract_index === marketIndex);
        const currentPrice = market ? parseFloat(market.last_price) : 0;
        
        const netPosition = positionMap[marketIndex].longAmount - positionMap[marketIndex].shortAmount;
        const isLongPosition = netPosition > 0;
        
        // For LONG positions:
        // - Take profit: SHORT trigger ABOVE current price
        // - Stop loss: SHORT trigger BELOW current price
        // For SHORT positions:
        // - Take profit: LONG trigger BELOW current price  
        // - Stop loss: LONG trigger ABOVE current price
        
        if (isLongPosition && order.direction === 'short') {
          if (triggerPrice > currentPrice) {
            positionMap[marketIndex].takeProfitPrice = triggerPrice;
            console.log(`📈 Take profit for LONG position: $${triggerPrice}`);
          } else {
            positionMap[marketIndex].stopLossPrice = triggerPrice;
            console.log(`📉 Stop loss for LONG position: $${triggerPrice}`);
          }
        } else if (!isLongPosition && order.direction === 'long') {
          if (triggerPrice < currentPrice) {
            positionMap[marketIndex].takeProfitPrice = triggerPrice;
            console.log(`📉 Take profit for SHORT position: $${triggerPrice}`);
          } else {
            positionMap[marketIndex].stopLossPrice = triggerPrice;
            console.log(`📈 Stop loss for SHORT position: $${triggerPrice}`);
          }
        }
      }
    });

    // Convert to position objects
    const calculatedPositions: Position[] = [];

    for (const [marketIndexStr, posData] of Object.entries(positionMap)) {
      const marketIndex = parseInt(marketIndexStr);
      const netBaseAmount = posData.longAmount - posData.shortAmount;
      
      console.log(`🔍 Market ${marketIndex} analysis:`, {
        longAmount: posData.longAmount,
        shortAmount: posData.shortAmount,
        netPosition: netBaseAmount,
        netPositionFormatted: netBaseAmount.toFixed(6),
        longValue: posData.longValue,
        shortValue: posData.shortValue,
        totalAmount: Math.abs(posData.longAmount) + Math.abs(posData.shortAmount),
        imbalancePercentage: Math.abs(posData.longAmount) + Math.abs(posData.shortAmount) > 0 
          ? (Math.abs(netBaseAmount) / (Math.abs(posData.longAmount) + Math.abs(posData.shortAmount)) * 100).toFixed(4) + '%'
          : 'N/A'
      });
      
      // Skip if position is effectively closed (accounting for floating point precision and small dust)
      // Use 0.1 threshold (~$15 for SOL) to filter out settlement discrepancies and dust
      if (Math.abs(netBaseAmount) < 0.1) {
        console.log(`❌ Skipping market ${marketIndex} - position closed or too small: ${netBaseAmount.toFixed(6)} (< 0.1 threshold)`);
        continue;
      }

      // Also skip if the total amounts are very small (dust)
      if (Math.abs(posData.longAmount) < 0.00001 && Math.abs(posData.shortAmount) < 0.00001) {
        console.log(`❌ Skipping market ${marketIndex} - no meaningful position data`);
        continue;
      }

      // Additional check: if long and short amounts are very close (within 0.1%), consider it closed
      const totalAmount = Math.abs(posData.longAmount) + Math.abs(posData.shortAmount);
      if (totalAmount > 0) {
        const imbalancePercentage = Math.abs(netBaseAmount) / totalAmount;
        if (imbalancePercentage < 0.001) { // Less than 0.1% imbalance
          console.log(`❌ Skipping market ${marketIndex} - position essentially balanced (${(imbalancePercentage * 100).toFixed(3)}% imbalance)`);
          continue;
        }
      }

      const market = markets.find(m => m.contract_index === marketIndex);
      if (!market) {
        console.log(`⚠️ No market found for index ${marketIndex}`);
        continue;
      }

      const direction = netBaseAmount > 0 ? 'LONG' : 'SHORT';
      const currentPrice = parseFloat(market.last_price);
      
      // Calculate average entry price
      let entryPrice: number;
      if (direction === 'LONG') {
        entryPrice = posData.longValue / posData.longAmount;
      } else {
        entryPrice = posData.shortValue / posData.shortAmount;
      }

      // Calculate PnL
      const notionalValue = Math.abs(netBaseAmount) * currentPrice;
      const costBasis = Math.abs(netBaseAmount) * entryPrice;
      const pnlValue = direction === 'LONG' 
        ? (currentPrice - entryPrice) * Math.abs(netBaseAmount)
        : (entryPrice - currentPrice) * Math.abs(netBaseAmount);
      const pnlPercentage = (pnlValue / costBasis) * 100;

      // Calculate leverage (simplified)
      let leverage = 1;
      try {
        if (driftService) {
          const totalCollateral = await driftService.getTotalCollateral();
          const collateralValue = totalCollateral.toNumber() / 1e6;
          leverage = collateralValue > 0 ? Math.round(notionalValue / collateralValue) : 1;
        }
      } catch (error) {
        console.warn('Could not calculate leverage:', error);
      }

      // Calculate liquidation price (simplified)
      let liquidationPrice = 0;
      try {
        if (driftService) {
          liquidationPrice = await driftService.getLiquidationPrice(marketIndex) || 0;
        }
      } catch (error) {
        console.warn('Could not calculate liquidation price:', error);
      }

      const position: Position = {
        marketIndex,
        market: market.base_currency,
        direction,
        leverage,
        collateral: costBasis,
        entryPrice,
        currentPrice,
        pnlValue,
        pnlPercentage,
        takeProfitPrice: posData.takeProfitPrice,
        stopLossPrice: posData.stopLossPrice,
        liquidationPrice,
        baseAssetAmount: netBaseAmount,
        notionalValue,
      };

      calculatedPositions.push(position);
      console.log(`✅ Calculated position: ${direction} ${Math.abs(netBaseAmount).toFixed(4)} ${market.base_currency} at $${entryPrice.toFixed(2)}`);
    }

    return calculatedPositions;
  }, [markets, driftService]);

  const fetchUserPositions = useCallback(async () => {
    if (!driftService || !hasUserAccount) {
      console.log('Cannot fetch positions: service not available or no user account');
      setPositions([]);
      return;
    }

    try {
      setIsLoadingPositions(true);
      console.log('🔍 Fetching user positions using SDK...');

      // Use the same approach as the official usePerpsPositions hook
      const user = driftService.getUser();
      const perpPositions = user.getActivePerpPositions();

      console.log(`📊 Found ${perpPositions.length} perpetual positions from DriftService`);

      // Filter and convert positions to display format (same as official hook)
      const formattedPositions = await Promise.all(
        perpPositions.map(async (position) => {
          const marketIndex = position.marketIndex;
          const perpMarket = driftService.getPerpMarketAccount(marketIndex);

          if (!perpMarket) {
            console.log(`⚠️ No perp market found for index ${marketIndex}`);
            return null;
          }

          // Calculate position details
          const baseAssetAmount = position.baseAssetAmount.toNumber() / 1e9;
          const quoteAssetAmount = position.quoteAssetAmount.toNumber() / 1e6;

          console.log(`📈 Position ${marketIndex}: baseAsset=${baseAssetAmount}, quoteAsset=${quoteAssetAmount}`);

          // CRITICAL: Filter out positions with zero or very small base asset amounts (same thresholds as official hook)
          if (Math.abs(baseAssetAmount) < 0.0001) {
            console.log(`❌ Skipping position ${marketIndex} - base asset amount too small: ${baseAssetAmount}`);
            return null;
          }

          // Also check for positions that are effectively closed
          if (Math.abs(quoteAssetAmount) < 0.01) {
            console.log(`❌ Skipping position ${marketIndex} - quote asset amount too small: ${quoteAssetAmount}`);
            return null;
          }

          // Get current price for PnL calculations
          const oracleInfo = driftService.getDriftClient().getOracleDataForPerpMarket(marketIndex);
          const currentPrice = oracleInfo?.price ? oracleInfo.price.toNumber() / 1e6 : 0;

          if (currentPrice === 0) {
            console.log(`⚠️ No valid price for market ${marketIndex}`);
            return null;
          }

          const entryPrice = Math.abs(quoteAssetAmount) / Math.abs(baseAssetAmount);
          const direction = baseAssetAmount > 0 ? 'LONG' : 'SHORT';

          // Calculate unrealized PnL
          const unrealizedPnl = await driftService.getUnrealizedPerpPnl(marketIndex);
          const pnlValue = unrealizedPnl.toNumber() / 1e6;
          const pnlPercentage = (pnlValue / Math.abs(quoteAssetAmount)) * 100;

          // Calculate leverage (simplified)
          const totalCollateral = await driftService.getTotalCollateral();
          const collateralValue = totalCollateral.toNumber() / 1e6;
          const notionalValue = Math.abs(baseAssetAmount) * currentPrice;
          const leverage = collateralValue > 0 ? notionalValue / collateralValue : 1;

          // Get actual stop loss and take profit orders for this position
          let actualStopLossPrice = null;
          let actualTakeProfitPrice = null;
          let stopLossOrderId = 0;
          let takeProfitOrderId = 0;

          try {
            // Use API to get orders since it shows trigger orders more reliably
            const ordersResponse = await driftService.getUserOrdersFromApi('perp');
            const apiOrders = ordersResponse?.records || [];
            
            console.log(`🔍 HomeScreen: Checking ${apiOrders.length} API orders for position ${marketIndex}`);
            
            // Filter for open trigger orders for this market
            const relevantOrders = apiOrders.filter((order: any) => 
              order.marketIndex === marketIndex && 
              order.status === 'open' && 
              order.orderType === 'triggerMarket' &&
              order.reduceOnly === true
            );

            console.log(`📊 HomeScreen: Found ${relevantOrders.length} relevant trigger orders:`, relevantOrders.map((o: any) => ({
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

              console.log(`🔍 HomeScreen: Analyzing order ${orderId}:`, {
                triggerPrice,
                isLongPosition,
                currentPrice,
                orderDirection,
                triggerCondition
              });

              // Check if this is a closing order for the position
              const isClosingOrder = (isLongPosition && orderDirection === 'short') || (!isLongPosition && orderDirection === 'long');
              
              if (isClosingOrder) {
                if (isLongPosition) {
                  // For LONG positions:
                  // - Stop loss: trigger BELOW current price
                  // - Take profit: trigger ABOVE current price
                  if (triggerPrice < currentPrice) {
                    // If multiple stop losses, use the most recent one (highest order ID)
                    if (!actualStopLossPrice || orderId > stopLossOrderId) {
                      actualStopLossPrice = triggerPrice;
                      stopLossOrderId = orderId;
                      console.log(`📉 HomeScreen: Updated stop loss for LONG position: $${triggerPrice.toFixed(3)} (order ${orderId}, ${triggerCondition})`);
                    }
                  } else if (triggerPrice > currentPrice) {
                    // If multiple take profits, use the most recent one (highest order ID)
                    if (!actualTakeProfitPrice || orderId > takeProfitOrderId) {
                      actualTakeProfitPrice = triggerPrice;
                      takeProfitOrderId = orderId;
                      console.log(`📈 HomeScreen: Updated take profit for LONG position: $${triggerPrice.toFixed(3)} (order ${orderId}, ${triggerCondition})`);
                    }
                  }
                } else {
                  // For SHORT positions:
                  // - Stop loss: trigger ABOVE current price
                  // - Take profit: trigger BELOW current price
                  if (triggerPrice > currentPrice) {
                    // If multiple stop losses, use the most recent one (highest order ID)
                    if (!actualStopLossPrice || orderId > stopLossOrderId) {
                      actualStopLossPrice = triggerPrice;
                      stopLossOrderId = orderId;
                      console.log(`📈 HomeScreen: Updated stop loss for SHORT position: $${triggerPrice.toFixed(3)} (order ${orderId}, ${triggerCondition})`);
                    }
                  } else if (triggerPrice < currentPrice) {
                    // If multiple take profits, use the most recent one (highest order ID)
                    if (!actualTakeProfitPrice || orderId > takeProfitOrderId) {
                      actualTakeProfitPrice = triggerPrice;
                      takeProfitOrderId = orderId;
                      console.log(`📉 HomeScreen: Updated take profit for SHORT position: $${triggerPrice.toFixed(3)} (order ${orderId}, ${triggerCondition})`);
                    }
                  }
                }
              }
            }

            console.log(`✅ HomeScreen: Final results for position ${marketIndex}:`, {
              actualStopLossPrice,
              actualTakeProfitPrice,
              stopLossOrderId,
              takeProfitOrderId
            });

          } catch (error) {
            console.warn(`⚠️ HomeScreen: Could not fetch trigger orders for position ${marketIndex}:`, error);
          }

          // Get liquidation price
          const liquidationPrice = await driftService.getLiquidationPrice(marketIndex);

          console.log(`✅ Valid position ${marketIndex}: ${direction} ${Math.abs(baseAssetAmount).toFixed(4)} ${markets.find(m => m.contract_index === marketIndex)?.base_currency || 'SOL'}`);

          return {
            marketIndex,
            market: markets.find(m => m.contract_index === marketIndex)?.base_currency || 'SOL',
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
        })
      );

      // Filter out null positions and positions with invalid data (same as official hook)
      const validPositions = formattedPositions.filter((pos): pos is Position => {
        if (!pos) return false;

        // Additional validation to ensure position has meaningful values
        if (Math.abs(pos.baseAssetAmount) < 0.0001) return false;
        if (Math.abs(pos.collateral) < 0.01) return false;
        if (pos.entryPrice <= 0 || !isFinite(pos.entryPrice)) return false;
        if (pos.currentPrice <= 0 || !isFinite(pos.currentPrice)) return false;

        return true;
      });

      setPositions(validPositions);
      console.log(`✅ Fetched ${validPositions.length} valid open positions from SDK`);

      if (validPositions.length === 0) {
        console.log('📭 No open positions found from SDK');
      }

    } catch (error) {
      console.error('❌ Error fetching positions from SDK:', error);
      setPositions([]);
    } finally {
      setIsLoadingPositions(false);
    }
  }, [driftService, hasUserAccount, markets]);

  const handleClosePosition = useCallback(async (marketIndex: number) => {
    if (!driftService) {
      Alert.alert('Error', 'Service not ready');
      return;
    }

    Alert.alert(
      'Close Position',
      'Are you sure you want to close this position?',
      [
        {
          text: 'Cancel',
          style: 'cancel'
        },
        {
          text: 'Close',
          style: 'destructive',
          onPress: async () => {
            try {
              console.log(`Closing position for market index: ${marketIndex}`);
              const result = await driftService.closePosition(marketIndex);
              console.log('Position closed successfully:', result);
              Alert.alert('Success', 'Position closed successfully!');
              await fetchUserPositions(); // Refresh positions
            } catch (error) {
              console.error('Error closing position:', error);
              Alert.alert(
                'Close Position Failed',
                error instanceof Error ? error.message : 'An error occurred while closing the position'
              );
            }
          }
        }
      ]
    );
  }, [driftService, fetchUserPositions]);

  const handleEditStopLoss = useCallback((position: Position) => {
    console.log('Edit stop loss for position:', position);
    // Navigation logic would go here
  }, []);

  useEffect(() => {
    if (hasUserAccount && driftService && !isInitializing) {
      fetchUserPositions();
    } else {
      console.log('🧹 Clearing positions - conditions not met for fetching');
      setPositions([]);
    }
  }, [hasUserAccount, driftService, isInitializing, fetchUserPositions]);

  return {
    positions,
    isLoadingPositions,
    fetchUserPositions,
    handleClosePosition,
    handleEditStopLoss,
  };
}; 