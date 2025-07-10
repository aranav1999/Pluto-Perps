import React, { useEffect, useRef, useState } from 'react';
import { View, Animated, Text, Alert, Platform, Image } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import * as Application from 'expo-application';
import * as Linking from 'expo-linking';
import styles from '@/screens/Common/login-screen/LoginScreen.styles';
import { useDispatch, useSelector } from 'react-redux';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';
import EmbeddedWalletAuth from '@/modules/wallet-providers/components/wallet/EmbeddedWallet';
import { loginSuccess } from '@/shared/state/auth/reducer';
import { RootState } from '@/shared/state/store';
import { useCustomization } from '@/shared/config/CustomizationProvider';
import axios from 'axios';
import { SERVER_URL } from '@env';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import AnimatedBackground from './AnimatedBackground';
import { useAnalytics } from '@/shared/services/analyticsService';
import { createOrGetUser } from '@/shared/services/userService';
import referralService from '@/modules/referral/services/referralService';
import { dataPrefetchService } from '@/shared/services/dataPrefetchService';

const SERVER_BASE_URL = SERVER_URL || 'http://localhost:3000';

export default function LoginScreen() {
  const navigation = useAppNavigation();
  const dispatch = useDispatch();
  const isLoggedIn = useSelector((state: RootState) => state.auth.isLoggedIn);
  const { auth: authConfig } = useCustomization();
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const analytics = useAnalytics();

  // Animation values
  const textFadeIn = useRef(new Animated.Value(0)).current;

  // State for app info that needs to be loaded asynchronously
  const [appInfo, setAppInfo] = useState({
    bundleId: 'Loading...',
    urlScheme: 'Loading...'
  });

  // Initialize animations and track screen view
  useEffect(() => {
    // Track login screen view
    analytics.trackScreenView('LoginScreen', {
      user_wallet: undefined, // No wallet on login screen
    });

    // Text fade in animation
    Animated.timing(textFadeIn, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
  }, [analytics]);

  // Load app info on component mount
  useEffect(() => {
    const loadAppInfo = async () => {
      try {
        // Platform-specific bundle ID detection
        let detectedBundleId = 'com.sendai.solanaappkit'; // Default fallback

        if (Platform.OS === 'ios') {
          detectedBundleId = Application.applicationId ||
            Constants.expoConfig?.ios?.bundleIdentifier ||
            'com.sendai.solanaappkit';
        } else {
          detectedBundleId = Application.applicationId ||
            Constants.expoConfig?.android?.package ||
            'com.sendai.solanaappkit';
        }

        // Detect URL scheme from native config
        // This is initialized at app startup in App.tsx
        // Just get a URL and extract the scheme part
        let detectedScheme = 'solanaappkit'; // Default fallback
        try {
          const url = Linking.createURL('/');
          const parts = url.split('://');
          if (parts.length > 0 && parts[0] !== 'null' && parts[0] !== 'undefined') {
            detectedScheme = parts[0];
          }
        } catch (error) {
          console.warn('Error detecting URL scheme:', error);
        }

        // Update state with detected values
        setAppInfo({
          bundleId: detectedBundleId,
          urlScheme: detectedScheme
        });

        console.log('App info loaded:', {
          bundleId: detectedBundleId,
          urlScheme: detectedScheme
        });

      } catch (error) {
        console.error('Error loading app info:', error);
        // Set defaults if detection fails
        setAppInfo({
          bundleId: 'com.sendai.solanaappkit',
          urlScheme: 'solanaappkit'
        });
      }
    };

    loadAppInfo();
  }, []);

  // Immediately check if we're already logged in before any animations
  // or component mounting logic happens
  if (isLoggedIn) {
    console.log('[LoginScreen] User is already logged in, navigating to MainTabs immediately');
    // Use setTimeout to ensure this happens after initial render
    setTimeout(() => {
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs' }],
      });
    }, 0);
  }

  useEffect(() => {
    // If already logged in, navigate to MainTabs immediately
    if (isLoggedIn) {
      console.log('[LoginScreen] User already logged in, navigating to MainTabs');
      // Use navigation.reset to avoid having LoginScreen in the navigation stack
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs' }],
      });
    }
  }, [isLoggedIn, navigation]);

  const handleWalletConnected = async (info: { provider: string; address: string }) => {
    console.log('[LoginScreen] Wallet connected:', info);
    console.log('[LoginScreen] Setting isAuthenticating to TRUE');
    setIsAuthenticating(true);

    // Track wallet connection event
    analytics.trackWalletConnected({
      provider: info.provider as 'privy' | 'mwa',
      wallet_address: info.address,
    });

    try {
      // Use centralized user service to create or get user
      const userResult = await createOrGetUser({
        userId: info.address,
        provider: info.provider as 'privy' | 'mwa',
        username: info.address.slice(0, 6), // Initially set to wallet address
      });

      if (userResult.success && userResult.user) {
        console.log('User creation/retrieval successful:', {
          isNewUser: userResult.isNewUser,
          username: userResult.user.username
        });

        // Track user registration or login based on isNewUser flag
        if (userResult.isNewUser) {
          analytics.trackEvent('user_registered', {
            provider: info.provider,
            wallet_address: info.address,
            username: userResult.user.username,
            registration_method: 'wallet_connection',
          });

          // Check for pending referrals ONLY for new users (after successful user creation)
          try {
            console.log('[LoginScreen] New user detected - checking for pending referrals for user:', info.address);
            const referralCheck = await referralService.checkPendingReferral(info.address);

            if (referralCheck.found && referralCheck.processed) {
              console.log('[LoginScreen] Automatic referral processed successfully:', referralCheck.referralCode);

              // Track successful automatic referral
              analytics.trackEvent('automatic_referral_processed', {
                referral_code: referralCheck.referralCode,
                wallet_address: info.address,
                is_new_user: true,
              });
            } else if (referralCheck.found) {
              console.log('[LoginScreen] Referral found but not processed:', referralCheck.message);
            } else {
              console.log('[LoginScreen] No pending referral found for this device');
            }
          } catch (error) {
            console.error('[LoginScreen] Error checking pending referrals:', error);
            // Don't block login if referral check fails
          }
        } else {
          analytics.trackEvent('existing_user_login', {
            provider: info.provider,
            wallet_address: info.address,
            login_method: 'wallet_connection',
          });
          console.log('[LoginScreen] Existing user - skipping referral check');
        }
      } else {
        console.warn('User creation/retrieval failed, but continuing with login:', userResult.error);

        // Track as existing user login since we couldn't create/verify
        analytics.trackEvent('existing_user_login', {
          provider: info.provider,
          wallet_address: info.address,
          login_method: 'wallet_connection',
        });
        console.log('[LoginScreen] User creation failed - skipping referral check');
      }

      // Identify user in PostHog
      analytics.identifyUser(info.address, {
        provider: info.provider as 'privy' | 'mwa',
        wallet_address: info.address,
        username: info.address.slice(0, 6),
      });

      // Proceed with login regardless of whether user creation succeeded
      // This way, existing users can still log in
      dispatch(
        loginSuccess({
          provider: info.provider as 'privy' | 'mwa',
          address: info.address,
        }),
      );

      // Start data prefetching for the logged-in user with delay
      setTimeout(() => {
        console.log('🚀 Starting data prefetch after login');
        dataPrefetchService.startPrefetch(info.address).catch(error => {
          console.error('Data prefetch failed after login:', error);
        });
      }, 1500); // 1.5 second delay to let login process complete

      // Track successful login completion
      analytics.trackEvent('login_completed', {
        provider: info.provider,
        wallet_address: info.address,
        screen: 'LoginScreen',
      });

      // Small delay to ensure smooth navigation transition
      setTimeout(() => {
        console.log('[LoginScreen] Login successful, resetting isAuthenticating to FALSE');
        setIsAuthenticating(false);
      }, 300);
    } catch (error) {
      console.error('Error handling wallet connection:', error);

      // Track login completion error
      analytics.trackError('login_completion_error', error instanceof Error ? error.message : String(error), undefined, {
        provider: info.provider,
        wallet_address: info.address,
        screen: 'LoginScreen',
      });

      Alert.alert(
        'Connection Error',
        'Successfully connected to wallet but encountered an error proceeding to the app.',
      );
      console.log('[LoginScreen] Setting isAuthenticating to FALSE - error occurred');
      setIsAuthenticating(false);
    }
  };

  // Set authentication state to true when auth process starts
  const handleAuthStart = () => {
    console.log('[LoginScreen] Authentication process starting, setting isAuthenticating to TRUE');
    setIsAuthenticating(true);

    // Track authentication start
    analytics.trackEvent('auth_process_started', {
      screen: 'LoginScreen',
      provider: authConfig.provider,
    });
  };

  // Reset authentication state if user cancels or if an error occurs
  const handleAuthError = () => {
    console.log('[LoginScreen] Auth error/cancelled, resetting isAuthenticating to FALSE');
    setIsAuthenticating(false);

    // Track authentication error/cancellation
    analytics.trackEvent('auth_process_error', {
      screen: 'LoginScreen',
      provider: authConfig.provider,
    });
  };

  const renderAuthComponent = () => {
    switch (authConfig.provider) {
      case 'privy':
      default:
        return (
          <EmbeddedWalletAuth
            onWalletConnected={handleWalletConnected}
            onAuthStart={handleAuthStart}
            onAuthError={handleAuthError}
            isAuthenticating={isAuthenticating}
          />
        );
    }
  };

  return (
    <View style={styles.fullScreenContainer}>
      <StatusBar
        style="light"
        backgroundColor="transparent"
        translucent={true}
      />
      <View style={styles.container}>
        <AnimatedBackground />

        {renderAuthComponent()}

        {/* Protected by Privy section */}
        <Animated.View style={[styles.protectedByContainer, { opacity: textFadeIn }]}>
          <Text style={styles.protectedByText}>Protected by</Text>
          <Image
            source={require('@/assets/images/privy-logo-dark.png')}
            style={styles.privyLogo}
            resizeMode="contain"
          />
        </Animated.View>

        <Text style={styles.agreementText}>
          By continuing you agree to our{'\n'}
          <Text style={styles.linkText}>Terms & Conditions</Text>
          {' '}and{' '}
          <Text style={styles.linkText}>Privacy Policy</Text>
        </Text>

      </View>
    </View>
  );
}
