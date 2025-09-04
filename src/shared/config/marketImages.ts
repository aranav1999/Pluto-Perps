/**
 * Local Market Images Configuration
 * 
 * All market images are now bundled locally for instant loading
 * Uses static imports for Metro bundler compatibility
 * 
 * Benefits:
 * - INSTANT loading (0ms - no network requests)
 * - 100% reliability (no network failures)
 * - Offline support
 * - App bundle includes all images
 * - Metro bundler can properly analyze static imports
 */

import { STATIC_MARKET_IMAGES } from './marketImageAssets';

/**
 * Local market image mapping for all MainnetPerpMarkets
 * All images are bundled with the app for instant access
 */
export const MARKET_IMAGES: Record<string, any> = STATIC_MARKET_IMAGES;

/**
 * Format mapping for symbols that use non-SVG formats
 */
export const MARKET_IMAGE_FORMATS: Record<string, 'svg' | 'webp' | 'png'> = {
  'WIF': 'webp',
  'BONK': 'webp',
  '1MBONK': 'webp',
  'PEPE': 'webp', 
  '1MPEPE': 'webp',
  // All others default to 'svg'
};

/**
 * Special filename mappings for symbols with custom filenames
 */
export const FILENAME_MAPPING: Record<string, string> = {
  'ETH': 'eth-v1.svg',
  'JLP': 'jlp-v1.svg',
  'INF': 'inf-v1.webp',
  'CBBTC': 'cbbtc-v1.svg',
};

/**
 * Get market image for a symbol (now returns local asset)
 * @param symbol - Market symbol (e.g., 'SOL', 'BTC', '1MBONK')
 * @returns Local image asset or fallback
 */
export function getMarketImageUrl(symbol: string): any {
  if (!symbol || typeof symbol !== 'string') {
    return MARKET_IMAGES['SOL']; // Default fallback
  }

  // Normalize symbol (remove prefixes, clean formatting)
  const cleanSymbol = symbol
    .trim()
    .toUpperCase()
    .replace(/^(1M|1K|1000)/, '') // Remove quantity prefixes
    .replace(/-PERP$/, '') // Remove -PERP suffix
    .replace(/\s+/g, ''); // Remove spaces

  // Try direct lookup first
  let imageAsset = MARKET_IMAGES[cleanSymbol];
  
  // Try original symbol if cleaning didn't work
  if (!imageAsset && symbol !== cleanSymbol) {
    imageAsset = MARKET_IMAGES[symbol.toUpperCase()];
  }

  // Final fallback to SOL
  return imageAsset || MARKET_IMAGES['SOL'];
}

/**
 * Check if a market image is available
 * @param symbol - Market symbol
 * @returns true if image asset exists in mapping
 */
export function hasMarketImage(symbol: string): boolean {
  const imageAsset = getMarketImageUrl(symbol);
  return imageAsset !== MARKET_IMAGES['SOL']; // Not using fallback
}

/**
 * Get all available market symbols
 * @returns Array of all symbols with images
 */
export function getAllMarketSymbols(): string[] {
  return Object.keys(MARKET_IMAGES);
}

/**
 * Symbol normalization for consistent caching
 * @param symbol - Raw symbol
 * @returns Normalized symbol
 */
export function normalizeMarketSymbol(symbol: string): string {
  return symbol
    .toLowerCase()
    .replace(/^(1m|1k|1000)/, '') // Remove prefixes
    .replace(/-perp$/, '') // Remove -PERP suffix
    .replace(/\s+/g, ''); // Remove spaces
}
