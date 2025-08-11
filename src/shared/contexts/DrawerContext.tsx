/**
 * Global Drawer Context - Manages 3D push back effect for all drawers
 * 
 * This context tracks when any BaseDrawer is visible and provides
 * animation state for the 3D push back effect on the main app content.
 */

import React, { createContext, useContext, useRef, useCallback, useEffect, useState } from 'react';
import { Animated } from 'react-native';

interface DrawerContextState {
  /** Whether any drawer is currently visible */
  isDrawerVisible: boolean;
  
  /** Animation values for the 3D transform effect */
  animationValues: {
    scale: Animated.Value;
    rotateX: Animated.Value;
    opacity: Animated.Value;
    borderRadius: Animated.Value;
  };
  
  /** Register a drawer as visible */
  registerDrawer: (id: string) => void;
  
  /** Unregister a drawer (no longer visible) */
  unregisterDrawer: (id: string) => void;
}

interface DrawerProviderProps {
  children: React.ReactNode;
}

const DrawerContext = createContext<DrawerContextState | undefined>(undefined);

export const DrawerProvider: React.FC<DrawerProviderProps> = ({ children }) => {
  // Track active drawers by ID
  const activeDrawers = useRef<Set<string>>(new Set());
  
  // Animation values for 3D push back effect
  const scale = useRef(new Animated.Value(1)).current;
  const rotateX = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const borderRadius = useRef(new Animated.Value(0)).current;
  
  // Current visibility state (reactive)
  const [visibleCount, setVisibleCount] = useState(0);
  const isDrawerVisible = visibleCount > 0;
  
  // Animation configuration for smooth 3D effect
  const animationConfig = {
    duration: 400,
    useNativeDriver: true,
  };
  
  // Apply 3D push back effect
  const applyPushBackEffect = useCallback(() => {
    Animated.parallel([
      Animated.timing(scale, {
        toValue: 0.92, // Scale down to 92%
        ...animationConfig,
      }),
      Animated.timing(rotateX, {
        toValue: 4, // Subtle 3D rotation in degrees
        ...animationConfig,
      }),
      Animated.timing(opacity, {
        toValue: 0.7, // Slight dimming
        ...animationConfig,
      }),
      // Rounded corners while content is pushed back
      Animated.timing(borderRadius, {
        toValue: 28,
        ...animationConfig,
        // borderRadius is not supported by native driver
        useNativeDriver: false,
      }),
    ]).start();
  }, [scale, rotateX, opacity, borderRadius]);
  
  // Remove 3D push back effect
  const removePushBackEffect = useCallback(() => {
    Animated.parallel([
      Animated.timing(scale, {
        toValue: 1,
        ...animationConfig,
      }),
      Animated.timing(rotateX, {
        toValue: 0,
        ...animationConfig,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        ...animationConfig,
      }),
      Animated.timing(borderRadius, {
        toValue: 0,
        ...animationConfig,
        useNativeDriver: false,
      }),
    ]).start();
  }, [scale, rotateX, opacity, borderRadius]);
  
  // Register a drawer as visible
  const registerDrawer = useCallback((id: string) => {
    const wasEmpty = activeDrawers.current.size === 0;
    activeDrawers.current.add(id);
    setVisibleCount(activeDrawers.current.size);
    
    // Apply effect only when first drawer opens
    if (wasEmpty) {
      applyPushBackEffect();
    }
  }, [applyPushBackEffect]);
  
  // Unregister a drawer
  const unregisterDrawer = useCallback((id: string) => {
    activeDrawers.current.delete(id);
    setVisibleCount(activeDrawers.current.size);
    
    // Remove effect when last drawer closes
    if (activeDrawers.current.size === 0) {
      removePushBackEffect();
    }
  }, [removePushBackEffect]);
  
  const contextValue: DrawerContextState = {
    isDrawerVisible,
    animationValues: {
      scale,
      rotateX,
      opacity,
      borderRadius,
    },
    registerDrawer,
    unregisterDrawer,
  };
  
  return (
    <DrawerContext.Provider value={contextValue}>
      {children}
    </DrawerContext.Provider>
  );
};

export const useDrawerContext = (): DrawerContextState => {
  const context = useContext(DrawerContext);
  if (!context) {
    throw new Error('useDrawerContext must be used within a DrawerProvider');
  }
  return context;
};
