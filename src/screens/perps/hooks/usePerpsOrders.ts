import { useState, useCallback, useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { PositionDirection } from '@drift-labs/sdk';
import { DriftMarket } from '@/shared/types/drift';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { 
  selectIsDriftServiceReady,
  selectHasUserAccountByWallet
} from '@/shared/state/perpsPositions/selectors';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
// ✅ SIMPLIFIED: TPSL orders now managed through Redux cache
import { invalidatePositionsCache } from '@/shared/state/perpsPositions/reducer';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useAnalytics } from '@/shared/services/analyticsService';
import { store } from '@/shared/state/store';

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
  const walletAddress = useAppSelector((state) => state.auth.address);
  const dispatch = useAppDispatch();
  const analytics = useAnalytics();
  
  // Get drift service state from Redux using perpsPositions selectors
  const isDriftServiceReadyRedux = useAppSelector(selectIsDriftServiceReady);
  const hasDriftUserAccountRedux = useAppSelector((state) => 
    walletAddress ? selectHasUserAccountByWallet(state, walletAddress) : false
  );
  
  // Check drift service readiness directly from UnifiedDriftManager as fallback
  const isDriftServiceReadyDirect = unifiedDriftManager.isReady();
  
  // Use the more permissive check - either Redux or direct check
  const isDriftServiceReady = isDriftServiceReadyRedux || isDriftServiceReadyDirect;
  // Only use Redux state for user account check - having drift service doesn't mean user has account
  const hasDriftUserAccount = hasDriftUserAccountRedux;

  // Get drift service with robust fallback - this is the key fix
  const getActiveDriftService = useCallback(() => {
    // Always use unifiedDriftManager as the single source of truth
    const managerService = unifiedDriftManager.getDriftService();
    if (managerService) {
      return managerService;
    }
    
    // If manager doesn't have service, it means drift is not initialized
    console.warn('Drift service not available from unifiedDriftManager');
    return null;
  }, []);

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

  // Debug logging for service state
  useEffect(() => {
    const activeDriftService = getActiveDriftService();
    console.log('🔍 usePerpsOrders Debug:', {
      walletAddress,
      isDriftServiceReadyRedux,
      isDriftServiceReadyDirect,
      isDriftServiceReady,
      hasDriftUserAccountRedux,
      hasDriftUserAccount,
      driftService: !!driftService,
      driftServiceFromManager: !!unifiedDriftManager.getDriftService(),
      activeDriftService: !!activeDriftService,
      orders: orders?.length || 0,
      isLoadingOrders,
      unifiedDriftManagerStatus: unifiedDriftManager.getStatus()
    });
  }, [
    walletAddress,
    isDriftServiceReadyRedux,
    isDriftServiceReadyDirect,
    isDriftServiceReady,
    hasDriftUserAccountRedux,
    hasDriftUserAccount,
    driftService,
    orders,
    isLoadingOrders,
    getActiveDriftService
  ]);

  // Create stable fetch function
  const fetchUserOrders = useCallback(async () => {
    const activeDriftService = getActiveDriftService();
    if (!activeDriftService || !isDriftServiceReady || !hasDriftUserAccount) {
      console.log('Cannot fetch orders: service not ready or no user account');
      return;
    }

    try {
      setIsLoadingOrders(true);
      console.log(`🔍 Fetching perp orders from Redux cache...`);

      // ✅ NEW: Use Redux cached TPSL orders instead of direct API call
      if (!walletAddress) {
        throw new Error('Wallet address not available');
      }
      
      const { fetchTPSLOrders } = require('@/shared/state/perpsPositions');
      const resultAction = await (store.dispatch as any)(fetchTPSLOrders({ 
        walletAddress, 
        forceRefresh: false // Use cache if available
      }));
      
      let allOrders = [];
      if (resultAction.type?.includes('fulfilled')) {
        allOrders = resultAction.payload?.orders || [];
        console.log(`✅ Got ${allOrders.length} orders from cache for orders screen`);
      } else {
        console.log('⚠️ No orders found in cache');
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
      console.warn('Failed to fetch orders - will retry automatically');
      setOrders([]);
    } finally {
      setIsLoadingOrders(false);
    }
  }, [getActiveDriftService, isDriftServiceReady, hasDriftUserAccount, orderFilter]);
  
  // Update ref when fetchUserOrders changes
  useEffect(() => {
    fetchUserOrdersRef.current = fetchUserOrders;
  }, [fetchUserOrders]);

  // Fetch orders when dependencies change - using correct Redux state
  useEffect(() => {
    // Only log and fetch if drift service ready state has actually changed
    if (!isDriftServiceReady || !hasDriftUserAccount || !walletAddress) {
      console.log('📋 Orders: Drift service not ready, no user account, or no wallet');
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
  }, [isDriftServiceReady, hasDriftUserAccount, walletAddress, orderFilter, driftService]);
  
  // Reset initial fetch when account changes
  useEffect(() => {
    hasInitialFetch.current = false;
  }, [hasUserAccount, walletAddress]);

  // Show order confirmation with calculated details
  const handleShowOrderConfirmation = useCallback(async (leverage?: number, isLong?: boolean) => {
    const activeDriftService = getActiveDriftService();
    if (!activeDriftService || !selectedMarket || !isDriftServiceReady) {
      console.warn('Service not ready for order confirmation');
      return;
    }

    const orderAmount = parseFloat(amount) || 15;
    const orderLeverage = leverage || 10; // Default to 10x if no leverage provided

    if (orderAmount <= 0) {
      console.warn('Order size must be greater than 0');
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
        activeDriftService.getPerpPosition(marketIndex).catch(() => null),
        activeDriftService.getPerpMarketAccount(marketIndex),
        activeDriftService.getLeverage().catch(() => null),
        activeDriftService.getTotalCollateral().catch(() => null),
        activeDriftService.getFreeCollateral().catch(() => null)
      ]);

      // Calculate current position size in base asset terms
      const currentPositionSize = currentPosition
        ? parseFloat((currentPosition.baseAssetAmount.toNumber() / 1e9).toFixed(3))
        : 0;

      // Calculate new position after the trade
      const newPositionSize = currentPositionSize + baseAssetAmount;

      // Get real oracle price for auction calculations
      const oracleInfo = activeDriftService.getDriftClient().getOracleDataForPerpMarket(marketIndex);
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
      console.warn('Unable to calculate order details');
    }
  }, [getActiveDriftService, selectedMarket, amount, isLongOrder, currentPrice, isDriftServiceReady]);

  // Place order - Enhanced for both long and short orders
  const handlePlaceOrder = useCallback(async (leverage?: number, explicitIsLong?: boolean): Promise<{ success: boolean; message?: string }> => {
    // ✅ ANALYTICS: Track order execution time (re-render safe - only fires on button press)
    const orderStartTime = Date.now();
    
    // ✅ CRITICAL OPERATION COORDINATION: Start critical operation mode to defer background processing
    const { criticalOperationCoordinator } = require('@/shared/services/criticalOperationCoordinator');
    const operationId = `order_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    
    if (!walletAddress) {
      return { success: false, message: 'Wallet address not available.' };
    }
    
    try {
      criticalOperationCoordinator.startCriticalOperation(
        operationId,
        'order_placement',
        walletAddress,
        {
          leverage,
          explicitIsLong,
          selectedMarket: selectedMarket?.ticker_id,
          amount: parseFloat(amount)
        }
      );
    
      // Get the single drift service instance
      const effectiveDriftService = getActiveDriftService();
    
    // Detailed debugging for service readiness
    console.log('🔍 handlePlaceOrder called with detailed state:', {
      leverage,
      explicitIsLong,
      driftService: !!effectiveDriftService,
      selectedMarket: !!selectedMarket,
      selectedMarketDetails: selectedMarket ? {
        ticker_id: selectedMarket.ticker_id,
        contract_index: selectedMarket.contract_index
      } : null,
      hasDriftUserAccount,
      walletAddress,
      amount,
      unifiedDriftManagerStatus: unifiedDriftManager.getStatus()
    });

    // Comprehensive service readiness validation
    if (!effectiveDriftService) {
      console.error('❌ No drift service available from unifiedDriftManager');
      return { success: false, message: 'Trading service not available. Please try again.' };
    }

    if (!selectedMarket) {
      console.error('❌ No market selected');
      return { success: false, message: 'Please select a market first.' };
    }

    if (!hasDriftUserAccount) {
      console.error('❌ No drift user account');
      return { success: false, message: 'Please initialize your trading account first.' };
    }

    if (!amount || parseFloat(amount) <= 0) {
      console.error('❌ Invalid amount:', amount);
      return { success: false, message: 'Please enter a valid amount.' };
    }

    // Final readiness validation using unifiedDriftManager
    const managerStatus = unifiedDriftManager.getStatus();
    if (!managerStatus.isReady) {
      console.error('❌ UnifiedDriftManager not ready:', managerStatus);
      return { success: false, message: 'Trading service initializing. Please wait.' };
    }

    setIsProcessingOrder(true);

    try {
      const orderAmount = parseFloat(amount); // This is the USD collateral amount
      const marketIndex = selectedMarket.contract_index;
      const orderLeverage = leverage || 10; // Default to 10x if not specified
      
      // Determine order direction based on explicitIsLong parameter or current state
      const isLong = explicitIsLong !== undefined ? explicitIsLong : isLongOrder;
      const direction = isLong ? PositionDirection.LONG : PositionDirection.SHORT;

      // Calculate the notional value for perpetual futures
      // For perpetual futures: orderAmount is the margin/collateral
      // Total notional value = margin × leverage
      const notionalValue = orderAmount * orderLeverage;

      // Place the order using Swift API with notional value in USD
      // Add retry logic for network failures
      let orderResult = null;
      let retryAttempt = 0; // Declare retryAttempt here for broader scope
      const maxRetries = 2;
      
      while (retryAttempt <= maxRetries) {
        try {
          orderResult = await effectiveDriftService.placeMarketOrder(
            marketIndex,
            direction,
            notionalValue, // Pass notional value in USD
            undefined, // stopLossPrice
            undefined, // takeProfitPrice
            false, // isClosePosition - this is an opening order
            undefined // baseAssetAmount - not needed for opening orders
          );
          break; // Success, exit retry loop
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          
          if (errorMessage.includes('Network connection issue') && retryAttempt < maxRetries) {
            retryAttempt++;
            console.log(`🔄 Network error on order attempt ${retryAttempt}, retrying in ${retryAttempt * 1000}ms...`);
            await new Promise(resolve => setTimeout(resolve, retryAttempt * 1000));
            continue;
          }
          
          // If not a network error or we've exhausted retries, throw the error
          throw error;
        }
      }

      console.log('📊 Order placement result:', orderResult);

      if (orderResult) {
        if (walletAddress) {
          console.log('🔄 Starting order verification polling...');
                    
          // ✅ SIMPLIFIED: No need for complex order timestamp tracking

          // ✅ NEW: Invalidate positions cache to ensure fresh data during verification
          dispatch(invalidatePositionsCache({ 
            walletAddress
          }));
          
          // ✅ SIMPLIFIED: Invalidate TPSL cache after order placed
          const { simplePositionPoller } = require('@/shared/services/simplePositionPoller');
          simplePositionPoller.refreshTPSLCache(walletAddress, 'order_placed');
        }
        
        // Optionally refresh orders in background (non-blocking)
        fetchUserOrders().catch(error => {
          console.warn('Failed to refresh orders after placement:', error);
        });
        
        // ✅ ANALYTICS: Track successful order placement with enhanced volume and performance metrics
        analytics.trackEnhancedPerpsTradeAction({
          action: 'position_opened',
          market_symbol: selectedMarket.ticker_id || selectedMarket.base_currency,
          market_index: marketIndex,
          amount_usd: orderAmount, // Legacy field for backward compatibility
          leverage: orderLeverage,
          direction: isLong ? 'LONG' : 'SHORT',
          success: true,
          execution_time_ms: Date.now() - orderStartTime,
          
          // ✅ NEW: Enhanced Volume Metrics
          base_volume_usd: orderAmount,              // Actual collateral invested
          leveraged_volume_usd: notionalValue,       // Total position size
          leverage_multiplier: orderLeverage,        // For easy filtering
          
          // ✅ NEW: Performance Metrics (calculated where possible)
          order_fill_time_ms: Date.now() - orderStartTime,
          optimistic_update_used: true, // Since this is using optimistic updates
          retry_count: retryAttempt,
          
          // ✅ NEW: User Behavior Metrics
          using_stop_loss: false, // No TPSL on initial order placement
          using_take_profit: false,
          trade_automation_level: 'manual', // All orders placed manually in this flow
          
          // Legacy fields (will be enriched by analytics service)
          user_portfolio_value: undefined,
          positions_count: undefined,
        });
        
        // Swift orders are processed instantly - reset loading and return success
        setIsProcessingOrder(false);
        return { success: true, message: 'Order placed successfully!' };
      } else {
        console.error('❌ Order placement failed - no result returned');
        
        // ✅ ANALYTICS: Track failed order placement with enhanced metrics
        analytics.trackEnhancedPerpsTradeAction({
          action: 'position_opened',
          market_symbol: selectedMarket.ticker_id || selectedMarket.base_currency,
          market_index: marketIndex,
          amount_usd: orderAmount, // Legacy field for backward compatibility
          leverage: orderLeverage,
          direction: isLong ? 'LONG' : 'SHORT',
          success: false,
          execution_time_ms: Date.now() - orderStartTime,
          error_type: 'other',
          error_message: 'No result returned from order service',
          
          // ✅ NEW: Enhanced Volume Metrics
          base_volume_usd: orderAmount,              // Actual collateral attempted
          leveraged_volume_usd: notionalValue,       // Total position size attempted
          leverage_multiplier: orderLeverage,        // For easy filtering
          
          // ✅ NEW: Performance Metrics
          order_fill_time_ms: Date.now() - orderStartTime,
          retry_count: retryAttempt,
          optimistic_update_used: true,
          
          // ✅ NEW: User Behavior Metrics
          using_stop_loss: false,
          using_take_profit: false,
          trade_automation_level: 'manual',
        });
        
        setIsProcessingOrder(false); // Reset loading state on failure
        return { success: false, message: 'Failed to place order. Please try again.' };
      }
    } catch (error) {
      console.error('❌ Error placing order:', error);
      
      let errorMessage = 'Failed to place order. Please try again.';
      if (error instanceof Error) {
        if (error.message.includes('insufficient')) {
          errorMessage = 'Insufficient balance to place this order.';
        } else if (error.message.includes('Network connection issue')) {
          errorMessage = 'Connection issue. Please check your internet and try again.';
        } else if (error.message.includes('network') || error.message.includes('Network request failed')) {
          errorMessage = 'Network error. Please check your connection and retry.';
        } else if (error.message.includes('User account does not exist')) {
          errorMessage = 'Account not found. Please initialize your trading account first.';
        } else if (error.message.includes('unable to infer src variant')) {
          errorMessage = 'Wallet signature error. Please try again.';
        } else if (error.message.includes('timeout')) {
          errorMessage = 'Request timed out. Please try again.';
        } else if (error.message.includes('DriftClient is not properly subscribed')) {
          errorMessage = 'Connection unstable. Please wait a moment and try again.';
        } else {
          errorMessage = error.message;
        }
      }
      
      // ✅ ANALYTICS: Track error during order placement (re-render safe - only fires once per error)
      const orderAmount = parseFloat(amount) || 0;
      const orderLeverage = leverage || 10;
      const isLong = explicitIsLong !== undefined ? explicitIsLong : isLongOrder;
      
      // Determine error type from error message
      let errorType: 'network' | 'insufficient_funds' | 'market_error' | 'user_error' | 'drift_service' | 'other' = 'other';
      if (error instanceof Error) {
        const errorMsg = error.message.toLowerCase();
        if (errorMsg.includes('insufficient') || errorMsg.includes('balance')) {
          errorType = 'insufficient_funds';
        } else if (errorMsg.includes('network') || errorMsg.includes('connection') || errorMsg.includes('timeout')) {
          errorType = 'network';
        } else if (errorMsg.includes('market') || errorMsg.includes('price')) {
          errorType = 'market_error';
        } else if (errorMsg.includes('account') || errorMsg.includes('signature') || errorMsg.includes('user')) {
          errorType = 'user_error';
        } else if (errorMsg.includes('drift') || errorMsg.includes('client')) {
          errorType = 'drift_service';
        }
      }
      
      analytics.trackEnhancedPerpsTradeAction({
        action: 'position_opened',
        market_symbol: selectedMarket?.ticker_id || selectedMarket?.base_currency || 'unknown',
        market_index: selectedMarket?.contract_index,
        amount_usd: orderAmount, // Legacy field for backward compatibility
        leverage: orderLeverage,
        direction: isLong ? 'LONG' : 'SHORT',
        success: false,
        execution_time_ms: Date.now() - orderStartTime,
        error_type: errorType,
        error_message: error instanceof Error ? error.message : String(error),
        
        // ✅ NEW: Enhanced Volume Metrics
        base_volume_usd: orderAmount,              // Actual collateral attempted
        leveraged_volume_usd: orderAmount * orderLeverage, // Total position size attempted
        leverage_multiplier: orderLeverage,        // For easy filtering
        
        // ✅ NEW: Performance Metrics
        order_fill_time_ms: Date.now() - orderStartTime,
        retry_count: 0, // Error occurred before retries could be attempted
        optimistic_update_used: true,
        
        // ✅ NEW: User Behavior Metrics
        using_stop_loss: false,
        using_take_profit: false,
        trade_automation_level: 'manual',
      });
      
      setIsProcessingOrder(false); // Reset loading state on error
      return { success: false, message: errorMessage };
    }
    } catch (criticalOpError) {
      console.error('❌ Critical operation coordination error:', criticalOpError);
      setIsProcessingOrder(false);
      return { success: false, message: 'Order placement failed due to system error. Please try again.' };
    } finally {
      // ✅ CRITICAL OPERATION COORDINATION: Always end critical operation mode
      try {
        criticalOperationCoordinator.endCriticalOperation(operationId);
      } catch (coordinatorError) {
        console.warn('⚠️ Failed to end critical operation:', coordinatorError);
      }
    }
  }, [
    getActiveDriftService,
    selectedMarket,
    hasDriftUserAccount,
    amount,
    isLongOrder,
    currentPrice,
    walletAddress,
    dispatch,
    fetchUserOrders,
    analytics
  ]);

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
    
    // Service state for debugging
    isDriftServiceReady,
    hasDriftUserAccount,
    
    // Handlers
    fetchUserOrders,
    handleOrderFilterChange,
    handleShowOrderConfirmation,
    handlePlaceOrder,
    handleCloseOrderConfirmation,
    setIsLongOrder,
  };
}; 