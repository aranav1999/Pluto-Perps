import { BirdeyeTransaction } from './types';
import { Action } from '@/core/profile/types/index';
import { TOKEN_ADDRESSES } from '@/shared/config/tokenMaps';

/**
 * Get token symbol by address from known token mappings
 */
const getTokenSymbolByAddress = (address: string): string | null => {
  if (!address) return null;
  
  // Find the symbol that maps to this address
  for (const [symbol, tokenAddress] of Object.entries(TOKEN_ADDRESSES)) {
    if (tokenAddress === address) {
      return symbol;
    }
  }
  
  return null;
};

/**
 * Convert Birdeye transaction to Action format for UI compatibility
 */
export const convertBirdeyeToAction = (birdeyeTransaction: BirdeyeTransaction | any): Action => {
  const { quote, base, tx_hash, source, block_unix_time, tx_type, owner } = birdeyeTransaction;
  
  // Check if this is a grouped transaction
  const isGroupedTransaction = birdeyeTransaction.isGroupedTransaction;
  const netIntent = birdeyeTransaction.netIntent;
  const originalSwapsCount = birdeyeTransaction.originalSwapsCount;
  
  // Determine transaction direction and details
  const isSwap = tx_type === 'swap';
  const isTransfer = tx_type === 'transfer';
  const isSOLInvolved = quote.address === 'So11111111111111111111111111111111111111112' || 
                       base.address === 'So11111111111111111111111111111111111111112';
  
  // Determine direction based on type_swap
  let direction: 'IN' | 'OUT' | 'NEUTRAL' = 'NEUTRAL';
  let inputToken = quote.type_swap === 'from' ? quote : base;
  let outputToken = quote.type_swap === 'from' ? base : quote;
  
  if (inputToken.type_swap === 'from') {
    direction = 'OUT'; // Selling/sending the input token
  } else {
    direction = 'IN'; // Buying/receiving the output token
  }

  // For transfers, determine the main token being transferred
  let transferType = 'TOKEN';
  let transferAmount = 0;
  let transferSymbol = '';
  let transferAddresses = null;
  
  if (isTransfer) {
    // Check which token has a non-zero amount
    if (quote.ui_amount && quote.ui_amount !== 0) {
      transferAmount = Math.abs(quote.ui_amount);
      transferSymbol = quote.symbol || getTokenSymbolByAddress(quote.address) || '';
      transferType = quote.address === 'So11111111111111111111111111111111111111112' ? 'SOL' : 'TOKEN';
    } else if (base.ui_amount && base.ui_amount !== 0) {
      transferAmount = Math.abs(base.ui_amount);
      transferSymbol = base.symbol || getTokenSymbolByAddress(base.address) || '';
      transferType = base.address === 'So11111111111111111111111111111111111111112' ? 'SOL' : 'TOKEN';
    }
    
    // Extract transfer address information from the transaction
    transferAddresses = birdeyeTransaction.transferAddresses || null;
  }

  // Create enriched data for better UI display
  const enrichedData = {
    direction,
    swapType: isSwap ? (isSOLInvolved 
      ? (inputToken.symbol === 'SOL' ? 'SOL_TO_TOKEN' : 'TOKEN_TO_SOL')
      : 'TOKEN_TO_TOKEN') : undefined,
    inputSymbol: isSwap ? (inputToken.symbol || getTokenSymbolByAddress(inputToken.address) || '') : undefined,
    outputSymbol: isSwap ? (outputToken.symbol || getTokenSymbolByAddress(outputToken.address) || '') : undefined,
    inputAmount: isSwap ? (inputToken.ui_amount || 0) : undefined,
    outputAmount: isSwap ? (outputToken.ui_amount || 0) : undefined,
    transferType: isTransfer ? transferType : (isSOLInvolved ? 'SOL' : 'TOKEN'),
    amount: isTransfer ? transferAmount : (direction === 'OUT' ? (inputToken.ui_amount || 0) : (outputToken.ui_amount || 0)),
    tokenSymbol: isTransfer ? transferSymbol : (direction === 'OUT' ? (inputToken.symbol || getTokenSymbolByAddress(inputToken.address) || '') : (outputToken.symbol || getTokenSymbolByAddress(outputToken.address) || '')),
    decimals: isTransfer ? (quote.decimals || base.decimals || 9) : (direction === 'OUT' ? (inputToken.decimals || 9) : (outputToken.decimals || 9)),
    // Add transfer address information
    transferAddresses: transferAddresses,
    counterparty: transferAddresses ? transferAddresses.counterparty : undefined,
    fromAddress: transferAddresses ? transferAddresses.fromAddress : undefined,
    toAddress: transferAddresses ? transferAddresses.toAddress : undefined,
    // Add grouped transaction info
    isGroupedTransaction,
    originalSwapsCount,
    netIntent,
  };

  // Create a simplified description
  let description: string;
  if (isGroupedTransaction && netIntent) {
    description = `Swapped ${netIntent}${originalSwapsCount > 1 ? ` (${originalSwapsCount} routes)` : ''}`;
  } else if (isSwap) {
    description = `Swapped ${inputToken.symbol} → ${outputToken.symbol}`;
  } else if (isTransfer) {
    description = `${direction === 'IN' ? 'Received' : 'Sent'} ${transferSymbol}`;
  } else {
    description = `${direction === 'IN' ? 'Received' : 'Sent'} ${enrichedData.tokenSymbol}`;
  }

  return {
    signature: tx_hash,
    timestamp: block_unix_time * 1000, // Convert seconds to milliseconds
    description,
    enrichedType: isSwap ? 'SWAP' : (isTransfer ? 'TRANSFER' : (tx_type === 'transfer' ? 'TRANSFER' : 'SWAP')),
    enrichedData,
    source,
    feePayer: owner,
    type: tx_type,
    transactionType: tx_type,
    // Include original Birdeye data for detailed modal
    birdeyeData: birdeyeTransaction,
  };
};

/**
 * Convert array of Birdeye transactions to Actions array
 */
export const convertBirdeyeTransactionsToActions = (transactions: BirdeyeTransaction[]): Action[] => {
  return transactions.map(convertBirdeyeToAction);
};

/**
 * Get transaction icon and color based on Birdeye transaction type
 */
export const getBirdeyeTransactionTypeInfo = (transaction: BirdeyeTransaction): {
  icon: string;
  color: string;
  label: string;
} => {
  const { tx_type, quote, base } = transaction;
  
  if (tx_type === 'swap') {
    return {
      icon: 'sync-alt',
      color: '#4F46E5', // Indigo
      label: 'Swap',
    };
  }
  
  if (tx_type === 'transfer') {
    return {
      icon: 'exchange-alt',
      color: '#059669', // Green
      label: 'Transfer',
    };
  }

  // Default
  return {
    icon: 'receipt',
    color: '#6B7280', // Gray
    label: tx_type.charAt(0).toUpperCase() + tx_type.slice(1),
  };
};

/**
 * Format Birdeye transaction amount for display
 */
export const formatBirdeyeAmount = (transaction: BirdeyeTransaction, walletAddress?: string): {
  amount: string;
  symbol: string;
  direction: '+' | '-' | '';
} => {
  const { quote, base, tx_type } = transaction;
  
  if (tx_type === 'swap') {
    // For swaps, show the output amount (what user gained)
    const outputToken = quote.type_swap === 'to' ? quote : base;
    const direction = outputToken.type_swap === 'to' ? '+' : '';
    
    return {
      amount: (outputToken.ui_amount || 0).toFixed(4),
      symbol: outputToken.symbol || getTokenSymbolByAddress(outputToken.address) || 'TOKEN',
      direction,
    };
  }
  
  // For transfers, determine direction
  const quoteAmount = quote.ui_amount || 0;
  const baseAmount = base.ui_amount || 0;
  const mainToken = quoteAmount > baseAmount ? quote : base;
  const direction = mainToken.type_swap === 'to' ? '+' : '-';
  
  return {
    amount: (mainToken.ui_amount || 0).toFixed(4),
    symbol: mainToken.symbol || getTokenSymbolByAddress(mainToken.address) || 'TOKEN',
    direction,
  };
};

/**
 * Get time ago string from unix timestamp
 */
export const getBirdeyeTimeAgo = (unixTimestamp: number): string => {
  const now = Date.now();
  const txTime = unixTimestamp * 1000; // Convert to milliseconds
  const diff = now - txTime;
  
  if (diff < 0) return 'just now';
  
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  
  const years = Math.floor(months / 12);
  return `${years}y ago`;
}; 