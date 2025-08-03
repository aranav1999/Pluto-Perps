import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { SafeAreaView, View, Animated, Text, TouchableOpacity, ScrollView, RefreshControl } from 'react-native';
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
import WalletIcon from '@/assets/svgs/Wallet_icon.svg';
import GraphIcon from '@/assets/svgs/graph.svg';
import { AccountCreationDrawer } from '@/screens/Home/components/AccountCreationDrawer';
import DepositModal from '@/screens/perps/components/DepositModal/DepositModal';
import { selectHasDriftUserAccount, selectIsDriftServiceReady } from '@/shared/state/driftService/selectors';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import Icons from '@/assets/svgs';
import { styles } from './styles';
import EmptyState from './components/EmptyState';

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
  { id: 'Perps', label: 'Perps', icon: GraphIcon },
  { id: 'Wallet', label: 'Wallet', icon: WalletIcon },
];

// Tab Selector Component
const TabSelector = ({ 
  activeTab, 
  onTabChange 
}: { 
  activeTab: HistoryTab; 
  onTabChange: (tab: HistoryTab) => void; 
}) => {
  return (
    <View style={styles.tabContainer}>
      {TABS.map((tab) => (
        <TouchableOpacity
          key={tab.id}
          style={[
            styles.tab,
            activeTab === tab.id ? styles.activeTab : styles.inactiveTab
          ]}
          onPress={() => onTabChange(tab.id)}
        >
          <tab.icon style={styles.tabIcon} width={16} height={16} fill={activeTab === tab.id ? COLORS.brandPrimary : COLORS.greyMid} />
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
  const fetchPerpOrders = useCallback(async () => {
    console.log('🔍 HistoryScreen: fetchPerpOrders called', {
      walletAddress: walletAddress?.substring(0, 8),
      isDriftServiceReady,
      isDriftInitializing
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
    
    console.log('🚀 HistoryScreen: Starting perp orders fetch...');
    setPerpLoading(true);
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
      // Use the new positions API to get trade history
      const positionsData = await activeDriftService.getUserPositionsFromApi();
      console.log('📊 HistoryScreen: Received positions data:', {
        hasData: !!positionsData,
        isSuccess: positionsData?.success,
        recordsCount: positionsData?.records?.length || 0
      });

      // Parse the positions array from response
      let allPositions = [];
      if (positionsData && positionsData.success && Array.isArray(positionsData.records)) {
        allPositions = positionsData.records;
      } else if (positionsData && Array.isArray(positionsData)) {
        allPositions = positionsData;
      } else {
        allPositions = [];
      }

      console.log('✅ HistoryScreen: Successfully parsed positions:', allPositions.length);
      setPerpOrders(allPositions);
    } catch (e: any) {
      console.error('❌ HistoryScreen: Error fetching Drift perp positions:', e);
      console.error('❌ Error details:', {
        message: e.message,
        stack: e.stack,
        name: e.name
      });
      setPerpError(e.message || 'Failed to fetch perp trade history');
      setPerpOrders([]);
    } finally {
      setPerpLoading(false);
      console.log('🔄 HistoryScreen: Perp orders fetch completed');
    }
  }, [walletAddress, getActiveDriftService, isDriftServiceReady]);

  // --- Combined Data Fetching and Refreshing ---
  useEffect(() => {
    if (walletAddress) {
      autoFetchWallet();
      // Fetch perp orders when drift service is ready (same pattern as Holdings.tsx)
      if (isDriftServiceReady) {
        fetchPerpOrders();
      }
    }
  }, [walletAddress, autoFetchWallet, isDriftServiceReady, fetchPerpOrders]);

  // Fetch positions immediately when drift service becomes ready (same pattern as Holdings.tsx)
  useEffect(() => {
    console.log('🔄 HistoryScreen: Drift service state changed', {
      walletAddress: walletAddress?.substring(0, 8),
      isDriftServiceReady,
      isDriftInitializing,
      hasDriftUserAccount,
      willFetch: !!(walletAddress && isDriftServiceReady)
    });
    
    if (walletAddress && isDriftServiceReady) {
      console.log('🚀 HistoryScreen: Drift service ready - fetching perp orders immediately');
      fetchPerpOrders();
    }
  }, [isDriftServiceReady, walletAddress, fetchPerpOrders, isDriftInitializing, hasDriftUserAccount]);

  const onRefresh = useCallback(async () => {
    if (!walletAddress) return;
    setRefreshing(true);
    try {
      const promises = [refreshWalletHistory()];
      // Fetch perp orders if drift service is ready
      if (isDriftServiceReady) {
        promises.push(fetchPerpOrders() as any);
      }
      await Promise.all(promises);
    } catch (error) {
      console.error('HistoryScreen: Error refreshing transactions:', error);
    } finally {
      setTimeout(() => setRefreshing(false), 500);
    }
  }, [refreshWalletHistory, walletAddress, isDriftServiceReady, fetchPerpOrders]);

  // --- Data Conversion ---
  const walletActions = useMemo(() => {
    return convertBirdeyeTransactionsToActions(transactions);
  }, [transactions]);

  const perpActions = useMemo(() => {
    if (perpOrders.length === 0) return [];
    
    const actions = perpOrders.map((rawPosition: any) => {
      // Just pass raw data without any enrichment
      const action: Action & { drift_data?: any } = {
        id: rawPosition.txSig || rawPosition.fillRecordId || `drift_${Date.now()}`,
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
    
    // Sort actions by timestamp descending (latest first)
    const sortedActions = actions.sort((a, b) => {
      const timestampA = a.timestamp || 0;
      const timestampB = b.timestamp || 0;
      return timestampB - timestampA;
    });
    
    return sortedActions;
  }, [perpOrders]);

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
          fetchPerpOrders();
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
  const handleDeposit = useCallback(async (amount: string, token: TokenInfo): Promise<boolean> => {
    if (!walletAddress || !driftService) {
      console.error('❌ Cannot deposit: missing wallet or drift service');
      return false;
    }

    setIsProcessingDeposit(true);
    setDepositStateDescription('Processing deposit...');

    try {
      console.log('🚀 Depositing to perps account:', { amount, token: token.symbol });
      
      // Convert amount to proper format based on token decimals
      const depositAmount = parseFloat(amount);
      // Use spotMarketIndex 0 for USDC (most common case)
      const spotMarketIndex = token.symbol === 'USDC' ? 0 : 0; // Default to USDC market
      const result = await driftService.deposit(depositAmount, spotMarketIndex);
      
      if (result) {
        console.log('✅ Deposit successful');
        setDepositStateDescription('Deposit completed!');
        
        // Refresh perp data after deposit
        setTimeout(() => {
          fetchPerpOrders();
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
  const loading = activeTab === 'Wallet' ? loadingWallet : perpLoading;
  const error = activeTab === 'Wallet' ? walletError : perpError;
  
  // Show skeleton for wallet tab when loading and no data, or for perps tab during drift initialization
  const shouldShowSkeleton = loading && (activeTab === 'Wallet' ? walletActions.length === 0 : perpActions.length === 0) && !refreshing;
  const shouldShowPerpsInitializationSkeleton = activeTab === 'Perps' && isDriftInitializing && !refreshing;

  // Check if we should show empty state for each tab
  const shouldShowWalletEmptyState = !loadingWallet && walletActions.length === 0 && !refreshing;
  // Never show empty state for Perps tab when drift service is ready - let ActionsPage handle it
  const shouldShowPerpsEmptyState = false;

  return (
    <SafeAreaView style={styles.container}>
      <AppHeader
        title={t('history.title')}
        showBackButton={false}
        showWalletCircle={true}
        showDefaultRightIcons={false}
      />

      <TabSelector 
        activeTab={activeTab} 
        onTabChange={setActiveTab} 
      />

      {shouldShowSkeleton || shouldShowPerpsInitializationSkeleton ? (
        <HistorySkeleton />
      ) : activeTab === 'Wallet' && shouldShowWalletEmptyState ? (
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
          <EmptyState activeTab={activeTab} />
        </ScrollView>
      ) : activeTab === 'Perps' && shouldShowPerpsEmptyState ? (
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
          <EmptyState activeTab={activeTab} />
        </ScrollView>
      ) : (
        <ActionsPage
          walletActions={walletActions}
          perpActions={perpActions} // Always pass perp actions - let ActionsPage handle loading states
          loadingActions={activeTab === 'Perps' ? (loading || isDriftInitializing) : loading} // Show loading during initialization for perps
          fetchActionsError={error}
          walletAddress={walletAddress || undefined}
          externalRefreshing={refreshing}
          onExternalRefresh={onRefresh}
          filterTab={activeTab}
          onLoadMore={loadMore}
          hasMore={hasMore}
          loadingMore={loadingMore}
          myActions={[]}
        />
      )}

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
        onOpenTokenSelection={() => {}} // Could implement token selection if needed
        walletBalances={walletBalances}
        tokenImages={tokenImages}
        tokenPrices={tokenPrices}
      />
    </SafeAreaView>
  );
}

 