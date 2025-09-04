/**
 * Centralized Z-Index Layer Management System
 * 
 * This system ensures consistent layering across the entire application
 * and prevents z-index conflicts between components.
 * 
 * Layer Structure (from bottom to top):
 * - Base Content: 0-10
 * - UI Elements: 10-99  
 * - Header/Navigation: 100-999
 * - Modals/Overlays: 1000-9999
 * - System/Toast: 10000+
 */

export const Z_INDEX_LAYERS = {
  // Base content layers (0-10)
  BASE_CONTENT: 1,
  SCROLL_CONTENT: 1,
  CHART_BACKGROUND: 2,
  
  // UI element layers (10-99)
  POSITION_CARDS: 10,
  TRADE_CONTROLS: 15,
  BUTTONS: 20,
  INDICATORS: 25,
  LOADING_OVERLAYS: 30,
  
  // Header and navigation layers (100-999)
  HEADER_BLUR_BACKGROUND: 99,  // New: Our animated blur layer
  HEADER_CONTENT: 100,
  TAB_BAR: 999,
  TAB_BAR_MAX: 999999, // Existing CustomTabBar value
  
  // Modal and overlay layers (1000-9999)
  DRAWER_BACKDROP: 1000,
  MODAL_BACKDROP: 1500,
  MODAL_CONTENT: 2000,
  DROPDOWN_MENUS: 2500,
  LEVERAGE_DRAWER: 3000,
  
  // System layers (10000+)
  TOAST_NOTIFICATIONS: 999999, // Must be above all modals and drawers
  SYSTEM_MODALS: 10000,
  DEBUG_OVERLAYS: 99999,
  DEPOSIT_MODAL_MAX: 99999, // Existing high value modals
} as const;

export type ZIndexLayer = typeof Z_INDEX_LAYERS[keyof typeof Z_INDEX_LAYERS];

/**
 * Utility function to get a z-index value with optional offset
 * @param layer - The base layer from Z_INDEX_LAYERS
 * @param offset - Optional offset to add to the base layer (default: 0)
 * @returns The calculated z-index value
 */
export const getZIndex = (layer: ZIndexLayer, offset: number = 0): number => {
  return layer + offset;
};

/**
 * Platform-specific elevation values for Android
 * These correspond to the z-index layers but provide Material Design elevation
 */
export const ELEVATION_LAYERS = {
  BASE: 0,
  CARD: 2,
  BUTTON: 4,
  MODAL: 8,
  HEADER: 4,
  TOAST: 12,
  SYSTEM: 20,
} as const;

/**
 * Get appropriate elevation for Android based on z-index layer
 * @param zIndex - The z-index value
 * @returns Appropriate elevation value for Android
 */
export const getElevationFromZIndex = (zIndex: number): number => {
  if (zIndex < 10) return ELEVATION_LAYERS.BASE;
  if (zIndex < 100) return ELEVATION_LAYERS.CARD;
  if (zIndex < 1000) return ELEVATION_LAYERS.HEADER;
  if (zIndex < 10000) return ELEVATION_LAYERS.MODAL;
  return ELEVATION_LAYERS.SYSTEM;
};