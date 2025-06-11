import { TransactionHistoryResponse } from './types';

const BIRDEYE_API_KEY = '9084650ca8444af1b7ddf30c134e0bd5';
const BIRDEYE_BASE_URL = 'https://public-api.birdeye.so';

/**
 * Fetch transaction history for a wallet address from Birdeye API
 */
export const fetchWalletTransactionHistory = async (
  walletAddress: string,
  limit: number = 50
): Promise<TransactionHistoryResponse> => {
  try {
    console.log('Fetching transaction history for wallet:', walletAddress);
    
    const url = `${BIRDEYE_BASE_URL}/trader/txs/seek_by_time?address=${walletAddress}&limit=${limit}`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-API-KEY': BIRDEYE_API_KEY,
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Birdeye API error: ${response.status} - ${response.statusText}`);
    }

    const data: TransactionHistoryResponse = await response.json();
    
    if (!data.success) {
      throw new Error('Birdeye API returned unsuccessful response');
    }

    console.log(`Transaction history fetched successfully. Items: ${data.data.items.length}`);
    return data;
    
  } catch (error: any) {
    console.error('Error fetching transaction history:', error);
    throw new Error(error.message || 'Failed to fetch transaction history');
  }
};

/**
 * Group transactions by transaction hash and show only net user intent
 * This removes intermediate DEX routing steps and shows what the user actually wanted to achieve
 */
export const processTransactionHistory = (transactions: any[]): any[] => {
  if (!transactions || transactions.length === 0) return [];

  // Group transactions by tx_hash (same transaction = related swaps)
  const transactionGroups = new Map<string, any[]>();
  
  transactions.forEach(tx => {
    if (!transactionGroups.has(tx.tx_hash)) {
      transactionGroups.set(tx.tx_hash, []);
    }
    transactionGroups.get(tx.tx_hash)!.push(tx);
  });

  const processedTransactions: any[] = [];

  // Process each transaction group to find net intent
  transactionGroups.forEach((group, txHash) => {
    if (group.length === 1) {
      // Single swap in transaction - show as is
      processedTransactions.push(group[0]);
    } else {
      // Multiple swaps in same transaction - find net intent
      const netTransaction = findNetUserIntent(group, txHash);
      if (netTransaction) {
        processedTransactions.push(netTransaction);
      }
    }
  });

  // Sort by timestamp (newest first)
  return processedTransactions.sort((a, b) => b.block_unix_time - a.block_unix_time);
};

/**
 * Analyze a group of swaps in the same transaction to determine user intent
 * Returns a single transaction representing what the user actually wanted to achieve
 */
function findNetUserIntent(swaps: any[], txHash: string): any | null {
  if (swaps.length === 0) return null;
  if (swaps.length === 1) return swaps[0];

  // Track all token flows in the transaction
  const tokenBalanceChanges = new Map<string, {
    symbol: string;
    address: string;
    decimals: number;
    totalChange: number; // positive = received, negative = sent
    price: number;
  }>();

  // Calculate net balance changes for each token
  swaps.forEach(swap => {
    // Process quote token (to/from)
    const quoteKey = swap.quote.address;
    if (!tokenBalanceChanges.has(quoteKey)) {
      tokenBalanceChanges.set(quoteKey, {
        symbol: swap.quote.symbol,
        address: swap.quote.address,
        decimals: swap.quote.decimals,
        totalChange: 0,
        price: swap.quote.price,
      });
    }
    tokenBalanceChanges.get(quoteKey)!.totalChange += swap.quote.change_amount;

    // Process base token (to/from)
    const baseKey = swap.base.address;
    if (!tokenBalanceChanges.has(baseKey)) {
      tokenBalanceChanges.set(baseKey, {
        symbol: swap.base.symbol,
        address: swap.base.address,
        decimals: swap.base.decimals,
        totalChange: 0,
        price: swap.base.price,
      });
    }
    tokenBalanceChanges.get(baseKey)!.totalChange += swap.base.change_amount;
  });

  // Find significant net changes (filter out dust/routing tokens)
  const significantChanges = Array.from(tokenBalanceChanges.values()).filter(change => {
    const uiAmount = Math.abs(change.totalChange) / Math.pow(10, change.decimals);
    const usdValue = uiAmount * change.price;
    // Only consider changes worth more than $0.01 USD
    return usdValue > 0.01;
  });

  if (significantChanges.length < 2) {
    // Fallback to first transaction if we can't determine net intent
    return swaps[0];
  }

  // Find the input (negative change) and output (positive change)
  const inputToken = significantChanges.find(change => change.totalChange < 0);
  const outputToken = significantChanges.find(change => change.totalChange > 0);

  if (!inputToken || !outputToken) {
    // Fallback to first transaction
    return swaps[0];
  }

  // Create a synthetic transaction representing the net user intent
  const baseSwap = swaps[0]; // Use first swap as template
  
  return {
    quote: {
      symbol: outputToken.symbol,
      decimals: outputToken.decimals,
      address: outputToken.address,
      amount: Math.abs(outputToken.totalChange),
      type: "transferChecked",
      type_swap: "to",
      ui_amount: Math.abs(outputToken.totalChange) / Math.pow(10, outputToken.decimals),
      price: outputToken.price,
      nearest_price: outputToken.price,
      change_amount: Math.abs(outputToken.totalChange),
      ui_change_amount: Math.abs(outputToken.totalChange) / Math.pow(10, outputToken.decimals)
    },
    base: {
      symbol: inputToken.symbol,
      decimals: inputToken.decimals,
      address: inputToken.address,
      amount: Math.abs(inputToken.totalChange),
      type: "transferChecked",
      type_swap: "from",
      ui_amount: Math.abs(inputToken.totalChange) / Math.pow(10, inputToken.decimals),
      price: inputToken.price,
      nearest_price: inputToken.price,
      change_amount: inputToken.totalChange, // Keep negative
      ui_change_amount: inputToken.totalChange / Math.pow(10, inputToken.decimals)
    },
    base_price: inputToken.price,
    quote_price: outputToken.price,
    tx_hash: txHash,
    source: baseSwap.source,
    block_unix_time: baseSwap.block_unix_time,
    tx_type: "swap",
    address: baseSwap.address,
    owner: baseSwap.owner,
    // Mark as processed/grouped
    isGroupedTransaction: true,
    originalSwapsCount: swaps.length,
    netIntent: `${inputToken.symbol} → ${outputToken.symbol}`
  };
} 