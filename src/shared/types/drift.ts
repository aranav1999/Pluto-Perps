// New interface for the markets24h API response
export interface Markets24hApiResponse {
  data: Markets24hMarket[];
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