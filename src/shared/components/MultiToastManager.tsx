import React, { useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CustomToast from './CustomToast';
import { Z_INDEX_LAYERS } from '@/shared/config/zIndexLayers';

export interface ToastItem {
  id: string;
  message: string;
  isError?: boolean;
  isSuccess?: boolean;
  marketLogo?: string;
  priority?: 'high' | 'normal' | 'low';
  autoHide?: boolean;
  duration?: number;
  timestamp: number;
}

interface MultiToastManagerProps {
  toasts: ToastItem[];
  onRemoveToast: (id: string) => void;
  maxVisible?: number;
  stackSpacing?: number;
}

const { height: screenHeight } = Dimensions.get('window');
const TOAST_HEIGHT = 64; // Reduced height for more compact layout
const STACK_SPACING = 4; // Reduced spacing for tighter stacking
const MAX_VISIBLE_TOASTS = 3; // Maximum toasts visible at once

/**
 * MultiToastManager - Manages multiple toast notifications with smart positioning
 * 
 * Features:
 * - Queue-based toast management
 * - Vertical stacking with smooth animations
 * - Priority-based ordering
 * - Performance optimized with minimal re-renders
 * - Auto-cleanup and memory management
 */
const MultiToastManager: React.FC<MultiToastManagerProps> = React.memo(({
  toasts,
  onRemoveToast,
  maxVisible = MAX_VISIBLE_TOASTS,
  stackSpacing = STACK_SPACING,
}) => {
  const { top } = useSafeAreaInsets();
  const timeoutRefs = useRef<Map<string, NodeJS.Timeout>>(new Map());

  // ✅ PERFORMANCE: Memoized visible toasts calculation
  const visibleToasts = React.useMemo(() => {
    // Sort by priority and timestamp
    const sorted = [...toasts].sort((a, b) => {
      // High priority first
      const priorityOrder = { high: 3, normal: 2, low: 1 };
      const aPriority = priorityOrder[a.priority || 'normal'];
      const bPriority = priorityOrder[b.priority || 'normal'];
      
      if (aPriority !== bPriority) {
        return bPriority - aPriority;
      }
      
      // Then by timestamp (newest first)
      return b.timestamp - a.timestamp;
    });
    
    // Limit visible count for performance
    return sorted.slice(0, maxVisible);
  }, [toasts, maxVisible]);

  // ✅ CLEANUP: Auto-hide timer management
  const setupAutoHideTimer = useCallback((toast: ToastItem) => {
    if (!toast.autoHide) return;
    
    const duration = toast.duration || 3000;
    const timer = setTimeout(() => {
      console.log(`🗑️ Auto-removing toast: ${toast.id}`);
      onRemoveToast(toast.id);
      timeoutRefs.current.delete(toast.id);
    }, duration);
    
    timeoutRefs.current.set(toast.id, timer);
  }, [onRemoveToast]);

  // ✅ LIFECYCLE: Setup timers for new toasts
  useEffect(() => {
    visibleToasts.forEach(toast => {
      if (!timeoutRefs.current.has(toast.id)) {
        setupAutoHideTimer(toast);
      }
    });

    // Cleanup timers for removed toasts
    return () => {
      timeoutRefs.current.forEach((timer, id) => {
        if (!visibleToasts.find(t => t.id === id)) {
          clearTimeout(timer);
          timeoutRefs.current.delete(id);
        }
      });
    };
  }, [visibleToasts, setupAutoHideTimer]);

  // ✅ CLEANUP: Clear all timers on unmount
  useEffect(() => {
    return () => {
      timeoutRefs.current.forEach(timer => clearTimeout(timer));
      timeoutRefs.current.clear();
    };
  }, []);

  // ✅ INTERACTION: Handle manual toast dismissal
  const handleToastHide = useCallback((toastId: string) => {
    const timer = timeoutRefs.current.get(toastId);
    if (timer) {
      clearTimeout(timer);
      timeoutRefs.current.delete(toastId);
    }
    onRemoveToast(toastId);
  }, [onRemoveToast]);

  // ✅ PERFORMANCE: Early return if no toasts
  if (visibleToasts.length === 0) {
    return null;
  }

  return (
    <View style={[styles.container, { top: top + 15 }]} pointerEvents="box-none">
      {visibleToasts.map((toast, index) => {
        // ✅ ENHANCED: More compact and smoother stacking calculations
        const translateY = index * (TOAST_HEIGHT * 0.8 + stackSpacing); // Overlap toasts more
        
        // ✅ SMOOTHER: Better opacity curve for depth perception
        const opacity = index === 0 ? 1 : Math.max(0.92 - (index * 0.12), 0.6);
        
        // ✅ SUBTLE: More subtle scale reduction for elegant layering
        const scale = index === 0 ? 1 : Math.max(0.97 - (index * 0.03), 0.88);

        return (
          <View
            key={toast.id}
            style={[
              styles.toastContainer,
              {
                transform: [{ translateY }],
                opacity,
                zIndex: Z_INDEX_LAYERS.TOAST_NOTIFICATIONS - index, // Ensure proper layering
              },
            ]}
            pointerEvents="box-none"
          >
            <CustomToast
              isVisible={true}
              message={toast.message}
              isError={toast.isError}
              isSuccess={toast.isSuccess}
              marketLogo={toast.marketLogo}
              onHide={() => handleToastHide(toast.id)}
              autoHide={false} // We handle auto-hide in the manager
              stackIndex={index}
              stackScale={scale}
              // ✅ STAGGER: Slight delay for smooth sequential entrance
              animationDelay={index * 50} // 50ms stagger for buttery smooth entrance
            />
          </View>
        );
      })}
    </View>
  );
});

MultiToastManager.displayName = 'MultiToastManager';

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: Z_INDEX_LAYERS.TOAST_NOTIFICATIONS,
  },
  toastContainer: {
    position: 'absolute',
    left: 16,
    right: 16,
  },
});

export default MultiToastManager;
