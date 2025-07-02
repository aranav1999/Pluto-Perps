import React, { useRef, useEffect, useState } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Platform, StyleSheet, Animated, Easing, View, TouchableOpacity, Dimensions, TextInput } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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

// Custom Tab Bar Component
const CustomTabBar = ({ state, descriptors, navigation }: any) => {
  const insets = useSafeAreaInsets();

  // Search expansion state
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);

  // Animated values for dock transformations
  const mainDockWidth = useRef(new Animated.Value(320)).current;
  const searchDockWidth = useRef(new Animated.Value(44)).current;
  const searchInputOpacity = useRef(new Animated.Value(0)).current;

  // Animation functions
  const expandSearch = () => {
    setIsSearchExpanded(true);

    Animated.parallel([
      Animated.spring(mainDockWidth, {
        toValue: 60,
        useNativeDriver: false,
        tension: 100,
        friction: 8,
      }),
      Animated.spring(searchDockWidth, {
        toValue: 300,
        useNativeDriver: false,
        tension: 100,
        friction: 8,
      }),
      Animated.timing(searchInputOpacity, {
        toValue: 1,
        duration: 300,
        delay: 150,
        useNativeDriver: false,
      }),
    ]).start();
  };

  const collapseSearch = () => {
    // First fade out search input and immediately change state
    Animated.timing(searchInputOpacity, {
      toValue: 0,
      duration: 150,
      useNativeDriver: false,
    }).start();

    // Set state immediately so 3 icons render during animation
    setIsSearchExpanded(false);

    // Then animate the dock widths
    Animated.parallel([
      Animated.spring(mainDockWidth, {
        toValue: 320,
        useNativeDriver: false,
        tension: 100,
        friction: 8,
      }),
      Animated.spring(searchDockWidth, {
        toValue: 44,
        useNativeDriver: false,
        tension: 100,
        friction: 8,
      }),
    ]).start();
  };

  const handleTabPress = (routeName: string, index: number) => {
    // Add haptic feedback
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Handle search expansion
    if (routeName === 'Search' && !isSearchExpanded) {
      expandSearch();
      searchAnimationTrigger++;
      return; // Don't navigate, just expand
    }

    // Trigger animations based on tab
    if (routeName === 'Search') {
      searchAnimationTrigger++;
    } else if (routeName === 'Swap') {
      swapAnimationTrigger++;
    }

    // Navigate to the tab (only if search is not being expanded)
    if (!isSearchExpanded) {
      navigation.navigate(routeName);
    }
  };

  const handleBackPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    collapseSearch();
  };

  const renderTabIcon = (routeName: string, focused: boolean, size: number = 24) => {
    switch (routeName) {
      case 'Home':
        return (
          <AnimatedTabIcon
            focused={focused}
            size={size * 1.1}
            icon={Icons.HomeIcon as React.ComponentType<{ width: number; height: number }>}
            iconSelected={Icons.HomeIconSelected as React.ComponentType<{ width: number; height: number }>}
            style={iconStyle}
            lottieSource={homeAnimation}
            useLottie={true}
          />
        );
      case 'Swap':
        return <AnimatedSwapIcon focused={focused} size={size} />;
      case 'History':
        return (
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingTop: 6 }}>
            <AnimatedTabIcon
              focused={focused}
              size={size * 2.1}
              icon={Icons.ClockIcon as React.ComponentType<{ width: number; height: number }>}
              iconSelected={Icons.ClockIconSelected as React.ComponentType<{ width: number; height: number }>}
              style={iconStyle}
              lottieSource={historyAnimation}
              useLottie={true}
            />
          </View>
        );
      case 'Search':
        return <AnimatedSearchIcon focused={focused} size={size * 0.9} />;
      default:
        return null;
    }
  };

  // Separate main tabs (Home, Swap, History) from Search
  const mainTabs = state.routes.filter((route: any) => route.name !== 'Search');
  const searchTab = state.routes.find((route: any) => route.name === 'Search');

  return (
    <View style={[styles.dockContainer, { paddingBottom: Math.max(insets.bottom, 16) }]} pointerEvents="box-none">
      {/* Main tabs dock */}
      <Animated.View style={[styles.mainDock, { width: mainDockWidth }]}>
        <BlurView tint="systemUltraThinMaterialLight" intensity={80} style={styles.blurContainer}>
          {/* Pure glass highlight overlay */}
          <LinearGradient
            colors={[
              'rgba(255, 255, 255, 0.12)',
              'transparent',
              'transparent',
              'rgba(255, 255, 255, 0.06)'
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.liquidGlassOverlay}
          />
          {isSearchExpanded ? (
            // Collapsed state - show back/menu button
            <TouchableOpacity
              onPress={handleBackPress}
              style={styles.collapsedDockContent}
              activeOpacity={0.7}
            >
              <Icons.GridIcon
                width={24}
                height={24}
                color={COLORS.greyMid}
              />
            </TouchableOpacity>
          ) : (
            // Expanded state - show all 3 icons
            <View style={styles.dockContent}>
              {mainTabs.map((route: any, index: number) => {
                const originalIndex = state.routes.findIndex((r: any) => r.name === route.name);
                const isFocused = state.index === originalIndex;

                return (
                  <TouchableOpacity
                    key={route.key}
                    onPress={() => handleTabPress(route.name, originalIndex)}
                    style={styles.dockButton}
                    activeOpacity={0.7}
                  >
                    {renderTabIcon(route.name, isFocused, 24)}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </BlurView>
      </Animated.View>

      {/* Search dock */}
      {searchTab && (
        <Animated.View style={[styles.searchDock, { width: searchDockWidth }]}>
          <BlurView tint="systemUltraThinMaterialLight" intensity={80} style={styles.searchBlurContainer}>
            {/* Pure glass highlight overlay */}
            <LinearGradient
              colors={[
                'rgba(255, 255, 255, 0.12)',
                'transparent',
                'transparent',
                'rgba(255, 255, 255, 0.06)'
              ]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.searchLiquidGlassOverlay}
            />
            {isSearchExpanded ? (
              // Expanded search bar
              <View style={styles.expandedSearchContent}>
                <TouchableOpacity style={styles.searchIconButton}>
                  {renderTabIcon('Search', false, 20)}
                </TouchableOpacity>
                <Animated.View style={[styles.searchInputContainer, { opacity: searchInputOpacity }]}>
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search..."
                    placeholderTextColor={COLORS.greyMid}
                    autoFocus={true}
                  />
                </Animated.View>
                <TouchableOpacity style={styles.microphoneButton}>
                  <Icons.MediaIcon
                    width={20}
                    height={20}
                    color={COLORS.greyMid}
                  />
                </TouchableOpacity>
              </View>
            ) : (
              // Collapsed search icon
              <TouchableOpacity
                onPress={() => {
                  const searchIndex = state.routes.findIndex((r: any) => r.name === 'Search');
                  handleTabPress('Search', searchIndex);
                }}
                style={styles.searchButton}
                activeOpacity={0.7}
              >
                {renderTabIcon('Search', state.index === state.routes.findIndex((r: any) => r.name === 'Search'), 24)}
              </TouchableOpacity>
            )}
          </BlurView>
        </Animated.View>
      )}
    </View>
  );
};

export default function MainTabs() {
  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        lazy: true,
      }}
      tabBar={(props) => <CustomTabBar {...props} />}
      backBehavior="none"
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Swap" component={SwapScreen} />
      <Tab.Screen name="History" component={HistoryScreen} />
      <Tab.Screen name="Search" component={SearchScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  dockContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingTop: 6,
    zIndex: 999999,
    elevation: 999,
  },
  mainDock: {
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
    // Pure glass effect - subtle border
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  searchDock: {
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
    // Pure glass effect - subtle border
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  blurContainer: {
    backgroundColor: 'transparent',
  },
  searchBlurContainer: {
    backgroundColor: 'transparent',
  },
  dockContent: {
    flexDirection: 'row',
    paddingHorizontal: 24,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'space-evenly',
    height: 44,
  },
  dockButton: {
    flex: 1,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collapsedDockContent: {
    width: 60,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liquidGlassOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
  },
  searchLiquidGlassOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 18,
  },
  expandedSearchContent: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 12,
    width: '100%',
  },
  searchIconButton: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  searchInputContainer: {
    flex: 1,
    marginHorizontal: 8,
  },
  searchInput: {
    color: COLORS.greyMid,
    fontSize: 16,
    height: 30,
    padding: 0,
  },
  microphoneButton: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
});
