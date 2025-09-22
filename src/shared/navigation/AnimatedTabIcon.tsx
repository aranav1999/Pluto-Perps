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
  userActivated?: boolean; // Whether this tab was just activated by user
  customColor?: string; // Custom color override for special cases
};

function AnimatedTabIcon({
  focused,
  icon: IconDefault,
  iconSelected: IconSelected,
  size,
  style,
  lottieSource,
  useLottie = false,
  userActivated = false,
  customColor,
}: AnimatedTabIconProps) {
  const animation = useRef(new Animated.Value(focused ? 1 : 0)).current;
  const lottieRef = useRef<LottieView>(null);

  // Direct animation trigger when user activates (not just focus changes)
  if (useLottie && userActivated && lottieRef.current) {
    console.log('User activation trigger');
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

  // Play Lottie animation only when user activates the tab
  useEffect(() => {
    if (useLottie && userActivated && lottieRef.current) {
      console.log('User activated - playing Lottie animation');
      lottieRef.current.reset();
      lottieRef.current.play();
    }
  }, [userActivated, useLottie]);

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
              color: customColor || (focused ? COLORS.brandPrimary : COLORS.tabIconInactive),
            },
            {
              keypath: "*.**.Fill 1",
              color: customColor || (focused ? COLORS.brandPrimary : COLORS.tabIconInactive),
            },
            {
              keypath: "*.**.Stroke 1",
              color: customColor || (focused ? COLORS.brandPrimary : COLORS.tabIconInactive),
            },
            {
              keypath: "*.**.Stroke 2",
              color: customColor || (focused ? COLORS.brandPrimary : COLORS.tabIconInactive),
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
