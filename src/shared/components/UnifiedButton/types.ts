import { StyleProp, ViewStyle, TextStyle } from 'react-native';
import { Easing } from 'react-native';

// Button variants
export enum ButtonVariant {
  PRIMARY = 'primary',
  FINANCIAL = 'financial',
  TRADING = 'trading',
  MINIMAL = 'minimal'
}

// Button sizes
export enum ButtonSize {
  SMALL = 'small',
  MEDIUM = 'medium',
  LARGE = 'large'
}

// Button state for state machine
export enum ButtonState {
  IDLE = 'idle',
  CONFIRMING = 'confirming',
  FILLING = 'filling',
  PROCESSING = 'processing',
  COMPLETE = 'complete',
  ERROR = 'error'
}

// Button state configuration
export interface ButtonStateConfig {
  id: string;
  text: string;
  duration: number;
  hapticFeedback: boolean;
  style: {
    animation: 'slide' | 'fade' | 'scale' | 'pulse';
    direction: 'up' | 'down' | 'none';
    easing: (value: number) => number;
  };
}

// Animation configuration
export interface ButtonAnimationConfig {
  enableStateMachine?: boolean;
  textTransitions?: boolean;
  buttonPulse?: boolean;
  scaleOnPress?: boolean;
  customSequence?: ButtonStateConfig[];
}

// Main component props
export interface UnifiedButtonProps {
  // Core properties
  variant: ButtonVariant;
  size?: ButtonSize;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  
  // Text & content
  title: string;
  
  // Animation configuration
  animationConfig?: ButtonAnimationConfig;
  stateSequence?: ButtonStateConfig[];
  
  // Styling
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  gradientColors?: string[];
  
  // Feedback
  hapticFeedback?: boolean;
  
  // Advanced features
  stateMachine?: boolean;
  customStates?: ButtonStateConfig[];
  
  // Loading states
  loadingText?: string;
  loadingTextColor?: string;
  useShimmerText?: boolean;
  
  // Trading specific (for LeverageDrawer)
  isLong?: boolean;
  isProcessingOrder?: boolean;
  
  // Legacy support
  legacyMode?: boolean;
}

// State machine hook return type
export interface ButtonStateMachineReturn {
  currentState: ButtonState | string;
  stateMachine: Record<string, ButtonStateConfig>;
  isTransitioning: boolean;
  getCurrentStateData: () => ButtonStateConfig;
  getNextStateData: () => ButtonStateConfig | null;
}
