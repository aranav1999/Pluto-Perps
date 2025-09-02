/**
 * Base64 Image Cache Service
 * 
 * Provides persistent Base64 image caching for instant loading
 * Converts SVG/PNG images to Base64 and stores in AsyncStorage
 * Eliminates image loading delays and context loss issues
 * 
 * Features:
 * - Base64 conversion and persistent storage
 * - Instant image availability on app restart
 * - Smart cache invalidation with TTL
 * - Optimized for mobile performance
 * - Background processing to avoid UI blocking
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'react-native';

// Cache entry interface
interface Base64CacheEntry {
  base64Data: string;
  originalUrl: string;
  format: 'svg' | 'png' | 'jpg' | 'webp';
  timestamp: number;
  size: number; // File size in bytes
  isValid: boolean;
}

// Cache statistics
interface CacheStats {
  totalEntries: number;
  totalSize: number; // Total cache size in bytes
  hitRate: number;
  avgLoadTime: number;
}

export class Base64ImageCacheService {
  private static instance: Base64ImageCacheService;
  private memoryCache = new Map<string, Base64CacheEntry>();
  private readonly CACHE_KEY = 'base64_image_cache_v1';
  private readonly MAX_CACHE_SIZE = 50 * 1024 * 1024; // 50MB max cache
  private readonly CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days
  private readonly MAX_IMAGE_SIZE = 2 * 1024 * 1024; // 2MB per image
  
  // Performance tracking
  private cacheHits = 0;
  private cacheMisses = 0;
  private isInitialized = false;
  private initializationPromise: Promise<void> | null = null;

  // Priority symbols for immediate caching
  private readonly PRIORITY_SYMBOLS = [
    'sol', 'btc', 'eth', 'usdc', 'sui', 'jup', 'wif', 'hype',
    'trump', 'drift', 'xrp', 'fartcoin', 'pyth', 'pengu'
  ];

  private constructor() {}

  public static getInstance(): Base64ImageCacheService {
    if (!Base64ImageCacheService.instance) {
      Base64ImageCacheService.instance = new Base64ImageCacheService();
    }
    return Base64ImageCacheService.instance;
  }

  /**
   * Initialize the cache system
   */
  public async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    this.initializationPromise = this._performInitialization();
    return this.initializationPromise;
  }

  private async _performInitialization(): Promise<void> {
    const startTime = Date.now();
    console.log('🖼️ Base64ImageCache: Initializing...');

    try {
      await this.loadCacheFromStorage();
      await this.cleanExpiredEntries();
      
      const loadTime = Date.now() - startTime;
      const cacheSize = this.getCurrentCacheSize();
      
      console.log(`✅ Base64ImageCache: Initialized in ${loadTime}ms with ${this.memoryCache.size} entries (${(cacheSize / 1024 / 1024).toFixed(1)}MB)`);
      
      this.isInitialized = true;
    } catch (error) {
      console.error('❌ Base64ImageCache initialization failed:', error);
      this.isInitialized = true; // Continue without cache
    }
  }

  /**
   * Get Base64 image data immediately (synchronous)
   */
  public getBase64Image(symbol: string): string | null {
    const cleanSymbol = this.normalizeSymbol(symbol);
    const entry = this.memoryCache.get(cleanSymbol);
    
    if (entry && entry.isValid && !this.isExpired(entry)) {
      this.cacheHits++;
      return entry.base64Data;
    }
    
    this.cacheMisses++;
    return null;
  }

  /**
   * Check if image is available in cache
   */
  public isImageAvailable(symbol: string): boolean {
    const cleanSymbol = this.normalizeSymbol(symbol);
    const entry = this.memoryCache.get(cleanSymbol);
    return entry != null && entry.isValid && !this.isExpired(entry);
  }

  /**
   * Get original URL for symbol
   */
  public getOriginalUrl(symbol: string): string | null {
    const cleanSymbol = this.normalizeSymbol(symbol);
    const entry = this.memoryCache.get(cleanSymbol);
    return entry?.originalUrl || null;
  }

  /**
   * Cache an image from URL and convert to Base64
   */
  public async cacheImageFromUrl(symbol: string, imageUrl: string): Promise<boolean> {
    const cleanSymbol = this.normalizeSymbol(symbol);
    
    try {
      // Check if already cached and valid
      if (this.isImageAvailable(cleanSymbol)) {
        return true;
      }

      console.log(`📥 Caching image for ${cleanSymbol}: ${imageUrl}`);
      
      // Download and convert to Base64
      const base64Data = await this.downloadAndConvertToBase64(imageUrl);
      
      if (!base64Data) {
        return false;
      }

      // Create cache entry
      const entry: Base64CacheEntry = {
        base64Data,
        originalUrl: imageUrl,
        format: this.getImageFormat(imageUrl),
        timestamp: Date.now(),
        size: base64Data.length,
        isValid: true
      };

      // Check size limits
      if (entry.size > this.MAX_IMAGE_SIZE) {
        console.warn(`⚠️ Image too large for ${cleanSymbol}: ${(entry.size / 1024 / 1024).toFixed(1)}MB`);
        return false;
      }

      // Add to memory cache
      this.memoryCache.set(cleanSymbol, entry);
      
      // Ensure cache size limits
      await this.enforeCacheSizeLimit();
      
      // Persist to storage (async)
      this.persistCacheAsync();
      
      console.log(`✅ Cached ${cleanSymbol}: ${(entry.size / 1024).toFixed(1)}KB`);
      return true;
      
    } catch (error) {
      console.error(`❌ Failed to cache image for ${cleanSymbol}:`, error);
      return false;
    }
  }

  /**
   * Cache multiple images in parallel
   */
  public async cacheMultipleImages(imageMap: Record<string, string>): Promise<number> {
    const entries = Object.entries(imageMap);
    const BATCH_SIZE = 5; // Process 5 images concurrently
    let successCount = 0;

    console.log(`🎯 Caching ${entries.length} images in parallel batches...`);

    for (let i = 0; i < entries.length; i += BATCH_SIZE) {
      const batch = entries.slice(i, i + BATCH_SIZE);
      
      const results = await Promise.allSettled(
        batch.map(([symbol, url]) => this.cacheImageFromUrl(symbol, url))
      );

      results.forEach((result, index) => {
        if (result.status === 'fulfilled' && result.value) {
          successCount++;
        } else {
          console.warn(`⚠️ Failed to cache ${batch[index][0]}`);
        }
      });

      // Small delay between batches
      if (i + BATCH_SIZE < entries.length) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }

    console.log(`✅ Base64 cache batch completed: ${successCount}/${entries.length} images cached`);
    return successCount;
  }

  /**
   * Download image and convert to Base64 (skip SVGs - they don't work with React Native Image)
   */
  private async downloadAndConvertToBase64(imageUrl: string): Promise<string | null> {
    try {
      // Skip SVG files - React Native Image component can't handle SVG Base64
      if (imageUrl.toLowerCase().includes('.svg')) {
        console.log(`⏭️ Skipping SVG for Base64 conversion: ${imageUrl}`);
        return null;
      }

      const response = await fetch(imageUrl);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const blob = await response.blob();
      
      // Double-check content type to avoid SVGs
      if (blob.type.includes('svg')) {
        console.log(`⏭️ Skipping SVG blob for Base64 conversion: ${imageUrl}`);
        return null;
      }
      
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      
    } catch (error) {
      console.warn(`⚠️ Failed to download image: ${imageUrl}`, error);
      return null;
    }
  }

  /**
   * Load cache from AsyncStorage
   */
  private async loadCacheFromStorage(): Promise<void> {
    try {
      const stored = await AsyncStorage.getItem(this.CACHE_KEY);
      if (!stored) {
        return;
      }

      const parsedCache = JSON.parse(stored);
      let loadedCount = 0;
      let expiredCount = 0;

      for (const [symbol, entry] of Object.entries(parsedCache)) {
        const cacheEntry = entry as Base64CacheEntry;
        
        if (this.isExpired(cacheEntry)) {
          expiredCount++;
          continue;
        }

        this.memoryCache.set(symbol, cacheEntry);
        loadedCount++;
      }

      console.log(`📁 Loaded ${loadedCount} cached images, expired ${expiredCount} entries`);
      
    } catch (error) {
      console.error('❌ Failed to load cache from storage:', error);
    }
  }

  /**
   * Persist cache to AsyncStorage (async, non-blocking)
   */
  private persistCacheAsync(): void {
    // Run in background without blocking UI
    setTimeout(async () => {
      try {
        const cacheObject = Object.fromEntries(this.memoryCache);
        await AsyncStorage.setItem(this.CACHE_KEY, JSON.stringify(cacheObject));
      } catch (error) {
        console.error('❌ Failed to persist cache:', error);
      }
    }, 0);
  }

  /**
   * Clean expired entries
   */
  private async cleanExpiredEntries(): Promise<void> {
    let cleanedCount = 0;
    
    for (const [symbol, entry] of this.memoryCache.entries()) {
      if (this.isExpired(entry)) {
        this.memoryCache.delete(symbol);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      console.log(`🧹 Cleaned ${cleanedCount} expired cache entries`);
    }
  }

  /**
   * Enforce cache size limits
   */
  private async enforeCacheSizeLimit(): Promise<void> {
    const currentSize = this.getCurrentCacheSize();
    
    if (currentSize <= this.MAX_CACHE_SIZE) {
      return;
    }

    console.log(`🧹 Cache size exceeded (${(currentSize / 1024 / 1024).toFixed(1)}MB), cleaning...`);

    // Sort by timestamp (oldest first) and non-priority symbols first
    const entries = Array.from(this.memoryCache.entries())
      .sort((a, b) => {
        const [symbolA, entryA] = a;
        const [symbolB, entryB] = b;
        
        const isPriorityA = this.PRIORITY_SYMBOLS.includes(symbolA.toLowerCase());
        const isPriorityB = this.PRIORITY_SYMBOLS.includes(symbolB.toLowerCase());
        
        // Keep priority symbols, remove non-priority first
        if (isPriorityA && !isPriorityB) return 1;
        if (!isPriorityA && isPriorityB) return -1;
        
        // Sort by timestamp (oldest first)
        return entryA.timestamp - entryB.timestamp;
      });

    // Remove entries until we're under the limit
    let removedCount = 0;
    for (const [symbol] of entries) {
      this.memoryCache.delete(symbol);
      removedCount++;
      
      if (this.getCurrentCacheSize() <= this.MAX_CACHE_SIZE * 0.8) {
        break; // Remove 20% extra buffer
      }
    }

    console.log(`🧹 Removed ${removedCount} entries to free space`);
  }

  /**
   * Get current cache size in bytes
   */
  private getCurrentCacheSize(): number {
    let totalSize = 0;
    for (const entry of this.memoryCache.values()) {
      totalSize += entry.size;
    }
    return totalSize;
  }

  /**
   * Check if cache entry is expired
   */
  private isExpired(entry: Base64CacheEntry): boolean {
    return Date.now() - entry.timestamp > this.CACHE_TTL;
  }

  /**
   * Normalize symbol name
   */
  private normalizeSymbol(symbol: string): string {
    return symbol.toLowerCase().replace(/[-_]/g, '').trim();
  }

  /**
   * Get image format from URL
   */
  private getImageFormat(url: string): 'svg' | 'png' | 'jpg' | 'webp' {
    const lower = url.toLowerCase();
    if (lower.includes('.svg')) return 'svg';
    if (lower.includes('.webp')) return 'webp';
    if (lower.includes('.jpg') || lower.includes('.jpeg')) return 'jpg';
    return 'png';
  }

  /**
   * Get cache statistics
   */
  public getCacheStats(): CacheStats {
    const totalEntries = this.memoryCache.size;
    const totalSize = this.getCurrentCacheSize();
    const totalAccess = this.cacheHits + this.cacheMisses;
    const hitRate = totalAccess > 0 ? (this.cacheHits / totalAccess) * 100 : 0;

    return {
      totalEntries,
      totalSize,
      hitRate,
      avgLoadTime: 0 // Base64 is instant
    };
  }

  /**
   * Clear all cache
   */
  public async clearCache(): Promise<void> {
    this.memoryCache.clear();
    await AsyncStorage.removeItem(this.CACHE_KEY);
    this.cacheHits = 0;
    this.cacheMisses = 0;
    console.log('🧹 Base64 cache cleared');
  }

  /**
   * Force cache a specific symbol immediately
   */
  public async forceCacheSymbol(symbol: string, imageUrl: string): Promise<boolean> {
    return await this.cacheImageFromUrl(symbol, imageUrl);
  }
}

// Export singleton instance
export const base64ImageCache = Base64ImageCacheService.getInstance();
