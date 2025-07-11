import React, { useRef, useEffect, useState } from 'react';
import { StyleSheet, Animated, Easing, View, TouchableOpacity, TextInput, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Voice from '@react-native-voice/voice';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { setSearchQuery, clearSearch } from '@/shared/state/searchTokens/reducer';
import AnimatedTabIcon from '../AnimatedTabIcon';
import { AnimatedSearchIcon, AnimatedSwapIcon, incrementSearchAnimationTrigger, incrementSwapAnimationTrigger } from './AnimatedIcons';

import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import homeAnimation from '@/assets/animation/home.json';
import historyAnimation from '@/assets/animation/history.json';
import perpsAnimation from '@/assets/animation/perps.json';

const iconStyle = {
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
};

// Custom Tab Bar Component
const CustomTabBar = ({ state, navigation }: any) => {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { searchQuery } = useAppSelector((state) => state.searchTokens);

  // Search expansion state
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [previousTabIndex, setPreviousTabIndex] = useState(0); // Track the tab that was active before search
  const [isCollapsing, setIsCollapsing] = useState(false); // Track collapse animation state

  // Perps expansion state
  const [isPerpsExpanded, setIsPerpsExpanded] = useState(false);
  const [previousTabIndexPerps, setPreviousTabIndexPerps] = useState(0); // Track the tab that was active before perps
  const [isPerpsCollapsing, setIsPerpsCollapsing] = useState(false); // Track perps collapse animation state

  // Glass bubble state and animated values
  const [tabLayouts, setTabLayouts] = useState<{ [key: string]: { x: number; width: number; height: number } }>({});
  const bubbleX = useRef(new Animated.Value(0)).current;
  const bubbleWidth = useRef(new Animated.Value(0)).current;
  const bubbleOpacity = useRef(new Animated.Value(0)).current;
  const bubbleScale = useRef(new Animated.Value(0.8)).current;

  // Animated values for dock transformations
  const mainDockWidth = useRef(new Animated.Value(320)).current;
  const searchDockWidth = useRef(new Animated.Value(48)).current;
  const searchInputOpacity = useRef(new Animated.Value(0)).current;

  // Animation functions
  const expandSearch = () => {
    setIsSearchExpanded(true);
    setIsCollapsing(false);

    Animated.parallel([
      Animated.spring(mainDockWidth, {
        toValue: 48,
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
    setIsCollapsing(true);
    // Set search expanded to false immediately so icons render
    setIsSearchExpanded(false);

    // Immediately start bubble animation for focused tab (don't wait for dock animation)
    const focusedRoute = state.routes[state.index];
    const layout = tabLayouts[focusedRoute?.name];
    const isMainTab = mainTabs.some((t: any) => t.name === focusedRoute?.name);

    if (layout && isMainTab && focusedRoute) {
      Animated.parallel([
        Animated.spring(bubbleX, {
          toValue: layout.x,
          useNativeDriver: false,
          tension: 150,
          friction: 12,
        }),
        Animated.spring(bubbleWidth, {
          toValue: layout.width,
          useNativeDriver: false,
          tension: 150,
          friction: 12,
        }),
        Animated.timing(bubbleOpacity, {
          toValue: 1,
          duration: 100,
          useNativeDriver: false,
        }),
        Animated.spring(bubbleScale, {
          toValue: 1,
          useNativeDriver: false,
          tension: 300,
          friction: 4,
        }),
      ]).start();
    }

    // Fade out search input
    Animated.timing(searchInputOpacity, {
      toValue: 0,
      duration: 150,
      useNativeDriver: false,
    }).start();

    // Animate the dock widths
    Animated.parallel([
      Animated.spring(mainDockWidth, {
        toValue: 320,
        useNativeDriver: false,
        tension: 100,
        friction: 8,
      }),
      Animated.spring(searchDockWidth, {
        toValue: 48,
        useNativeDriver: false,
        tension: 100,
        friction: 8,
      }),
    ]).start(() => {
      // Only clear the collapsing state after animation completes
      setIsCollapsing(false);
    });
  };

  // Perps animation functions
  const expandPerps = () => {
    setIsPerpsExpanded(true);
    setIsPerpsCollapsing(false);

    Animated.parallel([
      Animated.spring(mainDockWidth, {
        toValue: 48,
        useNativeDriver: false,
        tension: 100,
        friction: 8,
      }),
      Animated.spring(searchDockWidth, {
        toValue: 48,
        useNativeDriver: false,
        tension: 100,
        friction: 8,
      }),
    ]).start();
  };

  const collapsePerps = () => {
    setIsPerpsCollapsing(true);
    // Set perps expanded to false immediately so icons render
    setIsPerpsExpanded(false);

    // Immediately start bubble animation for focused tab (don't wait for dock animation)
    const focusedRoute = state.routes[state.index];
    const layout = tabLayouts[focusedRoute?.name];
    const isMainTab = mainTabs.some((t: any) => t.name === focusedRoute?.name);

    if (layout && isMainTab && focusedRoute) {
      Animated.parallel([
        Animated.spring(bubbleX, {
          toValue: layout.x,
          useNativeDriver: false,
          tension: 150,
          friction: 12,
        }),
        Animated.spring(bubbleWidth, {
          toValue: layout.width,
          useNativeDriver: false,
          tension: 150,
          friction: 12,
        }),
        Animated.timing(bubbleOpacity, {
          toValue: 1,
          duration: 100,
          useNativeDriver: false,
        }),
        Animated.spring(bubbleScale, {
          toValue: 1,
          useNativeDriver: false,
          tension: 300,
          friction: 4,
        }),
      ]).start();
    }

    // Animate the dock widths back to normal
    Animated.parallel([
      Animated.spring(mainDockWidth, {
        toValue: 320,
        useNativeDriver: false,
        tension: 100,
        friction: 8,
      }),
      Animated.spring(searchDockWidth, {
        toValue: 48,
        useNativeDriver: false,
        tension: 100,
        friction: 8,
      }),
    ]).start(() => {
      // Only clear the collapsing state after animation completes
      setIsPerpsCollapsing(false);
    });
  };

  // Optimized bubble animation effect
  useEffect(() => {
    // Don't animate bubble during collapse transition or auto-transitions
    if (isCollapsing || isPerpsCollapsing) {
      return;
    }

    if (isSearchExpanded || isPerpsExpanded) {
      // Immediately hide bubble when expanded (no animation to prevent flicker)
      bubbleOpacity.setValue(0);
      bubbleScale.setValue(0.8);
      return;
    }

    const focusedRoute = state.routes[state.index];
    if (!focusedRoute) return;

    const layout = tabLayouts[focusedRoute.name];

    // Ensure we only animate for main tabs that have a layout
    const isMainTab = mainTabs.some((t: any) => t.name === focusedRoute.name);

    if (layout && isMainTab && !isCollapsing && !isPerpsCollapsing) {
      // Enhanced bubble animation with subtle bounce for tab navigation
      Animated.parallel([
        Animated.spring(bubbleX, {
          toValue: layout.x,
          useNativeDriver: false,
          tension: 200,
          friction: 8,
          restDisplacementThreshold: 0.01,
          restSpeedThreshold: 0.01,
        }),
        Animated.spring(bubbleWidth, {
          toValue: layout.width,
          useNativeDriver: false,
          tension: 200,
          friction: 8,
          restDisplacementThreshold: 0.01,
          restSpeedThreshold: 0.01,
        }),
        Animated.timing(bubbleOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: false,
        }),
        // Add a subtle bounce sequence for tab navigation
        Animated.sequence([
          Animated.spring(bubbleScale, {
            toValue: 1.05,
            useNativeDriver: false,
            tension: 300,
            friction: 5,
          }),
          Animated.spring(bubbleScale, {
            toValue: 1,
            useNativeDriver: false,
            tension: 250,
            friction: 8,
          }),
        ]),
      ]).start();
    } else if (!isMainTab || !layout) {
      // Hide bubble if it's search tab or layout is not ready
      Animated.parallel([
        Animated.timing(bubbleOpacity, {
          toValue: 0,
          duration: 150,
          useNativeDriver: false,
        }),
        Animated.timing(bubbleScale, {
          toValue: 0.8,
          duration: 150,
          useNativeDriver: false,
        }),
      ]).start();
    }
  }, [state.index, tabLayouts, isSearchExpanded, isCollapsing, isPerpsExpanded, isPerpsCollapsing]);

  // Simple auto-collapse when navigating to Perps screen
  useEffect(() => {
    const currentRoute = state.routes[state.index];
    
    if (currentRoute?.name === 'Perps' && !isPerpsExpanded) {
      // If coming from search, reset search state first
      if (isSearchExpanded) {
        setIsSearchExpanded(false);
        setIsCollapsing(false);
        searchInputOpacity.setValue(0);
      }
      // Simple direct call to expandPerps
      expandPerps();
    } else if (currentRoute?.name !== 'Perps' && isPerpsExpanded) {
      // Auto-expand when leaving Perps screen
      collapsePerps();
    }
  }, [state.index]);

  const handleTabPress = (routeName: string, index: number) => {
    // Don't allow tab presses during collapse animation
    if (isCollapsing || isPerpsCollapsing) return;

    // Add haptic feedback
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Handle search expansion AND navigation
    if (routeName === 'Search' && !isSearchExpanded) {
      // If coming from perps, collapse perps first
      if (isPerpsExpanded) {
        setIsPerpsExpanded(false);
        setIsPerpsCollapsing(false);
      }
      
      // Store the current tab index before expanding search
      setPreviousTabIndex(state.index);
      expandSearch();
      incrementSearchAnimationTrigger();
      // Navigate to SearchScreen after a short delay to show the expansion animation
      setTimeout(() => {
        navigation.navigate(routeName);
      }, 200);
      return;
    }

    // Handle perps expansion AND navigation
    if (routeName === 'Perps' && !isPerpsExpanded) {
      // Store the current tab index before expanding perps
      setPreviousTabIndexPerps(state.index);
      
      // If coming from search, reset search state first, then expand perps
      if (isSearchExpanded) {
        setIsSearchExpanded(false);
        setIsCollapsing(false);
        // Immediately reset search input opacity
        searchInputOpacity.setValue(0);
        
        // Use a small delay to ensure search state is reset before expanding perps
        setTimeout(() => {
          expandPerps();
        }, 50);
      } else {
        // If not coming from search, expand perps immediately
        expandPerps();
      }
      
      // Navigate to PerpsScreen after a short delay to show the expansion animation
      setTimeout(() => {
        navigation.navigate(routeName);
      }, 200);
      return;
    }

    // Trigger animations based on tab
    if (routeName === 'Search') {
        incrementSearchAnimationTrigger();
    } else if (routeName === 'Swap') {
        incrementSwapAnimationTrigger();
    }

    // Navigate to the tab
    navigation.navigate(routeName);
  };

  const handleBackPress = () => {
    // Don't allow back press during collapse animation
    if (isCollapsing || isPerpsCollapsing) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Navigate back to the previously selected tab immediately
    if (isSearchExpanded) {
      const previousRoute = state.routes[previousTabIndex];
      if (previousRoute) {
        navigation.navigate(previousRoute.name);
      }
      // Trigger collapse animation immediately
      collapseSearch();
    } else if (isPerpsExpanded) {
      const previousRoute = state.routes[previousTabIndexPerps];
      if (previousRoute) {
        navigation.navigate(previousRoute.name);
      }
      // Trigger collapse animation immediately
      collapsePerps();
    }
  };

  // Search input handlers
  const handleSearchChange = (text: string) => {
    dispatch(setSearchQuery(text));
  };

  const handleClearSearch = () => {
    dispatch(clearSearch());
  };

  // Voice search state
  const [isListening, setIsListening] = useState(false);

  // Voice search event handlers
  useEffect(() => {
    Voice.onSpeechStart = () => {
      console.log('Voice: Speech started');
      setIsListening(true);
    };

    Voice.onSpeechEnd = () => {
      console.log('Voice: Speech ended');
      setIsListening(false);
    };

    Voice.onSpeechResults = (e) => {
      console.log('Voice: Speech results:', e.value);
      if (e.value && e.value[0]) {
        dispatch(setSearchQuery(e.value[0]));
      }
    };

    Voice.onSpeechError = (e) => {
      console.log('Voice: Speech error:', e);
      setIsListening(false);
      Alert.alert(
        'Voice Search Error',
        'Could not recognize speech. Please try again.',
        [{ text: 'OK', style: 'default' }]
      );
    };

    return () => {
      Voice.destroy().then(Voice.removeAllListeners);
    };
  }, [dispatch]);

  // Voice search handler
  const handleVoiceSearch = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      // Simple alert for now until voice package is properly configured
      Alert.alert(
        'Voice Search',
        'Tap and hold to search by voice (coming soon)',
        [{ text: 'OK', style: 'default' }]
      );

      // TODO: Implement voice search when package is properly configured
      // if (isListening) {
      //   await Voice.stop();
      //   setIsListening(false);
      // } else {
      //   await Voice.start('en-US');
      // }
    } catch (error) {
      console.error('Voice search error:', error);
      setIsListening(false);
      Alert.alert(
        'Voice Search Error',
        'Voice search is not available on this device.',
        [{ text: 'OK', style: 'default' }]
      );
    }
  };

  const renderTabIcon = (routeName: string, focused: boolean, size: number = 24) => {
    switch (routeName) {
      case 'Home':
        return (
          <AnimatedTabIcon
            focused={focused}
            size={size * 1.1}
            // icon={Icons.HomeIcon as React.ComponentType<{ width: number; height: number }>}
            // iconSelected={Icons.HomeIconSelected as React.ComponentType<{ width: number; height: number }>}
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
              // icon={Icons.ClockIcon as React.ComponentType<{ width: number; height: number }>}
              // iconSelected={Icons.ClockIconSelected as React.ComponentType<{ width: number; height: number }>}
              style={iconStyle}
              lottieSource={historyAnimation}
              useLottie={true}
            />
          </View>
        );
      case 'Perps':
        return (
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingTop: 4 }}>

            <AnimatedTabIcon
              focused={focused}
              size={size * 3}
              // icon={
              //   Icons.CryptoIcon as React.ComponentType<{
              //     width: number;
              //     height: number;
              //   }>
              // }
              // iconSelected={
              //   Icons.CryptoIcon as React.ComponentType<{
              //     width: number;
              //     height: number;
              //   }>
              // }
              style={iconStyle}
              lottieSource={perpsAnimation}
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

  // Separate main tabs (Home, Swap, History, Perps) from Search
  const mainTabs = state.routes.filter((route: any) => route.name !== 'Search');
  const searchTab = state.routes.find((route: any) => route.name === 'Search');

  return (
    <View style={[styles.dockContainer, { paddingBottom: Math.max(insets.bottom, 16) }]} pointerEvents="box-none">
      {/* Main tabs dock */}
      <Animated.View style={[styles.mainDock, { width: mainDockWidth }]}>
        <BlurView tint="dark" intensity={90} style={styles.blurContainer}>
          {/* Main glass background */}
          <View style={styles.glassBackground} />
          {/* Specular highlight - mimics the inset box-shadow effect */}
          <LinearGradient
            colors={[
              'rgba(255, 255, 255, 0.25)',
              'rgba(255, 255, 255, 0.05)',
              'transparent',
              'transparent',
              'rgba(255, 255, 255, 0.08)'
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.specularHighlight}
          />
          {/* Inner glow border effect */}
          <View style={styles.innerGlow} />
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
          ) : isPerpsExpanded ? (
            // Collapsed state for Perps - show Home icon and redirect to Home screen
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                navigation.navigate('Home');
                collapsePerps();
              }}
              style={styles.collapsedDockContent}
              activeOpacity={0.7}
            >
              {renderTabIcon('Home', false, 24)}
            </TouchableOpacity>
          ) : (
            // Expanded state - show all 3 icons
            <View style={styles.dockContent}>
              {/* Animated Glass Bubble */}
              <Animated.View
                style={[
                  styles.glassBubble,
                  {
                    width: bubbleWidth,
                    transform: [{ translateX: bubbleX }, { scale: bubbleScale }],
                    opacity: bubbleOpacity,
                  },
                ]}
              >
                <BlurView
                  tint="light"
                  intensity={50}
                  style={styles.bubbleContent}
                />
                <LinearGradient
                  colors={[
                    'rgba(255, 190, 230, 0.3)', // Pinkish
                    'rgba(170, 220, 255, 0.4)', // Bluish
                    'rgba(200, 255, 200, 0.3)', // Greenish
                    'transparent'
                  ]}
                  start={{ x: 0.1, y: 0.1 }}
                  end={{ x: 0.9, y: 0.9 }}
                  style={styles.bubbleHighlight}
                />
              </Animated.View>

              {mainTabs.map((route: any, index: number) => {
                const originalIndex = state.routes.findIndex((r: any) => r.name === route.name);
                const isFocused = state.index === originalIndex && !isCollapsing && !isPerpsCollapsing;

                return (
                  <TouchableOpacity
                    key={route.key}
                    onLayout={(event) => {
                      const layout = event.nativeEvent.layout;
                      if (layout.width > 0 && !isCollapsing && !isPerpsCollapsing) { // Ensure layout is valid and not collapsing
                        setTabLayouts(layouts => ({ ...layouts, [route.name]: layout }));
                      }
                    }}
                    onPress={() => handleTabPress(route.name, originalIndex)}
                    style={styles.dockButton}
                    activeOpacity={0.7}
                    disabled={isCollapsing || isPerpsCollapsing}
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
          <BlurView tint="dark" intensity={90} style={styles.searchBlurContainer}>
            {/* Main glass background */}
            <View style={styles.searchGlassBackground} />
            {/* Specular highlight - mimics the inset box-shadow effect */}
            <LinearGradient
              colors={[
                'rgba(255, 255, 255, 0.25)',
                'rgba(255, 255, 255, 0.05)',
                'transparent',
                'transparent',
                'rgba(255, 255, 255, 0.08)'
              ]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.searchSpecularHighlight}
            />
            {/* Inner glow border effect */}
            <View style={styles.searchInnerGlow} />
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
                    value={searchQuery}
                    onChangeText={handleSearchChange}
                    autoFocus={false}
                    autoCorrect={false}
                    autoCapitalize="none"
                    keyboardAppearance="dark"
                  />
                </Animated.View>
                {searchQuery.length > 0 ? (
                  <TouchableOpacity onPress={handleClearSearch} style={styles.clearSearchButton}>
                    <Icons.CloseIcon
                      size={16}
                      color={COLORS.greyMid}
                    />
                  </TouchableOpacity>
                ) : null}
                {/* Microphone button commented out
                  <TouchableOpacity onPress={handleVoiceSearch} style={[
                    styles.microphoneButton,
                    isListening && styles.microphoneListening
                  ]}>
                    <View style={styles.microphoneIcon}>
                      <View style={[
                        styles.microphoneCapsule,
                        { backgroundColor: isListening ? COLORS.brandPrimary : COLORS.greyMid }
                      ]} />
                      <View style={[
                        styles.microphoneStand,
                        { backgroundColor: isListening ? COLORS.brandPrimary : COLORS.greyMid }
                      ]} />
                      <View style={[
                        styles.microphoneBase,
                        { backgroundColor: isListening ? COLORS.brandPrimary : COLORS.greyMid }
                      ]} />
                    </View>
                  </TouchableOpacity>
                */}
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

export default CustomTabBar;

const styles = StyleSheet.create({
  dockContainer: {
    position: 'absolute',
    bottom: -10,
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
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  searchDock: {
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  blurContainer: {
    backgroundColor: 'transparent',
  },
  searchBlurContainer: {
    backgroundColor: 'transparent',
  },
  glassBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(45, 45, 45, 0.4)',
    borderRadius: 28,
  },
  searchGlassBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(45, 45, 45, 0.4)',
    borderRadius: 28,
  },
  specularHighlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 28,
    opacity: 0.9,
  },
  searchSpecularHighlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 28,
    opacity: 0.9,
  },
  innerGlow: {
    position: 'absolute',
    top: 1,
    left: 1,
    right: 1,
    bottom: 1,
    borderRadius: 27,
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  searchInnerGlow: {
    position: 'absolute',
    top: 1,
    left: 1,
    right: 1,
    bottom: 1,
    borderRadius: 27,
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  dockContent: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'space-evenly',
    height: 48,
    position: 'relative',
  },
  dockButton: {
    flex: 1,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collapsedDockContent: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchButton: {
    width: 48,
    height: 48,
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
    height: 48,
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
  microphoneListening: {
    backgroundColor: 'rgba(0, 255, 163, 0.1)',
    borderRadius: 12,
    transform: [{ scale: 1.1 }],
  },
  microphoneIcon: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  microphoneCapsule: {
    width: 8,
    height: 12,
    borderRadius: 4,
    marginBottom: 1,
  },
  microphoneStand: {
    width: 1,
    height: 3,
    marginBottom: 1,
  },
  microphoneBase: {
    width: 6,
    height: 1,
    borderRadius: 0.5,
  },
  clearSearchButton: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  depthOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
  },
  searchDepthOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 18,
  },
  glassBubble: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  bubbleContent: {
    ...StyleSheet.absoluteFillObject,
  },
  bubbleHighlight: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.8,
  },
}); 