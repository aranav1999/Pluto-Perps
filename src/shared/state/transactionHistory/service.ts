import { TransactionHistoryResponse } from './types';
import { HELIUS_API_KEY, HELIUS_STAKED_API_KEY, BIRDEYE_API_KEY } from '@env';
import { getBaseSymbolByMarketIndex } from '@/shared/config/markets';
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
 * Check if a transfer should be filtered out (too small or system-generated)
 */
const shouldFilterSmallTransfer = (transferData: any): boolean => {
  // Filter out very small SOL transfers (likely fees/rent)
  if (transferData.transferType === 'SOL') {
    const solAmount = transferData.ui_amount || 0;
    if (Math.abs(solAmount) < 0.001) { // Less than 0.001 SOL
      console.log(`🚫 Filtering out small SOL transfer: ${solAmount} SOL`);
      return true;
    }
  }

  // Filter out very small token transfers (likely dust)
  if (transferData.transferType === 'TOKEN') {
    const tokenAmount = transferData.ui_amount || 0;
    if (Math.abs(tokenAmount) < 0.0001) { // Very small token amounts
      console.log(`🚫 Filtering out small token transfer: ${tokenAmount} ${transferData.symbol}`);
      return true;
    }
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
    
    // Convert Helius transactions to Birdeye-compatible format for ONLY direct transfers
    const transferTransactions = data
      .filter((tx: any) => {
        // STRICT FILTERING: Only include direct transfers
        const hasNativeTransfers = tx.nativeTransfers && tx.nativeTransfers.length > 0;
        const hasTokenTransfers = tx.tokenTransfers && tx.tokenTransfers.length > 0;
        
        // Exclude ANY transaction that has swap events
        const hasSwapEvents = tx.events?.swap;
        if (hasSwapEvents) {
          return false;
        }
        
        // Exclude transactions with multiple operations (likely complex transactions)
        const hasMultipleTokenTransfers = tx.tokenTransfers && tx.tokenTransfers.length > 1;
        const hasMultipleNativeTransfers = tx.nativeTransfers && tx.nativeTransfers.length > 1;
        if (hasMultipleTokenTransfers || hasMultipleNativeTransfers) {
          console.log(`🚫 Filtering out multi-transfer transaction: ${tx.signature}`);
          return false;
        }
        
        // Exclude transactions with other complex events
        if (tx.events && Object.keys(tx.events).length > 0) {
          console.log(`🚫 Filtering out transaction with events: ${Object.keys(tx.events).join(', ')}`);
          return false;
        }
        
        // Only include if it's PURELY a transfer (native OR token, not both)
        const isPureTransfer = (hasNativeTransfers && !hasTokenTransfers) || 
                              (!hasNativeTransfers && hasTokenTransfers);
        
        if (!isPureTransfer) {
          console.log(`🚫 Filtering out mixed transfer transaction: ${tx.signature}`);
          return false;
        }
        
        // Additional check: ensure it's a simple transfer transaction
        const instructionCount = tx.instructions ? tx.instructions.length : 0;
        if (instructionCount > 3) { // Simple transfers should have very few instructions
          console.log(`🚫 Filtering out complex transaction with ${instructionCount} instructions: ${tx.signature}`);
          return false;
        }
        
        return true;
      })
      .map((tx: any) => convertHeliusToTransferTransaction(tx, walletAddress))
      .filter(Boolean); // Remove null values

    console.log(`Helius transfers fetched: ${data.length}, after strict filtering: ${transferTransactions.length}`);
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
    const { signature, timestamp, nativeTransfers, tokenTransfers, description, type } = heliusTransaction;
    
    // Additional strict filtering based on transaction type and description
    if (type && type !== 'TRANSFER' && type !== 'transfer') {
      console.log(`🚫 Filtering out non-transfer type: ${type}`);
      return null;
    }
    
    // Filter out transactions that are clearly system-generated or part of other operations
    if (description) {
      const desc = description.toLowerCase();
      
      // Filter out common system transactions
      if (desc.includes('create account') || 
          desc.includes('system program') ||
          desc.includes('rent exemption') ||
          desc.includes('account creation') ||
          desc.includes('initialize account') ||
          desc.includes('swap') ||
          desc.includes('exchange') ||
          desc.includes('trade') ||
          desc.includes('pool') ||
          desc.includes('stake') ||
          desc.includes('unstake') ||
          desc.includes('claim') ||
          desc.includes('harvest') ||
          desc.includes('withdraw') ||
          desc.includes('deposit') ||
          desc.includes('mint') ||
          desc.includes('burn') ||
          desc.includes('close account') ||
          desc.includes('token program') ||
          desc.includes('associated token')) {
        console.log(`🚫 Filtering out system/operation transaction: ${description}`);
        return null;
      }
    }
    
    // Handle SOL transfers
    if (nativeTransfers && nativeTransfers.length > 0) {
      const transfer = nativeTransfers[0];
      const isSender = transfer.fromUserAccount === walletAddress;
      const amount = transfer.amount;
      const fromAddress = transfer.fromUserAccount;
      const toAddress = transfer.toUserAccount;
      const solAmount = amount / 1_000_000_000;
      
      // Filter out very small SOL transfers (fees, rent, etc.)
      if (Math.abs(solAmount) < 0.00001) {
        console.log(`🚫 Filtering out small SOL transfer: ${solAmount} SOL`);
        return null;
      }
      
      // Additional check: ensure this is a direct transfer between two accounts
      if (!fromAddress || !toAddress || fromAddress === toAddress) {
        console.log(`🚫 Filtering out invalid transfer addresses`);
        return null;
      }
      
      // Filter out transfers to/from known system accounts
      const systemAccounts = [
        '11111111111111111111111111111111', // System Program
        'SysvarRent111111111111111111111111111111111', // Rent Sysvar
        'SysvarC1ock11111111111111111111111111111111', // Clock Sysvar
        'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', // Token Program
        'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', // Associated Token Program
      ];
      
      if (systemAccounts.includes(fromAddress) || systemAccounts.includes(toAddress)) {
        console.log(`🚫 Filtering out transfer to/from system account`);
        return null;
      }
      
      console.log(`✅ Direct SOL transfer: ${isSender ? 'SENT' : 'RECEIVED'} ${solAmount} SOL`);
      
      return {
        quote: {
          symbol: isSender ? 'Unknown' : 'SOL',
          decimals: 9,
          address: 'So11111111111111111111111111111111111111112',
          amount: amount,
          type: 'transfer',
          type_swap: isSender ? 'from' : 'to',
          ui_amount: solAmount,
          price: 0, // Price will be filled in by token service
          nearest_price: 0,
          change_amount: isSender ? -amount : amount,
          ui_change_amount: isSender ? -solAmount : solAmount
        },
        base: {
          symbol: isSender ? 'SOL' : 'Unknown',
          decimals: 9,
          address: 'So11111111111111111111111111111111111111112',
          amount: amount,
          type: 'transfer',
          type_swap: isSender ? 'from' : 'to',
          ui_amount: solAmount,
          price: 0,
          nearest_price: 0,
          change_amount: isSender ? -amount : amount,
          ui_change_amount: isSender ? -solAmount : solAmount
        },
        base_price: 0,
        quote_price: 0,
        tx_hash: signature,
        source: 'direct_transfer',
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
      const tokenAmount = amount / Math.pow(10, decimals);
      
      // Filter out very small token transfers (dust)
      if (Math.abs(tokenAmount) < 0.00001) {
        console.log(`🚫 Filtering out small token transfer: ${tokenAmount} ${transfer.symbol}`);
        return null;
      }
      
      // Additional check: ensure this is a direct transfer between two accounts
      if (!fromAddress || !toAddress || fromAddress === toAddress) {
        console.log(`🚫 Filtering out invalid token transfer addresses`);
        return null;
      }
      
      // Filter out known system tokens or wrapped tokens that are often used in complex operations
      const systemTokens = [
        'So11111111111111111111111111111111111111112', // Wrapped SOL
      ];
      
      if (systemTokens.includes(transfer.mint)) {
        console.log(`🚫 Filtering out system token transfer: ${transfer.symbol}`);
        return null;
      }
      
      console.log(`✅ Direct token transfer: ${isSender ? 'SENT' : 'RECEIVED'} ${tokenAmount} ${transfer.symbol || 'Token'}`);
      
      return {
        quote: {
          symbol: transfer.symbol || 'Token',
          decimals: decimals,
          address: transfer.mint,
          amount: amount,
          type: 'transfer',
          type_swap: isSender ? 'from' : 'to',
          ui_amount: tokenAmount,
          price: 0,
          nearest_price: 0,
          change_amount: isSender ? -amount : amount,
          ui_change_amount: isSender ? -tokenAmount : tokenAmount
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
        source: 'direct_transfer',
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
 * Fetch Drift perp positions/trades from the Drift API
 * This fetches filled trades/positions history rather than pending orders
 */
const fetchDriftPerpPositions = async (
  accountId: string,
  limit: number = 30
): Promise<any[]> => {
  try {
    console.log('Fetching Drift perp positions/trades...');
    
    // Use the accountId from drift service user object instead of wallet address
    const url = `https://data.api.drift.trade/user/${accountId}/positions`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Drift API error: ${response.status} - ${response.statusText}`);
    }

    const data = await response.json();
    
    if (!data.success || !Array.isArray(data.records)) {
      console.warn('Drift API returned unsuccessful response or invalid data format');
      return [];
    }

    // Convert Drift positions to BirdeyeTransaction format for compatibility
    const convertedPositions = data.records
      .slice(0, limit) // Apply limit
      .map((position: any) => convertDriftPositionToBirdeyeTransaction(position));
    
    console.log(`Drift perp positions fetched: ${data.records.length}, converted: ${convertedPositions.length}`);
    return convertedPositions;
    
  } catch (error: any) {
    console.error('Error fetching Drift perp positions:', error);
    return []; // Return empty array instead of throwing to allow graceful fallback
  }
};

/**
 * Fetch Drift perp orders from the Drift API (legacy function for backward compatibility)
 * @deprecated Use fetchDriftPerpPositions for trade history instead
 */
const fetchDriftPerpOrders = async (
  walletAddress: string,
  limit: number = 30
): Promise<any[]> => {
  try {
    console.log('Fetching Drift perp orders...');
    
    // Use the Drift API to fetch perp orders
    const url = `https://data.api.drift.trade/user/${walletAddress}/orders/perp`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Drift API error: ${response.status} - ${response.statusText}`);
    }

    const data = await response.json();
    
    if (!data.success || !Array.isArray(data.records)) {
      console.warn('Drift API returned unsuccessful response or invalid data format');
      return [];
    }

    // Convert Drift orders to BirdeyeTransaction format for compatibility
    const convertedOrders = data.records
      .slice(0, limit) // Apply limit
      .map((order: any) => convertDriftOrderToBirdeyeTransaction(order));
    
    console.log(`Drift perp orders fetched: ${data.records.length}, converted: ${convertedOrders.length}`);
    return convertedOrders;
    
  } catch (error: any) {
    console.error('Error fetching Drift perp orders:', error);
    return []; // Return empty array instead of throwing to allow graceful fallback
  }
};

/**
 * Convert Drift position/trade data to BirdeyeTransaction format for UI compatibility
 * This is used for the /user/{accountId}/positions endpoint which returns filled trades
 */
export const convertDriftPositionToBirdeyeTransaction = (driftPosition: any): any => {
  // Extract relevant information from Drift position data
  const {
    ts,
    txSig,
    slot,
    baseAssetAmountFilled,
    quoteAssetAmountFilled,
    takerOrderDirection,
    makerOrderDirection,
    existingPositionDirection, // Add this field for better direction detection
    positionDirection, // Alternative field name
    direction, // Another possible field name
    symbol,
    action,
    actionExplanation,
    oraclePrice,
    marketIndex,
    marketType,
    takerFee,
    makerRebate,
    fillerReward,
    userFee,
    fillRecordId,
    taker,
    maker,
    takerOrderId,
    makerOrderId,
    baseClosedForPnl,
    quoteAssetAmountSurplus
  } = driftPosition;

  // Parse the symbol to get the base currency (e.g., "SOL-PERP" -> "SOL")
  const baseSymbol = symbol ? symbol.replace('-PERP', '').replace('-SPOT', '') : 'UNKNOWN';
  
  // Convert direction to human-readable - prioritize takerOrderDirection over makerOrderDirection
  const actualDirection = existingPositionDirection || 
                          positionDirection || 
                          direction || 
                          takerOrderDirection || 
                          makerOrderDirection;
  
  const directionText = actualDirection === 'long' ? 'LONG' : 'SHORT';
  
  // Calculate actual fill price
  const fillPrice = (baseAssetAmountFilled && parseFloat(baseAssetAmountFilled) > 0) 
    ? parseFloat(quoteAssetAmountFilled) / parseFloat(baseAssetAmountFilled)
    : (oraclePrice ? parseFloat(oraclePrice) : 0);

  // Create description based on action
  const getActionDescription = (action: string, actionExplanation: string): string => {
    if (actionExplanation) {
      switch (actionExplanation) {
        case 'orderFilledWithMatchJit': return 'JIT Order Fill';
        case 'orderFilledWithAmm': return 'AMM Order Fill';
        case 'orderFilledWithMatch': return 'Matched Order Fill';
        default: return actionExplanation;
      }
    }
    return action === 'fill' ? 'Order Filled' : (action || 'Trade');
  };

  // Create a BirdeyeTransaction-compatible object
  return {
    // Core transaction data
    tx_hash: txSig || `drift_position_${fillRecordId}`,
    block_unix_time: ts || Math.floor(Date.now() / 1000), // ts is already in seconds
    
    // Add proper timestamp for UI
    timestamp: ts ? ts * 1000 : Date.now(), // Convert seconds to milliseconds
    
    // Source identification
    source: 'Drift Protocol',
    tx_type: 'perp_order',
    
    // Transaction description
    description: `${getActionDescription(action, actionExplanation)} - ${symbol} ${directionText}`,
    
    // Base and quote token info (for perp trades, base is the market token, quote is USD)
    base: {
      address: '', // Perp trades don't have token addresses like spot transactions
      symbol: baseSymbol,
      name: `${baseSymbol} Perpetual`,
      decimals: 9
    },
    quote: {
      address: '',
      symbol: 'USD',
      name: 'USD',
      decimals: 6
    },
    
    // Transaction amounts (API returns decimal strings)
    base_amount: baseAssetAmountFilled ? Math.abs(parseFloat(baseAssetAmountFilled)) : 0,
    quote_amount: quoteAssetAmountFilled ? Math.abs(parseFloat(quoteAssetAmountFilled)) : 0,
    
    // For positions, filled amounts are the actual amounts
    base_amount_filled: baseAssetAmountFilled ? Math.abs(parseFloat(baseAssetAmountFilled)) : 0,
    quote_amount_filled: quoteAssetAmountFilled ? Math.abs(parseFloat(quoteAssetAmountFilled)) : 0,
    
    // Price data
    price_in_usd: fillPrice,
    
    // Additional Drift-specific data (map positions fields to match UI expectations)
    drift_data: {
      fillRecordId,
      slot,
      marketIndex,
      marketType,
      action,
      actionExplanation,
      direction: actualDirection, // Use the correct direction from priority order
      orderType: action === 'fill' ? 'market' : 'unknown', // Positions are filled orders, likely market orders
      status: 'filled', // Positions are always filled
      orderId: takerOrderId,
      userOrderId: takerOrderId,
      // Keep all direction fields for debugging and reference
      takerOrderDirection,
      makerOrderDirection,
      existingPositionDirection,
      positionDirection,
      rawDirection: direction,
      takerOrderId,
      makerOrderId,
      taker,
      maker,
      oraclePrice: oraclePrice ? parseFloat(oraclePrice) : null,
      takerFee: takerFee ? parseFloat(takerFee) : null,
      makerRebate: makerRebate ? parseFloat(makerRebate) : null,
      userFee: userFee ? parseFloat(userFee) : null,
      fillerReward: fillerReward ? parseFloat(fillerReward) : null,
      baseClosedForPnl: baseClosedForPnl ? parseFloat(baseClosedForPnl) : null,
      quoteAssetAmountSurplus: quoteAssetAmountSurplus ? parseFloat(quoteAssetAmountSurplus) : null,
    },
    
    // Enriched data for UI compatibility (keep PERP_ORDER format for UI)
    enrichedType: 'PERP_ORDER',
    enrichedData: {
      direction: actualDirection === 'long' ? 'IN' : 'OUT', // Long = buying/IN, Short = selling/OUT
      inputSymbol: actualDirection === 'long' ? 'USD' : baseSymbol,
      outputSymbol: actualDirection === 'long' ? baseSymbol : 'USD',
      orderDetails: {
        type: getActionDescription(action, actionExplanation),
        status: action === 'fill' ? 'filled' : (action || 'unknown'),
        lastActionStatus: 'filled', // Positions are always filled trades
        direction: directionText,
        amount: baseAssetAmountFilled ? Math.abs(parseFloat(baseAssetAmountFilled)) : 0,
        amountFilled: baseAssetAmountFilled ? Math.abs(parseFloat(baseAssetAmountFilled)) : 0,
        quoteAmountFilled: quoteAssetAmountFilled ? Math.abs(parseFloat(quoteAssetAmountFilled)) : 0,
        price: fillPrice,
        marketSymbol: symbol
      }
    }
  };
};

/**
 * Convert Drift order to BirdeyeTransaction format for UI compatibility
 */
export const convertDriftOrderToBirdeyeTransaction = (driftOrder: any): any => {
  // Extract relevant information from Drift order
  const {
    orderId,
    userOrderId,
    marketIndex,
    marketType,
    direction,
    baseAssetAmount,
    quoteAssetAmount,
    price,
    status,
    orderType,
    slot,
    ts,
    txSig,
    fillStatus,
    explanation,
    auctionStartPrice,
    auctionEndPrice,
    triggerPrice,
    triggerCondition,
    reduceOnly,
    postOnly,
    immediateOrCancel,
    maxTs,
    oracleOffset
  } = driftOrder;

  // Determine the token symbol based on market index using centralized mapping
  const getMarketSymbol = (marketIndex: number): string => {
    // Use centralized market mapping for supported markets
    const baseSymbol = getBaseSymbolByMarketIndex(marketIndex);
    if (baseSymbol) {
      return baseSymbol;
    }

    // Fallback for unsupported markets (legacy mapping for backwards compatibility)
    const legacyMarketMap: Record<number, string> = {
      3: 'APT',
      5: 'AVAX', // Note: was POL in SDK but keeping legacy for transaction history
      6: 'MATIC',
      7: 'OP',
      10: 'JTO',
      11: 'RENDER',
      12: 'JUP',
      14: 'HNT',
      15: 'INJ',
      16: 'LINK',
      17: 'RLB',
      18: 'PYTH',
      19: 'TIA',
      20: 'JTO',
      21: 'WEN',
      22: 'TNSR'
    };
    return legacyMarketMap[marketIndex] || 'UNKNOWN';
  };

  const marketSymbol = getMarketSymbol(marketIndex);
  
  // Convert direction to human-readable
  const directionText = direction === 'long' ? 'LONG' : 'SHORT';
  
  // Convert order type to human-readable
  const getOrderTypeText = (type: string): string => {
    switch (type) {
      case 'market': return 'Market';
      case 'limit': return 'Limit';
      case 'triggerMarket': return 'Stop Market';
      case 'triggerLimit': return 'Stop Limit';
      case 'oracle': return 'Oracle';
      default: return type || 'Unknown';
    }
  };

  // Convert status to description
  const getStatusDescription = (status: string, fillStatus?: string, explanation?: string): string => {
    if (explanation) return explanation;
    if (fillStatus) return fillStatus;
    
    switch (status) {
      case 'open': return 'Open Order';
      case 'filled': return 'Filled';
      case 'cancelled': return 'Cancelled';
      case 'canceled': return 'Cancelled';
      default: return status || 'Unknown';
    }
  };

  // Create a BirdeyeTransaction-compatible object
  return {
    // Core transaction data
    tx_hash: txSig || `drift_order_${orderId}`,
    block_unix_time: ts || Math.floor(Date.now() / 1000), // ts is already in seconds
    
    // Add proper timestamp for UI
    timestamp: ts ? ts * 1000 : Date.now(), // Convert seconds to milliseconds
    
    // Source identification
    source: 'Drift Protocol',
    tx_type: 'perp_order',
    
    // Transaction description
    description: `${getOrderTypeText(orderType)} ${getStatusDescription(status, fillStatus, explanation)} - ${marketSymbol}-PERP`,
    
    // Base and quote token info (for perp orders, base is the market token, quote is typically USD)
    base: {
      address: '', // Perp orders don't have token addresses like spot transactions
      symbol: marketSymbol,
      name: `${marketSymbol} Perpetual`,
      decimals: 9
    },
    quote: {
      address: '',
      symbol: 'USD',
      name: 'USD',
      decimals: 6
    },
    
    // Transaction amounts (API already returns decimal strings, no division needed)
    base_amount: baseAssetAmount ? Math.abs(parseFloat(baseAssetAmount)) : 0,
    quote_amount: quoteAssetAmount ? Math.abs(parseFloat(quoteAssetAmount)) : 0,
    
    // Use filled amounts for better accuracy (actual executed amounts)
    base_amount_filled: driftOrder.baseAssetAmountFilled ? Math.abs(parseFloat(driftOrder.baseAssetAmountFilled)) : 0,
    quote_amount_filled: driftOrder.quoteAssetAmountFilled ? Math.abs(parseFloat(driftOrder.quoteAssetAmountFilled)) : 0,
    
    // Price data (API already returns decimal strings)
    price_in_usd: price && parseFloat(price) > 0 ? parseFloat(price) : 
                  (driftOrder.quoteAssetAmountFilled && driftOrder.baseAssetAmountFilled && parseFloat(driftOrder.baseAssetAmountFilled) > 0) ?
                  parseFloat(driftOrder.quoteAssetAmountFilled) / parseFloat(driftOrder.baseAssetAmountFilled) :
                  (driftOrder.auctionStartPrice ? parseFloat(driftOrder.auctionStartPrice) : null),
    
    // Additional Drift-specific data
    drift_data: {
      orderId,
      userOrderId,
      marketIndex,
      marketType,
      direction,
      orderType,
      status,
      fillStatus,
      explanation,
      slot,
      triggerPrice: triggerPrice ? parseFloat(triggerPrice) : null,
      triggerCondition,
      reduceOnly,
      postOnly,
      immediateOrCancel,
      auctionStartPrice: auctionStartPrice ? parseFloat(auctionStartPrice) : null,
      auctionEndPrice: auctionEndPrice ? parseFloat(auctionEndPrice) : null,
    },
    
    // Enriched data for UI compatibility
    enrichedType: 'PERP_ORDER',
    enrichedData: {
      direction: direction === 'long' ? 'IN' : 'OUT', // Long = buying/IN, Short = selling/OUT
      inputSymbol: direction === 'long' ? 'USD' : marketSymbol,
      outputSymbol: direction === 'long' ? marketSymbol : 'USD',
      orderDetails: {
        type: getOrderTypeText(orderType),
        status: getStatusDescription(status, fillStatus, explanation),
        lastActionStatus: driftOrder.lastActionStatus, // Add the original lastActionStatus field
        amount: baseAssetAmount ? Math.abs(parseFloat(baseAssetAmount)) : 0,
        amountFilled: driftOrder.baseAssetAmountFilled ? Math.abs(parseFloat(driftOrder.baseAssetAmountFilled)) : 0,
        quoteAmountFilled: driftOrder.quoteAssetAmountFilled ? Math.abs(parseFloat(driftOrder.quoteAssetAmountFilled)) : 0,
        price: price && parseFloat(price) > 0 ? parseFloat(price) : 
               (driftOrder.quoteAssetAmountFilled && driftOrder.baseAssetAmountFilled && parseFloat(driftOrder.baseAssetAmountFilled) > 0) ?
               parseFloat(driftOrder.quoteAssetAmountFilled) / parseFloat(driftOrder.baseAssetAmountFilled) :
               (driftOrder.auctionStartPrice ? parseFloat(driftOrder.auctionStartPrice) : null),
        marketSymbol: `${marketSymbol}-PERP`
      }
    }
  };
};

/**
 * Fetch comprehensive transaction history combining swaps and transfers
 */
export const fetchWalletTransactionHistory = async (
  walletAddress: string,
  limit: number = 50,
  offset: number = 0,
  dataSource: 'wallet' | 'perps' = 'wallet',
  accountId?: string // Optional accountId for perps transactions
): Promise<TransactionHistoryResponse> => {
  try {
    console.log(`Fetching ${dataSource} transaction history for wallet: ${walletAddress}, limit: ${limit}, offset: ${offset}`);
    
    if (dataSource === 'perps') {
      // Use accountId if provided, otherwise fall back to walletAddress
      const identifier = accountId || walletAddress;
      console.log(`Using identifier for perps: ${identifier} ${accountId ? '(accountId)' : '(walletAddress fallback)'}`);
      
      // Fetch Drift perp positions/trades for history
      const perpPositions = await fetchDriftPerpPositions(identifier, limit + offset);
      
      // Apply pagination by slicing the results
      const paginatedPositions = perpPositions.slice(offset, offset + limit);
      const hasMore = perpPositions.length > offset + limit;
      
      console.log(`Drift perp positions: ${perpPositions.length} total, returning ${paginatedPositions.length} (offset: ${offset})`);
      
      return {
        data: {
          items: paginatedPositions,
          has_next: hasMore,
        },
        success: true,
      };
    }
    
    // Default: fetch wallet transactions (swaps and transfers)
    // For pagination, we need to adjust our approach since APIs might have different pagination methods
    // For now, we'll fetch more data and skip the offset locally
    const adjustedLimit = limit + offset;
    
    // Fetch both swaps and transfers in parallel
    const [swapTransactions, transferTransactions] = await Promise.all([
      fetchBirdeyeSwapTransactions(walletAddress, Math.floor(adjustedLimit * 0.7)), // 70% for swaps
      fetchHeliusTransferTransactions(walletAddress, Math.floor(adjustedLimit * 0.3)) // 30% for transfers
    ]);

    // Combine and sort by timestamp
    const allTransactions = [...swapTransactions, ...transferTransactions]
      .sort((a, b) => b.block_unix_time - a.block_unix_time);

    // Apply pagination by slicing the results
    const paginatedTransactions = allTransactions.slice(offset, offset + limit);
    const hasMore = allTransactions.length > offset + limit;

    console.log(`Combined transaction history: ${swapTransactions.length} swaps + ${transferTransactions.length} transfers = ${allTransactions.length} total, returning ${paginatedTransactions.length} (offset: ${offset})`);
    
    return {
      data: {
        items: paginatedTransactions,
        has_next: hasMore,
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