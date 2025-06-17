import React, { useEffect, useState, useCallback, useRef } from 'react';
import { SafeAreaView, StyleSheet, View, Animated } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '@/core/shared-ui';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import ActionsPage from '@/core/profile/components/actions/ActionsPage';
import { useTransactionHistory } from '@/shared/state/transactionHistory';
import COLORS from '@/assets/colors';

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

export default function HistoryScreen() {
  const { t } = useTranslation();
  const [refreshing, setRefreshing] = useState(false);

  const walletAddress = useAppSelector((state) => state.auth.address);

  // Use the new transaction history system
  const {
    transactions,
    loading: loadingActions,
    error: fetchActionsError,
    refreshHistory,
    autoFetch,
  } = useTransactionHistory(walletAddress || undefined);

  // Auto-fetch when wallet address becomes available
  useEffect(() => {
    if (walletAddress) {
      autoFetch();
    }
  }, [walletAddress, autoFetch]);

  // Pull to refresh handler
  const onRefresh = useCallback(async () => {
    if (!walletAddress) return;

    console.log('HistoryScreen: Starting refresh...');
    setRefreshing(true);
    try {
      await refreshHistory();
      console.log('HistoryScreen: Refresh completed successfully');
    } catch (error) {
      console.error('HistoryScreen: Error refreshing transactions:', error);
    } finally {
      // Add a small delay to ensure the user sees the refresh indicator
      setTimeout(() => {
        console.log('HistoryScreen: Setting refreshing to false');
        setRefreshing(false);
      }, 500);
    }
  }, [refreshHistory, walletAddress]);

  // Show skeleton when initially loading and no actions yet
  const shouldShowSkeleton = loadingActions && transactions.length === 0 && !refreshing;

  return (
    <SafeAreaView style={styles.container}>
      <AppHeader
        title={t('history.title')}
        showBackButton={false}
        showWalletCircle={true}
        showDefaultRightIcons={false}
      />

      {shouldShowSkeleton ? (
        <HistorySkeleton />
      ) : (
        <ActionsPage
          myActions={[]} // Legacy prop - will be replaced by internal Birdeye data
          loadingActions={loadingActions}
          fetchActionsError={fetchActionsError}
          walletAddress={walletAddress || undefined}
          externalRefreshing={refreshing}
          onExternalRefresh={onRefresh}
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
  skeletonContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingTop: 80, // Account for transparent header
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