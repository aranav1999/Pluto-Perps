import { TokenInfo, fetchTokenMetadata, fetchTokenPrice, fetchTokenBalance } from '@/modules/data-module';
import { PublicKey } from '@solana/web3.js';

// Default token addresses
const DEFAULT_SOL_ADDRESS = 'So11111111111111111111111111111111111111112';
const DEFAULT_USDC_ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

interface CachedTokenData {
  metadata: TokenInfo;
  price: number | null;
  lastPriceUpdate: number;
}

interface CachedBalanceData {
  balance: number;
  lastUpdate: number;
}

class SwapDataCacheService {
  private tokenCache: Map<string, CachedTokenData> = new Map();
  private balanceCache: Map<string, CachedBalanceData> = new Map(); // key: `${userAddress}_${tokenAddress}`
  private isInitialized = false;
  private isInitializing = false;
  private priceUpdateInterval: NodeJS.Timeout | null = null;
  
  // Cache validity periods
  private readonly PRICE_CACHE_DURATION = 2 * 60 * 1000; // 2 minutes
  private readonly BALANCE_CACHE_DURATION = 30 * 1000; // 30 seconds
  private readonly PRICE_UPDATE_INTERVAL = 30 * 1000; // 30 seconds

  /**
   * Initialize the cache with default tokens at app startup
   */
  async initialize(): Promise<void> {
    if (this.isInitialized || this.isInitializing) {
      return;
    }

    this.isInitializing = true;
    console.log('[SwapDataCache] Initializing swap data cache...');

    try {
      // Preload default tokens with fallbacks
      const [solResult, usdcResult] = await Promise.allSettled([
        this.loadTokenData(DEFAULT_SOL_ADDRESS),
        this.loadTokenData(DEFAULT_USDC_ADDRESS),
      ]);

      // Handle SOL token
      if (solResult.status === 'fulfilled') {
        console.log('[SwapDataCache] SOL token preloaded successfully');
      } else {
        console.warn('[SwapDataCache] SOL token failed to load, using fallback');
        this.tokenCache.set(DEFAULT_SOL_ADDRESS, {
          metadata: {
            address: DEFAULT_SOL_ADDRESS,
            symbol: 'SOL',
            name: 'Solana',
            decimals: 9,
            logoURI: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/solana/info/logo.png',
          },
          price: null,
          lastPriceUpdate: 0,
        });
      }

      // Handle USDC token
      if (usdcResult.status === 'fulfilled') {
        console.log('[SwapDataCache] USDC token preloaded successfully');
      } else {
        console.warn('[SwapDataCache] USDC token failed to load, using fallback');
        this.tokenCache.set(DEFAULT_USDC_ADDRESS, {
          metadata: {
            address: DEFAULT_USDC_ADDRESS,
            symbol: 'USDC',
            name: 'USD Coin',
            decimals: 6,
            logoURI: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/logo.png',
          },
          price: null,
          lastPriceUpdate: 0,
        });
      }

      this.isInitialized = true;
      this.startPeriodicPriceUpdates();
      console.log('[SwapDataCache] Swap data cache initialized successfully');
    } catch (error) {
      console.error('[SwapDataCache] Failed to initialize cache:', error);
      this.isInitialized = false;
    } finally {
      this.isInitializing = false;
    }
  }

  /**
   * Load token metadata and price
   */
  private async loadTokenData(tokenAddress: string): Promise<void> {
    try {
      // Fetch metadata
      const metadata = await fetchTokenMetadata(tokenAddress);
      if (!metadata) {
        throw new Error(`Failed to fetch metadata for ${tokenAddress}`);
      }

      // Fetch price
      const price = await fetchTokenPrice(metadata);
      
      // Cache the data
      this.tokenCache.set(tokenAddress, {
        metadata,
        price,
        lastPriceUpdate: Date.now(),
      });

      console.log(`[SwapDataCache] Loaded ${metadata.symbol}: $${price}`);
    } catch (error) {
      console.error(`[SwapDataCache] Failed to load token data for ${tokenAddress}:`, error);
      throw error;
    }
  }

  /**
   * Get cached token metadata
   */
  getTokenMetadata(tokenAddress: string): TokenInfo | null {
    const cached = this.tokenCache.get(tokenAddress);
    return cached?.metadata || null;
  }

  /**
   * Get cached token price
   */
  getTokenPrice(tokenAddress: string): number | null {
    const cached = this.tokenCache.get(tokenAddress);
    if (!cached) return null;

    // Check if price is still valid
    const now = Date.now();
    if (now - cached.lastPriceUpdate > this.PRICE_CACHE_DURATION) {
      // Price is stale, trigger background update
      this.updateTokenPrice(tokenAddress);
    }

    return cached.price;
  }

  /**
   * Get cached user balance
   */
  getUserBalance(userAddress: string, tokenAddress: string): number | null {
    const key = `${userAddress}_${tokenAddress}`;
    const cached = this.balanceCache.get(key);
    if (!cached) return null;

    // Check if balance is still valid
    const now = Date.now();
    if (now - cached.lastUpdate > this.BALANCE_CACHE_DURATION) {
      // Balance is stale, trigger background update
      this.updateUserBalance(userAddress, tokenAddress);
    }

    return cached.balance;
  }

  /**
   * Update user balance in background
   */
  private async updateUserBalance(userAddress: string, tokenAddress: string): Promise<void> {
    try {
      const metadata = this.getTokenMetadata(tokenAddress);
      if (!metadata) return;

      const publicKey = new PublicKey(userAddress);
      const balance = await fetchTokenBalance(publicKey, metadata);
      
      if (balance !== null) {
        const key = `${userAddress}_${tokenAddress}`;
        this.balanceCache.set(key, {
          balance,
          lastUpdate: Date.now(),
        });
        console.log(`[SwapDataCache] Updated balance for ${metadata.symbol}: ${balance}`);
      }
    } catch (error) {
      console.warn(`[SwapDataCache] Failed to update balance for ${tokenAddress}:`, error);
    }
  }

  /**
   * Update token price in background
   */
  private async updateTokenPrice(tokenAddress: string): Promise<void> {
    try {
      const cached = this.tokenCache.get(tokenAddress);
      if (!cached) return;

      const price = await fetchTokenPrice(cached.metadata);
      if (price !== null) {
        cached.price = price;
        cached.lastPriceUpdate = Date.now();
        console.log(`[SwapDataCache] Updated price for ${cached.metadata.symbol}: $${price}`);
      }
    } catch (error) {
      console.warn(`[SwapDataCache] Failed to update price for ${tokenAddress}:`, error);
    }
  }

  /**
   * Cache user balance after fetching
   */
  cacheUserBalance(userAddress: string, tokenAddress: string, balance: number): void {
    const key = `${userAddress}_${tokenAddress}`;
    this.balanceCache.set(key, {
      balance,
      lastUpdate: Date.now(),
    });
  }

  /**
   * Cache token data after fetching
   */
  cacheTokenData(tokenAddress: string, metadata: TokenInfo, price?: number): void {
    this.tokenCache.set(tokenAddress, {
      metadata,
      price: price ?? null,
      lastPriceUpdate: Date.now(),
    });
  }

  /**
   * Get default input token (SOL)
   */
  getDefaultInputToken(): TokenInfo | null {
    return this.getTokenMetadata(DEFAULT_SOL_ADDRESS);
  }

  /**
   * Get default output token (USDC)
   */
  getDefaultOutputToken(): TokenInfo | null {
    return this.getTokenMetadata(DEFAULT_USDC_ADDRESS);
  }

  /**
   * Check if cache is ready with default tokens
   */
  isReady(): boolean {
    return this.isInitialized && 
           this.tokenCache.has(DEFAULT_SOL_ADDRESS) && 
           this.tokenCache.has(DEFAULT_USDC_ADDRESS);
  }

  /**
   * Load user balances for default tokens
   */
  async loadUserBalances(userAddress: string): Promise<void> {
    if (!this.isReady()) return;

    try {
      const publicKey = new PublicKey(userAddress);
      const defaultTokens = [DEFAULT_SOL_ADDRESS, DEFAULT_USDC_ADDRESS];
      
      await Promise.allSettled(
        defaultTokens.map(async (tokenAddress) => {
          const metadata = this.getTokenMetadata(tokenAddress);
          if (!metadata) return;

          try {
            const balance = await fetchTokenBalance(publicKey, metadata);
            if (balance !== null) {
              this.cacheUserBalance(userAddress, tokenAddress, balance);
            }
          } catch (error) {
            console.warn(`[SwapDataCache] Failed to load balance for ${metadata.symbol}:`, error);
          }
        })
      );

      console.log('[SwapDataCache] User balances loaded');
    } catch (error) {
      console.error('[SwapDataCache] Failed to load user balances:', error);
    }
  }

  /**
   * Clear user-specific data on logout
   */
  clearUserData(): void {
    this.balanceCache.clear();
    console.log('[SwapDataCache] User data cleared');
  }

  /**
   * Start periodic price updates
   */
  private startPeriodicPriceUpdates(): void {
    if (this.priceUpdateInterval) {
      clearInterval(this.priceUpdateInterval);
    }

    this.priceUpdateInterval = setInterval(() => {
      // Update prices for cached tokens
      for (const tokenAddress of this.tokenCache.keys()) {
        this.updateTokenPrice(tokenAddress);
      }
    }, this.PRICE_UPDATE_INTERVAL);
  }

  /**
   * Stop periodic updates and cleanup
   */
  cleanup(): void {
    if (this.priceUpdateInterval) {
      clearInterval(this.priceUpdateInterval);
      this.priceUpdateInterval = null;
    }
    this.tokenCache.clear();
    this.balanceCache.clear();
    this.isInitialized = false;
  }
}

// Create singleton instance
export const swapDataCache = new SwapDataCacheService();

// Export the service for type checking
export type { SwapDataCacheService }; 