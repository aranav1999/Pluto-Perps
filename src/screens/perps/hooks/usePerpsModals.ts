import React, { useState, useCallback } from 'react';
import { useRoute, useNavigation, useFocusEffect } from '@react-navigation/native';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { CandleData } from '@/screens/perps/components/TradingViewChart';

const defaultSolToken: TokenInfo = {
  address: 'So11111111111111111111111111111111111111112',
  symbol: 'SOL',
  name: 'Solana',
  decimals: 9,
  logoURI: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
};

export const usePerpsModals = () => {
  const route = useRoute();
  const navigation = useNavigation();

  // Modal visibility states
  const [isPriceModalVisible, setPriceModalVisible] = useState(false);
  const [isMarketModalVisible, setMarketModalVisible] = useState(false);
  const [isDepositModalVisible, setDepositModalVisible] = useState(false);
  const [isWithdrawModalVisible, setWithdrawModalVisible] = useState(false);
  const [isTokenSelectionModalVisible, setTokenSelectionModalVisible] = useState(false);
  const [isWithdrawTokenSelectionModalVisible, setWithdrawTokenSelectionModalVisible] = useState(false);
  const [isOrdersModalVisible, setOrdersModalVisible] = useState(false);
  const [isLeverageDrawerVisible, setLeverageDrawerVisible] = useState(false);
  const [leverageDrawerIsLong, setLeverageDrawerIsLong] = useState(true);

  // Form states
  const [depositAmount, setDepositAmount] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [selectedToken, setSelectedToken] = useState<TokenInfo>(defaultSolToken);
  const [selectedWithdrawToken, setSelectedWithdrawToken] = useState<TokenInfo>(defaultSolToken);
  const [searchQuery, setSearchQuery] = useState('');

  // Chart state
  const [chartTimeframe, setChartTimeframe] = useState('1m');
  const [currentPrice, setCurrentPrice] = useState<number | null>(null);
  const [currentPriceChange, setCurrentPriceChange] = useState<number | null>(null);

  // Trade controls state
  const [value, setValue] = useState(0);
  const [amount, setAmount] = useState('');

  // Check for navigation params to auto-open modals
  useFocusEffect(
    React.useCallback(() => {
      const params = route.params as any;
      if (params?.openDeposit) {
        console.log('Auto-opening deposit modal from navigation params');
        setDepositModalVisible(true);
        navigation.setParams({ openDeposit: undefined } as any);
      } else if (params?.openWithdraw) {
        console.log('Auto-opening withdraw modal from navigation params');
        setWithdrawModalVisible(true);
        navigation.setParams({ openWithdraw: undefined } as any);
      }
    }, [route.params, navigation])
  );

  // Chart event handlers
  const handlePriceChange = useCallback((candle: CandleData) => {
    setCurrentPrice(candle.close);
  }, []);

  const handlePriceChangeWithPercent = useCallback((candle: CandleData) => {
    setCurrentPrice(candle.close);
    if (candle.priceChangePercent !== undefined) {
      setCurrentPriceChange(candle.priceChangePercent);
    }
  }, []);

  // Function to reset price state when market changes
  const resetPriceState = useCallback(() => {
    console.log('Resetting price state for market change');
    setCurrentPrice(null);
    setCurrentPriceChange(null);
  }, []);

  const handleVolumeChange = useCallback((volume: number) => {
    console.log('Volume update:', volume);
  }, []);

  const handleChartReady = useCallback(() => {
    console.log('PerpsScreen: TradingView chart is ready');
  }, []);

  // Trade controls handlers
  const onValueChange = useCallback((val: number, balance: number) => {
    const roundedValue = Math.round(val);
    setValue(roundedValue);
    if (balance > 0) {
      // Ensure the calculated amount never exceeds the actual balance due to rounding
      const calculatedAmount = balance * (roundedValue / 100);
      const roundedAmount = parseFloat(calculatedAmount.toFixed(2));
      const newAmount = Math.min(roundedAmount, balance).toFixed(2);
      setAmount(newAmount);
    }
  }, []);

  const onAmountChange = useCallback((text: string, balance: number) => {
    setAmount(text);
    const numericAmount = parseFloat(text);
    if (!isNaN(numericAmount) && balance > 0) {
      const percentage = (numericAmount / balance) * 100;
      setValue(Math.min(100, Math.max(0, percentage)));
    } else if (text === '') {
      setValue(0);
    }
  }, []);

  const onMaxPress = useCallback((balance: number) => {
    setValue(100);
    // Ensure the max amount never exceeds the actual balance due to rounding
    const roundedAmount = parseFloat(balance.toFixed(2));
    const maxAmount = Math.min(roundedAmount, balance).toFixed(2);
    setAmount(maxAmount);
  }, []);

  // Modal close handlers
  const handleCloseDepositModal = useCallback(() => {
    setDepositModalVisible(false);
    setDepositAmount('');
    setTokenSelectionModalVisible(false);
  }, []);

  const handleCloseWithdrawModal = useCallback(() => {
    setWithdrawModalVisible(false);
    setWithdrawAmount('');
    setWithdrawTokenSelectionModalVisible(false);
  }, []);

  const handleCloseOrdersModal = useCallback(() => {
    setOrdersModalVisible(false);
  }, []);

  const handleCloseLeverageDrawer = useCallback(() => {
    setLeverageDrawerVisible(false);
  }, []);

  const handleOpenLeverageDrawer = useCallback((isLong: boolean) => {
    console.log('🎯 handleOpenLeverageDrawer called with isLong:', isLong);
    setLeverageDrawerIsLong(isLong);
    setLeverageDrawerVisible(true);
    console.log('✅ LeverageDrawer state updated - visible: true, isLong:', isLong);
  }, []);

  // Keypad handlers
  const handleKeypadPress = useCallback((key: string) => {
    if (key === 'backspace') {
      setDepositAmount(prev => prev.slice(0, -1));
    } else if (key === '.') {
      setDepositAmount(prev => prev.includes('.') ? prev : prev + key);
    } else {
      setDepositAmount(prev => (prev === '0' && key !== '.') ? key : prev + key);
    }
  }, []);

  const handleWithdrawKeypadPress = useCallback((key: string) => {
    if (key === 'backspace') {
      setWithdrawAmount(prev => prev.slice(0, -1));
    } else if (key === '.') {
      setWithdrawAmount(prev => prev.includes('.') ? prev : prev + key);
    } else {
      setWithdrawAmount(prev => (prev === '0' && key !== '.') ? key : prev + key);
    }
  }, []);

  const handleMinimumAmount = useCallback(() => {
    setDepositAmount('10');
  }, []);

  return {
    // Modal visibility states
    isPriceModalVisible,
    setPriceModalVisible,
    isMarketModalVisible,
    setMarketModalVisible,
    isDepositModalVisible,
    setDepositModalVisible,
    isWithdrawModalVisible,
    setWithdrawModalVisible,
    isTokenSelectionModalVisible,
    setTokenSelectionModalVisible,
    isWithdrawTokenSelectionModalVisible,
    setWithdrawTokenSelectionModalVisible,
    isOrdersModalVisible,
    setOrdersModalVisible,
    isLeverageDrawerVisible,
    setLeverageDrawerVisible,
    leverageDrawerIsLong,
    setLeverageDrawerIsLong,

    // Form states
    depositAmount,
    setDepositAmount,
    withdrawAmount,
    setWithdrawAmount,
    selectedToken,
    setSelectedToken,
    selectedWithdrawToken,
    setSelectedWithdrawToken,
    searchQuery,
    setSearchQuery,

    // Chart state
    chartTimeframe,
    setChartTimeframe,
    currentPrice,
    setCurrentPrice,
    currentPriceChange,

    // Trade controls state
    value,
    setValue,
    amount,
    setAmount,

    // Event handlers
    handlePriceChange,
    handlePriceChangeWithPercent,
    resetPriceState,
    handleVolumeChange,
    handleChartReady,
    onValueChange,
    onAmountChange,
    onMaxPress,

    // Modal handlers
    handleCloseDepositModal,
    handleCloseWithdrawModal,
    handleCloseOrdersModal,
    handleCloseLeverageDrawer,
    handleOpenLeverageDrawer,
    handleKeypadPress,
    handleWithdrawKeypadPress,
    handleMinimumAmount,
  };
}; 