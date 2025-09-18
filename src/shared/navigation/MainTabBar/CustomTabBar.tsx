import React, { useRef, useEffect, useState, useCallback } from 'react';
import { StyleSheet, Animated, Easing, View, TouchableOpacity, TextInput, Alert, useWindowDimensions, Keyboard, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Voice from '@react-native-voice/voice';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { setSearchQuery, setTypingState, clearSearch } from '@/shared/state/searchTokens/reducer';
import AnimatedTabIcon from '../AnimatedTabIcon';
import { AnimatedSearchIcon } from './AnimatedIcons';

import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import homeAnimation from '@/assets/animation/home.json';
import historyAnimation from '@/assets/animation/history.json';
import perpsAnimation from '@/assets/animation/newcandle.json';
import swapAnimation from '@/assets/animation/swap.json';

const iconStyle = {
  shadowColor: COLORS.black,
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.3,
  shadowRadius: 8,
  elevation: 6,
};

// Custom Tab Bar Component
const CustomTabBar = ({ state, navigation }: any) => {
  const { width: screenWidth } = useWindowDimensions();
  // Use percentage-based calculations for responsive design
  const mainDockInitialWidth = screenWidth * 0.78; // 78% of screen width
  const searchDockInitialWidth = 48; // Keep search button fixed size
  const dockGap = 16; // Gap between docks
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { searchQuery } = useAppSelector((state) => state.searchTokens);

  // Search expansion state
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [previousTabIndex, setPreviousTabIndex] = useState(0); // Track the tab that was active before search
  const [isCollapsing, setIsCollapsing] = useState(false); // Track collapse animation state
  
  // Local input value to prevent Redux interference
  const [localSearchValue, setLocalSearchValue] = useState(searchQuery);

  // Perps expansion state removed - no longer needed

  // Glass bubble state and animated values
  const [tabLayouts, setTabLayouts] = useState<{ [key: string]: { x: number; width: number; height: number } }>({});
  const bubbleX = useRef(new Animated.Value(0)).current;
  const bubbleWidth = useRef(new Animated.Value(0)).current;
  const bubbleOpacity = useRef(new Animated.Value(0)).current;
  const bubbleScale = useRef(new Animated.Value(0.8)).current;

  // Animated values for dock transformations
  const mainDockWidth = useRef(new Animated.Value(mainDockInitialWidth)).current;
  const searchDockWidth = useRef(new Animated.Value(searchDockInitialWidth)).current;
  const searchInputOpacity = useRef(new Animated.Value(0)).current;

  // Animation trigger states - only increment on user tab press
  const [searchTrigger, setSearchTrigger] = useState(0);
  const [userActivatedTab, setUserActivatedTab] = useState<string | null>(null);

  // Keyboard-aware behavior
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const dockBottomOffset = useRef(new Animated.Value(0)).current;

  // Determine per-route keyboard policy
  const getKeyboardPolicyForRoute = (routeName: string): 'hideOnKeyboard' | 'dockAboveKeyboard' => {
    if (routeName === 'Perps') return 'hideOnKeyboard';
    if (routeName === 'Search') return 'dockAboveKeyboard';
    return 'dockAboveKeyboard';
  };

  useEffect(() => {
    const onShow = (e: any) => {
      const height = e?.endCoordinates?.height || 0;
      setKeyboardHeight(height);
      setIsKeyboardVisible(true);
    };
    const onHide = () => {
      setIsKeyboardVisible(false);
      setKeyboardHeight(0);
    };

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, onShow);
    const hideSub = Keyboard.addListener(hideEvent, onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Animate docking when keyboard state or route changes
  useEffect(() => {
    const focusedRoute = state?.routes?.[state?.index]?.name || '';
    const policy = getKeyboardPolicyForRoute(focusedRoute);

    if (isKeyboardVisible && policy === 'dockAboveKeyboard') {
      Animated.timing(dockBottomOffset, {
        toValue: Math.max(0, keyboardHeight),
        duration: Platform.OS === 'ios' ? 180 : 0,
        useNativeDriver: false,
      }).start();
    } else {
      Animated.timing(dockBottomOffset, {
        toValue: 0,
        duration: Platform.OS === 'ios' ? 180 : 0,
        useNativeDriver: false,
      }).start();
    }
  }, [isKeyboardVisible, keyboardHeight, state?.index]);

  // Animation functions
  const expandSearch = () => {
    setIsSearchExpanded(true);
    setIsCollapsing(false);

    Animated.parallel([
      Animated.spring(mainDockWidth, {
        toValue: searchDockInitialWidth,
        tension: 180,
        friction: 12,
        useNativeDriver: false,
      }),
      Animated.spring(searchDockWidth, {
        toValue: mainDockInitialWidth,
        tension: 180,
        friction: 12,
        useNativeDriver: false,
      }),
      Animated.timing(searchInputOpacity, {
        toValue: 1,
        duration: 200,
        delay: 100,
        useNativeDriver: false,
      }),
    ]).start();
  };

  const collapseSearch = useCallback(() => {
    setIsCollapsing(true);
    // Set search expanded to false immediately so icons render
    setIsSearchExpanded(false);

    // Immediately start smooth bubble animation for focused tab (don't wait for dock animation)
    const focusedRoute = state.routes[state.index];
    const layout = tabLayouts[focusedRoute?.name];
    const isMainTab = mainTabs.some((t: any) => t.name === focusedRoute?.name);

    if (layout && isMainTab && focusedRoute) {
      Animated.parallel([
        // Use spring animation for smooth slide with bounce
        Animated.spring(bubbleX, {
          toValue: layout.x,
          tension: 300,
          friction: 25,
          useNativeDriver: false,
        }),
        Animated.spring(bubbleWidth, {
          toValue: layout.width,
          tension: 300,
          friction: 25,
          useNativeDriver: false,
        }),
        Animated.timing(bubbleOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: false,
        }),
        Animated.spring(bubbleScale, {
          toValue: 1,
          tension: 300,
          friction: 25,
          useNativeDriver: false,
        }),
      ]).start();
    }

    // Fade out search input
    Animated.timing(searchInputOpacity, {
      toValue: 0,
      duration: 150,
      useNativeDriver: false,
    }).start();

    // Animate the dock widths with bounce effect
    Animated.parallel([
      Animated.spring(mainDockWidth, {
        toValue: mainDockInitialWidth,
        tension: 180,
        friction: 12,
        useNativeDriver: false,
      }),
      Animated.spring(searchDockWidth, {
        toValue: searchDockInitialWidth,
        tension: 180,
        friction: 12,
        useNativeDriver: false,
      }),
    ]).start(() => {
      // Only clear the collapsing state after animation completes
      setIsCollapsing(false);
    });
  }, [
    state.routes,
    state.index,
    tabLayouts,
    mainTabs,
    bubbleX,
    bubbleWidth,
    bubbleOpacity,
    bubbleScale,
    searchInputOpacity,
    mainDockWidth,
    searchDockWidth,
    mainDockInitialWidth,
    searchDockInitialWidth
  ]);

  // Perps animation functions removed - no longer needed

  // Reset user activation state after a short delay
  useEffect(() => {
    if (userActivatedTab) {
      const timer = setTimeout(() => {
        setUserActivatedTab(null);
      }, 100); // Reset after animation has had time to trigger
      return () => clearTimeout(timer);
    }
  }, [userActivatedTab]);

  // Cleanup typing timeout on unmount
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
    };
  }, []);

  // Smooth slide bubble animation with bounce effect
  useEffect(() => {
    // Don't animate bubble during collapse transition or auto-transitions
    if (isCollapsing) {
      return;
    }

    if (isSearchExpanded) {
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

    if (layout && isMainTab && !isCollapsing) {
      // Smooth slide animation with bounce effect to new position
      Animated.parallel([
        // Animate position and width with spring bounce
        Animated.spring(bubbleX, {
          toValue: layout.x,
          tension: 300,
          friction: 25,
          useNativeDriver: false,
        }),
        Animated.spring(bubbleWidth, {
          toValue: layout.width,
          tension: 300,
          friction: 25,
          useNativeDriver: false,
        }),
        // Ensure bubble is visible and at full scale
        Animated.timing(bubbleOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: false,
        }),
        Animated.spring(bubbleScale, {
          toValue: 1,
          tension: 300,
          friction: 25,
          useNativeDriver: false,
        }),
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
  }, [state.index, tabLayouts, isSearchExpanded, isCollapsing]);

  // ✅ FIX: Auto-collapse search when navigating away from Search tab programmatically
  useEffect(() => {
    const currentRoute = state.routes[state.index];
    const isCurrentlyOnSearch = currentRoute?.name === 'Search';
    
    // If search is expanded but we're no longer on the Search tab, collapse it
    if (isSearchExpanded && !isCurrentlyOnSearch && !isCollapsing) {
      console.log('[CustomTabBar] Auto-collapsing search - navigated to:', currentRoute?.name);
      
      // Update the previous tab index to the current tab for proper state management
      setPreviousTabIndex(state.index);
      
      // Trigger appropriate animations based on the destination tab
      // Note: Swap animations are handled by userActivated prop
      
      collapseSearch();
    }
  }, [state.index, isSearchExpanded, isCollapsing, collapseSearch]);

  // Perps auto-collapse logic removed - no longer needed

  const handleTabPress = (routeName: string, index: number) => {
    // Don't allow tab presses during collapse animation
    if (isCollapsing) return;

    // Add haptic feedback
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Mark this as a user-initiated tab activation
    setUserActivatedTab(routeName);
    
    // Handle search expansion AND navigation
    if (routeName === 'Search' && !isSearchExpanded) {
      // Store the current tab index before expanding search
      setPreviousTabIndex(state.index);
      expandSearch();
      setSearchTrigger(t => t + 1);
      // Navigate to SearchScreen after a short delay to show the expansion animation
      navigation.navigate(routeName);
      return;
    }

    // Trigger animations on user activation
    if (routeName === 'Search') {
      setSearchTrigger(t => t + 1);
    }
    // Note: Swap animations are handled by userActivated prop

    // Navigate to the tab
    navigation.navigate(routeName);
  };

  const handleBackPress = () => {
    // Don't allow back press during collapse animation
    if (isCollapsing) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Navigate back to the previously selected tab immediately
    if (isSearchExpanded) {
      const previousRoute = state.routes[previousTabIndex];
      if (previousRoute) {
        navigation.navigate(previousRoute.name);
      }
      // Trigger collapse animation immediately
      collapseSearch();
    }
  };

  // Track typing state to prevent WebSocket interference
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  // Sync local value with Redux when Redux changes (but not during typing)
  useEffect(() => {
    if (!typingTimeoutRef.current) {
      // Only sync when user is not actively typing
      setLocalSearchValue(searchQuery);
    }
  }, [searchQuery]);
  
  // Search input handlers
  const handleSearchChange = useCallback((text: string) => {
    // Update local value immediately for responsive UI
    setLocalSearchValue(text);
    
    // Update Redux state immediately for search functionality
    dispatch(setSearchQuery(text));
    
    // Clear any existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    
    // Set typing timeout to prevent WebSocket interference during typing
    typingTimeoutRef.current = setTimeout(() => {
      // User has stopped typing, allow WebSocket updates to filteredTokens
      dispatch(setTypingState(false));
      typingTimeoutRef.current = null;
    }, 500); // Increased to 500ms for better stability
  }, [dispatch]);

  const handleClearSearch = useCallback(() => {
    setLocalSearchValue('');
    dispatch(clearSearch());
  }, [dispatch]);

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
    // Check if this tab was just activated by user
    const wasUserActivated = userActivatedTab === routeName && focused;
    
    switch (routeName) {
      case 'Home':
        return (
          <AnimatedTabIcon
            focused={focused}
            size={size * 1.1}
            style={iconStyle}
            lottieSource={homeAnimation}
            useLottie={true}
            userActivated={wasUserActivated}
          />
        );
      case 'Swap':
        return (
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingTop: 4 }}>

          <AnimatedTabIcon
            focused={focused}
            size={size * 1.2}
            style={iconStyle}
            lottieSource={swapAnimation}
            useLottie={true}
            userActivated={wasUserActivated}
          />
          </View>
        );
      case 'History':
        return (
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingTop: 6 }}>
            <AnimatedTabIcon
              focused={focused}
              size={size * 2.1}
              style={iconStyle}
              lottieSource={historyAnimation}
              useLottie={true}
              userActivated={wasUserActivated}
            />
          </View>
        );
      case 'Perps':
        return (
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingTop: 12, paddingLeft: 2 }}>
            <AnimatedTabIcon
              focused={focused}
              size={size * 2.4}
              style={iconStyle}
              lottieSource={perpsAnimation}
              useLottie={true}
              userActivated={wasUserActivated}
            />
          </View>
        );
      case 'Search':
        return <AnimatedSearchIcon focused={focused} size={size * 0.9} trigger={searchTrigger} userActivated={wasUserActivated} />;
      default:
        return null;
    }
  };

  // Render tab icon for collapsed state - removes custom positioning
  const renderCollapsedTabIcon = (routeName: string, size: number = 24) => {
    switch (routeName) {
      case 'Home':
        return (
          <AnimatedTabIcon
            focused={false}
            size={size * 1.1}
            style={iconStyle}
            lottieSource={homeAnimation}
            useLottie={true}
            userActivated={false}
          />
        );
      case 'Swap':
        return (
          <AnimatedTabIcon
            focused={false}
            size={size * 1.1}
            style={iconStyle}
            lottieSource={swapAnimation}
            useLottie={true}
            userActivated={false}
          />
        );
      case 'History':
        return (
          <AnimatedTabIcon
            focused={false}
            size={size * 1.8}
            style={iconStyle}
            lottieSource={historyAnimation}
            useLottie={true}
            userActivated={false}
          />
        );
      case 'Perps':
        return (
          <AnimatedTabIcon
            focused={false}
            size={size * 2.0}
            style={iconStyle}
            lottieSource={perpsAnimation}
            useLottie={true}
            userActivated={false}
          />
        );
      case 'Search':
        return <AnimatedSearchIcon focused={false} size={size * 0.9} trigger={searchTrigger} userActivated={false} />;
      default:
        return null;
    }
  };

  // Separate main tabs (Home, Swap, History, Perps) from Search
  const mainTabs = state.routes.filter((route: any) => route.name !== 'Search');
  const searchTab = state.routes.find((route: any) => route.name === 'Search');

  // If policy is to hide on keyboard and keyboard is visible, hide the whole bar
  const focusedRoute = state.routes[state.index]?.name;
  const shouldHide = isKeyboardVisible && getKeyboardPolicyForRoute(focusedRoute) === 'hideOnKeyboard';

  if (shouldHide) {
    return null;
  }

  return (
    <Animated.View
      style={[
        styles.dockContainer,
        { paddingBottom: Math.max(insets.bottom, 16) },
        { transform: [{ translateY: Animated.multiply(dockBottomOffset, new Animated.Value(-1)) }] },
      ]}
      pointerEvents="box-none">
      {/* Main tabs dock */}
      <Animated.View style={[styles.mainDock, { width: mainDockWidth }]}>
        <BlurView tint="light" intensity={10}>
          {/* Main glass background */}
          <View style={styles.glassBackground} />

          {isSearchExpanded ? (
            // Collapsed circular button shine effects
            <>
              {/* Circular top-left shine */}
              <LinearGradient
                colors={[
                  'rgba(255, 255, 255, 0.4)',
                  'rgba(255, 255, 255, 0.3)',
                  'rgba(255, 255, 255, 0.2)',
                  'transparent',
                ]}
                start={{ x: -0.3, y: -0.3 }}
                end={{ x: 0.3, y: 0.6 }}
                style={styles.circularTopLeftShine}
              />
              {/* Circular bottom-right shine */}
              <LinearGradient
                colors={[
                  'transparent',
                  'rgba(255, 255, 255, 0.2)',
                  'rgba(255, 255, 255, 0.3)',
                  'rgba(255, 255, 255, 0.4)',
                ]}
                start={{ x: 0.7, y: 0.4 }}
                end={{ x: 1.3, y: 1.3 }}
                style={styles.circularBottomRightShine}
              />
              <LinearGradient
                colors={[
                  'rgba(58, 193, 225, 0.15)', // brandPrimary tint
                  'rgba(58, 193, 225, 0.1)',
                  'rgba(58, 193, 225, 0.05)',
                  'transparent',
                ]}
                start={{ x: 0, y: 1 }}
                end={{ x: 0, y: 0 }}
                style={styles.bottomToTopGradient}
              />
            </>
          ) : (
            // Expanded dock shine effects
            <>
              {/* Top-left corner shine */}
              <LinearGradient
                colors={[
                  'rgba(255, 255, 255, 0.3)',
                  'rgba(255, 255, 255, 0.2)',
                  'rgba(255, 255, 255, 0.1)',
                  'transparent',
                ]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0.08, y: 0.6 }}
                style={styles.topLeftShine}
              />
              {/* Bottom-right corner shine */}
              <LinearGradient
                colors={[
                  'transparent',
                  'rgba(255, 255, 255, 0.1)',
                  'rgba(255, 255, 255, 0.2)',
                  'rgba(255, 255, 255, 0.3)',
                ]}
                start={{ x: 0.92, y: 0.4 }}
                end={{ x: 1, y: 1 }}
                style={styles.bottomRightShine}
              />
              {/* Bottom to top gradient overlay */}
              <LinearGradient
                colors={[
                  'rgba(58, 193, 225, 0.15)', // brandPrimary tint
                  'transparent',
                ]}
                start={{ x: 0, y: 1 }}
                end={{ x: 0, y: 0 }}
                style={styles.bottomToTopGradient}
              />
            </>
          )}

          {isSearchExpanded ? (
            // Collapsed state - show previous tab's icon
            <TouchableOpacity
              onPress={handleBackPress}
              style={styles.collapsedDockContent}
              activeOpacity={0.7}>
              <View style={styles.collapsedIconContainer}>
                {(() => {
                  const previousRoute = state.routes[previousTabIndex];
                  if (previousRoute && previousRoute.name !== 'Search') {
                    return renderCollapsedTabIcon(previousRoute.name, 24);
                  }
                  return renderCollapsedTabIcon('Home', 24); // Fallback to Home icon
                })()}
              </View>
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
                ]}>
                <BlurView
                  tint="light"
                  intensity={30}
                  style={styles.bubbleContent}
                />
                {/* Enhanced glass bubble background */}
                <View style={styles.bubbleGlassBackground} />
                
                
                {/* Bottom glow */}
                <LinearGradient
                  colors={[
                    'transparent',
                    'rgba(58, 193, 225, 0.15)',
                    'rgba(58, 193, 225, 0.25)',
                    'rgba(58, 193, 225, 0.3)',
                  ]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0, y: 1 }}
                  style={styles.bubbleBottomGlow}
                />
                
                {/* Side highlights */}
                <LinearGradient
                  colors={[
                    'rgba(255, 255, 255, 0.3)',
                    'transparent',
                    'rgba(255, 255, 255, 0.3)',
                  ]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.bubbleSideShine}
                />
              </Animated.View>

              {mainTabs.map((route: any, index: number) => {
                const originalIndex = state.routes.findIndex(
                  (r: any) => r.name === route.name,
                );
                const isFocused =
                  state.index === originalIndex && !isCollapsing;

                return (
                  <TouchableOpacity
                    key={route.key}
                    onLayout={event => {
                      const layout = event.nativeEvent.layout;
                      if (layout.width > 0 && !isCollapsing) {
                        // Ensure layout is valid and not collapsing
                        setTabLayouts(layouts => ({
                          ...layouts,
                          [route.name]: layout,
                        }));
                      }
                    }}
                    onPress={() => handleTabPress(route.name, originalIndex)}
                    style={styles.dockButton}
                    activeOpacity={0.7}
                    disabled={isCollapsing}>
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
          <BlurView
            tint="light"
            intensity={10}
            style={styles.searchBlurContainer}>
            {/* Main glass background */}
            <View style={styles.searchGlassBackground} />

            {isSearchExpanded ? (
              // Expanded search bar shine effects
              <>
                {/* Expanded Top-left corner shine */}
                <LinearGradient
                  colors={[
                    'rgba(255, 255, 255, 0.3)',
                    'rgba(255, 255, 255, 0.2)',
                    'rgba(255, 255, 255, 0.1)',
                    'transparent',
                  ]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0.08, y: 0.6 }}
                  style={styles.topLeftShine}
                />
                {/* Expanded Bottom-right corner shine */}
                <LinearGradient
                  colors={[
                    'transparent',
                    'rgba(255, 255, 255, 0.1)',
                    'rgba(255, 255, 255, 0.2)',
                    'rgba(255, 255, 255, 0.3)',
                  ]}
                  start={{ x: 0.92, y: 0.4 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.bottomRightShine}
                />
                {/* Expanded Bottom to top gradient overlay */}
                <LinearGradient
                  colors={[
                    'rgba(58, 193, 225, 0.15)', // brandPrimary tint
                    'transparent',
                  ]}
                  start={{ x: 0, y: 1 }}
                  end={{ x: 0, y: 0 }}
                  style={styles.bottomToTopGradient}
                />
              </>
            ) : (
              // Collapsed search icon shine effects
              <>
                {/* Circular top-left shine */}
                <LinearGradient
                  colors={[
                    'rgba(255, 255, 255, 0.4)',
                    'rgba(255, 255, 255, 0.3)',
                    'rgba(255, 255, 255, 0.2)',
                    'transparent',
                  ]}
                  start={{ x: -0.3, y: -0.3 }}
                  end={{ x: 0.3, y: 0.6 }}
                  style={styles.circularTopLeftShine}
                />
                {/* Circular bottom-right shine */}
                <LinearGradient
                  colors={[
                    'transparent',
                    'rgba(255, 255, 255, 0.2)',
                    'rgba(255, 255, 255, 0.3)',
                    'rgba(255, 255, 255, 0.4)',
                  ]}
                  start={{ x: 0.7, y: 0.4 }}
                  end={{ x: 1.3, y: 1.3 }}
                  style={styles.circularBottomRightShine}
                />
                <LinearGradient
                  colors={[
                    'rgba(58, 193, 225, 0.15)', // brandPrimary tint
                    'rgba(58, 193, 225, 0.1)',
                    'rgba(58, 193, 225, 0.05)',
                    'transparent',
                  ]}
                  start={{ x: 0, y: 1 }}
                  end={{ x: 0, y: 0 }}
                  style={styles.bottomToTopGradient}
                />
              </>
            )}

            {isSearchExpanded ? (
              // Expanded search bar
              <View style={styles.expandedSearchContent}>
                <TouchableOpacity style={styles.searchIconButton}>
                  {renderTabIcon('Search', false, 20)}
                </TouchableOpacity>
                <Animated.View
                  style={[
                    styles.searchInputContainer,
                    { opacity: searchInputOpacity },
                  ]}>
                  <TextInput
                    key="search-input" // Stable key to prevent re-mounting
                    style={styles.searchInput}
                    placeholder="Search by name, ticker, or CA…"
                    placeholderTextColor={COLORS.greyMid}
                    value={localSearchValue}
                    onChangeText={handleSearchChange}
                    autoFocus={false}
                    autoCorrect={false}
                    autoCapitalize="none"
                    keyboardAppearance="dark"
                    selectTextOnFocus={false}
                    blurOnSubmit={false}
                  />
                </Animated.View>
                {localSearchValue.length > 0 ? (
                  <TouchableOpacity
                    onPress={handleClearSearch}
                    style={styles.clearSearchButton}>
                    <Icons.CloseIcon size={16} color={COLORS.greyMid} />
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
                  const searchIndex = state.routes.findIndex(
                    (r: any) => r.name === 'Search',
                  );
                  handleTabPress('Search', searchIndex);
                }}
                style={styles.searchButton}
                activeOpacity={0.7}>
                {renderTabIcon(
                  'Search',
                  state.index ===
                  state.routes.findIndex((r: any) => r.name === 'Search'),
                  24,
                )}
              </TouchableOpacity>
            )}
          </BlurView>
        </Animated.View>
      )}
    </Animated.View>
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
    backgroundColor: 'transparent',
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
  topLeftShine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 28,
    opacity: 1,
  },
  bottomRightShine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 28,
    opacity: 1,
  },
  searchTopLeftShine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 28,
    opacity: 1,
  },
  searchBottomRightShine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 28,
    opacity: 1,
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
  collapsedIconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 24,
    height: 24,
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
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  bubbleContent: {
    ...StyleSheet.absoluteFillObject,
  },
  bubbleGlassBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 22,
  },
  bubbleBottomGlow: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '60%',
    borderRadius: 22,
  },
  bubbleSideShine: {
    position: 'absolute',
    top: '20%',
    bottom: '20%',
    left: 0,
    right: 0,
    borderRadius: 22,
    opacity: 0.2,
  },
  bubbleHighlight: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.8,
  },
  bottomToTopGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 28,
    opacity: 1,
  },
  searchBottomToTopGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 28,
    opacity: 1,
  },
  circularTopLeftShine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 28,
    opacity: 1,
  },
  circularBottomRightShine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 28,
    opacity: 1,
  },
  circularBottomGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 28,
    opacity: 1,
  },
}); 