/**
 * Enhanced Image Cache Service
 * 
 * Provides persistent, fast image caching with immediate availability
 * Handles SVG and WebP formats with optimized loading strategies
 * 
 * Features:
 * - Persistent storage with AsyncStorage
 * - Immediate cache loading on app start
 * - Optimized SVG handling
 * - Aggressive prefetching
 * - Cache invalidation with TTL
 * - Memory + disk caching strategy
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'react-native';
import { base64ImageCache } from './base64ImageCache';

// Cache entry interface
interface CacheEntry {
  url: string;
  localPath?: string; // For downloaded images
  timestamp: number;
  isLoaded: boolean;
  hasError: boolean;
  format: 'svg' | 'webp' | 'png' | 'jpg';
  size?: number; // File size in bytes
}

// Cache statistics
interface CacheStats {
  totalEntries: number;
  loadedImages: number;
  failedImages: number;
  cacheSize: number; // Total size in bytes
  cacheHitRate: number;
  lastPrefetchTime: number;
}

// Prefetch result
interface PrefetchResult {
  symbol: string;
  success: boolean;
  error?: string;
  cached: boolean;
  timeTaken: number;
}

export class EnhancedImageCache {
  private static instance: EnhancedImageCache;
  private memoryCache = new Map<string, CacheEntry>();
  private readonly CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days
  private readonly CACHE_KEY = 'pluto_image_cache_v2';
  private readonly MAX_CACHE_SIZE = 50 * 1024 * 1024; // 50MB max cache
  private readonly BASE_URL = 'https://drift-public.s3.eu-central-1.amazonaws.com/assets/icons/markets';
  
  // High-priority symbols that should always be cached
  private readonly PRIORITY_SYMBOLS = [
    'sol', 'btc', 'eth', 'sui', 'hype', 'jup', 'xrp', 'link', 'drift', 
    'pyth', 'apt', 'bonk', 'trump', 'fartcoin', 'pengu', 'ray'
  ];
  
  // Known format mappings
  private readonly WEBP_SYMBOLS = ['wif', 'pepe', 'bonk'];
  private readonly FILENAME_MAPPING: Record<string, string> = {
    'eth': 'eth-v1.svg',
    'jlp': 'jlp-v1.svg',
    'inf': 'inf-v1.webp',
    'cbbtc': 'cbbtc-v1.svg',
  };

  // Performance tracking
  private prefetchStartTime = 0;
  private cacheHits = 0;
  private cacheMisses = 0;
  private isInitialized = false;
  
  // ✅ CRITICAL: Prevent multiple concurrent prefetch operations
  private isPrefetching = false;
  private prefetchPromise: Promise<any> | null = null;
  private lastPrefetchTime = 0;
  private readonly PREFETCH_THROTTLE = 30000; // 30 seconds minimum between prefetches

  private constructor() {}

  public static getInstance(): EnhancedImageCache {
    if (!EnhancedImageCache.instance) {
      EnhancedImageCache.instance = new EnhancedImageCache();
    }
    return EnhancedImageCache.instance;
  }

  /**
   * Initialize cache system - load from persistent storage immediately
   * Should be called as early as possible in app lifecycle
   */
  public async initialize(): Promise<void> {
    if (this.isInitialized) return;

    const startTime = Date.now();
    console.log('🚀 EnhancedImageCache: Initializing...');
    
    try {
      // ✅ OPTIMIZED: Initialize both caches in parallel
      await Promise.all([
        this.loadPersistedCache(),
        base64ImageCache.initialize()
      ]);
      
      // Pre-warm memory with priority symbols
      this.preWarmMemoryCache();
      
      this.isInitialized = true;
      const initTime = Date.now() - startTime;
      console.log(`✅ EnhancedImageCache: Initialized in ${initTime}ms with ${this.memoryCache.size} entries`);
      
      // Start background prefetch for any missing priority symbols
      this.backgroundPrefetchPriority();
      
    } catch (error) {
      console.error('❌ EnhancedImageCache: Initialization failed:', error);
      this.isInitialized = true; // Still mark as initialized to prevent hanging
    }
  }

  /**
   * Load persisted cache from AsyncStorage
   */
  private async loadPersistedCache(): Promise<void> {
    try {
      const cachedData = await AsyncStorage.getItem(this.CACHE_KEY);
      if (!cachedData) {
        console.log('🗄️ No persisted cache found, starting fresh');
        return;
      }

      const parsedCache: Record<string, CacheEntry> = JSON.parse(cachedData);
      const now = Date.now();
      let loadedCount = 0;
      let expiredCount = 0;

      // Filter out expired entries and load valid ones
      for (const [symbol, entry] of Object.entries(parsedCache)) {
        if (now - entry.timestamp > this.CACHE_TTL) {
          expiredCount++;
          continue;
        }
        
        this.memoryCache.set(symbol, entry);
        loadedCount++;
      }

      console.log(`📁 Loaded ${loadedCount} cached images, expired ${expiredCount} entries`);
      
      // If significant entries expired, clean up storage
      if (expiredCount > 10) {
        this.persistCache(); // Save cleaned cache
      }
      
    } catch (error) {
      console.error('❌ Failed to load persisted cache:', error);
    }
  }

  /**
   * Pre-warm memory cache with immediate availability checks
   */
  private preWarmMemoryCache(): void {
    for (const symbol of this.PRIORITY_SYMBOLS) {
      const entry = this.memoryCache.get(symbol);
      if (entry && entry.isLoaded && !entry.hasError) {
        // Pre-warm React Native's Image cache
        const imageUrl = this.getImageUrl(symbol);
        Image.prefetch(imageUrl).catch(() => {
          // Silently handle prefetch failures
        });
      }
    }
  }

  /**
   * Background prefetch for missing priority symbols
   */
  private async backgroundPrefetchPriority(): Promise<void> {
    const missingSymbols = this.PRIORITY_SYMBOLS.filter(symbol => {
      const entry = this.memoryCache.get(symbol);
      return !entry || !entry.isLoaded || entry.hasError;
    });

    if (missingSymbols.length === 0) {
      console.log('✅ All priority symbols already cached');
      return;
    }

    console.log(`🔄 Background prefetching ${missingSymbols.length} priority symbols:`, missingSymbols);
    
    // Prefetch priority symbols in parallel for faster loading
    const results = await Promise.allSettled(
      missingSymbols.map(symbol => this.prefetchSingle(symbol, true))
    );

    const successful = results.filter(r => r.status === 'fulfilled').length;
    console.log(`✅ Background prefetch completed: ${successful}/${missingSymbols.length} priority symbols cached`);
  }

  /**
   * Aggressive prefetch all market images with optimized batch processing
   */
  public async prefetchAllMarkets(symbols: string[]): Promise<PrefetchResult[]> {
    // ✅ CRITICAL: Prevent concurrent prefetch operations
    const now = Date.now();
    
    // Check if already prefetching
    if (this.isPrefetching) {
      console.log('🔄 Image prefetch already in progress, waiting for completion...');
      if (this.prefetchPromise) {
        return await this.prefetchPromise;
      }
      return [];
    }
    
    // Check if recent prefetch completed (prevent rapid consecutive calls)
    if (this.lastPrefetchTime > 0 && (now - this.lastPrefetchTime) < this.PREFETCH_THROTTLE) {
      console.log(`⏭️ Image prefetch skipped - recently completed ${Math.round((now - this.lastPrefetchTime) / 1000)}s ago`);
      return [];
    }

    // Mark as prefetching and store promise
    this.isPrefetching = true;
    this.lastPrefetchTime = now;
    this.prefetchStartTime = now;
    
    console.log(`🎯 Starting CONTROLLED aggressive prefetch for ${symbols.length} symbols`);

    // Create and store the prefetch promise for the actual work
    this.prefetchPromise = this.executePrefetch(symbols);
    
    try {
      return await this.prefetchPromise;
    } finally {
      // Always clear the prefetching state
      this.isPrefetching = false;
      this.prefetchPromise = null;
    }
  }

  /**
   * Execute the actual prefetch logic
   */
  private async executePrefetch(symbols: string[]): Promise<PrefetchResult[]> {
    // Sort symbols by priority (priority symbols first)
    const prioritySymbols = symbols.filter(s => this.PRIORITY_SYMBOLS.includes(s.toLowerCase()));
    const regularSymbols = symbols.filter(s => !this.PRIORITY_SYMBOLS.includes(s.toLowerCase()));
    const sortedSymbols = [...prioritySymbols, ...regularSymbols];

    const results: PrefetchResult[] = [];
    const BATCH_SIZE = 15; // ✅ OPTIMIZED: Larger batches for faster processing
    const BATCH_DELAY = 50; // ✅ OPTIMIZED: Reduced delay for speed

    // Process in batches to avoid overwhelming the network
    for (let i = 0; i < sortedSymbols.length; i += BATCH_SIZE) {
      const batch = sortedSymbols.slice(i, i + BATCH_SIZE);
      const batchStartTime = Date.now();
      
      // ✅ OPTIMIZED: Reduced logging for performance (only first and last batch)
      const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(sortedSymbols.length / BATCH_SIZE);
      const shouldLog = batchNumber <= 2 || batchNumber >= totalBatches - 1;
      
      if (shouldLog) {
        console.log(`📦 Processing controlled batch ${batchNumber}/${totalBatches}: ${batch.slice(0, 5).join(', ')}${batch.length > 5 ? '...' : ''}`);
      }
      
      // Process batch in parallel
      const batchResults = await Promise.allSettled(
        batch.map(symbol => this.prefetchSingle(symbol, false))
      );

      // Collect results
      batchResults.forEach((result, index) => {
        const symbol = batch[index];
        const timeTaken = Date.now() - batchStartTime;
        
        if (result.status === 'fulfilled') {
          results.push({
            symbol,
            success: true,
            cached: result.value,
            timeTaken
          });
        } else {
          results.push({
            symbol,
            success: false,
            error: result.reason?.message || 'Unknown error',
            cached: false,
            timeTaken
          });
        }
      });

      // Small delay between batches to prevent overwhelming
      if (i + BATCH_SIZE < sortedSymbols.length) {
        await new Promise(resolve => setTimeout(resolve, BATCH_DELAY));
      }
    }

    // Persist cache after prefetching
    await this.persistCache();

    const totalTime = Date.now() - this.prefetchStartTime;
    const successCount = results.filter(r => r.success).length;
    
    console.log(`🎉 CONTROLLED prefetch completed: ${successCount}/${symbols.length} symbols in ${totalTime}ms`);
    console.log(`📊 Cache performance: ${this.cacheHits} hits, ${this.cacheMisses} misses`);

    // ✅ ENHANCED: Start Base64 caching for successful images in background
    this.triggerBase64CachingBackground(results.filter(r => r.success));

    return results;
  }

  /**
   * Prefetch a single image with enhanced caching
   */
  private async prefetchSingle(symbol: string, isPriority: boolean = false): Promise<boolean> {
    const cleanSymbol = this.normalizeSymbol(symbol);
    const startTime = Date.now();
    
    try {
      // Check memory cache first
      const existing = this.memoryCache.get(cleanSymbol);
      if (existing && existing.isLoaded && !existing.hasError) {
        this.cacheHits++;
        if (isPriority) {
          // For priority symbols, also pre-warm React Native cache
          Image.prefetch(existing.url).catch(() => {});
        }
        return true;
      }

      this.cacheMisses++;
      const imageUrl = this.getImageUrl(cleanSymbol);
      const format = this.getImageFormat(cleanSymbol);

      // Create optimistic cache entry
      const cacheEntry: CacheEntry = {
        url: imageUrl,
        timestamp: Date.now(),
        isLoaded: false,
        hasError: false,
        format
      };

      this.memoryCache.set(cleanSymbol, cacheEntry);

      // Test image accessibility and prefetch
      const isAccessible = await this.testAndPrefetchImage(imageUrl, format, isPriority);
      
      // Update cache entry
      cacheEntry.isLoaded = isAccessible;
      cacheEntry.hasError = !isAccessible;

      const timeTaken = Date.now() - startTime;
      
      if (isAccessible) {
        console.log(`✅ Cached ${cleanSymbol} (${format}) in ${timeTaken}ms${isPriority ? ' [PRIORITY]' : ''}`);
      } else {
        console.warn(`⚠️ Failed to cache ${cleanSymbol}: ${imageUrl}`);
      }

      return isAccessible;
      
    } catch (error) {
      console.error(`❌ Error prefetching ${cleanSymbol}:`, error);
      
      // Cache error state
      this.memoryCache.set(cleanSymbol, {
        url: this.getImageUrl(cleanSymbol),
        timestamp: Date.now(),
        isLoaded: false,
        hasError: true,
        format: this.getImageFormat(cleanSymbol)
      });
      
      return false;
    }
  }

  /**
   * Test image accessibility and prefetch with format-specific handling
   */
  private async testAndPrefetchImage(url: string, format: string, isPriority: boolean): Promise<boolean> {
    try {
      // For SVGs, use fetch to test accessibility since Image.prefetch doesn't work well
      if (format === 'svg') {
        const response = await fetch(url, { method: 'HEAD' });
        const isAccessible = response.ok && response.status === 200;
        
        if (isAccessible && isPriority) {
          // For priority SVGs, also try React Native prefetch
          Image.prefetch(url).catch(() => {
            // SVG prefetch might fail, but that's ok
          });
        }
        
        return isAccessible;
      } else {
        // For bitmap formats, use Image.prefetch which provides better caching
        await Image.prefetch(url);
        return true;
      }
    } catch (error) {
      return false;
    }
  }

  /**
   * Check if image is available in cache and valid
   */
  public isImageAvailable(symbol: string): boolean {
    if (!this.isInitialized) {
      // During early app startup, allow fallback to network
      return false;
    }

    const cleanSymbol = this.normalizeSymbol(symbol);
    const entry = this.memoryCache.get(cleanSymbol);
    
    if (!entry) return false;
    
    // Check if entry is expired
    if (Date.now() - entry.timestamp > this.CACHE_TTL) {
      this.memoryCache.delete(cleanSymbol);
      return false;
    }
    
    return entry.isLoaded && !entry.hasError;
  }

  /**
   * Get image URL for symbol with immediate cache lookup
   */
  public getImageUrl(symbol: string): string {
    const cleanSymbol = this.normalizeSymbol(symbol);
    
    // Check cache first for custom URLs
    const cached = this.memoryCache.get(cleanSymbol);
    if (cached && cached.url) {
      return cached.url;
    }
    
    // Generate URL based on format
    const format = this.getImageFormat(cleanSymbol);
    const filename = this.FILENAME_MAPPING[cleanSymbol] || `${cleanSymbol}.${format}`;
    
    return `${this.BASE_URL}/${filename}`;
  }

  /**
   * Get cache statistics for monitoring
   */
  public getCacheStats(): CacheStats {
    const now = Date.now();
    let loadedCount = 0;
    let failedCount = 0;
    let totalSize = 0;

    for (const entry of this.memoryCache.values()) {
      if (entry.isLoaded && !entry.hasError) {
        loadedCount++;
      } else if (entry.hasError) {
        failedCount++;
      }
      
      if (entry.size) {
        totalSize += entry.size;
      }
    }

    const totalRequests = this.cacheHits + this.cacheMisses;
    const hitRate = totalRequests > 0 ? (this.cacheHits / totalRequests) * 100 : 0;

    return {
      totalEntries: this.memoryCache.size,
      loadedImages: loadedCount,
      failedImages: failedCount,
      cacheSize: totalSize,
      cacheHitRate: hitRate,
      lastPrefetchTime: this.prefetchStartTime
    };
  }

  /**
   * Persist memory cache to AsyncStorage
   */
  private async persistCache(): Promise<void> {
    try {
      const cacheObject: Record<string, CacheEntry> = {};
      
      // Convert Map to object for JSON serialization
      for (const [symbol, entry] of this.memoryCache.entries()) {
        // Only persist successful entries to save space
        if (entry.isLoaded && !entry.hasError) {
          cacheObject[symbol] = entry;
        }
      }

      await AsyncStorage.setItem(this.CACHE_KEY, JSON.stringify(cacheObject));
      console.log(`💾 Persisted ${Object.keys(cacheObject).length} cache entries`);
      
    } catch (error) {
      console.error('❌ Failed to persist cache:', error);
    }
  }

  /**
   * Clear all cache data
   */
  public async clearCache(): Promise<void> {
    this.memoryCache.clear();
    this.cacheHits = 0;
    this.cacheMisses = 0;
    
    try {
      await AsyncStorage.removeItem(this.CACHE_KEY);
      console.log('🗑️ Cache cleared');
    } catch (error) {
      console.error('❌ Failed to clear persisted cache:', error);
    }
  }

  /**
   * Normalize symbol for consistent caching
   */
  private normalizeSymbol(symbol: string): string {
    return symbol.toLowerCase().replace(/^(1m|1k|1000)/, '');
  }

  /**
   * Determine image format for symbol
   */
  private getImageFormat(symbol: string): string {
    if (this.WEBP_SYMBOLS.includes(symbol)) return 'webp';
    return 'svg'; // Default to SVG
  }

  /**
   * Force refresh a specific symbol
   */
  public async refreshSymbol(symbol: string): Promise<boolean> {
    const cleanSymbol = this.normalizeSymbol(symbol);
    this.memoryCache.delete(cleanSymbol);
    return await this.prefetchSingle(cleanSymbol, true);
  }

  /**
   * Get detailed cache info for debugging
   */
  public getCacheInfo(symbol: string): CacheEntry | null {
    const cleanSymbol = this.normalizeSymbol(symbol);
    return this.memoryCache.get(cleanSymbol) || null;
  }

  /**
   * Force prefetch (bypass throttling) - for testing and manual triggers
   */
  public async forcePrefetch(symbols: string[]): Promise<PrefetchResult[]> {
    console.log('🔧 FORCE prefetching requested, bypassing all throttling...');
    
    // Reset throttling state
    this.isPrefetching = false;
    this.lastPrefetchTime = 0;
    this.prefetchPromise = null;
    
    // Execute prefetch
    return await this.prefetchAllMarkets(symbols);
  }

  /**
   * ✅ NEW: Trigger Base64 caching in background for instant loading
   */
  private triggerBase64CachingBackground(results: PrefetchResult[]): void {
    // Run in background without blocking
    setTimeout(async () => {
      const imageMap: Record<string, string> = {};
      
      for (const result of results) {
        if (result.success) {
          const entry = this.memoryCache.get(this.normalizeSymbol(result.symbol));
          if (entry && entry.isLoaded && !entry.hasError) {
            imageMap[result.symbol] = entry.url;
          }
        }
      }
      
      if (Object.keys(imageMap).length > 0) {
        console.log(`🔄 Starting background Base64 caching for ${Object.keys(imageMap).length} images...`);
        const cachedCount = await base64ImageCache.cacheMultipleImages(imageMap);
        console.log(`✅ Background Base64 caching completed: ${cachedCount}/${Object.keys(imageMap).length} images`);
      }
    }, 100); // Small delay to avoid blocking main thread
  }

  /**
   * Mark an image as unavailable (for error handling)
   */
  public markImageUnavailable(symbol: string): void {
    const cleanSymbol = this.normalizeSymbol(symbol);
    const entry = this.memoryCache.get(cleanSymbol);
    
    if (entry) {
      entry.hasError = true;
      entry.isLoaded = false;
      // Reduced logging for betting markets to prevent spam
      if (!cleanSymbol.includes('BET')) {
        console.warn(`🚫 Marked ${cleanSymbol} as unavailable in cache`);
      }
    }
  }
}

// Export singleton instance
export const enhancedImageCache = EnhancedImageCache.getInstance();
