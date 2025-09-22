import React, {useRef, useEffect, useState, useCallback} from 'react';
import {
  Animated,
  View,
  TouchableOpacity,
  TextInput,
  Alert,
  useWindowDimensions,
  Keyboard,
  Platform,
} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {BlurView} from 'expo-blur';
import * as Haptics from 'expo-haptics';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Voice from '@react-native-voice/voice';
import {useAppSelector, useAppDispatch} from '@/shared/hooks/useReduxHooks';
import {
  setSearchQuery,
  setTypingState,
  clearSearch,
} from '@/shared/state/searchTokens/reducer';
import AnimatedTabIcon from '../AnimatedTabIcon';
import {AnimatedSearchIcon} from './AnimatedIcons';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import homeAnimation from '@/assets/animation/home.json';
import historyAnimation from '@/assets/animation/history.json';
import perpsAnimation from '@/assets/animation/newcandle.json';
import {styles} from './CustomTabBar.styles';

const iconStyle = {
  shadowColor: COLORS.black,
  shadowOffset: {width: 0, height: 10},
  shadowOpacity: 0.3,
  shadowRadius: 8,
  elevation: 6,
};

const CustomTabBar = ({state, navigation}: any) => {
  const {width: screenWidth} = useWindowDimensions();
  const mainDockInitialWidth = screenWidth * 0.78;
  const searchDockInitialWidth = 48;
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const {searchQuery} = useAppSelector(state => state.searchTokens);

  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [previousTabIndex, setPreviousTabIndex] = useState(0);
  const [isCollapsing, setIsCollapsing] = useState(false);
  const [localSearchValue, setLocalSearchValue] = useState(searchQuery);

  const mainTabs = state.routes.filter((route: any) => route.name !== 'Search');
  const searchTab = state.routes.find((route: any) => route.name === 'Search');


  const mainDockWidth = useRef(
    new Animated.Value(mainDockInitialWidth),
  ).current;
  const searchDockWidth = useRef(
    new Animated.Value(searchDockInitialWidth),
  ).current;
  const searchInputOpacity = useRef(new Animated.Value(0)).current;

  const [searchTrigger, setSearchTrigger] = useState(0);
  const [userActivatedTab, setUserActivatedTab] = useState<string | null>(null);

  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const dockBottomOffset = useRef(new Animated.Value(0)).current;

  const getKeyboardPolicyForRoute = (
    routeName: string,
  ): 'hideOnKeyboard' | 'dockAboveKeyboard' => {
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

    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, onShow);
    const hideSub = Keyboard.addListener(hideEvent, onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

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
    setIsSearchExpanded(false);

    Animated.timing(searchInputOpacity, {
      toValue: 0,
      duration: 150,
      useNativeDriver: false,
    }).start();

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
      setIsCollapsing(false);
    });
  }, [
    searchInputOpacity,
    mainDockWidth,
    searchDockWidth,
    mainDockInitialWidth,
    searchDockInitialWidth,
  ]);

  useEffect(() => {
    if (userActivatedTab) {
      const timer = setTimeout(() => {
        setUserActivatedTab(null);
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [userActivatedTab]);

  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
    };
  }, []);


  useEffect(() => {
    const currentRoute = state.routes[state.index];
    const isCurrentlyOnSearch = currentRoute?.name === 'Search';

    if (isSearchExpanded && !isCurrentlyOnSearch && !isCollapsing) {
      setPreviousTabIndex(state.index);
      collapseSearch();
    }
  }, [state.index, isSearchExpanded, isCollapsing, collapseSearch]);

  const handleTabPress = (routeName: string) => {
    if (isCollapsing) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setUserActivatedTab(routeName);

    if (routeName === 'Search' && !isSearchExpanded) {
      setPreviousTabIndex(state.index);
      expandSearch();
      setSearchTrigger(t => t + 1);
      navigation.navigate(routeName);
      return;
    }

    if (routeName === 'Search') {
      setSearchTrigger(t => t + 1);
    }

    navigation.navigate(routeName);
  };

  const handleBackPress = () => {
    if (isCollapsing) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (isSearchExpanded) {
      const previousRoute = state.routes[previousTabIndex];
      if (previousRoute) {
        navigation.navigate(previousRoute.name);
      }
      collapseSearch();
    }
  };

  useEffect(() => {
    if (!typingTimeoutRef.current) {
      setLocalSearchValue(searchQuery);
    }
  }, [searchQuery]);

  const handleSearchChange = useCallback(
    (text: string) => {
      setLocalSearchValue(text);
      dispatch(setSearchQuery(text));

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      typingTimeoutRef.current = setTimeout(() => {
        dispatch(setTypingState(false));
        typingTimeoutRef.current = null;
      }, 500);
    },
    [dispatch],
  );

  const handleClearSearch = useCallback(() => {
    setLocalSearchValue('');
    dispatch(clearSearch());
  }, [dispatch]);

  useEffect(() => {
    Voice.onSpeechStart = () => {};
    Voice.onSpeechEnd = () => {};
    Voice.onSpeechResults = e => {
      if (e.value && e.value[0]) {
        dispatch(setSearchQuery(e.value[0]));
      }
    };
    Voice.onSpeechError = () => {
      Alert.alert(
        'Voice Search Error',
        'Could not recognize speech. Please try again.',
        [{text: 'OK', style: 'default'}],
      );
    };

    return () => {
      Voice.destroy().then(Voice.removeAllListeners);
    };
  }, [dispatch]);

  const renderTabIcon = (
    routeName: string,
    focused: boolean,
    size: number = 24,
  ) => {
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
      case 'History':
        return (
          <View
            style={{
              alignItems: 'center',
              justifyContent: 'center',
              paddingTop: 6,
            }}>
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
          <View
            style={[
              styles.perpsIconContainer,
              focused
                ? styles.perpsIconContainerFocused
                : styles.perpsIconContainerUnfocused,
            ]}>
            <AnimatedTabIcon
              focused={focused}
              size={size * 1.8}
              style={[iconStyle, {shadowColor: 'transparent'}]}
              lottieSource={perpsAnimation}
              useLottie={true}
              userActivated={wasUserActivated}
              customColor={focused ? COLORS.background : undefined}
            />
          </View>
        );
      case 'Search':
        return (
          <AnimatedSearchIcon
            focused={focused}
            size={size * 0.9}
            trigger={searchTrigger}
            userActivated={wasUserActivated}
          />
        );
      default:
        return null;
    }
  };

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
          <View
            style={[
              styles.perpsIconContainer,
              styles.perpsIconContainerUnfocused,
            ]}>
            <AnimatedTabIcon
              focused={false}
              size={size * 1.6}
              style={[iconStyle, {shadowColor: 'transparent'}]}
              lottieSource={perpsAnimation}
              useLottie={true}
              userActivated={false}
              customColor={undefined}
            />
          </View>
        );
      case 'Search':
        return (
          <AnimatedSearchIcon
            focused={false}
            size={size * 0.9}
            trigger={searchTrigger}
            userActivated={false}
          />
        );
      default:
        return null;
    }
  };

  const focusedRoute = state.routes[state.index]?.name;
  const shouldHide =
    isKeyboardVisible &&
    getKeyboardPolicyForRoute(focusedRoute) === 'hideOnKeyboard';

  if (shouldHide) {
    return null;
  }

  return (
    <Animated.View
      style={[
        styles.dockContainer,
        {paddingBottom: Math.max(insets.bottom, 16)},
        {
          transform: [
            {
              translateY: Animated.multiply(
                dockBottomOffset,
                new Animated.Value(-1),
              ),
            },
          ],
        },
      ]}
      pointerEvents="box-none">
      <Animated.View style={[styles.mainDock, {width: mainDockWidth}]}>
        <BlurView tint="light" intensity={10}>
          <View style={styles.glassBackground} />

          {isSearchExpanded ? (
            <>
              <LinearGradient
                colors={[
                  'rgba(255, 255, 255, 0.4)',
                  'rgba(255, 255, 255, 0.3)',
                  'rgba(255, 255, 255, 0.2)',
                  'transparent',
                ]}
                start={{x: -0.3, y: -0.3}}
                end={{x: 0.3, y: 0.6}}
                style={styles.circularTopLeftShine}
              />
              <LinearGradient
                colors={[
                  'transparent',
                  'rgba(255, 255, 255, 0.2)',
                  'rgba(255, 255, 255, 0.3)',
                  'rgba(255, 255, 255, 0.4)',
                ]}
                start={{x: 0.7, y: 0.4}}
                end={{x: 1.3, y: 1.3}}
                style={styles.circularBottomRightShine}
              />
              <LinearGradient
                colors={[
                  'rgba(58, 193, 225, 0.15)',
                  'rgba(58, 193, 225, 0.1)',
                  'rgba(58, 193, 225, 0.05)',
                  'transparent',
                ]}
                start={{x: 0, y: 1}}
                end={{x: 0, y: 0}}
                style={styles.bottomToTopGradient}
              />
            </>
          ) : (
            <>
              <LinearGradient
                colors={[
                  'rgba(255, 255, 255, 0.3)',
                  'rgba(255, 255, 255, 0.2)',
                  'rgba(255, 255, 255, 0.1)',
                  'transparent',
                ]}
                start={{x: 0, y: 0}}
                end={{x: 0.08, y: 0.6}}
                style={styles.topLeftShine}
              />
              <LinearGradient
                colors={[
                  'transparent',
                  'rgba(255, 255, 255, 0.1)',
                  'rgba(255, 255, 255, 0.2)',
                  'rgba(255, 255, 255, 0.3)',
                ]}
                start={{x: 0.92, y: 0.4}}
                end={{x: 1, y: 1}}
                style={styles.bottomRightShine}
              />
              <LinearGradient
                colors={['rgba(58, 193, 225, 0.15)', 'transparent']}
                start={{x: 0, y: 1}}
                end={{x: 0, y: 0}}
                style={styles.bottomToTopGradient}
              />
            </>
          )}

          {isSearchExpanded ? (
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
                  return renderCollapsedTabIcon('Home', 24);
                })()}
              </View>
            </TouchableOpacity>
          ) : (
            <View style={styles.dockContent}>
              {mainTabs.map((route: any) => {
                const originalIndex = state.routes.findIndex(
                  (r: any) => r.name === route.name,
                );
                const isFocused =
                  state.index === originalIndex && !isCollapsing;

                return (
                  <TouchableOpacity
                    key={route.key}
                    onPress={() => handleTabPress(route.name)}
                    style={[
                      styles.dockButton,
                      route.name === 'Perps' && styles.perpsTabButton,
                    ]}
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

      {searchTab && (
        <Animated.View style={[styles.searchDock, {width: searchDockWidth}]}>
          <BlurView
            tint="light"
            intensity={10}
            style={styles.searchBlurContainer}>
            <View style={styles.searchGlassBackground} />

            {isSearchExpanded ? (
              <>
                <LinearGradient
                  colors={[
                    'rgba(255, 255, 255, 0.3)',
                    'rgba(255, 255, 255, 0.2)',
                    'rgba(255, 255, 255, 0.1)',
                    'transparent',
                  ]}
                  start={{x: 0, y: 0}}
                  end={{x: 0.08, y: 0.6}}
                  style={styles.topLeftShine}
                />
                <LinearGradient
                  colors={[
                    'transparent',
                    'rgba(255, 255, 255, 0.1)',
                    'rgba(255, 255, 255, 0.2)',
                    'rgba(255, 255, 255, 0.3)',
                  ]}
                  start={{x: 0.92, y: 0.4}}
                  end={{x: 1, y: 1}}
                  style={styles.bottomRightShine}
                />
                <LinearGradient
                  colors={['rgba(58, 193, 225, 0.15)', 'transparent']}
                  start={{x: 0, y: 1}}
                  end={{x: 0, y: 0}}
                  style={styles.bottomToTopGradient}
                />
              </>
            ) : (
              <>
                <LinearGradient
                  colors={[
                    'rgba(255, 255, 255, 0.4)',
                    'rgba(255, 255, 255, 0.3)',
                    'rgba(255, 255, 255, 0.2)',
                    'transparent',
                  ]}
                  start={{x: -0.3, y: -0.3}}
                  end={{x: 0.3, y: 0.6}}
                  style={styles.circularTopLeftShine}
                />
                <LinearGradient
                  colors={[
                    'transparent',
                    'rgba(255, 255, 255, 0.2)',
                    'rgba(255, 255, 255, 0.3)',
                    'rgba(255, 255, 255, 0.4)',
                  ]}
                  start={{x: 0.7, y: 0.4}}
                  end={{x: 1.3, y: 1.3}}
                  style={styles.circularBottomRightShine}
                />
                <LinearGradient
                  colors={[
                    'rgba(58, 193, 225, 0.15)',
                    'rgba(58, 193, 225, 0.1)',
                    'rgba(58, 193, 225, 0.05)',
                    'transparent',
                  ]}
                  start={{x: 0, y: 1}}
                  end={{x: 0, y: 0}}
                  style={styles.bottomToTopGradient}
                />
              </>
            )}

            {isSearchExpanded ? (
              <View style={styles.expandedSearchContent}>
                <TouchableOpacity style={styles.searchIconButton}>
                  {renderTabIcon('Search', false, 20)}
                </TouchableOpacity>
                <Animated.View
                  style={[
                    styles.searchInputContainer,
                    {opacity: searchInputOpacity},
                  ]}>
                  <TextInput
                    key="search-input"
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
                  />
                </Animated.View>
                {localSearchValue.length > 0 ? (
                  <TouchableOpacity
                    onPress={handleClearSearch}
                    style={styles.clearSearchButton}>
                    <Icons.CloseIcon size={16} color={COLORS.greyMid} />
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => handleTabPress('Search')}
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
