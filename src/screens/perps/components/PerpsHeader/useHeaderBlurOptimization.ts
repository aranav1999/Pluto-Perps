import { useEffect, useRef, useCallback } from 'react';
import { Animated, Platform } from 'react-native';

/**
 * Performance optimization hook for header blur animations
 * 
 * Provides intelligent throttling and frame rate monitoring
 * to ensure smooth 60fps animations without impacting scroll performance
 */
export const useHeaderBlurOptimization = (scrollY: Animated.Value) => {
  const lastUpdateTime = useRef(0);
  const frameRateMonitor = useRef<number[]>([]);
  const isAnimating = useRef(false);
  
  // Throttled update function to prevent excessive re-renders
  const throttledUpdate = useCallback((callback: () => void, delay: number = 16) => {
    const now = Date.now();
    const timeSinceLastUpdate = now - lastUpdateTime.current;
    
    if (timeSinceLastUpdate >= delay) {
      callback();
      lastUpdateTime.current = now;
    }
  }, []);
  
  // Frame rate monitoring for development
  const monitorFrameRate = useCallback(() => {
    if (__DEV__ && Platform.OS === 'ios') {
      const now = Date.now();
      frameRateMonitor.current.push(now);
      
      // Keep only last 10 frames for calculation
      if (frameRateMonitor.current.length > 10) {
        frameRateMonitor.current.shift();
      }
      
      // Calculate FPS every 10 frames
      if (frameRateMonitor.current.length === 10) {
        const totalTime = now - frameRateMonitor.current[0];
        const fps = (10 * 1000) / totalTime;
        
        if (fps < 55) { // Warn if dropping below 55fps
          console.warn('⚠️ Header blur animation FPS dropped to:', fps.toFixed(1));
        }
      }
    }
  }, []);
  
  // Memory cleanup
  useEffect(() => {
    return () => {
      frameRateMonitor.current = [];
      isAnimating.current = false;
    };
  }, []);
  
  // Optimized scroll listener
  const createOptimizedListener = useCallback((onScroll: (value: number) => void) => {
    return scrollY.addListener(({ value }) => {
      throttledUpdate(() => {
        monitorFrameRate();
        onScroll(value);
      });
    });
  }, [scrollY, throttledUpdate, monitorFrameRate]);
  
  return {
    throttledUpdate,
    monitorFrameRate,
    createOptimizedListener,
    isAnimating: isAnimating.current,
  };
};