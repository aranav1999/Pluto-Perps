import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Easing } from 'react-native';
import * as Haptics from 'expo-haptics';
import { ButtonState, ButtonStateConfig, ButtonStateMachineReturn } from '../types';

export const useButtonStateMachine = (
  isProcessing: boolean,
  customStates?: ButtonStateConfig[],
  defaultText?: string,
  isLong?: boolean
): ButtonStateMachineReturn => {
  // Use appropriate initial state based on whether custom states are provided
  const initialState = customStates && customStates.length > 0 && customStates[0]?.id === 'idle' 
    ? 'idle' as any 
    : ButtonState.IDLE;
  
  const [currentState, setCurrentState] = useState<ButtonState | string>(initialState);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const sequenceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const transitionTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Define default state machine with predictable transitions
  const defaultStateMachine = useMemo((): Record<string, ButtonStateConfig> => ({
    [ButtonState.IDLE]: {
      id: ButtonState.IDLE,
      text: defaultText || `${isLong ? 'Long' : 'Place'} Order`,
      duration: 0,
      hapticFeedback: false,
      style: {
        animation: 'fade',
        direction: 'none',
        easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
      }
    },
    [ButtonState.CONFIRMING]: {
      id: ButtonState.CONFIRMING,
      text: 'Confirming Order...',
      duration: 1800,
      hapticFeedback: true,
      style: {
        animation: 'slide',
        direction: 'up',
        easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
      }
    },
    [ButtonState.FILLING]: {
      id: ButtonState.FILLING,
      text: 'Filling Orders...',
      duration: 1600,
      hapticFeedback: true,
      style: {
        animation: 'slide',
        direction: 'up',
        easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
      }
    },
    [ButtonState.PROCESSING]: {
      id: ButtonState.PROCESSING,
      text: 'Processing Position...',
      duration: 1400,
      hapticFeedback: false,
      style: {
        animation: 'slide',
        direction: 'up',
        easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
      }
    },
    [ButtonState.COMPLETE]: {
      id: ButtonState.COMPLETE,
      text: 'Check Your Positions...',
      duration: 800,
      hapticFeedback: true,
      style: {
        animation: 'scale',
        direction: 'none',
        easing: Easing.bezier(0.68, -0.55, 0.265, 1.55)
      }
    },
    [ButtonState.ERROR]: {
      id: ButtonState.ERROR,
      text: 'Error - Try Again',
      duration: 2000,
      hapticFeedback: true,
      style: {
        animation: 'fade',
        direction: 'none',
        easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
      }
    }
  }), [defaultText, isLong]);

  // Use custom states if provided, otherwise use default
  const stateMachine = useMemo(() => {
    if (customStates && customStates.length > 0) {
      const customStateMachine: Record<string, ButtonStateConfig> = {};
      customStates.forEach(state => {
        customStateMachine[state.id] = state;
      });
      // Ensure there's always an idle state as fallback
      if (!customStateMachine['idle'] && !customStateMachine[ButtonState.IDLE]) {
        customStateMachine[ButtonState.IDLE] = {
          id: ButtonState.IDLE,
          text: defaultText || 'Button',
          duration: 0,
          hapticFeedback: false,
          style: {
            animation: 'fade',
            direction: 'none',
            easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
          }
        };
      }
      return customStateMachine;
    }
    return defaultStateMachine;
  }, [customStates, defaultStateMachine, defaultText]);

  // State progression sequence
  const stateSequence = useMemo(() => {
    const states = Object.keys(stateMachine).filter(key => 
      key !== ButtonState.IDLE && 
      key !== ButtonState.ERROR && 
      key !== 'idle' // Also filter out custom 'idle' state
    );
    return states;
  }, [stateMachine]);

  // Cleanup function
  const cleanup = useCallback(() => {
    if (sequenceTimeoutRef.current) {
      clearTimeout(sequenceTimeoutRef.current);
      sequenceTimeoutRef.current = null;
    }
    if (transitionTimeoutRef.current) {
      clearTimeout(transitionTimeoutRef.current);
      transitionTimeoutRef.current = null;
    }
  }, []);

  // Start processing sequence
  const startProcessingSequence = useCallback(() => {
    cleanup();
    const firstState = stateSequence[0] || ButtonState.CONFIRMING;
    setCurrentState(firstState);

    let currentIndex = 0;

    const progressToNextState = () => {
      if (currentIndex < stateSequence.length - 1) {
        currentIndex++;
        const nextState = stateSequence[currentIndex];
        const currentStateData = stateMachine[stateSequence[currentIndex - 1]];

        // Set transition flag
        setIsTransitioning(true);

        // Trigger haptic feedback if required
        if (currentStateData.hapticFeedback) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }

        // Transition to next state
        transitionTimeoutRef.current = setTimeout(() => {
          setCurrentState(nextState);
          setIsTransitioning(false);
        }, 200); // Brief transition time

        // Schedule next progression
        const nextStateData = stateMachine[nextState];
        if (nextStateData) {
          sequenceTimeoutRef.current = setTimeout(progressToNextState, nextStateData.duration);
        }
      }
    };

    // Start the sequence after initial state duration
    const initialState = stateMachine[firstState];
    if (initialState) {
      sequenceTimeoutRef.current = setTimeout(progressToNextState, initialState.duration);
    }
  }, [stateMachine, stateSequence, cleanup]);

  // Reset to idle state
  const resetToIdle = useCallback(() => {
    cleanup();
    setIsTransitioning(false);
    setCurrentState(initialState);
  }, [cleanup, initialState]);

  // Effect to handle processing state changes
  useEffect(() => {
    const isCurrentlyIdle = currentState === ButtonState.IDLE || currentState === 'idle';
    if (isProcessing && isCurrentlyIdle) {
      startProcessingSequence();
    } else if (!isProcessing && !isCurrentlyIdle) {
      resetToIdle();
    }
  }, [isProcessing, currentState, startProcessingSequence, resetToIdle]);

  // Cleanup on unmount
  useEffect(() => {
    return cleanup;
  }, [cleanup]);

  return {
    currentState,
    stateMachine,
    isTransitioning,
    getCurrentStateData: useCallback(() => {
      const stateData = stateMachine[currentState];
      // Fallback to a safe default if state data is missing
      if (!stateData) {
        return {
          id: currentState,
          text: defaultText || 'Button',
          duration: 0,
          hapticFeedback: false,
          style: {
            animation: 'fade' as const,
            direction: 'none' as const,
            easing: Easing.bezier(0.25, 0.46, 0.45, 0.94)
          }
        };
      }
      return stateData;
    }, [stateMachine, currentState, defaultText]),
    getNextStateData: useCallback(() => {
      const currentIndex = stateSequence.indexOf(currentState);
      const nextIndex = currentIndex + 1;
      if (nextIndex < stateSequence.length) {
        return stateMachine[stateSequence[nextIndex]] || null;
      }
      return null;
    }, [stateSequence, currentState, stateMachine])
  };
};
