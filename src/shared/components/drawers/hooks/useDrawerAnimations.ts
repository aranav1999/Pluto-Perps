/**
 * Unified animation system for all drawer components
 * Provides consistent entrance/exit animations
 */

import { useRef, useCallback, useEffect } from 'react';
import { Animated, Dimensions } from 'react-native';
import { DRAWER_CONFIG } from '../utils/drawerConstants';
import { UseDrawerAnimationsReturn } from '../types/DrawerTypes';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface UseDrawerAnimationsProps {
  visible: boolean;
  onAnimationStart?: () => void;
  onAnimationEnd?: () => void;
  springConfig?: {
    tension?: number;
    friction?: number;
    useNativeDriver?: boolean;
  };
}

export const useDrawerAnimations = ({
  visible,
  onAnimationStart,
  onAnimationEnd,
  springConfig,
}: UseDrawerAnimationsProps): UseDrawerAnimationsReturn => {
  // Animation values
  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const isAnimatingRef = useRef(false);

  // Merge custom spring config with defaults
  const finalSpringConfig = {
    ...DRAWER_CONFIG.SPRING_CONFIG,
    ...springConfig,
  };

  // Animate drawer entrance
  const animateIn = useCallback((): Promise<void> => {
    return new Promise((resolve) => {
      isAnimatingRef.current = true;
      onAnimationStart?.();

      // Reset drag offset
      dragY.setValue(0);

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          ...finalSpringConfig,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          ...DRAWER_CONFIG.TIMING_CONFIG,
        }),
      ]).start(({ finished }) => {
        isAnimatingRef.current = false;
        if (finished) {
          onAnimationEnd?.();
          resolve();
        }
      });
    });
  }, [translateY, backdropOpacity, dragY, finalSpringConfig, onAnimationStart, onAnimationEnd]);

  // Animate drawer exit
  const animateOut = useCallback((): Promise<void> => {
    return new Promise((resolve) => {
      isAnimatingRef.current = true;
      onAnimationStart?.();

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: SCREEN_HEIGHT,
          ...finalSpringConfig,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          ...DRAWER_CONFIG.TIMING_CONFIG,
        }),
      ]).start(({ finished }) => {
        isAnimatingRef.current = false;
        if (finished) {
          dragY.setValue(0);
          onAnimationEnd?.();
          resolve();
        }
      });
    });
  }, [translateY, backdropOpacity, dragY, finalSpringConfig, onAnimationStart, onAnimationEnd]);

  // Reset all animations to initial state
  const resetAnimations = useCallback(() => {
    translateY.setValue(SCREEN_HEIGHT);
    backdropOpacity.setValue(0);
    dragY.setValue(0);
    isAnimatingRef.current = false;
  }, [translateY, backdropOpacity, dragY]);

  // Handle visibility changes
  useEffect(() => {
    if (visible) {
      // Small delay to ensure proper mounting
      const timer = setTimeout(() => {
        animateIn();
      }, 50);
      return () => clearTimeout(timer);
    }
    // Don't reset animations when visible becomes false
    // Let the modal disappear naturally with current animation state
  }, [visible, animateIn]);

  return {
    animationState: {
      translateY,
      backdropOpacity,
      dragY,
      isAnimating: isAnimatingRef.current,
    },
    animateIn,
    animateOut,
    resetAnimations,
  };
};