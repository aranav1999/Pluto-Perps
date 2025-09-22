import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { View, Animated, Text, TouchableOpacity, ScrollView, RefreshControl, Easing } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import BN from 'bn.js';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '@/core/shared-ui';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import ActionsPage from '@/core/profile/components/actions/ActionsPage';
import {
  useTransactionHistory,
  convertBirdeyeTransactionsToActions
} from '@/shared/state/transactionHistory';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { Action } from '@/core/profile/types';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import PerpsIcon from '@/assets/svgs/PerpsIcon';
import WalletIconNew from '@/assets/svgs/WalletIconNew';
import { AccountCreationDrawer } from '@/screens/Home/components/AccountCreationDrawer';
import DepositModal from '@/screens/perps/components/DepositModal/DepositModal';
import { selectHasDriftUserAccount, selectIsDriftServiceReady } from '@/shared/state/driftService/selectors';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import Icons from '@/assets/svgs';
import { styles } from './styles';
import EmptyState from './components/EmptyState';
import { driftAccountTransactionHistory } from '@/shared/services/driftAccountTransactionHistory';

// Animated skeleton item component
const SkeletonItem = ({ index }: { index: number }) => {
  const fadeAnim = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const animate = () => {
      Animated.sequence([
        Animated.timing(fadeAnim, {
          toValue: 0.7,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 0.3,
          duration: 1000,
          useNativeDriver: true,
        }),
      ]).start(() => animate());
    };

    // Stagger the animation start based on index
    const delay = index * 100;
    setTimeout(() => animate(), delay);
  }, [fadeAnim, index]);

  return (
    <Animated.View style={[styles.skeletonItem, { opacity: fadeAnim }]}>
      <View style={styles.skeletonIcon} />
      <View style={styles.skeletonContent}>
        <View style={styles.skeletonTitle} />
        <View style={styles.skeletonSubtitle} />
      </View>
      <View style={styles.skeletonAmount}>
        <View style={styles.skeletonAmountText} />
        <View style={styles.skeletonSymbol} />
      </View>
    </Animated.View>
  );
};

// Skeleton component for loading state
const HistorySkeleton = () => {
  const skeletonItems = Array.from({ length: 8 }, (_, index) => (
    <SkeletonItem key={index} index={index} />
  ));

  return (
    <View style={styles.skeletonContainer}>
      {skeletonItems}
    </View>
  );
};

type HistoryTab = 'Wallet' | 'Perps';

const TABS: {
  id: HistoryTab;
  label: string;
  icon: React.FC<any>;
}[] = [
    { id: 'Perps', label: 'Perps', icon: PerpsIcon },
    { id: 'Wallet', label: 'Wallet', icon: WalletIconNew },
  ];

// Tab Selector Component with animation support
const TabSelector = ({
  activeTab,
  onTabChange,
  containerWidth,
  slideAnim,
  onLayout
}: {
  activeTab: HistoryTab;
  onTabChange: (tab: HistoryTab) => void;
  containerWidth: number;
  slideAnim: Animated.Value;
  onLayout: (event: any) => void;
}) => {
  const CONTAINER_PADDING = 10; // 3px padding on each side

  // Memoize the animated style calculation
  const animatedStyle = useMemo(() => ({
    transform: [{ translateX: slideAnim }],
    width: containerWidth > 0 ? (containerWidth - CONTAINER_PADDING) / 2 : 0,
  }), [slideAnim, containerWidth]);

  return (
    <View style={[styles.tabContainer, { position: 'relative' }]} onLayout={onLayout}>
      <Animated.View style={[styles.activeTab, animatedStyle]} />
      {TABS.map((tab) => (
        <TouchableOpacity
          key={tab.id}
          style={styles.tab}
          onPress={() => {
            if (activeTab !== tab.id) {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }
            onTabChange(tab.id);
          }}
        >
          <tab.icon style={styles.tabIcon} width={20} height={20} fill={activeTab === tab.id ? COLORS.brandPrimary : COLORS.greyMid} />
          <Text style={[
            styles.tabText,
            activeTab === tab.id && styles.activeTabText
          ]}>
            {tab.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

export default function HistoryScreen() {
  const { t } = useTranslation();
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<HistoryTab>('Perps');

  // Animation setup for smooth tab transitions
  const slideAnim = useRef(new Animated.Value(0)).current;
  const walletOpacity = useRef(new Animated.Value(0)).current; // Opacity for wallet content
  const perpsOpacity = useRef(new Animated.Value(1)).current; // Opacity for perps content (starts visible)
  const walletSlide = useRef(new Animated.Value(20)).current; // Slight horizontal movement for wallet
  const perpsSlide = useRef(new Animated.Value(0)).current; // Slight horizontal movement for perps (starts in position)
  const [containerWidth, setContainerWidth] = useState(0);
  const CONTAINER_PADDING = 6; // 3px padding on each side of tabContainer

  // Gesture handling state
  const [isGestureActive, setIsGestureActive] = useState(false);
  const isTabSwitching = useRef(false);

  const walletAddress = useAppSelector((state) => state.auth.address);
  const { driftService } = useDrift();
  // Modal states
  const [showAccountCreationDrawer, setShowAccountCreationDrawer] = useState(false);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [creationStep, setCreationStep] = useState<string | undefined>(undefined);
  const [isProcessingDeposit, setIsProcessingDeposit] = useState(false);
  const [depositStateDescription, setDepositStateDescription] = useState<string | null>(null);

  // Account status selectors
  const hasDriftUserAccount = useAppSelector(selectHasDriftUserAccount);
  const isDriftServiceReadyFromState = useAppSelector(selectIsDriftServiceReady);

  // SOL balance for account creation
  const solBalance = useAppSelector((state) => {
    const solToken = state.portfolio.birdeyeData.tokens.find((token: any) => token.symbol === 'SOL');
    return solToken ? parseFloat(solToken.balance) : 0;
  });

  // Token data for deposit modal
  const portfolioTokens = useAppSelector((state) => state.portfolio.birdeyeData.tokens);
  const walletBalances = useMemo(() => {
    const balances: Record<string, { balance: string; usdValue: number }> = {};
    portfolioTokens.forEach((token: any) => {
      balances[token.symbol] = {
        balance: token.balance,
        usdValue: token.balanceInUSD
      };
    });
    return balances;
  }, [portfolioTokens]);

  const tokenImages = useMemo(() => {
    const images: Record<string, any> = {};
    portfolioTokens.forEach((token: any) => {
      if (token.logoURI) {
        images[token.symbol] = token.logoURI;
      }
    });
    return images;
  }, [portfolioTokens]);

  const tokenPrices = useMemo(() => {
    const prices: Record<string, number> = {};
    portfolioTokens.forEach((token: any) => {
      prices[token.symbol] = token.priceInUSD;
    });
    return prices;
  }, [portfolioTokens]);

  // Default selected token (USDC preferred, then SOL, then first available)
  const [selectedToken, setSelectedToken] = useState<TokenInfo>(() => {
    const usdcToken = portfolioTokens.find((token: any) => token.symbol === 'USDC');
    if (usdcToken) {
      return {
        symbol: usdcToken.symbol,
        name: usdcToken.name,
        address: usdcToken.address,
        decimals: usdcToken.decimals || 6,
        logoURI: usdcToken.logoURI || ''
      };
    }
    const solToken = portfolioTokens.find((token: any) => token.symbol === 'SOL');
    if (solToken) {
      return {
        symbol: solToken.symbol,
        name: solToken.name,
        address: solToken.address,
        decimals: solToken.decimals || 9,
        logoURI: solToken.logoURI || ''
      };
    }
    // Fallback to first token or default USDC
    const firstToken = portfolioTokens[0];
    return firstToken ? {
      symbol: firstToken.symbol,
      name: firstToken.name,
      address: firstToken.address,
      decimals: firstToken.decimals || 6,
      logoURI: firstToken.logoURI || ''
    } : {
      symbol: 'USDC',
      name: 'USD Coin',
      address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      decimals: 6,
      logoURI: ''
    };
  });

  // State for perp positions/trades
  const [perpOrders, setPerpOrders] = useState<any[]>([]);
  const [perpLoading, setPerpLoading] = useState(false);
  const [perpError, setPerpError] = useState<string | null>(null);
  
  // Pagination state for perp positions
  const [perpLoadingMore, setPerpLoadingMore] = useState(false);
  const [perpHasMore, setPerpHasMore] = useState(false);
  const [perpNextPageToken, setPerpNextPageToken] = useState<string | undefined>(undefined);

  // State for drift account transactions (deposits/withdrawals)
  const [driftTransactions, setDriftTransactions] = useState<any[]>([]);
  const [driftTransactionsLoading, setDriftTransactionsLoading] = useState(false);
  const [driftTransactionsError, setDriftTransactionsError] = useState<string | null>(null);

  // Get accountId from drift service if available
  const [accountId, setAccountId] = useState<string | undefined>(undefined);

  // --- Data Fetching for Wallet Transactions ---
  const {
    transactions,
    loading: loadingWallet,
    error: walletError,
    refreshHistory: refreshWalletHistory,
    autoFetch: autoFetchWallet,
    loadMore,
    hasMore,
    endReached,
    loadingMore,
  } = useTransactionHistory(walletAddress || undefined, accountId);

  // Get drift service using the same robust pattern as usePerpsOrders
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

  // Check drift service readiness and initialization state (same pattern as Holdings.tsx)
  const isDriftServiceReady = useAppSelector(selectIsDriftServiceReady);
  const isDriftInitializing = useAppSelector(state => state.portfolio.perpBalanceLoading);

  // Get accountId from drift service when available
  React.useEffect(() => {
    const activeDriftService = getActiveDriftService();
    if (activeDriftService && isDriftServiceReady && walletAddress) {
      try {
        const userAccountId = activeDriftService.getUser().userAccountPublicKey.toBase58();
        setAccountId(userAccountId);
      } catch (error) {
        setAccountId(undefined);
      }
    } else {
      setAccountId(undefined);
    }
  }, [getActiveDriftService, isDriftServiceReady, walletAddress]);



  // --- Data Fetching for Perp Positions/Trades ---
  const fetchPerpOrders = useCallback(async (isLoadMore: boolean = false) => {
    console.log('🔍 HistoryScreen: fetchPerpOrders called', {
      walletAddress: walletAddress?.substring(0, 8),
      isDriftServiceReady,
      isDriftInitializing,
      isLoadMore,
      hasMore: perpHasMore,
      nextPageToken: perpNextPageToken ? perpNextPageToken.substring(0, 20) + '...' : 'none'
    });

    const activeDriftService = getActiveDriftService();

    if (!walletAddress || !activeDriftService || !isDriftServiceReady) {
      console.log('⏭️ HistoryScreen: Skipping perp orders fetch - missing requirements', {
        hasWallet: !!walletAddress,
        hasService: !!activeDriftService,
        isReady: isDriftServiceReady
      });
      return;
    }

    // For load more, check if we have more data to load
    if (isLoadMore && !perpHasMore) {
      console.log('⏭️ HistoryScreen: No more perp data to load');
      return;
    }

    console.log('🚀 HistoryScreen: Starting perp orders fetch...');
    
    // Set appropriate loading state
    if (isLoadMore) {
      setPerpLoadingMore(true);
    } else {
      setPerpLoading(true);
      setPerpOrders([]); // Clear existing data for fresh fetch
      setPerpNextPageToken(undefined); // Reset pagination
    }
    
    setPerpError(null);
    
    try {
      // Check if user account exists on-chain first
      const userExists = await activeDriftService.hasUserAccount();
      console.log('🔍 HistoryScreen: User account exists:', userExists);

      if (!userExists) {
        setPerpError('Drift account not found. Please create a Drift account to view perp trade history.');
        setPerpOrders([]);
        console.log('⚠️ HistoryScreen: No drift account found');
        return;
      }
      
      // Use pagination token for load more, or undefined for initial fetch
      const pageToken = isLoadMore ? perpNextPageToken : undefined;
      console.log('📄 HistoryScreen: Using page token:', pageToken ? pageToken.substring(0, 20) + '...' : 'none');
      
      // Use the updated positions API with pagination support
      const positionsData = await activeDriftService.getUserPositionsFromApi(pageToken);
      console.log('📊 HistoryScreen: Received positions data:', {
        hasData: !!positionsData,
        isSuccess: positionsData?.success,
        recordsCount: positionsData?.records?.length || 0,
        hasNextPage: !!positionsData?.meta?.nextPage
      });

      // Parse the positions array from response
      let newPositions = [];
      if (positionsData && positionsData.success && Array.isArray(positionsData.records)) {
        newPositions = positionsData.records;
      } else if (positionsData && Array.isArray(positionsData)) {
        newPositions = positionsData;
      } else {
        newPositions = [];
      }

      console.log('✅ HistoryScreen: Successfully parsed positions:', newPositions.length);
      
      // Update positions based on load more or fresh fetch
      if (isLoadMore) {
        // Append new data to existing data
        setPerpOrders(prev => [...prev, ...newPositions]);
      } else {
        // Replace with fresh data
        setPerpOrders(newPositions);
      }
      
      // Update pagination state
      const hasNextPage = !!(positionsData?.meta?.nextPage);
      const nextPageToken = positionsData?.meta?.nextPage;
      
      setPerpHasMore(hasNextPage);
      setPerpNextPageToken(nextPageToken);
      
      console.log('📄 HistoryScreen: Updated pagination state:', {
        hasMore: hasNextPage,
        nextPageToken: nextPageToken ? nextPageToken.substring(0, 20) + '...' : 'none'
      });
      
    } catch (e: any) {
      console.error('❌ HistoryScreen: Error fetching Drift perp positions:', e);
      console.error('❌ Error details:', {
        message: e.message,
        stack: e.stack,
        name: e.name
      });
      setPerpError(e.message || 'Failed to fetch perp trade history');
      
      if (!isLoadMore) {
        setPerpOrders([]);
      }
    } finally {
      if (isLoadMore) {
        setPerpLoadingMore(false);
      } else {
        setPerpLoading(false);
      }
      console.log('🔄 HistoryScreen: Perp orders fetch completed');
    }
  }, [walletAddress, getActiveDriftService, isDriftServiceReady, perpHasMore, perpNextPageToken]);

  // Load more perp positions function
  const loadMorePerps = useCallback(async () => {
    console.log('🔍 HistoryScreen: loadMorePerps called', {
      walletAddress: walletAddress?.substring(0, 8),
      hasMore: perpHasMore,
      loadingMore: perpLoadingMore,
      loading: perpLoading
    });

    // Don't load more if there's no more data, already loading more, or initial loading
    if (!perpHasMore || perpLoadingMore || perpLoading) {
      console.log('🛑 HistoryScreen: Skipping loadMorePerps - hasMore:', perpHasMore, 'loadingMore:', perpLoadingMore, 'loading:', perpLoading);
      return;
    }

    console.log('✅ HistoryScreen: Proceeding with perp pagination request');
    await fetchPerpOrders(true); // true = isLoadMore
  }, [perpHasMore, perpLoadingMore, perpLoading, fetchPerpOrders]);

  // --- Data Fetching for Drift Account Transactions (Deposits/Withdrawals) ---
  const fetchDriftTransactions = useCallback(async () => {
    console.log('📊 HistoryScreen: fetchDriftTransactions called', {
      walletAddress: walletAddress?.substring(0, 8),
      accountId: accountId?.substring(0, 8),
      hasAccountId: !!accountId,
      isDriftServiceReady,
      isDriftInitializing
    });

    if (!walletAddress) {
      console.log('⏭️ HistoryScreen: Skipping drift transactions fetch - no wallet address');
      return;
    }

    if (!accountId) {
      console.log('⏭️ HistoryScreen: Skipping drift transactions fetch - no drift account ID yet');
      return;
    }

    console.log('🚀 HistoryScreen: Starting drift transactions fetch...');
    setDriftTransactionsLoading(true);
    setDriftTransactionsError(null);

    try {
      // Fetch drift account transactions from our API
      const result = await driftAccountTransactionHistory.fetchTransactionHistory(
        walletAddress,
        accountId, // Use the drift account ID if available
        {
          limit: 50,
          useCache: true
        }
      );

      console.log('📊 HistoryScreen: Drift transactions result:', {
        success: result.success,
        transactionsCount: result.transactions?.length || 0,
        error: result.error
      });

      if (result.success) {
        console.log('📊 HistoryScreen: Processing transactions:', {
          transactionsType: typeof result.transactions,
          transactionsIsArray: Array.isArray(result.transactions),
          transactionsLength: result.transactions?.length,
          firstTransaction: result.transactions?.[0]
        });

        // Convert to Actions format
        const transactionActions = driftAccountTransactionHistory.convertToActions(result.transactions);
        console.log('✅ HistoryScreen: Successfully converted', transactionActions.length, 'drift transactions');
        setDriftTransactions(transactionActions);
      } else {
        console.warn('⚠️ HistoryScreen: Drift transactions fetch failed:', result.error);
        setDriftTransactionsError(result.error || 'Failed to fetch deposit/withdraw history');
        setDriftTransactions([]);
      }
    } catch (error: any) {
      console.error('❌ HistoryScreen: Error fetching drift transactions:', error);
      setDriftTransactionsError(error.message || 'Failed to fetch deposit/withdraw history');
      setDriftTransactions([]);
    } finally {
      setDriftTransactionsLoading(false);
      console.log('🔄 HistoryScreen: Drift transactions fetch completed');
    }
  }, [walletAddress, accountId, isDriftServiceReady, isDriftInitializing]);

  // --- Single useEffect for All Data Fetching ---
  useEffect(() => {
    console.log('🔄 HistoryScreen: Data fetching effect triggered', {
      walletAddress: walletAddress?.substring(0, 8),
      isDriftServiceReady,
      isDriftInitializing,
      accountId: accountId?.substring(0, 8),
      hasAccountId: !!accountId
    });

    if (!walletAddress) return;

    // Always fetch wallet history when wallet address changes
    autoFetchWallet();

    // Only fetch drift data when service is ready and not initializing
    if (isDriftServiceReady && !isDriftInitializing) {
      console.log('🚀 HistoryScreen: Fetching drift data...');
      fetchPerpOrders(false); // false = initial fetch, not load more
      
      // Only fetch drift transactions if we have accountId
      if (accountId) {
        fetchDriftTransactions();
      }
    }
  }, [walletAddress, isDriftServiceReady, isDriftInitializing, accountId]);

  const onRefresh = useCallback(async () => {
    if (!walletAddress || refreshing) return;
    
    console.log('🔄 HistoryScreen: Starting refresh...');
    setRefreshing(true);
    
    try {
      // Always refresh wallet history
      await refreshWalletHistory();
      
      // Fetch perp orders and drift transactions if drift service is ready
      if (isDriftServiceReady) {
        const promises = [fetchPerpOrders(false)]; // false = fresh fetch, not load more
        
        // Only add drift transactions fetch if we have accountId
        if (accountId) {
          promises.push(fetchDriftTransactions());
        }
        
        await Promise.all(promises);
      }
      
      console.log('✅ HistoryScreen: Refresh completed successfully');
    } catch (error) {
      console.error('❌ HistoryScreen: Error refreshing transactions:', error);
    } finally {
      // Small delay to prevent rapid refresh calls
      setTimeout(() => {
        setRefreshing(false);
        console.log('🔄 HistoryScreen: Refresh state cleared');
      }, 300);
    }
  }, [refreshWalletHistory, walletAddress, isDriftServiceReady, accountId, refreshing]);

  // --- Data Conversion ---
  const walletActions = useMemo(() => {
    if (!transactions || transactions.length === 0) return [];
    return convertBirdeyeTransactionsToActions(transactions);
  }, [transactions]);

  const perpActions = useMemo(() => {
    // Combine perp positions and drift transactions
    const allActions: any[] = [];

    console.log('🔄 HistoryScreen: Building perp actions', {
      perpOrdersCount: perpOrders?.length || 0,
      driftTransactionsCount: driftTransactions?.length || 0,
      perpError: !!perpError,
      driftTransactionsError: !!driftTransactionsError
    });

    // Add perp positions (only if not in error state)
    if (!perpError && perpOrders && perpOrders.length > 0) {
      const positionActions = perpOrders.map((rawPosition: any, index: number) => {
        // Use a more stable ID generation
        const uniqueId = rawPosition.txSig || 
                        rawPosition.fillRecordId || 
                        `drift_${rawPosition.ts || Date.now()}_${index}`;
        
        const action: Action & { drift_data?: any } = {
          id: uniqueId,
          signature: rawPosition.txSig || '',
          timestamp: rawPosition.ts ? rawPosition.ts * 1000 : Date.now(),
          type: 'perp_position',
          transactionType: 'perp_position',
          description: `${rawPosition.action || 'Trade'} - ${rawPosition.symbol || 'Unknown'}`,
          source: 'Drift Protocol',
          // Store raw Drift API data directly - no enrichment
          drift_data: rawPosition,
        };

        return action;
      });
      allActions.push(...positionActions);
      console.log('✅ HistoryScreen: Added', positionActions.length, 'perp positions');
    } else if (perpError) {
      console.log('⚠️ HistoryScreen: Skipping perp positions due to error:', perpError);
    }

    // Add drift account transactions (only if not in error state)
    if (!driftTransactionsError && driftTransactions && driftTransactions.length > 0) {
      allActions.push(...driftTransactions);
      console.log('✅ HistoryScreen: Added', driftTransactions.length, 'drift transactions');
    } else if (driftTransactionsError) {
      console.log('⚠️ HistoryScreen: Skipping drift transactions due to error:', driftTransactionsError);
    }

    // Sort all actions by timestamp descending (latest first)
    const sortedActions = allActions.sort((a, b) => {
      const timestampA = a.timestamp || 0;
      const timestampB = b.timestamp || 0;
      return timestampB - timestampA;
    });

    console.log('✅ HistoryScreen: Combined', sortedActions.length, 'total perp actions');
    return sortedActions;
  }, [perpOrders, driftTransactions, perpError, driftTransactionsError]);

  // Tab animation effect
  useEffect(() => {
    if (containerWidth > 0) {
      // Calculate available width inside the container (excluding padding)
      const availableWidth = containerWidth - CONTAINER_PADDING;
      const tabWidth = availableWidth / 2;
      const targetValue = activeTab === 'Perps' ? 0 : tabWidth;

      Animated.spring(slideAnim, {
        toValue: targetValue,
        useNativeDriver: true,
        tension: 70,
        friction: 12,
      }).start();
    }
  }, [activeTab, containerWidth, slideAnim]);

  // Cross-fade animation effect
  useEffect(() => {
    if (!isGestureActive) {
      // Set tab switching flag
      isTabSwitching.current = true;

      // Fast cross-fade with subtle slide between content
      if (activeTab === 'Perps') {
        // Fade in perps, fade out wallet - perps slides to center, wallet slides right
        Animated.parallel([
          Animated.spring(perpsOpacity, {
            toValue: 1,
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(walletOpacity, {
            toValue: 0,
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(perpsSlide, {
            toValue: 0, // Perps comes to center position
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(walletSlide, {
            toValue: 20, // Wallet slides right (off-screen)
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
        ]).start(() => {
          isTabSwitching.current = false;
        });
      } else {
        // Fade in wallet, fade out perps - wallet slides to center, perps slides left
        Animated.parallel([
          Animated.spring(walletOpacity, {
            toValue: 1,
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(perpsOpacity, {
            toValue: 0,
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(walletSlide, {
            toValue: 0, // Wallet comes to center position
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(perpsSlide, {
            toValue: -20, // Perps slides left (off-screen)
            useNativeDriver: true,
            tension: 100,
            friction: 8,
          }),
        ]).start(() => {
          isTabSwitching.current = false;
        });
      }
    }
  }, [activeTab, walletOpacity, perpsOpacity, walletSlide, perpsSlide, isGestureActive]);

  // Pan gesture handler for smooth cross-fade
  const onGestureEvent = useCallback((event: any) => {
    if (isTabSwitching.current) return;

    const { translationX } = event.nativeEvent;
    const swipeThreshold = 80; // Reduced for more responsive gestures

    // Calculate progress based on swipe direction and current tab
    let progress = 0;

    if (activeTab === 'Perps') {
      // Swiping left (negative translationX) to go to wallet
      if (translationX < 0) {
        progress = Math.min(1, Math.abs(translationX) / swipeThreshold);
      }
    } else {
      // Swiping right (positive translationX) to go to perps
      if (translationX > 0) {
        progress = Math.min(1, Math.abs(translationX) / swipeThreshold);
      }
    }

    // Smooth cross-fade with subtle slide based on progress
    if (activeTab === 'Perps') {
      // Transitioning from perps to wallet (swiping left)
      perpsOpacity.setValue(1 - progress);
      walletOpacity.setValue(progress);
      perpsSlide.setValue(-progress * 15); // Perps slides left as it fades out
      walletSlide.setValue(20 - (progress * 20)); // Wallet comes in from right
    } else {
      // Transitioning from wallet to perps (swiping right)
      walletOpacity.setValue(1 - progress);
      perpsOpacity.setValue(progress);
      walletSlide.setValue(progress * 15); // Wallet slides right as it fades out
      perpsSlide.setValue(-20 + (progress * 20)); // Perps comes in from left
    }
  }, [activeTab, walletOpacity, perpsOpacity, walletSlide, perpsSlide]);

  const onHandlerStateChange = useCallback((event: any) => {
    const { state, translationX, velocityX } = event.nativeEvent;

    if (state === State.BEGAN) {
      setIsGestureActive(true);
    } else if (state === State.END || state === State.CANCELLED || state === State.FAILED) {
      setIsGestureActive(false);

      // Determine which tab to switch to based on swipe direction and velocity
      const swipeThreshold = 50; // Reduced for more responsive switching
      const velocityThreshold = 800; // Higher velocity threshold for better fast-swipe detection
      const progressThreshold = 0.25; // Reduced to 25% for quicker switching

      let shouldSwitchTab = false;
      let newTab: HistoryTab = activeTab;

      // Calculate current progress
      const swipeDistance = 80; // Same as in onGestureEvent
      const currentProgress = Math.min(1, Math.abs(translationX) / swipeDistance);

      // Left swipe (negative translationX) - go to wallet
      if (translationX < -swipeThreshold || velocityX < -velocityThreshold ||
        (activeTab === 'Perps' && translationX < 0 && currentProgress > progressThreshold)) {
        if (activeTab === 'Perps') {
          shouldSwitchTab = true;
          newTab = 'Wallet';
        }
      }
      // Right swipe (positive translationX) - go to perps
      else if (translationX > swipeThreshold || velocityX > velocityThreshold ||
        (activeTab === 'Wallet' && translationX > 0 && currentProgress > progressThreshold)) {
        if (activeTab === 'Wallet') {
          shouldSwitchTab = true;
          newTab = 'Perps';
        }
      }

      if (shouldSwitchTab) {
        // Add haptic feedback for gesture-based tab switching
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        // Switch tab - cross-fade will be handled by useEffect
        setActiveTab(newTab);
      } else {
        // Quick restore to original state with smooth spring
        if (activeTab === 'Perps') {
          // Restore to Perps tab - perps visible at center, wallet hidden right
          Animated.parallel([
            Animated.spring(perpsOpacity, {
              toValue: 1,
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
            Animated.spring(walletOpacity, {
              toValue: 0,
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
            Animated.spring(perpsSlide, {
              toValue: 0, // Perps back to center
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
            Animated.spring(walletSlide, {
              toValue: 20, // Wallet back to right (hidden)
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
          ]).start();
        } else {
          // Restore to Wallet tab - wallet visible at center, perps hidden left
          Animated.parallel([
            Animated.spring(walletOpacity, {
              toValue: 1,
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
            Animated.spring(perpsOpacity, {
              toValue: 0,
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
            Animated.spring(walletSlide, {
              toValue: 0, // Wallet back to center
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
            Animated.spring(perpsSlide, {
              toValue: -20, // Perps back to left (hidden)
              useNativeDriver: true,
              tension: 120,
              friction: 8,
            }),
          ]).start();
        }
      }
    }
  }, [activeTab, setActiveTab, walletOpacity, perpsOpacity, walletSlide, perpsSlide]);

  const panGestureHandler = useMemo(() => ({
    onGestureEvent,
    onHandlerStateChange,
  }), [onGestureEvent, onHandlerStateChange]);

  // Memoize the layout handler
  const handleLayout = useCallback((event: any) => {
    const newWidth = event.nativeEvent.layout.width;
    if (containerWidth !== newWidth) {
      setContainerWidth(newWidth);
    }
  }, [containerWidth]);

  // Account creation handlers
  const handleCreateAccount = useCallback(async (): Promise<boolean> => {
    if (!walletAddress || !driftService) {
      console.error('❌ Cannot create account: missing wallet or drift service');
      return false;
    }

    setIsCreatingAccount(true);
    setCreationStep('Creating account...');

    try {
      console.log('🚀 Creating Drift user account...');
      const result = await driftService.initializeUserAccount();

      if (result) {
        console.log('✅ Account created successfully');
        setCreationStep('Account created!');

        // Refresh perp data after account creation
        setTimeout(() => {
          fetchPerpOrders(false); // false = fresh fetch
        }, 1000);

        return true;
      } else {
        console.error('❌ Account creation failed');
        return false;
      }
    } catch (error) {
      console.error('❌ Error creating account:', error);
      return false;
    } finally {
      setIsCreatingAccount(false);
      setCreationStep(undefined);
    }
  }, [walletAddress, driftService, fetchPerpOrders]);

  // Deposit handlers
  const handleDeposit = useCallback(async (amount: string | BN, token: TokenInfo): Promise<boolean> => {
    if (!walletAddress || !driftService) {
      console.error('❌ Cannot deposit: missing wallet or drift service');
      return false;
    }

    setIsProcessingDeposit(true);
    setDepositStateDescription('Processing deposit...');

    try {
      // Convert amount to string if it's a BN
      const amountString = typeof amount === 'string' ? amount : amount.toString();
      console.log('🚀 Depositing to perps account:', { amount: amountString, token: token.symbol });

      // Convert amount to proper format based on token decimals
      const depositAmount = parseFloat(amountString);
      // Use spotMarketIndex 0 for USDC (most common case)
      const spotMarketIndex = token.symbol === 'USDC' ? 0 : 0; // Default to USDC market
      const result = await driftService.deposit(depositAmount, spotMarketIndex);

      if (result) {
        console.log('✅ Deposit successful');
        setDepositStateDescription('Deposit completed!');

        // Refresh perp data after deposit
        setTimeout(() => {
          fetchPerpOrders(false); // false = fresh fetch
        }, 1000);

        return true;
      } else {
        console.error('❌ Deposit failed');
        return false;
      }
    } catch (error) {
      console.error('❌ Error during deposit:', error);
      return false;
    } finally {
      setIsProcessingDeposit(false);
      setDepositStateDescription(null);
    }
  }, [walletAddress, driftService, fetchPerpOrders]);

  const clearDepositState = useCallback(() => {
    setDepositStateDescription(null);
    setIsProcessingDeposit(false);
  }, []);

  // Check if user has positions (indicates non-zero balance)
  const hasPositions = perpActions.length > 0;
  const shouldShowCreateAccountButton = !hasDriftUserAccount && isDriftServiceReadyFromState && !perpLoading && !isDriftInitializing;
  const shouldShowDepositButton = hasDriftUserAccount && !hasPositions && !perpLoading && isDriftServiceReadyFromState && !isDriftInitializing;

  // --- Final Render Logic ---
  // For wallet tab, use simple loading/error logic
  const walletLoading = loadingWallet;
  const walletErrorState = walletError;

  // For perps tab, handle both perp orders and drift transactions
  const perpOverallLoading = perpLoading || driftTransactionsLoading;
  const bothPerpsDataFailed = perpError && driftTransactionsError;
  const perpOverallError = bothPerpsDataFailed ? 
    `Failed to load both position history and transaction history: ${perpError}; ${driftTransactionsError}` : 
    null;

  // Use appropriate loading/error states based on active tab
  const loading = activeTab === 'Wallet' ? walletLoading : perpOverallLoading;
  const error = activeTab === 'Wallet' ? walletErrorState : perpOverallError;

  // Show skeleton for wallet tab when loading and no data, or for perps tab during drift initialization
  const shouldShowSkeleton = loading && (activeTab === 'Wallet' ? walletActions.length === 0 : perpActions.length === 0) && !refreshing;
  const shouldShowPerpsInitializationSkeleton = activeTab === 'Perps' && isDriftInitializing && !refreshing;

  // Check if we should show empty state for each tab
  const shouldShowWalletEmptyState = !loadingWallet && walletActions.length === 0 && !refreshing;
  // Never show empty state for Perps tab when drift service is ready - let ActionsPage handle it
  const shouldShowPerpsEmptyState = false;

  // Cross-fade animated styles with subtle slide
  const walletContentStyle = useMemo(() => ({
    opacity: walletOpacity,
    transform: [{ translateX: walletSlide }],
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: activeTab === 'Wallet' ? 10 : 1, // Ensure active tab is on top
    pointerEvents: (activeTab === 'Wallet' && !isGestureActive) ? 'auto' as const : 'none' as const, // Disable during gestures
  }), [walletOpacity, walletSlide, activeTab, isGestureActive]);

  const perpsContentStyle = useMemo(() => ({
    opacity: perpsOpacity,
    transform: [{ translateX: perpsSlide }],
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: activeTab === 'Perps' ? 10 : 1, // Ensure active tab is on top
    pointerEvents: (activeTab === 'Perps' && !isGestureActive) ? 'auto' as const : 'none' as const, // Disable during gestures
  }), [perpsOpacity, perpsSlide, activeTab, isGestureActive]);

  // Memoize content for each tab
  const walletContent = useMemo(() => {
    if (shouldShowSkeleton && activeTab === 'Wallet') {
      return <HistorySkeleton />;
    }

    if (shouldShowWalletEmptyState) {
      return (
        <ScrollView
          contentContainerStyle={styles.emptyStateScrollContainer}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.brandPrimary}
              colors={[COLORS.brandPrimary]}
            />
          }
        >
          <EmptyState activeTab="Wallet" />
        </ScrollView>
      );
    }

    return (
      <ActionsPage
        walletActions={walletActions}
        perpActions={[]} // Only wallet actions for wallet tab
        loadingActions={loading}
        fetchActionsError={error}
        walletAddress={walletAddress || undefined}
        externalRefreshing={refreshing}
        onExternalRefresh={onRefresh}
        filterTab="Wallet"
        onLoadMore={loadMore}
        hasMore={hasMore}
        loadingMore={loadingMore}
        myActions={[]}
      />
    );
  }, [shouldShowSkeleton, activeTab, shouldShowWalletEmptyState, refreshing, onRefresh, walletActions, loading, error, walletAddress, loadMore, hasMore, loadingMore]);

  const perpsContent = useMemo(() => {
    if (shouldShowSkeleton && activeTab === 'Perps') {
      return <HistorySkeleton />;
    }

    if (shouldShowPerpsInitializationSkeleton) {
      return <HistorySkeleton />;
    }

    // Check if the error is specifically about no drift account found
    const isNoDriftAccountError = error?.includes('Drift account not found');
    if (isNoDriftAccountError && !loading && !isDriftInitializing) {
      return (
        <ScrollView
          contentContainerStyle={styles.emptyStateScrollContainer}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.brandPrimary}
              colors={[COLORS.brandPrimary]}
            />
          }
        >
          <EmptyState activeTab="Perps" noDriftAccount={true} />
        </ScrollView>
      );
    }

    // Check if there are no trades but drift account exists
    const shouldShowNoTradesEmptyState = !loading && !isDriftInitializing && !error && perpActions.length === 0 && isDriftServiceReady && !refreshing;
    if (shouldShowNoTradesEmptyState) {
      return (
        <ScrollView
          contentContainerStyle={styles.emptyStateScrollContainer}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.brandPrimary}
              colors={[COLORS.brandPrimary]}
            />
          }
        >
          <EmptyState activeTab="Perps" noDriftAccount={false} />
        </ScrollView>
      );
    }

    return (
      <ActionsPage
        walletActions={[]} // Only perp actions for perps tab
        perpActions={perpActions}
        loadingActions={loading || isDriftInitializing}
        fetchActionsError={error}
        walletAddress={walletAddress || undefined}
        externalRefreshing={refreshing}
        onExternalRefresh={onRefresh}
        filterTab="Perps"
        onLoadMore={loadMorePerps} // Use perp-specific load more function
        hasMore={perpHasMore} // Use perp-specific hasMore state
        loadingMore={perpLoadingMore} // Use perp-specific loadingMore state
        myActions={[]}
      />
    );
  }, [shouldShowSkeleton, activeTab, shouldShowPerpsInitializationSkeleton, perpActions, loading, isDriftInitializing, error, walletAddress, refreshing, onRefresh, loadMorePerps, perpHasMore, perpLoadingMore, isDriftServiceReady]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <AppHeader
        title={t('history.title')}
        showBackButton={false}
        showWalletCircle={true}
        showDefaultRightIcons={false}
      />

      <TabSelector
        activeTab={activeTab}
        onTabChange={setActiveTab}
        containerWidth={containerWidth}
        slideAnim={slideAnim}
        onLayout={handleLayout}
      />

      {/* Cross-fade Content Container with Gesture Support */}
      <PanGestureHandler
        onGestureEvent={panGestureHandler.onGestureEvent}
        onHandlerStateChange={panGestureHandler.onHandlerStateChange}
        activeOffsetX={[-25, 25]} // Reduced threshold for more responsive gestures
        failOffsetY={[-15, 15]} // Slightly increased for better vertical scroll tolerance
        shouldCancelWhenOutside={true}
        minPointers={1}
        maxPointers={1}
        avgTouches={false}
        enabled={true}>
        <View style={{ flex: 1, position: 'relative' }}>
          {/* Wallet Tab Content - Cross-fade */}
          <Animated.View style={walletContentStyle}>
            {walletContent}
          </Animated.View>

          {/* Perps Tab Content - Cross-fade */}
          <Animated.View style={perpsContentStyle}>
            {perpsContent}
          </Animated.View>

          {/* Invisible content for height calculation - always render the visible tab's content */}
          <View
            style={{
              opacity: 0,
              pointerEvents: 'none',
              position: 'relative',
              zIndex: -1,
            }}>
            {activeTab === 'Wallet' ? walletContent : perpsContent}
          </View>
        </View>
      </PanGestureHandler>

      {/* Account Creation Drawer */}
      <AccountCreationDrawer
        visible={showAccountCreationDrawer}
        onClose={() => setShowAccountCreationDrawer(false)}
        onContinue={handleCreateAccount}
        solBalance={solBalance}
        isCreating={isCreatingAccount}
        creationStep={creationStep}
      />

      {/* Deposit Modal */}
      <DepositModal
        visible={showDepositModal}
        onClose={() => setShowDepositModal(false)}
        hasUserAccount={hasDriftUserAccount}
        onDeposit={handleDeposit}
        isProcessingDeposit={isProcessingDeposit}
        depositStateDescription={depositStateDescription}
        clearDepositState={clearDepositState}
        selectedToken={selectedToken}
        onSelectToken={setSelectedToken}
        onOpenTokenSelection={() => { }} // Could implement token selection if needed
        tokenImages={tokenImages}
        tokenPrices={tokenPrices}
      />
    </SafeAreaView>
  );
}

