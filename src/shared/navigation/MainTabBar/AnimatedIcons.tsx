import React, { useRef, useEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';

const iconStyle = {
  shadowColor: COLORS.black,
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.3,
  shadowRadius: 8,
  elevation: 6,
};

// Animation trigger counter for search icon
export let searchAnimationTrigger = 0;
export function incrementSearchAnimationTrigger() {
  searchAnimationTrigger++;
}

// Animation trigger counter for swap icon
export let swapAnimationTrigger = 0;
export function incrementSwapAnimationTrigger() {
    swapAnimationTrigger++;
}

// Animated Search Icon Component
export const AnimatedSearchIcon = ({ focused, size }: { focused: boolean; size: number }) => {
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const baseScale = useRef(new Animated.Value(focused ? 1 : 0)).current;
  const [animationKey, setAnimationKey] = useState(0);

  // Base scale animation for focus state (like other tab icons)
  useEffect(() => {
    Animated.timing(baseScale, {
      toValue: focused ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [focused, baseScale]);

  // Function to trigger animation
  const triggerAnimation = () => {
    // Reset animation values
    rotateAnim.setValue(0);

    // Create the swing animation (only rotation, no scale)
    Animated.timing(rotateAnim, {
      toValue: 1,
      duration: 800,
      easing: Easing.inOut(Easing.sin),
      useNativeDriver: true,
    }).start(() => {
      // Reset values after animation
      rotateAnim.setValue(0);
    });
  };

  // Listen for external animation triggers (from tab press)
  useEffect(() => {
    if (animationKey > 0) {
      triggerAnimation();
    }
  }, [animationKey]);

  // Set up global trigger function
  useEffect(() => {
    const checkForTrigger = () => {
      if (searchAnimationTrigger > animationKey) {
        setAnimationKey(searchAnimationTrigger);
      }
    };

    const interval = setInterval(checkForTrigger, 50);
    return () => clearInterval(interval);
  }, [animationKey]);

  // Also trigger on initial focus
  useEffect(() => {
    if (focused) {
      triggerAnimation();
    }
  }, [focused]);

  // Create interpolations
  const rotation = rotateAnim.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: ['0deg', '30deg', '0deg', '-30deg', '0deg'],
  });

  const baseSizeScale = baseScale.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.15],
  });

  const IconComponent = focused ? Icons.MagnifyingGlassSelected : Icons.MagnifyingGlass;

  return (
    <Animated.View
      style={[
        focused ? iconStyle : null,
        {
          transform: [
            { scale: baseSizeScale },
            { rotate: rotation },
          ],
        },
      ]}
    >
      <IconComponent
        width={size}
        height={size}
        color={focused ? COLORS.brandPrimary : COLORS.greyMid}
      />
    </Animated.View>
  );
};

// Animated Swap Icon Component
export const AnimatedSwapIcon = ({ focused, size }: { focused: boolean; size: number }) => {
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const baseScale = useRef(new Animated.Value(focused ? 1 : 0)).current;
  const [animationKey, setAnimationKey] = useState(0);

  // Base scale animation for focus state (like other tab icons)
  useEffect(() => {
    Animated.timing(baseScale, {
      toValue: focused ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [focused, baseScale]);

  // Function to trigger animation
  const triggerAnimation = () => {
    // Reset animation values
    rotateAnim.setValue(0);

    // Create the 180-degree flip animation
    Animated.timing(rotateAnim, {
      toValue: 1,
      duration: 600,
      easing: Easing.out(Easing.back(1.2)),
      useNativeDriver: true,
    }).start(() => {
      // Reset values after animation
      rotateAnim.setValue(0);
    });
  };

  // Listen for external animation triggers (from tab press)
  useEffect(() => {
    if (animationKey > 0) {
      triggerAnimation();
    }
  }, [animationKey]);

  // Set up global trigger function
  useEffect(() => {
    const checkForTrigger = () => {
      if (swapAnimationTrigger > animationKey) {
        setAnimationKey(swapAnimationTrigger);
      }
    };

    const interval = setInterval(checkForTrigger, 50);
    return () => clearInterval(interval);
  }, [animationKey]);

  // Also trigger on initial focus
  useEffect(() => {
    if (focused) {
      triggerAnimation();
    }
  }, [focused]);

  // Create interpolations
  const rotation = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });

  const baseSizeScale = baseScale.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.15],
  });

  const IconComponent = focused ? Icons.SwapNavIconSelected : Icons.SwapNavIcon;

  return (
    <Animated.View
      style={[
        focused ? iconStyle : null,
        {
          transform: [
            { scale: baseSizeScale },
            { rotate: rotation },
          ],
        },
      ]}
    >
      <IconComponent
        width={size}
        height={size}
        color={focused ? COLORS.brandPrimary : COLORS.greyMid}
      />
    </Animated.View>
  );
}; 