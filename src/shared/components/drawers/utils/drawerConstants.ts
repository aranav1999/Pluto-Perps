/**
 * Shared constants for all drawer components
 * Ensures consistent behavior across the entire application
 */

import { Dimensions } from 'react-native';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export const DRAWER_CONFIG = {
  // Standardized height - all drawers use 80% of screen height
  HEIGHT: '80%',
  HEIGHT_NUMERIC: SCREEN_HEIGHT * 0.8,
  
  // Consistent styling
  BORDER_RADIUS: 28,                    // Matches TokenDetailsSheet
  BACKDROP_OPACITY: 0.08,               // Subtle backdrop
  
  // Gesture handling thresholds
  DRAG_THRESHOLD: 80,                   // Distance to drag before closing
  VELOCITY_THRESHOLD: 0.6,              // Velocity threshold for close detection
  
  // Animation timing
  ANIMATION_DURATION: 800,              // Slower duration for smoother transitions
  ENTRANCE_DELAY: 100,                  // Slight delay for content entrance
  
  // Spring animation configuration - smoother and slower
  SPRING_CONFIG: {
    tension: 50,                        // Lower tension for smoother animation
    friction: 15,                       // Higher friction for more controlled movement
    useNativeDriver: true,
  },
  
  // Timing animation configuration
  TIMING_CONFIG: {
    duration: 800,                      // Slower duration for opacity changes
    useNativeDriver: true,
  },
  
  // Pan gesture configuration
  PAN_GESTURE_CONFIG: {
    activeOffsetY: 10,
    failOffsetX: [-20, 20],
    shouldCancelWhenOutside: false,
  },
  
  // Z-index layers
  Z_INDEX: {
    BACKDROP: 1000,
    DRAWER: 1001,
    HANDLE: 1002,
  },
} as const;

export type DrawerConfig = typeof DRAWER_CONFIG;