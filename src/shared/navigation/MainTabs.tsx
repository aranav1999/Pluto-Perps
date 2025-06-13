import React, { useRef, useEffect, useState } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Platform, StyleSheet, Animated, Easing } from 'react-native';
import { BlurView } from 'expo-blur';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';

import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import homeAnimation from '@/assets/animation/home.json';
import historyAnimation from '@/assets/animation/history.json';

import AnimatedTabIcon from './AnimatedTabIcon';
import SwapScreen from '@/modules/swap/screens/SwapScreen';
import HomeScreen from '@/screens/Home/HomeScreen';
import HistoryScreen from '@/screens/History/HistoryScreen';
import SearchScreen from '@/screens/Search/SearchScreen';

const Tab = createBottomTabNavigator();

const iconStyle = {
  shadowColor: COLORS.black,
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.3,
  shadowRadius: 8,
  elevation: 6,
};

// Animation trigger counter for search icon
let searchAnimationTrigger = 0;

// Animation trigger counter for swap icon
let swapAnimationTrigger = 0;

// Animated Search Icon Component
const AnimatedSearchIcon = ({ focused, size }: { focused: boolean; size: number }) => {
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
const AnimatedSwapIcon = ({ focused, size }: { focused: boolean; size: number }) => {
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

export default function MainTabs() {
  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarActiveTintColor: COLORS.brandPrimary,
        tabBarStyle: {
          paddingTop: Platform.OS === 'android' ? 5 : 10,
          backgroundColor: 'transparent',
          borderTopWidth: 0,
          position: 'absolute',
          elevation: 0,
          height: 75,
        },
        tabBarBackground: () => (
          <BlurView
            tint="dark"
            intensity={35}
            style={StyleSheet.absoluteFill}
          >
            <View style={styles.tabBarOverlay} />
          </BlurView>
        ),
        // Add lazy loading to prevent unnecessary renders
        lazy: true,
      }}
      backBehavior="none" // Disable back navigation behavior
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarIcon: ({ focused, size }) => (
            <AnimatedTabIcon
              focused={focused}
              size={size * 1.3}
              icon={
                Icons.HomeIcon as React.ComponentType<{
                  width: number;
                  height: number;
                }>
              }
              iconSelected={
                Icons.HomeIconSelected as React.ComponentType<{
                  width: number;
                  height: number;
                }>
              }
              style={iconStyle}
              lottieSource={homeAnimation}
              useLottie={true}
            />
          ),
        }}
        listeners={{
          tabPress: () => {
            // Add light haptic feedback
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          },
          focus: () => {
            // Optional: Reset any focus-specific state if needed
            console.log('HomeScreen focused');
          },
        }}
      />
      <Tab.Screen
        name="Swap"
        component={SwapScreen}
        options={{
          tabBarIcon: ({ focused, size }) => (
            <AnimatedSwapIcon focused={focused} size={size} />
          ),
        }}
        listeners={{
          tabPress: () => {
            // Add light haptic feedback
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            // Increment the trigger counter to force animation
            swapAnimationTrigger++;
          },
        }}
      />
      <Tab.Screen
        name="History"
        component={HistoryScreen}
        options={{
          tabBarIcon: ({ focused, size }) => (
            <AnimatedTabIcon
              focused={focused}
              size={size * 2}
              icon={
                Icons.ClockIcon as React.ComponentType<{
                  width: number;
                  height: number;
                }>
              }
              iconSelected={
                Icons.ClockIconSelected as React.ComponentType<{
                  width: number;
                  height: number;
                }>
              }
              style={iconStyle}
              lottieSource={historyAnimation}
              useLottie={true}
            />
          ),
        }}
        listeners={{
          tabPress: () => {
            // Add light haptic feedback
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          },
        }}
      />
      <Tab.Screen
        name="Search"
        component={SearchScreen}
        options={{
          tabBarIcon: ({ focused, size }) => (
            <AnimatedSearchIcon focused={focused} size={size} />
          ),
        }}
        listeners={{
          tabPress: () => {
            // Add light haptic feedback
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            // Increment the trigger counter to force animation
            searchAnimationTrigger++;
          },
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBarOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.background,
  }
});
