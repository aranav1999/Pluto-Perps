export interface AccountVerificationResult {
  walletAddress: string;
  subAccountId: number;
  hasAccount: boolean;
  hasSwiftAccount?: boolean;
  timestamp: number;
  source: 'rpc' | 'sdk' | 'discovery' | 'redux_state' | 'persistent_state';
}

export interface SubAccountDiscovery {
  walletAddress: string;
  discoveredSubAccounts: number[];
  totalAccountsReported: number;
  lastDiscoveryTime: number;
  source: 'enhanced' | 'fallback' | 'sdk';
}

export interface OrdersCacheEntry {
  marketIndex: number;
  orders: any[];
  timestamp: number;
  source: 'api' | 'sdk';
}

export interface AccountCacheState {
  // Account verification cache
  verificationResults: Record<string, AccountVerificationResult>; // key: `${walletAddress}_${subAccountId}`
  
  // Subaccount discovery cache
  subAccountDiscovery: Record<string, SubAccountDiscovery>; // key: walletAddress
  
  // Orders cache by market
  ordersCache: Record<string, OrdersCacheEntry>; // key: `${walletAddress}_${marketIndex}`
  
  // Cache metadata
  cacheStats: {
    totalVerifications: number;
    totalDiscoveries: number;
    totalOrdersCached: number;
    lastInvalidation: number | null;
  };
  
  // Rate limiting
  rateLimiting: {
    lastVerificationCall: number;
    verificationQueue: string[]; // Queued verification requests
  };
}

export interface CacheVerificationPayload {
  walletAddress: string;
  subAccountId: number;
  hasAccount: boolean;
  hasSwiftAccount?: boolean;
  source: 'rpc' | 'sdk' | 'discovery' | 'redux_state' | 'persistent_state';
}

export interface CacheOrdersPayload {
  walletAddress: string;
  marketIndex: number;
  orders: any[];
  source: 'api' | 'sdk';
}

export interface CacheDiscoveryPayload {
  walletAddress: string;
  discoveredSubAccounts: number[];
  totalAccountsReported: number;
  source: 'enhanced' | 'fallback' | 'sdk';
}

export interface InvalidateCachePayload {
  walletAddress?: string;
  subAccountId?: number;
  marketIndex?: number;
  reason: 'wallet_change' | 'account_operation' | 'manual' | 'app_restart';
}
