import { useState, useCallback, useEffect } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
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

export const usePerpsPositions = (
  markets: DriftMarket[],
  hasUserAccount: boolean,
  refreshOrders?: () => void
) => {
  const navigation = useNavigation();
  const { driftService, isInitializing } = useDrift();

  // Positions state
  const [positions, setPositions] = useState<Position[]>([]);
  const [isLoadingPositions, setIsLoadingPositions] = useState(false);

  // Fetch user positions
  const fetchUserPositions = useCallback(async () => {
    if (!driftService || !hasUserAccount) {
      console.log('Cannot fetch positions: service not available or no user account');
      setPositions([]); // Clear positions when no account
      return;
    }

    try {
      setIsLoadingPositions(true);
      console.log('🔍 Fetching user positions...');

      // Get active perpetual positions from DriftService
      const user = driftService.getUser();
      const perpPositions = user.getActivePerpPositions();

      console.log(`📊 Found ${perpPositions.length} perpetual positions from DriftService`);

      // Filter and convert positions to display format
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
            
            console.log(`🔍 Checking ${apiOrders.length} API orders for position ${marketIndex}`);
            
            // Filter for open trigger orders for this market
            const relevantOrders = apiOrders.filter((order: any) => 
              order.marketIndex === marketIndex && 
              order.status === 'open' && 
              order.orderType === 'triggerMarket' &&
              order.reduceOnly === true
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
                
                // Determine if this is stop loss or take profit based on trigger price vs current price
                if (isLongPosition) {
                  // For LONG positions:
                  // - Stop loss: trigger BELOW current price 
                  // - Take profit: trigger ABOVE current price
                  if (triggerPrice < currentPrice) {
                    // If multiple stop losses, use the most recent one (highest order ID)
                    if (!actualStopLossPrice || orderId > stopLossOrderId) {
                      actualStopLossPrice = triggerPrice;
                      stopLossOrderId = orderId;
                      console.log(`📉 Updated stop loss for LONG position: $${triggerPrice.toFixed(3)} (order ${orderId}, ${triggerCondition})`);
                    }
                  } else if (triggerPrice > currentPrice) {
                    // If multiple take profits, use the most recent one (highest order ID)
                    if (!actualTakeProfitPrice || orderId > takeProfitOrderId) {
                      actualTakeProfitPrice = triggerPrice;
                      takeProfitOrderId = orderId;
                      console.log(`📈 Updated take profit for LONG position: $${triggerPrice.toFixed(3)} (order ${orderId}, ${triggerCondition})`);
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
                      console.log(`📈 Updated stop loss for SHORT position: $${triggerPrice.toFixed(3)} (order ${orderId}, ${triggerCondition})`);
                    }
                  } else if (triggerPrice < currentPrice) {
                    // If multiple take profits, use the most recent one (highest order ID)
                    if (!actualTakeProfitPrice || orderId > takeProfitOrderId) {
                      actualTakeProfitPrice = triggerPrice;
                      takeProfitOrderId = orderId;
                      console.log(`📉 Updated take profit for SHORT position: $${triggerPrice.toFixed(3)} (order ${orderId}, ${triggerCondition})`);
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

          console.log(`✅ Valid position ${marketIndex}: ${direction} ${Math.abs(baseAssetAmount).toFixed(4)} ${markets.find(m => m.contract_index === marketIndex)?.base_currency || 'SOL'}`);
          
          if (liquidationPrice) {
            console.log(`🎯 Liquidation price: $${liquidationPrice.toFixed(3)}`);
          } else {
            console.log(`⚠️ Could not calculate liquidation price for position ${marketIndex}`);
          }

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
            liquidationPrice: liquidationPrice || 0, // Use 0 as fallback if calculation fails
            baseAssetAmount,
            notionalValue,
          };
        })
      );

      // Filter out null positions and positions with invalid data
      const validPositions = formattedPositions.filter(pos => {
        if (!pos) return false;

        // Additional validation to ensure position has meaningful values
        if (Math.abs(pos.baseAssetAmount) < 0.0001) return false;
        if (Math.abs(pos.collateral) < 0.01) return false;
        if (pos.entryPrice <= 0 || !isFinite(pos.entryPrice)) return false;
        if (pos.currentPrice <= 0 || !isFinite(pos.currentPrice)) return false;

        return true;
      });

      setPositions(validPositions);
      console.log(`✅ Fetched ${validPositions.length} valid open positions`);

      if (validPositions.length === 0) {
        console.log('📭 No open positions found');
      }

    } catch (error) {
      console.error('❌ Error fetching positions:', error);
      setPositions([]);
    } finally {
      setIsLoadingPositions(false);
    }
  }, [driftService, hasUserAccount, markets]);

  // Handle closing a position
  const handleClosePosition = useCallback(async (marketIndex: number) => {
    if (!driftService) {
      Alert.alert('Error', 'Service not ready');
      return;
    }

    // Show confirmation dialog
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

              // Refresh positions to update UI
              await fetchUserPositions();

              // Refresh orders if function is provided
              if (refreshOrders) {
                refreshOrders();
              }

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
  }, [driftService, fetchUserPositions, refreshOrders]);

  // Handle editing stop loss and take profit
  const handleEditStopLoss = useCallback((position: Position) => {
    console.log('Opening StopLossScreen for position:', position);
    
    (navigation as any).navigate('StopLossScreen', {
      marketIndex: position.marketIndex,
      currentPrice: position.currentPrice,
      positionSize: Math.abs(position.baseAssetAmount),
      isLong: position.direction === 'LONG',
      symbol: `${position.market}-PERP`,
      existingStopLoss: position.stopLossPrice, // Will be null if no stop loss order exists
      existingTakeProfit: position.takeProfitPrice, // Will be null if no take profit order exists
    });
  }, [navigation]);

  // Fetch positions when dependencies change
  useEffect(() => {
    if (hasUserAccount && driftService && !isInitializing) {
      fetchUserPositions();
    } else {
      // Clear positions when conditions are not met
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