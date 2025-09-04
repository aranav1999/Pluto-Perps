/**
 * Dynamic market configuration for Drift Protocol
 * Now supports all available markets dynamically discovered from the API and SDK
 * Maintains backward compatibility with hardcoded markets as fallback
 * Source: Drift API and SDK dynamic discovery
 */

import { dynamicMarketService, DynamicMarketInfo } from '../services/dynamicMarketService';

export interface SupportedMarket {
  symbol: string;
  marketIndex: number;
  baseAssetSymbol: string;
  maintenanceMarginRatio: number; // Maintenance margin ratio (e.g., 0.03 for 3%)
}

/**
 * Fallback market indices for when dynamic discovery fails
 * These are major markets that should always be available
 * Maintenance margin ratios from official Drift Protocol documentation
 */
export const FALLBACK_MARKET_INDICES: SupportedMarket[] = [
  { symbol: 'SOL-PERP', marketIndex: 0, baseAssetSymbol: 'SOL', maintenanceMarginRatio: 0.0066 }, // 0.66%
  { symbol: 'BTC-PERP', marketIndex: 1, baseAssetSymbol: 'BTC', maintenanceMarginRatio: 0.0066 }, // 0.66%
  { symbol: 'ETH-PERP', marketIndex: 2, baseAssetSymbol: 'ETH', maintenanceMarginRatio: 0.0066 }, // 0.66%
  { symbol: '1MBONK-PERP', marketIndex: 4, baseAssetSymbol: '1MBONK', maintenanceMarginRatio: 0.05 }, // 5.00%
  { symbol: 'BNB-PERP', marketIndex: 8, baseAssetSymbol: 'BNB', maintenanceMarginRatio: 0.05 }, // 5.00%
  { symbol: 'SUI-PERP', marketIndex: 9, baseAssetSymbol: 'SUI', maintenanceMarginRatio: 0.05 }, // 5.00%
  { symbol: 'XRP-PERP', marketIndex: 13, baseAssetSymbol: 'XRP', maintenanceMarginRatio: 0.065 }, // 6.50%
  { symbol: 'WIF-PERP', marketIndex: 23, baseAssetSymbol: 'WIF', maintenanceMarginRatio: 0.05 }, // 5.00%
  { symbol: 'TAO-PERP', marketIndex: 26, baseAssetSymbol: 'TAO', maintenanceMarginRatio: 0.10 }, // 10.00%
  { symbol: 'HYPE-PERP', marketIndex: 59, baseAssetSymbol: 'HYPE', maintenanceMarginRatio: 0.05 }, // 5.00%
] as const;

/**
 * Legacy export for backward compatibility - now uses fallback markets
 * @deprecated Use dynamicMarketService for all new implementations
 */
export const SUPPORTED_MARKET_INDICES = FALLBACK_MARKET_INDICES;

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
 * Now uses dynamic market service with fallback to hardcoded lookup
 */
export function getMarketIndexBySymbol(symbol: string): number | undefined {
  // Try dynamic service first
  const dynamicResult = dynamicMarketService.getMarketIndexBySymbol(symbol);
  if (dynamicResult !== undefined) {
    return dynamicResult;
  }
  
  // Fallback to static lookup for backward compatibility
  return SYMBOL_TO_MARKET_INDEX[symbol];
}

/**
 * Get symbol by market index
 * Now uses dynamic market service with fallback to hardcoded lookup
 */
export function getSymbolByMarketIndex(marketIndex: number): string | undefined {
  // Try dynamic service first
  const dynamicResult = dynamicMarketService.getSymbolByMarketIndex(marketIndex);
  if (dynamicResult !== undefined) {
    return dynamicResult;
  }
  
  // Fallback to static lookup for backward compatibility
  return MARKET_INDEX_TO_SYMBOL[marketIndex];
}

/**
 * Get base asset symbol by market index
 * Now uses dynamic market service with fallback to hardcoded lookup
 */
export function getBaseSymbolByMarketIndex(marketIndex: number): string | undefined {
  // Try dynamic service first
  const marketInfo = dynamicMarketService.getMarketInfo(marketIndex);
  if (marketInfo) {
    return marketInfo.baseAssetSymbol;
  }
  
  // Fallback to static lookup for backward compatibility
  return MARKET_INDEX_TO_BASE_SYMBOL[marketIndex];
}

/**
 * Check if a market index is supported
 * Now checks dynamic markets first, fallback to hardcoded list
 */
export function isSupportedMarketIndex(marketIndex: number): boolean {
  // Check dynamic service first
  const isActive = dynamicMarketService.isMarketActive(marketIndex);
  if (isActive) {
    return true;
  }
  
  // Fallback to static check for backward compatibility
  return SUPPORTED_PERP_MARKET_INDICES.includes(marketIndex);
}

/**
 * Check if a symbol is supported
 * Now checks dynamic markets first, fallback to hardcoded lookup
 */
export function isSupportedSymbol(symbol: string): boolean {
  // Check dynamic service first
  const marketIndex = dynamicMarketService.getMarketIndexBySymbol(symbol);
  if (marketIndex !== undefined && dynamicMarketService.isMarketActive(marketIndex)) {
    return true;
  }
  
  // Fallback to static check for backward compatibility
  return symbol in SYMBOL_TO_MARKET_INDEX;
}

/**
 * Get maintenance margin ratio by market index
 * Now uses dynamic market service with fallback to hardcoded lookup
 */
export function getMaintenanceMarginRatio(marketIndex: number): number {
  // Try dynamic service first
  const dynamicRatio = dynamicMarketService.getMaintenanceMarginRatio(marketIndex);
  if (dynamicRatio !== 0.05 || dynamicMarketService.getMarketInfo(marketIndex)) {
    return dynamicRatio;
  }
  
  // Fallback to static lookup for backward compatibility
  const market = SUPPORTED_MARKET_INDICES.find(m => m.marketIndex === marketIndex);
  if (!market) {
    console.warn(`⚠️ Unknown market index ${marketIndex}, using default 5% maintenance margin`);
    return 0.05; // Default 5% maintenance margin for unknown markets
  }
  return market.maintenanceMarginRatio;
}

/**
 * Constant slippage for reference price calculation (0.05%)
 */
const REFERENCE_PRICE_SLIPPAGE = 0.0005; // 0.05%

/**
 * Calculate liquidation price using custom formula
 * @param oraclePrice Current oracle price
 * @param netUsdBalance Net USD balance of the account (total account balance)
 * @param orderValue Order value (position size in USD)
 * @param isLong Whether it's a long position
 * @param marketIndex Market index to get maintenance margin ratio
 * @returns Calculated liquidation price
 */
export function calculateLiquidationPrice(
  oraclePrice: number,
  netUsdBalance: number,
  orderValue: number,
  isLong: boolean,
  marketIndex: number
): number | null {
  try {
    // Validate inputs
    if (!oraclePrice || oraclePrice <= 0 || !netUsdBalance || !orderValue || orderValue <= 0) {
      console.warn('⚠️ Invalid liquidation price calculation inputs:', {
        oraclePrice,
        netUsdBalance,
        orderValue,
        isLong,
        marketIndex
      });
      return null;
    }
    // Get maintenance margin ratio for this market
    const maintenanceMarginRatio = getMaintenanceMarginRatio(marketIndex);

    // Calculate reference price with slippage
    const referencePrice = isLong 
      ? oraclePrice * (1 + REFERENCE_PRICE_SLIPPAGE) // Oracle price + 0.05%
      : oraclePrice * (1 - REFERENCE_PRICE_SLIPPAGE); // Oracle price - 0.05%

    // Calculate maintenance margin requirement
    const maintenanceMarginRequirement = orderValue * maintenanceMarginRatio;

    // Calculate the numerator: Net USD Balance - Reference Price × Maintenance Margin
    const numerator = netUsdBalance - maintenanceMarginRequirement;

    // Calculate the denominator: Reference Price / Order Value
    const denominator = orderValue / referencePrice;

    // Calculate liquidation price based on position direction
    let liquidationPrice: number;
    
    if (isLong) {
      // For long: Liquidation Price = Reference Price - (numerator / denominator)
      liquidationPrice = referencePrice - (numerator / denominator);
    } else {
      // For short: Liquidation Price = Reference Price + (numerator / denominator)
      liquidationPrice = referencePrice + (numerator / denominator);
    }

    return liquidationPrice;

  } catch (error) {
    console.error('❌ Error calculating liquidation price:', error);
    return null;
  }
} 