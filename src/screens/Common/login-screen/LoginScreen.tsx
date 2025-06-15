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
      // First check if user already exists
      try {
        // Try to create the user entry in the database
        const response = await axios.post(`${SERVER_BASE_URL}/api/profile/createUser`, {
          userId: info.address,
          username: info.address.slice(0, 6), // Initially set to wallet address
          handle: '@' + info.address.slice(0, 6),
        });

        console.log('User creation response:', response.data);
        
        // Track user registration (new user)
        analytics.trackEvent('user_registered', {
          provider: info.provider,
          wallet_address: info.address,
          username: info.address.slice(0, 6),
          registration_method: 'wallet_connection',
        });
      } catch (createError: any) {
        // Log error information once, but don't show response details that might include stack traces
        console.log('User creation error (might be already existing):', createError?.response?.status || createError.message);

        // Only show detailed errors in development
        if (process.env.NODE_ENV === 'development') {
          console.log('Create user error details:', {
            status: createError?.response?.status,
            message: createError?.response?.data?.message || createError.message
          });
        }

        // Don't log the full error object to prevent duplicate verbose errors in console
        // Only log critical errors that aren't related to user already existing
        const isNonCriticalError =
          // User already exists (409)
          createError?.response?.status === 409 ||
          // Server error but likely just user exists (500 from server but with specific message)
          (createError?.response?.status === 500 &&
            (createError?.response?.data?.message?.includes('already exists') ||
              createError?.response?.data?.message?.includes('duplicate key')));

        if (isNonCriticalError) {
          // Track existing user login
          analytics.trackEvent('existing_user_login', {
            provider: info.provider,
            wallet_address: info.address,
            login_method: 'wallet_connection',
          });
        } else {
          console.warn('Non-critical error creating user. Login will proceed.');
          // Track user creation error
          analytics.trackError('user_creation_error', createError.message, createError.stack, {
            provider: info.provider,
            wallet_address: info.address,
            error_status: createError?.response?.status,
          });
        }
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
