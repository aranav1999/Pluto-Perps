import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, Animated, ImageBackground, Dimensions, BackHandler, Alert, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';
import COLORS from '@/assets/colors';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import { SERVER_URL } from '@env';
import { biometricAuthService } from '@/shared/services/biometricAuthService';
import { authenticationOrchestrator } from '@/shared/services/AuthenticationOrchestrator';
import { navigationStateManager } from '@/shared/services/NavigationStateManager';
import { privacyBlurOverlayController } from '@/shared/components/PrivacyBlurOverlay';

const PlutoImage2 = require('@/assets/images/pluto-bag.png');
const { height: screenHeight } = Dimensions.get('window');

export default function IntroScreen() {
  const navigation = useAppNavigation();
  const [destinationScreen, setDestinationScreen] = useState<'MainTabs' | 'InviteCodeScreen' | 'LoginOptions' | null>(null);
  const [biometricAuthCompleted, setBiometricAuthCompleted] = useState(false);
  const [, setShowBiometricPrompt] = useState(false);
  const isLoggedIn = useSelector((state: RootState) => state.auth.isLoggedIn);
  const walletAddress = useSelector((state: RootState) => state.auth.address);

  // ✅ Track component lifecycle for performance debugging
  const componentMountTime = useRef(Date.now()).current;
  console.log('[IntroScreen] 🏁 Component mounted at', componentMountTime);

  // Animation values
  const animatedValue = useRef(new Animated.Value(0)).current;
  const opacityValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // ✅ FIX: Ensure privacy overlay is hidden when IntroScreen mounts (especially after long inactivity restart)
    privacyBlurOverlayController.hide();
    
    // ✅ PERFORMANCE: Must use useNativeDriver: false because opacity is combined with height on same view
    Animated.timing(opacityValue, {
      toValue: 1,
      duration: 600, // Reduced duration for faster feel
      useNativeDriver: false, // Required because height animation is on same view
    }).start();

    // Prevent back navigation on Android
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      // Return true to prevent default back behavior
      return true;
    });

    return () => backHandler.remove();
  }, []);

  const startTransitionToMainTabs = () => {
    console.log('[IntroScreen] Starting MainTabs transition...');
    
    // ✅ FAILSAFE: Ensure navigation happens even if animation fails
    const navigationTimeoutId = setTimeout(() => {
      console.log('[IntroScreen] Animation timeout - forcing navigation to MainTabs');
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs' }],
      });
    }, 900); // 900ms timeout (400ms animation + 500ms buffer)
    
    // ✅ PERFORMANCE: Layout animations need useNativeDriver: false for height changes
    Animated.timing(animatedValue, {
      toValue: 1,
      duration: 400, // Faster transition for better UX
      useNativeDriver: false, // Required for height interpolation
    }).start((finished) => {
      clearTimeout(navigationTimeoutId); // Clear timeout since animation completed
      console.log('[IntroScreen] Animation completed, navigating to MainTabs', { finished });
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs' }],
      });
    });
  };

  const startTransitionToLogin = () => {
    console.log('[IntroScreen] Starting login transition...');
    
    // ✅ FAILSAFE: Ensure navigation happens even if animation fails
    const navigationTimeoutId = setTimeout(() => {
      console.log('[IntroScreen] Animation timeout - forcing navigation to LoginOptions');
      navigation.reset({
        index: 0,
        routes: [{ name: 'LoginOptions' }],
      });
    }, 800); // 800ms timeout (300ms animation + 500ms buffer)
    
    // ✅ PERFORMANCE: Layout animations need useNativeDriver: false for height changes
    Animated.timing(animatedValue, {
      toValue: 0.5,
      duration: 300, // Faster transition for better UX
      useNativeDriver: false, // Required for height interpolation
    }).start((finished) => {
      clearTimeout(navigationTimeoutId); // Clear timeout since animation completed
      console.log('[IntroScreen] Animation completed, navigating to LoginOptions', { finished });
      navigation.reset({
        index: 0,
        routes: [{ name: 'LoginOptions' }],
      });
    });
  };

  const handleBiometricAuth = async (): Promise<boolean> => {
    try {
      // ✅ CHECK: If orchestrator is handling authentication, wait and return
      if (authenticationOrchestrator.isAuthenticationInProgress()) {
        console.log('[IntroScreen] Authentication orchestrator is already handling auth, waiting...');
        // Just wait for authentication to complete, don't trigger another
        return true;
      }

      // ✅ CHECK: If biometric service is already coordinating, wait
      if (biometricAuthService.isCoordinatedAuthenticationInProgress()) {
        console.log('[IntroScreen] Coordinated biometric auth in progress, waiting...');
        return true;
      }

      // ✅ LEGACY: Handle traditional IntroScreen authentication
      const shouldRequire = await biometricAuthService.shouldRequireBiometric();

      if (!shouldRequire) {
        console.log('[IntroScreen] Biometric auth not required');
        return true;
      }

      console.log('[IntroScreen] Biometric auth required, prompting user');
      setShowBiometricPrompt(true);

      const biometricType = await biometricAuthService.getBiometricType();
      const result = await biometricAuthService.authenticate(
        `Use ${biometricType} to unlock Pluto Wallet`,
        'legacy' // Mark as legacy to coordinate with orchestrator
      );

      setShowBiometricPrompt(false);

      if (result.success) {
        console.log('[IntroScreen] Biometric auth successful');
        return true;
      } else {
        console.log('[IntroScreen] Biometric auth failed:', result.error);

        // Show retry alert
        Alert.alert(
          'Authentication Required',
          `${biometricType} authentication is required to access the app.`,
          [
            {
              text: 'Try Again',
              onPress: async () => {
                const retryResult = await handleBiometricAuth();
                setBiometricAuthCompleted(retryResult);
              }
            },
            {
              text: 'Exit App',
              onPress: () => {
                if (Platform.OS === 'android') {
                  BackHandler.exitApp();
                } else {
                  // iOS does not support programmatic exit. Keep app locked and instruct user to close it.
                  Alert.alert(
                    'Close App',
                    'Please close the app from the App Switcher to exit. Your data remains protected.',
                    [{ text: 'OK', style: 'default' }]
                  );
                }
              },
              style: 'destructive'
            }
          ]
        );

        return false;
      }
    } catch (error) {
      console.error('[IntroScreen] Biometric auth error:', error);
      setShowBiometricPrompt(false);
      return true; // Allow access if there's an error with biometric setup
    }
  };

  useEffect(() => {
    let isMounted = true; // Track if component is still mounted
    
    const checkAuthStatus = async () => {
      const authCheckStart = Date.now();
      console.log('[IntroScreen] 🚀 Starting auth check at', authCheckStart, {
        isLoggedIn, 
        walletAddress: walletAddress?.substring(0, 8) + '...',
        authOrchestratorInProgress: authenticationOrchestrator.isAuthenticationInProgress(),
        biometricServiceInProgress: biometricAuthService.isCoordinatedAuthenticationInProgress(),
        faceIDInProgress: navigationStateManager.isFaceIDAuthInProgress()
      });

      // Early exit if component unmounted
      if (!isMounted) {
        console.log('[IntroScreen] Component unmounted, aborting auth check');
        return;
      }

      // Determine authentication status quickly
      const isAuthenticated = isLoggedIn && !!walletAddress;
      let finalDestination: 'MainTabs' | 'InviteCodeScreen' | 'LoginOptions' = 'LoginOptions';

      if (isAuthenticated && walletAddress) {
        // ✅ SUPER FAST PATH: Check cache FIRST and bypass everything if we have cached data
        try {
          const inviteCacheKey = `invite_code_used_${walletAddress}`;
          const biometricCacheKey = `biometric_required_${walletAddress}`;
          const biometricCacheTimeKey = `biometric_required_time_${walletAddress}`;
          
          console.log('[IntroScreen] Checking cache before any other operations...');
          const cacheCheckStart = Date.now();
          const [cachedInviteStatus, cachedBiometric, cachedBiometricTime] = await Promise.all([
            AsyncStorage.getItem(inviteCacheKey),
            AsyncStorage.getItem(biometricCacheKey),
            AsyncStorage.getItem(biometricCacheTimeKey)
          ]);
          const cacheCheckEnd = Date.now();
          
          console.log('[IntroScreen] 📊 Cache check timing:', {
            duration: cacheCheckEnd - cacheCheckStart + 'ms',
            inviteStatus: cachedInviteStatus,
            biometricCached: !!cachedBiometric,
            biometricTimeCached: !!cachedBiometricTime
          });
          
          // Check if invite code cache indicates user has already used invite code
          if (cachedInviteStatus === 'true') {
            // Also check if biometric is cached and not required
            let biometricRequired = null; // Default to null, not false
            
            if (cachedBiometric && cachedBiometricTime) {
              const now = Date.now();
              const cacheAge = now - parseInt(cachedBiometricTime);
              const cacheValidDuration = 24 * 60 * 60 * 1000; // 24 hours
              
              if (cacheAge < cacheValidDuration) {
                biometricRequired = cachedBiometric === 'true';
                console.log('[IntroScreen] SUPER FAST: Using cached biometric setting:', biometricRequired);
              }
            }
            
            // If no valid cache, check biometric service directly
            if (biometricRequired === null) {
              try {
                biometricRequired = await biometricAuthService.shouldRequireBiometric();
                console.log('[IntroScreen] SUPER FAST: Cache miss, checked biometric service:', biometricRequired);
                
                // Cache the fresh result for next time
                if (walletAddress) {
                  const now = Date.now();
                  await AsyncStorage.setItem(`biometric_required_${walletAddress}`, biometricRequired.toString());
                  await AsyncStorage.setItem(`biometric_required_time_${walletAddress}`, now.toString());
                }
              } catch (biometricError) {
                console.log('[IntroScreen] SUPER FAST: Biometric check failed, defaulting to false:', biometricError);
                biometricRequired = false;
              }
            }
            
            // If biometric is not required OR already completed, navigate with optimal timing
            if (!biometricRequired || biometricAuthCompleted) {
              const superFastTime = Date.now() - authCheckStart;
              console.log('[IntroScreen] 🚀 SUPER FAST PATH: All cached data available, navigating to MainTabs with optimal timing!');
              console.log('[IntroScreen] ⚡ SUPER FAST TIMING:', superFastTime + 'ms cache check');
              setDestinationScreen('MainTabs');
              // ✅ OPTIMAL DELAY: Allow animation visibility + HomeScreen data preparation time
              setTimeout(() => {
                if (isMounted) {
                  const totalTime = Date.now() - componentMountTime;
                  console.log('[IntroScreen] 🎯 SUPER FAST PATH: Navigation triggered after', Date.now() - authCheckStart + 'ms (auth) +', totalTime + 'ms (total from mount)');
                  startTransitionToMainTabs();
                }
              }, 1000); // Optimal delay: animation visibility (400ms) + data prep time (200ms)
              return;
            } else {
              console.log('[IntroScreen] Fast path: Cached invite but biometric required, handling biometric auth...');
              // Handle biometric auth quickly and then navigate
              try {
                const authSuccess = await handleBiometricAuth();
                setBiometricAuthCompleted(authSuccess);
                
                if (authSuccess) {
                  console.log('[IntroScreen] Biometric auth successful, navigating to MainTabs');
                  setDestinationScreen('MainTabs');
                  setTimeout(() => {
                    if (isMounted) {
                      startTransitionToMainTabs();
                    }
                  }, 10);
                  return;
                } else {
                  console.log('[IntroScreen] Biometric auth failed, staying on intro screen');
                  return;
                }
              } catch (error) {
                console.log('[IntroScreen] Biometric auth error, falling back to normal flow:', error);
                // Fall through to normal flow
              }
            }
          }
          
          console.log('[IntroScreen] No complete cache hit, proceeding with normal flow');
        } catch (cacheError) {
          console.log('[IntroScreen] Cache check error, proceeding with normal flow:', cacheError);
        }
        // ✅ NEW: Check if Face ID authentication is required (with caching)
        let shouldRequireBiometric;
        try {
          const biometricCacheKey = `biometric_required_${walletAddress}`;
          const biometricCacheTimeKey = `biometric_required_time_${walletAddress}`;
          
          // Check cache first (valid for 24 hours)
          const cachedBiometric = await AsyncStorage.getItem(biometricCacheKey);
          const cachedTime = await AsyncStorage.getItem(biometricCacheTimeKey);
          const now = Date.now();
          const cacheAge = cachedTime ? now - parseInt(cachedTime) : Infinity;
          const cacheValidDuration = 24 * 60 * 60 * 1000; // 24 hours
          
          if (cachedBiometric && cacheAge < cacheValidDuration) {
            shouldRequireBiometric = cachedBiometric === 'true';
            console.log('[IntroScreen] Using cached biometric setting:', shouldRequireBiometric);
          } else {
            shouldRequireBiometric = await biometricAuthService.shouldRequireBiometric();
            console.log('[IntroScreen] Fresh biometric check:', shouldRequireBiometric);
            
            // Cache the result
            await AsyncStorage.setItem(biometricCacheKey, shouldRequireBiometric.toString());
            await AsyncStorage.setItem(biometricCacheTimeKey, now.toString());
          }
        } catch (biometricCacheError) {
          console.log('[IntroScreen] Biometric cache error, using fresh check:', biometricCacheError);
          shouldRequireBiometric = await biometricAuthService.shouldRequireBiometric();
        }
        
        if (shouldRequireBiometric && !biometricAuthCompleted) {
          console.log('[IntroScreen] Face ID authentication required, prompting user');
          const authSuccess = await handleBiometricAuth();
          setBiometricAuthCompleted(authSuccess);
          
          if (!authSuccess) {
            console.log('[IntroScreen] Face ID authentication failed, staying on intro screen');
            return; // Stay on intro screen until authentication succeeds
          }
        } else {
          // Either biometric not required or already completed
          setBiometricAuthCompleted(true);
        }
        // ✅ PERFORMANCE: Smart invite code check with caching + fast-path + background validation
        const checkInviteCodeStatus = async () => {
          try {
            console.log('[IntroScreen] Starting smart invite code check...');
            
            // ✅ CACHE CHECK: Skip API entirely if user has already used invite code
            const cacheKey = `invite_code_used_${walletAddress}`;
            
            try {
              const cachedStatus = await AsyncStorage.getItem(cacheKey);
              if (cachedStatus === 'true') {
                console.log('[IntroScreen] Cache hit: User has already used invite code, going directly to MainTabs');
                return 'MainTabs';
              }
              console.log('[IntroScreen] Cache miss or invite code not used, proceeding with API check');
            } catch (cacheError) {
              console.log('[IntroScreen] Cache read error, proceeding with API check:', cacheError);
            }
            
            const SERVER_BASE_URL = SERVER_URL || 'http://localhost:8080';
            
            // ✅ FAST PATH: Try a very quick request first (800ms timeout)
            const quickCheck = async () => {
              const controller = new AbortController();
              const timeoutId = setTimeout(() => controller.abort(), 800);
              
              try {
                const response = await fetch(`${SERVER_BASE_URL}/api/invite/check-usage?walletAddress=${encodeURIComponent(walletAddress)}`, {
                  method: 'GET',
                  headers: {
                    'Content-Type': 'application/json',
                  },
                  signal: controller.signal
                });
                clearTimeout(timeoutId);
                
                if (response.ok) {
                  const data = await response.json();
                  return data;
                }
                throw new Error(`HTTP ${response.status}`);
              } catch (error) {
                clearTimeout(timeoutId);
                throw error;
              }
            };

            // ✅ ROBUST FALLBACK: Proper retry mechanism with full timeouts
            const robustCheck = async () => {
              const fetchWithTimeout = async (url: string, options: any, timeout = 5000) => {
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), timeout);
                
                try {
                  const response = await fetch(url, {
                    ...options,
                    signal: controller.signal
                  });
                  clearTimeout(timeoutId);
                  return response;
                } catch (error) {
                  clearTimeout(timeoutId);
                  throw error;
                }
              };
              
              let response;
              let retryCount = 0;
              const maxRetries = 2; // Restored full retry count
              
              while (retryCount <= maxRetries) {
                try {
                  response = await fetchWithTimeout(`${SERVER_BASE_URL}/api/invite/check-usage?walletAddress=${encodeURIComponent(walletAddress)}`, {
                    method: 'GET',
                    headers: {
                      'Content-Type': 'application/json',
                    },
                  }, 5000); // Full 5s timeout
                  break;
                } catch (error) {
                  console.log(`[IntroScreen] Robust check attempt ${retryCount + 1} failed:`, error);
                  retryCount++;
                  if (retryCount > maxRetries) throw error;
                  // Exponential backoff restored
                  await new Promise(resolve => setTimeout(resolve, Math.pow(2, retryCount) * 500));
                }
              }

              if (!response || !response.ok) {
                throw new Error(`HTTP ${response?.status}: ${response?.statusText}`);
              }

              return await response.json();
            };

            // ✅ TRY FAST PATH FIRST
            try {
              console.log('[IntroScreen] Attempting fast path (800ms)...');
              const data = await quickCheck();
              console.log('[IntroScreen] Fast path successful:', data);
              
              if (data.success && data.data.hasUsedInviteCode) {
                console.log('[IntroScreen] Fast path: User has used invite code, going to MainTabs');
                // ✅ CACHE SUCCESS: Store invite code usage to avoid future API calls
                try {
                  await AsyncStorage.setItem(cacheKey, 'true');
                  console.log('[IntroScreen] Cached invite code usage for future app starts');
                } catch (cacheError) {
                  console.log('[IntroScreen] Failed to cache invite code status (non-critical):', cacheError);
                }
                return 'MainTabs';
              } else {
                console.log('[IntroScreen] Fast path: User needs invite code, going to InviteCodeScreen');
                return 'InviteCodeScreen';
              }
            } catch (fastError: any) {
              console.log('[IntroScreen] Fast path failed, falling back to robust check:', fastError.message);
              
              // ✅ FALLBACK TO ROBUST CHECK
              try {
                const data = await robustCheck();
                console.log('[IntroScreen] Robust check successful:', data);
                
                if (data.success && data.data.hasUsedInviteCode) {
                  console.log('[IntroScreen] Robust check: User has used invite code, going to MainTabs');
                  // ✅ CACHE SUCCESS: Store invite code usage to avoid future API calls
                  try {
                    await AsyncStorage.setItem(cacheKey, 'true');
                    console.log('[IntroScreen] Cached invite code usage for future app starts');
                  } catch (cacheError) {
                    console.log('[IntroScreen] Failed to cache invite code status (non-critical):', cacheError);
                  }
                  return 'MainTabs';
                } else {
                  console.log('[IntroScreen] Robust check: User needs invite code, going to InviteCodeScreen');
                  return 'InviteCodeScreen';
                }
              } catch (robustError) {
                console.error('[IntroScreen] Both fast and robust checks failed:', robustError);
                throw robustError;
              }
            }
          } catch (error) {
            console.error('[IntroScreen] All invite code checks failed:', error);
            // Default to MainTabs for logged in users to prevent getting stuck
            console.log('[IntroScreen] Defaulting to MainTabs for logged in user after all failures');
            return 'MainTabs';
          }
        };

        // ✅ PERFORMANCE: Run heavy operations after interactions complete
        const { InteractionManager } = require('react-native');
        InteractionManager.runAfterInteractions(async () => {
            // Early exit if component unmounted
            if (!isMounted) return;
            
            // Add additional safety check for authentication state conflicts
            if (authenticationOrchestrator.isAuthenticationInProgress() || 
                biometricAuthService.isCoordinatedAuthenticationInProgress() ||
                navigationStateManager.isFaceIDAuthInProgress()) {
              console.log('[IntroScreen] Authentication in progress by another service, waiting...');
              // Wait a bit and recheck - OPTIMIZED delay
              setTimeout(() => {
                if (isMounted && !authenticationOrchestrator.isAuthenticationInProgress() && 
                    !biometricAuthService.isCoordinatedAuthenticationInProgress() &&
                    !navigationStateManager.isFaceIDAuthInProgress()) {
                  console.log('[IntroScreen] Authentication cleared, proceeding to MainTabs');
                  startTransitionToMainTabs();
                }
              }, 750); // Balanced delay for authentication state clearing
              return;
            }
            
            finalDestination = await checkInviteCodeStatus();
            
            // Early exit if component unmounted after async operation
            if (!isMounted) return;
            
            // Double-check authentication state hasn't changed during network request
            if (authenticationOrchestrator.isAuthenticationInProgress() || 
                biometricAuthService.isCoordinatedAuthenticationInProgress() ||
                navigationStateManager.isFaceIDAuthInProgress()) {
              console.log('[IntroScreen] Authentication started during network check, aborting navigation');
              return;
            }
            
            setDestinationScreen(finalDestination);
            
            // Start transition after data is ready - OPTIMIZED delay
            setTimeout(() => {
              // Early exit if component unmounted
              if (!isMounted) return;
              
              // Final authentication state check before navigation
              if (authenticationOrchestrator.isAuthenticationInProgress() || 
                  biometricAuthService.isCoordinatedAuthenticationInProgress() ||
                  navigationStateManager.isFaceIDAuthInProgress()) {
                console.log('[IntroScreen] Authentication in progress, skipping navigation');
                return;
              }
              
              if (finalDestination === 'MainTabs') {
                const normalFlowTime = Date.now() - authCheckStart;
                const totalTime = Date.now() - componentMountTime;
                console.log('[IntroScreen] 📊 NORMAL FLOW TIMING:', normalFlowTime + 'ms (auth) +', totalTime + 'ms (total from mount)');
                startTransitionToMainTabs();
              } else if (finalDestination === 'InviteCodeScreen') {
                console.log('[IntroScreen] Starting InviteCodeScreen transition...');
                
                // ✅ FAILSAFE: Ensure navigation happens even if animation fails
                const navigationTimeoutId = setTimeout(() => {
                  console.log('[IntroScreen] Animation timeout - forcing navigation to InviteCodeScreen');
                  if (!navigationStateManager.isFaceIDAuthInProgress()) {
                    navigation.reset({
                      index: 0,
                      routes: [{ name: 'InviteCodeScreen' }],
                    });
                  }
                }, 800); // 800ms timeout (300ms animation + 500ms buffer)
                
                // Simplified transition
                Animated.timing(animatedValue, {
                  toValue: 0.5,
                  duration: 300,
                  useNativeDriver: false, // Required for height interpolation
                }).start((finished) => {
                  clearTimeout(navigationTimeoutId); // Clear timeout since animation completed
                  console.log('[IntroScreen] Animation completed, navigating to InviteCodeScreen', { finished });
                  if (!navigationStateManager.isFaceIDAuthInProgress()) {
                    navigation.reset({
                      index: 0,
                      routes: [{ name: 'InviteCodeScreen' }],
                    });
                  }
                });
              }
            }, 75); // Optimized delay for smooth navigation
          });
        
        // Return early for authenticated users to show UI immediately
        return;
      }

      setDestinationScreen(finalDestination);

      // ✅ PERFORMANCE: Reduced delay for faster perceived performance
      await new Promise(resolve => setTimeout(resolve, 300)); // Balanced delay for non-auth users

      // ✅ PERFORMANCE: Defer auth orchestrator checks
      const { InteractionManager: InteractionManager2 } = require('react-native');
      InteractionManager2.runAfterInteractions(async () => {
          if (authenticationOrchestrator.isAuthenticationInProgress()) {
            console.log('[IntroScreen] Authentication orchestrator is handling auth, waiting...');
            const authResult = await authenticationOrchestrator.authenticate('app_start');
            if (authResult.success && authResult.navigationRestored) {
              console.log('[IntroScreen] Navigation restored by orchestrator, skipping standard navigation');
              return;
            }
          }

          // Start transition for non-authenticated users
          console.log('[IntroScreen] Transitioning to LoginOptions');
          startTransitionToLogin();
        });
    };

    // ✅ PERFORMANCE: Try immediate auth check first, then defer if needed
    const runAuthCheck = async () => {
      try {
        await checkAuthStatus();
      } catch (error) {
        console.error('[IntroScreen] Auth check error:', error);
        // Fallback to login on error
        setTimeout(() => {
          if (isMounted) {
            startTransitionToLogin();
          }
        }, 100);
      }
    };
    
    // ✅ ULTIMATE FAILSAFE: If auth check gets completely stuck, force navigation to login
    const ultimateFailsafe = setTimeout(() => {
      console.warn('[IntroScreen] ULTIMATE FAILSAFE: Auth check took too long, forcing navigation', {
        isLoggedIn,
        walletAddress,
        authOrchestratorInProgress: authenticationOrchestrator.isAuthenticationInProgress(),
        biometricServiceInProgress: biometricAuthService.isCoordinatedAuthenticationInProgress(),
        faceIDInProgress: navigationStateManager.isFaceIDAuthInProgress(),
        navigationReady: (navigation as any)?.isReady?.() !== false
      });
      try {
        // Only navigate if navigation is ready and no other auth processes are running
        if ((navigation as any)?.isReady?.() !== false && 
            !authenticationOrchestrator.isAuthenticationInProgress() &&
            !biometricAuthService.isCoordinatedAuthenticationInProgress() &&
            !navigationStateManager.isFaceIDAuthInProgress()) {
          // Determine appropriate fallback screen based on auth state
          const fallbackScreen = (isLoggedIn && walletAddress) ? 'MainTabs' : 'LoginOptions';
          console.log('[IntroScreen] FAILSAFE: Navigating to', fallbackScreen);
          navigation.reset({
            index: 0,
            routes: [{ name: fallbackScreen }],
          });
        } else {
          console.log('[IntroScreen] FAILSAFE: Skipping navigation - auth in progress or navigation not ready');
        }
      } catch (error) {
        console.error('[IntroScreen] FAILSAFE: Navigation error:', error);
      }
    }, 8000); // Balanced failsafe timeout for real device conditions
    
    // ✅ OPTIMIZED: Run immediately for cached paths, defer for complex paths
    runAuthCheck().finally(() => {
      clearTimeout(ultimateFailsafe); // Clear failsafe if auth check completes
    });
    
    // Cleanup function to prevent memory leaks and race conditions
    return () => {
      isMounted = false;
      clearTimeout(ultimateFailsafe);
    };
  }, [navigation, isLoggedIn, walletAddress]);

  // Animate viewport height based on destination
  const viewportHeight = animatedValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [
      screenHeight,
      screenHeight * 0.7, // For LoginScreen, match LoginScreen's backgroundContainer height (70%)
      screenHeight * 0.6 // For MainTabs/HomeScreen, match backgroundContainer height (70%)
    ],
  });

  // Gradually fade in the gradient effects as animation progresses
  // Keep gradients always visible to prevent sharp cuts during animation
  const gradientOpacity = animatedValue.interpolate({
    inputRange: [0, 0.1, 0.3, 0.5, 1],
    outputRange: [
      0.3, // Start with some opacity to prevent sharp cuts
      0.5, // Increase quickly
      0.8, // High opacity during transition
      destinationScreen === 'LoginOptions' || destinationScreen === 'InviteCodeScreen' ? 1 : 0.9, // Full opacity for LoginScreen/InviteScreen
      destinationScreen === 'MainTabs' ? 1 : 1 // Full opacity for MainTabs
    ],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.fullScreenContainer}>
      <StatusBar
        style="light"
        backgroundColor="transparent"
        translucent={true}
      />

      {/* Persistent background to prevent flicker during navigation */}
      <View style={styles.persistentBackground}>
        <ImageBackground
          source={PlutoImage2}
          style={styles.persistentBackgroundImage}
          imageStyle={styles.backgroundImageStyle}>
          <View style={styles.persistentBackgroundOverlay} />
        </ImageBackground>
      </View>

      {/* Animated viewport that clips the image */}
      <Animated.View
        style={[
          styles.viewportContainer,
          {
            height: viewportHeight,
            opacity: opacityValue,
          },
        ]}>
        <ImageBackground
          source={PlutoImage2}
          style={styles.backgroundImage}
          imageStyle={styles.backgroundImageStyle}>
          {/* Animated Gradient Overlay - matches LoginScreen's AnimatedBackground */}
          <Animated.View
            style={[styles.gradientContainer, { opacity: gradientOpacity }]}>
            <LinearGradient
              colors={[
                'transparent',
                'transparent',
                'rgba(0, 19, 29, 0.1)',
                'rgba(0, 19, 29, 0.25)',
                'rgba(0, 19, 29, 0.45)',
                'rgba(0, 19, 29, 0.65)',
                'rgba(0, 19, 29, 0.8)',
                'rgba(0, 19, 29, 0.92)',
                COLORS.backgroundHomeScreen,
                COLORS.backgroundHomeScreen,
              ]}
              locations={[0, 0.2, 0.35, 0.5, 0.65, 0.75, 0.85, 0.93, 0.97, 1]}
              style={styles.gradientOverlay}
              pointerEvents="none"
            />
          </Animated.View>
        </ImageBackground>

        {/* Animated Additional bottom fade - matches LoginScreen's AnimatedBackground */}
        <Animated.View
          style={[styles.bottomFadeContainer, { opacity: gradientOpacity }]}>
          <LinearGradient
            colors={[
              'transparent',
              'rgba(0, 19, 29, 0.3)',
              'rgba(0, 19, 29, 0.7)',
              'rgba(0, 19, 29, 0.9)',
              COLORS.backgroundHomeScreen,
            ]}
            locations={[0, 0.3, 0.6, 0.85, 1]}
            style={styles.bottomFade}
          />
        </Animated.View>
      </Animated.View>

      {/* Removed custom biometric overlay to avoid any visible borders behind the system Face ID sheet */}

      {/* Background color that shows after image animates */}
      <View style={styles.backgroundFill} />
    </View>
  );
}

const styles = StyleSheet.create({
  fullScreenContainer: {
    flex: 1,
    backgroundColor: COLORS.backgroundHomeScreen,
  },
  persistentBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: -2,
  },
  persistentBackgroundImage: {
    flex: 1,
  },
  persistentBackgroundOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.backgroundHomeScreen,
    opacity: 0.95,
  },
  viewportContainer: {
    // Viewport that animates from full screen to HomeScreen size
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    // height is animated
    zIndex: 0,
    overflow: 'hidden', // This clips the image
  },
  backgroundImage: {
    // Exact same as HomeScreen
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '100%',
    zIndex: 1,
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
    backgroundColor: COLORS.backgroundHomeScreen,
    zIndex: -1,
  },
  biometricOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    // backgroundColor: 'rgba(12, 16, 26, 0.95)',
    // justifyContent: 'center',
    // alignItems: 'center',
    zIndex: 10,
  },
  biometricPromptContainer: {
    // backgroundColor: 'rgba(255, 255, 255, 0.05)',
    padding: 40,
    borderRadius: 24,
    alignItems: 'center',
    marginHorizontal: 40,
    borderWidth: 1,
    // borderColor: 'rgba(255, 255, 255, 0.1)',
    shadowColor: COLORS.brandPrimary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 20,
  },
  biometricIconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(60, 193, 225, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(60, 193, 225, 0.3)',
  },
  biometricPromptText: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.white,
    textAlign: 'center',
    marginBottom: 12,
    letterSpacing: 0.5,
  },
  biometricSubText: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    lineHeight: 22,
  },
});
