import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Modal,
  FlatList,
  ActivityIndicator,
  Dimensions,
  PanResponder,
  Animated,
  Image,
  Alert,
} from 'react-native';
import Slider from '@react-native-community/slider';
import AppHeader from '@/core/shared-ui/AppHeader';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import TokenImage from '@/shared/components/TokenImage';
import axios from 'axios';
import { DriftMarket } from '@/shared/types/drift';
import Icons from '@/assets/svgs';
import {
  searchTokens
} from '@/modules/data-module/services/tokenService';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { getTokenImageFromBirdeye } from '@/shared/services/birdeyeBulkTokenService';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { PositionDirection } from '@drift-labs/sdk';
import { useRoute, useNavigation, useFocusEffect } from '@react-navigation/native';
import { DriftTradingViewChart } from '@/components/DriftTradingViewChart';

const formatUsd = (value: number | string) => {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return '$0';

  if (num >= 1_000_000_000) {
    return `$${(num / 1_000_000_000).toFixed(2)}B`;
  }
  if (num >= 1_000_000) {
    return `$${(num / 1_000_000).toFixed(2)}M`;
  }
  if (num >= 1_000) {
    return `$${(num / 1_000).toFixed(2)}K`;
  }
  return `$${num.toFixed(2)}`;
};

const formatPrice = (value: number | string) => {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return '$0.00';
  return `$${num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}`;
};

const InfoRow = ({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={[styles.infoValue, valueColor ? { color: valueColor } : {}]}>
      {value}
    </Text>
  </View>
);

const PerpsScreen = () => {
  const route = useRoute();
  const navigation = useNavigation();
  
  const [value, setValue] = React.useState(0);
  const [amount, setAmount] = React.useState('');
  const [isPriceModalVisible, setPriceModalVisible] = React.useState(false);
  const [isMarketModalVisible, setMarketModalVisible] = React.useState(false);
  const [markets, setMarkets] = useState<DriftMarket[]>([]);
  const [isLoadingMarkets, setIsLoadingMarkets] = useState(true);
  const [selectedMarket, setSelectedMarket] = useState<DriftMarket | null>(
    null,
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All Markets');
  const [
    tokenAddresses,
    setTokenAddresses,
  ] = useState<Record<string, string>>({});
  const [countdown, setCountdown] = useState('');
  const pan = React.useRef(new Animated.ValueXY()).current;
  const panY = React.useRef(0);
  
  // Drift balance state
  const [balance, setBalance] = useState<number>(0);
  const [hasUserAccount, setHasUserAccount] = useState(false);
  const [isLoadingBalance, setIsLoadingBalance] = useState(true);
  const [isProcessingDeposit, setIsProcessingDeposit] = useState(false);

  // Long Order Modal State
  const [isLongOrderModalVisible, setLongOrderModalVisible] = useState(false);
  const [orderSize, setOrderSize] = useState(15);
  const [leverage, setLeverage] = useState(10);
  const [isProcessingOrder, setIsProcessingOrder] = useState(false);
  
  // Short Order Modal State
  const [isShortOrderModalVisible, setShortOrderModalVisible] = useState(false);
  const [shortOrderSize, setShortOrderSize] = useState(15);
  const [shortLeverage, setShortLeverage] = useState(10);
  const [isProcessingShortOrder, setIsProcessingShortOrder] = useState(false);
  
  // Order Confirmation Modal State
  const [isOrderConfirmationVisible, setOrderConfirmationVisible] = useState(false);
  const [orderDetails, setOrderDetails] = useState<{
    feeTier: string;
    estimatedLiquidationPrice: string;
    currentPosition: string;
    newPosition: string;
    orderValue: string;
    auctionStartPrice: string;
    maxPrice: string;
  } | null>(null);
  const [isLongOrder, setIsLongOrder] = useState(true); // Track if the confirmation modal is for Long or Short

  // Initialize drift service
  const { driftService, isInitializing } = useDrift();

  // Deposit modal state
  const [isDepositModalVisible, setDepositModalVisible] = useState(false);
  const [depositAmount, setDepositAmount] = useState('');
  const [selectedToken, setSelectedToken] = useState('Solana');
  const [isTokenSelectionModalVisible, setTokenSelectionModalVisible] = useState(false);
  const [tokenImages, setTokenImages] = useState<Record<string, string>>({});
  const [walletBalances, setWalletBalances] = useState<Record<string, {balance: string, usdValue: number}>>({});

  // Withdraw modal state
  const [isWithdrawModalVisible, setWithdrawModalVisible] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [selectedWithdrawToken, setSelectedWithdrawToken] = useState('Solana');
  const [isWithdrawTokenSelectionModalVisible, setWithdrawTokenSelectionModalVisible] = useState(false);
  const [isProcessingWithdraw, setIsProcessingWithdraw] = useState(false);
  const [driftBalances, setDriftBalances] = useState<Record<string, {balance: string, usdValue: number}>>({});

  // Chart state
  const [chartTimeframe, setChartTimeframe] = useState('1m');
  const [currentPrice, setCurrentPrice] = useState<number | null>(null);

  // Memoized callback functions to prevent unnecessary re-renders
  const handlePriceChange = useCallback((price: number) => {
    setCurrentPrice(price);
    console.log('Price update:', price);
  }, []);

  const handleVolumeChange = useCallback((volume: number) => {
    console.log('Volume update:', volume);
  }, []);

  // Check for navigation params to auto-open deposit or withdraw modal
  useFocusEffect(
    React.useCallback(() => {
      const params = route.params as any;
      if (params?.openDeposit) {
        // Auto-open deposit modal when navigated from home screen
        console.log('Auto-opening deposit modal from navigation params');
        setDepositModalVisible(true);
        
        // Clear the parameter to prevent auto-opening on subsequent visits
        navigation.setParams({ openDeposit: undefined } as any);
      } else if (params?.openWithdraw) {
        // Auto-open withdraw modal when navigated from home screen
        console.log('Auto-opening withdraw modal from navigation params');
        setWithdrawModalVisible(true);
        
        // Clear the parameter to prevent auto-opening on subsequent visits
        navigation.setParams({ openWithdraw: undefined } as any);
      }
    }, [route.params, navigation])
  );

  // Get portfolio data from Redux state
  const portfolioState = useAppSelector((state) => state.portfolio);
  const { birdeyeData, solBalance, solPrice } = portfolioState;

  // Get wallet balances for the tokens we need
  const getTokenBalances = React.useCallback(() => {
    const tokenAddresses = {
      'Solana': 'So11111111111111111111111111111111111111112',
      'USDC': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      'SEND': 'SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa',
    };

    const balances: Record<string, {balance: string, usdValue: number}> = {};

    // Handle SOL balance (special case)
    balances['Solana'] = {
      balance: `${solBalance?.toFixed(3) || '0.000'} SOL`,
      usdValue: (solBalance || 0) * (solPrice || 0)
    };

    // Handle other tokens from birdeye data
    birdeyeData.tokens?.forEach(token => {
      if (token.address === tokenAddresses['USDC']) {
        balances['USDC'] = {
          balance: `${parseFloat(token.balance).toFixed(2)} USDC`,
          usdValue: token.balanceInUSD || 0
        };
      } else if (token.address === tokenAddresses['SEND']) {
        balances['SEND'] = {
          balance: `${parseFloat(token.balance).toFixed(2)} SEND`,
          usdValue: token.balanceInUSD || 0
        };
      }
    });

    // Set default values if tokens not found
    if (!balances['USDC']) {
      balances['USDC'] = { balance: '0.00 USDC', usdValue: 0 };
    }
    if (!balances['SEND']) {
      balances['SEND'] = { balance: '0.00 SEND', usdValue: 0 };
    }

    setWalletBalances(balances);
  }, [birdeyeData.tokens, solBalance, solPrice]);

  // Update wallet balances when portfolio data changes
  React.useEffect(() => {
    getTokenBalances();
  }, [getTokenBalances]);

  React.useEffect(() => {
    const listenerId = pan.y.addListener(({ value }) => {
      panY.current = value;
    });
    return () => {
      pan.y.removeListener(listenerId);
    };
  }, [pan.y]);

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
              setSearchQuery('');
              pan.setValue({ x: 0, y: 0 });
            });
          } else if (gestureState.dy < 5 && gestureState.dx < 5) {
            setMarketModalVisible(false);
            setSearchQuery('');
          } else {
            Animated.spring(pan, {
              toValue: { x: 0, y: 0 },
              useNativeDriver: false,
            }).start();
          }
        },
      }),
    [pan],
  );

  useEffect(() => {
    if (!selectedMarket || !isPriceModalVisible) return;

    const interval = setInterval(() => {
      if (!selectedMarket?.next_funding_rate_timestamp) {
        setCountdown('00:00:00');
        return;
      }
      const now = new Date().getTime();
      const nextFundingTime = parseInt(
        selectedMarket.next_funding_rate_timestamp,
        10,
      );
      const diff = nextFundingTime - now;

      if (diff <= 0) {
        setCountdown('00:00:00');
        clearInterval(interval);
        return;
      }

      const hours = Math.floor(
        (diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60),
      );
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setCountdown(
        `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
          2,
          '0',
        )}:${String(seconds).padStart(2, '0')}`,
      );
    }, 1000);

    return () => clearInterval(interval);
  }, [selectedMarket, isPriceModalVisible]);

  useEffect(() => {
    const fetchMarkets = async () => {
      try {
        setIsLoadingMarkets(true);
        const response = await axios.get<{ contracts: DriftMarket[] }>(
          'https://data.api.drift.trade/contracts',
        );
        const perpMarkets = response.data.contracts
          .filter((m) => m.product_type === 'PERP')
          .sort(
            (a, b) => parseFloat(b.quote_volume) - parseFloat(a.quote_volume),
          )
          .slice(0, 10);
        setMarkets(perpMarkets);

        const symbols = perpMarkets.map((m) => m.base_currency);
        const uniqueSymbols = [...new Set(symbols)];
        const addresses: Record<string, string> = {};
        for (const symbol of uniqueSymbols) {
          const results = await searchTokens({ keyword: symbol, limit: 1 });
          if (results.length > 0) {
            addresses[symbol] = results[0].address;
          }
        }
        setTokenAddresses(addresses);

        if (perpMarkets.length > 0) {
          const solPerp = perpMarkets.find((m) => m.ticker_id === 'SOL-PERP');
          setSelectedMarket(solPerp || perpMarkets[0]);
        }
      } catch (error) {
        console.error('Failed to fetch markets:', error);
      } finally {
        setIsLoadingMarkets(false);
      }
    };

    fetchMarkets();
  }, []);

  const filteredMarkets = useMemo(() => {
    let filtered = markets;
    if (searchQuery) {
      filtered = markets.filter((market) =>
        market.ticker_id.toLowerCase().includes(searchQuery.toLowerCase()),
      );
    }
    return filtered;
  }, [markets, searchQuery]);

  const onValueChange = (val: number) => {
    const roundedValue = Math.round(val);
    setValue(roundedValue);
    if (balance > 0) {
      const newAmount = (balance * (roundedValue / 100)).toFixed(2);
      setAmount(newAmount);
    }
  };

  const onAmountChange = (text: string) => {
    setAmount(text);
    const numericAmount = parseFloat(text);
    if (!isNaN(numericAmount) && balance > 0) {
      const percentage = (numericAmount / balance) * 100;
      setValue(Math.min(100, Math.max(0, percentage)));
    } else if (text === '') {
      setValue(0);
    }
  };

  const onMaxPress = () => {
    setValue(100);
    setAmount(balance.toFixed(2));
  };

  const handleSelectMarket = (market: DriftMarket) => {
    setSelectedMarket(market);
    setMarketModalVisible(false);
  };

  const handleDeposit = async () => {
    setDepositModalVisible(true);
  };

  const handleCloseDepositModal = React.useCallback(() => {
    setDepositModalVisible(false);
    setDepositAmount('');
    setTokenSelectionModalVisible(false); // Close token selection modal as well
  }, []);

  const handleDepositAmountChange = (value: string) => {
    setDepositAmount(value);
  };

  const handleQuickAmount = (amount: number) => {
    const currentAmount = parseFloat(depositAmount) || 0;
    const newAmount = currentAmount + amount;
    setDepositAmount(newAmount.toString());
  };

  const handleMinimumAmount = () => {
    setDepositAmount('10');
  };

  // Withdraw handlers
  const handleWithdraw = async () => {
    if (!withdrawAmount || parseFloat(withdrawAmount) <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid withdrawal amount.');
      return;
    }

    if (!driftService || !driftService.getDriftClient()) {
      Alert.alert('Service Error', 'Drift service is not available.');
      return;
    }

    try {
      setIsProcessingWithdraw(true);
      
      // Get spot market index for the selected token
      const spotMarketIndex = selectedWithdrawToken === 'Solana' ? 0 : 1; // SOL = 0, USDC = 1
      
      // Perform withdrawal
      const signature = await driftService.withdraw(
        parseFloat(withdrawAmount),
        spotMarketIndex
      );

      Alert.alert(
        'Withdrawal Successful',
        `Your withdrawal has been processed successfully.\n\nTransaction: ${signature}`,
        [
          {
            text: 'OK',
            onPress: () => {
              setWithdrawModalVisible(false);
              setWithdrawAmount('');
              // Refresh data after successful withdrawal
              refreshDriftBalance();
            },
          },
        ]
      );
    } catch (error) {
      console.error('Withdrawal error:', error);
      Alert.alert(
        'Withdrawal Failed',
        error instanceof Error ? error.message : 'An error occurred during withdrawal.'
      );
    } finally {
      setIsProcessingWithdraw(false);
    }
  };

  const handleWithdrawAmountChange = (value: string) => {
    setWithdrawAmount(value);
  };

  const handleWithdrawQuickAmount = (percentage: number) => {
    const driftBalance = driftBalances[selectedWithdrawToken];
    if (driftBalance && driftBalance.usdValue > 0) {
      const amount = (driftBalance.usdValue * percentage / 100).toFixed(2);
      setWithdrawAmount(amount);
    }
  };

  const handleWithdrawMaxAmount = () => {
    const driftBalance = driftBalances[selectedWithdrawToken];
    if (driftBalance && driftBalance.usdValue > 0) {
      setWithdrawAmount(driftBalance.usdValue.toFixed(2));
    }
  };

  const handleCloseWithdrawModal = () => {
    setWithdrawModalVisible(false);
    setWithdrawAmount('');
  };

  // Function to refresh drift balance after transactions
  const refreshDriftBalance = async () => {
    if (!driftService || isInitializing) return;

    try {
      setIsLoadingBalance(true);
      
      // Check if user account exists
      const userExists = await driftService.hasUserAccount();
      setHasUserAccount(userExists);

      if (userExists) {
        // Get total collateral (balance) from drift
        const totalCollateral = await driftService.getTotalCollateral();
        // Convert from BN to number (assuming USDC with 6 decimals)
        const balanceNumber = totalCollateral.toNumber() / 1e6;
        setBalance(balanceNumber);
      } else {
        setBalance(0);
      }
    } catch (error) {
      console.error('Error refreshing drift balance:', error);
    } finally {
      setIsLoadingBalance(false);
    }
  };

  const handleKeypadPress = React.useCallback((key: string) => {
    if (key === 'backspace') {
      setDepositAmount(prev => prev.slice(0, -1));
    } else if (key === '.') {
      setDepositAmount(prev => prev.includes('.') ? prev : prev + key);
    } else {
      setDepositAmount(prev => (prev === '0' && key !== '.') ? key : prev + key);
    }
  }, []);

  const handleDriftDeposit = React.useCallback(async () => {
    if (!driftService) {
      Alert.alert('Error', 'Drift service not initialized');
      return;
    }

    const amount = parseFloat(depositAmount);
    if (amount < 10) {
      Alert.alert('Error', 'Minimum deposit amount is $10');
      return;
    }

    setIsProcessingDeposit(true);

    try {
      // Check if user account exists, if not, initialize it
      const userExists = await driftService.hasUserAccount();
      if (!userExists) {
        console.log('Initializing drift user account and Swift account...');
        const initResult = await driftService.initializeUserAccount();
        console.log('User account initialized:', initResult.userAccountTxSig);
        if (initResult.swiftAccountTxSig) {
          console.log('Swift account initialized:', initResult.swiftAccountTxSig);
          console.log('Swift account public key:', initResult.swiftAccountPublicKey?.toBase58());
        }
        setHasUserAccount(true);
        
        // Wait for the account to be confirmed and available
        console.log('Waiting for account to be available...');
        let accountReady = false;
        let retries = 0;
        const maxRetries = 10;
        
        while (!accountReady && retries < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 1000));
          accountReady = await driftService.hasUserAccount();
          retries++;
          console.log(`Account check attempt ${retries}: ${accountReady}`);
        }
        
        if (!accountReady) {
          throw new Error('Account initialization took too long. Please try again.');
        }
        
        console.log('Account is ready for deposit');
      }

      // Perform deposit - assuming USDC (spot market index 0)
      const spotMarketIndex = 0; // USDC
      console.log(`Depositing ${amount} USDC to Drift...`);
      const txSig = await driftService.deposit(amount, spotMarketIndex);
      console.log('Deposit successful:', txSig);

      // Update balance after successful deposit
      const totalCollateral = await driftService.getTotalCollateral();
      const balanceNumber = totalCollateral.toNumber() / 1e6;
      setBalance(balanceNumber);

      Alert.alert('Success', `Successfully deposited $${amount}!`);
      handleCloseDepositModal();
    } catch (error) {
      console.error('Deposit error:', error);
      Alert.alert(
        'Deposit Failed',
        error instanceof Error ? error.message : 'An error occurred during deposit'
      );
    } finally {
      setIsProcessingDeposit(false);
    }
  }, [driftService, depositAmount, handleCloseDepositModal]);

  // Long Order Modal handlers
  const handleOpenLongOrder = React.useCallback(() => {
    // Use the amount from the main screen, or default to 15 if empty
    const amountValue = parseFloat(amount) || 15;
    setOrderSize(amountValue);
    setLongOrderModalVisible(true);
  }, [amount]);

  const handleCloseLongOrder = React.useCallback(() => {
    setLongOrderModalVisible(false);
    setOrderSize(15);
    setLeverage(10);
  }, []);

  const handleLeverageChange = React.useCallback((value: number) => {
    setLeverage(value);
  }, []);

  const handleOrderSizeChange = React.useCallback((value: string) => {
    const numValue = parseFloat(value);
    if (!isNaN(numValue) && numValue >= 0) {
      setOrderSize(numValue);
    }
  }, []);

  const handleShowOrderConfirmation = React.useCallback(async () => {
    if (!driftService || !selectedMarket) {
      Alert.alert('Error', 'Service not ready');
      return;
    }

    if (orderSize <= 0) {
      Alert.alert('Error', 'Order size must be greater than 0');
      return;
    }

    try {
      const marketIndex = selectedMarket.contract_index;
      const currentPrice = parseFloat(selectedMarket.last_price);
      const baseAssetAmount = orderSize / leverage;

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
      const oraclePrice = oracleInfo?.price ? oracleInfo.price.toNumber() / 1e6 : currentPrice;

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
        const positionNotional = newPositionSize * currentPrice;
        const requiredMargin = positionNotional * maintenanceMarginRatio;
        const availableMargin = totalCollateralUsd;
        
        if (availableMargin > requiredMargin) {
          const maxLoss = availableMargin - requiredMargin;
          const liquidationPrice = currentPrice - (maxLoss / newPositionSize);
          estimatedLiqPrice = liquidationPrice > 0 ? `$${liquidationPrice.toFixed(3)}` : 'None';
        }
      }

      // Set order details with real data
      setOrderDetails({
        feeTier: `${takerFee.toFixed(3)}% / ${makerFee.toFixed(4)}%`,
        estimatedLiquidationPrice: currentPositionSize === 0 ? `None → ${estimatedLiqPrice}` : estimatedLiqPrice,
        currentPosition: currentPositionSize.toString(),
        newPosition: `${newPositionSize.toFixed(3)} LONG`,
        orderValue: `$${orderSize.toFixed(2)}`,
        auctionStartPrice: `$${auctionStartPrice.toFixed(5)}`,
        maxPrice: `$${maxPrice.toFixed(5)}`
      });

      // Mark this as a long order
      setIsLongOrder(true);

      // Show confirmation modal
      setOrderConfirmationVisible(true);
    } catch (error) {
      console.error('Error calculating order details:', error);
      Alert.alert('Error', 'Unable to calculate order details');
    }
  }, [driftService, selectedMarket, orderSize, leverage]);

  const handlePlaceLongOrder = React.useCallback(async () => {
    if (!driftService || !selectedMarket) {
      Alert.alert('Error', 'Service not ready');
      return;
    }

    setIsProcessingOrder(true);

    try {
      // Get the market index for the selected market
      const marketIndex = selectedMarket.contract_index;
      
      // Calculate the base asset amount (considering leverage)
      const baseAssetAmount = orderSize / leverage;
      
      console.log(`Placing long order: ${orderSize} USD, ${leverage}x leverage, ${baseAssetAmount} base asset`);

      // Place the order using Swift API
      const result = await driftService.placeSwiftMarketOrder(
        marketIndex,
        PositionDirection.LONG,
        baseAssetAmount
      );

      console.log('Long order placed:', result);
      Alert.alert('Success', 'Long order placed successfully!');
      
      // Close all modals
      setOrderConfirmationVisible(false);
      handleCloseLongOrder();
    } catch (error) {
      console.error('Error placing long order:', error);
      Alert.alert(
        'Order Failed',
        error instanceof Error ? error.message : 'An error occurred while placing the order'
      );
    } finally {
      setIsProcessingOrder(false);
    }
  }, [driftService, selectedMarket, orderSize, leverage, handleCloseLongOrder]);

  const handleCloseOrderConfirmation = React.useCallback(() => {
    setOrderConfirmationVisible(false);
    setOrderDetails(null);
  }, []);

  // Short Order Modal handlers
  const handleOpenShortOrder = React.useCallback(() => {
    // Use the amount from the main screen, or default to 15 if empty
    const amountValue = parseFloat(amount) || 15;
    setShortOrderSize(amountValue);
    setShortOrderModalVisible(true);
  }, [amount]);

  const handleCloseShortOrder = React.useCallback(() => {
    setShortOrderModalVisible(false);
    setShortOrderSize(15);
    setShortLeverage(10);
  }, []);

  const handleShortLeverageChange = React.useCallback((value: number) => {
    setShortLeverage(value);
  }, []);

  const handleShortOrderSizeChange = React.useCallback((value: string) => {
    const numValue = parseFloat(value);
    if (!isNaN(numValue) && numValue >= 0) {
      setShortOrderSize(numValue);
    }
  }, []);

  const handleShowShortOrderConfirmation = React.useCallback(async () => {
    if (!driftService || !selectedMarket) {
      Alert.alert('Error', 'Service not ready');
      return;
    }

    if (shortOrderSize <= 0) {
      Alert.alert('Error', 'Order size must be greater than 0');
      return;
    }

    try {
      const marketIndex = selectedMarket.contract_index;
      const currentPrice = parseFloat(selectedMarket.last_price);
      const baseAssetAmount = shortOrderSize / shortLeverage;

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

      // Calculate new position after the trade (SHORT reduces the position)
      const newPositionSize = currentPositionSize - baseAssetAmount;

      // Get real oracle price for auction calculations
      const oracleInfo = driftService.getDriftClient().getOracleDataForPerpMarket(marketIndex);
      const oraclePrice = oracleInfo?.price ? oracleInfo.price.toNumber() / 1e6 : currentPrice;

      // Calculate auction prices using real oracle data (matching Swift implementation)
      const auctionStartPrice = oraclePrice * 1.01; // 1% above oracle (for SHORT)
      const maxPrice = oraclePrice * 0.99; // 1% below oracle (for SHORT)

      // Use standard Drift fee tiers (these are the typical rates as percentages)
      const makerFee = -0.0025; // -0.0025% maker rebate
      const takerFee = 0.05; // 0.05% taker fee

      // Calculate estimated liquidation price using simplified margin calculation
      let estimatedLiqPrice = 'None';
      if (newPositionSize < 0 && totalCollateral && freeCollateral) {
        const totalCollateralUsd = totalCollateral.toNumber() / 1e6;
        const freeCollateralUsd = freeCollateral.toNumber() / 1e6;
        const maintenanceMarginRatio = 0.03; // 3% maintenance margin (Drift's typical rate)
        
        // Simplified liquidation price calculation for SHORT position
        const positionNotional = Math.abs(newPositionSize) * currentPrice;
        const requiredMargin = positionNotional * maintenanceMarginRatio;
        const availableMargin = totalCollateralUsd;
        
        if (availableMargin > requiredMargin) {
          const maxLoss = availableMargin - requiredMargin;
          const liquidationPrice = currentPrice + (maxLoss / Math.abs(newPositionSize));
          estimatedLiqPrice = `$${liquidationPrice.toFixed(3)}`;
        }
      }

      // Set order details with real data
      setOrderDetails({
        feeTier: `${takerFee.toFixed(3)}% / ${makerFee.toFixed(4)}%`,
        estimatedLiquidationPrice: currentPositionSize === 0 ? `None → ${estimatedLiqPrice}` : estimatedLiqPrice,
        currentPosition: currentPositionSize.toString(),
        newPosition: `${Math.abs(newPositionSize).toFixed(3)} SHORT`,
        orderValue: `$${shortOrderSize.toFixed(2)}`,
        auctionStartPrice: `$${auctionStartPrice.toFixed(5)}`,
        maxPrice: `$${maxPrice.toFixed(5)}`
      });

      // Mark this as a short order
      setIsLongOrder(false);

      // Show confirmation modal
      setOrderConfirmationVisible(true);
    } catch (error) {
      console.error('Error calculating short order details:', error);
      Alert.alert('Error', 'Unable to calculate order details');
    }
  }, [driftService, selectedMarket, shortOrderSize, shortLeverage]);

  const handlePlaceShortOrder = React.useCallback(async () => {
    if (!driftService || !selectedMarket) {
      Alert.alert('Error', 'Service not ready');
      return;
    }

    setIsProcessingShortOrder(true);

    try {
      // Get the market index for the selected market
      const marketIndex = selectedMarket.contract_index;
      
      // Calculate the base asset amount (considering leverage)
      const baseAssetAmount = shortOrderSize / shortLeverage;
      
      console.log(`Placing short order: ${shortOrderSize} USD, ${shortLeverage}x leverage, ${baseAssetAmount} base asset`);

      // Place the order using Swift API
      const result = await driftService.placeSwiftMarketOrder(
        marketIndex,
        PositionDirection.SHORT,
        baseAssetAmount
      );

      console.log('Short order placed:', result);
      Alert.alert('Success', 'Short order placed successfully!');
      
      // Close all modals
      setOrderConfirmationVisible(false);
      handleCloseShortOrder();
    } catch (error) {
      console.error('Error placing short order:', error);
      Alert.alert(
        'Order Failed',
        error instanceof Error ? error.message : 'An error occurred while placing the order'
      );
    } finally {
      setIsProcessingShortOrder(false);
    }
  }, [driftService, selectedMarket, shortOrderSize, shortLeverage, handleCloseShortOrder]);

  // Load token images from birdeye
  React.useEffect(() => {
    const loadTokenImages = async () => {
      const tokenAddresses = {
        'Solana': 'So11111111111111111111111111111111111111112',
        'USDC': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        'SEND': 'SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa',
      };

      const imagePromises = Object.entries(tokenAddresses).map(async ([tokenName, address]) => {
        try {
          const imageUrl = await getTokenImageFromBirdeye(address);
          return { tokenName, imageUrl };
        } catch (error) {
          console.warn(`Failed to load image for ${tokenName}:`, error);
          return { tokenName, imageUrl: null };
        }
      });

      const results = await Promise.allSettled(imagePromises);
      const images: Record<string, string> = {};

      results.forEach((result) => {
        if (result.status === 'fulfilled' && result.value.imageUrl) {
          images[result.value.tokenName] = result.value.imageUrl;
        }
      });

      setTokenImages(images);
    };

    loadTokenImages();
  }, []);

  // Load drift balance and user account status
  React.useEffect(() => {
    const loadDriftBalance = async () => {
      if (isInitializing) {
        setIsLoadingBalance(true);
        return;
      }

      if (!driftService) {
        setIsLoadingBalance(false);
        setBalance(0);
        setHasUserAccount(false);
        return;
      }

      try {
        setIsLoadingBalance(true);
        
        // Check if user account exists
        const userExists = await driftService.hasUserAccount();
        setHasUserAccount(userExists);

        if (userExists) {
          // Get total collateral (balance) from drift
          const totalCollateral = await driftService.getTotalCollateral();
          // Convert from BN to number (assuming USDC with 6 decimals)
          const balanceNumber = totalCollateral.toNumber() / 1e6;
          setBalance(balanceNumber);
        } else {
          setBalance(0);
        }
      } catch (error) {
        console.error('Error loading drift balance:', error);
        setBalance(0);
        setHasUserAccount(false);
      } finally {
        setIsLoadingBalance(false);
      }
    };

    loadDriftBalance();
  }, [driftService, isInitializing]);

  const hasInsufficientBalance = !hasUserAccount || balance <= 0;

  // Component for token icon with fallback colors
  const TokenIcon = ({ tokenName, size = 20, style }: { tokenName: string; size?: number; style?: any }) => {
    const imageUrl = tokenImages[tokenName];
    const fallbackColors = {
      'Solana': '#9945FF',
      'USDC': '#2775CA',
      'SEND': '#4A90E2',
      'Credit / Debit Card': '#666666',
    };

    if (imageUrl) {
      return (
        <View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }, style]}>
          <Image
            source={{ uri: imageUrl }}
            style={{ width: size, height: size }}
            resizeMode="cover"
          />
        </View>
      );
    }

    // Fallback to colored circle
    return (
      <View
        style={[
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: fallbackColors[tokenName as keyof typeof fallbackColors] || '#666666',
          },
          style,
        ]}
      />
    );
  };

  const renderHeaderLeftComponent = () => {
    if (!selectedMarket) {
      return (
        <View style={styles.headerLeftContainer}>
          <ActivityIndicator color={COLORS.white} />
        </View>
      );
    }
    const tokenAddress = tokenAddresses[selectedMarket.base_currency] || '';
    return (
      <TouchableOpacity
        onPress={() => setMarketModalVisible(true)}
        style={styles.headerLeftContainer}
      >
        <TokenImage
          tokenAddress={tokenAddress}
          symbol={selectedMarket.base_currency}
          size={24}
          style={{ marginRight: 8 }}
        />
        <Text style={styles.headerTitle}>{selectedMarket.ticker_id}</Text>
        <View style={styles.headerBadge}>
          <Text style={styles.headerBadgeText}>101x</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderHeaderRightComponent = () => {
    if (!selectedMarket) {
      return null;
    }
    // Use current price from chart if available, otherwise use market data
    const displayPrice = currentPrice ? currentPrice.toFixed(4) : parseFloat(selectedMarket.last_price).toFixed(3);
    const change = '2.86%'; // Hardcoded for now.

    return (
      <TouchableOpacity onPress={() => setPriceModalVisible(true)}>
        <View style={styles.headerRightContainer}>
          <Text style={styles.headerPrice}>${displayPrice}</Text>
          <Text style={styles.headerChange}>{change}</Text>
          {currentPrice && (
            <View style={styles.liveIndicator}>
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderMarketItem = ({ item }: { item: DriftMarket }) => {
    const getDeterministicRandom = (seed: string) => {
      let hash = 0;
      for (let i = 0; i < seed.length; i++) {
        const char = seed.charCodeAt(i);
        hash = (hash << 5) - hash + char;
        hash |= 0; // Convert to 32bit integer
      }
      const random = (Math.abs(hash) % 400) / 100 + 1; // range 1.00 to 5.00
      return (hash % 2 === 0 ? 1 : -1) * random;
    };

    const change24h = getDeterministicRandom(item.ticker_id);
    const changeColor = change24h >= 0 ? '#34C759' : '#FF3B30';
    const tokenAddress = tokenAddresses[item.base_currency] || '';

    return (
      <TouchableOpacity
        onPress={() => handleSelectMarket(item)}
        style={modalStyles.item}
      >
        <View style={modalStyles.itemLeft}>
          <TokenImage
            symbol={item.base_currency}
            size={32}
            tokenAddress={tokenAddress}
          />
          <View style={{ marginLeft: 12 }}>
            <Text style={modalStyles.itemSymbol}>{item.ticker_id}</Text>
            <Text style={modalStyles.itemVolume}>
              {formatUsd(item.quote_volume)}
            </Text>
          </View>
        </View>
        <View style={modalStyles.itemRight}>
          <Text style={modalStyles.itemPrice}>
            {formatPrice(item.last_price)}
          </Text>
          <Text style={[modalStyles.itemChange, { color: changeColor }]}>
            {change24h >= 0 ? '+' : ''}
            {change24h.toFixed(2)}%
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <AppHeader
        leftComponent={renderHeaderLeftComponent()}
        rightComponent={renderHeaderRightComponent()}
        showBackButton={true}
        showQrScanner={false}
        style={{ paddingTop: 20 }}
      />

      <Modal
        animationType="fade"
        transparent={true}
        visible={isPriceModalVisible}
        onRequestClose={() => setPriceModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPressOut={() => setPriceModalVisible(false)}
        >
          {selectedMarket && (
            <View style={styles.modalContent}>
              <InfoRow
                label="Mark / Oracle"
                value={`${formatPrice(
                  selectedMarket.last_price,
                )} / ${formatPrice(selectedMarket.index_price)}`}
              />
              <InfoRow
                label="Open Interest"
                value={formatUsd(
                  parseFloat(selectedMarket.open_interest) *
                    parseFloat(selectedMarket.last_price),
                )}
              />
              <InfoRow
                label="24h Volume"
                value={formatUsd(selectedMarket.quote_volume)}
              />
              <InfoRow
                label="Funding / Countdown"
                value={`${(
                  parseFloat(selectedMarket.funding_rate) * 100
                ).toFixed(4)}% ${countdown}`}
                valueColor={
                  parseFloat(selectedMarket.funding_rate) >= 0
                    ? '#34C759'
                    : '#FF3B30'
                }
              />
            </View>
          )}
        </TouchableOpacity>
      </Modal>

      <Modal
        animationType="none"
        transparent={true}
        visible={isMarketModalVisible}
        onRequestClose={() => setMarketModalVisible(false)}
      >
        <View style={modalStyles.overlay}>
          <Animated.View
            style={[
              modalStyles.container,
              { transform: [{ translateY: pan.y }] },
            ]}
            {...marketModalPanResponder.panHandlers}
          >
            <View style={modalStyles.handle} />
            <View style={modalStyles.searchContainer}>
              <Icons.searchIcon height={20} width={20} color={COLORS.greyMid} />
              <TextInput
                style={modalStyles.searchInput}
                placeholder="Search Markets"
                placeholderTextColor={COLORS.greyMid}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            <View style={modalStyles.headerRow}>
              <Text style={modalStyles.headerText}>Market/24h Vol.</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[modalStyles.headerText, { marginRight: 40 }]}>
                  Price
                </Text>
                <Text style={modalStyles.headerText}>24h %</Text>
              </View>
            </View>

            {isLoadingMarkets ? (
              <ActivityIndicator size="large" color={COLORS.brandPrimary} />
            ) : (
              <FlatList
                data={filteredMarkets}
                renderItem={renderMarketItem}
                keyExtractor={(item) => item.ticker_id}
              />
            )}
          </Animated.View>
        </View>
      </Modal>

      {/* Deposit Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={isDepositModalVisible}
        onRequestClose={handleCloseDepositModal}
      >
        <View style={depositModalStyles.overlay}>
          <View style={depositModalStyles.container}>
            {/* Header */}
            <View style={depositModalStyles.header}>
              <TouchableOpacity onPress={handleCloseDepositModal}>
                <Text style={depositModalStyles.closeButton}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Title */}
            <Text style={depositModalStyles.title}>Deposit Into{'\n'}Pluto Perps</Text>

            {/* Amount Display */}
            <Text style={depositModalStyles.amount}>
              ${depositAmount || '0'}
            </Text>

            {/* Token Selector */}
            <View style={depositModalStyles.tokenSelector}>
              <TouchableOpacity 
                style={depositModalStyles.tokenContainer}
                onPress={() => setTokenSelectionModalVisible(true)}
              >
                <TokenIcon 
                  tokenName={selectedToken} 
                  size={20} 
                  style={{ marginRight: 8 }} 
                />
                <Text style={depositModalStyles.tokenText}>{selectedToken}</Text>
                <Text style={depositModalStyles.dropdownIcon}>▼</Text>
              </TouchableOpacity>
            </View>

            {/* Account Creation Fee Notice - Only for first-time users */}
            {!hasUserAccount && (
              <Text style={depositModalStyles.feeNotice}>
                A refundable deposit of ~$5 will be deducted for creating your perps account
              </Text>
            )}

            {/* Quick Amount Buttons */}
            <View style={depositModalStyles.quickAmountContainer}>
              <TouchableOpacity 
                style={depositModalStyles.quickAmountButton}
                onPress={() => handleQuickAmount(25)}
              >
                <Text style={depositModalStyles.quickAmountText}>+$25</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={depositModalStyles.quickAmountButton}
                onPress={() => handleQuickAmount(50)}
              >
                <Text style={depositModalStyles.quickAmountText}>+$50</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={depositModalStyles.quickAmountButton}
                onPress={() => handleQuickAmount(100)}
              >
                <Text style={depositModalStyles.quickAmountText}>+$100</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={depositModalStyles.quickAmountButton}
                onPress={() => handleQuickAmount(250)}
              >
                <Text style={depositModalStyles.quickAmountText}>+$250</Text>
              </TouchableOpacity>
            </View>

            {/* Numeric Keypad */}
            <View style={depositModalStyles.keypad}>
              <View style={depositModalStyles.keypadRow}>
                {['1', '2', '3'].map((key) => (
                  <TouchableOpacity 
                    key={key}
                    style={depositModalStyles.keypadButton}
                    onPress={() => handleKeypadPress(key)}
                  >
                    <Text style={depositModalStyles.keypadText}>{key}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={depositModalStyles.keypadRow}>
                {['4', '5', '6'].map((key) => (
                  <TouchableOpacity 
                    key={key}
                    style={depositModalStyles.keypadButton}
                    onPress={() => handleKeypadPress(key)}
                  >
                    <Text style={depositModalStyles.keypadText}>{key}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={depositModalStyles.keypadRow}>
                {['7', '8', '9'].map((key) => (
                  <TouchableOpacity 
                    key={key}
                    style={depositModalStyles.keypadButton}
                    onPress={() => handleKeypadPress(key)}
                  >
                    <Text style={depositModalStyles.keypadText}>{key}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={depositModalStyles.keypadRow}>
                <TouchableOpacity 
                  style={depositModalStyles.keypadButton}
                  onPress={() => handleKeypadPress('.')}
                >
                  <Text style={depositModalStyles.keypadText}>.</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={depositModalStyles.keypadButton}
                  onPress={() => handleKeypadPress('0')}
                >
                  <Text style={depositModalStyles.keypadText}>0</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={depositModalStyles.keypadButton}
                  onPress={() => handleKeypadPress('backspace')}
                >
                  <Text style={depositModalStyles.keypadText}>←</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Action Button */}
            <View style={depositModalStyles.actionContainer}>
              {parseFloat(depositAmount) >= 10 ? (
                <TouchableOpacity 
                  style={[
                    depositModalStyles.depositActionButton,
                    isProcessingDeposit && { opacity: 0.7 }
                  ]}
                  onPress={handleDriftDeposit}
                  disabled={isProcessingDeposit}
                >
                  {isProcessingDeposit ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <Text style={depositModalStyles.depositActionButtonText}>
                      {!hasUserAccount ? `Create Account & Deposit $${depositAmount}` : `Deposit $${depositAmount}`}
                    </Text>
                  )}
                </TouchableOpacity>
              ) : (
                <TouchableOpacity 
                  style={depositModalStyles.minimumButton}
                  onPress={handleMinimumAmount}
                >
                  <Text style={depositModalStyles.minimumButtonText}>
                    Minimum $10
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* Token Selection Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={isTokenSelectionModalVisible}
        onRequestClose={() => setTokenSelectionModalVisible(false)}
      >
        <View style={tokenSelectionModalStyles.overlay}>
          <View style={tokenSelectionModalStyles.container}>
            {/* Header */}
            <View style={tokenSelectionModalStyles.header}>
              <Text style={tokenSelectionModalStyles.title}>Select Payment Method</Text>
              <TouchableOpacity onPress={() => setTokenSelectionModalVisible(false)}>
                <Text style={tokenSelectionModalStyles.closeButton}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Token Options */}
            <View style={tokenSelectionModalStyles.tokenList}>
              <TouchableOpacity 
                style={tokenSelectionModalStyles.tokenOption}
                onPress={() => {
                  setSelectedToken('Solana');
                  setTokenSelectionModalVisible(false);
                }}
              >
                <View style={tokenSelectionModalStyles.tokenInfo}>
                  <TokenIcon tokenName="Solana" size={40} style={{ marginRight: 12 }} />
                  <Text style={tokenSelectionModalStyles.tokenName}>Solana</Text>
                </View>
                <View style={tokenSelectionModalStyles.tokenBalance}>
                  <Text style={tokenSelectionModalStyles.balanceAmount}>
                    {walletBalances['Solana']?.balance || '0.000 SOL'}
                  </Text>
                  <Text style={tokenSelectionModalStyles.balanceUsd}>
                    ${walletBalances['Solana']?.usdValue?.toFixed(2) || '0.00'}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity 
                style={tokenSelectionModalStyles.tokenOption}
                onPress={() => {
                  setSelectedToken('USDC');
                  setTokenSelectionModalVisible(false);
                }}
              >
                <View style={tokenSelectionModalStyles.tokenInfo}>
                  <TokenIcon tokenName="USDC" size={40} style={{ marginRight: 12 }} />
                  <Text style={tokenSelectionModalStyles.tokenName}>USDC</Text>
                </View>
                <View style={tokenSelectionModalStyles.tokenBalance}>
                  <Text style={tokenSelectionModalStyles.balanceAmount}>
                    {walletBalances['USDC']?.balance || '0.00 USDC'}
                  </Text>
                  <Text style={tokenSelectionModalStyles.balanceUsd}>
                    ${walletBalances['USDC']?.usdValue?.toFixed(2) || '0.00'}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity 
                style={tokenSelectionModalStyles.tokenOption}
                onPress={() => {
                  setSelectedToken('SEND');
                  setTokenSelectionModalVisible(false);
                }}
              >
                <View style={tokenSelectionModalStyles.tokenInfo}>
                  <TokenIcon tokenName="SEND" size={40} style={{ marginRight: 12 }} />
                  <Text style={tokenSelectionModalStyles.tokenName}>SEND</Text>
                </View>
                <View style={tokenSelectionModalStyles.tokenBalance}>
                  <Text style={tokenSelectionModalStyles.balanceAmount}>
                    {walletBalances['SEND']?.balance || '0.00 SEND'}
                  </Text>
                  <Text style={tokenSelectionModalStyles.balanceUsd}>
                    ${walletBalances['SEND']?.usdValue?.toFixed(2) || '0.00'}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity 
                style={tokenSelectionModalStyles.tokenOption}
                onPress={() => {
                  setSelectedToken('Credit / Debit Card');
                  setTokenSelectionModalVisible(false);
                }}
              >
                <View style={tokenSelectionModalStyles.tokenInfo}>
                  <TokenIcon tokenName="Credit / Debit Card" size={40} style={{ marginRight: 12 }} />
                  <Text style={tokenSelectionModalStyles.tokenName}>Credit / Debit Card</Text>
                </View>
                <View style={tokenSelectionModalStyles.tokenBalance}>
                  <Text style={tokenSelectionModalStyles.balanceAmount}></Text>
                  <Text style={tokenSelectionModalStyles.balanceUsd}></Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Withdraw Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={isWithdrawModalVisible}
        onRequestClose={handleCloseWithdrawModal}
      >
        <View style={depositModalStyles.overlay}>
          <View style={depositModalStyles.container}>
            {/* Header */}
            <View style={depositModalStyles.header}>
              <TouchableOpacity onPress={handleCloseWithdrawModal}>
                <Text style={depositModalStyles.closeButton}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Title */}
            <Text style={depositModalStyles.title}>Withdraw From{'\n'}Pluto Perps</Text>

            {/* Amount Display */}
            <Text style={depositModalStyles.amount}>
              ${withdrawAmount || '0'}
            </Text>

            {/* Token Selector */}
            <View style={depositModalStyles.tokenSelector}>
              <TouchableOpacity 
                style={depositModalStyles.tokenContainer}
                onPress={() => setWithdrawTokenSelectionModalVisible(true)}
              >
                <TokenIcon 
                  tokenName={selectedWithdrawToken} 
                  size={20} 
                  style={{ marginRight: 8 }} 
                />
                <Text style={depositModalStyles.tokenText}>{selectedWithdrawToken}</Text>
                <Text style={depositModalStyles.dropdownIcon}>▼</Text>
              </TouchableOpacity>
            </View>

            {/* Available Balance Display */}
            <Text style={depositModalStyles.feeNotice}>
              Available Balance: ${balance.toFixed(2)}
            </Text>

            {/* Quick Amount Buttons */}
            <View style={depositModalStyles.quickAmountContainer}>
              <TouchableOpacity 
                style={depositModalStyles.quickAmountButton}
                onPress={() => handleWithdrawQuickAmount(25)}
              >
                <Text style={depositModalStyles.quickAmountText}>25%</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={depositModalStyles.quickAmountButton}
                onPress={() => handleWithdrawQuickAmount(50)}
              >
                <Text style={depositModalStyles.quickAmountText}>50%</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={depositModalStyles.quickAmountButton}
                onPress={() => handleWithdrawQuickAmount(75)}
              >
                <Text style={depositModalStyles.quickAmountText}>75%</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={depositModalStyles.quickAmountButton}
                onPress={handleWithdrawMaxAmount}
              >
                <Text style={depositModalStyles.quickAmountText}>MAX</Text>
              </TouchableOpacity>
            </View>

            {/* Numeric Keypad */}
            <View style={depositModalStyles.keypad}>
              <View style={depositModalStyles.keypadRow}>
                {['1', '2', '3'].map((key) => (
                  <TouchableOpacity 
                    key={key}
                    style={depositModalStyles.keypadButton}
                    onPress={() => {
                      if (key === 'backspace') {
                        setWithdrawAmount(prev => prev.slice(0, -1));
                      } else if (key === '.') {
                        setWithdrawAmount(prev => prev.includes('.') ? prev : prev + key);
                      } else {
                        setWithdrawAmount(prev => (prev === '0' && key !== '.') ? key : prev + key);
                      }
                    }}
                  >
                    <Text style={depositModalStyles.keypadText}>{key}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={depositModalStyles.keypadRow}>
                {['4', '5', '6'].map((key) => (
                  <TouchableOpacity 
                    key={key}
                    style={depositModalStyles.keypadButton}
                    onPress={() => {
                      if (key === 'backspace') {
                        setWithdrawAmount(prev => prev.slice(0, -1));
                      } else if (key === '.') {
                        setWithdrawAmount(prev => prev.includes('.') ? prev : prev + key);
                      } else {
                        setWithdrawAmount(prev => (prev === '0' && key !== '.') ? key : prev + key);
                      }
                    }}
                  >
                    <Text style={depositModalStyles.keypadText}>{key}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={depositModalStyles.keypadRow}>
                {['7', '8', '9'].map((key) => (
                  <TouchableOpacity 
                    key={key}
                    style={depositModalStyles.keypadButton}
                    onPress={() => {
                      if (key === 'backspace') {
                        setWithdrawAmount(prev => prev.slice(0, -1));
                      } else if (key === '.') {
                        setWithdrawAmount(prev => prev.includes('.') ? prev : prev + key);
                      } else {
                        setWithdrawAmount(prev => (prev === '0' && key !== '.') ? key : prev + key);
                      }
                    }}
                  >
                    <Text style={depositModalStyles.keypadText}>{key}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={depositModalStyles.keypadRow}>
                <TouchableOpacity 
                  style={depositModalStyles.keypadButton}
                  onPress={() => {
                    setWithdrawAmount(prev => prev.includes('.') ? prev : prev + '.');
                  }}
                >
                  <Text style={depositModalStyles.keypadText}>.</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={depositModalStyles.keypadButton}
                  onPress={() => {
                    setWithdrawAmount(prev => (prev === '0') ? '0' : prev + '0');
                  }}
                >
                  <Text style={depositModalStyles.keypadText}>0</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={depositModalStyles.keypadButton}
                  onPress={() => {
                    setWithdrawAmount(prev => prev.slice(0, -1));
                  }}
                >
                  <Text style={depositModalStyles.keypadText}>←</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Action Button */}
            <View style={depositModalStyles.actionContainer}>
              {parseFloat(withdrawAmount) > 0 && parseFloat(withdrawAmount) <= balance ? (
                <TouchableOpacity 
                  style={[
                    depositModalStyles.depositActionButton,
                    isProcessingWithdraw && { opacity: 0.7 }
                  ]}
                  onPress={handleWithdraw}
                  disabled={isProcessingWithdraw}
                >
                  {isProcessingWithdraw ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <Text style={depositModalStyles.depositActionButtonText}>
                      Withdraw ${withdrawAmount}
                    </Text>
                  )}
                </TouchableOpacity>
              ) : (
                <TouchableOpacity 
                  style={[depositModalStyles.minimumButton, { opacity: 0.5 }]}
                  disabled={true}
                >
                  <Text style={depositModalStyles.minimumButtonText}>
                    {parseFloat(withdrawAmount) > balance ? 'Insufficient Balance' : 'Enter Amount'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* Withdraw Token Selection Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={isWithdrawTokenSelectionModalVisible}
        onRequestClose={() => setWithdrawTokenSelectionModalVisible(false)}
      >
        <View style={tokenSelectionModalStyles.overlay}>
          <View style={tokenSelectionModalStyles.container}>
            {/* Header */}
            <View style={tokenSelectionModalStyles.header}>
              <Text style={tokenSelectionModalStyles.title}>Select Token to Withdraw</Text>
              <TouchableOpacity onPress={() => setWithdrawTokenSelectionModalVisible(false)}>
                <Text style={tokenSelectionModalStyles.closeButton}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Token Options */}
            <View style={tokenSelectionModalStyles.tokenList}>
              <TouchableOpacity 
                style={tokenSelectionModalStyles.tokenOption}
                onPress={() => {
                  setSelectedWithdrawToken('Solana');
                  setWithdrawTokenSelectionModalVisible(false);
                }}
              >
                <View style={tokenSelectionModalStyles.tokenInfo}>
                  <TokenIcon tokenName="Solana" size={40} style={{ marginRight: 12 }} />
                  <Text style={tokenSelectionModalStyles.tokenName}>Solana</Text>
                </View>
                <View style={tokenSelectionModalStyles.tokenBalance}>
                  <Text style={tokenSelectionModalStyles.balanceAmount}>
                    Available: ${balance.toFixed(2)}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity 
                style={tokenSelectionModalStyles.tokenOption}
                onPress={() => {
                  setSelectedWithdrawToken('USDC');
                  setWithdrawTokenSelectionModalVisible(false);
                }}
              >
                <View style={tokenSelectionModalStyles.tokenInfo}>
                  <TokenIcon tokenName="USDC" size={40} style={{ marginRight: 12 }} />
                  <Text style={tokenSelectionModalStyles.tokenName}>USDC</Text>
                </View>
                <View style={tokenSelectionModalStyles.tokenBalance}>
                  <Text style={tokenSelectionModalStyles.balanceAmount}>
                    Available: ${balance.toFixed(2)}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Long Order Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={isLongOrderModalVisible}
        onRequestClose={handleCloseLongOrder}
      >
        <View style={longOrderModalStyles.overlay}>
          <View style={longOrderModalStyles.container}>
            {/* Header */}
            <View style={longOrderModalStyles.header}>
              <View style={longOrderModalStyles.titleContainer}>
                <View style={longOrderModalStyles.directionBadge}>
                  <Text style={longOrderModalStyles.directionBadgeText}>B</Text>
                </View>
                <Text style={longOrderModalStyles.title}>
                  Long {selectedMarket?.base_currency || 'SOL'}
                </Text>
              </View>
              <TouchableOpacity onPress={handleCloseLongOrder}>
                <Text style={longOrderModalStyles.closeButton}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Order Size */}
            <View style={longOrderModalStyles.orderSizeContainer}>
              <Text style={longOrderModalStyles.orderSizeLabel}>Order Size</Text>
              <Text style={longOrderModalStyles.orderSizeValue}>${orderSize}</Text>
            </View>

            {/* Leverage Slider */}
            <View style={longOrderModalStyles.leverageContainer}>
              <View style={longOrderModalStyles.leverageSliderContainer}>
                <Text style={longOrderModalStyles.leverageLabel}>
                  {leverage}x
                </Text>
                <View style={longOrderModalStyles.sliderWrapper}>
                  <Slider
                    style={longOrderModalStyles.leverageSlider}
                    minimumValue={1}
                    maximumValue={100}
                    step={1}
                    value={leverage}
                    onValueChange={handleLeverageChange}
                    minimumTrackTintColor="transparent"
                    maximumTrackTintColor="#FFFFFF"
                    thumbTintColor="#FFFFFF"
                  />
                </View>
                <Text style={longOrderModalStyles.leverageMaxLabel}>
                  100x
                </Text>
              </View>
            </View>

            {/* Continue Button */}
            <View style={longOrderModalStyles.actionContainer}>
              <TouchableOpacity
                style={longOrderModalStyles.continueButton}
                onPress={handleShowOrderConfirmation}
              >
                <Text style={longOrderModalStyles.continueButtonText}>
                  Continue
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Short Order Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={isShortOrderModalVisible}
        onRequestClose={handleCloseShortOrder}
      >
        <View style={shortOrderModalStyles.overlay}>
          <View style={shortOrderModalStyles.container}>
            {/* Header */}
            <View style={shortOrderModalStyles.header}>
              <View style={shortOrderModalStyles.titleContainer}>
                <View style={shortOrderModalStyles.directionBadge}>
                  <Text style={shortOrderModalStyles.directionBadgeText}>S</Text>
                </View>
                <Text style={shortOrderModalStyles.title}>
                  Short {selectedMarket?.base_currency || 'SOL'}
                </Text>
              </View>
              <TouchableOpacity onPress={handleCloseShortOrder}>
                <Text style={shortOrderModalStyles.closeButton}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Order Size */}
            <View style={shortOrderModalStyles.orderSizeContainer}>
              <Text style={shortOrderModalStyles.orderSizeLabel}>Order Size</Text>
              <Text style={shortOrderModalStyles.orderSizeValue}>${shortOrderSize}</Text>
            </View>

            {/* Leverage Slider */}
            <View style={shortOrderModalStyles.leverageContainer}>
              <View style={shortOrderModalStyles.leverageSliderContainer}>
                <Text style={shortOrderModalStyles.leverageLabel}>
                  {shortLeverage}x
                </Text>
                <View style={shortOrderModalStyles.sliderWrapper}>
                  <Slider
                    style={shortOrderModalStyles.leverageSlider}
                    minimumValue={1}
                    maximumValue={100}
                    step={1}
                    value={shortLeverage}
                    onValueChange={handleShortLeverageChange}
                    minimumTrackTintColor="transparent"
                    maximumTrackTintColor="#FFFFFF"
                    thumbTintColor="#FFFFFF"
                  />
                </View>
                <Text style={shortOrderModalStyles.leverageMaxLabel}>
                  100x
                </Text>
              </View>
            </View>

            {/* Continue Button */}
            <View style={shortOrderModalStyles.actionContainer}>
              <TouchableOpacity
                style={shortOrderModalStyles.continueButton}
                onPress={handleShowShortOrderConfirmation}
              >
                <Text style={shortOrderModalStyles.continueButtonText}>
                  Continue
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Order Confirmation Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={isOrderConfirmationVisible}
        onRequestClose={handleCloseOrderConfirmation}
      >
        <View style={orderConfirmationModalStyles.overlay}>
          <View style={orderConfirmationModalStyles.container}>
            {/* Header */}
            <View style={orderConfirmationModalStyles.header}>
              <View style={orderConfirmationModalStyles.titleContainer}>
                <View style={[
                  orderConfirmationModalStyles.directionBadge,
                  { backgroundColor: isLongOrder ? COLORS.brandPrimary : '#FF3B30' }
                ]}>
                  <Text style={orderConfirmationModalStyles.directionBadgeText}>
                    {isLongOrder ? 'B' : 'S'}
                  </Text>
                </View>
                <Text style={orderConfirmationModalStyles.title}>
                  {isLongOrder ? 'Long' : 'Short'} {selectedMarket?.base_currency || 'SOL'}
                </Text>
              </View>
              <TouchableOpacity onPress={handleCloseOrderConfirmation}>
                <Text style={orderConfirmationModalStyles.closeButton}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Order Details */}
            {orderDetails && (
              <View style={orderConfirmationModalStyles.detailsContainer}>
                <View style={orderConfirmationModalStyles.detailRow}>
                  <Text style={orderConfirmationModalStyles.detailLabel}>Fee Tier</Text>
                  <Text style={orderConfirmationModalStyles.detailValue}>{orderDetails.feeTier}</Text>
                </View>
                
                <View style={orderConfirmationModalStyles.detailRow}>
                  <Text style={orderConfirmationModalStyles.detailLabel}>Est. Liquidation Price</Text>
                  <Text style={orderConfirmationModalStyles.detailValue}>
                    None → {orderDetails.estimatedLiquidationPrice}
                  </Text>
                </View>
                
                <View style={orderConfirmationModalStyles.detailRow}>
                  <Text style={orderConfirmationModalStyles.detailLabel}>Position</Text>
                  <Text style={orderConfirmationModalStyles.detailValue}>
                    {orderDetails.currentPosition} → {orderDetails.newPosition}
                  </Text>
                </View>
                
                <View style={orderConfirmationModalStyles.detailRow}>
                  <Text style={orderConfirmationModalStyles.detailLabel}>Order Value</Text>
                  <Text style={orderConfirmationModalStyles.detailValue}>{orderDetails.orderValue}</Text>
                </View>
                
                <View style={orderConfirmationModalStyles.detailRow}>
                  <Text style={orderConfirmationModalStyles.detailLabel}>Auction Start Price</Text>
                  <Text style={orderConfirmationModalStyles.detailValue}>{orderDetails.auctionStartPrice}</Text>
                </View>
                
                <View style={orderConfirmationModalStyles.detailRow}>
                  <Text style={orderConfirmationModalStyles.detailLabel}>Max Price</Text>
                  <Text style={orderConfirmationModalStyles.detailValue}>{orderDetails.maxPrice}</Text>
                </View>
              </View>
            )}

            {/* Chart Placeholder */}
            <View style={orderConfirmationModalStyles.chartContainer}>
              <Text style={orderConfirmationModalStyles.chartPlaceholder}>
                Chart visualization would go here
              </Text>
            </View>

            {/* Continue Button */}
            <View style={orderConfirmationModalStyles.actionContainer}>
              <TouchableOpacity
                style={[
                  orderConfirmationModalStyles.continueButton,
                  { backgroundColor: isLongOrder ? '#34C759' : '#FF3B30' },
                  (isProcessingOrder || isProcessingShortOrder) && { opacity: 0.7 }
                ]}
                onPress={isLongOrder ? handlePlaceLongOrder : handlePlaceShortOrder}
                disabled={isProcessingOrder || isProcessingShortOrder}
              >
                {(isProcessingOrder || isProcessingShortOrder) ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={orderConfirmationModalStyles.continueButtonText}>
                    Continue
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <View style={{ flex: 1 }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContainer}
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
          >
            {/* Trading Chart */}
            <View style={styles.chartSection}>
              {/* Chart */}
              <View style={styles.chartContainer}>
                <DriftTradingViewChart
                  symbol={selectedMarket?.ticker_id || 'SOL-PERP'}
                  marketType="perp"
                  height={470}
                  theme="dark"
                  timeframe={chartTimeframe}
                  showOrderBook={false}
                  onPriceChange={handlePriceChange}
                  onVolumeChange={handleVolumeChange}
                />
              </View>
            </View>
            
            <View style={styles.controlsContainer}>
              <View style={styles.inputContainer}>
                <Text style={styles.usdcText}>USDC</Text>
                <TextInput
                  style={styles.input}
                  placeholder="0.00"
                  placeholderTextColor={COLORS.greyMid}
                  keyboardType="numeric"
                  autoFocus={true}
                  value={amount}
                  onChangeText={onAmountChange}
                />
              </View>

              <View style={styles.sliderContainer}>
                <Slider
                  style={{ width: '100%', height: 40 }}
                  minimumValue={0}
                  maximumValue={100}
                  step={1}
                  minimumTrackTintColor={COLORS.brandPrimary}
                  maximumTrackTintColor={COLORS.lightGrey}
                  thumbTintColor={COLORS.brandPrimary}
                  onValueChange={onValueChange}
                  value={value}
                />
                <View style={styles.sliderLabels}>
                  <Text style={styles.sliderLabel}>0%</Text>
                  <Text style={styles.sliderLabel}>25%</Text>
                  <Text style={styles.sliderLabel}>50%</Text>
                  <Text style={styles.sliderLabel}>75%</Text>
                  <Text style={styles.sliderLabel}>100%</Text>
                </View>
              </View>

              <View style={styles.balanceContainer}>
                <TouchableOpacity style={styles.maxButton} onPress={onMaxPress}>
                  <Text style={styles.maxButtonText}>MAX</Text>
                </TouchableOpacity>
                <Text style={styles.balanceText}>
                  {isLoadingBalance ? 'Loading...' : `Balance: ${balance.toFixed(2)}`}
                </Text>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>

        {/* Fixed Action Buttons */}
        <View style={styles.fixedActionButtonsContainer}>
          {hasInsufficientBalance ? (
            <TouchableOpacity 
              style={[styles.actionButton, styles.depositButton]} 
              onPress={handleDeposit}
              disabled={isLoadingBalance}
            >
              <Text style={styles.actionButtonText}>
                {!hasUserAccount ? 'Deposit to Start Trading' : 'Deposit Funds'}
              </Text>
            </TouchableOpacity>
          ) : (
            <>
              <TouchableOpacity 
                style={[styles.actionButton, styles.longButton]}
                onPress={handleOpenLongOrder}
              >
                <Text style={styles.actionButtonText}>Long</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.actionButton, styles.shortButton]}
                onPress={handleOpenShortOrder}
              >
                <Text style={styles.actionButtonText}>Short</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  headerLeftContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    color: COLORS.white,
    marginRight: 8,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  headerBadge: {
    backgroundColor: COLORS.brandPurple,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  headerBadgeText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: TYPOGRAPHY.size.xs,
  },
  headerRightContainer: {
    alignItems: 'flex-end',
  },
  headerPrice: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  headerChange: {
    color: '#34C759', // Green for positive change
    fontSize: TYPOGRAPHY.size.sm,
  },
  liveIndicator: {
    backgroundColor: '#22c55e',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    marginTop: 2,
  },
  liveText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  scrollContainer: {
    flexGrow: 1,
    paddingBottom: 20,
  },
    chartSection: {
    flex: 1,
    marginHorizontal: 10,
    marginTop: 40,
    marginBottom: -40, // Significantly reduce margin to move controls up
    paddingTop: 45,
    justifyContent: 'center',
  },
    chartContainer: {
    height: 480,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: COLORS.lighterBackground,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
  },
  controlsContainer: {
    padding: 20,
    paddingTop: 0, // Remove top padding to bring controls up
    paddingBottom: 80, // Reduced bottom padding
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10, // Reduced from 20 to 10
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 10,
    paddingHorizontal: 15,
  },
  usdcText: {
    color: COLORS.white,
    marginRight: 10,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
  },
  input: {
    color: COLORS.white,
    flex: 1,
    textAlign: 'right',
    height: 60,
    fontSize: TYPOGRAPHY.size.xxxl,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  sliderContainer: {
    marginBottom: 10, // Reduced from 20 to 10
  },
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sliderLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
  },
  balanceContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10, // Reduced from 20 to 10
  },
  maxButton: {
    backgroundColor: COLORS.lightGrey,
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
  },
  maxButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  balanceText: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.md,
  },
  actionButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  fixedActionButtonsContainer: {
    position: 'absolute',
    bottom: 70, // Better spacing above the tab bar
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: 'transparent',
    paddingVertical: 10,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  longButton: {
    backgroundColor: '#34C759', // Green for Long
    marginRight: 10,
  },
  shortButton: {
    backgroundColor: '#FF3B30', // Red for Short
    marginLeft: 10,
  },
  depositButton: {
    backgroundColor: COLORS.brandPrimary, // Primary color for deposit
    marginHorizontal: 0,
    flex: 1,
  },
  actionButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 110,
    paddingRight: 20,
  },
  modalContent: {
    backgroundColor: '#1C1C1E',
    borderRadius: 10,
    padding: 15,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    elevation: 5,
    width: Dimensions.get('window').width * 0.9,
  },
  infoRow: {
    width: '48%',
    marginBottom: 15,
  },
  infoLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
  },
  infoValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: 'bold',
  },
});

const modalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  container: {
    backgroundColor: '#131313',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    height: '85%',
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: COLORS.greyMid,
    borderRadius: 2,
    alignSelf: 'center',
  },
  draggableArea: {
    paddingVertical: 20,
    width: '100%',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
    borderRadius: 8,
    paddingHorizontal: 12,
    marginBottom: 20,
  },
  searchInput: {
    flex: 1,
    height: 44,
    color: COLORS.white,
    marginLeft: 8,
    fontSize: TYPOGRAPHY.size.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lighterBackground,
  },
  headerText: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
  },
  title: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xl,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  item: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#1E1E1E',
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemRight: {
    alignItems: 'flex-end',
  },
  itemSymbol: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: 'bold',
  },
  itemVolume: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    marginTop: 2,
  },
  itemPrice: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: 'bold',
  },
  itemChange: {
    fontSize: TYPOGRAPHY.size.sm,
    marginTop: 2,
  },
  itemText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    textAlign: 'center',
  },
});

const depositModalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    backgroundColor: COLORS.background,
    width: '100%',
    height: '100%',
    paddingTop: 50,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 15,
  },
  closeButton: {
    color: COLORS.white,
    fontSize: 24,
    fontWeight: 'bold',
  },
  title: {
    color: COLORS.white,
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 25,
    lineHeight: 30,
  },
  amount: {
    color: COLORS.white,
    fontSize: 48,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 25,
  },
  tokenSelector: {
    alignItems: 'center',
    marginBottom: 15,
  },
  tokenContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lighterBackground,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 25,
  },

  tokenText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
    marginRight: 8,
  },
  dropdownIcon: {
    color: COLORS.white,
    fontSize: 10,
  },
  feeNotice: {
    color: COLORS.greyMid,
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 16,
    paddingHorizontal: 10,
  },
  quickAmountContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 25,
    paddingHorizontal: 5,
  },
  quickAmountButton: {
    backgroundColor: COLORS.lighterBackground,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    flex: 1,
    marginHorizontal: 3,
  },
  quickAmountText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  keypad: {
    flex: 1,
    justifyContent: 'center',
    marginBottom: 20,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 12,
  },
  keypadButton: {
    width: 60,
    height: 60,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 30,
  },
  keypadText: {
    color: COLORS.white,
    fontSize: 24,
    fontWeight: '400',
  },
  actionContainer: {
    paddingTop: 10,
    paddingBottom: 45,
  },
  minimumButton: {
    backgroundColor: COLORS.lighterBackground,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 12,
  },
  minimumButtonText: {
    color: COLORS.greyMid,
    fontSize: 14,
    fontWeight: '600',
  },
  depositActionButton: {
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 16,
    borderRadius: 10,
    alignItems: 'center',
    shadowColor: COLORS.brandPrimary,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  depositActionButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
});

const tokenSelectionModalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 40,
    maxHeight: '80%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 30,
  },
  title: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: 'bold',
  },
  closeButton: {
    color: COLORS.white,
    fontSize: 24,
    fontWeight: 'bold',
  },
  tokenList: {
    gap: 16,
  },
  tokenOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 12,
  },
  tokenInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  tokenName: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
  },
  tokenBalance: {
    alignItems: 'flex-end',
  },
  balanceAmount: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
  },
  balanceUsd: {
    color: COLORS.greyMid,
    fontSize: 12,
    marginTop: 2,
  },
});

const longOrderModalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    backgroundColor: COLORS.background,
    width: '90%',
    height: '80%',
    borderRadius: 20,
    padding: 20,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 30,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  directionBadge: {
    backgroundColor: COLORS.brandPrimary,
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  directionBadgeText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
  title: {
    color: COLORS.white,
    fontSize: 24,
    fontWeight: 'bold',
  },
  closeButton: {
    color: COLORS.white,
    fontSize: 24,
    fontWeight: 'bold',
  },
  orderSizeContainer: {
    alignItems: 'center',
    marginBottom: 40,
  },
  orderSizeLabel: {
    color: COLORS.greyMid,
    fontSize: 14,
    marginBottom: 8,
  },
  orderSizeValue: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
  },
  leverageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 40,
  },
  leverageSliderContainer: {
    height: 400,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  leverageLabel: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  sliderWrapper: {
    height: 250,
    justifyContent: 'center',
    alignItems: 'center',
  },
  leverageSlider: {
    width: 250,
    height: 40,
    transform: [{ rotateZ: '90deg' }],
  },
  leverageMaxLabel: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
    marginTop: 20,
  },
  actionContainer: {
    paddingBottom: 20,
  },
  continueButton: {
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 16,
    borderRadius: 25,
    alignItems: 'center',
    shadowColor: COLORS.brandPrimary,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  continueButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
});

const shortOrderModalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    backgroundColor: COLORS.background,
    width: '90%',
    height: '80%',
    borderRadius: 20,
    padding: 20,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 30,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  directionBadge: {
    backgroundColor: '#FF3B30', // Red for Short
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  directionBadgeText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
  title: {
    color: COLORS.white,
    fontSize: 24,
    fontWeight: 'bold',
  },
  closeButton: {
    color: COLORS.white,
    fontSize: 24,
    fontWeight: 'bold',
  },
  orderSizeContainer: {
    alignItems: 'center',
    marginBottom: 40,
  },
  orderSizeLabel: {
    color: COLORS.greyMid,
    fontSize: 14,
    marginBottom: 8,
  },
  orderSizeValue: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
  },
  leverageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 40,
  },
  leverageSliderContainer: {
    height: 400,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  leverageLabel: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  sliderWrapper: {
    height: 250,
    justifyContent: 'center',
    alignItems: 'center',
  },
  leverageSlider: {
    width: 250,
    height: 40,
    transform: [{ rotateZ: '90deg' }],
  },
  leverageMaxLabel: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
    marginTop: 20,
  },
  actionContainer: {
    paddingBottom: 20,
  },
  continueButton: {
    backgroundColor: '#FF3B30', // Red for Short
    paddingVertical: 16,
    borderRadius: 25,
    alignItems: 'center',
    shadowColor: '#FF3B30',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  continueButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
});

const orderConfirmationModalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    backgroundColor: COLORS.background,
    width: '90%',
    height: '85%',
    borderRadius: 20,
    padding: 20,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  directionBadge: {
    backgroundColor: COLORS.brandPrimary,
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  directionBadgeText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
  title: {
    color: COLORS.white,
    fontSize: 24,
    fontWeight: 'bold',
  },
  closeButton: {
    color: COLORS.white,
    fontSize: 24,
    fontWeight: 'bold',
  },
  detailsContainer: {
    flex: 1,
    paddingVertical: 20,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lighterBackground,
  },
  detailLabel: {
    color: COLORS.greyMid,
    fontSize: 16,
    fontWeight: '500',
  },
  detailValue: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'right',
    flex: 1,
    marginLeft: 20,
  },
  chartContainer: {
    height: 150,
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 20,
  },
  chartPlaceholder: {
    color: COLORS.greyMid,
    fontSize: 14,
    fontStyle: 'italic',
  },
  actionContainer: {
    paddingTop: 20,
  },
  continueButton: {
    backgroundColor: '#34C759',
    paddingVertical: 16,
    borderRadius: 25,
    alignItems: 'center',
    shadowColor: '#34C759',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  continueButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
});

export default PerpsScreen; 