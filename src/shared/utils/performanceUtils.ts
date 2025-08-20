// ✅ PERFORMANCE: Utility functions for optimizing app performance and memory management

import { InteractionManager } from 'react-native';

/**
 * ✅ PERFORMANCE: Defer non-critical tasks until after interactions complete
 */
export const deferTask = (task: () => void | Promise<void>, delay: number = 0) => {
  return new Promise<void>((resolve) => {
    InteractionManager.runAfterInteractions(async () => {
      if (delay > 0) {
        setTimeout(async () => {
          await task();
          resolve();
        }, delay);
      } else {
        await task();
        resolve();
      }
    });
  });
};

/**
 * ✅ PERFORMANCE: Batch multiple state updates to prevent excessive re-renders
 */
export const batchUpdates = <T>(
  updates: Array<() => void>,
  callback?: () => void
) => {
  // Use React's unstable_batchedUpdates if available, otherwise just execute
  const ReactNative = require('react-native');
  if (ReactNative.unstable_batchedUpdates) {
    ReactNative.unstable_batchedUpdates(() => {
      updates.forEach(update => update());
      callback?.();
    });
  } else {
    updates.forEach(update => update());
    callback?.();
  }
};

/**
 * ✅ PERFORMANCE: Create a performance monitor for tracking component render times
 */
export class PerformanceMonitor {
  private static instance: PerformanceMonitor;
  private renderTimes: Map<string, number[]> = new Map();
  private animationFrames: Set<number> = new Set();
  private timers: Set<NodeJS.Timeout> = new Set();

  static getInstance(): PerformanceMonitor {
    if (!PerformanceMonitor.instance) {
      PerformanceMonitor.instance = new PerformanceMonitor();
    }
    return PerformanceMonitor.instance;
  }

  /**
   * Start tracking render time for a component
   */
  startRender(componentName: string): () => void {
    const startTime = performance.now();
    
    return () => {
      const endTime = performance.now();
      const renderTime = endTime - startTime;
      
      if (!this.renderTimes.has(componentName)) {
        this.renderTimes.set(componentName, []);
      }
      
      const times = this.renderTimes.get(componentName)!;
      times.push(renderTime);
      
      // Keep only last 10 render times to prevent memory leaks
      if (times.length > 10) {
        times.shift();
      }
      
      // Log slow renders in development
      if (__DEV__ && renderTime > 16) { // 16ms = 60fps threshold
        console.warn(`🐌 Slow render: ${componentName} took ${renderTime.toFixed(2)}ms`);
      }
    };
  }

  /**
   * Get average render time for a component
   */
  getAverageRenderTime(componentName: string): number {
    const times = this.renderTimes.get(componentName);
    if (!times || times.length === 0) return 0;
    
    return times.reduce((sum, time) => sum + time, 0) / times.length;
  }

  /**
   * Register an animation frame for cleanup
   */
  registerAnimationFrame(frameId: number): void {
    this.animationFrames.add(frameId);
  }

  /**
   * Register a timer for cleanup
   */
  registerTimer(timerId: NodeJS.Timeout): void {
    this.timers.add(timerId);
  }

  /**
   * Clean up all registered resources
   */
  cleanup(): void {
    // Cancel all animation frames
    this.animationFrames.forEach(frameId => {
      cancelAnimationFrame(frameId);
    });
    this.animationFrames.clear();

    // Clear all timers
    this.timers.forEach(timerId => {
      clearTimeout(timerId);
    });
    this.timers.clear();

    // Clear render time tracking
    this.renderTimes.clear();
  }

  /**
   * Get performance report
   */
  getPerformanceReport(): {
    components: Record<string, { avgRenderTime: number; renderCount: number }>;
    activeAnimationFrames: number;
    activeTimers: number;
  } {
    const components: Record<string, { avgRenderTime: number; renderCount: number }> = {};
    
    this.renderTimes.forEach((times, componentName) => {
      components[componentName] = {
        avgRenderTime: this.getAverageRenderTime(componentName),
        renderCount: times.length,
      };
    });

    return {
      components,
      activeAnimationFrames: this.animationFrames.size,
      activeTimers: this.timers.size,
    };
  }
}

/**
 * ✅ PERFORMANCE: Hook for tracking component render performance
 */
export const usePerformanceTracking = (componentName: string) => {
  const monitor = PerformanceMonitor.getInstance();
  
  return {
    startRender: () => monitor.startRender(componentName),
    getAverageRenderTime: () => monitor.getAverageRenderTime(componentName),
  };
};

/**
 * ✅ PERFORMANCE: Optimized debounce for high-frequency updates
 */
export const optimizedDebounce = <T extends (...args: any[]) => any>(
  func: T,
  delay: number
): T => {
  let timeoutId: NodeJS.Timeout | null = null;
  let lastCallTime = 0;
  
  return ((...args: Parameters<T>) => {
    const now = Date.now();
    
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    
    // If called too frequently, just defer
    if (now - lastCallTime < delay / 2) {
      timeoutId = setTimeout(() => {
        lastCallTime = Date.now();
        func(...args);
      }, delay);
    } else {
      // Otherwise execute immediately
      lastCallTime = now;
      func(...args);
    }
  }) as T;
};

/**
 * ✅ PERFORMANCE: Memory-efficient animation value pool
 */
export class AnimationValuePool {
  private static instance: AnimationValuePool;
  private availableValues: any[] = [];
  private usedValues: Set<any> = new Set();

  static getInstance(): AnimationValuePool {
    if (!AnimationValuePool.instance) {
      AnimationValuePool.instance = new AnimationValuePool();
    }
    return AnimationValuePool.instance;
  }

  /**
   * Get a reusable Animated.Value
   */
  getValue(initialValue: number = 0): any {
    const { Animated } = require('react-native');
    
    let value = this.availableValues.pop();
    if (!value) {
      value = new Animated.Value(initialValue);
    } else {
      value.setValue(initialValue);
    }
    
    this.usedValues.add(value);
    return value;
  }

  /**
   * Return an Animated.Value to the pool
   */
  returnValue(value: any): void {
    if (this.usedValues.has(value)) {
      this.usedValues.delete(value);
      this.availableValues.push(value);
      
      // Limit pool size to prevent memory leaks
      if (this.availableValues.length > 20) {
        this.availableValues.shift();
      }
    }
  }

  /**
   * Clean up the pool
   */
  cleanup(): void {
    this.availableValues.length = 0;
    this.usedValues.clear();
  }
}

/**
 * ✅ PERFORMANCE: Log performance metrics in development
 */
export const logPerformanceMetrics = () => {
  if (!__DEV__) return;
  
  const monitor = PerformanceMonitor.getInstance();
  const report = monitor.getPerformanceReport();
  
  console.log('📊 Performance Report:');
  console.table(report.components);
  console.log(`🎬 Active Animation Frames: ${report.activeAnimationFrames}`);
  console.log(`⏰ Active Timers: ${report.activeTimers}`);
};
