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
import { useNavigation } from '@react-navigation/native';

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
import TradeControls from './components/TradeControls';
import PerpsChart from './components/PerpsChart';
import LeverageDrawer from './components/LeverageDrawer';

// Import hooks
import { usePerpsData } from './hooks/usePerpsData';
import { usePerpsBalances } from './hooks/usePerpsBalances';
import { usePerpsOrders } from './hooks/usePerpsOrders';
import { usePerpsPositions } from './hooks/usePerpsPositions';
import { usePerpsModals } from './hooks/usePerpsModals';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';

// Import utils
import { formatOrderDirection, formatOrderType, formatOrderStatus, getOrderStatusColor, getDirectionColor } from './utils/perpsUtils';

const DEPOSIT_TOKENS: TokenInfo[] = [
  {
    symbol: 'SOL',
    name: 'Solana',
    address: 'So11111111111111111111111111111111111111112',
    decimals: 9,
    logoURI: '',
  },
  {
    symbol: 'USDC',
    name: 'USD Coin',
    address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    decimals: 6,
    logoURI: '',
  },
  {
    symbol: 'SEND',
    name: 'Send',
    address: 'SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa',
    decimals: 9,
    logoURI: '',
  },
];

const PerpsScreen = () => {
  const navigation = useNavigation();
  const scrollRef = useRef<ScrollView>(null);

  // Use custom hooks
  const { markets, isLoadingMarkets, selectedMarket, tokenAddresses, tokenImages, handleSelectMarket } = usePerpsData();
  const { balance, hasUserAccount, isLoadingBalance, isProcessingDeposit, isProcessingWithdraw, walletBalances, handleDriftDeposit, handleWithdraw } = usePerpsBalances();
  const {
    isPriceModalVisible, setPriceModalVisible, isMarketModalVisible, setMarketModalVisible,
    isDepositModalVisible, setDepositModalVisible, isWithdrawModalVisible, setWithdrawModalVisible,
    isTokenSelectionModalVisible, setTokenSelectionModalVisible, isWithdrawTokenSelectionModalVisible, setWithdrawTokenSelectionModalVisible,
    isOrdersModalVisible, setOrdersModalVisible, isLeverageDrawerVisible, leverageDrawerIsLong,
    depositAmount, withdrawAmount, selectedToken, setSelectedToken, selectedWithdrawToken, setSelectedWithdrawToken,
    searchQuery, chartTimeframe, currentPrice, value, amount,
    handlePriceChange, handleVolumeChange, handleChartReady, onValueChange, onAmountChange, onMaxPress,
    handleCloseDepositModal, handleCloseWithdrawModal, handleCloseOrdersModal, handleCloseLeverageDrawer, handleOpenLeverageDrawer
  } = usePerpsModals();

  const {
    orders, isLoadingOrders, orderFilter, isOrderConfirmationVisible, orderDetails, isLongOrder, isProcessingOrder,
    fetchUserOrders, handleOrderFilterChange, handleShowOrderConfirmation, handlePlaceOrder, handleCloseOrderConfirmation, setIsLongOrder
  } = usePerpsOrders(selectedMarket, hasUserAccount, amount);

  const { positions, isLoadingPositions, handleClosePosition, handleEditStopLoss } = usePerpsPositions(markets, hasUserAccount, fetchUserOrders);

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
    handleOpenLeverageDrawer(true);
  };

  const handleOpenShortOrder = () => {
    handleOpenLeverageDrawer(false);
  };

  const handleDeposit = () => {
    setDepositModalVisible(true);
  };

  const handleOpenOrdersModal = () => {
    setOrdersModalVisible(true);
  };

  const handlePlaceOrderFromDrawer = async (leverage: number) => {
    // Set the order direction and place the order directly
    try {
      // Set the order direction first  
      setIsLongOrder(leverageDrawerIsLong);

      // Place the order with the specified leverage
      const success = await handlePlaceOrder(leverage);
      if (success) {
        handleCloseLeverageDrawer();
      }
    } catch (error) {
      console.error('Error placing order from drawer:', error);
    }
  };

  // Calculate if user has insufficient balance
  const amountValue = parseFloat(amount) || 0;
  const hasInsufficientBalance = !hasUserAccount || balance <= 0 || amountValue > balance;

  return (
    <View style={styles.container}>
      <PerpsHeader
        selectedMarket={selectedMarket}
        tokenAddresses={tokenAddresses}
        currentPrice={currentPrice}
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
        onSelectMarket={handleSelectMarket}
      />

      <DepositModal
        visible={isDepositModalVisible}
        onClose={handleCloseDepositModal}
        hasUserAccount={hasUserAccount}
        onDeposit={async (amount: string, token: TokenInfo) => {
          const result = await handleDriftDeposit(amount, token);
          return result === true;
        }}
        isProcessingDeposit={isProcessingDeposit}
        selectedToken={selectedToken}
        onSelectToken={(token: TokenInfo) => setSelectedToken(token)}
        onOpenTokenSelection={() => setTokenSelectionModalVisible(true)}
        walletBalances={walletBalances}
        tokenImages={tokenImages}
      />

      <TokenSelectionModal
        visible={isTokenSelectionModalVisible}
        onClose={() => setTokenSelectionModalVisible(false)}
        onSelectToken={(token: TokenInfo) => {
          setSelectedToken(token);
          setTokenSelectionModalVisible(false);
        }}
        walletBalances={walletBalances}
        tokenImages={tokenImages}
        title="Select Payment Method"
        isWithdraw={false}
        tokenOptions={DEPOSIT_TOKENS}
      />

      <WithdrawModal
        visible={isWithdrawModalVisible}
        onClose={handleCloseWithdrawModal}
        onWithdraw={async (amount: string, token: TokenInfo) => {
          const result = await handleWithdraw(amount, token);
          return result === true;
        }}
        isProcessingWithdraw={isProcessingWithdraw}
        selectedWithdrawToken={selectedWithdrawToken}
        onSelectWithdrawToken={(token: TokenInfo) => setSelectedWithdrawToken(token)}
        onOpenTokenSelection={() => setWithdrawTokenSelectionModalVisible(true)}
        balance={balance}
        tokenImages={tokenImages}
      />

      <TokenSelectionModal
        visible={isWithdrawTokenSelectionModalVisible}
        onClose={() => setWithdrawTokenSelectionModalVisible(false)}
        onSelectToken={(token: TokenInfo) => {
          setSelectedWithdrawToken(token);
          setWithdrawTokenSelectionModalVisible(false);
        }}
        walletBalances={walletBalances}
        tokenImages={tokenImages}
        title="Select Token to Withdraw"
        isWithdraw={true}
        availableBalance={balance}
        tokenOptions={DEPOSIT_TOKENS}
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
              onPriceChange={handlePriceChange}
              onVolumeChange={handleVolumeChange}
              onReady={handleChartReady}
            />

            <TradeControls
              amount={amount}
              value={value}
              balance={balance}
              isLoadingBalance={isLoadingBalance}
              hasInsufficientBalance={hasInsufficientBalance}
              onValueChange={(val) => onValueChange(val, balance)}
              onLongPress={hasInsufficientBalance ? handleDeposit : handleOpenLongOrder}
              onShortPress={hasInsufficientBalance ? handleDeposit : handleOpenShortOrder}
            />

            <Positions
              positions={positions}
              isLoadingPositions={isLoadingPositions}
              onClosePosition={handleClosePosition}
              onEditStopLoss={handleEditStopLoss}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </View>
  );
};

export default PerpsScreen; 