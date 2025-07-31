import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { SafeAreaView, StyleSheet, View, Animated, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '@/core/shared-ui';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import ActionsPage from '@/core/profile/components/actions/ActionsPage';
import { 
  useTransactionHistory, 
  convertBirdeyeTransactionsToActions,
  convertDriftPositionToBirdeyeTransaction 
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

  // Check drift service readiness
  const isDriftServiceReady = unifiedDriftManager.isReady();

  // Get accountId from drift service when available
  React.useEffect(() => {
    const activeDriftService = getActiveDriftService();
    if (activeDriftService && isDriftServiceReady && walletAddress) {
      try {
        const userAccountId = activeDriftService.getUser().userAccountPublicKey.toBase58();
        setAccountId(userAccountId);
        console.log('🔍 Set accountId from drift service:', userAccountId);
      } catch (error) {
        console.log('⚠️ Could not get accountId from drift service:', error);
        setAccountId(undefined);
      }
    } else {
      setAccountId(undefined);
    }
  }, [getActiveDriftService, isDriftServiceReady, walletAddress]);

  // Add debugging for drift service state
  console.log('🔍 HistoryScreen render - Drift service info:', {
    walletAddress,
    accountId,
    driftServiceFromHook: !!driftService,
    isDriftServiceReady,
    unifiedDriftManagerStatus: unifiedDriftManager.getStatus(),
    activeDriftService: !!getActiveDriftService()
  });

  // --- Data Fetching for Perp Positions/Trades ---
  const fetchPerpOrders = useCallback(async () => {
    console.log('🔍 fetchPerpOrders called', { walletAddress, isDriftServiceReady });
    
    const activeDriftService = getActiveDriftService();
    
    if (!walletAddress || !activeDriftService || !isDriftServiceReady) {
      console.log('❌ Missing requirements:', { 
        walletAddress: !!walletAddress, 
        activeDriftService: !!activeDriftService,
        isDriftServiceReady 
      });
      return;
    }
    
    setPerpLoading(true);
    setPerpError(null);
    try {
      console.log('🔍 Using unified drift manager service...');
      
      // Check if user account exists on-chain first
      console.log('🔍 Checking if drift user account exists...');
      const userExists = await activeDriftService.hasUserAccount();
      console.log('🔍 User account exists:', userExists);
      
      if (!userExists) {
        console.log('⚠️ Drift user account does not exist on-chain');
        setPerpError('Drift account not found. Please create a Drift account to view perp trade history.');
        setPerpOrders([]);
        return;
      }

      console.log('🔍 Fetching perp positions using getUserPositionsFromApi...');
      
      // Get the accountId from the drift service user object
      const accountId = activeDriftService.getUser().userAccountPublicKey.toBase58();
      console.log('🔍 Using accountId from drift service:', accountId);
      
      // Use the new positions API to get trade history
      const positionsData = await activeDriftService.getUserPositionsFromApi();

      // Parse the positions array from response
      let allPositions = [];
      if (positionsData && positionsData.success && Array.isArray(positionsData.records)) {
        allPositions = positionsData.records;
      } else if (positionsData && Array.isArray(positionsData)) {
        allPositions = positionsData;
      } else {
        console.log('⚠️ No positions found in response format:', typeof positionsData);
        allPositions = [];
      }

      console.log('✅ Processing', allPositions.length, 'perp positions');
      
      if (allPositions.length > 0) {
        const convertedPositions = allPositions.map(convertDriftPositionToBirdeyeTransaction);
        console.log('✅ Converted', convertedPositions.length, 'positions');
        console.log('📊 Sample converted position:', convertedPositions[0]);
        setPerpOrders(convertedPositions);
      } else {
        console.log('⚠️ No perp positions found');
        setPerpOrders([]);
      }
    } catch (e: any) {
      console.error('❌ Error fetching Drift perp positions:', e);
      console.error('❌ Error details:', {
        message: e.message,
        stack: e.stack,
        name: e.name
      });
      setPerpError(e.message || 'Failed to fetch perp trade history');
      setPerpOrders([]);
    } finally {
      setPerpLoading(false);
    }
  }, [walletAddress, getActiveDriftService, isDriftServiceReady]);

  // --- Combined Data Fetching and Refreshing ---
  useEffect(() => {
    if (walletAddress) {
      console.log('HistoryScreen: Wallet address available. Fetching all data...');
      console.log('🔍 DriftService ready:', isDriftServiceReady);
      autoFetchWallet();
      if (isDriftServiceReady) {
        console.log('🔍 Calling fetchPerpOrders from wallet address effect...');
        fetchPerpOrders();
      } else {
        console.log('⚠️ DriftService not yet ready in wallet address effect');
      }
    }
  }, [walletAddress, autoFetchWallet, isDriftServiceReady, fetchPerpOrders]);

  useEffect(() => {
    console.log('🔍 DriftService effect triggered', { 
      walletAddress: !!walletAddress, 
      isDriftServiceReady 
    });
    if (walletAddress && isDriftServiceReady) {
      console.log('🔍 Calling fetchPerpOrders from driftService effect...');
      fetchPerpOrders();
    }
  }, [isDriftServiceReady, walletAddress, fetchPerpOrders]);

  const onRefresh = useCallback(async () => {
    if (!walletAddress) return;
    setRefreshing(true);
    try {
      const promises = [refreshWalletHistory()];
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
    const converted = convertBirdeyeTransactionsToActions(transactions);
    console.log('🔄 Wallet actions converted:', { 
      transactionsLength: transactions.length, 
      convertedLength: converted.length 
    });
    return converted;
  }, [transactions]);

  const perpActions = useMemo(() => {
    console.log('🔄 Converting perp positions to actions:', { 
      perpOrdersLength: perpOrders.length,
      samplePosition: perpOrders[0]
    });
    
    const actions = perpOrders.map((position: any) => {
      const action: Action & { drift_data?: any } = {
        id: position.tx_hash,
        signature: position.tx_hash,
        timestamp: position.timestamp || (position.block_unix_time * 1000),
        type: 'perp_order',
        transactionType: 'perp_order',
        enrichedType: position.enrichedType || 'PERP_ORDER',
        description: position.description || 'Perp Order',
        source: position.source || 'Drift Protocol',
        enrichedData: position.enrichedData,
        birdeyeData: position,
        drift_data: position.drift_data,
      };
      return action;
    });
    
    console.log('🔄 Perp actions converted:', { 
      actionsLength: actions.length,
      sampleAction: actions[0]
    });
    
    return actions;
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
  const shouldShowCreateAccountButton = !hasDriftUserAccount && isDriftServiceReadyFromState && !perpLoading;
  const shouldShowDepositButton = hasDriftUserAccount && !hasPositions && !perpLoading && isDriftServiceReadyFromState;

  // --- Final Render Logic ---
  const loading = activeTab === 'Wallet' ? loadingWallet : perpLoading;
  const error = activeTab === 'Wallet' ? walletError : perpError;
  const shouldShowSkeleton = loading && (activeTab === 'Wallet' ? walletActions.length === 0 : perpActions.length === 0) && !refreshing;

  console.log('🔍 Render state:', {
    activeTab,
    loading,
    error,
    shouldShowSkeleton,
    walletActionsLength: walletActions.length,
    perpActionsLength: perpActions.length,
    perpPositionsLength: perpOrders.length,
    perpLoading,
    perpError,
    hasDriftUserAccount,
    hasPositions,
    shouldShowCreateAccountButton,
    shouldShowDepositButton
  });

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

      {shouldShowSkeleton ? (
        <HistorySkeleton />
      ) : activeTab === 'Perps' && (shouldShowCreateAccountButton || shouldShowDepositButton) ? (
        <View style={styles.emptyStateContainer}>
          <View style={styles.emptyStateContent}>
            <GraphIcon width={64} height={64} color={'white'} style={styles.emptyStateIcon} />
            <Text style={styles.emptyStateTitle}>
              {shouldShowCreateAccountButton ? 'No Perps Account' : 'No Perps Balance'}
            </Text>
            <Text style={styles.emptyStateDescription}>
              {shouldShowCreateAccountButton 
                ? 'Create a perps account to start trading perpetuals and view your trade history.'
                : 'Deposit funds to your perps account to start trading and view your trade history.'
              }
            </Text>
            
            {shouldShowCreateAccountButton && (
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => setShowAccountCreationDrawer(true)}
                activeOpacity={0.7}
              >
                <Text style={styles.actionButtonText}>Create Perps Account</Text>
              </TouchableOpacity>
            )}
            
            {shouldShowDepositButton && (
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => setShowDepositModal(true)}
                activeOpacity={0.7}
              >
                <Text style={styles.actionButtonText}>Deposit to Perps</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : (
        <ActionsPage
          walletActions={walletActions}
          perpActions={perpActions}
          loadingActions={loading}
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  tabContainer: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 55,
    marginBottom: 15,
    gap: 3,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
  },
  activeTab: {
    backgroundColor: COLORS.lighterBackground,
  },
  inactiveTab: {
    backgroundColor: 'transparent',
  },
  tabIcon: {
    marginRight: 8,
  },
  tabText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.greyMid,
  },
  activeTabText: {
    color: COLORS.brandPrimary,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  skeletonContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingTop: 2, 
  },
  skeletonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 12,
    padding: 16,
    marginVertical: 6,
  },
  skeletonIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.greyBorderdark,
    marginRight: 14,
  },
  skeletonContent: {
    flex: 1,
    marginRight: 8,
  },
  skeletonTitle: {
    width: '70%',
    height: 16,
    backgroundColor: COLORS.greyBorderdark,
    borderRadius: 8,
    marginBottom: 8,
  },
  skeletonSubtitle: {
    width: '40%',
    height: 12,
    backgroundColor: COLORS.greyBorderdark,
    borderRadius: 6,
  },
  skeletonAmount: {
    alignItems: 'flex-end',
  },
  skeletonAmountText: {
    width: 60,
    height: 16,
    backgroundColor: COLORS.greyBorderdark,
    borderRadius: 8,
    marginBottom: 4,
  },
  skeletonSymbol: {
    width: 30,
    height: 12,
    backgroundColor: COLORS.greyBorderdark,
    borderRadius: 6,
  },
  emptyStateContainer: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 60,
  },
  emptyStateContent: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    maxHeight: 400,
  },
  emptyStateIcon: {
    marginBottom: 24,
    opacity: 0.6,
  },
  emptyStateTitle: {
    fontSize: 24,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
    marginBottom: 12,
    textAlign: 'center',
  },
  emptyStateDescription: {
    fontSize: 16,
    color: COLORS.greyMid,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 32,
    paddingHorizontal: 16,
  },
  actionButton: {
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 16,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  actionButtonText: {
    color: COLORS.background,
    fontSize: 16,
    fontWeight: TYPOGRAPHY.weights.bold,
    textAlign: 'center',
  },
}); 