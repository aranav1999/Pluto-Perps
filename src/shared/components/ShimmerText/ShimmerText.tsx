import React, { useEffect, useRef } from 'react';
import { Animated, Text, StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';

interface ShimmerTextProps {
  text: string;
  isActive: boolean;
  shimmerColors?: string[];
  animationDuration?: number;
  style?: any;
  textStyle?: any;
}

const ShimmerText: React.FC<ShimmerTextProps> = ({
  text,
  isActive,
  shimmerColors = [COLORS.textDark, COLORS.black, COLORS.textDark],
  animationDuration = 1500,
  style,
  textStyle,
}) => {
  const shimmerAnimation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isActive) {
      const animate = () => {
        shimmerAnimation.setValue(0);
        Animated.timing(shimmerAnimation, {
          toValue: 1,
          duration: animationDuration,
          useNativeDriver: false,
        }).start(() => {
          if (isActive) {
            animate(); // Loop the animation
          }
        });
      };
      animate();
    } else {
      shimmerAnimation.stopAnimation();
      shimmerAnimation.setValue(0);
    }
  }, [isActive, animationDuration, shimmerAnimation]);

  if (!isActive) {
    return (
      <Text style={[styles.text, textStyle, style]}>
        {text}
      </Text>
    );
  }

  const shimmerStyle = {
    color: shimmerAnimation.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: shimmerColors,
    }),
    opacity: shimmerAnimation.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [0.6, 1, 0.6],
    }),
  };

  return (
    <Animated.Text style={[styles.text, textStyle, style, shimmerStyle]}>
      {text}
    </Animated.Text>
  );
};

const styles = StyleSheet.create({
  text: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textDark,
    textAlign: 'center',
  },
});

export default ShimmerText; 