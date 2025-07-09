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
      order.orderType === 'market'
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

      console.log(`📈 Order ${order.orderId}: ${order.direction.toUpperCase()} ${baseAmount} (${order.symbol}) for $${quoteValue}`);
    });

    // Process trigger orders for take profit/stop loss
    const triggerOrders = orders.filter(order => 
      order.status === 'open' && 
      order.orderType === 'triggerMarket' && 
      order.reduceOnly === true
    );

    console.log(`🎯 Processing ${triggerOrders.length} trigger orders`);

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
      
      // Skip if position is too small (effectively closed)
      if (Math.abs(netBaseAmount) < 0.001) {
        console.log(`❌ Skipping market ${marketIndex} - net position too small: ${netBaseAmount}`);
        continue;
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
      console.log('🔍 Fetching user orders to calculate positions...');

      // Get orders from API
      const ordersResponse = await driftService.getUserOrdersFromApi('perp');
      const orders = ordersResponse?.records || [];
      
      console.log(`📊 Received ${orders.length} order records from API`);

      if (orders.length === 0) {
        setPositions([]);
        return;
      }

      // Calculate positions from orders
      const calculatedPositions = await calculatePositionsFromOrders(orders);
      setPositions(calculatedPositions);
      
      console.log(`✅ Calculated ${calculatedPositions.length} positions from order data`);

    } catch (error) {
      console.error('❌ Error fetching positions from orders:', error);
      setPositions([]);
    } finally {
      setIsLoadingPositions(false);
    }
  }, [driftService, hasUserAccount, calculatePositionsFromOrders]);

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