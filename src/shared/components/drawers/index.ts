/**
 * Unified Drawer System - Main exports
 * 
 * This module provides a consistent drawer experience across the entire application
 */

// Main components
export { BaseDrawer, ScrollableBaseDrawer, LoadingDrawer, ErrorDrawer } from './BaseDrawer';
export { default as ConfirmClosePositionDrawer } from './ConfirmClosePositionDrawer';

// Hooks
export { useDrawerAnimations } from './hooks/useDrawerAnimations';
export { useDrawerGestures } from './hooks/useDrawerGestures';
export { useDrawerKeyboard } from './hooks/useDrawerKeyboard';

// Types
export type {
  BaseDrawerProps,
  DrawerHeaderProps,
  DrawerAnimationState,
  DrawerGestureHandlers,
  UseDrawerAnimationsReturn,
  UseDrawerGesturesReturn,
  UseDrawerKeyboardReturn,
} from './types/DrawerTypes';

// Constants
export { DRAWER_CONFIG } from './utils/drawerConstants';
export type { DrawerConfig } from './utils/drawerConstants';

// Styles
export { default as BaseDrawerStyles } from './BaseDrawer.styles';