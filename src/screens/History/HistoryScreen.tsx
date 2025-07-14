import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { SafeAreaView, StyleSheet, View, Animated, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '@/core/shared-ui';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import ActionsPage from '@/core/profile/components/actions/ActionsPage';
import { 
  useTransactionHistory, 
  convertBirdeyeTransactionsToActions,
  convertDriftOrderToBirdeyeTransaction 
} from '@/shared/state/transactionHistory';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { Action } from '@/core/profile/types';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import WalletIcon from '@/assets/svgs/Wallet_icon.svg';
import GraphIcon from '@/assets/svgs/graph.svg';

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
  { id: 'Wallet', label: 'Wallet', icon: WalletIcon },
  { id: 'Perps', label: 'Perps', icon: GraphIcon },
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
  const [activeTab, setActiveTab] = useState<HistoryTab>('Wallet');

  const walletAddress = useAppSelector((state) => state.auth.address);
  const { driftService } = useDrift();

  // State for perp orders
  const [perpOrders, setPerpOrders] = useState<any[]>([]);
  const [perpLoading, setPerpLoading] = useState(false);
  const [perpError, setPerpError] = useState<string | null>(null);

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
  } = useTransactionHistory(walletAddress || undefined);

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

  // Add debugging for drift service state
  console.log('🔍 HistoryScreen render - Drift service info:', {
    walletAddress,
    driftServiceFromHook: !!driftService,
    isDriftServiceReady,
    unifiedDriftManagerStatus: unifiedDriftManager.getStatus(),
    activeDriftService: !!getActiveDriftService()
  });

  // --- Data Fetching for Perp Orders ---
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
        setPerpError('Drift account not found. Please create a Drift account to view perp history.');
        setPerpOrders([]);
        return;
      }

      console.log('🔍 Fetching perp orders using getUserOrdersFromApi...');
      
      // Use the same method as usePerpsOrders
      const ordersData = await activeDriftService.getUserOrdersFromApi('perp');
      console.log('📊 Raw orders data received:', ordersData);

      // Parse the orders array from response (same logic as usePerpsOrders)
      let allOrders = [];
      if (ordersData && ordersData.success && Array.isArray(ordersData.records)) {
        allOrders = ordersData.records;
      } else if (ordersData && ordersData.orders) {
        allOrders = ordersData.orders;
      } else if (ordersData && Array.isArray(ordersData)) {
        allOrders = ordersData;
      } else {
        console.log('⚠️ No orders found in response format:', typeof ordersData);
        allOrders = [];
      }

      console.log('✅ Processing', allOrders.length, 'perp orders');
      
      if (allOrders.length > 0) {
        const convertedOrders = allOrders.map(convertDriftOrderToBirdeyeTransaction);
        console.log('✅ Converted', convertedOrders.length, 'orders');
        console.log('📊 Sample converted order:', convertedOrders[0]);
        setPerpOrders(convertedOrders);
      } else {
        console.log('⚠️ No perp orders found');
        setPerpOrders([]);
      }
    } catch (e: any) {
      console.error('❌ Error fetching Drift perp orders:', e);
      console.error('❌ Error details:', {
        message: e.message,
        stack: e.stack,
        name: e.name
      });
      setPerpError(e.message || 'Failed to fetch perp orders');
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
    console.log('🔄 Converting perp orders to actions:', { 
      perpOrdersLength: perpOrders.length,
      sampleOrder: perpOrders[0]
    });
    
    const actions = perpOrders.map((order: any) => {
      const action: Action & { drift_data?: any } = {
        id: order.tx_hash,
        signature: order.tx_hash,
        timestamp: order.timestamp || (order.block_unix_time * 1000),
        type: 'perp_order',
        transactionType: 'perp_order',
        enrichedType: order.enrichedType || 'PERP_ORDER',
        description: order.description || 'Perp Order',
        source: order.source || 'Drift Protocol',
        enrichedData: order.enrichedData,
        birdeyeData: order,
        drift_data: order.drift_data,
      };
      return action;
    });
    
    console.log('🔄 Perp actions converted:', { 
      actionsLength: actions.length,
      sampleAction: actions[0]
    });
    
    return actions;
  }, [perpOrders]);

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
    perpOrdersLength: perpOrders.length,
    perpLoading,
    perpError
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
}); 