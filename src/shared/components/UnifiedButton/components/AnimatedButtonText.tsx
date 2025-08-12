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
  const nextTextTranslateY = useRef(new Animated.Value(30)).current;

  // Handle text transitions
  useEffect(() => {
    if (isTransitioning && nextStateData) {
      // Animate current text out
      const slideOut = Animated.parallel([
        Animated.timing(currentTextOpacity, {
          toValue: 0,
          duration: 250,
          easing: currentStateData.style.easing,
          useNativeDriver: true,
        }),
        Animated.timing(currentTextTranslateY, {
          toValue: currentStateData.style.direction === 'up' ? -30 : 30,
          duration: 250,
          easing: currentStateData.style.easing,
          useNativeDriver: true,
        }),
      ]);

      // Animate new text in
      const slideIn = Animated.parallel([
        Animated.timing(nextTextOpacity, {
          toValue: 1,
          duration: 250,
          easing: nextStateData.style.easing,
          useNativeDriver: true,
        }),
        Animated.timing(nextTextTranslateY, {
          toValue: 0,
          duration: 250,
          easing: nextStateData.style.easing,
          useNativeDriver: true,
        }),
      ]);

      // Execute transition
      slideOut.start(() => {
        slideIn.start(() => {
          // Reset values for next transition
          currentTextOpacity.setValue(1);
          currentTextTranslateY.setValue(0);
          nextTextOpacity.setValue(0);
          nextTextTranslateY.setValue(30);
        });
      });
    }
  }, [isTransitioning, currentStateData, nextStateData, currentTextOpacity, currentTextTranslateY, nextTextOpacity, nextTextTranslateY]);

  // Reset animations when not transitioning
  useEffect(() => {
    if (!isTransitioning) {
      currentTextOpacity.setValue(1);
      currentTextTranslateY.setValue(0);
      nextTextOpacity.setValue(0);
      nextTextTranslateY.setValue(30);
    }
  }, [isTransitioning, currentTextOpacity, currentTextTranslateY, nextTextOpacity, nextTextTranslateY]);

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
          },
        ]}
      >
        {text}
      </Animated.Text>

      {/* Next text layer - always mounted, only visible during transitions */}
      <Animated.Text
        style={[
          style,
          {
            position: 'absolute',
            textAlign: 'center',
            width: '100%',
            opacity: nextTextOpacity,
            transform: [{ translateY: nextTextTranslateY }],
          },
        ]}
      >
        {nextStateData?.text || ''}
      </Animated.Text>
    </>
  );
};
