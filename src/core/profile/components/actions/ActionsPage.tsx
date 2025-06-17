import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  SectionList,
  RefreshControl,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import ActionDetailModal from './ActionDetailModal';
import { FontAwesome5 } from '@expo/vector-icons';
import {
  formatSolAmount,
  truncateAddress,
  getTimeAgo,
  getTransactionTypeInfo,
} from '../../utils/profileActionsUtils';
import { Action, ActionsPageProps } from '../../types/index';
import {
  useTransactionHistory,
  convertBirdeyeTransactionsToActions,
  getBirdeyeTimeAgo
} from '@/shared/state/transactionHistory';
import { preloadWalletTokenImages } from '@/shared/services/birdeyeBulkTokenService';
import TokenImage from '@/shared/components/TokenImage';
import COLORS from '@/assets/colors';
import { styles } from './actions.style';
import { format, isToday, isThisWeek, isThisMonth } from 'date-fns';

// Note: Grouping is now handled in the service layer, no need for local interfaces

/**
 * Get display amount and symbol for an action
 */
function getDisplayAmount(action: Action): {
  amount: string;
  symbol: string;
  color: string;
  usdValue?: string;
} {
  // Handle grouped transactions (new format)
  if (action.enrichedData?.isGroupedTransaction) {
    const originalSwapsCount = action.enrichedData.originalSwapsCount || 1;
    const outputSymbol = action.enrichedData.outputSymbol || 'tokens';
    return {
      amount: `${originalSwapsCount} txns`,
      symbol: outputSymbol,
      color: COLORS.brandPrimary,
    };
  }

  // Default values
  let amount = '0';
  let symbol = 'SOL';
  let color = COLORS.white;
  let usdValue: string | undefined;

  // Check enriched data first (preferred)
  if (action.enrichedData) {
    const { direction } = action.enrichedData;
    color = direction === 'IN' ? COLORS.brandPrimary :
      direction === 'OUT' ? COLORS.errorRed : COLORS.white;

    if (action.enrichedType === 'SWAP') {
      const { inputAmount, outputAmount, inputSymbol, outputSymbol } = action.enrichedData;

      // Get Birdeye data for USD value calculation
      if (action.birdeyeData) {
        const birdeyeData = action.birdeyeData;
        if (direction === 'IN') {
          amount = outputAmount ? outputAmount.toFixed(4) : birdeyeData.quote.ui_amount?.toFixed(4) || '?';
          symbol = outputSymbol || birdeyeData.quote.symbol;
          const price = birdeyeData.quote.price;
          if (price && outputAmount) {
            usdValue = `$${(outputAmount * price).toFixed(2)}`;
          }
        } else {
          amount = inputAmount ? inputAmount.toFixed(4) : Math.abs(birdeyeData.base.ui_amount || 0).toFixed(4);
          symbol = inputSymbol || birdeyeData.base.symbol;
          const price = birdeyeData.base.price;
          if (price && inputAmount) {
            usdValue = `$${(inputAmount * price).toFixed(2)}`;
          }
        }
      } else {
        if (direction === 'IN') {
          amount = outputAmount ? outputAmount.toFixed(4) : '?';
          symbol = outputSymbol || 'tokens';
        } else {
          amount = inputAmount ? inputAmount.toFixed(4) : '?';
          symbol = inputSymbol || 'tokens';
        }
      }
    } else if (action.enrichedType === 'TRANSFER' || action.enrichedType === 'TOKEN_TRANSFER') {
      const { transferType, amount: txAmount, tokenSymbol } = action.enrichedData;
      amount = txAmount ? txAmount.toFixed(4) : '?';
      symbol = transferType === 'SOL' ? 'SOL' : (tokenSymbol || 'tokens');

      // Calculate USD value if available
      if (action.birdeyeData && txAmount) {
        const price = direction === 'IN' ? action.birdeyeData.quote.price : action.birdeyeData.base.price;
        if (price) {
          usdValue = `$${(txAmount * price).toFixed(2)}`;
        }
      }
    }
  }
  // Fallback to basic transfer data
  else if (action.nativeTransfers && action.nativeTransfers.length > 0) {
    const transfer = action.nativeTransfers[0];
    amount = formatSolAmount(transfer.amount);
    symbol = 'SOL';
  } else if (action.tokenTransfers && action.tokenTransfers.length > 0) {
    const transfer = action.tokenTransfers[0];
    amount = transfer.tokenAmount.toString();
    symbol = transfer.symbol || truncateAddress(transfer.mint);
  }

  return { amount, symbol, color, usdValue };
}

/**
 * Get simplified description for an action
 */
function getActionDescription(action: Action, t: any): string {
  // Handle grouped transactions (new format)
  if (action.enrichedData?.isGroupedTransaction && action.enrichedData?.netIntent) {
    return t('history.groupedSwap', { intent: action.enrichedData.netIntent });
  }

  // Check enriched data first
  if (action.enrichedData) {
    const { direction, counterparty } = action.enrichedData;
    const truncatedCounterparty = counterparty ? truncateAddress(counterparty) : null;

    if (action.enrichedType === 'SWAP') {
      const { swapType, inputSymbol, outputSymbol } = action.enrichedData;
      if (swapType === 'TOKEN_TO_TOKEN') return t('history.swappedTokenToToken', { inputSymbol, outputSymbol });
      if (swapType === 'SOL_TO_TOKEN') return t('history.swappedSolToToken', { outputSymbol });
      if (swapType === 'TOKEN_TO_SOL') return t('history.swappedTokenToSol', { inputSymbol });
      return t('history.tokenSwap');
    }

    if (action.enrichedType === 'TRANSFER' || action.enrichedType === 'TOKEN_TRANSFER') {
      if (direction === 'IN') return truncatedCounterparty ? t('history.receivedFrom', { address: truncatedCounterparty }) : t('history.received');
      if (direction === 'OUT') return truncatedCounterparty ? t('history.sentTo', { address: truncatedCounterparty }) : t('history.sent');
    }
  }

  // Fallback to description parsing
  if (action.description) {
    const desc = action.description.toLowerCase();
    if (desc.includes('transfer')) return t('history.transfer');
    if (desc.includes('swap')) return t('history.swap');
    if (desc.includes('buy')) return t('history.buy');
    if (desc.includes('sell')) return t('history.sell');
    if (desc.includes('stake')) return t('history.stake');
  }

  return t('history.transaction');
}

/**
 * Get token address and info for display
 */
function getTokenInfo(action: Action): {
  tokenAddress: string;
  symbol: string;
  showTokenImage: boolean;
  isSwap?: boolean;
  inputToken?: { address: string; symbol: string };
  outputToken?: { address: string; symbol: string };
} {
  // Get token info from Birdeye data
  if (action.birdeyeData) {
    const direction = action.enrichedData?.direction;
    const isSwap = action.enrichedType === 'SWAP';

    if (isSwap) {
      // For swaps, return both input and output token info
      return {
        tokenAddress: action.birdeyeData.quote.address, // Primary token for fallback
        symbol: action.birdeyeData.quote.symbol,
        showTokenImage: true,
        isSwap: true,
        inputToken: {
          address: action.birdeyeData.base.address,
          symbol: action.birdeyeData.base.symbol,
        },
        outputToken: {
          address: action.birdeyeData.quote.address,
          symbol: action.birdeyeData.quote.symbol,
        },
      };
    } else {
      // For transfers, show the token being transferred
      const tokenInfo = direction === 'IN' ? action.birdeyeData.quote : action.birdeyeData.base;
      return {
        tokenAddress: tokenInfo.address,
        symbol: tokenInfo.symbol,
        showTokenImage: true,
        isSwap: false,
      };
    }
  }

  // Fallback to enriched data
  if (action.enrichedData) {
    const { outputSymbol, inputSymbol, direction } = action.enrichedData;
    const symbol = direction === 'IN' ? outputSymbol : inputSymbol;
    return {
      tokenAddress: '',
      symbol: symbol || 'SOL',
      showTokenImage: false,
      isSwap: action.enrichedType === 'SWAP',
    };
  }

  return {
    tokenAddress: '',
    symbol: 'SOL',
    showTokenImage: false,
    isSwap: false,
  };
}

/**
 * Action item component
 */
const ActionItem: React.FC<{
  action: Action;
  onPress: () => void;
}> = ({ action, onPress }) => {
  const { t } = useTranslation();
  const type = action.enrichedType || action.type || action.transactionType || 'TRANSACTION';
  const { icon, color } = getTransactionTypeInfo(type);
  const description = getActionDescription(action, t);
  const { amount, symbol, color: amountColor, usdValue } = getDisplayAmount(action);
  const timeAgo = action.timestamp ? getTimeAgo(action.timestamp) : '';
  const { tokenAddress, symbol: tokenSymbol, showTokenImage, isSwap, inputToken, outputToken } = getTokenInfo(action);

  // Check for grouped transaction info
  const isGroupedTransaction = action.enrichedData?.isGroupedTransaction;
  const originalSwapsCount = action.enrichedData?.originalSwapsCount;
  const netIntent = action.enrichedData?.netIntent;

  // Direction prefix (not for grouped transactions)
  const direction = action.enrichedData?.direction;
  const directionPrefix = !isGroupedTransaction && direction === 'IN' ? '+ ' :
    !isGroupedTransaction && direction === 'OUT' ? '- ' : '';

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={styles.card}>
      <View style={styles.cardContent}>
        {/* Token Image or Icon */}
        <View style={styles.iconContainerWrapper}>
          {showTokenImage && isSwap && inputToken && outputToken ? (
            // Dual token display for swaps
            <View style={styles.swapTokenContainer}>
              <View style={styles.inputTokenContainer}>
                <TokenImage
                  tokenAddress={inputToken.address}
                  symbol={inputToken.symbol}
                  size={32}
                  style={styles.inputTokenImage}
                />
              </View>
              <View style={styles.outputTokenContainer}>
                <TokenImage
                  tokenAddress={outputToken.address}
                  symbol={outputToken.symbol}
                  size={32}
                  style={styles.outputTokenImage}
                />
              </View>
            </View>
          ) : showTokenImage ? (
            // Single token display for transfers
            <TokenImage
              tokenAddress={tokenAddress}
              symbol={tokenSymbol}
              size={40}
              style={styles.tokenImage}
            />
          ) : (
            // Generic icon for unknown transactions
            <View style={[styles.iconContainer, { backgroundColor: `${color}15` }]}>
              <FontAwesome5 name={icon} size={16} color={color} />
            </View>
          )}

          {isGroupedTransaction && originalSwapsCount && originalSwapsCount > 1 && (
            <View style={styles.groupedIndicator}>
              <Text style={styles.groupedIndicatorText}>
                {originalSwapsCount}
              </Text>
            </View>
          )}
        </View>

        {/* Transaction Info */}
        <View style={styles.txInfo}>
          <Text style={styles.description}>{description}</Text>
          {isGroupedTransaction && netIntent && (
            <Text style={[styles.timeAgo, { color: color, fontSize: 11 }]}>
              Net: {netIntent}
            </Text>
          )}
          <Text style={styles.timeAgo}>{timeAgo}</Text>
        </View>

        {/* Amount */}
        <View style={styles.amountContainer}>
          <Text style={[styles.amount, { color: amountColor }]}>
            {directionPrefix}{amount}
          </Text>
          <Text style={styles.symbol}>{symbol}</Text>
          {usdValue && (
            <Text style={styles.usdValue}>{usdValue}</Text>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
};

/**
 * Simple passthrough - grouping is now handled in the service layer
 */
function groupSwapTransactions(actions: Action[]): Action[] {
  // Grouping is now handled in processTransactionHistory in the service layer
  // This function is kept for compatibility but just returns actions as-is
  return actions || [];
}

/**
 * Group actions by date periods
 */
function groupActionsByDate(actions: Action[], t: any) {
  const today: Action[] = [];
  const thisWeek: Action[] = [];
  const thisMonth: Action[] = [];
  const previousMonths: { [key: string]: Action[] } = {};

  const getActionDate = (action: Action): Date => {
    let timestamp: number;
    if (action.timestamp) {
      timestamp = typeof action.timestamp === 'number'
        ? (action.timestamp < 10000000000 ? action.timestamp * 1000 : action.timestamp)
        : new Date(action.timestamp).getTime();
    } else {
      timestamp = Date.now();
    }
    return new Date(timestamp);
  };

  actions.forEach(action => {
    const actionDate = getActionDate(action);

    if (isToday(actionDate)) {
      today.push(action);
    } else if (isThisWeek(actionDate)) {
      thisWeek.push(action);
    } else if (isThisMonth(actionDate)) {
      thisMonth.push(action);
    } else {
      const monthYear = format(actionDate, 'MMMM yyyy');
      if (!previousMonths[monthYear]) {
        previousMonths[monthYear] = [];
      }
      previousMonths[monthYear].push(action);
    }
  });

  // Convert to sections
  const sections = [];
  if (today.length > 0) sections.push({ title: t('history.today'), data: today });
  if (thisWeek.length > 0) sections.push({ title: t('history.thisWeek'), data: thisWeek });
  if (thisMonth.length > 0) sections.push({ title: t('history.thisMonth'), data: thisMonth });

  // Add previous months (newest first)
  const monthKeys = Object.keys(previousMonths).sort((a, b) => {
    const dateA = new Date(`${a.split(' ')[0]} 1, ${a.split(' ')[1]}`);
    const dateB = new Date(`${b.split(' ')[0]} 1, ${b.split(' ')[1]}`);
    return dateB.getTime() - dateA.getTime();
  });

  monthKeys.forEach(month => {
    if (previousMonths[month].length > 0) {
      sections.push({ title: month, data: previousMonths[month] });
    }
  });

  return sections;
}

/**
 * Main ActionsPage component
 */
const ActionsPage: React.FC<ActionsPageProps> = ({
  myActions,
  loadingActions,
  fetchActionsError,
  walletAddress,
  externalRefreshing = false,
  onExternalRefresh,
}) => {
  const { t } = useTranslation();
  const [selectedAction, setSelectedAction] = useState<Action | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Use new transaction history system
  const {
    transactions: birdeyeTransactions,
    loading: birdeyeLoading,
    loadingMore: birdeyeLoadingMore,
    error: birdeyeError,
    hasMore: birdeyeHasMore,
    refreshHistory,
    autoFetch,
    loadMore,
  } = useTransactionHistory(walletAddress);

  // Convert Birdeye transactions to Action format for UI compatibility
  const convertedActions = useMemo(() => {
    return convertBirdeyeTransactionsToActions(birdeyeTransactions);
  }, [birdeyeTransactions]);

  // Auto-fetch transaction history and preload token images when wallet address changes
  useEffect(() => {
    if (walletAddress) {
      autoFetch();

      // Preload token images for better UX
      preloadWalletTokenImages(walletAddress).catch(err => {
        console.warn('Failed to preload token images:', err);
      });
    }
  }, [walletAddress, autoFetch]);

  // Use Birdeye data if available, fallback to legacy data
  const finalActions = convertedActions.length > 0 ? convertedActions : (myActions || []);
  const finalLoading = birdeyeTransactions.length === 0 ? (birdeyeLoading || loadingActions) : birdeyeLoading;
  const finalError = birdeyeError || fetchActionsError;

  // Handle refresh
  const handleRefresh = useCallback(async () => {
    if (!walletAddress) return;

    if (onExternalRefresh) {
      await onExternalRefresh();
      return;
    }

    setIsRefreshing(true);
    try {
      await refreshHistory();
    } catch (err) {
      console.error('Error refreshing actions:', err);
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  }, [walletAddress, refreshHistory, onExternalRefresh]);

  // Handle load more
  const handleLoadMore = useCallback(() => {
    if (!walletAddress || !birdeyeHasMore || birdeyeLoadingMore) return;

    console.log('Loading more transactions...');
    loadMore();
  }, [walletAddress, birdeyeHasMore, birdeyeLoadingMore, loadMore]);

  // Handle scroll to bottom for infinite scroll
  const handleEndReached = useCallback(() => {
    handleLoadMore();
  }, [handleLoadMore]);

  // Group actions by date
  const groupedActions = useMemo(() => {
    if (!finalActions || finalActions.length === 0) return [];
    const actionsWithGroupedSwaps = groupSwapTransactions(finalActions);
    return groupActionsByDate(actionsWithGroupedSwaps, t);
  }, [finalActions, t]);

  const currentRefreshingState = externalRefreshing || isRefreshing;

  // Loading state
  if (finalLoading && (!finalActions || finalActions.length === 0)) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.brandBlue} />
        <Text style={styles.emptyText}>{t('history.loading')}</Text>
      </View>
    );
  }

  // Error state
  if (finalError) {
    return (
      <View style={styles.centered}>
        <FontAwesome5 name="exclamation-circle" size={32} color={COLORS.errorRed} />
        <Text style={styles.errorText}>{finalError}</Text>
        <TouchableOpacity
          style={[styles.retryButton, currentRefreshingState && { opacity: 0.7 }]}
          onPress={handleRefresh}
          disabled={currentRefreshingState}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
            {currentRefreshingState ? (
              <>
                <ActivityIndicator size="small" color={COLORS.white} />
                <Text style={[styles.retryButtonText, { marginLeft: 8 }]}>{t('history.retrying')}</Text>
              </>
            ) : (
              <>
                <FontAwesome5 name="redo" size={14} color={COLORS.white} />
                <Text style={[styles.retryButtonText, { marginLeft: 8 }]}>{t('history.retry')}</Text>
              </>
            )}
          </View>
        </TouchableOpacity>
      </View>
    );
  }

  // Empty state
  if (!finalActions || finalActions.length === 0) {
    return (
      <View style={styles.centered}>
        <View style={styles.emptyStateIcon}>
          <FontAwesome5 name="history" size={26} color={COLORS.white} />
        </View>
        <Text style={styles.emptyText}>{t('history.noTransactions')}</Text>
        <Text style={[styles.emptyText, {
          fontSize: 14,
          marginTop: 8,
          opacity: 0.7,
          maxWidth: '80%',
          textAlign: 'center'
        }]}>
          {t('history.noTransactionsDescription')}
        </Text>
      </View>
    );
  }

  // Footer component for load more
  const renderFooter = () => {
    if (!birdeyeHasMore) return null;

    return (
      <View style={styles.loadMoreContainer}>
        {birdeyeLoadingMore ? (
          <View style={styles.loadMoreLoading}>
            <ActivityIndicator size="small" color={COLORS.brandBlue} />
            <Text style={styles.loadMoreText}>{t('history.loadingMore')}</Text>
          </View>
        ) : (
          <TouchableOpacity style={styles.loadMoreButton} onPress={handleLoadMore}>
            <Text style={styles.loadMoreButtonText}>{t('history.loadMore')}</Text>
            <FontAwesome5 name="chevron-down" size={12} color={COLORS.brandBlue} />
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <SectionList
        sections={groupedActions}
        keyExtractor={(item, index) => item.signature || `action-${index}`}
        renderItem={({ item }) => (
          <ActionItem
            action={item}
            onPress={() => setSelectedAction(item)}
          />
        )}
        renderSectionHeader={({ section: { title } }) => (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionHeaderText}>{title}</Text>
          </View>
        )}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        stickySectionHeadersEnabled={false}
        refreshControl={
          <RefreshControl
            refreshing={currentRefreshingState}
            onRefresh={handleRefresh}
            colors={[COLORS.brandBlue]}
            tintColor={COLORS.brandBlue}
          />
        }
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.1}
        ListFooterComponent={renderFooter}
      />

      <ActionDetailModal
        visible={selectedAction !== null}
        action={selectedAction}
        onClose={() => setSelectedAction(null)}
        walletAddress={walletAddress}
      />
    </View>
  );
};

export default ActionsPage;
