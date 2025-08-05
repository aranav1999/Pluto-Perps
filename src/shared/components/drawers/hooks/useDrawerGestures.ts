/**
 * Unified gesture handling for all drawer components
 * Provides consistent drag-to-close behavior
 */

import { useCallback } from 'react';
import { Animated } from 'react-native';
import { State } from 'react-native-gesture-handler';
import { DRAWER_CONFIG } from '../utils/drawerConstants';
import { UseDrawerGesturesReturn, DrawerAnimationState } from '../types/DrawerTypes';

interface UseDrawerGesturesProps {
  animationState: DrawerAnimationState;
  onClose: () => void;
  animateOut: () => Promise<void>;
  allowDragToClose?: boolean;
  allowBackdropClose?: boolean;
}

export const useDrawerGestures = ({
  animationState,
  onClose,
  animateOut,
  allowDragToClose = true,
  allowBackdropClose = true,
}: UseDrawerGesturesProps): UseDrawerGesturesReturn => {
  const { dragY, translateY } = animationState;

  // Handle pan gesture events
  const onGestureEvent = useCallback((event: any) => {
    if (!allowDragToClose) return;

    const { translationY } = event.nativeEvent;

    // Only allow downward dragging (positive values)
    const clampedTranslationY = Math.max(0, translationY);
    dragY.setValue(clampedTranslationY);
  }, [dragY, allowDragToClose]);

  // Handle pan gesture state changes
  const onHandlerStateChange = useCallback((event: any) => {
    if (!allowDragToClose) return;

    if (event.nativeEvent.oldState === State.ACTIVE) {
      const { translationY, velocityY } = event.nativeEvent;

      // Check if gesture should close the drawer
      const shouldClose = 
        translationY > DRAWER_CONFIG.DRAG_THRESHOLD || 
        velocityY > DRAWER_CONFIG.VELOCITY_THRESHOLD;

      if (shouldClose) {
        // Close the drawer with animation
        animateOut().then(() => {
          onClose();
        });
      } else {
        // Spring back to original position
        Animated.spring(dragY, {
          toValue: 0,
          ...DRAWER_CONFIG.SPRING_CONFIG,
        }).start();
      }
    }
  }, [dragY, allowDragToClose, animateOut, onClose]);

  // Handle backdrop press
  const handleBackdropPress = useCallback(() => {
    if (!allowBackdropClose) return;

    animateOut().then(() => {
      onClose();
    });
  }, [allowBackdropClose, animateOut, onClose]);

  return {
    gestureHandlers: {
      onGestureEvent,
      onHandlerStateChange,
    },
    handleBackdropPress,
  };
};