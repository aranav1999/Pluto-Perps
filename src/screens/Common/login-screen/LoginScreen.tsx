import React, { useEffect, useRef, useState } from 'react';
import { View, Animated, Text, Alert, Platform, Image, TouchableOpacity } from 'react-native';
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
import { clearAllReduxState } from '@/shared/utils/clearReduxState';

const SERVER_BASE_URL = SERVER_URL || 'http://localhost:3000';

export default function LoginScreen() {
  const navigation = useAppNavigation();
  const dispatch = useDispatch();
  const isLoggedIn = useSelector((state: RootState) => state.auth.isLoggedIn);
  const walletAddress = useSelector((state: RootState) => state.auth.address);
  const { auth: authConfig } = useCustomization();
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isFreshLogin, setIsFreshLogin] = useState(false);
  const analytics = useAnalytics();
  
  // ✅ FIX: Prevent duplicate background operations
  const backgroundOperationsStartedRef = useRef(false);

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

  // ✅ FIX: Reset background operations flag when component unmounts
  useEffect(() => {
    return () => {
      backgroundOperationsStartedRef.current = false;
    };
  }, []);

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

  // Note: Navigation logic moved to useEffect to avoid race conditions

  // Note: Invite code check moved to handleWalletConnected for fresh logins only

  const handleWalletConnected = async (info: { provider: string; address: string }) => {
    console.log('[LoginScreen] Wallet connected:', info);
    console.log('[LoginScreen] Setting isAuthenticating to TRUE');
    setIsAuthenticating(true);
    setIsFreshLogin(true); // Mark this as a fresh login

    // Track wallet connection event
    analytics.trackWalletConnected({
      provider: info.provider as 'privy' | 'mwa',
      wallet_address: info.address,
    });

    try {
      // ✅ STEP 1: Immediate Redux state update for instant UI response
      dispatch(loginSuccess({
        provider: info.provider as 'privy' | 'mwa',
        address: info.address,
        username: info.address.slice(0, 6), // Set initial username immediately
      }));

      // ✅ STEP 2: Wait for state to settle before navigation
      await new Promise(resolve => setTimeout(resolve, 100));

      // ✅ STEP 3: Navigate to IntroScreen with navigation readiness check
      console.log('[LoginScreen] Navigating to IntroScreen for invite code check');
      
      const navigateToIntro = () => {
        const navigationReady = navigation.canGoBack() !== undefined && (navigation as any)?.isReady?.() !== false;
        if (navigationReady) {
          navigation.reset({
            index: 0,
            routes: [{ name: 'IntroScreen' }],
          });
        } else {
          console.warn('[LoginScreen] Navigation not ready, using robust retry mechanism...');
          // Use a more robust retry mechanism
          const retryNavigation = (attempts = 0) => {
            if (attempts > 5) {
              console.error('[LoginScreen] Navigation failed after 5 attempts');
              return;
            }
            
            setTimeout(() => {
              const stillReady = navigation.canGoBack() !== undefined && (navigation as any)?.isReady?.() !== false;
              if (stillReady) {
                navigation.reset({
                  index: 0,
                  routes: [{ name: 'IntroScreen' }],
                });
              } else {
                retryNavigation(attempts + 1);
              }
            }, 100 * (attempts + 1)); // Exponential backoff
          };
          
          retryNavigation();
        }
      };

      navigateToIntro();

      // ✅ STEP 3: Handle background operations with duplicate prevention
      if (!backgroundOperationsStartedRef.current) {
        backgroundOperationsStartedRef.current = true;
        
        setTimeout(async () => {
          try {
            console.log('[LoginScreen] Starting background operations...');
            
            // ✅ DEDUPE: Only create user once per login session
            let userResult: any = null;
            
            try {
              userResult = await createOrGetUser({
                userId: info.address,
                provider: info.provider as 'privy' | 'mwa',
                username: info.address.slice(0, 6),
              });
            } catch (userCreationError) {
              console.warn('[LoginScreen] User creation failed (non-critical):', userCreationError);
            }

          if (userResult && userResult.success && userResult.user) {
            // Update Redux with complete user data
            dispatch(loginSuccess({
              provider: info.provider as 'privy' | 'mwa',
              address: info.address,
              username: userResult.user.username,
              profilePicUrl: userResult.user.profilePicUrl,
              description: userResult.user.description,
            }));

            // Handle referrals for new users
            if (userResult.isNewUser) {
              analytics.trackEvent('user_registered', {
                provider: info.provider,
                wallet_address: info.address,
                username: userResult.user.username,
                registration_method: 'wallet_connection',
              });

              // Process referrals
              try {
                const referralCheck = await referralService.checkPendingReferral(info.address);
                if (referralCheck.found && referralCheck.processed) {
                  analytics.trackEvent('automatic_referral_processed', {
                    referral_code: referralCheck.referralCode,
                    wallet_address: info.address,
                    is_new_user: true,
                  });
                }
              } catch (referralError) {
                console.warn('[LoginScreen] Referral processing failed:', referralError);
              }
            } else {
              analytics.trackEvent('existing_user_login', {
                provider: info.provider,
                wallet_address: info.address,
                login_method: 'wallet_connection',
              });
            }
          }

          // Start data prefetching with additional delay to let UI settle
          setTimeout(() => {
            dataPrefetchService.startPrefetch(info.address).catch(error => {
              console.warn('Data prefetch failed:', error);
            });
          }, 1000); // 1 second delay to let UI fully settle

          } catch (backgroundError) {
            console.warn('[LoginScreen] Background operations failed (non-critical):', backgroundError);
          }
        }, 500); // Longer delay to ensure navigation completes and UI settles
      }

      // Identify user in PostHog (immediate)
      analytics.identifyUser(info.address, {
        provider: info.provider as 'privy' | 'mwa',
        wallet_address: info.address,
        username: info.address.slice(0, 6),
      });

      // Track successful login completion
      analytics.trackEvent('login_completed', {
        provider: info.provider,
        wallet_address: info.address,
        screen: 'LoginScreen',
      });

      // Reset authentication state after navigation starts
      setTimeout(() => {
        console.log('[LoginScreen] Resetting isAuthenticating to FALSE');
        setIsAuthenticating(false);
      }, 100);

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

  // Clear all Redux state (including persisted state)
  const handleClearReduxState = () => {
    Alert.alert(
      'Clear App State',
      'This will completely reset the app state, including all saved data. This action cannot be undone. Are you sure?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: async () => {
            try {
              console.log('[LoginScreen] User confirmed state clear');
              await clearAllReduxState();
              
              // Track the state clear event
              analytics.trackEvent('app_state_cleared', {
                screen: 'LoginScreen',
                timestamp: Date.now(),
              });
              
              Alert.alert(
                'State Cleared',
                'All app state has been cleared. The app will restart.',
                [{ text: 'OK' }]
              );
              
              // Force app restart by reloading
              if (Platform.OS === 'ios') {
                // On iOS, we can't easily restart the app, so just show success
                console.log('[LoginScreen] State cleared on iOS');
              } else {
                // On Android, we can try to restart
                console.log('[LoginScreen] State cleared on Android');
              }
              
            } catch (error) {
              console.error('[LoginScreen] Error clearing state:', error);
              Alert.alert(
                'Error',
                'Failed to clear app state. Please try again.',
                [{ text: 'OK' }]
              );
            }
          },
        },
      ]
    );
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

        {/* Clear State Button - Small and unobtrusive */}
        {/* <TouchableOpacity 
          style={styles.clearStateButton}
          onPress={handleClearReduxState}
          activeOpacity={0.7}
        >
          <Text style={styles.clearStateButtonText}>Clear App State</Text>
        </TouchableOpacity> */}

      </View>
    </View>
  );
}
