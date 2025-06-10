import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
  Platform,
  SectionList,
  RefreshControl,
} from 'react-native';
import ActionDetailModal from './ActionDetailModal';
import { FontAwesome5 } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  formatSolAmount,
  formatTokenAmount,
  truncateAddress,
  getTimeAgo,
  extractAmountFromDescription,
  getTransactionTypeInfo,
} from '../../utils/profileActionsUtils';
import { Action, ActionsPageProps } from '../../types/index';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { fetchWalletActionsWithCache } from '@/shared/state/profile/reducer';
import COLORS from '@/assets/colors';
import { styles } from './actions.style';
import { format, isToday, isThisWeek, isThisMonth, isAfter, startOfMonth, endOfMonth } from 'date-fns';


interface RawTokenAmount {
  tokenAmount: string;
  decimals: number;
}

interface TokenTransfer {
  fromUserAccount: string;
  toUserAccount: string;
  fromTokenAccount: string;
  toTokenAccount: string;
  tokenAmount: number;
  mint: string;
  tokenName?: string;
  symbol?: string;
}

interface NativeTransfer {
  fromUserAccount: string;
  toUserAccount: string;
  amount: number;
}

interface TokenDetail {
  userAccount: string;
  tokenAccount: string;
  mint: string;
  rawTokenAmount: RawTokenAmount;
}

interface SwapEvent {
  tokenInputs?: TokenDetail[];
  tokenOutputs?: TokenDetail[];
  tokenFees?: TokenDetail[];
  nativeInput?: { account: string; amount: string | number };
  nativeOutput?: { account: string; amount: string | number };
  nativeFees?: Array<{ account: string; amount: string | number }>;
  innerSwaps?: any[];
}

interface TransactionEvents {
  nft?: any;
  swap?: SwapEvent;
  compressed?: any;
  distributeCompressionRewards?: { amount: number };
  setAuthority?: any;
}

// Extend the Action interface to include blockTime and timeAgo properties
interface ExtendedAction extends Action {
  blockTime?: number;
  timeAgo?: string;
}

interface GroupedSwapAction extends Action {
  isGroupedSwap: boolean;
  groupedTransactions: Action[];
  netInputAmount?: number;
  netOutputAmount?: number;
  netInputSymbol?: string;
  netOutputSymbol?: string;
}

/**
 * Parse transaction details to get direction and amount
 */
function getTransactionDetails(
  action: Action,
  walletAddress?: string,
): {
  direction: 'in' | 'out' | 'neutral';
  amount: number;
  symbol: string;
  counterparty?: string;
  rawData?: any;
} {
  if (!walletAddress) {
    return { direction: 'neutral', amount: 0, symbol: 'SOL' };
  }

  // First try to extract from description
  const descriptionAmount = extractAmountFromDescription(action.description);

  // For native transfers (SOL)
  if (action.nativeTransfers && action.nativeTransfers.length > 0) {
    const transfer = action.nativeTransfers[0];

    // Debug the native transfer amount
    console.log('Native transfer amount:', transfer.amount, 'lamports');

    if (transfer.fromUserAccount === walletAddress) {
      return {
        direction: 'out',
        amount: transfer.amount,
        symbol: 'SOL',
        counterparty: truncateAddress(transfer.toUserAccount),
        rawData: transfer,
      };
    }

    if (transfer.toUserAccount === walletAddress) {
      return {
        direction: 'in',
        amount: transfer.amount,
        symbol: 'SOL',
        counterparty: truncateAddress(transfer.fromUserAccount),
        rawData: transfer,
      };
    }

    // If this wallet is not directly involved but we have a description amount
    if (descriptionAmount && descriptionAmount.symbol.toUpperCase() === 'SOL') {
      return {
        direction: transfer.fromUserAccount === action.feePayer ? 'out' : 'in',
        amount: descriptionAmount.amount * 1_000_000_000, // Convert to lamports
        symbol: 'SOL',
        counterparty: truncateAddress(
          transfer.fromUserAccount === action.feePayer
            ? transfer.toUserAccount
            : transfer.fromUserAccount,
        ),
        rawData: transfer,
      };
    }

    // For any wallet, just show the transfer - make sure we use the amount directly
    return {
      direction: 'neutral',
      amount: transfer.amount,
      symbol: 'SOL',
      counterparty: `${truncateAddress(
        transfer.fromUserAccount,
      )} → ${truncateAddress(transfer.toUserAccount)}`,
      rawData: transfer,
    };
  }

  // For token transfers
  if (action.tokenTransfers && action.tokenTransfers.length > 0) {
    const transfer = action.tokenTransfers[0];
    const symbol = transfer.symbol || truncateAddress(transfer.mint);

    if (transfer.fromUserAccount === walletAddress) {
      return {
        direction: 'out',
        amount: transfer.tokenAmount,
        symbol,
        counterparty: truncateAddress(transfer.toUserAccount),
        rawData: transfer,
      };
    }

    if (transfer.toUserAccount === walletAddress) {
      return {
        direction: 'in',
        amount: transfer.tokenAmount,
        symbol,
        counterparty: truncateAddress(transfer.fromUserAccount),
        rawData: transfer,
      };
    }

    // For any wallet, just show the transfer
    return {
      direction: 'neutral',
      amount: transfer.tokenAmount,
      symbol,
      counterparty: `${truncateAddress(
        transfer.fromUserAccount,
      )} → ${truncateAddress(transfer.toUserAccount)}`,
      rawData: transfer,
    };
  }

  // Check account data changes for balance changes
  if (action.accountData && action.accountData.length > 0) {
    const walletData = action.accountData.find(
      data => data.account === walletAddress,
    );
    if (walletData) {
      if (walletData.nativeBalanceChange && walletData.nativeBalanceChange > 0) {
        return {
          direction: 'in',
          amount: walletData.nativeBalanceChange,
          symbol: 'SOL',
          rawData: walletData,
        };
      }

      if (walletData.nativeBalanceChange && walletData.nativeBalanceChange < 0) {
        // Exclude fee payments as direction indicator
        if (
          action.fee !== undefined &&
          walletData.nativeBalanceChange === -action.fee
        ) {
          return { direction: 'neutral', amount: 0, symbol: 'SOL' };
        }

        return {
          direction: 'out',
          amount: Math.abs(walletData.nativeBalanceChange),
          symbol: 'SOL',
          rawData: walletData,
        };
      }
    }

    // If this wallet isn't in accountData but we have a description amount
    if (descriptionAmount && descriptionAmount.symbol.toUpperCase() === 'SOL') {
      const isOutgoing = action.feePayer === walletAddress;

      return {
        direction: isOutgoing ? 'out' : 'in',
        amount: descriptionAmount.amount * 1_000_000_000, // Convert to lamports
        symbol: 'SOL',
      };
    }
  }

  // For swap events
  if (action.events?.swap) {
    const swap = action.events.swap;

    // Check for SOL involved in swap
    if (swap.nativeInput && swap.nativeInput.account === walletAddress) {
      const amount =
        typeof swap.nativeInput.amount === 'string'
          ? parseInt(swap.nativeInput.amount, 10)
          : swap.nativeInput.amount;

      const outputSymbol =
        swap.tokenOutputs && swap.tokenOutputs.length > 0
          ? swap.tokenOutputs[0].rawTokenAmount.tokenAmount
            ? `${formatTokenAmount(
              parseFloat(swap.tokenOutputs[0].rawTokenAmount.tokenAmount),
              parseInt(
                String(swap.tokenOutputs[0].rawTokenAmount.decimals),
                10,
              ),
            )} ${truncateAddress(swap.tokenOutputs[0].mint)}`
            : truncateAddress(swap.tokenOutputs[0].mint)
          : 'tokens';

      return {
        direction: 'out',
        amount,
        symbol: 'SOL',
        counterparty: outputSymbol,
        rawData: swap,
      };
    }

    if (swap.nativeOutput && swap.nativeOutput.account === walletAddress) {
      const amount =
        typeof swap.nativeOutput.amount === 'string'
          ? parseInt(swap.nativeOutput.amount, 10)
          : swap.nativeOutput.amount;

      const inputSymbol =
        swap.tokenInputs && swap.tokenInputs.length > 0
          ? swap.tokenInputs[0].rawTokenAmount.tokenAmount
            ? `${formatTokenAmount(
              parseFloat(swap.tokenInputs[0].rawTokenAmount.tokenAmount),
              parseInt(
                String(swap.tokenInputs[0].rawTokenAmount.decimals),
                10,
              ),
            )} ${truncateAddress(swap.tokenInputs[0].mint)}`
            : truncateAddress(swap.tokenInputs[0].mint)
          : 'tokens';

      return {
        direction: 'in',
        amount,
        symbol: 'SOL',
        counterparty: inputSymbol,
        rawData: swap,
      };
    }

    // Check for tokens involved in swap
    if (swap.tokenInputs && swap.tokenInputs.length > 0) {
      const input = swap.tokenInputs[0];
      if (input.userAccount === walletAddress) {
        const outputSymbol =
          swap.tokenOutputs && swap.tokenOutputs.length > 0
            ? swap.tokenOutputs[0].rawTokenAmount.tokenAmount
              ? `${formatTokenAmount(
                parseFloat(swap.tokenOutputs[0].rawTokenAmount.tokenAmount),
                parseInt(
                  String(swap.tokenOutputs[0].rawTokenAmount.decimals),
                  10,
                ),
              )} ${truncateAddress(swap.tokenOutputs[0].mint)}`
              : truncateAddress(swap.tokenOutputs[0].mint)
            : 'tokens';

        return {
          direction: 'out',
          amount: parseFloat(input.rawTokenAmount.tokenAmount),
          symbol: truncateAddress(input.mint),
          counterparty: outputSymbol,
          rawData: {
            input,
            decimals: parseInt(String(input.rawTokenAmount.decimals), 10),
          },
        };
      }
    }

    if (swap.tokenOutputs && swap.tokenOutputs.length > 0) {
      const output = swap.tokenOutputs[0];
      if (output.userAccount === walletAddress) {
        const inputSymbol =
          swap.tokenInputs && swap.tokenInputs.length > 0
            ? swap.tokenInputs[0].rawTokenAmount.tokenAmount
              ? `${formatTokenAmount(
                parseFloat(swap.tokenInputs[0].rawTokenAmount.tokenAmount),
                parseInt(
                  String(swap.tokenInputs[0].rawTokenAmount.decimals),
                  10,
                ),
              )} ${truncateAddress(swap.tokenInputs[0].mint)}`
              : truncateAddress(swap.tokenInputs[0].mint)
            : 'tokens';

        return {
          direction: 'in',
          amount: parseFloat(output.rawTokenAmount.tokenAmount),
          symbol: truncateAddress(output.mint),
          counterparty: inputSymbol,
          rawData: {
            output,
            decimals: parseInt(String(output.rawTokenAmount.decimals), 10),
          },
        };
      }
    }

    // If we have a swap but couldn't determine direction
    if (descriptionAmount) {
      return {
        direction: 'neutral',
        amount: descriptionAmount.amount,
        symbol: descriptionAmount.symbol,
        rawData: swap,
      };
    }

    return { direction: 'neutral', amount: 0, symbol: 'SWAP', rawData: swap };
  }

  // Try to extract from description as last resort
  if (descriptionAmount) {
    return {
      direction: 'neutral',
      amount:
        descriptionAmount.symbol.toUpperCase() === 'SOL'
          ? descriptionAmount.amount * 1_000_000_000 // Convert to lamports
          : descriptionAmount.amount,
      symbol: descriptionAmount.symbol,
    };
  }

  // Default case
  return { direction: 'neutral', amount: 0, symbol: 'SOL' };
}

/**
 * Format amount to display with proper units
 */
function displayAmount(action: Action): {
  amount: string;
  symbol: string;
  color: string;
} {
  // Default values
  let amount = '0';
  let symbol = 'SOL';
  let color = COLORS.white; // Neutral color

  // Check if this is a grouped swap action
  if ('isGroupedSwap' in action && action.isGroupedSwap) {
    const groupedAction = action as GroupedSwapAction;
    return {
      amount: groupedAction.netOutputAmount ? groupedAction.netOutputAmount.toFixed(4) : '?',
      symbol: groupedAction.netOutputSymbol || 'tokens',
      color: COLORS.brandPrimary, // Use brand color for swaps
    };
  }

  // Check for enriched data
  if (action.enrichedData) {
    const { direction } = action.enrichedData;

    // Set color based on direction
    color =
      direction === 'IN' ? COLORS.brandPrimary : direction === 'OUT' ? COLORS.errorRed : COLORS.white;

    // For swap transactions
    if (action.enrichedType === 'SWAP') {
      const { swapType, inputAmount, outputAmount, inputSymbol, outputSymbol } =
        action.enrichedData;

      // Display relevant amount based on direction (what user gained or lost)
      if (direction === 'IN') {
        amount = outputAmount ? outputAmount.toFixed(4) : '?';
        symbol = outputSymbol || 'tokens';
      } else {
        amount = inputAmount ? inputAmount.toFixed(4) : '?';
        symbol = inputSymbol || 'tokens';
      }
    }

    // For transfer transactions
    else if (
      action.enrichedType === 'TRANSFER' ||
      action.enrichedType === 'TOKEN_TRANSFER'
    ) {
      const {
        transferType,
        amount: txAmount,
        tokenSymbol,
        decimals,
      } = action.enrichedData;

      if (transferType === 'SOL') {
        // Format SOL amount
        amount = txAmount ? txAmount.toFixed(4) : '?';
        symbol = 'SOL';
      } else {
        // Format token amount
        amount = txAmount ? txAmount.toString() : '?';
        symbol = tokenSymbol || 'tokens';
      }
    }
  }
  // Fall back to previous logic if enriched data not available
  else if (action.nativeTransfers && action.nativeTransfers.length > 0) {
    const transfer = action.nativeTransfers[0];
    amount = formatSolAmount(transfer.amount);
    symbol = 'SOL';
  } else if (action.tokenTransfers && action.tokenTransfers.length > 0) {
    const transfer = action.tokenTransfers[0];
    amount = transfer.tokenAmount.toString();
    symbol = transfer.symbol || truncateAddress(transfer.mint);
  }

  return { amount, symbol, color };
}

/**
 * Get a simple description for the transaction
 */
function getSimpleDescription(action: Action): string {
  // Check if this is a grouped swap action
  if ('isGroupedSwap' in action && action.isGroupedSwap) {
    const groupedAction = action as GroupedSwapAction;
    return `Swapped ${groupedAction.netInputSymbol || 'tokens'} → ${groupedAction.netOutputSymbol || 'tokens'}`;
  }

  // Check for enriched data first
  if (action.enrichedData) {
    const { direction, counterparty } = action.enrichedData;

    // For swap transactions
    if (action.enrichedType === 'SWAP') {
      const { swapType, inputSymbol, outputSymbol } = action.enrichedData;

      if (swapType === 'TOKEN_TO_TOKEN') {
        return `Swapped ${inputSymbol} → ${outputSymbol}`;
      } else if (swapType === 'SOL_TO_TOKEN') {
        return `Swapped SOL → ${outputSymbol}`;
      } else if (swapType === 'TOKEN_TO_SOL') {
        return `Swapped ${inputSymbol} → SOL`;
      }

      return 'Token Swap';
    }

    // For transfer transactions
    if (
      action.enrichedType === 'TRANSFER' ||
      action.enrichedType === 'TOKEN_TRANSFER'
    ) {
      if (direction === 'IN') {
        return counterparty ? `Received from ${counterparty}` : 'Received';
      }

      if (direction === 'OUT') {
        return counterparty ? `Sent to ${counterparty}` : 'Sent';
      }
    }
  }

  // Fall back to previous logic if enriched data not available
  if (action.description) {
    const desc = action.description.toLowerCase();
    if (desc.includes('transfer')) return 'Transfer';
    if (desc.includes('swap')) return 'Swap';
    if (desc.includes('buy')) return 'Buy';
    if (desc.includes('sell')) return 'Sell';
    if (desc.includes('stake')) return 'Stake';
  }

  return 'Transaction';
}

const ActionItem: React.FC<{
  action: Action | GroupedSwapAction;
  onPress: () => void;
  walletAddress?: string;
}> = ({ action, onPress, walletAddress }) => {
  // Get transaction type and icon
  const type =
    action.enrichedType ||
    action.type ||
    action.transactionType ||
    'TRANSACTION';
  const { icon, color } = getTransactionTypeInfo(type);

  // Get simplified description
  const description = getSimpleDescription(action);

  // Get formatted amount
  const { amount, symbol, color: amountColor } = displayAmount(action);

  // Time ago
  const timeAgo = action.timestamp ? getTimeAgo(action.timestamp) : '';

  // Direction prefix - for grouped swaps, don't show direction prefix
  const isGroupedSwap = 'isGroupedSwap' in action && action.isGroupedSwap;
  const direction = action.enrichedData?.direction;
  const directionPrefix = !isGroupedSwap && direction === 'IN' ? '+ ' :
    !isGroupedSwap && direction === 'OUT' ? '- ' : '';

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={styles.card}>
      <View style={styles.cardContent}>
        {/* Left - Icon */}
        <View style={[styles.iconContainer, { backgroundColor: `${color}15` }]}>
          <FontAwesome5 name={icon} size={16} color={color} />
          {/* Show grouped indicator for grouped swaps */}
          {isGroupedSwap && (
            <View style={styles.groupedIndicator}>
              <Text style={styles.groupedIndicatorText}>
                {(action as GroupedSwapAction).groupedTransactions.length}
              </Text>
            </View>
          )}
        </View>

        {/* Middle - Transaction Info */}
        <View style={styles.txInfo}>
          <Text style={styles.description}>{description}</Text>
          <Text style={styles.timeAgo}>{timeAgo}</Text>
        </View>

        {/* Right - Amount */}
        <View style={styles.amountContainer}>
          <Text style={[styles.amount, { color: amountColor }]}>
            {directionPrefix}
            {amount}
          </Text>
          <Text style={styles.symbol}>{symbol}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

/**
 * Group related swap transactions that happen within a short time window
 * Enhanced grouping logic based on swap characteristics
 */
function groupRelatedSwapTransactions(actions: Action[]): (Action | GroupedSwapAction)[] {
  if (!actions || actions.length === 0) return [];

  const result: (Action | GroupedSwapAction)[] = [];
  const processedIndices = new Set<number>();

  // Sort actions by timestamp first
  const sortedActions = [...actions].sort((a, b) => {
    const timestampA = getActionTimestamp(a);
    const timestampB = getActionTimestamp(b);
    return timestampB - timestampA;
  });

  for (let i = 0; i < sortedActions.length; i++) {
    if (processedIndices.has(i)) continue;

    const currentAction = sortedActions[i];
    const currentTimestamp = getActionTimestamp(currentAction);

    // Check if this is a swap-related transaction
    const isSwapRelated = isSwapTransaction(currentAction);

    if (!isSwapRelated) {
      result.push(currentAction);
      continue;
    }

    // Look for related swap transactions using multiple criteria
    const relatedTransactions: Action[] = [currentAction];
    const timeWindow = 60 * 1000; // Increased to 60 seconds for complex DEX routes

    // Get swap characteristics for grouping
    const currentSwapInfo = getSwapCharacteristics(currentAction);

    for (let j = i + 1; j < sortedActions.length; j++) {
      if (processedIndices.has(j)) continue;

      const otherAction = sortedActions[j];
      const otherTimestamp = getActionTimestamp(otherAction);

      // If the time difference is too large, stop looking
      if (Math.abs(currentTimestamp - otherTimestamp) > timeWindow) {
        break;
      }

      // If it's another swap-related transaction, check if they should be grouped
      if (isSwapTransaction(otherAction)) {
        const otherSwapInfo = getSwapCharacteristics(otherAction);

        if (shouldGroupSwaps(currentSwapInfo, otherSwapInfo, currentTimestamp, otherTimestamp)) {
          relatedTransactions.push(otherAction);
          processedIndices.add(j);
        }
      }
    }

    processedIndices.add(i);

    // If we found multiple related transactions, create a grouped action
    if (relatedTransactions.length > 1) {
      const groupedAction = createGroupedSwapAction(relatedTransactions);
      result.push(groupedAction);
    } else {
      result.push(currentAction);
    }
  }

  return result;
}

/**
 * Extract swap characteristics for grouping decisions
 */
function getSwapCharacteristics(action: Action) {
  const characteristics = {
    inputMint: '',
    outputMint: '',
    feePayer: action.feePayer || '',
    hasSwapEvent: false,
    hasTokenTransfers: false,
    hasNativeTransfers: false,
    description: action.description || '',
  };

  // Check enriched data first
  if (action.enrichedData && action.enrichedType === 'SWAP') {
    characteristics.inputMint = action.enrichedData.inputSymbol || '';
    characteristics.outputMint = action.enrichedData.outputSymbol || '';
    characteristics.hasSwapEvent = true;
    return characteristics;
  }

  // Check swap events
  if (action.events?.swap) {
    characteristics.hasSwapEvent = true;

    // Get input token info
    if (action.events.swap.nativeInput) {
      characteristics.inputMint = 'SOL';
    } else if (action.events.swap.tokenInputs && action.events.swap.tokenInputs.length > 0) {
      characteristics.inputMint = action.events.swap.tokenInputs[0].mint || '';
    }

    // Get output token info  
    if (action.events.swap.nativeOutput) {
      characteristics.outputMint = 'SOL';
    } else if (action.events.swap.tokenOutputs && action.events.swap.tokenOutputs.length > 0) {
      characteristics.outputMint = action.events.swap.tokenOutputs[0].mint || '';
    }
  }

  // Check token transfers
  if (action.tokenTransfers && action.tokenTransfers.length > 0) {
    characteristics.hasTokenTransfers = true;
    const transfer = action.tokenTransfers[0];

    // Try to infer swap direction from transfers
    if (!characteristics.inputMint || !characteristics.outputMint) {
      characteristics.inputMint = transfer.mint || '';
    }
  }

  // Check native transfers
  if (action.nativeTransfers && action.nativeTransfers.length > 0) {
    characteristics.hasNativeTransfers = true;

    // If we don't have other token info, this might be SOL in/out
    if (!characteristics.inputMint && !characteristics.outputMint) {
      characteristics.inputMint = 'SOL';
      characteristics.outputMint = 'SOL';
    }
  }

  return characteristics;
}

/**
 * Determine if two swaps should be grouped together
 */
function shouldGroupSwaps(
  swap1: ReturnType<typeof getSwapCharacteristics>,
  swap2: ReturnType<typeof getSwapCharacteristics>,
  timestamp1: number,
  timestamp2: number
): boolean {
  const timeDiff = Math.abs(timestamp1 - timestamp2);

  // Must be within time window (already checked, but double-check)
  if (timeDiff > 60000) return false; // 60 seconds

  // Same fee payer suggests same user/session
  const sameFePayer = Boolean(swap1.feePayer && swap2.feePayer && swap1.feePayer === swap2.feePayer);

  // Check if they're part of a multi-hop swap sequence
  const isMultiHopSequence = (
    (swap1.inputMint === swap2.outputMint) ||
    (swap1.outputMint === swap2.inputMint) ||
    (swap1.inputMint === swap2.inputMint) ||
    (swap1.outputMint === swap2.outputMint)
  );

  // Both have swap events and are close in time
  const bothHaveSwapEvents = swap1.hasSwapEvent && swap2.hasSwapEvent;

  // Look for common swap patterns in descriptions
  const similarDescriptions = (
    swap1.description.toLowerCase().includes('swap') &&
    swap2.description.toLowerCase().includes('swap')
  ) || (
      swap1.description.toLowerCase().includes('exchange') &&
      swap2.description.toLowerCase().includes('exchange')
    );

  // Group if multiple conditions are met
  return (
    (sameFePayer && timeDiff < 30000) || // Same payer within 30 seconds
    (bothHaveSwapEvents && isMultiHopSequence && timeDiff < 60000) || // Multi-hop sequence
    (similarDescriptions && sameFePayer && timeDiff < 45000) // Similar operations by same payer
  );
}

/**
 * Create a grouped swap action from multiple related transactions
 * Enhanced to better extract net amounts
 */
function createGroupedSwapAction(transactions: Action[]): GroupedSwapAction {
  // Use the first transaction as the base
  const baseTransaction = transactions[0];

  // Calculate net amounts by analyzing all transactions
  let netInputAmount = 0;
  let netOutputAmount = 0;
  let netInputSymbol = '';
  let netOutputSymbol = '';

  // Track all tokens involved
  const tokensIn = new Map<string, number>();
  const tokensOut = new Map<string, number>();

  // Aggregate amounts from all transactions
  transactions.forEach(tx => {
    // Process enriched data first
    if (tx.enrichedData && tx.enrichedType === 'SWAP') {
      const { inputAmount, outputAmount, inputSymbol, outputSymbol } = tx.enrichedData;

      if (inputAmount && inputSymbol) {
        const currentAmount = tokensOut.get(inputSymbol) || 0;
        tokensOut.set(inputSymbol, currentAmount + inputAmount);
      }

      if (outputAmount && outputSymbol) {
        const currentAmount = tokensIn.get(outputSymbol) || 0;
        tokensIn.set(outputSymbol, currentAmount + outputAmount);
      }
    }

    // Process swap events
    else if (tx.events?.swap) {
      const swap = tx.events.swap;

      // Process native inputs (SOL out)
      if (swap.nativeInput) {
        const amount = typeof swap.nativeInput.amount === 'string'
          ? parseInt(swap.nativeInput.amount, 10)
          : swap.nativeInput.amount;
        const currentAmount = tokensOut.get('SOL') || 0;
        tokensOut.set('SOL', currentAmount + amount);
      }

      // Process native outputs (SOL in)
      if (swap.nativeOutput) {
        const amount = typeof swap.nativeOutput.amount === 'string'
          ? parseInt(swap.nativeOutput.amount, 10)
          : swap.nativeOutput.amount;
        const currentAmount = tokensIn.get('SOL') || 0;
        tokensIn.set('SOL', currentAmount + amount);
      }

      // Process token inputs (tokens out)
      if (swap.tokenInputs) {
        swap.tokenInputs.forEach(input => {
          const symbol = truncateAddress(input.mint);
          const amount = parseFloat(input.rawTokenAmount.tokenAmount || '0');
          const currentAmount = tokensOut.get(symbol) || 0;
          tokensOut.set(symbol, currentAmount + amount);
        });
      }

      // Process token outputs (tokens in)
      if (swap.tokenOutputs) {
        swap.tokenOutputs.forEach(output => {
          const symbol = truncateAddress(output.mint);
          const amount = parseFloat(output.rawTokenAmount.tokenAmount || '0');
          const currentAmount = tokensIn.get(symbol) || 0;
          tokensIn.set(symbol, currentAmount + amount);
        });
      }
    }

    // Process regular transfers as fallback
    else {
      if (tx.nativeTransfers?.length) {
        const transfer = tx.nativeTransfers[0];
        const currentOut = tokensOut.get('SOL') || 0;
        tokensOut.set('SOL', currentOut + transfer.amount);
      }

      if (tx.tokenTransfers?.length) {
        const transfer = tx.tokenTransfers[0];
        const symbol = transfer.symbol || truncateAddress(transfer.mint);
        const currentOut = tokensOut.get(symbol) || 0;
        tokensOut.set(symbol, currentOut + transfer.tokenAmount);
      }
    }
  });

  // Determine net input and output by finding the largest amounts
  // The largest outgoing amount is likely the input, largest incoming is likely the output
  let maxOutAmount = 0;
  let maxInAmount = 0;

  for (const [symbol, amount] of tokensOut.entries()) {
    if (amount > maxOutAmount) {
      maxOutAmount = amount;
      netInputAmount = amount;
      netInputSymbol = symbol;
    }
  }

  for (const [symbol, amount] of tokensIn.entries()) {
    if (amount > maxInAmount) {
      maxInAmount = amount;
      netOutputAmount = amount;
      netOutputSymbol = symbol;
    }
  }

  // Format amounts properly
  if (netInputSymbol === 'SOL') {
    netInputAmount = netInputAmount / 1_000_000_000; // Convert lamports to SOL
  }

  if (netOutputSymbol === 'SOL') {
    netOutputAmount = netOutputAmount / 1_000_000_000; // Convert lamports to SOL
  }

  return {
    ...baseTransaction,
    isGroupedSwap: true,
    groupedTransactions: transactions,
    netInputAmount,
    netOutputAmount,
    netInputSymbol,
    netOutputSymbol,
    // Override description to show it's a grouped swap
    description: `Swapped ${netInputSymbol || 'tokens'} → ${netOutputSymbol || 'tokens'} (${transactions.length} txns)`,
    enrichedType: 'SWAP',
    enrichedData: {
      ...baseTransaction.enrichedData,
      direction: 'NEUTRAL',
      swapType: 'TOKEN_TO_TOKEN',
      inputAmount: netInputAmount,
      outputAmount: netOutputAmount,
      inputSymbol: netInputSymbol,
      outputSymbol: netOutputSymbol,
    }
  };
}

/**
 * Helper function to get timestamp from action
 */
function getActionTimestamp(action: Action): number {
  if (action.timestamp) {
    if (typeof action.timestamp === 'string') {
      const parsed = new Date(action.timestamp).getTime();
      return isNaN(parsed) ? parseFloat(action.timestamp) * 1000 : parsed;
    } else if (typeof action.timestamp === 'number') {
      return action.timestamp < 10000000000 ? action.timestamp * 1000 : action.timestamp;
    }
  }

  if ((action as ExtendedAction).blockTime) {
    return (action as ExtendedAction).blockTime! * 1000;
  }

  return Date.now();
}

/**
 * Check if a transaction is swap-related
 */
function isSwapTransaction(action: Action): boolean {
  // Check enriched type
  if (action.enrichedType === 'SWAP') return true;

  // Check if it has swap events
  if (action.events?.swap) return true;

  // Check description for swap-related keywords
  if (action.description) {
    const desc = action.description.toLowerCase();
    if (desc.includes('swap') || desc.includes('exchange') || desc.includes('trade')) {
      return true;
    }
  }

  // Check transaction type
  if (action.type?.toLowerCase().includes('swap')) return true;

  return false;
}

const ActionsPage: React.FC<ActionsPageProps> = ({
  myActions,
  loadingActions,
  fetchActionsError,
  walletAddress,
  externalRefreshing = false,
  onExternalRefresh,
}) => {
  const dispatch = useAppDispatch();
  const [selectedAction, setSelectedAction] = useState<Action | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasAttemptedLoad, setHasAttemptedLoad] = useState(false);
  const [hasCompletedInitialLoad, setHasCompletedInitialLoad] = useState(false);

  // Timeout for new wallets to prevent excessive retries
  useEffect(() => {
    if (loadingActions && !isRefreshing && !hasAttemptedLoad) {
      // If we're loading, set a timeout to mark as attempted after 5 seconds
      const timer = setTimeout(() => {
        setHasAttemptedLoad(true);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [loadingActions, isRefreshing, hasAttemptedLoad]);

  // Mark initial load as complete when actions are loaded or failed
  useEffect(() => {
    if (!loadingActions && !hasCompletedInitialLoad) {
      setHasCompletedInitialLoad(true);
      setHasAttemptedLoad(true);
    }
  }, [loadingActions, hasCompletedInitialLoad]);

  // Prevent additional fetches for new wallets
  useEffect(() => {
    if (hasCompletedInitialLoad && !myActions?.length && !fetchActionsError) {
      // If we've completed an initial load with no actions and no error,
      // consider this a new wallet with no transactions
      setHasAttemptedLoad(true);
    }
  }, [hasCompletedInitialLoad, myActions, fetchActionsError]);

  const handleRefresh = useCallback(async () => {
    if (!walletAddress) return;

    // If we have an external refresh handler, use that instead
    if (onExternalRefresh) {
      console.log('ActionsPage: Using external refresh handler');
      await onExternalRefresh();
      return;
    }

    console.log('ActionsPage: Using internal refresh handler');
    // Set refreshing state
    setIsRefreshing(true);

    try {
      // Explicitly dispatch with forceRefresh to bypass cache
      await dispatch(fetchWalletActionsWithCache({
        walletAddress,
        forceRefresh: true
      })).unwrap();

      // Reset attempted load flags to handle the case where a new wallet gets its first transaction
      setHasAttemptedLoad(true);
      setHasCompletedInitialLoad(true);

      console.log("ActionsPage: Actions refreshed successfully");
    } catch (err) {
      console.error('ActionsPage: Error refreshing actions:', err);
    } finally {
      // Ensure we always clear the refreshing state
      setTimeout(() => {
        console.log('ActionsPage: Setting internal refreshing to false');
        setIsRefreshing(false);
      }, 500); // Small timeout to ensure UI feedback
    }
  }, [walletAddress, dispatch, onExternalRefresh]);

  // Use external refreshing state if provided, otherwise use internal state
  const currentRefreshingState = externalRefreshing || isRefreshing;

  // Debug log to track refreshing state
  useEffect(() => {
    console.log('ActionsPage: Refreshing state changed:', {
      externalRefreshing,
      isRefreshing,
      currentRefreshingState,
    });
  }, [externalRefreshing, isRefreshing, currentRefreshingState]);

  // Group actions by date periods - MOVED BEFORE EARLY RETURNS
  const groupedActions = useMemo(() => {
    if (!myActions || myActions.length === 0) return [];

    // First, group related swap transactions
    const actionsWithGroupedSwaps = groupRelatedSwapTransactions(myActions);

    // Create date groups
    const today: (Action | GroupedSwapAction)[] = [];
    const thisWeek: (Action | GroupedSwapAction)[] = [];
    const thisMonth: (Action | GroupedSwapAction)[] = [];
    const previousMonths: { [key: string]: (Action | GroupedSwapAction)[] } = {};

    // Sort actions by timestamp (newest first)
    const sortedActions = [...actionsWithGroupedSwaps].sort((a, b) => {
      // Extract timestamps - handle different possible formats
      let timestampA: number;
      let timestampB: number;

      // The timestamp might be a string date, unix timestamp, or already a Date object
      if (a.timestamp) {
        if (typeof a.timestamp === 'string') {
          // Try to parse as a date string
          timestampA = new Date(a.timestamp).getTime();
          // If invalid date, try as a unix timestamp (seconds)
          if (isNaN(timestampA)) {
            timestampA = parseFloat(a.timestamp) * 1000;
          }
        } else if (typeof a.timestamp === 'number') {
          // If it's already a number, ensure it's in milliseconds
          timestampA = a.timestamp < 10000000000 ? a.timestamp * 1000 : a.timestamp;
        } else {
          timestampA = 0;
        }
      } else if ((a as ExtendedAction).blockTime) {
        // Fallback to blockTime if available (usually unix timestamp in seconds)
        timestampA = (a as ExtendedAction).blockTime! * 1000;
      } else {
        timestampA = 0;
      }

      if (b.timestamp) {
        if (typeof b.timestamp === 'string') {
          timestampB = new Date(b.timestamp).getTime();
          if (isNaN(timestampB)) {
            timestampB = parseFloat(b.timestamp) * 1000;
          }
        } else if (typeof b.timestamp === 'number') {
          timestampB = b.timestamp < 10000000000 ? b.timestamp * 1000 : b.timestamp;
        } else {
          timestampB = 0;
        }
      } else if ((b as ExtendedAction).blockTime) {
        timestampB = (b as ExtendedAction).blockTime! * 1000;
      } else {
        timestampB = 0;
      }

      return timestampB - timestampA;
    });

    // Helper function to extract date from action
    const getActionDate = (action: Action | GroupedSwapAction): Date => {
      let timestamp: number;

      if (action.timestamp) {
        if (typeof action.timestamp === 'string') {
          timestamp = new Date(action.timestamp).getTime();
          if (isNaN(timestamp)) {
            timestamp = parseFloat(action.timestamp) * 1000;
          }
        } else if (typeof action.timestamp === 'number') {
          timestamp = action.timestamp < 10000000000 ? action.timestamp * 1000 : action.timestamp;
        } else {
          timestamp = 0;
        }
      } else if ((action as ExtendedAction).blockTime) {
        timestamp = (action as ExtendedAction).blockTime! * 1000;
      } else {
        // Fallback - use current time minus the relative time from timeAgo if possible
        const timeAgoText = (action as ExtendedAction).timeAgo || getTimeAgo(0); // use function for consistency
        if (timeAgoText.includes('days ago')) {
          const days = parseInt(timeAgoText.split(' ')[0]);
          timestamp = Date.now() - (days * 24 * 60 * 60 * 1000);
        } else if (timeAgoText.includes('hours ago')) {
          const hours = parseInt(timeAgoText.split(' ')[0]);
          timestamp = Date.now() - (hours * 60 * 60 * 1000);
        } else if (timeAgoText.includes('minutes ago')) {
          const minutes = parseInt(timeAgoText.split(' ')[0]);
          timestamp = Date.now() - (minutes * 60 * 1000);
        } else {
          timestamp = Date.now();
        }
      }

      return new Date(timestamp);
    };

    // Function to check if date is today
    const isDateToday = (date: Date): boolean => {
      const today = new Date();
      return date.getDate() === today.getDate() &&
        date.getMonth() === today.getMonth() &&
        date.getFullYear() === today.getFullYear();
    };

    // Function to check if date is within this week
    const isDateThisWeek = (date: Date): boolean => {
      const now = new Date();
      const startOfWeek = new Date(now);
      startOfWeek.setDate(now.getDate() - now.getDay()); // Start of week (Sunday)
      startOfWeek.setHours(0, 0, 0, 0);

      return date >= startOfWeek && !isDateToday(date);
    };

    // Function to check if date is within this month
    const isDateThisMonth = (date: Date): boolean => {
      const now = new Date();
      return date.getMonth() === now.getMonth() &&
        date.getFullYear() === now.getFullYear() &&
        !isDateToday(date) &&
        !isDateThisWeek(date);
    };

    // Group actions by date periods
    sortedActions.forEach(action => {
      const actionDate = getActionDate(action);

      if (isDateToday(actionDate)) {
        today.push(action);
      } else if (isDateThisWeek(actionDate)) {
        thisWeek.push(action);
      } else if (isDateThisMonth(actionDate)) {
        thisMonth.push(action);
      } else {
        // Group by month name
        const monthYear = format(actionDate, 'MMMM yyyy');
        if (!previousMonths[monthYear]) {
          previousMonths[monthYear] = [];
        }
        previousMonths[monthYear].push(action);
      }
    });

    // Convert to sections for SectionList
    const sections = [];

    if (today.length > 0) {
      sections.push({ title: 'Today', data: today });
    }

    if (thisWeek.length > 0) {
      sections.push({ title: 'This Week', data: thisWeek });
    }

    if (thisMonth.length > 0) {
      sections.push({ title: 'This Month', data: thisMonth });
    }

    // Add previous months in chronological order (newest first)
    const monthKeys = Object.keys(previousMonths).sort((a, b) => {
      const [monthA, yearA] = a.split(' ');
      const [monthB, yearB] = b.split(' ');
      const dateA = new Date(`${monthA} 1, ${yearA}`);
      const dateB = new Date(`${monthB} 1, ${yearB}`);
      return dateB.getTime() - dateA.getTime();
    });

    monthKeys.forEach(month => {
      if (previousMonths[month].length > 0) {
        sections.push({ title: month, data: previousMonths[month] });
      }
    });

    return sections;
  }, [myActions]);

  // If still initial loading and not having attempted to load yet, show loading
  if (loadingActions && !hasAttemptedLoad && !hasCompletedInitialLoad) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.brandBlue} />
        <Text style={styles.emptyText}>Loading transactions...</Text>
      </View>
    );
  }

  if (fetchActionsError) {
    return (
      <View style={styles.centered}>
        <FontAwesome5 name="exclamation-circle" size={32} color={COLORS.errorRed} />
        <Text style={styles.errorText}>{fetchActionsError}</Text>
        <TouchableOpacity
          style={[
            styles.retryButton,
            currentRefreshingState && { opacity: 0.7 }
          ]}
          onPress={handleRefresh}
          disabled={currentRefreshingState}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
            {currentRefreshingState ? (
              <>
                <ActivityIndicator size="small" color={COLORS.white} />
                <Text style={[styles.retryButtonText, { marginLeft: 8 }]}>Retrying...</Text>
              </>
            ) : (
              <>
                <FontAwesome5 name="redo" size={14} color={COLORS.white} />
                <Text style={[styles.retryButtonText, { marginLeft: 8 }]}>Retry</Text>
              </>
            )}
          </View>
        </TouchableOpacity>
      </View>
    );
  }

  if (!myActions || myActions.length === 0) {
    return (
      <View style={styles.centered}>
        <View style={styles.emptyStateIcon}>
          <FontAwesome5 name="history" size={26} color={COLORS.white} />
        </View>
        <Text style={styles.emptyText}>No transactions yet</Text>
        <Text style={[styles.emptyText, { fontSize: 14, marginTop: 8, opacity: 0.7, maxWidth: '80%', textAlign: 'center' }]}>
          Make your first transaction on Solana to see it here
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SectionList
        sections={groupedActions}
        keyExtractor={(item, index) => item.signature || `action-${index}`}
        renderItem={({ item }) => (
          <ActionItem
            action={item}
            onPress={() => setSelectedAction(item)}
            walletAddress={walletAddress}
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
