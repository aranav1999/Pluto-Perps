import React, { useRef, useEffect } from 'react';
import { Animated } from 'react-native';
import LottieView from 'lottie-react-native';
import COLORS from '@/assets/colors';

type AnimatedTabIconProps = {
  focused: boolean;
  icon?: React.ComponentType<{ width: number; height: number }>;
  iconSelected?: React.ComponentType<{ width: number; height: number }>;
  size: number;
  style?: object;
  lottieSource?: any; // Lottie animation source
  useLottie?: boolean; // Whether to use Lottie instead of SVG
};

function AnimatedTabIcon({
  focused,
  icon: IconDefault,
  iconSelected: IconSelected,
  size,
  style,
  lottieSource,
  useLottie = false,
}: AnimatedTabIconProps) {
  const animation = useRef(new Animated.Value(focused ? 1 : 0)).current;
  const lottieRef = useRef<LottieView>(null);

  console.log('AnimatedTabIcon render:', { focused, useLottie });

  // Direct animation trigger when focused changes
  if (useLottie && focused && lottieRef.current) {
    console.log('Direct animation trigger');
    lottieRef.current.reset();
    lottieRef.current.play();
  }

  // Scale animation for icon
  useEffect(() => {
    Animated.timing(animation, {
      toValue: focused ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [focused, animation]);

  // Test effect to see if effects run at all
  useEffect(() => {
    console.log('TEST EFFECT RUNNING - focused changed:', focused);
  }, [focused]);

  // Play Lottie animation when focused
  useEffect(() => {
    console.log('Lottie effect running:', { focused, useLottie, hasRef: !!lottieRef.current });

    if (useLottie && focused && lottieRef.current) {
      console.log('Playing Lottie animation immediately');
      lottieRef.current.reset();
      lottieRef.current.play();
    } else if (useLottie && !focused && lottieRef.current) {
      console.log('Stopping Lottie animation');
      lottieRef.current.reset();
    }
  }, [focused, useLottie]);

  const scale = animation.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.15],
  });

  // Render Lottie when enabled
  if (useLottie && lottieSource) {
    return (
      <Animated.View style={[focused ? style : null, { transform: [{ scale }] }]}>
        <LottieView
          ref={lottieRef}
          source={lottieSource}
          style={{ width: size, height: size }}
          loop={false}
          autoPlay={false}
          resizeMode="contain"
          colorFilters={[
            {
              keypath: "**",
              color: focused ? COLORS.brandPrimary : COLORS.tabIconInactive,
            },
            {
              keypath: "*.**.Fill 1",
              color: focused ? COLORS.brandPrimary : COLORS.tabIconInactive,
            },
            {
              keypath: "*.**.Stroke 1",
              color: focused ? COLORS.brandPrimary : COLORS.tabIconInactive,
            },
            {
              keypath: "*.**.Stroke 2",
              color: focused ? COLORS.brandPrimary : COLORS.tabIconInactive,
            }
          ]}
        />
      </Animated.View>
    );
  }

  // Fallback to SVG icons
  const IconComponent = focused ? IconSelected : IconDefault;
  if (!IconComponent) {
    return null;
  }
  return (
    <Animated.View style={[focused ? style : null, { transform: [{ scale }] }]}>
      <IconComponent width={size} height={size} />
    </Animated.View>
  );
}

export default AnimatedTabIcon;
