import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, Animated, ImageBackground, Dimensions, BackHandler } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';
import COLORS from '@/assets/colors';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import { getDynamicClient } from '@/modules/wallet-providers/services/walletProviders/dynamic';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';

const PlutoImage2 = require('@/assets/images/pluto-bag.png');
const { height: screenHeight, width: screenWidth } = Dimensions.get('window');

export default function IntroScreen() {
  const navigation = useAppNavigation();
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [destinationScreen, setDestinationScreen] = useState<'MainTabs' | 'LoginOptions' | null>(null);
  const isLoggedIn = useSelector((state: RootState) => state.auth.isLoggedIn);
  const walletAddress = useSelector((state: RootState) => state.auth.address);

  // Animation values
  const animatedValue = useRef(new Animated.Value(0)).current;
  const opacityValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Start the intro animation - slowed down as requested
    Animated.sequence([
      // Fade in the image with moderate speed
      Animated.timing(opacityValue, {
        toValue: 1,
        duration: 800, // Restored to original slower speed
        useNativeDriver: false, // Use non-native driver for consistency
      }),
      // Moderate wait time
      Animated.delay(200), // Increased from 100ms for better pacing
    ]).start();

    // Prevent back navigation on Android
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      // Return true to prevent default back behavior
      return true;
    });

    return () => backHandler.remove();
  }, []);

  const startTransitionToMainTabs = () => {
    // Moderate speed animation for MainTabs - slowed down as requested
    Animated.timing(animatedValue, {
      toValue: 1,
      duration: 600, // Moderate speed - not too fast, not too slow
      useNativeDriver: false,
    }).start(() => {
      setTimeout(() => {
        navigation.reset({
          index: 0,
          routes: [{ name: 'MainTabs' }],
        });
      }, 100); // Slightly increased delay for smoother transition
    });
  };

  const startTransitionToLogin = () => {
    // Moderate speed transition to LoginScreen - slowed down as requested
    Animated.timing(animatedValue, {
      toValue: 0.5, // Intermediate value to prepare for LoginScreen layout
      duration: 500, // Moderate speed - increased from 300ms
      useNativeDriver: false,
    }).start(() => {
      setTimeout(() => {
        navigation.reset({
          index: 0,
          routes: [{ name: 'LoginOptions' }],
        });
      }, 100); // Slightly increased delay for smoother transition
    });
  };

  useEffect(() => {
    const checkAuthStatus = async () => {
      setIsCheckingAuth(true);

      // PRIORITIZE Redux state check first - fastest path for logged in users
      if (isLoggedIn) {
        console.log('User logged in according to Redux state, starting transition to MainTabs');
        setDestinationScreen('MainTabs');

        // Start data prefetching with delay for logged in users
        if (walletAddress) {
          setTimeout(() => {
            console.log('🚀 Starting data prefetch for logged-in user');
            dataPrefetchService.startPrefetch(walletAddress).catch(error => {
              console.error('Data prefetch failed:', error);
            });
          }, 2000); // 2 second delay to let other app initialization complete
        }

        // Moderate delay for better pacing - slowed down as requested
        setTimeout(() => {
          startTransitionToMainTabs();
        }, 800); // Increased delay for more natural timing
        setIsCheckingAuth(false);
        return;
      }

      // Only if Redux state shows not logged in, check provider-specific auth
      try {
        // Check if user is already authenticated using Dynamic client
        const client = getDynamicClient();
        const authUser = client?.auth?.authenticatedUser;

        if (authUser) {
          console.log('User authenticated via Dynamic client, starting transition to MainTabs');
          setDestinationScreen('MainTabs');

          // Start data prefetching for authenticated user
          if (walletAddress) {
            setTimeout(() => {
              console.log('🚀 Starting data prefetch for authenticated user');
              dataPrefetchService.startPrefetch(walletAddress).catch(error => {
                console.error('Data prefetch failed:', error);
              });
            }, 2000); // 2 second delay
          }

          setTimeout(() => {
            startTransitionToMainTabs();
          }, 800); // Consistent with above - slowed down
          setIsCheckingAuth(false);
        } else {
          console.log('User not authenticated, navigating to LoginOptions');
          setDestinationScreen('LoginOptions');
          // Moderate delay for better pacing
          setTimeout(() => {
            startTransitionToLogin();
          }, 900); // Increased for more natural timing
          setIsCheckingAuth(false);
        }
      } catch (e) {
        console.log('Dynamic client not initialized yet or error:', e);
        // If there's an error with provider check but we already know we're not logged in
        // via Redux state, go to login
        setDestinationScreen('LoginOptions');
        setTimeout(() => {
          startTransitionToLogin();
        }, 900); // Consistent with other login timing - slowed down
        setIsCheckingAuth(false);
      }
    };

    checkAuthStatus();
  }, [navigation, isLoggedIn]);

  // Animate viewport height based on destination
  const viewportHeight = animatedValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [
      screenHeight,
      screenHeight * 0.7, // For LoginScreen, match LoginScreen's backgroundContainer height (70%)
      screenHeight * 0.6 // For MainTabs, shrink to HomeScreen height
    ],
  });

  // Gradually fade in the gradient effects as animation progresses
  const gradientOpacity = animatedValue.interpolate({
    inputRange: [0, 0.3, 0.5, 1],
    outputRange: [
      0,
      0,
      destinationScreen === 'LoginOptions' ? 1 : 0, // Full opacity for LoginScreen
      destinationScreen === 'MainTabs' ? 1 : 1 // Full opacity for MainTabs
    ],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.fullScreenContainer}>
      <StatusBar style="light" backgroundColor="transparent" translucent={true} />

      {/* Animated viewport that clips the image */}
      <Animated.View style={[
        styles.viewportContainer,
        {
          height: viewportHeight,
          opacity: opacityValue,
        }
      ]}>
        <ImageBackground
          source={PlutoImage2}
          style={styles.backgroundImage}
          imageStyle={styles.backgroundImageStyle}
        >
          {/* Animated Gradient Overlay - matches LoginScreen's AnimatedBackground */}
          <Animated.View style={[styles.gradientContainer, { opacity: gradientOpacity }]}>
            <LinearGradient
              colors={[
                'transparent',
                'transparent',
                'rgba(12, 16, 26, 0.1)',
                'rgba(12, 16, 26, 0.25)',
                'rgba(12, 16, 26, 0.45)',
                'rgba(12, 16, 26, 0.65)',
                'rgba(12, 16, 26, 0.8)',
                'rgba(12, 16, 26, 0.92)',
                COLORS.background,
                COLORS.background
              ]}
              locations={[0, 0.2, 0.35, 0.5, 0.65, 0.75, 0.85, 0.93, 0.97, 1]}
              style={styles.gradientOverlay}
            />
          </Animated.View>
        </ImageBackground>

        {/* Animated Additional bottom fade - matches LoginScreen's AnimatedBackground */}
        <Animated.View style={[styles.bottomFadeContainer, { opacity: gradientOpacity }]}>
          <LinearGradient
            colors={[
              'transparent',
              'rgba(12, 16, 26, 0.3)',
              'rgba(12, 16, 26, 0.7)',
              'rgba(12, 16, 26, 0.9)',
              COLORS.background
            ]}
            locations={[0, 0.3, 0.6, 0.85, 1]}
            style={styles.bottomFade}
          />
        </Animated.View>
      </Animated.View>

      {/* Background color that shows after image animates */}
      <View style={styles.backgroundFill} />
    </View>
  );
}

const styles = StyleSheet.create({
  fullScreenContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  viewportContainer: {
    // Viewport that animates from full screen to HomeScreen size
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    // height is animated
    zIndex: -1,
    overflow: 'hidden', // This clips the image
  },
  backgroundImage: {
    // Exact same as HomeScreen
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '100%',
    zIndex: 0,
  },
  backgroundImageStyle: {
    // Exact same as HomeScreen
    resizeMode: 'cover',
    transform: [{ translateY: '0%' }],
  },
  gradientContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  gradientOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  bottomFadeContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: screenHeight * 0.25,
    zIndex: 2,
  },
  bottomFade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '100%',
  },
  backgroundFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.background,
    zIndex: -2,
  },
});
