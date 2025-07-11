import React, { useMemo, useRef } from 'react';
import {
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  PanResponder,
  Animated,
  Dimensions,
  Alert,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';

import styles from './PerpsScreen.styles';

// Import components
import PerpsHeader from './components/PerpsHeader';
import PriceInfoModal from './components/PriceInfoModal';
import MarketSelectModal from './components/MarketSelectModal';
import DepositModal from './components/DepositModal';
import WithdrawModal from './components/WithdrawModal';
import TokenSelectionModal from './components/TokenSelectionModal';
import OrderConfirmationModal from './components/OrderConfirmationModal';
import OrdersModal from './components/OrdersModal';
import Positions from './components/Positions';
import TradeControls, { FixedTradeSlider } from './components/TradeControls';
import PerpsChart from './components/PerpsChart';
import LeverageDrawer from './components/LeverageDrawer';

// Import hooks
import { usePerpsData } from './hooks/usePerpsData';
import { usePerpsBalances } from './hooks/usePerpsBalances';
import { usePerpsOrders } from './hooks/usePerpsOrders';
import { usePerpsPositions } from './hooks/usePerpsPositions';
import { usePerpsModals } from './hooks/usePerpsModals';

// Import utils
import { formatOrderDirection, formatOrderType, formatOrderStatus, getOrderStatusColor, getDirectionColor } from './utils/perpsUtils';

const PerpsScreen = () => {
  const navigation = useNavigation();
  const scrollRef = useRef<ScrollView>(null);

  // Use custom hooks
  const { markets, isLoadingMarkets, selectedMarket, tokenAddresses, tokenImages, handleSelectMarket } = usePerpsData();
  const { balance, hasUserAccount, isLoadingBalance, isProcessingDeposit, isProcessingWithdraw, walletBalances, freeCollateral, handleDriftDeposit, handleWithdraw } = usePerpsBalances(); // Remove forceRefreshBalance - no longer needed
  const {
    isPriceModalVisible, setPriceModalVisible, isMarketModalVisible, setMarketModalVisible,
    isDepositModalVisible, setDepositModalVisible, isWithdrawModalVisible, setWithdrawModalVisible,
    isTokenSelectionModalVisible, setTokenSelectionModalVisible, isWithdrawTokenSelectionModalVisible, setWithdrawTokenSelectionModalVisible,
    isOrdersModalVisible, setOrdersModalVisible, isLeverageDrawerVisible, leverageDrawerIsLong,
    depositAmount, withdrawAmount, selectedToken, setSelectedToken, selectedWithdrawToken, setSelectedWithdrawToken,
    searchQuery, chartTimeframe, currentPrice, currentPriceChange, value, amount,
    handlePriceChange, handlePriceChangeWithPercent, resetPriceState, handleVolumeChange, handleChartReady, onValueChange, onAmountChange, onMaxPress,
    handleCloseDepositModal, handleCloseWithdrawModal, handleCloseOrdersModal, handleCloseLeverageDrawer, handleOpenLeverageDrawer
  } = usePerpsModals();

  const {
    orders, isLoadingOrders, orderFilter, isOrderConfirmationVisible, orderDetails, isLongOrder, isProcessingOrder,
    fetchUserOrders, handleOrderFilterChange, handleShowOrderConfirmation, handlePlaceOrder, handleCloseOrderConfirmation, setIsLongOrder
  } = usePerpsOrders(selectedMarket, hasUserAccount, amount, currentPrice || undefined);

  const { positions, isLoadingPositions, fetchUserPositions, handleClosePosition, handleEditStopLoss } = usePerpsPositions(markets, hasUserAccount, fetchUserOrders);

  // Pan responder for market modal
  const pan = useRef(new Animated.ValueXY()).current;

  const marketModalPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderMove: (e, gestureState) => {
          pan.setValue({ x: 0, y: Math.max(0, gestureState.dy) });
        },
        onPanResponderRelease: (e, gestureState) => {
          if (gestureState.dy > 150 || gestureState.vy > 0.5) {
            Animated.timing(pan, {
              toValue: { x: 0, y: Dimensions.get('window').height },
              duration: 200,
              useNativeDriver: false,
            }).start(() => {
              setMarketModalVisible(false);
              pan.setValue({ x: 0, y: 0 });
            });
          } else if (gestureState.dy < 5 && gestureState.dx < 5) {
            setMarketModalVisible(false);
          } else {
            Animated.spring(pan, {
              toValue: { x: 0, y: 0 },
              useNativeDriver: false,
            }).start();
          }
        },
      }),
    [pan, setMarketModalVisible],
  );

  const filteredMarkets = useMemo(() => {
    let filtered = markets;
    if (searchQuery) {
      filtered = markets.filter((market) =>
        market.ticker_id.toLowerCase().includes(searchQuery.toLowerCase()),
      );
    }
    return filtered;
  }, [markets, searchQuery]);

  // Navigation handlers
  const handleOpenLongOrder = () => {
    console.log('🚀 handleOpenLongOrder called - opening leverage drawer for LONG');
    handleOpenLeverageDrawer(true);
  };

  const handleOpenShortOrder = () => {
    console.log('📉 handleOpenShortOrder called - opening leverage drawer for SHORT');
    handleOpenLeverageDrawer(false);
  };

  const handleDeposit = () => {
    console.log('💳 handleDeposit called - opening deposit modal');
    setDepositModalVisible(true);
  };

  const handleOpenOrdersModal = () => {
    setOrdersModalVisible(true);
  };

  const handlePricesUpdated = (marketIndex: number, stopLoss: number | null, takeProfit: number | null) => {
    console.log('Position prices updated in PerpsScreen:', { marketIndex, stopLoss, takeProfit });
    // Refresh positions to show updated prices
    fetchUserPositions();
  };

  const handlePlaceOrderFromDrawer = async (leverage: number): Promise<{ success: boolean; message?: string }> => {
    // Set the order direction and place the order directly
    try {
      // Set the order direction first  
      setIsLongOrder(leverageDrawerIsLong);

      // Place the order with the specified leverage
      const success = await handlePlaceOrder(leverage);
      if (success) {
        return {
          success: true,
          message: `Successfully placed ${leverageDrawerIsLong ? 'long' : 'short'} order!`
        };
      } else {
        return {
          success: false,
          message: 'Failed to place order'
        };
      }
    } catch (error) {
      console.error('Error placing order from drawer:', error);
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to place order'
      };
    }
  };

  // Calculate if user has insufficient balance
  const amountValue = parseFloat(amount) || 0;
  // Add small tolerance for floating-point precision issues (especially with Max/50% buttons)
  const tolerance = 0.01; // 1 cent tolerance for rounding errors (increased for robustness)
  const hasInsufficientBalance = !hasUserAccount || freeCollateral <= 0 || amountValue > (freeCollateral + tolerance); // Use freeCollateral instead of balance

  // Debug logging for slider function selection
  console.log('💰 Balance check for slider:', {
    hasUserAccount,
    balance,
    freeCollateral, // Add freeCollateral to debug logs
    amountValue,
    hasInsufficientBalance,
    sliderLongAction: hasInsufficientBalance ? 'handleDeposit' : 'handleOpenLongOrder',
    sliderShortAction: hasInsufficientBalance ? 'handleDeposit' : 'handleOpenShortOrder'
  });

  // Debug logging for insufficient balance issues
  if (amountValue > 0 && hasInsufficientBalance && hasUserAccount && freeCollateral > 0) { // Use freeCollateral instead of balance
    console.log('🔍 Insufficient balance debug:', {
      amount: amount,
      amountValue: amountValue,
      balance: balance,
      freeCollateral: freeCollateral, // Add freeCollateral to debug logs
      tolerance: tolerance,
      comparison: amountValue > (freeCollateral + tolerance), // Use freeCollateral instead of balance
      difference: amountValue - freeCollateral // Use freeCollateral instead of balance
    });
  }

  return (
    <View style={styles.container}>
      <PerpsHeader
        selectedMarket={selectedMarket}
        tokenAddresses={tokenAddresses}
        currentPrice={currentPrice}
        currentPriceChange={currentPriceChange}
        onMarketPress={() => setMarketModalVisible(true)}
        onPricePress={() => setPriceModalVisible(true)}
      />

      <PriceInfoModal
        visible={isPriceModalVisible}
        onClose={() => setPriceModalVisible(false)}
        selectedMarket={selectedMarket}
      />

      <MarketSelectModal
        visible={isMarketModalVisible}
        onClose={() => setMarketModalVisible(false)}
        markets={filteredMarkets}
        isLoadingMarkets={isLoadingMarkets}
        tokenAddresses={tokenAddresses}
        onSelectMarket={(market) => handleSelectMarket(market, resetPriceState)}
      />

      <DepositModal
        visible={isDepositModalVisible}
        onClose={handleCloseDepositModal}
        hasUserAccount={hasUserAccount}
        onDeposit={handleDriftDeposit}
        isProcessingDeposit={isProcessingDeposit}
        selectedToken={selectedToken}
        onSelectToken={setSelectedToken}
        onOpenTokenSelection={() => setTokenSelectionModalVisible(true)}
        walletBalances={walletBalances}
        tokenImages={tokenImages}
      />

      <TokenSelectionModal
        visible={isTokenSelectionModalVisible}
        onClose={() => setTokenSelectionModalVisible(false)}
        onSelectToken={(token) => {
          setSelectedToken(token);
          setTokenSelectionModalVisible(false);
        }}
        walletBalances={walletBalances}
        tokenImages={tokenImages}
        title="Select Payment Method"
        isWithdraw={false}
      />

      <WithdrawModal
        visible={isWithdrawModalVisible}
        onClose={handleCloseWithdrawModal}
        onWithdraw={handleWithdraw}
        isProcessingWithdraw={isProcessingWithdraw}
        selectedWithdrawToken={selectedWithdrawToken}
        onSelectWithdrawToken={setSelectedWithdrawToken}
        onOpenTokenSelection={() => setWithdrawTokenSelectionModalVisible(true)}
        balance={balance}
        tokenImages={tokenImages}
      />

      <TokenSelectionModal
        visible={isWithdrawTokenSelectionModalVisible}
        onClose={() => setWithdrawTokenSelectionModalVisible(false)}
        onSelectToken={(token) => {
          setSelectedWithdrawToken(token);
          setWithdrawTokenSelectionModalVisible(false);
        }}
        walletBalances={walletBalances}
        tokenImages={tokenImages}
        title="Select Token to Withdraw"
        isWithdraw={true}
        availableBalance={balance}
      />

      <OrderConfirmationModal
        visible={isOrderConfirmationVisible}
        onClose={handleCloseOrderConfirmation}
        onConfirm={handlePlaceOrder}
        isProcessingOrder={isProcessingOrder}
        isLongOrder={isLongOrder}
        selectedMarketSymbol={selectedMarket?.base_currency || 'SOL'}
        orderDetails={orderDetails}
      />

      <OrdersModal
        visible={isOrdersModalVisible}
        onClose={handleCloseOrdersModal}
        orders={orders}
        isLoadingOrders={isLoadingOrders}
        hasUserAccount={hasUserAccount}
        orderFilter={orderFilter}
        onFilterChange={handleOrderFilterChange}
        onRefresh={fetchUserOrders}
        selectedMarketSymbol={selectedMarket?.base_currency || 'SOL'}
      />

      <LeverageDrawer
        visible={isLeverageDrawerVisible}
        onClose={handleCloseLeverageDrawer}
        onReopen={() => handleOpenLeverageDrawer(leverageDrawerIsLong)}
        isLong={leverageDrawerIsLong}
        selectedMarketSymbol={selectedMarket?.base_currency || 'SOL'}
        orderAmount={parseFloat(amount) || 15}
        onPlaceOrder={handlePlaceOrderFromDrawer}
        isProcessingOrder={isProcessingOrder}
        currentPrice={currentPrice || undefined}
        marketIndex={selectedMarket?.contract_index}
        freeCollateral={freeCollateral}
      // Remove forceRefreshBalance prop - issue is fixed
      />

      <View style={{ flex: 1 }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContainer}
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            ref={scrollRef}
          >
            <PerpsChart
              selectedMarket={selectedMarket}
              chartTimeframe={chartTimeframe}
              onPriceChange={handlePriceChangeWithPercent}
              onVolumeChange={handleVolumeChange}
              onReady={handleChartReady}
            />

            <TradeControls
              amount={amount}
              value={value}
              balance={balance}
              freeCollateral={freeCollateral} // Pass freeCollateral to TradeControls
              isLoadingBalance={isLoadingBalance}
              hasInsufficientBalance={hasInsufficientBalance}
              onValueChange={(val) => onValueChange(val, freeCollateral)} // Use freeCollateral instead of balance
              onAmountChange={(text) => onAmountChange(text, freeCollateral)} // Use freeCollateral instead of balance
            />

            <Positions
              positions={positions}
              isLoadingPositions={isLoadingPositions}
              onClosePosition={handleClosePosition}
              onEditStopLoss={handleEditStopLoss}
              onRefresh={fetchUserPositions}
              onPricesUpdated={handlePricesUpdated}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </View>

      {/* Fixed Trade Slider - positioned outside scroll view */}
      <FixedTradeSlider
        amount={amount}
        isLoadingBalance={isLoadingBalance}
        onLongPress={hasInsufficientBalance ? handleDeposit : handleOpenLongOrder}
        onShortPress={hasInsufficientBalance ? handleDeposit : handleOpenShortOrder}
      />
    </View>
  );
};

export default PerpsScreen; 