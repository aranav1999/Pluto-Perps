import React, { useMemo, useRef, useState, useCallback, useEffect } from 'react';
import {
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  PanResponder,
  Animated,
  Dimensions,
  Alert,
  Modal,
  Text,
  TouchableOpacity,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useToast } from '@/shared/contexts/ToastContext';
import { PnLSummaryModal } from '@/screens/Home/components/PnLSummaryModal';

import styles from './PerpsScreen.styles';
import COLORS from '@/assets/colors';

// Import Redux hooks
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { selectPositionsByWallet } from '@/shared/state/perpsPositions';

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
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { Position } from '@/shared/state/perpsPositions/types';

// Import utils
import { formatOrderDirection, formatOrderType, formatOrderStatus, getOrderStatusColor, getDirectionColor } from './utils/perpsUtils';

// Import balance refresh hook
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';

// Import max leverage caching service
import { maxLeveragePrefetchService } from '@/shared/services/maxLeveragePrefetchService';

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
    name: 'USDC',
    address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    decimals: 6,
    logoURI: '',
  },
  {
    symbol: 'SEND',
    name: 'Send',
    address: 'SENDdRQtYMWaQrBroBrJ2Q53fgVuq95CV9UPGEvpCxa',
    decimals: 6,
    logoURI: '',
  },
];

const PerpsScreen = () => {
  const navigation = useNavigation();
  const scrollRef = useRef<ScrollView>(null);

  // Get wallet address from Redux
  const walletAddress = useAppSelector((state) => state.auth.address);

  // Add balance refresh hook
  const { refreshPerpBalanceOnly, refreshAllData } = useBalanceRefresh();

  // Get drift service to access market accounts
  const { driftService } = useDrift();

  // Use global toast
  const { showToast, hideToast } = useToast();

  // Create wrapper function for getting max leverage with caching
  const getMaxLeverage = useCallback(async (marketIndex: number): Promise<number> => {
    if (!walletAddress) {
      console.warn('Wallet address not available, returning default max leverage');
      return 100; // Default fallback
    }

    try {
      const maxLeverage = await maxLeveragePrefetchService.getMaxLeverage(walletAddress, marketIndex);
      console.log(`📊 PerpsScreen: Max leverage for market ${marketIndex}: ${maxLeverage}x (from cache)`);
      return maxLeverage;
    } catch (error) {
      console.error(`❌ PerpsScreen: Error getting max leverage for market ${marketIndex}:`, error);
      return 100; // Default fallback on error
    }
  }, [walletAddress]);

  // Toast state - removed local state, now using global context

  // Welcome popup state
  const [isWelcomePopupVisible, setWelcomePopupVisible] = useState(false);

  // Function to open cross margin modal
  const openCrossMarginModal = useCallback(() => {
    setWelcomePopupVisible(true);
  }, []);

  // Toast functions - now using global context (showToast and hideToast are already available)

  // Use custom hooks
  const { markets, isLoadingMarkets, selectedMarket, tokenAddresses, tokenImages, handleSelectMarket } = usePerpsData();
  const {
    perpBalance: balance,
    perpBalanceLoading: isLoadingBalance,
    hasPerpUserAccount: hasUserAccount,
    isProcessingDeposit,
    isProcessingWithdraw,
    walletBalances,
    freeCollateral,
    handleDeposit: handleDriftDeposit,
    handleWithdraw,
    actualSolBalance,
    actualUsdcBalance,
    actualSendBalance,
    solPrice,
    usdcPrice,
    sendPrice,
    // ✅ NEW: Enhanced deposit flow state
    depositStateDescription,
    clearDepositState,
    // ✅ NEW: Enhanced withdrawal flow state
    withdrawStateDescription,
    clearWithdrawState
  } = usePerpsBalances();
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

  const { positions, isLoadingPositions, fetchUserPositions, handleClosePosition: handleClosePositionHook } = usePerpsPositions();

  const fetchPositionsWrapper = useCallback(async (forceRefresh: boolean = false): Promise<Position[] | undefined> => {
    try {
      // Trigger the refresh
      await fetchUserPositions();

      // Give Redux state a moment to update
      await new Promise(resolve => setTimeout(resolve, 500));

      // Get the latest state directly from the store
      const { store } = require('@/shared/state/store');
      const state = store.getState();
      const walletAddress = state.auth.address;
      if (walletAddress) {
        const positions = state.perpsPositions.positions[walletAddress] || [];

        // 🔍 LOG: Positions data in PerpsScreen fetchPositionsWrapper
        console.log(`🔍 PerpsScreen.fetchPositionsWrapper - Positions data:`, {
          walletAddress,
          positionsCount: positions.length,
          positions: positions.map((pos: any) => ({
            marketIndex: pos.marketIndex,
            market: pos.market,
            direction: pos.direction,
            pnlValue: pos.pnlValue,
            collateral: pos.collateral,
            baseAssetAmount: pos.baseAssetAmount
          })),
          dataFlow: 'Redux state → PerpsScreen → Positions component'
        });

        return positions;
      }
      return [];
    } catch (error) {
      console.error('Error in fetchPositionsWrapper:', error);
      return undefined;
    }
  }, [fetchUserPositions]);

  // Create a simple handleEditStopLoss function as a placeholder
  const handleEditStopLoss = useCallback((position: any) => {
    console.log('Edit stop loss called for position:', position);
    // This can be implemented later when needed
  }, []);

  // Add ref to track polling state
  const positionPollingRef = useRef<{
    interval: NodeJS.Timeout | null;
    initialPositions: any[];
    marketIndex: number | undefined;
    isLong: boolean;
  }>({
    interval: null,
    initialPositions: [],
    marketIndex: undefined,
    isLong: true,
  });

  // Add ref to track closing position polling state
  const closingPositionPollingRef = useRef<{
    interval: NodeJS.Timeout | null;
    targetMarketIndex: number;
    targetDirection: 'LONG' | 'SHORT';
  }>({
    interval: null,
    targetMarketIndex: 0,
    targetDirection: 'LONG',
  });

  // State for pending order card with full details
  const [pendingOrderInfo, setPendingOrderInfo] = useState<{
    marketSymbol: string;
    direction: 'LONG' | 'SHORT';
    amount: number;
    leverage: number;
    positionSize: number;
    estimatedLiquidationPrice: string;
    estimatedFees: string;
    currentPrice: number;
    marketIndex: number;
    status: 'placing' | 'filling' | 'processing' | 'finalizing';
  } | undefined>(undefined);

  // State for closing position info (similar to pending orders)
  const [closingPositionInfo, setClosingPositionInfo] = useState<{
    marketIndex: number;
    direction: 'LONG' | 'SHORT';
    marketSymbol: string;
    status: 'closing' | 'processing' | 'finalizing' | 'updating';
  } | undefined>(undefined);

  // PnL Summary Modal state - completely independent
  const [pnlModalVisible, setPnlModalVisible] = useState(false);
  const [closedPositionData, setClosedPositionData] = useState<any>(null);

  // Helper functions for PnL modal
  const formatUsd = (value: number): string => {
    if (isNaN(value) || value === null || value === undefined) return '$0.00';
    return `$${Math.abs(value).toFixed(2)}`;
  };
  const getProfitColor = (value: number): string => {
    if (isNaN(value) || value === null || value === undefined) return COLORS.greyMid;
    if (value > 0) return '#34C759';
    if (value < 0) return '#FF453A'; // Brighter red for better visibility
    return COLORS.greyMid;
  };
  const getProfitPrefix = (value: number): string => {
    if (isNaN(value) || value === null || value === undefined) return '';
    if (value > 0) return '+';
    if (value < 0) return '-';
    return '';
  };

  // Cleanup polling on unmount
  useEffect(() => {
    return () => {
      if (positionPollingRef.current.interval) {
        clearInterval(positionPollingRef.current.interval);
      }
      if (closingPositionPollingRef.current.interval) {
        clearInterval(closingPositionPollingRef.current.interval);
      }
    };
  }, []);

  // Auto-fetch perp balance data on component mount and wallet change
  useEffect(() => {
    if (walletAddress) {
      refreshAllData();
    }
  }, [walletAddress, refreshAllData]);

  // Show welcome popup when screen is focused - removed auto-open
  // useFocusEffect(
  //   useCallback(() => {
  //     setWelcomePopupVisible(true);
  //   }, [])
  // );

  // DIAGNOSTIC: Check what data is available (runs only when dependencies change)
  useEffect(() => {
    console.log('🔍 DIAGNOSTIC - Component state changed:', {
      hasSelectedMarket: !!selectedMarket,
      selectedMarketId: selectedMarket?.ticker_id,
      hasDriftService: !!driftService,
      walletAddress: !!walletAddress
    });
  }, [selectedMarket?.ticker_id, !!driftService, !!walletAddress]);

  // ALERT TEST: Show minOrderSize in alert when available
  useEffect(() => {
    if (selectedMarket && driftService) {
      try {
        const marketIndex = selectedMarket.contract_index;
        const perpMarketAccount = driftService.getPerpMarketAccount(marketIndex);

        if (perpMarketAccount?.amm?.minOrderSize) {
          const minOrderSize = perpMarketAccount.amm.minOrderSize;
          const humanReadable = minOrderSize.toNumber() / 1e9;

          // Alert.alert(
          //   '✅ minOrderSize Found!',
          //   `Market: ${selectedMarket.ticker_id}\nminOrderSize: ${humanReadable}\nRaw: ${minOrderSize.toString()}`,
          //   [{ text: 'OK', onPress: () => console.log('✅ Alert dismissed') }]
          // );
        } else {
          console.log(
            '❌ minOrderSize Not Found',
            `Market: ${selectedMarket.ticker_id}\nPerpMarketAccount: ${!!perpMarketAccount}\nAMM: ${!!perpMarketAccount?.amm}`,
            [{ text: 'OK' }]
          );
        }
      } catch (error) {
        Alert.alert(
          '🚨 Error',
          `Failed to get minOrderSize: ${error}`,
          [{ text: 'OK' }]
        );
      }
    }
  }, [selectedMarket, driftService]);

  // DRY RUN: Test if minOrderSize is available in perpMarketAccount structure
  useEffect(() => {
    console.log('🧪 DRY RUN - Testing minOrderSize availability...');
    console.log('🔍 Dependencies check:', {
      hasSelectedMarket: !!selectedMarket,
      selectedMarketId: selectedMarket?.ticker_id,
      marketIndex: selectedMarket?.contract_index,
      hasDriftService: !!driftService,
      driftServiceType: typeof driftService
    });

    if (selectedMarket && driftService) {
      try {
        const marketIndex = selectedMarket.contract_index;
        console.log(`🧪 DRY RUN - Getting perpMarketAccount for ${selectedMarket.ticker_id} (Index: ${marketIndex})`);

        const perpMarketAccount = driftService.getPerpMarketAccount(marketIndex);

        console.log(`🧪 DRY RUN - perpMarketAccount structure analysis:`, {
          exists: !!perpMarketAccount,
          accountType: typeof perpMarketAccount,
          isObject: perpMarketAccount && typeof perpMarketAccount === 'object',
          keys: perpMarketAccount ? Object.keys(perpMarketAccount).slice(0, 10) : [],
          hasAmm: perpMarketAccount && 'amm' in perpMarketAccount,
          ammType: perpMarketAccount?.amm ? typeof perpMarketAccount.amm : 'N/A',
          ammKeys: perpMarketAccount?.amm ? Object.keys(perpMarketAccount.amm).slice(0, 10) : []
        });

        if (perpMarketAccount?.amm) {
          const amm = perpMarketAccount.amm;
          console.log(`🧪 DRY RUN - AMM structure:`, {
            ammExists: !!amm,
            ammType: typeof amm,
            hasMinOrderSize: 'minOrderSize' in amm,
            minOrderSizeType: amm.minOrderSize ? typeof amm.minOrderSize : 'undefined',
            minOrderSizeValue: amm.minOrderSize ? amm.minOrderSize.toString() : 'N/A',
            ammAllKeys: Object.keys(amm)
          });

          if (amm.minOrderSize) {
            console.log(`✅ SUCCESS - minOrderSize found:`, {
              raw: amm.minOrderSize.toString(),
              humanReadable: amm.minOrderSize.toNumber() / 1e9,
              type: typeof amm.minOrderSize,
              marketSymbol: selectedMarket.base_currency
            });
          } else {
            console.log(`❌ minOrderSize not found in AMM`);
          }
        } else {
          console.log(`❌ AMM not found in perpMarketAccount`);
        }
      } catch (error) {
        console.error(`🧪 DRY RUN ERROR:`, error);
      }
    } else {
      console.log('🧪 DRY RUN - Prerequisites not met:', {
        reason: !selectedMarket ? 'No selected market' : 'No drift service',
        selectedMarket: !!selectedMarket,
        driftService: !!driftService
      });
    }
  }, [selectedMarket, driftService]);

  // Pan responder for market modal - proper initialization to prevent _tracking error
  const pan = useRef<Animated.ValueXY>();
  if (!pan.current) {
    pan.current = new Animated.ValueXY();
  }

  const marketModalPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderMove: (e, gestureState) => {
          pan.current?.setValue({ x: 0, y: Math.max(0, gestureState.dy) });
        },
        onPanResponderRelease: (e, gestureState) => {
          if (gestureState.dy > 150 || gestureState.vy > 0.5) {
            Animated.timing(pan.current!, {
              toValue: { x: 0, y: Dimensions.get('window').height },
              duration: 200,
              useNativeDriver: false,
            }).start(() => {
              setMarketModalVisible(false);
              pan.current?.setValue({ x: 0, y: 0 });
            });
          } else if (gestureState.dy < 5 && gestureState.dx < 5) {
            setMarketModalVisible(false);
          } else {
            Animated.spring(pan.current!, {
              toValue: { x: 0, y: 0 },
              useNativeDriver: false,
            }).start();
          }
        },
      }),
    [pan.current, setMarketModalVisible],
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
    if (!selectedMarket || selectedMarket.contract_index === undefined || selectedMarket.contract_index === null) {
      console.warn('❌ Cannot open leverage drawer: No market selected');
      showToast('Please select a market first', true);
      return;
    }
    handleOpenLeverageDrawer(true);
  };

  const handleOpenShortOrder = () => {
    console.log('📉 handleOpenShortOrder called - opening leverage drawer for SHORT');
    if (!selectedMarket || selectedMarket.contract_index === undefined || selectedMarket.contract_index === null) {
      console.warn('❌ Cannot open leverage drawer: No market selected');
      showToast('Please select a market first', true);
      return;
    }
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

  // Force refresh positions function for refresh button
  const handleRefreshPositions = () => {
    console.log('🔄 PerpsScreen: Force refreshing positions');
    fetchUserPositions(); // Remove the parameter since hook doesn't expect it
  };

  // Handle position closing with background polling (similar to pending orders)
  const handleClosePosition = async (marketIndex: number): Promise<{ success: boolean; message?: string }> => {
    console.log('🟡 PerpsScreen handleClosePosition called with marketIndex:', marketIndex);

    try {
      // Find the position to get its details and capture for PnL modal
      const targetPosition = positions.find(p => p.marketIndex === marketIndex);
      console.log('🟡 Target position found:', targetPosition);
      
      // 🎯 Capture position data for PnL modal
      const positionDataForModal = targetPosition ? { ...targetPosition } : null;

      if (!targetPosition) {
        console.log('🟡 Position not found for marketIndex:', marketIndex);
        return { success: false, message: 'Position not found' };
      }

      // Set closing position info state
      setClosingPositionInfo({
        marketIndex,
        direction: targetPosition.direction,
        marketSymbol: targetPosition.market,
        status: 'closing',
      });

      // Store target position info for polling
      closingPositionPollingRef.current.targetMarketIndex = marketIndex;
      closingPositionPollingRef.current.targetDirection = targetPosition.direction;

      // Call the actual close position function
      console.log('🟡 Calling handleClosePositionHook with marketIndex:', marketIndex);
      const result = await handleClosePositionHook(marketIndex);
      console.log('🟡 handleClosePositionHook result:', result);

      if (result.success) {
        // Start background polling for position removal (like pending orders)
        console.log('🔄 Starting position closure polling...');

        // Update status to processing
        setClosingPositionInfo(prev => prev ? { ...prev, status: 'processing' } : undefined);

        let pollCount = 0;
        const maxPolls = 60; // Max 120 seconds (60 * 2 seconds)
        let positionClosed = false;

        // Clear any existing polling
        if (closingPositionPollingRef.current.interval) {
          clearInterval(closingPositionPollingRef.current.interval);
        }

        // Start new polling
        closingPositionPollingRef.current.interval = setInterval(async () => {
          if (positionClosed) return;

          pollCount++;
          console.log(`📊 Polling attempt ${pollCount}: Checking position closure...`);

          try {
            // Fetch positions in background (no force refresh to avoid UI reloads)
            await fetchUserPositions();

            // Give Redux state a moment to update
            await new Promise(resolve => setTimeout(resolve, 500));

            // Get fresh positions from Redux state
            const { store } = require('@/shared/state/store');
            const state = store.getState();
            const walletAddress = state.auth.address;

            if (walletAddress) {
              const currentPositions = state.perpsPositions.positions[walletAddress] || [];

              // Check if target position still exists
              const positionStillExists = currentPositions.some((p: any) =>
                p.marketIndex === closingPositionPollingRef.current.targetMarketIndex &&
                p.direction === closingPositionPollingRef.current.targetDirection &&
                Math.abs(p.baseAssetAmount) > 0.001
              );

              console.log(`📊 Polling attempt ${pollCount}: Position exists = ${positionStillExists}`);

              if (!positionStillExists) {
                // Position confirmed closed!
                console.log('✅ Position closure confirmed!');
                positionClosed = true;

                // Clear interval
                if (closingPositionPollingRef.current.interval) {
                  clearInterval(closingPositionPollingRef.current.interval);
                  closingPositionPollingRef.current.interval = null;
                }

                // Refresh balance
                console.log('🔄 Refreshing perp balance after position closure');
                try {
                  await refreshPerpBalanceOnly();
                } catch (error) {
                  console.warn('Failed to refresh perp balance:', error);
                }

                // Clear closing state
                setClosingPositionInfo(undefined);

                // 🎯 Show PnL modal if position data was captured
                try {
                  if (positionDataForModal) {
                    console.log('🎉 Showing PnL summary modal for closed position:', {
                      market: positionDataForModal.market,
                      pnlValue: positionDataForModal.pnlValue,
                      pnlPercentage: positionDataForModal.pnlPercentage
                    });
                    setClosedPositionData(positionDataForModal);
                    setPnlModalVisible(true);
                  } else {
                    console.warn('⚠️ No position data available for PnL modal');
                  }
                } catch (error) {
                  console.warn('⚠️ Failed to show PnL modal (non-critical):', error);
                }

                // Show success message
                showToast('Position closed successfully!', false, false, true);
                setTimeout(() => hideToast(), 2000);

                return;
              }

              // Update status every 6 seconds
              if (pollCount % 3 === 0 && !positionClosed) {
                const statuses: ('processing' | 'finalizing' | 'updating')[] = [
                  'processing',
                  'finalizing',
                  'updating'
                ];
                const statusIndex = Math.floor((pollCount / 3 - 1) % statuses.length);
                setClosingPositionInfo(prev => prev ? { ...prev, status: statuses[statusIndex] } : undefined);
              }

              // Safety timeout check
              if (pollCount >= maxPolls && !positionClosed) {
                console.warn('⚠️ Position closure polling timeout reached');
                positionClosed = true;

                if (closingPositionPollingRef.current.interval) {
                  clearInterval(closingPositionPollingRef.current.interval);
                  closingPositionPollingRef.current.interval = null;
                }

                // Keep status visible for manual refresh
                setClosingPositionInfo(prev => prev ? { ...prev, status: 'updating' } : undefined);

                showToast('Position closed but confirmation pending. Please refresh.', false, false);
                setTimeout(() => hideToast(), 4000);
              }
            }
          } catch (error) {
            console.error('❌ Error during position closure polling:', error);
            positionClosed = true;

            if (closingPositionPollingRef.current.interval) {
              clearInterval(closingPositionPollingRef.current.interval);
              closingPositionPollingRef.current.interval = null;
            }

            // Keep status visible for manual refresh
            setClosingPositionInfo(prev => prev ? { ...prev, status: 'updating' } : undefined);

            showToast('Position closed but unable to confirm. Please check your positions.', true, false);
            setTimeout(() => hideToast(), 4000);
          }
        }, 2000); // Poll every 2 seconds

        return { success: true, message: 'Position closure initiated' };
      } else {
        // Clear closing state on error
        setClosingPositionInfo(undefined);
        return result;
      }
    } catch (error) {
      console.error('❌ Error closing position:', error);
      // Clear closing state on error
      setClosingPositionInfo(undefined);
      return { success: false, message: error instanceof Error ? error.message : 'Failed to close position' };
    }
  };

  const handlePlaceOrderFromDrawer = async (leverage: number): Promise<{ success: boolean; message?: string }> => {
    // Place the order directly with explicit direction to avoid race condition
    try {
      console.log('🎯 handlePlaceOrderFromDrawer called with:', {
        leverage,
        leverageDrawerIsLong,
        timestamp: new Date().toISOString()
      });

      // Order placement initiated - status will be shown on the card

      // Set pending order info with full details
      const orderAmount = parseFloat(amount) || 15;
      const positionSize = orderAmount * leverage;
      const price = currentPrice || 154.54;
      const estimatedLiquidationPrice = leverageDrawerIsLong
        ? (price * (1 - 1 / leverage)).toFixed(2)
        : (price * (1 + 1 / leverage)).toFixed(2);
      const estimatedFees = (positionSize * 0.001).toFixed(2);

      setPendingOrderInfo({
        marketSymbol: selectedMarket?.base_currency || 'SOL',
        direction: leverageDrawerIsLong ? 'LONG' : 'SHORT',
        amount: orderAmount,
        leverage,
        positionSize,
        estimatedLiquidationPrice,
        estimatedFees,
        currentPrice: price,
        marketIndex: selectedMarket?.contract_index || 0,
        status: 'placing',
      });

      // Store initial state
      positionPollingRef.current.marketIndex = selectedMarket?.contract_index;
      positionPollingRef.current.isLong = leverageDrawerIsLong;

      // Pass the direction explicitly to avoid race condition with state updates
      const result = await handlePlaceOrder(leverage, leverageDrawerIsLong);

      if (result.success) {
        // Start polling for position confirmation
        console.log('🔄 Starting position polling...');

        // Get fresh initial positions before polling
        await fetchUserPositions();
        await new Promise(resolve => setTimeout(resolve, 500));

        // Store current positions as initial state
        const { auth, perpsPositions } = require('@/shared/state/store').store.getState();
        const walletAddress = auth?.address;

        if (walletAddress) {
          const currentInitialPositions = perpsPositions?.positions?.[walletAddress] || [];
          positionPollingRef.current.initialPositions = [...currentInitialPositions];
          console.log(`📊 Stored ${currentInitialPositions.length} initial positions before polling`);
        }

        // Update status to filling
        setPendingOrderInfo(prev => prev ? { ...prev, status: 'filling' } : undefined);

        let pollCount = 0;
        const maxPolls = 30; // Max 60 seconds (30 * 2 seconds)
        let positionFound = false;

        // Clear any existing polling
        if (positionPollingRef.current?.interval) {
          clearInterval(positionPollingRef.current.interval);
        }

        // Start new polling
        positionPollingRef.current.interval = setInterval(async () => {
          // Don't continue if position already found
          if (positionFound) {
            return;
          }

          pollCount++;

          try {
            console.log(`📊 Polling attempt ${pollCount}: Fetching fresh positions...`);

            // Force refresh positions
            await fetchUserPositions();

            // Give the fetch a moment to complete
            await new Promise(resolve => setTimeout(resolve, 1000));

            // Get fresh positions from Redux state - FIX: Use correct path
            const state = require('@/shared/state/store').store.getState();
            const walletAddr = state.auth?.address;

            if (!walletAddr) {
              console.warn('No wallet address available');
              return;
            }

            // FIX: Access positions correctly from Redux state
            const currentPositions = state.perpsPositions?.positions?.[walletAddr] || [];

            // Check the positions with safety checks
            const initialCount = positionPollingRef.current?.initialPositions?.length || 0;
            const currentCount = currentPositions?.length || 0;

            console.log(`📊 Polling attempt ${pollCount}: initial=${initialCount}, current=${currentCount}`);
            console.log('Current positions:', currentPositions.map((p: any) => ({
              market: p?.market || 'unknown',
              direction: p?.direction || 'unknown',
              marketIndex: p?.marketIndex || 'unknown',
              baseAssetAmount: p?.baseAssetAmount || 0
            })));

            // Look for new position or updated position for this market
            const targetMarketIndex = positionPollingRef.current?.marketIndex;
            const targetDirection = positionPollingRef.current?.isLong ? 'LONG' : 'SHORT';

            console.log(`Looking for position: marketIndex=${targetMarketIndex}, direction=${targetDirection}`);

            // Find position for this market with matching direction AND meaningful base asset amount
            const marketPosition = currentPositions.find((p: any) => {
              if (!p) return false;

              return (
                p.marketIndex === targetMarketIndex &&
                p.direction === targetDirection &&
                Math.abs(p.baseAssetAmount || 0) > 0.001 // Position must have meaningful size
              );
            });

            if (marketPosition) {
              console.log('✅ Found market position:', marketPosition);

              // Check if this position is new (not in initial positions) or increased in size
              const initialPositions = positionPollingRef.current?.initialPositions || [];
              const initialPosition = initialPositions.find((p: any) => {
                if (!p || !marketPosition) return false;
                return (
                  p.marketIndex === marketPosition.marketIndex &&
                  p.direction === marketPosition.direction
                );
              });

              let isNewOrIncreasedPosition = false;

              if (!initialPosition) {
                // Completely new position
                isNewOrIncreasedPosition = true;
                console.log('✅ This is a completely new position');
              } else {
                // Check if position size increased significantly
                const currentAmount = marketPosition.baseAssetAmount || 0;
                const initialAmount = initialPosition.baseAssetAmount || 0;
                const sizeDifference = Math.abs(currentAmount - initialAmount);
                if (sizeDifference > 0.01) { // Allow for small rounding differences
                  isNewOrIncreasedPosition = true;
                  console.log(`✅ Position size increased by ${sizeDifference.toFixed(4)}`);
                }
              }

              if (isNewOrIncreasedPosition) {
                // Position confirmed!
                positionFound = true;

                if (positionPollingRef.current?.interval) {
                  clearInterval(positionPollingRef.current.interval);
                  positionPollingRef.current.interval = null;
                }

                console.log('🎉 Order confirmed - position detected!');

                // Clear pending order info
                setPendingOrderInfo(undefined);

                // Refresh perp balance after successful order placement
                console.log('🔄 Refreshing perp balance after order confirmation');
                try {
                  await refreshPerpBalanceOnly();
                } catch (error) {
                  console.warn('Failed to refresh perp balance:', error);
                }

                // Show success message with green color (brief confirmation)
                const direction = leverageDrawerIsLong ? 'Longed' : 'Shorted';
                const marketSymbol = selectedMarket?.base_currency || 'Unknown';
                const priceForToast = currentPrice || price; // Use current price or fallback
                const successMessage = `${direction} ${marketSymbol}-PERP at ~${priceForToast.toFixed(2)}`;
                showToast(successMessage, false, false, true);

                // Hide toast after 2 seconds
                setTimeout(() => {
                  hideToast();
                }, 2000);

                return;
              } else {
                console.log('Position exists but no meaningful change detected');
              }
            } else {
              console.log('No matching position found yet');
            }

            // Update card status every 6 seconds
            if (pollCount % 3 === 0 && !positionFound) {
              const statuses: ('filling' | 'processing' | 'finalizing')[] = [
                'filling',
                'processing',
                'finalizing'
              ];
              const statusIndex = Math.floor((pollCount / 3 - 1) % statuses.length);
              setPendingOrderInfo(prev => prev ? { ...prev, status: statuses[statusIndex] } : undefined);
            }

            // Check if we've reached max polls
            if (pollCount >= maxPolls && !positionFound) {
              if (positionPollingRef.current?.interval) {
                clearInterval(positionPollingRef.current.interval);
                positionPollingRef.current.interval = null;
              }

              console.warn('⚠️ Position polling timeout');

              // Clear pending order info
              setPendingOrderInfo(undefined);

              // Keep pending order visible - user can manually refresh
              console.log('⚠️ Position polling timeout - order may still be processing');
            }

          } catch (error) {
            console.error('Error during position polling:', error);

            if (positionPollingRef.current?.interval) {
              clearInterval(positionPollingRef.current.interval);
              positionPollingRef.current.interval = null;
            }

            // Clear pending order info
            setPendingOrderInfo(undefined);

            // Log error but keep card visible - user can manually refresh
            console.error('Position polling error - order may still be processing');
          }
        }, 2000); // Poll every 2 seconds

        return {
          success: true,
          message: 'Order is being processed...'
        };
      } else {
        // Clear pending order info on failure
        setPendingOrderInfo(undefined);

        // Show brief error message
        showToast(result.message || 'Failed to place order', true, false);
        setTimeout(() => {
          hideToast();
        }, 3000);

        return {
          success: false,
          message: result.message || 'Failed to place order'
        };
      }
    } catch (error) {
      console.error('Error placing order from drawer:', error);

      // Clear pending order info on error
      setPendingOrderInfo(undefined);

      // Show brief error message
      showToast(error instanceof Error ? error.message : 'Failed to place order', true, false);
      setTimeout(() => {
        hideToast();
      }, 3000);

      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to place order'
      };
    }
  };

  const amountValue = parseFloat(amount) || 0;
  const tolerance = 0.01;
  
  // Enhanced insufficient balance logic - don't show error during loading or if no amount entered
  const hasInsufficientBalance = !isLoadingBalance && // Don't show error while loading
    amountValue > 0 && // Only check if user entered an amount
    (
      !hasUserAccount || 
      freeCollateral <= 0 || 
      amountValue > (freeCollateral + tolerance)
    );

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

      {/* Welcome Popup Modal */}
      <Modal
        transparent={true}
        visible={isWelcomePopupVisible}
        animationType="fade"
        onRequestClose={() => setWelcomePopupVisible(false)}
      >
        <View style={{
          flex: 1,
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 10, // Ensure modal is on top
        }}>
          <View style={{
            backgroundColor: COLORS.lightBackground,
            borderRadius: 20,
            margin: 20,
            maxWidth: 340,
            width: '90%',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 10 },
            shadowOpacity: 0.3,
            shadowRadius: 20,
            elevation: 20,
            borderWidth: 1,
            borderColor: COLORS.brandPrimaryBorder,
          }}>
            <LinearGradient
              colors={[
                'transparent',
                COLORS.brandPrimaryLight,
                COLORS.brandPrimaryMedium,
                COLORS.brandPrimaryLight,
                'transparent'
              ]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{
                borderRadius: 20,
                padding: 24,
                alignItems: 'center',
              }}
            >
              {/* Shield Icon */}
              <View style={{
                width: 60,
                height: 60,
                borderRadius: 30,
                backgroundColor: COLORS.brandPrimaryLight,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12,
              }}>
                <Text style={{
                  fontSize: 39,
                  color: COLORS.brandPrimary,
                }}>
                  🛡️
                </Text>
              </View>

              {/* Title */}
              <Text style={{
                fontSize: 20,
                fontWeight: 'bold',
                marginBottom: 8,
                textAlign: 'center',
                color: COLORS.white,
              }}>
                Protected by Cross Margin
              </Text>

              {/* Description */}
              <Text style={{
                fontSize: 14,
                textAlign: 'center',
                marginBottom: 24,
                color: 'rgba(255, 255, 255, 0.8)',
                lineHeight: 20,
              }}>
                - Your unused wallet funds may be used to support your position.{'\n'}
                This helps reduce liquidation risk through cross margin.
              </Text>

              {/* Button */}
              <TouchableOpacity
                style={{
                  backgroundColor: COLORS.brandPrimary,
                  paddingHorizontal: 32,
                  paddingVertical: 14,
                  borderRadius: 12,
                  minWidth: 120,
                  alignItems: 'center',
                }}
                onPress={() => setWelcomePopupVisible(false)}
              >
                <Text style={{
                  color: COLORS.white,
                  fontSize: 16,
                  fontWeight: '600',
                }}>
                  Got it!
                </Text>
              </TouchableOpacity>
            </LinearGradient>
          </View>
        </View>
      </Modal>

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
        onDeposit={async (amount: string, token: TokenInfo) => {
          console.log('🎯 PerpsScreen onDeposit called with:', { amount, token: token.symbol });

          const numericAmount = parseFloat(amount);
          if (isNaN(numericAmount)) {
            console.error('❌ Invalid amount entered:', amount);
            throw new Error('Invalid amount entered.');
          }

          console.log('✅ Amount validation passed:', numericAmount);
          console.log('🔄 Calling handleDriftDeposit...');

          try {
            // Let the error bubble up to DepositModal for proper error parsing
            const result = await handleDriftDeposit(numericAmount, token);
            console.log('📤 handleDriftDeposit completed with result:', result);
            console.log('🎉 PerpsScreen onDeposit returning:', result);
            return result; // Return the actual result, not always true
          } catch (error) {
            console.error('❌ PerpsScreen onDeposit caught error:', error);
            console.log('🔍 Error details in PerpsScreen:', {
              errorType: typeof error,
              errorConstructor: error?.constructor?.name,
              errorMessage: error instanceof Error ? error.message : String(error)
            });
            // Re-throw to let DepositModal handle it
            throw error;
          }
        }}
        isProcessingDeposit={isProcessingDeposit}
        depositStateDescription={depositStateDescription}
        clearDepositState={clearDepositState}
        selectedToken={selectedToken}
        onSelectToken={(token: TokenInfo) => setSelectedToken(token)}
        onOpenTokenSelection={() => setTokenSelectionModalVisible(true)}
        walletBalances={{
          SOL: { balance: actualSolBalance.toString(), usdValue: actualSolBalance * 163 },
          USDC: { balance: actualUsdcBalance, usdValue: parseFloat(actualUsdcBalance) || 0 },
          SEND: { balance: actualSendBalance, usdValue: parseFloat(actualSendBalance) * sendPrice }
        }}
        tokenImages={tokenImages}
        tokenPrices={{
          SOL: solPrice,
          USDC: usdcPrice,
          SEND: sendPrice
        }}
      />

      <TokenSelectionModal
        visible={isTokenSelectionModalVisible}
        onClose={() => setTokenSelectionModalVisible(false)}
        onSelectToken={(token: TokenInfo) => {
          setSelectedToken(token);
          setTokenSelectionModalVisible(false);
        }}
        walletBalances={{
          SOL: { balance: walletBalances.sol.toString(), usdValue: walletBalances.sol * 163 },
          USDC: { balance: walletBalances.usdc.toString(), usdValue: walletBalances.usdc },
          SEND: { balance: actualSendBalance, usdValue: parseFloat(actualSendBalance) * sendPrice }
        }}
        tokenImages={tokenImages}
        title="Choose Preferred Token"
        isWithdraw={false}
        tokenOptions={DEPOSIT_TOKENS}
      />

      <WithdrawModal
        visible={isWithdrawModalVisible}
        onClose={handleCloseWithdrawModal}
        onWithdraw={async (amount: string, token: TokenInfo) => {
          console.log('🎯 PerpsScreen onWithdraw called with:', { amount, token: token.symbol });

          const numericAmount = parseFloat(amount);
          if (isNaN(numericAmount)) {
            console.error('❌ Invalid amount entered:', amount);
            throw new Error('Invalid amount entered.');
          }

          console.log('✅ Amount validation passed:', numericAmount);
          console.log('🔄 Calling handleWithdraw...');

          try {
            // Let the error bubble up to WithdrawModal for proper error parsing
            const result = await handleWithdraw(numericAmount, token);
            console.log('📤 handleWithdraw completed with result:', result);
            console.log('🎉 PerpsScreen onWithdraw returning:', result);
            return result; // Return the actual result, not always true
          } catch (error) {
            console.error('❌ PerpsScreen onWithdraw caught error:', error);
            console.log('🔍 Error details in PerpsScreen:', {
              errorType: typeof error,
              errorConstructor: error?.constructor?.name,
              errorMessage: error instanceof Error ? error.message : String(error)
            });
            // Re-throw to let WithdrawModal handle it
            throw error;
          }
        }}
        isProcessingWithdraw={isProcessingWithdraw}
        selectedWithdrawToken={selectedWithdrawToken}
        onSelectWithdrawToken={(token: TokenInfo) => setSelectedWithdrawToken(token)}
        onOpenTokenSelection={() => setWithdrawTokenSelectionModalVisible(true)}
        balance={balance}
        tokenImages={tokenImages}
        tokenPrices={{
          SOL: solPrice,
          USDC: usdcPrice,
          SEND: sendPrice
        }}
        // ✅ NEW: Enhanced withdrawal flow state
        withdrawStateDescription={withdrawStateDescription}
        clearWithdrawState={clearWithdrawState}
      />

      <TokenSelectionModal
        visible={isWithdrawTokenSelectionModalVisible}
        onClose={() => setWithdrawTokenSelectionModalVisible(false)}
        onSelectToken={(token: TokenInfo) => {
          setSelectedWithdrawToken(token);
          setWithdrawTokenSelectionModalVisible(false);
        }}
        walletBalances={{
          SOL: { balance: actualSolBalance.toString(), usdValue: actualSolBalance * 163 },
          USDC: { balance: actualUsdcBalance, usdValue: parseFloat(actualUsdcBalance) || 0 },
          SEND: { balance: actualSendBalance, usdValue: parseFloat(actualSendBalance) * sendPrice }
        }}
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
        marketIndex={selectedMarket?.contract_index ?? 0}
        freeCollateral={freeCollateral}
        getMaxLeverage={getMaxLeverage}
        selectedMarket={selectedMarket}
        driftService={driftService}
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
              hasUserAccount={hasUserAccount} // Pass drift user account status
              onValueChange={(val) => onValueChange(val, freeCollateral)} // Use freeCollateral instead of balance
              onAmountChange={(text) => onAmountChange(text, freeCollateral)} // Use freeCollateral instead of balance
              onOpenCrossMarginModal={openCrossMarginModal}
              onDeposit={handleDeposit} // Pass deposit handler
            />

            <Positions
              positions={positions}
              isLoadingPositions={isLoadingPositions}
              onClosePosition={handleClosePosition}
              onEditStopLoss={handleEditStopLoss}
              onRefresh={handleRefreshPositions}
              onPricesUpdated={handlePricesUpdated}
              showToast={showToast}
              hideToast={hideToast}
              fetchPositions={fetchPositionsWrapper}
              refreshPerpBalance={refreshPerpBalanceOnly}
              isWaitingForNewPosition={!!pendingOrderInfo}
              pendingOrderInfo={pendingOrderInfo}
              closingPositionInfo={closingPositionInfo}
              onDismissClosingStatus={() => setClosingPositionInfo(undefined)}
              onRefreshClosingStatus={async () => {
                if (closingPositionInfo) {
                  // Manually check if position is still there
                  await fetchUserPositions();
                  await new Promise(resolve => setTimeout(resolve, 500));

                  const { store } = require('@/shared/state/store');
                  const state = store.getState();
                  const walletAddress = state.auth.address;

                  if (walletAddress) {
                    const currentPositions = state.perpsPositions.positions[walletAddress] || [];
                    const positionStillExists = currentPositions.some((p: any) =>
                      p.marketIndex === closingPositionInfo.marketIndex &&
                      p.direction === closingPositionInfo.direction &&
                      Math.abs(p.baseAssetAmount) > 0.001
                    );

                    if (!positionStillExists) {
                      // Position confirmed gone
                      setClosingPositionInfo(undefined);
                      showToast('Position closed successfully!', false, false, true);
                      setTimeout(() => hideToast(), 2000);

                      // Refresh balance
                      try {
                        await refreshPerpBalanceOnly();
                      } catch (error) {
                        console.warn('Failed to refresh perp balance:', error);
                      }
                    }
                  }
                }
              }}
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

      {/* Toast removed - now handled globally in App.tsx */}

      {/* 🎯 PnL Summary Modal - completely independent */}
      <PnLSummaryModal
        isVisible={pnlModalVisible}
        position={closedPositionData}
        onClose={() => {
          setPnlModalVisible(false);
          setClosedPositionData(null);
        }}
        formatUsd={formatUsd}
        getProfitColor={getProfitColor}
        getProfitPrefix={getProfitPrefix}
      />
    </View>
  );
};

export default PerpsScreen; 