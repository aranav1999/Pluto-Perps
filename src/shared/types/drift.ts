// New interface for the markets24h API response
export interface Markets24hApiResponse {
  data: Markets24hMarket[];
}

// Interface for the perpmarketaccounts API response
export interface PerpMarketAccountsApiResponse {
  result: PerpMarketAccount[];
}

export interface PerpMarketAccount {
  pubkey: string;
  amm: {
    oracle: string;
    // Add other AMM properties as needed
  };
  pnlPool: {
    scaledBalance: string;
    marketIndex: number;
    padding: number[];
  };
  name: number[]; // Array of ASCII codes that form the market name
  insuranceClaim: {
    revenueWithdrawSinceLastSettle: string;
    maxRevenueWithdrawPerPeriod: string;
    quoteMaxInsurance: string;
    quoteSettledInsurance: string;
    lastRevenueWithdrawTs: string;
  };
  unrealizedPnlMaxImbalance: string;
  expiryTs: string;
  expiryPrice: string;
  nextFillRecordId: string;
  nextFundingRateRecordId: string;
  nextCurveRecordId: string;
  imfFactor: number;
  unrealizedPnlImfFactor: number;
  liquidatorFee: number;
  ifLiquidationFee: number;
  marginRatioInitial: number;
  marginRatioMaintenance: number;
  unrealizedPnlInitialAssetWeight: number;
  unrealizedPnlMaintenanceAssetWeight: number;
  numberOfUsersWithBase: number;
  numberOfUsers: number;
  marketIndex: number;
  status: {
    active?: {};
    settlement?: {};
    reduceOnly?: {};
  };
  contractType: {
    perpetual?: {};
    prediction?: {};
  };
  contractTier: {
    a?: {};
    b?: {};
    c?: {};
    speculative?: {};
  };
  pausedOperations: number;
  quoteSpotMarketIndex: number;
  feeAdjustment: number;
  fuelBoostPosition: number;
  fuelBoostTaker: number;
  fuelBoostMaker: number;
  poolId: number;
  highLeverageMarginRatioInitial: number;
  highLeverageMarginRatioMaintenance: number;
  protectedMakerLimitPriceDivisor: number;
  protectedMakerDynamicDivisor: number;
  padding1: number;
  lastFillPrice: string;
  padding: number[];
}

export interface Markets24hMarket {
  marketType: {
    perp?: {};
    spot?: {};
  };
  marketIndex: number;
  symbol: string;
  baseVolume: number;
  quoteVolume: number;
  baseVolume30D: number;
  quoteVolume30D: number;
  price24hAgo: number;
  pricePercentChange: number;
  priceHigh: number;
  priceLow: number;
  avgFunding?: number;
  avgLongFunding?: number;
  avgShortFunding?: number;
  marketCap?: number;
  dailyVolumeIncreaseZScore: number;
}

// Updated DriftMarket interface to be compatible with transformed data
export interface DriftMarket {
  contract_index: number;
  ticker_id: string;
  base_currency: string;
  quote_currency: string;
  last_price: string;
  base_volume: string;
  quote_volume: string;
  high: string;
  low: string;
  product_type: string;
  open_interest: string;
  index_price: string;
  index_name: string;
  index_currency: string;
  start_timestamp: string;
  end_timestamp: string;
  funding_rate: string;
  next_funding_rate: string;
  next_funding_rate_timestamp: string;
  // New fields for 24h data from markets24h endpoint
  price_change_24h?: string;
  price_change_percent_24h?: string;
  open?: string;
  close?: string;
}

// Utility functions for perpmarketaccounts filtering
export function decodeMarketName(nameArray: number[]): string {
  return String.fromCharCode(...nameArray).replace(/\0/g, '').trim();
}

export function isValidMarket(market: PerpMarketAccount): boolean {
  // Filter out prediction markets
  if (market.contractType.prediction) {
    return false;
  }
  
  // Filter out settlement status markets
  if (market.status.settlement) {
    return false;
  }
  
  // Filter out reduce only markets
  if (market.status.reduceOnly) {
    return false;
  }
  
  return true;
}

export function getValidMarketIndices(perpMarkets: PerpMarketAccount[]): Set<number> {
  return new Set(
    perpMarkets
      .filter(isValidMarket)
      .map(market => market.marketIndex)
  );
}

// Utility function to transform markets24h API data to DriftMarket format
export function transformMarkets24hToDriftMarket(apiMarket: Markets24hMarket): DriftMarket {
  // Calculate current price from 24h ago price and percentage change
  const currentPrice = apiMarket.price24hAgo * (1 + apiMarket.pricePercentChange / 100);
  
  // Determine product type
  const productType = apiMarket.marketType.perp ? 'PERP' : 'SPOT';
  
  // Extract base currency from symbol (remove -PERP or -SPOT suffix)
  const baseCurrency = apiMarket.symbol.replace('-PERP', '').replace('-SPOT', '');
  
  return {
    contract_index: apiMarket.marketIndex,
    ticker_id: apiMarket.symbol,
    base_currency: baseCurrency,
    quote_currency: 'USD',
    last_price: currentPrice.toFixed(6),
    base_volume: apiMarket.baseVolume.toString(),
    quote_volume: apiMarket.quoteVolume.toString(),
    high: apiMarket.priceHigh.toString(),
    low: apiMarket.priceLow.toString(),
    product_type: productType,
    open_interest: '0', // Not available in new API
    index_price: currentPrice.toFixed(6), // Use current price as index price
    index_name: `${baseCurrency}_USD`,
    index_currency: 'USD',
    start_timestamp: '0',
    end_timestamp: '0',
    funding_rate: apiMarket.avgFunding?.toString() || '0',
    next_funding_rate: '0',
    next_funding_rate_timestamp: '0',
    // 24h data fields
    price_change_24h: (currentPrice - apiMarket.price24hAgo).toFixed(6),
    price_change_percent_24h: apiMarket.pricePercentChange.toFixed(2),
    open: apiMarket.price24hAgo.toString(),
    close: currentPrice.toFixed(6),
  };
} 