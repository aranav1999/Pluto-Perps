import React, { useState, useCallback, useMemo } from 'react';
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

  // Handle perp orders
  if (action.enrichedType === 'PERP_ORDER') {
    const orderDetails = (action.enrichedData as any).orderDetails;
    if (orderDetails) {
      // Use filled amount if available (for executed orders), otherwise use order amount
      const displayAmount = orderDetails.amountFilled > 0 ? orderDetails.amountFilled : orderDetails.amount;
      const formattedAmount = displayAmount.toFixed(4);
      
      // Use quote amount filled for USD value if available
      const usdValueFromFilled = orderDetails.quoteAmountFilled > 0 ? 
        `$${orderDetails.quoteAmountFilled.toFixed(2)}` : 
        (orderDetails.price ? `@ $${orderDetails.price.toFixed(2)}` : '');
      
      return {
        amount: formattedAmount,
        symbol: orderDetails.marketSymbol,
        color: action.enrichedData?.direction === 'IN' ? COLORS.successGreen : COLORS.errorRed,
        usdValue: usdValueFromFilled,
      };
    }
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

    if (action.enrichedType === 'PERP_ORDER') {
      const orderDetails = (action.enrichedData as any).orderDetails;
      const driftData = (action as any).drift_data;
      
      if (orderDetails && driftData) {
        const directionText = driftData.direction === 'long' ? 'LONG' : 'SHORT';
        return `${directionText} ${orderDetails.type} ${orderDetails.status} - ${orderDetails.marketSymbol}`;
      }
      return 'Perp Order';
    }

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
 * Get well-known token addresses for PERP markets
 */
function getTokenAddressForSymbol(symbol: string): string {
  const tokenAddresses: Record<string, string> = {
    'SOL': 'So11111111111111111111111111111111111111112',
    'BTC': '9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E', // Wrapped Bitcoin
    'ETH': '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs', // Wrapped Ethereum
    'USDC': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    'USDT': 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
    'APT': '6LNeTYMqtNm1pBFN8PfhQaoLyegAH8GD32WmHU8Hprst',
    'DOGE': 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    'AVAX': 'KgV1GvrHQmRBY8sHQQeUKwTm2r2h8t4C8qt12Cw1HVE',
    'MATIC': 'Gz7VkD4MacbEB6yC5XD3HcumEiYx2EtDYYrfikGsvopG',
    'OP': 'AHyXst4YhJ6sgs9HMWkSBbgQ5VYmhZq6EzKHrtVCKbXc',
    'ARB': '7dHbWXmci3dT8UFYWYZweBLXgycu7Y3iL6trKn1Y7ARj',
    'NEAR': '9cTqzKy8wGaJagLMJvf4qSttcJBJaMk8QWq2VzMhfWFR',
    'JTO': 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
    'WIF': 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    'JUP': 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    'PYTH': 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3',
    'TIA': 'DBTBTKf5onXdhFzhbFpEm4HdcTgT37UhfcmnUYvr22Z9',
    'BONK': 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    'W': '85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ',
    'TNSR': 'TNSRxcUxoT9xBG3de7PiJyTDYu7kskLqcpddxnEJAS6',
    'DRIFT': 'DriFtupJYLTosbwoN8koMbEYSx54aFAVLddWsbksjwg7',
  };
  
  return tokenAddresses[symbol] || '';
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
  // Handle PERP orders specially
  if (action.enrichedType === 'PERP_ORDER') {
    const orderDetails = (action.enrichedData as any)?.orderDetails;
    if (orderDetails?.marketSymbol) {
      // Extract base symbol from market symbol (e.g., 'SOL' from 'SOL-PERP')
      const baseSymbol = orderDetails.marketSymbol.replace('-PERP', '');
      const tokenAddress = getTokenAddressForSymbol(baseSymbol);
      
      return {
        tokenAddress,
        symbol: baseSymbol,
        showTokenImage: true,
        isSwap: false,
      };
    }
  }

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
  const timeAgo = action.timestamp ? getTimeAgo(Math.floor(action.timestamp / 1000)) : '';
  const { tokenAddress, symbol: tokenSymbol, showTokenImage, isSwap, inputToken, outputToken } = getTokenInfo(action);

  // Check for grouped transaction info
  const isGroupedTransaction = action.enrichedData?.isGroupedTransaction;
  const originalSwapsCount = action.enrichedData?.originalSwapsCount;
  const netIntent = action.enrichedData?.netIntent;

  // Direction prefix (not for grouped transactions)
  const direction = action.enrichedData?.direction;
  const directionPrefix = !isGroupedTransaction && direction === 'IN' ? '+ ' :
    !isGroupedTransaction && direction === 'OUT' ? '- ' : '';

  // Special handling for PERP orders
  const isPerpOrder = action.enrichedType === 'PERP_ORDER';
  const orderDetails = isPerpOrder ? (action.enrichedData as any)?.orderDetails : null;
  const driftData = isPerpOrder ? (action as any)?.drift_data : null;

  if (isPerpOrder && orderDetails && driftData) {
    // Enhanced PERP order card
    const directionText = driftData.direction?.toLowerCase() === 'long' ? 'LONG' : 'SHORT';
    const directionColor = driftData.direction?.toLowerCase() === 'long' ? COLORS.successGreen : COLORS.errorRed;
    const statusColor = orderDetails.status === 'FILLED' ? COLORS.successGreen : 
                       orderDetails.status === 'CANCELLED' ? COLORS.errorRed : COLORS.greyMid;
    
    // Calculate P&L if available
    const pnl = orderDetails.quoteAmountFilled && orderDetails.price ? 
      (orderDetails.quoteAmountFilled - (orderDetails.amountFilled * orderDetails.price)) : null;
    const pnlColor = pnl && pnl > 0 ? COLORS.successGreen : pnl && pnl < 0 ? COLORS.errorRed : COLORS.greyMid;

    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={styles.perpCard}>
        <View style={styles.perpCardHeader}>
          <View style={styles.perpCardLeft}>
            <View style={styles.perpOrderTypeContainer}>
              <Text style={[styles.perpOrderDirection, { color: directionColor }]}>
                {directionText}
              </Text>
              <Text style={styles.perpOrderType}>
                {orderDetails.type || 'Market'}
              </Text>
            </View>
            <Text style={styles.perpMarketSymbol}>
              {orderDetails.marketSymbol || 'Unknown'}
            </Text>
          </View>
          
          <View style={styles.perpCardRight}>
            <Text style={[styles.perpStatus, { color: statusColor }]}>
              {orderDetails.status || 'Unknown'}
            </Text>
            <Text style={styles.perpTimeAgo}>
              {timeAgo}
            </Text>
          </View>
        </View>

        <View style={styles.perpCardContent}>
          <View style={styles.perpCardRow}>
            <View style={styles.perpCardField}>
              <Text style={styles.perpFieldLabel}>Size</Text>
              <Text style={styles.perpFieldValue}>
                {orderDetails.amountFilled > 0 ? 
                  `${orderDetails.amountFilled.toFixed(4)} ${symbol}` : 
                  `${orderDetails.amount.toFixed(4)} ${symbol}`
                }
              </Text>
            </View>
            
            <View style={styles.perpCardField}>
              <Text style={styles.perpFieldLabel}>Price</Text>
              <Text style={styles.perpFieldValue}>
                {orderDetails.price ? `$${orderDetails.price.toFixed(2)}` : '-'}
              </Text>
            </View>
          </View>

          <View style={styles.perpCardRow}>
            <View style={styles.perpCardField}>
              <Text style={styles.perpFieldLabel}>Value</Text>
              <Text style={styles.perpFieldValue}>
                {usdValue || (orderDetails.quoteAmountFilled ? `$${orderDetails.quoteAmountFilled.toFixed(2)}` : '-')}
              </Text>
            </View>
            
            {pnl !== null && (
              <View style={styles.perpCardField}>
                <Text style={styles.perpFieldLabel}>P&L</Text>
                <Text style={[styles.perpFieldValue, { color: pnlColor }]}>
                  {pnl > 0 ? `+$${pnl.toFixed(2)}` : `$${pnl.toFixed(2)}`}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Token Image */}
        <View style={styles.perpTokenImage}>
          {showTokenImage && (
            <TokenImage
              tokenAddress={tokenAddress}
              symbol={tokenSymbol}
              size={24}
              style={styles.tokenImageSmall}
            />
          )}
        </View>
      </TouchableOpacity>
    );
  }

  // Regular transaction card (improved design)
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
            {`${directionPrefix}${amount}`}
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
  walletActions = [],
  perpActions = [],
  loadingActions,
  fetchActionsError,
  walletAddress,
  externalRefreshing = false,
  onExternalRefresh,
  filterTab,
  onLoadMore,
  hasMore,
  loadingMore,
}) => {
  const { t } = useTranslation();
  const [selectedAction, setSelectedAction] = useState<Action | null>(null);

  // Select the appropriate data based on filter
  const finalActions = filterTab === 'Perps' ? perpActions : walletActions;

  // Handle refresh
  const handleRefresh = useCallback(async () => {
    if (onExternalRefresh) {
      await onExternalRefresh();
    }
  }, [onExternalRefresh]);

  // Handle load more
  const handleLoadMore = useCallback(() => {
    if (!walletAddress || !hasMore || loadingMore || !onLoadMore) return;
    onLoadMore();
  }, [walletAddress, hasMore, loadingMore, onLoadMore]);

  // Handle scroll to bottom for infinite scroll
  const handleEndReached = useCallback(() => {
    if (filterTab === 'Wallet') {
      handleLoadMore();
    }
  }, [filterTab, handleLoadMore]);

  // Group actions by date
  const groupedActions = useMemo(() => {
    if (!finalActions || finalActions.length === 0) return [];
    return groupActionsByDate(finalActions, t);
  }, [finalActions, t]);

  const currentRefreshingState = externalRefreshing;

  // Loading state
  if (loadingActions && (!finalActions || finalActions.length === 0)) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.brandBlue} />
        <Text style={styles.emptyText}>{t('history.loading')}</Text>
      </View>
    );
  }

  // Error state
  if (fetchActionsError) {
    return (
      <View style={styles.centered}>
        <FontAwesome5 name="exclamation-circle" size={32} color={COLORS.errorRed} />
        <Text style={styles.errorText}>{fetchActionsError}</Text>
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
    if (filterTab !== 'Wallet' || !hasMore) return null;

    return (
      <View style={styles.loadMoreContainer}>
        {loadingMore ? (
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
