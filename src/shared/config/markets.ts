/**
 * Centralized market configuration for supported perpetual markets
 * Market indices must match the official Drift Protocol SDK configuration
 * Source: @drift-labs/sdk/src/constants/perpMarkets.ts (MainnetPerpMarkets)
 */

export interface SupportedMarket {
  symbol: string;
  marketIndex: number;
  baseAssetSymbol: string;
  maintenanceMarginRatio: number; // Maintenance margin ratio (e.g., 0.03 for 3%)
}

/**
 * Official market indices from Drift Protocol SDK
 * These indices MUST match the on-chain market configuration
 * Maintenance margin ratios from official Drift Protocol documentation
 */
export const SUPPORTED_MARKET_INDICES: SupportedMarket[] = [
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

/**
 * Get maintenance margin ratio by market index
 */
export function getMaintenanceMarginRatio(marketIndex: number): number {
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

    console.log("--------------------------------");
    console.log("oraclePrice", oraclePrice);
    console.log("netUsdBalance", netUsdBalance);
    console.log("orderValue", orderValue);
    console.log("isLong", isLong);
    console.log("marketIndex", marketIndex);
    console.log("--------------------------------");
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

    console.log("--------------------------------");
    console.log("liquidationPrice", liquidationPrice);
    console.log("referencePrice", referencePrice);
    console.log("numerator", numerator);
    console.log("denominator", denominator);
    console.log("maintenanceMarginRatio", maintenanceMarginRatio);
    console.log("--------------------------------");
    // Validate result
    if (!isFinite(liquidationPrice) || liquidationPrice <= 0) {
      console.warn('⚠️ Invalid liquidation price result:', {
        liquidationPrice,
        referencePrice,
        numerator,
        denominator,
        maintenanceMarginRatio,
        inputs: { oraclePrice, netUsdBalance, orderValue, isLong, marketIndex }
      });
      return null;
    }

    console.log('✅ Liquidation price calculated:', {
      marketIndex,
      oraclePrice,
      referencePrice,
      netUsdBalance,
      orderValue,
      maintenanceMarginRatio: `${(maintenanceMarginRatio * 100).toFixed(2)}%`,
      maintenanceMarginRequirement,
      isLong,
      liquidationPrice,
      formula: isLong 
        ? `${referencePrice.toFixed(2)} - ((${netUsdBalance.toFixed(2)} - ${maintenanceMarginRequirement.toFixed(2)}) / ${denominator.toFixed(6)})`
        : `${referencePrice.toFixed(2)} + ((${netUsdBalance.toFixed(2)} - ${maintenanceMarginRequirement.toFixed(2)}) / ${denominator.toFixed(6)})`
    });

    return liquidationPrice;

  } catch (error) {
    console.error('❌ Error calculating liquidation price:', error);
    return null;
  }
} 