import { useState, useCallback, useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { PositionDirection } from '@drift-labs/sdk';
import { DriftMarket } from '@/shared/types/drift';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { selectIsDriftServiceReady, selectHasDriftUserAccount } from '@/shared/state/driftService';

interface OrderDetails {
  feeTier: string;
  estimatedLiquidationPrice: string;
  currentPosition: string;
  newPosition: string;
  orderValue: string;
  auctionStartPrice: string;
  maxPrice: string;
}

export const usePerpsOrders = (
  selectedMarket: DriftMarket | null,
  hasUserAccount: boolean,
  amount: string,
  currentPrice?: number // Add real-time price parameter
) => {
  const { driftService, isInitializing } = useDrift();
  
  // Get drift service state from Redux to prevent unnecessary re-renders
  const isDriftServiceReady = useAppSelector(selectIsDriftServiceReady);
  const hasDriftUserAccount = useAppSelector(selectHasDriftUserAccount);

  // Orders state
  const [orders, setOrders] = useState<any[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [orderFilter, setOrderFilter] = useState<'open' | 'filled' | 'all'>('open');

  // Order processing state
  const [isProcessingOrder, setIsProcessingOrder] = useState(false);
  const [isOrderConfirmationVisible, setOrderConfirmationVisible] = useState(false);
  const [orderDetails, setOrderDetails] = useState<OrderDetails | null>(null);
  const [isLongOrder, setIsLongOrder] = useState(true);
  
  // Use ref to track if we've fetched initial orders
  const hasInitialFetch = useRef(false);
  
  // Use ref for fetch function to prevent recreation
  const fetchUserOrdersRef = useRef<() => Promise<void>>();

  // Create stable fetch function
  const fetchUserOrders = useCallback(async () => {
    if (!driftService || !hasUserAccount) {
      console.log('Cannot fetch orders: service not available or no user account');
      return;
    }

    try {
      setIsLoadingOrders(true);
      console.log(`🔍 Fetching perp orders for user...`);

      // Fetch perp orders from the Data API (since we're in perps screen)
      const ordersData = await driftService.getUserOrdersFromApi('perp');
      console.log('📊 Raw orders data received:', ordersData);

      // Parse the orders array from response
      let allOrders = [];
      if (ordersData && ordersData.orders) {
        allOrders = ordersData.orders;
      } else if (ordersData && Array.isArray(ordersData)) {
        allOrders = ordersData;
      } else {
        console.log('⚠️ No orders found in response');
        allOrders = [];
      }

      // Filter orders by status based on orderFilter
      let filteredOrders = allOrders;
      if (orderFilter === 'open') {
        filteredOrders = allOrders.filter((order: any) =>
          order.status === 'open' || order.status === 'init' || order.status === 'pending'
        );
      } else if (orderFilter === 'filled') {
        filteredOrders = allOrders.filter((order: any) =>
          order.status === 'filled' || order.status === 'cancelled'
        );
      }
      // 'all' shows everything, no filtering needed

      setOrders(filteredOrders);
      console.log(`✅ Fetched ${allOrders.length} total orders, showing ${filteredOrders.length} ${orderFilter} orders`);
    } catch (error) {
      console.error('❌ Error fetching orders:', error);
      if (error instanceof Error) {
        console.error('Error message:', error.message);
      }
      Alert.alert('Error', 'Failed to fetch orders. Please try again.');
      setOrders([]);
    } finally {
      setIsLoadingOrders(false);
    }
  }, [driftService, hasUserAccount, orderFilter]);
  
  // Update ref when fetchUserOrders changes
  useEffect(() => {
    fetchUserOrdersRef.current = fetchUserOrders;
  }, [fetchUserOrders]);

  // Fetch orders when dependencies change - using Redux state to prevent re-renders
  useEffect(() => {
    // Only log and fetch if drift service ready state has actually changed
    if (!isDriftServiceReady || !hasDriftUserAccount) {
      console.log('📋 Orders: Drift service not ready or no user account');
      hasInitialFetch.current = false;
      return;
    }
    
    // If we've already done initial fetch and only orderFilter changed, fetch again
    if (hasInitialFetch.current) {
      console.log('✅ Fetching orders due to filter change:', orderFilter);
      fetchUserOrdersRef.current?.();
      return;
    }
    
    // Initial fetch
    if (!hasInitialFetch.current && driftService) {
      console.log('✅ Initial orders fetch');
      hasInitialFetch.current = true;
      fetchUserOrdersRef.current?.();
    }
  }, [isDriftServiceReady, hasDriftUserAccount, orderFilter, driftService]);
  
  // Reset initial fetch when account changes
  useEffect(() => {
    hasInitialFetch.current = false;
  }, [hasUserAccount]);

  // Show order confirmation with calculated details
  const handleShowOrderConfirmation = useCallback(async (leverage?: number, isLong?: boolean) => {
    if (!driftService || !selectedMarket) {
      Alert.alert('Error', 'Service not ready');
      return;
    }

    const orderAmount = parseFloat(amount) || 15;
    const orderLeverage = leverage || 10; // Default to 10x if no leverage provided

    if (orderAmount <= 0) {
      Alert.alert('Error', 'Order size must be greater than 0');
      return;
    }

    if (isLong !== undefined) {
      setIsLongOrder(isLong);
    }

    try {
      const marketIndex = selectedMarket.contract_index;
      
      // Use real-time price from chart/WebSocket, fallback to market data if not available
      const priceForCalculation = currentPrice || parseFloat(selectedMarket.last_price);
      
      console.log('Price sources:', {
        realtimePrice: currentPrice,
        marketPrice: parseFloat(selectedMarket.last_price),
        usingPrice: priceForCalculation
      });
      
      // Calculate the base asset amount correctly for perpetual futures
      // For perpetual futures: orderAmount is the margin/collateral
      // Total notional value = margin × leverage
      // Base asset amount = notional value / current price
      const notionalValue = orderAmount * orderLeverage;
      const baseAssetAmount = notionalValue / priceForCalculation;

      // Get real data from Drift APIs
      const [
        currentPosition,
        perpMarketAccount,
        userLeverage,
        totalCollateral,
        freeCollateral
      ] = await Promise.all([
        driftService.getPerpPosition(marketIndex).catch(() => null),
        driftService.getPerpMarketAccount(marketIndex),
        driftService.getLeverage().catch(() => null),
        driftService.getTotalCollateral().catch(() => null),
        driftService.getFreeCollateral().catch(() => null)
      ]);

      // Calculate current position size in base asset terms
      const currentPositionSize = currentPosition
        ? parseFloat((currentPosition.baseAssetAmount.toNumber() / 1e9).toFixed(3))
        : 0;

      // Calculate new position after the trade
      const newPositionSize = currentPositionSize + baseAssetAmount;

      // Get real oracle price for auction calculations
      const oracleInfo = driftService.getDriftClient().getOracleDataForPerpMarket(marketIndex);
      const oraclePrice = oracleInfo?.price ? oracleInfo.price.toNumber() / 1e6 : priceForCalculation;

      // Calculate auction prices using real oracle data (matching Swift implementation)
      const auctionStartPrice = oraclePrice * 0.99; // 1% below oracle (for LONG)
      const maxPrice = oraclePrice * 1.01; // 1% above oracle (for LONG)

      // Use standard Drift fee tiers (these are the typical rates as percentages)
      const makerFee = -0.0025; // -0.0025% maker rebate
      const takerFee = 0.05; // 0.05% taker fee

      // Calculate estimated liquidation price using simplified margin calculation
      let estimatedLiqPrice = 'None';
      if (newPositionSize > 0 && totalCollateral && freeCollateral) {
        const totalCollateralUsd = totalCollateral.toNumber() / 1e6;
        const freeCollateralUsd = freeCollateral.toNumber() / 1e6;
        const maintenanceMarginRatio = 0.03; // 3% maintenance margin (Drift's typical rate)

        // Simplified liquidation price calculation
        const positionNotional = newPositionSize * priceForCalculation;
        const requiredMargin = positionNotional * maintenanceMarginRatio;
        const availableMargin = totalCollateralUsd;

        if (availableMargin > requiredMargin) {
          const maxLoss = availableMargin - requiredMargin;
          const liquidationPrice = priceForCalculation - (maxLoss / newPositionSize);
          estimatedLiqPrice = liquidationPrice > 0 ? `$${liquidationPrice.toFixed(3)}` : 'None';
        }
      }

      // Set order details with real data
      setOrderDetails({
        feeTier: `${takerFee.toFixed(3)}% / ${makerFee.toFixed(4)}%`,
        estimatedLiquidationPrice: currentPositionSize === 0 ? `None → ${estimatedLiqPrice}` : estimatedLiqPrice,
        currentPosition: currentPositionSize.toString(),
        newPosition: `${newPositionSize.toFixed(3)} ${isLongOrder ? 'LONG' : 'SHORT'}`,
        orderValue: `$${orderAmount.toFixed(2)}`,
        auctionStartPrice: `$${auctionStartPrice.toFixed(5)}`,
        maxPrice: `$${maxPrice.toFixed(5)}`
      });

      // Show confirmation modal
      setOrderConfirmationVisible(true);
    } catch (error) {
      console.error('Error calculating order details:', error);
      Alert.alert('Error', 'Unable to calculate order details');
    }
  }, [driftService, selectedMarket, amount, isLongOrder, currentPrice]);

  // Place order
  const handlePlaceOrder = useCallback(async (leverage?: number, explicitIsLong?: boolean) => {
    if (!driftService || !selectedMarket) {
      Alert.alert('Error', 'Service not ready');
      return;
    }

    setIsProcessingOrder(true);

    try {
      // Get the market index for the selected market
      const marketIndex = selectedMarket.contract_index;

      // Get leverage from params or use default
      const orderLeverage = leverage || 10;

      // Use explicit isLong parameter if provided, otherwise fall back to state
      // This fixes the race condition where state might not be updated yet
      const orderIsLong = explicitIsLong !== undefined ? explicitIsLong : isLongOrder;

      // Calculate the base asset amount correctly for perpetual futures
      const orderAmount = parseFloat(amount) || 15;
      
      // Use real-time price from chart/WebSocket, fallback to market data if not available
      const priceForCalculation = currentPrice || parseFloat(selectedMarket.last_price) || 154.54;
      
      console.log('Order placement price sources:', {
        realtimePrice: currentPrice,
        marketPrice: parseFloat(selectedMarket.last_price),
        usingPrice: priceForCalculation
      });
      
      // For perpetual futures: orderAmount is the margin/collateral
      // Total notional value = margin × leverage
      // Base asset amount = notional value / current price
      const notionalValue = orderAmount * orderLeverage;
      const baseAssetAmount = notionalValue / priceForCalculation;

      console.log(`Placing ${orderIsLong ? 'long' : 'short'} order:`, {
        orderAmount: `$${orderAmount}`,
        leverage: `${orderLeverage}x`,
        notionalValue: `$${notionalValue}`,
        currentPrice: `$${priceForCalculation}`,
        baseAssetAmount: `${baseAssetAmount} ${selectedMarket.base_currency}`,
        explicitDirection: explicitIsLong !== undefined ? `${explicitIsLong}` : 'using state',
        finalDirection: orderIsLong
      });

      // Place the order using Swift API with explicit direction
      const result = await driftService.placeSwiftMarketOrder(
        marketIndex,
        orderIsLong ? PositionDirection.LONG : PositionDirection.SHORT,
        baseAssetAmount
      );

      console.log('Order placed:', result);

      // Refresh orders
      await fetchUserOrdersRef.current?.();

      // Close all modals
      setOrderConfirmationVisible(false);
      return true;
    } catch (error) {
      console.error('Error placing order:', error);
      Alert.alert(
        'Order Failed',
        error instanceof Error ? error.message : 'An error occurred while placing the order'
      );
      return false;
    } finally {
      setIsProcessingOrder(false);
    }
  }, [driftService, selectedMarket, amount, isLongOrder, currentPrice]);

  const handleOrderFilterChange = (filter: 'open' | 'filled' | 'all') => {
    setOrderFilter(filter);
  };

  const handleCloseOrderConfirmation = useCallback(() => {
    setOrderConfirmationVisible(false);
    setOrderDetails(null);
  }, []);

  return {
    // Orders state
    orders,
    isLoadingOrders,
    orderFilter,
    
    // Order confirmation state
    isOrderConfirmationVisible,
    orderDetails,
    isLongOrder,
    isProcessingOrder,
    
    // Handlers
    fetchUserOrders,
    handleOrderFilterChange,
    handleShowOrderConfirmation,
    handlePlaceOrder,
    handleCloseOrderConfirmation,
    setIsLongOrder,
  };
}; 