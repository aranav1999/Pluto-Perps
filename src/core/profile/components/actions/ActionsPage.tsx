import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  SectionList,
  RefreshControl,
  Animated,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import ActionDetailModal from './ActionDetailModal';
import { FontAwesome5 } from '@expo/vector-icons';
import { Image } from 'react-native';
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
import { TOKEN_ADDRESSES, getTokenImageUrl } from '@/shared/config/tokenMaps';
import Icons from '@/assets/svgs';

/**
 * Component to render numbers with subscript notation for leading zeros
 */
const FormattedNumber: React.FC<{ value: string; style?: any }> = ({ value, style }) => {
  // Check if the value contains subscript notation anywhere in the string
  // Pattern matches: "text 0.0|3|31 more text" or "+0.0|3|31 SOL"
  const subscriptRegex = /(\d+\.\d*)\|(\d+)\|(\d+)/;
  const match = value.match(subscriptRegex);

  if (match) {
    const [fullMatch, beforeSubscript, subscriptNumber, afterSubscript] = match;
    const beforeText = value.substring(0, value.indexOf(fullMatch));
    const afterText = value.substring(value.indexOf(fullMatch) + fullMatch.length);

    return (
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <Text style={style}>
          {beforeText}
          {beforeSubscript}
        </Text>
        <Text
          style={[
            style,
            {
              fontSize: (style?.fontSize || 18) * 0.6, // Much smaller - 40% of original size
              lineHeight: (style?.fontSize || 18) * 0.6, // Tight line height
              color: style?.color || COLORS.neonGreen, // Same color
              fontWeight: style?.fontWeight || '600', // Same weight
              marginBottom: (style?.fontSize || 18) * 0.1, // Position lower relative to baseline
              includeFontPadding: false, // Remove extra padding
            },
          ]}>
          {subscriptNumber}
        </Text>
        <Text style={style}>
          {afterSubscript}
          {afterText}
        </Text>
      </View>
    );
  }

  // Regular number without subscript
  return <Text style={style}>{value}</Text>;
};

// Note: Grouping is now handled in the service layer, no need for local interfaces

// getTokenImageUrl is now imported from tokenMaps.ts

/**
 * Shimmer loading component for transaction items
 */
const ShimmerItem: React.FC = () => {
  const shimmerOpacity = React.useRef(new Animated.Value(0.3)).current;

  React.useEffect(() => {
    const animate = () => {
      Animated.sequence([
        Animated.timing(shimmerOpacity, {
          toValue: 0.7,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerOpacity, {
          toValue: 0.3,
          duration: 1000,
          useNativeDriver: true,
        }),
      ]).start(() => animate());
    };
    animate();
  }, [shimmerOpacity]);

  return (
    <Animated.View style={[styles.shimmerItem, { opacity: shimmerOpacity }]}>
      <View style={styles.shimmerHeader}>
        <View style={styles.shimmerBadge} />
        <View style={styles.shimmerTime} />
      </View>
      <View style={styles.shimmerContent}>
        <View style={styles.shimmerLeft}>
          <View style={styles.shimmerTokenIcon} />
          <View style={styles.shimmerTextContainer}>
            <View style={styles.shimmerTitle} />
            <View style={styles.shimmerSubtitle} />
          </View>
        </View>
        <View style={styles.shimmerRight}>
          <View style={styles.shimmerAmount} />
          <View style={styles.shimmerUSD} />
        </View>
      </View>
    </Animated.View>
  );
};

/**
 * Loading shimmers for pagination
 */
const LoadingShimmers: React.FC = () => {
  return (
    <View style={styles.shimmerContainer}>
      {Array.from({ length: 3 }, (_, index) => (
        <ShimmerItem key={`shimmer-${index}`} />
      ))}
    </View>
  );
};

/**
 * Format numbers with K/M notation for large numbers and 0{n} notation for small numbers
 * Uses the same logic as AnimatedPrice component for consistency
 */
function formatAmount(amount: number, decimals: number = 4): string {
  if (isNaN(amount) || amount === null || amount === undefined || amount === 0) {
    return '0';
  }

  const absAmount = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';

  // Handle large numbers (>= 1000)
  if (absAmount >= 1000000) {
    return `${sign}${(absAmount / 1000000).toFixed(1)}M`;
  }
  if (absAmount >= 1000) {
    return `${sign}${(absAmount / 1000).toFixed(1)}K`;
  }

  // For values >= 1, use standard formatting
  if (absAmount >= 1) {
    const formatted = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: decimals,
    }).format(absAmount);
    return `${sign}${formatted}`;
  }

  // For values < 1, check for leading zeros after decimal (same logic as AnimatedPrice)
  let amountStr = absAmount.toString();

  // Handle scientific notation (e.g., 1.4070140371381077e-7)
  if (amountStr.includes('e-')) {
    // Convert scientific notation to fixed decimal
    amountStr = absAmount.toFixed(20); // Use high precision to avoid rounding
  }

  const decimalIndex = amountStr.indexOf('.');

  if (decimalIndex === -1) {
    return `${sign}${amountStr}`;
  }

  const afterDecimal = amountStr.substring(decimalIndex + 1);
  let leadingZeros = 0;

  // Count leading zeros after decimal point
  for (let i = 0; i < afterDecimal.length; i++) {
    if (afterDecimal[i] === '0') {
      leadingZeros++;
    } else {
      break;
    }
  }

  // If there are 3 or more leading zeros, use subscript notation
  if (leadingZeros >= 3) {
    const significantDigits = afterDecimal.substring(leadingZeros);

    // If all digits after leading zeros are also zeros, show a different format
    if (!significantDigits || significantDigits === '' || /^0+$/.test(significantDigits)) {
      return `${sign}0.0|${leadingZeros}|1`;
    }

    // Take only first 2 significant digits as requested
    const displayDigits = significantDigits.substring(0, 2);
    return `${sign}0.0|${leadingZeros}|${displayDigits}`;
  } else {
    // Use standard formatting for values with fewer leading zeros
    if (absAmount < 0.01) {
      const formatted = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 6,
        maximumFractionDigits: 6,
      }).format(absAmount);
      return `${sign}${formatted}`;
    } else {
      const formatted = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 4,
        maximumFractionDigits: 4,
      }).format(absAmount);
      return `${sign}${formatted}`;
    }
  }
}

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

  // Handle drift account transactions (deposits/withdrawals)
  if ((action as any).drift_transaction_data) {
    const driftTxData = (action as any).drift_transaction_data;
    const isDeposit = driftTxData.transactionType === 'deposit';

    return {
      amount: formatAmount(driftTxData.amountUsdc, 2),
      symbol: 'USDC',
      color: isDeposit ? COLORS.neonGreen : COLORS.neonRed,
      usdValue: `$${formatAmount(driftTxData.amountUsdc, 2)}`,
    };
  }

  // Handle perp orders - use raw drift data
  if ((action as any).drift_data) {
    const driftData = (action as any).drift_data;
    const baseAmount = driftData.baseAssetAmountFilled ? parseFloat(driftData.baseAssetAmountFilled) : 0;
    const quoteAmount = driftData.quoteAssetAmountFilled ? parseFloat(driftData.quoteAssetAmountFilled) : 0;
    const isLong = driftData.takerOrderDirection?.toLowerCase() === 'long';

    return {
      amount: formatAmount(baseAmount),
      symbol: driftData.symbol?.replace('-PERP', '') || 'Unknown',
      color: isLong ? COLORS.neonGreen : COLORS.neonRed,
      usdValue: `$${formatAmount(quoteAmount, 2)}`,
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
      direction === 'OUT' ? COLORS.neonRed : COLORS.white;

    if (action.enrichedType === 'SWAP') {
      const { inputAmount, outputAmount, inputSymbol, outputSymbol } = action.enrichedData;

      // Get Birdeye data for USD value calculation
      if (action.birdeyeData) {
        const birdeyeData = action.birdeyeData;
        if (direction === 'IN') {
          amount = outputAmount ? formatAmount(outputAmount) : formatAmount(birdeyeData.quote.ui_amount || 0) || '?';
          symbol = outputSymbol || birdeyeData.quote.symbol;
          const price = birdeyeData.quote.price;
          if (price && outputAmount) {
            usdValue = `$${formatAmount(outputAmount * price, 2)}`;
          }
        } else {
          amount = inputAmount ? formatAmount(inputAmount) : formatAmount(Math.abs(birdeyeData.base.ui_amount || 0));
          symbol = inputSymbol || birdeyeData.base.symbol;
          const price = birdeyeData.base.price;
          if (price && inputAmount) {
            usdValue = `$${formatAmount(inputAmount * price, 2)}`;
          }
        }
      } else {
        if (direction === 'IN') {
          amount = outputAmount ? formatAmount(outputAmount) : '?';
          symbol = outputSymbol || 'tokens';
        } else {
          amount = inputAmount ? formatAmount(inputAmount) : '?';
          symbol = inputSymbol || 'tokens';
        }
      }
    } else if (action.enrichedType === 'TRANSFER' || action.enrichedType === 'TOKEN_TRANSFER') {
      const { transferType, amount: txAmount, tokenSymbol } = action.enrichedData;
      amount = txAmount ? formatAmount(txAmount) : '?';
      symbol = transferType === 'SOL' ? 'SOL' : (tokenSymbol || 'tokens');

      // Calculate USD value if available
      if (action.birdeyeData && txAmount) {
        const price = direction === 'IN' ? action.birdeyeData.quote.price : action.birdeyeData.base.price;
        if (price) {
          usdValue = `$${formatAmount(txAmount * price, 2)}`;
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

  // Handle drift account transactions (deposits/withdrawals)
  if ((action as any).drift_transaction_data) {
    const driftTxData = (action as any).drift_transaction_data;
    const isDeposit = driftTxData.transactionType === 'deposit';
    const sourceToken = driftTxData.sourceTokenSymbol;
    
    if (isDeposit) {
      return sourceToken && sourceToken !== 'USDC' 
        ? `Deposit ${sourceToken} → USDC` 
        : 'Deposit USDC';
    } else {
      return 'Withdraw USDC';
    }
  }

  // Handle perp orders first - use raw drift data
  if ((action as any).drift_data) {
    const driftData = (action as any).drift_data;
    const directionText = driftData.takerOrderDirection?.toLowerCase() === 'long' ? 'LONG' : 'SHORT';
    const symbol = driftData.symbol?.replace('-PERP', '') || 'Unknown';
    const actionType = driftData.actionExplanation || driftData.action || 'fill';
    return `${directionText} ${actionType} - ${symbol}`;
  }

  // Check enriched data for wallet transactions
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
 * Get well-known token addresses for PERP markets
 */
function getTokenAddressForSymbol(symbol: string): string {
  // Safety check for invalid input
  if (!symbol || typeof symbol !== 'string') {
    return TOKEN_ADDRESSES['SOL'];
  }

  // Clean the symbol
  const upperSymbol = symbol.trim().toUpperCase();

  // First, check for an exact match
  if (TOKEN_ADDRESSES[upperSymbol]) {
    return TOKEN_ADDRESSES[upperSymbol];
  }

  // Handle prefixed symbols like '1MBONK' -> 'BONK'
  const cleanedSymbol = upperSymbol.replace(/^(1M|1K|1000)/, '').replace(/-PERP$/, '');
  if (cleanedSymbol !== upperSymbol && TOKEN_ADDRESSES[cleanedSymbol]) {
    return TOKEN_ADDRESSES[cleanedSymbol];
  }

  // Try without numbers at the end
  const withoutNumbers = cleanedSymbol.replace(/\d+$/, '');
  if (withoutNumbers !== cleanedSymbol && TOKEN_ADDRESSES[withoutNumbers]) {
    return TOKEN_ADDRESSES[withoutNumbers];
  }

  // Default fallback to SOL instead of empty string
  return TOKEN_ADDRESSES['SOL'];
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
  // Handle drift account transactions (deposits/withdrawals)
  if ((action as any).drift_transaction_data) {
    const driftTxData = (action as any).drift_transaction_data;
    // Always show USDC for drift transactions since that's what's stored in perps account
    const tokenAddress = getTokenAddressForSymbol('USDC');

    return {
      tokenAddress,
      symbol: 'USDC',
      showTokenImage: true,
      isSwap: false,
    };
  }

  // Handle PERP orders - use raw drift data
  if ((action as any).drift_data) {
    const driftData = (action as any).drift_data;
    const baseSymbol = driftData.symbol?.replace('-PERP', '') || 'Unknown';
    const tokenAddress = getTokenAddressForSymbol(baseSymbol);

    return {
      tokenAddress,
      symbol: baseSymbol,
      showTokenImage: true,
      isSwap: false,
    };
  }

  // Get token info from Birdeye data
  if (action.birdeyeData) {
    const direction = action.enrichedData?.direction;
    const isSwap = action.enrichedType === 'SWAP';


    if (isSwap) {
      // For swaps, return both input and output token info
      // Based on our conversion logic: quote.type_swap='from' is input, base.type_swap='to' is output
      const inputToken = action.birdeyeData.quote.type_swap === 'from' ? action.birdeyeData.quote : action.birdeyeData.base;
      const outputToken = action.birdeyeData.quote.type_swap === 'from' ? action.birdeyeData.base : action.birdeyeData.quote;


      return {
        tokenAddress: outputToken.address, // Primary token for fallback (what user received)
        symbol: outputToken.symbol,
        showTokenImage: true,
        isSwap: true,
        inputToken: {
          address: inputToken.address,
          symbol: inputToken.symbol,
        },
        outputToken: {
          address: outputToken.address,
          symbol: outputToken.symbol,
        },
      };
    } else {
      // For transfers, show the token being transferred
      // Direction 'IN' means we received the token, so show the token we received
      // Direction 'OUT' means we sent the token, so show the token we sent
      // Based on our conversion logic: quote.type_swap='from' gets direction='OUT', base.type_swap='to' gets direction='IN'
      const tokenInfo = direction === 'IN' ? action.birdeyeData.base : action.birdeyeData.quote;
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
    const { outputSymbol, inputSymbol, direction, tokenSymbol } = action.enrichedData;
    const symbol = direction === 'IN' ? outputSymbol : inputSymbol;
    return {
      tokenAddress: '',
      symbol: symbol || tokenSymbol || 'SOL',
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

  // Clean the symbol for reliable image lookup
  const displaySymbol = useMemo(() => {
    return tokenSymbol.replace(/^(1M|1K|1000)/, '').replace('-PERP', '');
  }, [tokenSymbol]);

  // Check for grouped transaction info
  const isGroupedTransaction = action.enrichedData?.isGroupedTransaction;
  const originalSwapsCount = action.enrichedData?.originalSwapsCount;
  const netIntent = action.enrichedData?.netIntent;

  // Direction prefix (not for grouped transactions)
  const direction = action.enrichedData?.direction;
  const directionPrefix = !isGroupedTransaction && direction === 'IN' ? '+ ' :
    !isGroupedTransaction && direction === 'OUT' ? '- ' : '';

  // Special handling for drift account transactions (deposits/withdrawals)
  const isDriftTransaction = !!(action as any).drift_transaction_data;
  const driftTxData = isDriftTransaction ? (action as any).drift_transaction_data : null;

  if (isDriftTransaction && driftTxData) {
    // Enhanced design for deposit/withdraw transactions to match send/receive style
    const isDeposit = driftTxData.transactionType === 'deposit';
    const transactionColor = isDeposit ? COLORS.neonGreen : COLORS.neonRed;
    const amountPrefix = isDeposit ? '+' : '-';
    const amountDisplay = `${amountPrefix}$${parseFloat(driftTxData.amountUsdc).toFixed(2)}`;
    const actionBadge = isDeposit ? 'Deposit' : 'Withdraw';

    // Get appropriate icon
    const ActionIcon = isDeposit ? Icons.ReceiveArrow : Icons.SendArrow;

    // Source token info
    const sourceToken = driftTxData.sourceTokenSymbol || 'USDC';
    const hasSourceConversion = sourceToken && sourceToken !== 'USDC';

    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={styles.newWalletCard}>
        {/* Top Row: Action Badge + Time */}
        <View style={styles.newWalletCardHeader}>
          <View style={styles.newWalletActionBadge}>
            <View style={styles.newWalletActionBadgeIcon}>
              <ActionIcon width={20} height={20} color={COLORS.white} />
            </View>
            <Text style={styles.newWalletActionBadgeText}>{actionBadge}</Text>
          </View>
          <Text style={styles.newWalletTime}>{timeAgo}</Text>
        </View>

        {/* Main Content Row */}
        <View style={styles.newWalletCardContent}>
          {/* Left: Token Icon + Details */}
          <View style={styles.newWalletLeftContent}>
            {/* Token Display - Show USDC token */}
            <View style={styles.newWalletTokenContainer}>
              <TokenImage
                symbol="USDC"
                size={32}
                style={styles.newWalletTokenImage}
              />
            </View>

            {/* Transaction Info */}
            <View style={styles.newWalletConversionContainer}>
              <Text style={styles.newWalletConversion}>
                {hasSourceConversion ? `${sourceToken} → USDC` : 'USDC'}
              </Text>
              {hasSourceConversion && driftTxData.sourceAmount && (
                <Text style={styles.newWalletAmountDetails}>
                  {parseFloat(driftTxData.sourceAmount).toFixed(4)} {sourceToken}
                </Text>
              )}
            </View>
          </View>

          {/* Right: Amount */}
          <View style={styles.newWalletAmountContainer}>
            <Text style={[styles.newWalletAmount, { color: transactionColor }]}>
              {amountDisplay}
            </Text>
            <Text style={styles.newWalletUsdValue}>
              Drift Protocol
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  // Special handling for PERP orders - use raw drift data
  const isPerpOrder = !!(action as any).drift_data;
  const driftData = isPerpOrder ? (action as any).drift_data : null;

  if (isPerpOrder && driftData) {
    // New simplified PERP order card design using raw Drift data
    const directionText = driftData.takerOrderDirection?.toLowerCase() === 'long' ? 'SHORT' : 'LONG';
    const isLong = driftData.takerOrderDirection?.toLowerCase() === 'short';
    const directionColor = isLong ? COLORS.neonGreen : COLORS.neonRed;

    // Extract base symbol from market symbol (e.g., 'SOL' from 'SOL-PERP')
    const baseSymbol = driftData.symbol?.replace('-PERP', '') || 'Unknown';

    // Get token image URL
    const tokenImageUri = getTokenImageUrl(baseSymbol);

    // Get appropriate arrow icon
    const ArrowIcon = isLong ? Icons.LongArrow : Icons.ShortArrow;

    // Calculate size display using real Drift amounts
    const quoteAssetAmountFilled = driftData?.quoteAssetAmountFilled || 0;
    const baseAssetAmountFilled = driftData?.baseAssetAmountFilled || 0;
    const usdAmount = `$${parseFloat(quoteAssetAmountFilled).toFixed(2)}`;
    const solAmount = `${parseFloat(baseAssetAmountFilled).toFixed(2)}${baseSymbol}`;

    let pnlAmount = 0;

    // Calculate PnL from raw Drift data
    if (driftData?.quoteAssetAmountFilled &&
      driftData?.takerExistingQuoteEntryAmount !== undefined &&
      driftData?.userFee) {

      const quoteAmountFilled = parseFloat(driftData.quoteAssetAmountFilled);
      const existingQuoteEntry = parseFloat(driftData.takerExistingQuoteEntryAmount);
      const userFee = parseFloat(driftData.userFee);

      pnlAmount = isLong ? quoteAmountFilled - existingQuoteEntry - userFee : existingQuoteEntry - quoteAmountFilled - userFee;
    }

    const pnlColor = pnlAmount >= 0 ? COLORS.neonGreen : COLORS.neonRed;
    const pnlPrefix = pnlAmount >= 0 ? '+' : '';
    const pnlDisplay = `${pnlPrefix}$${pnlAmount.toFixed(2)}`;

    // Add calculated PnL to action for use in ActionDetailModal
    (action as any).calculatedPnL = {
      amount: pnlAmount,
      color: pnlColor,
      prefix: pnlPrefix,
      display: pnlDisplay
    };

    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={styles.newPerpCard}>
        {/* Top Row: Token Image + Direction + Symbol + Time */}
        <View style={styles.newPerpCardHeader}>
          <View style={styles.newPerpCardLeft}>
            <View style={styles.newPerpDirectionContainer}>
              {/* Token Image */}
              <View style={styles.newPerpTokenImageContainer}>
                {tokenImageUri ? (
                  <TokenImage
                    symbol={baseSymbol}
                    size={24}
                    style={styles.newPerpTokenImage}
                  />
                ) : (
                  <View style={styles.newPerpTokenImagePlaceholder}>
                    <Text style={styles.newPerpTokenImageText}>
                      {baseSymbol.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
              </View>

              {/* Direction Text */}
              <Text style={styles.newPerpDirection}>
                {baseSymbol} {directionText}
              </Text>

              {/* Arrow Icon */}
              <ArrowIcon width={16} height={16} color={directionColor} />
            </View>
          </View>
          <Text style={styles.newPerpTime}>
            {timeAgo}
          </Text>
        </View>

        {/* Bottom Row: Size + Net PnL */}
        <View style={styles.newPerpCardContent}>
          <View style={styles.newPerpSizeContainer}>
            <Text style={styles.newPerpSizeLabel}>Size</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={styles.newPerpSizeValue}>{usdAmount}</Text>
              <Text style={styles.newPerpSizeValueSmall}>({solAmount})</Text>
            </View>
          </View>
          <View style={styles.newPerpPnlContainer}>
            <Text style={styles.newPerpPnlLabel}>Net PnL</Text>
            <Text style={[styles.newPerpPnlValue, { color: pnlColor }]}>
              {pnlDisplay}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  // Get action type for badge and icon
  const getActionTypeBadge = () => {
    if (action.enrichedType === 'SWAP') return 'Swap';
    if (direction === 'OUT') return 'Sent';
    if (direction === 'IN') return 'Received';
    return 'Transaction';
  };

  const actionBadge = getActionTypeBadge();

  // Get appropriate icon for the badge
  const getBadgeIcon = () => {
    if (action.enrichedType === 'SWAP') {
      // Keep current FontAwesome icon for swaps
      return { type: 'fontawesome', name: icon };
    }
    if (direction === 'OUT') {
      // Use SendArrow for sent transactions
      return { type: 'svg', component: Icons.SendArrow };
    }
    if (direction === 'IN') {
      // Use ReceiveArrow for received transactions
      return { type: 'svg', component: Icons.ReceiveArrow };
    }
    // Fallback to FontAwesome
    return { type: 'fontawesome', name: icon };
  };

  const badgeIcon = getBadgeIcon();

  // Get main display title (token name for transfers, conversion for swaps)
  const getMainTitle = () => {
    if (action.enrichedType === 'SWAP') {
      // Handle grouped transactions - show first and last token only
      if (action.enrichedData?.isGroupedTransaction) {
        const { inputSymbol, outputSymbol } = action.enrichedData;
        if (inputSymbol && outputSymbol) {
          return `${inputSymbol} → ${outputSymbol}`;
        }
      }

      // Regular swap
      if (inputToken && outputToken) {
        return `${inputToken.symbol} → ${outputToken.symbol}`;
      }
    }
    if (action.enrichedType === 'TRANSFER' || action.enrichedType === 'TOKEN_TRANSFER') {
      // Try to get token symbol from enriched data first
      if (action.enrichedData?.tokenSymbol && action.enrichedData.tokenSymbol.trim() !== '' && action.enrichedData.tokenSymbol !== 'Unknown') {
        return action.enrichedData.tokenSymbol;
      }
      // For SOL transfers
      if (action.enrichedData?.transferType === 'SOL') {
        return 'SOL';
      }
      // Try from birdeye data
      if (action.birdeyeData) {
        const tokenInfo = direction === 'IN' ? action.birdeyeData.base : action.birdeyeData.quote;
        if (tokenInfo?.symbol && tokenInfo.symbol.trim() !== '' && tokenInfo.symbol !== 'Unknown') {
          return tokenInfo.symbol;
        }
      }
      // Fallback to tokenSymbol from getTokenInfo
      if (tokenSymbol && tokenSymbol !== 'Unknown' && tokenSymbol.trim() !== '') {
        return tokenSymbol;
      }
      // Final fallback
      return 'TOKEN';
    }
    return tokenSymbol;
  };

  const mainTitle = getMainTitle();

  // Get subtitle (recipient/sender info for transfers)
  const getSubtitle = () => {
    if (action.enrichedType === 'TRANSFER' || action.enrichedType === 'TOKEN_TRANSFER') {
      const counterparty = action.enrichedData?.counterparty;
      if (counterparty) {
        const truncatedAddress = truncateAddress(counterparty);
        if (direction === 'OUT') {
          return `To: ${truncatedAddress}`;
        } else if (direction === 'IN') {
          return `From: ${truncatedAddress}`;
        }
      }
    }
    return null;
  };

  const subtitle = getSubtitle();

  // Get amount details for swap (unit price conversion)
  const getAmountDetails = () => {
    if (action.enrichedType === 'SWAP' && action.enrichedData) {
      const { inputAmount, outputAmount, inputSymbol, outputSymbol } = action.enrichedData;

      // Handle grouped transactions - show first and last token only
      if (action.enrichedData.isGroupedTransaction && action.enrichedData.netIntent) {
        // For grouped transactions, show the net intent as amount details
        return action.enrichedData.netIntent;
      }

      if (inputAmount && outputAmount && inputSymbol && outputSymbol && inputAmount > 0) {
        // Calculate unit price conversion (1 input token = X output tokens)
        const unitPrice = outputAmount / inputAmount;
        return `1 ${inputSymbol} ≈ ${formatAmount(unitPrice)} ${outputSymbol}`;
      }
    }
    if (action.enrichedData && action.enrichedData.amount) {
      return `${formatAmount(action.enrichedData.amount)} ${tokenSymbol}`;
    }
    return null;
  };

  const amountDetails = getAmountDetails();

  // Get swap amounts for display (both input and output)
  const getSwapAmounts = () => {
    if (action.enrichedType === 'SWAP' && action.enrichedData) {
      const { inputAmount, outputAmount, inputSymbol, outputSymbol } = action.enrichedData;

      // Handle grouped transactions - show net result
      if (action.enrichedData.isGroupedTransaction) {
        // For grouped transactions, we still want to show the final gained amount
        if (outputAmount && outputSymbol) {
          return {
            gainedAmount: `+${formatAmount(outputAmount, 2)} ${outputSymbol}`,
            spentAmount: inputAmount && inputSymbol ? `-${formatAmount(inputAmount, 2)} ${inputSymbol}` : null,
            gainedColor: COLORS.neonGreen,
            spentColor: COLORS.greyMid
          };
        }
      }

      if (inputAmount && outputAmount && inputSymbol && outputSymbol) {
        return {
          gainedAmount: `+${formatAmount(outputAmount, 2)} ${outputSymbol}`,
          spentAmount: `-${formatAmount(inputAmount, 2)} ${inputSymbol}`,
          gainedColor: COLORS.neonGreen,
          spentColor: COLORS.greyMid
        };
      }
    }
    return null;
  };

  const swapAmounts = getSwapAmounts();

  // Regular transaction card (new design matching the image)
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={styles.newWalletCard}>
      {/* Top Row: Action Badge + Time */}
      <View style={styles.newWalletCardHeader}>
        <View style={styles.newWalletActionBadge}>
          <View style={styles.newWalletActionBadgeIcon}>
            {badgeIcon.type === 'svg' && badgeIcon.component ? (
              <badgeIcon.component width={20} height={20} color={COLORS.white} />
            ) : (
              <FontAwesome5 name={badgeIcon.name} size={10} color={COLORS.white} />
            )}
          </View>
          <Text style={styles.newWalletActionBadgeText}>{actionBadge}</Text>
        </View>
        <Text style={styles.newWalletTime}>{timeAgo}</Text>
      </View>

      {/* Main Content Row */}
      <View style={styles.newWalletCardContent}>
        {/* Left: Token Icons + Conversion */}
        <View style={styles.newWalletLeftContent}>
          {/* Token Display */}
          <View style={styles.newWalletTokenContainer}>
            {isSwap && inputToken && outputToken ? (
              // Dual token display for swaps
              <View style={styles.newWalletSwapTokens}>
                <View style={styles.newWalletInputToken}>
                  <TokenImage
                    tokenAddress={inputToken.address}
                    symbol={inputToken.symbol}
                    size={28}
                    style={styles.newWalletTokenImage}
                  />
                </View>
                <View style={styles.newWalletOutputToken}>
                  <TokenImage
                    tokenAddress={outputToken.address}
                    symbol={outputToken.symbol}
                    size={28}
                    style={styles.newWalletTokenImage}
                  />
                </View>
              </View>
            ) : (
              // Single token for transfers
              <TokenImage
                tokenAddress={tokenAddress}
                symbol={displaySymbol}
                size={32}
                style={styles.newWalletTokenImage}
              />
            )}
          </View>

          {/* Token Info */}
          <View style={styles.newWalletConversionContainer}>
            <Text style={styles.newWalletConversion}>{mainTitle}</Text>
            {subtitle && (
              <Text style={styles.newWalletAmountDetails}>{subtitle}</Text>
            )}
            {amountDetails && !subtitle && (
              <FormattedNumber value={amountDetails} style={styles.newWalletAmountDetails} />
            )}
          </View>
        </View>

        {/* Right: Amount */}
        <View style={styles.newWalletAmountContainer}>
          {swapAmounts ? (
            // For swaps: show both gained and spent amounts
            <>
              <FormattedNumber
                value={swapAmounts.gainedAmount}
                style={[styles.newWalletAmount, { color: swapAmounts.gainedColor }]}
              />
              {swapAmounts.spentAmount && (
                <FormattedNumber
                  value={swapAmounts.spentAmount}
                  style={styles.newWalletSwapSpentAmount}
                />
              )}
            </>
          ) : (
            // For transfers: show single amount with direction
            <>
              <FormattedNumber
                value={`${directionPrefix}${amount} ${symbol}`}
                style={[styles.newWalletAmount, { color: amountColor }]}
              />
              {usdValue && (
                <FormattedNumber value={usdValue} style={styles.newWalletUsdValue} />
              )}
            </>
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
  
  // Simple state tracking without force updates
  React.useEffect(() => {
    console.log(`🔄 ActionsPage: hasMore changed to ${hasMore} for ${filterTab} tab, actions count: ${finalActions?.length || 0}`);
  }, [hasMore, filterTab, finalActions?.length]);

  // Handle refresh
  const handleRefresh = useCallback(async () => {
    if (onExternalRefresh) {
      await onExternalRefresh();
    }
  }, [onExternalRefresh]);

  // Handle load more
  const handleLoadMore = useCallback(() => {
    if (!walletAddress || !hasMore || loadingMore || !onLoadMore) {
      console.log('ActionsPage: Skipping load more', { 
        hasWallet: !!walletAddress, 
        hasMore, 
        loadingMore, 
        hasOnLoadMore: !!onLoadMore 
      });
      return;
    }
    console.log('ActionsPage: Loading more transactions...');
    onLoadMore();
  }, [walletAddress, hasMore, loadingMore, onLoadMore]);

  // Pagination tracking with circuit breaker
  const lastLoadMoreRef = React.useRef(0);
  const consecutiveEmptyLoadsRef = React.useRef(0);
  const lastActionsCountRef = React.useRef(0);
  
  // Handle scroll to bottom for infinite scroll
  const handleEndReached = useCallback(() => {
    const currentActionsCount = finalActions?.length || 0;
    const now = Date.now();
    
    console.log('ActionsPage: End reached', { 
      filterTab, 
      hasMore, 
      loadingMore,
      currentActionsCount,
      timeSinceLastLoad: now - lastLoadMoreRef.current,
      consecutiveEmptyLoads: consecutiveEmptyLoadsRef.current
    });
    
    // Prevent rapid consecutive calls (debounce)
    if (now - lastLoadMoreRef.current < 1000) {
      console.log('🚫 ActionsPage: Debouncing - too soon since last load');
      return;
    }
    
    // Circuit breaker: if we got no new data in last attempt, increment counter
    if (lastActionsCountRef.current === currentActionsCount && lastActionsCountRef.current > 0) {
      consecutiveEmptyLoadsRef.current++;
      console.log(`⚠️ ActionsPage: No new data in last load (${consecutiveEmptyLoadsRef.current}/3)`);
    } else {
      consecutiveEmptyLoadsRef.current = 0; // Reset on successful load
      lastActionsCountRef.current = currentActionsCount;
    }
    
    // Stop pagination if we've had 3 consecutive empty loads
    if (consecutiveEmptyLoadsRef.current >= 3) {
      console.log('🛑 ActionsPage: Too many empty loads, stopping pagination');
      return;
    }
    
    // Only load more for wallet tab with valid conditions
    if (filterTab === 'Wallet' && hasMore && !loadingMore && currentActionsCount > 0) {
      console.log('ActionsPage: Triggering infinite scroll load more');
      lastLoadMoreRef.current = now;
      handleLoadMore();
    } else {
      console.log('🚫 ActionsPage: Skipping load more', {
        isWalletTab: filterTab === 'Wallet',
        hasMore,
        loadingMore,
        hasActions: currentActionsCount > 0
      });
    }
  }, [filterTab, handleLoadMore, hasMore, loadingMore, finalActions]);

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
        <FontAwesome5
          name="exclamation-circle"
          size={32}
          color={COLORS.neonRed}
        />
        <Text style={styles.errorText}>{fetchActionsError}</Text>
        <TouchableOpacity
          style={[styles.retryButton, currentRefreshingState && { opacity: 0.7 }]}
          onPress={handleRefresh}
          disabled={currentRefreshingState}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            {currentRefreshingState ? (
              <>
                <ActivityIndicator size="small" color={COLORS.white} />
                <Text style={[styles.retryButtonText, { marginLeft: 8 }]}>
                  {t('history.retrying')}
                </Text>
              </>
            ) : (
              <>
                <FontAwesome5 name="redo" size={14} color={COLORS.white} />
                <Text style={[styles.retryButtonText, { marginLeft: 8 }]}>
                  {t('history.retry')}
                </Text>
              </>
            )}
          </View>
        </TouchableOpacity>
      </View>
    );
  }

  // Empty state - only show for Wallet tab, not for Perps tab
  if (!finalActions || finalActions.length === 0) {
    if (filterTab === 'Perps') {
      // For Perps tab, show empty SectionList instead of empty state
      return (
        <View style={styles.container}>
          <SectionList
            sections={[]}
            keyExtractor={() => 'empty'}
            renderItem={() => null}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={currentRefreshingState}
                onRefresh={handleRefresh}
                colors={[COLORS.brandBlue]}
                tintColor={COLORS.brandBlue}
              />
            }
          />
        </View>
      );
    }

    // Show empty state only for Wallet tab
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

  // Footer component for load more with shimmers
  const renderFooter = () => {
    // Only show footer for Wallet tab
    if (filterTab !== 'Wallet') return null;

    // Show shimmers only when actively loading more AND we have existing data
    const shouldShowShimmers = loadingMore && finalActions && finalActions.length > 0;
    
    if (shouldShowShimmers) {
      return <LoadingShimmers />;
    }

    // Show minimal spacer when we have more data but not currently loading
    if (hasMore && !loadingMore && finalActions && finalActions.length > 0) {
      return <View style={{ height: 50 }} />;
    }

    // No footer for other states
    return null;
  };

  return (
    <View style={styles.container}>
      <SectionList
        sections={groupedActions}
        keyExtractor={(item, index) => {
          // Create a more unique key that includes timestamp and index to avoid duplicates
          const baseKey = item.signature || (item as any).tx_hash || item.id || `action-${index}`;
          const timestamp = item.timestamp || (item as any).block_unix_time || Date.now();
          return `${baseKey}-${timestamp}-${index}`;
        }}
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
        onEndReachedThreshold={0.3}
        ListFooterComponent={renderFooter}
        removeClippedSubviews={false}
        maxToRenderPerBatch={15}
        updateCellsBatchingPeriod={100}
        initialNumToRender={20}
        windowSize={21}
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
