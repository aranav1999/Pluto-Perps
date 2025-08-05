/**
 * TypeScript types for the unified drawer system
 */

import { ReactNode } from 'react';
import { ViewStyle, TextStyle } from 'react-native';

export interface BaseDrawerProps {
  /** Whether the drawer is visible */
  visible: boolean;
  
  /** Function called when drawer should close */
  onClose: () => void;
  
  /** Main content to display in the drawer */
  children: ReactNode;
  
  /** Optional header content (replaces default header) */
  header?: ReactNode;
  
  /** Optional title for the default header */
  title?: string;
  
  /** Whether to show the drag handle */
  showHandle?: boolean;
  
  /** Whether to show the close button in header */
  showCloseButton?: boolean;
  
  /** Whether the drawer can be closed by dragging */
  allowDragToClose?: boolean;
  
  /** Whether the drawer can be closed by tapping backdrop */
  allowBackdropClose?: boolean;
  
  /** Custom height override (defaults to 80%) */
  height?: string | number;
  
  /** Additional styles for the container */
  containerStyle?: ViewStyle;
  
  /** Additional styles for the content area */
  contentStyle?: ViewStyle;
  
  /** Custom backdrop style */
  backdropStyle?: ViewStyle;
  
  /** Callback when drawer animation starts */
  onAnimationStart?: () => void;
  
  /** Callback when drawer animation completes */
  onAnimationEnd?: () => void;
  
  /** Whether to use keyboard avoiding behavior */
  avoidKeyboard?: boolean;
  
  /** Custom spring animation config */
  springConfig?: {
    tension?: number;
    friction?: number;
    useNativeDriver?: boolean;
  };
}

export interface DrawerHeaderProps {
  /** Title text */
  title?: string;
  
  /** Custom title component */
  titleComponent?: ReactNode;
  
  /** Whether to show close button */
  showCloseButton?: boolean;
  
  /** Custom close button component */
  closeButton?: ReactNode;
  
  /** Function called when close button is pressed */
  onClose?: () => void;
  
  /** Additional header content (appears on the right) */
  rightContent?: ReactNode;
  
  /** Custom header styles */
  style?: ViewStyle;
  
  /** Custom title styles */
  titleStyle?: TextStyle;
}

export interface DrawerAnimationState {
  /** Y translation value for the drawer */
  translateY: any; // Animated.Value
  
  /** Backdrop opacity value */
  backdropOpacity: any; // Animated.Value
  
  /** Drag Y offset for gestures */
  dragY: any; // Animated.Value
  
  /** Whether animation is in progress */
  isAnimating: boolean;
}

export interface DrawerGestureHandlers {
  /** Pan gesture event handler */
  onGestureEvent: (event: any) => void;
  
  /** Pan gesture state change handler */
  onHandlerStateChange: (event: any) => void;
}

export interface UseDrawerAnimationsReturn {
  /** Animation state values */
  animationState: DrawerAnimationState;
  
  /** Function to animate drawer entrance */
  animateIn: () => Promise<void>;
  
  /** Function to animate drawer exit */
  animateOut: () => Promise<void>;
  
  /** Reset all animation values */
  resetAnimations: () => void;
}

export interface UseDrawerGesturesReturn {
  /** Gesture handlers for pan gesture */
  gestureHandlers: DrawerGestureHandlers;
  
  /** Function to handle backdrop press */
  handleBackdropPress: () => void;
}

export interface UseDrawerKeyboardReturn {
  /** Keyboard offset value */
  keyboardOffset: any; // Animated.Value
  
  /** Whether keyboard is visible */
  isKeyboardVisible: boolean;
}