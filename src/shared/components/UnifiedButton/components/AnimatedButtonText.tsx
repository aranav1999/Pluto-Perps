import React, { useRef, useEffect } from 'react';
import { Text, Animated, StyleProp, TextStyle } from 'react-native';
import { ButtonStateConfig } from '../types';

interface AnimatedButtonTextProps {
  currentStateData: ButtonStateConfig;
  nextStateData: ButtonStateConfig | null;
  isTransitioning: boolean;
  text: string;
  style: StyleProp<TextStyle>;
  useShimmerText?: boolean;
  shimmerComponent?: React.ComponentType<any>;
  shimmerText?: string;
}

export const AnimatedButtonText: React.FC<AnimatedButtonTextProps> = ({
  currentStateData,
  nextStateData,
  isTransitioning,
  text,
  style,
  useShimmerText = false,
  shimmerComponent: ShimmerComponent,
  shimmerText
}) => {
  // Animation values - always mounted for smooth transitions
  const currentTextOpacity = useRef(new Animated.Value(1)).current;
  const currentTextTranslateY = useRef(new Animated.Value(0)).current;
  const nextTextOpacity = useRef(new Animated.Value(0)).current;
  const nextTextTranslateY = useRef(new Animated.Value(15)).current; // Reduced from 30 to 15 for smoother animation

  // Handle text transitions - Simplified to prevent overlapping text
  useEffect(() => {
    if (isTransitioning && nextStateData) {
      // Clear any existing animations
      currentTextOpacity.stopAnimation();
      currentTextTranslateY.stopAnimation();
      nextTextOpacity.stopAnimation();
      nextTextTranslateY.stopAnimation();
      
      // Use simpler animation parameters
      const animationDuration = 300;
      const translationDistance = 15;
      
      // Phase 1: Fade out current text completely first
      Animated.parallel([
        Animated.timing(currentTextOpacity, {
          toValue: 0,
          duration: animationDuration * 0.4,
          easing: currentStateData.style.easing,
          useNativeDriver: true,
        }),
        Animated.timing(currentTextTranslateY, {
          toValue: currentStateData.style.direction === 'up' ? -translationDistance : 
                  currentStateData.style.direction === 'down' ? translationDistance : 0,
          duration: animationDuration * 0.4,
          easing: currentStateData.style.easing,
          useNativeDriver: true,
        }),
      ]).start(() => {
        // Phase 2: Reset next text position and fade it in
        nextTextTranslateY.setValue(translationDistance);
        nextTextOpacity.setValue(0);
        
        Animated.parallel([
          Animated.timing(nextTextOpacity, {
            toValue: 1,
            duration: animationDuration * 0.6,
            easing: nextStateData.style.easing,
            useNativeDriver: true,
          }),
          Animated.timing(nextTextTranslateY, {
            toValue: 0,
            duration: animationDuration * 0.6,
            easing: nextStateData.style.easing,
            useNativeDriver: true,
          }),
        ]).start();
      });
    }
  }, [isTransitioning, currentStateData, nextStateData, currentTextOpacity, currentTextTranslateY, nextTextOpacity, nextTextTranslateY]);

  // Reset animations when not transitioning - Ensure clean state
  useEffect(() => {
    if (!isTransitioning) {
      // Stop any ongoing animations first
      currentTextOpacity.stopAnimation();
      currentTextTranslateY.stopAnimation();
      nextTextOpacity.stopAnimation();
      nextTextTranslateY.stopAnimation();
      
      // Reset to clean state
      currentTextOpacity.setValue(1);
      currentTextTranslateY.setValue(0);
      nextTextOpacity.setValue(0);
      nextTextTranslateY.setValue(15);
    }
  }, [isTransitioning, currentTextOpacity, currentTextTranslateY, nextTextOpacity, nextTextTranslateY]);

  // Cleanup animations when text changes or component unmounts
  useEffect(() => {
    return () => {
      // Stop all animations on cleanup
      currentTextOpacity.stopAnimation();
      currentTextTranslateY.stopAnimation();
      nextTextOpacity.stopAnimation();
      nextTextTranslateY.stopAnimation();
    };
  }, [text, currentTextOpacity, currentTextTranslateY, nextTextOpacity, nextTextTranslateY]);

  // If using shimmer text for loading states
  if (useShimmerText && ShimmerComponent && shimmerText) {
    return (
      <ShimmerComponent
        text={shimmerText}
        isActive={true}
        style={style}
      />
    );
  }

  return (
    <>
      {/* Current text layer - always mounted */}
      <Animated.Text
        style={[
          style,
          {
            position: 'absolute',
            textAlign: 'center',
            width: '100%',
            opacity: currentTextOpacity,
            transform: [{ translateY: currentTextTranslateY }],
            // Ensure text doesn't get clipped
            overflow: 'visible',
            lineHeight: undefined, // Let text determine its own line height
          },
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit={false}
      >
        {text}
      </Animated.Text>

      {/* Next text layer - only visible during transitions */}
      {isTransitioning && nextStateData && (
        <Animated.Text
          style={[
            style,
            {
              position: 'absolute',
              textAlign: 'center',
              width: '100%',
              opacity: nextTextOpacity,
              transform: [{ translateY: nextTextTranslateY }],
              // Ensure text doesn't get clipped
              overflow: 'visible',
              lineHeight: undefined, // Let text determine its own line height
            },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit={false}
        >
          {nextStateData.text}
        </Animated.Text>
      )}
    </>
  );
};
