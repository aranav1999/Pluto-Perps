import {
  HELIUS_API_KEY,
  SERVER_URL,
  CLUSTER,
  HELIUS_RPC_CLUSTER,
  JUPITER_ULTRA_REFERRAL_ACCOUNT,
  JUPITER_API_KEY,
  // Other env values (e.g. PRIVY_APP_ID, etc.) can be imported as needed.
} from '@env';

export const ENDPOINTS = {
  // Use the SERVER_URL from env
  serverBase: SERVER_URL,
  // Jupiter Ultra API endpoints - client-side only
  jupiter: {
    // Legacy v1 endpoints (keeping for backward compatibility)
    quote: 'https://api.jup.ag/swap/v1/quote',
    swap: SERVER_URL + '/api/jupiter/swap',
    // Ultra API endpoints
    ultra: {
      order: 'https://api.jup.ag/ultra/v1/order',
      execute: 'https://api.jup.ag/ultra/v1/execute',
      balances: 'https://api.jup.ag/ultra/v1/balances',
      shield: 'https://api.jup.ag/ultra/v1/shield',
    },
    // Token and price endpoints
    tokens: 'https://api.jup.ag/tokens/v1',
    price: 'https://price.jup.ag/v4/price',
  },
  // Raydium endpoints
  raydium: {
    swapApi: 'https://transaction-v1.raydium.io',
    v3Api: 'https://api-v3.raydium.io',
  },
  // Jito block engine endpoint.
  jito: {
    blockEngine: 'https://mainnet.block-engine.jito.wtf:443/api/v1/bundles',
  },
  // Helius RPC endpoint from env
  helius: `https://${HELIUS_RPC_CLUSTER}.helius-rpc.com/?api-key=${HELIUS_API_KEY}`,
  tensorFlowBaseUrl: 'https://api.mainnet.tensordev.io',
};

export const PUBLIC_KEYS = {
  wSolMint: 'So11111111111111111111111111111111111111112',
  // Default receiver public key for transfers
  defaultReceiver: '24MDwQXG2TWiST8ty1rjcrKgtaYaMiLdRxFQawYgZh4v',
  jitoTipAccounts: [
    '96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5',
    'HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe',
    'Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY',
    'ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49',
    'DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh',
    'ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt',
    'DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL',
    '3AVi9Tg9Uo68tJfuvoKvqKNWKc5wPdSSdeBnizKZ6jT',
  ],
};

export const JUPITER_CONFIG = {
  // Referral account from environment
  referralAccount: JUPITER_ULTRA_REFERRAL_ACCOUNT,
  // 0.5% referral fee in basis points (50 bps)
  referralFeeBps: 50,
  apiKey: JUPITER_API_KEY,
};

// Jupiter Ultra API reliability configuration
export const JUPITER_RELIABILITY_CONFIG = {
  retry: {
    maxRetries: 1,        // ✅ OPTIMIZED: Reduced from 3 to 1 (saves ~3s on failures)
    baseDelay: 500,       // ✅ OPTIMIZED: Reduced from 1000ms to 500ms (saves 0.5s per retry)
    maxDelay: 2000,       // ✅ OPTIMIZED: Reduced from 15000ms to 2000ms (caps max delay)
    backoffMultiplier: 1.2, // ✅ OPTIMIZED: Reduced from 1.5 for faster retries
    jitter: false         // ✅ OPTIMIZED: Disabled for consistent timing
  },
  slippage: {
    dynamicSlippage: true,
    restrictIntermediateTokens: true,
    maxAccounts: 64,
    dynamicComputeUnitLimit: true
  },
  priorityFees: {
    enabled: true,
    autoOptimization: true,
    maxLamports: 1000000 // 0.01 SOL max priority fee
  },
  validation: {
    preflightChecks: false,      // ✅ OPTIMIZED: Disabled to skip validation delays (saves ~1s)
    networkConnectivityTest: false, // ✅ OPTIMIZED: Disabled - Jupiter handles network issues
    balanceValidation: false     // ✅ OPTIMIZED: Disabled - using cached balance service instead
  }
};

export const DEFAULT_IMAGES: Record<string, any> = {
  SENDlogo: require('@/assets/images/SENDlogo.png'),
};
