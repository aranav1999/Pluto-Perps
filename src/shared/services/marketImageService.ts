/**
 * Dynamic Market Image Service
 * Handles image loading, caching, and prefetching for all Drift markets
 * Uses the official Drift S3 CDN with proper fallback handling
 * 
 * ✅ ENHANCED: Now uses persistent enhanced image cache for better performance
 */

import { enhancedImageCache } from './enhancedImageCache';

export interface MarketImageCache {
  url: string;
  timestamp: number;
  isLoaded: boolean;
  hasError: boolean;
}

export class MarketImageService {
  private static instance: MarketImageService;
  // ✅ DEPRECATED: Legacy cache kept for compatibility, but enhanced cache is primary
  private imageCache = new Map<string, MarketImageCache>();
  private readonly CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours
  private readonly BASE_URL = 'https://drift-public.s3.eu-central-1.amazonaws.com/assets/icons/markets';
  
  // Markets that use .webp instead of .svg
  private readonly WEBP_SYMBOLS = ['wif', 'pepe', 'bonk'];
  
  // Special filename mappings (from the JavaScript code provided)
  private readonly FILENAME_MAPPING: Record<string, string> = {
    'eth': 'eth-v1.svg',
    'jlp': 'jlp-v1.svg',
    'inf': 'inf-v1.webp',
    'cbbtc': 'cbbtc-v1.svg',
  };

  private constructor() {}

  public static getInstance(): MarketImageService {
    if (!MarketImageService.instance) {
      MarketImageService.instance = new MarketImageService();
    }
    return MarketImageService.instance;
  }

  /**
   * Get the image URL for a market symbol
   * @param symbol - Market symbol (e.g., 'BTC', 'SOL-PERP', etc.)
   * @returns Image URL string
   */
  public getMarketImageUrl(symbol: string): string {
    // ✅ ENHANCED: Use enhanced cache for URL generation and caching
    return enhancedImageCache.getImageUrl(symbol);
  }

  /**
   * Get cached image info
   * @param symbol - Market symbol
   * @returns Cached image info or null
   */
  public getCachedImage(symbol: string): MarketImageCache | null {
    const cleanSymbol = this.normalizeSymbol(symbol);
    const cached = this.imageCache.get(cleanSymbol);
    
    if (cached && this.isCacheValid(cached.timestamp)) {
      return cached;
    }
    
    return null;
  }

  /**
   * Prefetch images for multiple market symbols
   * This is called by the data prefetch service to cache all images
   * @param symbols - Array of market symbols to prefetch
   * @returns Promise that resolves when all images are processed
   */
  public async prefetchMarketImages(symbols: string[]): Promise<void> {
    // ✅ DISABLED: Prevent duplicate prefetch - enhanced cache already handles this in dataPrefetchService
    console.log(`🔄 Skipping duplicate image prefetch (enhanced cache already handles this for ${symbols.length} markets)`);
    return Promise.resolve();
  }

  /**
   * Prefetch a single image and cache the result
   * @param symbol - Market symbol
   * @returns Promise<boolean> - true if successful, false if error
   */
  private async prefetchSingleImage(symbol: string): Promise<boolean> {
    const cleanSymbol = this.normalizeSymbol(symbol);
    const imageUrl = this.getMarketImageUrl(cleanSymbol);
    
    try {
      // Check if already cached and valid
      const cached = this.getCachedImage(cleanSymbol);
      if (cached && cached.isLoaded && !cached.hasError) {
        return true;
      }

      // Create a cache entry immediately
      const cacheEntry: MarketImageCache = {
        url: imageUrl,
        timestamp: Date.now(),
        isLoaded: false,
        hasError: false,
      };
      this.imageCache.set(cleanSymbol, cacheEntry);

      // Test if the image exists and is loadable
      const imageExists = await this.testImageUrl(imageUrl);
      
      // Update cache with result
      cacheEntry.isLoaded = imageExists;
      cacheEntry.hasError = !imageExists;
      
      if (imageExists) {
        console.log(`✅ Cached image for ${cleanSymbol}: ${imageUrl}`);
      } else {
        console.warn(`⚠️ Image not found for ${cleanSymbol}: ${imageUrl}`);
      }
      
      return imageExists;
      
    } catch (error) {
      // Cache the error state
      this.imageCache.set(cleanSymbol, {
        url: imageUrl,
        timestamp: Date.now(),
        isLoaded: false,
        hasError: true,
      });
      
      // Reduced logging for betting markets to prevent spam
      if (!cleanSymbol.includes('BET')) {
        console.error(`❌ Error prefetching image for ${cleanSymbol}:`, error);
      }
      return false;
    }
  }

  /**
   * Test if an image URL is accessible
   * @param url - Image URL to test
   * @returns Promise<boolean> - true if accessible
   */
  private async testImageUrl(url: string): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout
      
      const response = await fetch(url, {
        method: 'HEAD', // Only get headers, not the full image
        signal: controller.signal,
      });
      
      clearTimeout(timeoutId);
      
      return response.ok;
    } catch (error) {
      return false;
    }
  }

  /**
   * Normalize symbol to consistent format for caching
   * @param symbol - Raw symbol (e.g., 'BTC-PERP', 'SOL', etc.)
   * @returns Normalized symbol (e.g., 'btc', 'sol')
   */
  private normalizeSymbol(symbol: string): string {
    return symbol
      .toLowerCase()
      .replace('-perp', '')
      .replace('_perp', '')
      .replace(/^1m/, '') // Handle 1MBONK -> bonk
      .replace(/^1k/, '') // Handle potential 1KSOL -> sol
      .replace(/^1000/, ''); // Handle potential 1000PEPE -> pepe
  }

  /**
   * Check if cache entry is still valid
   * @param timestamp - Cache timestamp
   * @returns boolean - true if still valid
   */
  private isCacheValid(timestamp: number): boolean {
    return (Date.now() - timestamp) < this.CACHE_TTL;
  }

  /**
   * Check if image is available and loaded
   * @param symbol - Market symbol
   * @returns boolean - true if image is cached and loaded
   */
  public isImageAvailable(symbol: string): boolean {
    // ✅ ENHANCED: Use enhanced cache for availability checks
    return enhancedImageCache.isImageAvailable(symbol);
  }

  /**
   * Get fallback image URL for when market image is not available
   * @param symbol - Market symbol
   * @returns Fallback image URL
   */
  public getFallbackImageUrl(symbol: string): string {
    // Use SOL as the default fallback
    return `${this.BASE_URL}/sol.svg`;
  }

  /**
   * Clear expired cache entries
   */
  public clearExpiredCache(): void {
    const now = Date.now();
    let clearedCount = 0;
    
    for (const [symbol, cache] of this.imageCache.entries()) {
      if (!this.isCacheValid(cache.timestamp)) {
        this.imageCache.delete(symbol);
        clearedCount++;
      }
    }
    
    if (clearedCount > 0) {
      console.log(`🧹 Cleared ${clearedCount} expired image cache entries`);
    }
  }

  /**
   * Get cache statistics for debugging
   */
  public getCacheStats(): {
    totalEntries: number;
    loadedImages: number;
    errorImages: number;
    cacheHitRate: number;
  } {
    const total = this.imageCache.size;
    let loaded = 0;
    let errors = 0;
    
    for (const cache of this.imageCache.values()) {
      if (cache.isLoaded) loaded++;
      if (cache.hasError) errors++;
    }
    
    return {
      totalEntries: total,
      loadedImages: loaded,
      errorImages: errors,
      cacheHitRate: total > 0 ? (loaded / total) * 100 : 0,
    };
  }
}

// Export singleton instance
export const marketImageService = MarketImageService.getInstance();