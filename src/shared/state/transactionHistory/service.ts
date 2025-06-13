import { TransactionHistoryResponse } from './types';
import { HELIUS_API_KEY, HELIUS_STAKED_API_KEY } from '@env';

const BIRDEYE_API_KEY = '9084650ca8444af1b7ddf30c134e0bd5';
const BIRDEYE_BASE_URL = 'https://public-api.birdeye.so';

// List of tokens to filter out (user says they never did USDT transactions)
const FILTERED_TOKENS = [
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  // Add other tokens if needed
];

/**
 * Check if a transaction involves filtered tokens that should be excluded
 */
const shouldFilterTransaction = (transaction: { quote?: { address?: string; symbol?: string }; base?: { address?: string; symbol?: string } }): boolean => {
  const quoteAddress = transaction.quote?.address;
  const baseAddress = transaction.base?.address;
  
  // Filter out transactions involving USDT or other unwanted tokens
  if ((quoteAddress && FILTERED_TOKENS.includes(quoteAddress)) || (baseAddress && FILTERED_TOKENS.includes(baseAddress))) {
    console.log(`🚫 Filtering out transaction with ${transaction.quote?.symbol || 'Unknown'} ↔ ${transaction.base?.symbol || 'Unknown'}`);
    return true;
  }
  
  return false;
};

/**
 * Fetch swap transactions from Birdeye API
 */
const fetchBirdeyeSwapTransactions = async (
  walletAddress: string,
  limit: number = 30
): Promise<any[]> => {
  try {
    console.log('Fetching swap transactions from Birdeye...');
    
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

    const data = await response.json();
    
    if (!data.success) {
      throw new Error('Birdeye API returned unsuccessful response');
    }

    // Filter out unwanted transactions (like USDT)
    const filteredItems = data.data.items.filter((transaction: any) => !shouldFilterTransaction(transaction));
    
    console.log(`Birdeye swaps fetched: ${data.data.items.length}, filtered: ${filteredItems.length}`);
    return filteredItems;
    
  } catch (error: any) {
    console.error('Error fetching Birdeye transactions:', error);
    return []; // Return empty array instead of throwing to allow other sources
  }
};

/**
 * Fetch transfer transactions from Helius API
 */
const fetchHeliusTransferTransactions = async (
  walletAddress: string,
  limit: number = 20
): Promise<any[]> => {
  try {
    const heliusApiKey = HELIUS_STAKED_API_KEY || HELIUS_API_KEY;
    if (!heliusApiKey) {
      console.warn('Helius API key not configured, skipping transfer transactions');
      return [];
    }

    console.log('Fetching transfer transactions from Helius...');
    
    const heliusUrl = `https://api.helius.xyz/v0/addresses/${walletAddress}/transactions?api-key=${heliusApiKey}&limit=${limit}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    const response = await fetch(heliusUrl, { 
      signal: controller.signal,
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      }
    });
    
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`Helius API error: ${response.status}`);
    }

    const data = await response.json();
    
    // Convert Helius transactions to Birdeye-compatible format for transfers only
    const transferTransactions = data
      .filter((tx: any) => {
        // Only include actual transfers, not swaps (swaps are handled by Birdeye)
        const hasNativeTransfers = tx.nativeTransfers && tx.nativeTransfers.length > 0;
        const hasTokenTransfers = tx.tokenTransfers && tx.tokenTransfers.length > 0;
        const hasSwapEvents = tx.events?.swap;
        
        // Include transfers but exclude swaps
        return (hasNativeTransfers || hasTokenTransfers) && !hasSwapEvents;
      })
      .map((tx: any) => convertHeliusToTransferTransaction(tx, walletAddress))
      .filter(Boolean); // Remove null values

    console.log(`Helius transfers fetched: ${data.length}, converted: ${transferTransactions.length}`);
    return transferTransactions;
    
  } catch (error: any) {
    console.error('Error fetching Helius transactions:', error);
    return []; // Return empty array instead of throwing
  }
};

/**
 * Convert Helius transaction to Birdeye-compatible transfer format
 */
const convertHeliusToTransferTransaction = (heliusTransaction: any, walletAddress: string): any | null => {
  try {
    const { signature, timestamp, nativeTransfers, tokenTransfers } = heliusTransaction;
    
    // Handle SOL transfers
    if (nativeTransfers && nativeTransfers.length > 0) {
      const transfer = nativeTransfers[0];
      const isSender = transfer.fromUserAccount === walletAddress;
      const amount = transfer.amount;
      const fromAddress = transfer.fromUserAccount;
      const toAddress = transfer.toUserAccount;
      
      return {
        quote: {
          symbol: isSender ? 'Unknown' : 'SOL',
          decimals: 9,
          address: 'So11111111111111111111111111111111111111112',
          amount: amount,
          type: 'transfer',
          type_swap: isSender ? 'from' : 'to',
          ui_amount: amount / 1_000_000_000,
          price: 0, // Price will be filled in by token service
          nearest_price: 0,
          change_amount: isSender ? -amount : amount,
          ui_change_amount: isSender ? -(amount / 1_000_000_000) : (amount / 1_000_000_000)
        },
        base: {
          symbol: isSender ? 'SOL' : 'Unknown',
          decimals: 9,
          address: 'So11111111111111111111111111111111111111112',
          amount: amount,
          type: 'transfer',
          type_swap: isSender ? 'from' : 'to',
          ui_amount: amount / 1_000_000_000,
          price: 0,
          nearest_price: 0,
          change_amount: isSender ? -amount : amount,
          ui_change_amount: isSender ? -(amount / 1_000_000_000) : (amount / 1_000_000_000)
        },
        base_price: 0,
        quote_price: 0,
        tx_hash: signature,
        source: 'transfer',
        block_unix_time: timestamp || Math.floor(Date.now() / 1000),
        tx_type: 'transfer',
        address: '',
        owner: walletAddress,
        // Add transfer address information
        transferAddresses: {
          fromAddress,
          toAddress,
          fromUserAccount: fromAddress,
          toUserAccount: toAddress,
          isSender,
          counterparty: isSender ? toAddress : fromAddress
        }
      };
    }
    
    // Handle token transfers
    if (tokenTransfers && tokenTransfers.length > 0) {
      const transfer = tokenTransfers[0];
      const isSender = transfer.fromUserAccount === walletAddress;
      const amount = transfer.tokenAmount;
      const decimals = transfer.decimals || 0;
      const fromAddress = transfer.fromUserAccount;
      const toAddress = transfer.toUserAccount;
      
      return {
        quote: {
          symbol: transfer.symbol || 'Token',
          decimals: decimals,
          address: transfer.mint,
          amount: amount,
          type: 'transfer',
          type_swap: isSender ? 'from' : 'to',
          ui_amount: amount / Math.pow(10, decimals),
          price: 0,
          nearest_price: 0,
          change_amount: isSender ? -amount : amount,
          ui_change_amount: isSender ? -(amount / Math.pow(10, decimals)) : (amount / Math.pow(10, decimals))
        },
        base: {
          symbol: 'Unknown',
          decimals: 0,
          address: '',
          amount: 0,
          type: 'transfer',
          type_swap: isSender ? 'to' : 'from',
          ui_amount: 0,
          price: 0,
          nearest_price: 0,
          change_amount: 0,
          ui_change_amount: 0
        },
        base_price: 0,
        quote_price: 0,
        tx_hash: signature,
        source: 'transfer',
        block_unix_time: timestamp || Math.floor(Date.now() / 1000),
        tx_type: 'transfer',
        address: '',
        owner: walletAddress,
        // Add transfer address information
        transferAddresses: {
          fromAddress,
          toAddress,
          fromUserAccount: fromAddress,
          toUserAccount: toAddress,
          isSender,
          counterparty: isSender ? toAddress : fromAddress,
          tokenMint: transfer.mint
        }
      };
    }
    
    return null;
  } catch (error) {
    console.error('Error converting Helius transaction:', error);
    return null;
  }
};

/**
 * Fetch comprehensive transaction history combining swaps and transfers
 */
export const fetchWalletTransactionHistory = async (
  walletAddress: string,
  limit: number = 50
): Promise<TransactionHistoryResponse> => {
  try {
    console.log('Fetching comprehensive transaction history for wallet:', walletAddress);
    
    // Fetch both swaps and transfers in parallel
    const [swapTransactions, transferTransactions] = await Promise.all([
      fetchBirdeyeSwapTransactions(walletAddress, Math.floor(limit * 0.7)), // 70% for swaps
      fetchHeliusTransferTransactions(walletAddress, Math.floor(limit * 0.3)) // 30% for transfers
    ]);

    // Combine and sort by timestamp
    const allTransactions = [...swapTransactions, ...transferTransactions]
      .sort((a, b) => b.block_unix_time - a.block_unix_time)
      .slice(0, limit); // Limit final results

    console.log(`Combined transaction history: ${swapTransactions.length} swaps + ${transferTransactions.length} transfers = ${allTransactions.length} total`);
    
    return {
      data: {
        items: allTransactions,
        has_next: allTransactions.length >= limit,
      },
      success: true,
    };
    
  } catch (error: any) {
    console.error('Error fetching comprehensive transaction history:', error);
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

  console.log(`🔄 Grouping ${swaps.length} swaps for tx: ${txHash.slice(0, 8)}...`);
  swaps.forEach((swap, i) => {
    console.log(`  ${i + 1}. ${swap.base.symbol} → ${swap.quote.symbol}`);
  });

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
        symbol: swap.quote.symbol || 'Unknown',
        address: swap.quote.address,
        decimals: swap.quote.decimals || 9,
        totalChange: 0,
        price: swap.quote.price || swap.quote_price || 0,
      });
    }
    tokenBalanceChanges.get(quoteKey)!.totalChange += (swap.quote.change_amount || 0);

    // Process base token (to/from)
    const baseKey = swap.base.address;
    if (!tokenBalanceChanges.has(baseKey)) {
      tokenBalanceChanges.set(baseKey, {
        symbol: swap.base.symbol || 'Unknown',
        address: swap.base.address,
        decimals: swap.base.decimals || 9,
        totalChange: 0,
        price: swap.base.price || swap.base_price || 0,
      });
    }
    tokenBalanceChanges.get(baseKey)!.totalChange += (swap.base.change_amount || 0);
  });

  // Find significant net changes (filter out dust/routing tokens)
  const significantChanges = Array.from(tokenBalanceChanges.values()).filter(change => {
    const uiAmount = Math.abs(change.totalChange) / Math.pow(10, change.decimals || 9);
    const price = change.price || 0;
    const usdValue = uiAmount * price;
    
    // More lenient filtering - consider changes worth more than $0.001 USD OR if price is missing
    const isSignificant = usdValue > 0.001 || price === 0 || uiAmount > 0.0001;
    
    console.log(`Token ${change.symbol}: uiAmount=${uiAmount}, price=${price}, usdValue=${usdValue}, significant=${isSignificant}`);
    return isSignificant;
  });

  if (significantChanges.length < 2) {
    console.log(`⚠️ Not enough significant changes (${significantChanges.length}), using first swap`);
    return swaps[0];
  }

  // Find the input (negative change) and output (positive change)
  const inputToken = significantChanges.find(change => change.totalChange < 0);
  const outputToken = significantChanges.find(change => change.totalChange > 0);

  if (!inputToken || !outputToken) {
    console.log(`⚠️ Could not find input/output tokens, using first swap`);
    return swaps[0];
  }

  console.log(`✅ Net intent: ${inputToken.symbol} → ${outputToken.symbol}`);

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