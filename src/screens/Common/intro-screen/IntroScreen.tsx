import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, Animated, ImageBackground, Dimensions, BackHandler } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';
import COLORS from '@/assets/colors';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import { getDynamicClient } from '@/modules/wallet-providers/services/walletProviders/dynamic';
import { SERVER_URL } from '@env';

const PlutoImage2 = require('@/assets/images/pluto-bag.png');
const { height: screenHeight, width: screenWidth } = Dimensions.get('window');

export default function IntroScreen() {
  const navigation = useAppNavigation();
  const [destinationScreen, setDestinationScreen] = useState<'MainTabs' | 'InviteCodeScreen' | 'LoginOptions' | null>(null);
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
      console.log('[IntroScreen] Starting auth check...', { isLoggedIn, walletAddress });

      // Determine authentication status first
      let isAuthenticated = isLoggedIn && !!walletAddress;
      if (!isAuthenticated) {
        try {
          const client = getDynamicClient();
          const authUser = client?.auth?.authenticatedUser;
          if (authUser) {
            isAuthenticated = true;
          }
        } catch (e) {
          console.log('Dynamic client not ready, assuming not authenticated:', e);
          isAuthenticated = false;
        }
      }

      let finalDestination: 'MainTabs' | 'InviteCodeScreen' | 'LoginOptions' = 'LoginOptions';

      if (isAuthenticated && walletAddress) {
        // Check invite code status for authenticated users
        try {
          console.log('[IntroScreen] Checking invite code status for authenticated user...');
          const SERVER_BASE_URL = SERVER_URL || 'http://localhost:8080';
          const response = await fetch(`${SERVER_BASE_URL}/api/invite/check-usage?walletAddress=${encodeURIComponent(walletAddress)}`, {
            method: 'GET',
            headers: {
              'Content-Type': 'application/json',
            },
          });
          
          const data = await response.json();
          console.log('[IntroScreen] Invite code check response:', data);
          
          if (data.success && data.data.hasUsedInviteCode) {
            console.log('[IntroScreen] User has used invite code, going to MainTabs');
            finalDestination = 'MainTabs';
          } else {
            console.log('[IntroScreen] User needs invite code, going to InviteCodeScreen');
            finalDestination = 'InviteCodeScreen';
          }
        } catch (error) {
          console.error('[IntroScreen] Error checking invite code:', error);
          // If error, default to invite screen to be safe
          finalDestination = 'InviteCodeScreen';
        }
      }
      
      setDestinationScreen(finalDestination);
      
      // Allow intro fade animation to complete
      await new Promise(resolve => setTimeout(resolve, 800));

      // Now, start the smooth screen transition
      if (finalDestination === 'MainTabs') {
        console.log('[IntroScreen] Transitioning to MainTabs');
        startTransitionToMainTabs();
      } else if (finalDestination === 'InviteCodeScreen') {
        console.log('[IntroScreen] Transitioning to InviteCodeScreen');
        // Use smooth transition to InviteCodeScreen
        Animated.timing(animatedValue, {
          toValue: 0.5,
          duration: 500,
          useNativeDriver: false,
        }).start(() => {
          setTimeout(() => {
            navigation.reset({
              index: 0,
              routes: [{ name: 'InviteCodeScreen' }],
            });
          }, 100);
        });
      } else {
        console.log('[IntroScreen] Transitioning to LoginOptions');
        startTransitionToLogin();
      }
    };

    checkAuthStatus();
  }, [navigation, isLoggedIn, walletAddress]);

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
      destinationScreen === 'LoginOptions' || destinationScreen === 'InviteCodeScreen' ? 1 : 0, // Full opacity for LoginScreen/InviteScreen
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
              locations={[0, 0.5, 0.65, 0.78, 0.88, 0.94, 0.97, 0.99, 0.995, 1]}
              style={styles.gradientOverlay}
            />
          </Animated.View>
        </ImageBackground>

        {/* Animated Additional bottom fade - matches LoginScreen's AnimatedBackground */}
        <Animated.View style={[styles.bottomFadeContainer, { opacity: gradientOpacity }]}>
          <LinearGradient
            colors={[
              'transparent',
              'rgba(12, 16, 26, 0.1)',
              'rgba(12, 16, 26, 0.3)',
              'rgba(12, 16, 26, 0.6)',
              COLORS.background
            ]}
            locations={[0, 0.6, 0.8, 0.95, 1]}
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
    height: screenHeight * 0.07,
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
