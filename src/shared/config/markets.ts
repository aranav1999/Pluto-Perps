/**
 * Centralized market configuration for supported perpetual markets
 * Market indices must match the official Drift Protocol SDK configuration
 * Source: @drift-labs/sdk/src/constants/perpMarkets.ts (MainnetPerpMarkets)
 */

export interface SupportedMarket {
  symbol: string;
  marketIndex: number;
  baseAssetSymbol: string;
}

/**
 * Official market indices from Drift Protocol SDK
 * These indices MUST match the on-chain market configuration
 */
export const SUPPORTED_MARKET_INDICES: SupportedMarket[] = [
  { symbol: 'SOL-PERP', marketIndex: 0, baseAssetSymbol: 'SOL' },
  { symbol: 'BTC-PERP', marketIndex: 1, baseAssetSymbol: 'BTC' },
  { symbol: 'ETH-PERP', marketIndex: 2, baseAssetSymbol: 'ETH' },
  { symbol: '1MBONK-PERP', marketIndex: 4, baseAssetSymbol: '1MBONK' },
  { symbol: 'BNB-PERP', marketIndex: 8, baseAssetSymbol: 'BNB' },
  { symbol: 'SUI-PERP', marketIndex: 9, baseAssetSymbol: 'SUI' },
  { symbol: 'XRP-PERP', marketIndex: 13, baseAssetSymbol: 'XRP' },
  { symbol: 'WIF-PERP', marketIndex: 23, baseAssetSymbol: 'WIF' },
  { symbol: 'TAO-PERP', marketIndex: 26, baseAssetSymbol: 'TAO' },
  { symbol: 'HYPE-PERP', marketIndex: 59, baseAssetSymbol: 'HYPE' },
] as const;

/**
 * Array of all supported market indices for DriftClient configuration
 */
export const SUPPORTED_PERP_MARKET_INDICES = SUPPORTED_MARKET_INDICES.map(m => m.marketIndex);

/**
 * Symbol to market index lookup map
 */
export const SYMBOL_TO_MARKET_INDEX: Record<string, number> = SUPPORTED_MARKET_INDICES.reduce(
  (acc, market) => {
    acc[market.symbol] = market.marketIndex;
    acc[market.baseAssetSymbol] = market.marketIndex; // Also support base asset lookups
    return acc;
  },
  {} as Record<string, number>
);

/**
 * Market index to symbol lookup map
 */
export const MARKET_INDEX_TO_SYMBOL: Record<number, string> = SUPPORTED_MARKET_INDICES.reduce(
  (acc, market) => {
    acc[market.marketIndex] = market.symbol;
    return acc;
  },
  {} as Record<number, string>
);

/**
 * Market index to base asset symbol lookup map
 */
export const MARKET_INDEX_TO_BASE_SYMBOL: Record<number, string> = SUPPORTED_MARKET_INDICES.reduce(
  (acc, market) => {
    acc[market.marketIndex] = market.baseAssetSymbol;
    return acc;
  },
  {} as Record<number, string>
);

/**
 * Get market index by symbol (supports both full symbol and base asset)
 */
export function getMarketIndexBySymbol(symbol: string): number | undefined {
  return SYMBOL_TO_MARKET_INDEX[symbol];
}

/**
 * Get symbol by market index
 */
export function getSymbolByMarketIndex(marketIndex: number): string | undefined {
  return MARKET_INDEX_TO_SYMBOL[marketIndex];
}

/**
 * Get base asset symbol by market index
 */
export function getBaseSymbolByMarketIndex(marketIndex: number): string | undefined {
  return MARKET_INDEX_TO_BASE_SYMBOL[marketIndex];
}

/**
 * Check if a market index is supported
 */
export function isSupportedMarketIndex(marketIndex: number): boolean {
  return SUPPORTED_PERP_MARKET_INDICES.includes(marketIndex);
}

/**
 * Check if a symbol is supported
 */
export function isSupportedSymbol(symbol: string): boolean {
  return symbol in SYMBOL_TO_MARKET_INDEX;
} 