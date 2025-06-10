import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, Animated, ImageBackground, Dimensions, BackHandler } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';
import COLORS from '@/assets/colors';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import { getDynamicClient } from '@/modules/wallet-providers/services/walletProviders/dynamic';

const PlutoImage2 = require('@/assets/images/pluto-bag.png');
const { height: screenHeight, width: screenWidth } = Dimensions.get('window');

export default function IntroScreen() {
  const navigation = useAppNavigation();
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const isLoggedIn = useSelector((state: RootState) => state.auth.isLoggedIn);
  
  // Animation values
  const animatedValue = useRef(new Animated.Value(0)).current;
  const opacityValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Start the intro animation
    Animated.sequence([
      // Fade in the image
      Animated.timing(opacityValue, {
        toValue: 1,
        duration: 800,
        useNativeDriver: false, // Use non-native driver for consistency
      }),
      // Wait a bit
      Animated.delay(300),
    ]).start();

    // Prevent back navigation on Android
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      // Return true to prevent default back behavior
      return true;
    });

    return () => backHandler.remove();
  }, []);

  const startTransitionAnimation = () => {
    // Simple linear animation
    Animated.timing(animatedValue, {
      toValue: 1,
      duration: 800,
      useNativeDriver: false, // Use non-native driver for consistency
    }).start(() => {
      // Small delay to ensure animation completes before navigation
      setTimeout(() => {
        navigation.reset({
          index: 0,
          routes: [{ name: 'MainTabs' }],
        });
      }, 100);
    });
  };

  useEffect(() => {
    const checkAuthStatus = async () => {
      setIsCheckingAuth(true);

      // PRIORITIZE Redux state check first - fastest path for logged in users
      if (isLoggedIn) {
        console.log('User logged in according to Redux state, starting transition to MainTabs');
        // Start animation before navigation
        setTimeout(() => {
          startTransitionAnimation();
        }, 1200); // Allow time to see the intro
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
          setTimeout(() => {
            startTransitionAnimation();
          }, 1200);
          setIsCheckingAuth(false);
        } else {
          console.log('User not authenticated, navigating to LoginOptions');
          // Only add a short delay for non-authenticated users to see splash
          setTimeout(() => {
            navigation.reset({
              index: 0,
              routes: [{ name: 'LoginOptions' }],
            });
            setIsCheckingAuth(false);
          }, 1500);
        }
      } catch (e) {
        console.log('Dynamic client not initialized yet or error:', e);
        // If there's an error with provider check but we already know we're not logged in
        // via Redux state, go to login
        setTimeout(() => {
          navigation.reset({
            index: 0,
            routes: [{ name: 'LoginOptions' }],
          });
          setIsCheckingAuth(false);
        }, 1500);
      }
    };

    checkAuthStatus();
  }, [navigation, isLoggedIn]);

  // Animate viewport height from full screen to HomeScreen size
  const viewportHeight = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [screenHeight, screenHeight * 0.6], // Full screen to HomeScreen height
  });

  // Gradually fade in the gradient effects as animation progresses
  const gradientOpacity = animatedValue.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [0, 0, 1], // No gradients initially, then gradually fade in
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
          {/* Animated Gradient Overlay - starts invisible, becomes visible as animation progresses */}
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
        
        {/* Animated Additional bottom fade - starts invisible, becomes visible as animation progresses */}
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
