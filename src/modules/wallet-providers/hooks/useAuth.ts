import {useCallback} from 'react';
import {useDispatch} from 'react-redux';
import {loginSuccess, logoutSuccess} from '@/shared/state/auth/reducer';
import {usePrivyWalletLogic} from '../services/walletProviders/privy';
import {useCustomization} from '@/shared/config/CustomizationProvider';
import {useAppNavigation} from '@/shared/hooks/useAppNavigation';
import {useAppSelector} from '@/shared/hooks/useReduxHooks';
import {VersionedTransaction, PublicKey} from '@solana/web3.js';
import {useLoginWithOAuth} from '@privy-io/expo';
import { StandardWallet, LoginMethod, WalletMonitorParams } from '../types';
import { useAnalytics } from '@/shared/services/analyticsService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { referralService } from '@/modules/referral';
import { createOrGetUser } from '@/shared/services/userService';
import { authenticationOrchestrator } from '@/shared/services/AuthenticationOrchestrator';
import { navigationStateManager } from '@/shared/services/NavigationStateManager';

/**
 * Summarized usage:
 *  1) Read which provider is set from config.
 *  2) If 'privy', we handle via `usePrivyWalletLogic`.
 *  3) If 'mwa', we handle via stored Redux state.
 */
export function useAuth() {
  const {auth: authConfig} = useCustomization();
  const selectedProvider = authConfig.provider;
  const dispatch = useDispatch();
  
  // ✅ ENHANCED: Safely get navigation with fallback to avoid navigation context errors
  let navigation: any = null;
  try {
    navigation = useAppNavigation();
  } catch (navError) {
    console.warn('[useAuth] Navigation context not available, using fallback:', navError);
    // Create a safe navigation fallback that doesn't throw errors
    navigation = {
      reset: () => console.log('[useAuth] Navigation reset called but navigation unavailable'),
      navigate: () => console.log('[useAuth] Navigation navigate called but navigation unavailable')
    };
  }
  
  const authState = useAppSelector(state => state.auth);
  const analytics = useAnalytics();

  // ✅ NEW: Helper function for conditional navigation that respects Face ID authentication
  const navigateAfterLogout = useCallback(async () => {
    try {
      // Check if Face ID authentication is in progress
      if (authenticationOrchestrator.isAuthenticationInProgress() || 
          navigationStateManager.isFaceIDAuthInProgress()) {
        console.log('[useAuth] Face ID auth in progress, skipping navigation reset');
        return;
      }

      // Check if there's a saved navigation state that should be preserved
      if (navigationStateManager.hasSavedState()) {
        console.log('[useAuth] Saved navigation state exists, skipping navigation reset');
        return;
      }

      // ✅ ENHANCED: Safe navigation reset with proper readiness check
      if (navigation && typeof navigation.reset === 'function') {
        // Wait for navigation to be ready before attempting reset
        const isNavigationReady = (navigation as any)?.isReady?.() !== false;
        
        if (!isNavigationReady) {
          console.log('[useAuth] Navigation not ready, waiting...');
          // Wait up to 2 seconds for navigation to be ready
          let attempts = 0;
          while (!(navigation as any)?.isReady?.() && attempts < 20) {
            await new Promise(resolve => setTimeout(resolve, 100));
            attempts++;
          }
        }

        if ((navigation as any)?.isReady?.() !== false) {
          try {
            // ✅ SAFETY: Check if LoginOptions exists before navigating
            const currentState = navigation.getState?.();
            const hasLoginOptions = currentState?.routeNames?.includes('LoginOptions') || 
                                  currentState?.routes?.some((route: any) => route.name === 'LoginOptions');
            
            if (hasLoginOptions) {
              console.log('[useAuth] LoginOptions route available, navigating safely');
              navigation.navigate('LoginOptions');
              
              // Small delay to allow the transition to start, then reset stack
              setTimeout(() => {
                try {
                  if ((navigation as any)?.isReady?.() !== false) {
                    navigation.reset({
                      index: 0,
                      routes: [{ name: 'LoginOptions' }],
                    });
                    console.log('[useAuth] Smooth navigation to LoginOptions completed');
                  }
                } catch (resetError) {
                  console.warn('[useAuth] Navigation reset failed, but navigate already called:', resetError);
                }
              }, 200);
            } else {
              // LoginOptions not available, try IntroScreen as fallback
              console.log('[useAuth] LoginOptions not available, using IntroScreen fallback');
              try {
                navigation.reset({
                  index: 0,
                  routes: [{ name: 'IntroScreen' }],
                });
                console.log('[useAuth] Fallback navigation to IntroScreen successful');
              } catch (introError) {
                console.warn('[useAuth] IntroScreen fallback failed, trying navigate only:', introError);
                navigation.navigate('IntroScreen');
              }
            }
          } catch (navError) {
            console.warn('[useAuth] Navigation error:', navError);
            // Final fallback: try to navigate to any available screen
            try {
              navigation.navigate('IntroScreen');
              console.log('[useAuth] Final fallback navigation to IntroScreen');
            } catch (fallbackError) {
              console.error('[useAuth] All navigation attempts failed:', fallbackError);
            }
          }
        } else {
          console.log('[useAuth] Navigation still not ready after waiting');
        }
      } else {
        console.log('[useAuth] Navigation unavailable, skipping reset');
      }
    } catch (navError) {
      console.warn('[useAuth] Navigation error handled gracefully:', navError);
      // Don't throw the error, just log it and continue
    }
  }, [navigation]);

  // Helper function to process pending referral codes
  const processPendingReferral = useCallback(async (userAddress: string) => {
    try {
      const pendingCode = await AsyncStorage.getItem('pendingReferralCode');
      if (pendingCode) {
        console.log('[useAuth] Processing pending referral code:', pendingCode, 'for user:', userAddress);
        
        const result = await referralService.processReferralSignup(userAddress, pendingCode);
        
        if (result.success) {
          console.log('[useAuth] ✅ Referral processed successfully! Referral system is working.');
          // Remove the pending code after successful processing
          await AsyncStorage.removeItem('pendingReferralCode');
          console.log('[useAuth] Removed pending referral code from storage');
        } else {
          console.warn('[useAuth] ❌ Referral processing failed:', result.message);
          // Keep the code for potential retry
        }
      } else {
        console.log('[useAuth] No pending referral code found');
      }
    } catch (error) {
      console.error('[useAuth] Error processing pending referral:', error);
    }
  }, []);

  // Helper function to handle user creation/retrieval consistently across all login flows
  const handleUserCreation = useCallback(async (walletAddress: string, provider: 'privy' | 'mwa', loginMethod?: string) => {
    try {
      console.log('[useAuth] Creating/getting user for wallet:', walletAddress.substring(0, 8) + '...');
      
      // Use centralized user service to create or get user
      const result = await createOrGetUser({
        userId: walletAddress,
        provider,
        username: walletAddress.substring(0, 6), // Default username
      });

      if (result.success && result.user) {
        console.log('[useAuth] User creation/retrieval successful:', {
          isNewUser: result.isNewUser,
          username: result.user.username
        });

        // Track user registration or login based on isNewUser flag
        if (result.isNewUser) {
          analytics.trackEvent('user_registered', {
            provider,
            wallet_address: walletAddress,
            username: result.user.username,
            registration_method: loginMethod || 'wallet_connection',
          });
        } else {
          analytics.trackEvent('existing_user_login', {
            provider,
            wallet_address: walletAddress,
            login_method: loginMethod || 'wallet_connection',
          });
        }

        return result.user;
      } else {
        console.warn('[useAuth] User creation/retrieval failed:', result.error);
        // Return a basic user object to prevent login failure
        return {
          id: walletAddress,
          username: walletAddress.substring(0, 6),
          provider,
          createdAt: new Date().toISOString(),
          lastLogin: new Date().toISOString(),
        };
      }
    } catch (error: any) {
      console.error('[useAuth] Error in handleUserCreation:', error);
      // Return a basic user object to prevent login failure
      return {
        id: walletAddress,
        username: walletAddress.substring(0, 6),
        provider,
        createdAt: new Date().toISOString(),
        lastLogin: new Date().toISOString(),
      };
    }
  }, [analytics]);

  // Get wallet address and provider from Redux state
  const storedAddress = authState.address;
  const storedProvider = authState.provider;

  /** PRIVY CASE */
  if (selectedProvider === 'privy') {
    const {
      handlePrivyLogin,
      handlePrivyLogout,
      monitorSolanaWallet,
      user,
      solanaWallet,
      isReady,
    } = usePrivyWalletLogic();
    
    // Get the direct Privy OAuth login hook
    const {login: loginWithOAuth} = useLoginWithOAuth();

    // Create a standardized wallet object for Privy
    const standardWallet: StandardWallet | null = solanaWallet?.wallets?.[0] ? {
      provider: 'privy',
      address: solanaWallet.wallets[0].publicKey,
      publicKey: solanaWallet.wallets[0].publicKey,
      rawWallet: solanaWallet.wallets[0],
      getWalletInfo: () => ({
        walletType: 'Privy',
        address: solanaWallet.wallets?.[0]?.publicKey || null,
      }),
      getProvider: async () => {
        if (solanaWallet?.getProvider) {
          return solanaWallet.getProvider();
        }
        throw new Error('Privy wallet provider not available');
      },
    } : null;

    const loginWithGoogle = useCallback(async () => {
      const startTime = Date.now();
      
      try {
        console.log('[useAuth] Starting Google OAuth login...');
        
        // Track login attempt started
        analytics.trackLoginStarted({
          provider: 'privy',
          login_method: 'google',
        });
        
        // Use direct OAuth login instead of handlePrivyLogin
        const result = await loginWithOAuth({ provider: 'google' });
        console.log('[useAuth] OAuth login result:', result);
        
        if (!result) {
          const error = 'Google authentication was cancelled or failed';
          analytics.trackLoginFailure({
            provider: 'privy',
            login_method: 'google',
            error_message: error,
            duration_ms: Date.now() - startTime,
          });
          throw new Error(error);
        }
        
        console.log('[useAuth] Starting Solana wallet monitoring after successful login');
        
        // First try creating the wallet explicitly
        if (solanaWallet && typeof solanaWallet.create === 'function') {
          try {
            console.log('[useAuth] Attempting direct wallet creation first');
            const createResult = await solanaWallet.create();
            console.log('[useAuth] Direct wallet creation result:', createResult);
          } catch (createError) {
            console.log('[useAuth] Direct wallet creation failed (may already exist):', createError);
          }
        }
        
        // Continue monitoring the wallet after login
        await monitorSolanaWallet({
          selectedProvider: 'privy',
          setStatusMessage: (msg) => {
            console.log('[useAuth] Wallet status:', msg);
          },
          onWalletConnected: async info => {
            console.log('[useAuth] Wallet connected:', info);
            
            // ✅ CLEAN: Simply handle wallet connection 
            // Analytics are handled by LoginScreen to avoid duplicates
            console.log('[useAuth] Google wallet connected, LoginScreen will handle analytics');
          },
        });
      } catch (error) {
        console.error('[useAuth] Google login error:', error);
        
        // Track login failure
        analytics.trackLoginFailure({
          provider: 'privy',
          login_method: 'google',
          error_message: error instanceof Error ? error.message : String(error),
          duration_ms: Date.now() - startTime,
        });
        
        throw error; // Re-throw to allow parent component to handle
      }
    }, [loginWithOAuth, monitorSolanaWallet, solanaWallet, dispatch, navigation, analytics]);

    const loginWithApple = useCallback(async () => {
      const startTime = Date.now();
      
      try {
        console.log('[useAuth] Starting Apple login process...');
        
        // Track login attempt started
        analytics.trackLoginStarted({
          provider: 'privy',
          login_method: 'apple',
        });
        
        // Use direct OAuth login with proper error handling
        const result = await loginWithOAuth({ 
          provider: 'apple',
          // Don't pass isLegacyAppleIosBehaviorEnabled to use native flow
        });
        
        console.log('[useAuth] Apple OAuth login result:', result);
        
        // Check if we have a valid authentication result before proceeding
        if (!result) {
          const error = 'Apple authentication was cancelled or failed';
          analytics.trackLoginCancelled({
            provider: 'privy',
            login_method: 'apple',
            error_message: error,
            duration_ms: Date.now() - startTime,
          });
          throw new Error(error);
        }
        
        console.log('[useAuth] Starting Solana wallet monitoring after successful login');
        
        // First try creating the wallet explicitly
        if (solanaWallet && typeof solanaWallet.create === 'function') {
          try {
            console.log('[useAuth] Attempting direct wallet creation first');
            const createResult = await solanaWallet.create();
            console.log('[useAuth] Direct wallet creation result:', createResult);
          } catch (createError) {
            console.log('[useAuth] Direct wallet creation failed (may already exist):', createError);
          }
        }
        
        // Continue monitoring the wallet after login
        await monitorSolanaWallet({
          selectedProvider: 'privy',
          setStatusMessage: (msg) => {
            console.log('[useAuth] Wallet status:', msg);
          },
          onWalletConnected: async info => {
            console.log('[useAuth] Wallet connected:', info);
            
            // ✅ CLEAN: Apple wallet connected
            // Analytics are handled by LoginScreen to avoid duplicates
            console.log('[useAuth] Apple wallet connected, LoginScreen will handle analytics');
          },
        });
      } catch (error) {
        console.error('[useAuth] Apple login error:', error);
        
        // Track login failure or cancellation
        const errorMessage = error instanceof Error ? error.message : String(error);
        const isUserCancellation = errorMessage.includes('cancelled') || errorMessage.includes('cancel');
        
        if (isUserCancellation) {
          analytics.trackLoginCancelled({
            provider: 'privy',
            login_method: 'apple',
            error_message: errorMessage,
            duration_ms: Date.now() - startTime,
          });
        } else {
          analytics.trackLoginFailure({
            provider: 'privy',
            login_method: 'apple',
            error_message: errorMessage,
            duration_ms: Date.now() - startTime,
          });
        }
        
        throw error; // Re-throw to allow component-level error handling
      }
    }, [loginWithOAuth, monitorSolanaWallet, solanaWallet, dispatch, navigation, analytics]);

    const loginWithEmail = useCallback(async () => {
      const startTime = Date.now();
      
      try {
        console.log('[useAuth] Starting email login process...');
        
        // Track login attempt started
        analytics.trackLoginStarted({
          provider: 'privy',
          login_method: 'email',
        });
        
        if (!handlePrivyLogin) {
          const error = 'Email login not available';
          analytics.trackLoginFailure({
            provider: 'privy',
            login_method: 'email',
            error_message: error,
            duration_ms: Date.now() - startTime,
          });
          throw new Error(error);
        }
        
        await handlePrivyLogin({
          loginMethod: 'email',
          setStatusMessage: (msg) => {
            console.log('[useAuth] Auth status:', msg);
          }
        });
        
        console.log('[useAuth] Email auth successful, starting wallet monitoring...');
        await monitorSolanaWallet({
          selectedProvider: 'privy',
          setStatusMessage: (msg) => {
            console.log('[useAuth] Wallet status:', msg);
          },
          onWalletConnected: async info => {
            console.log('[useAuth] Wallet connected successfully:', info);
            
            // ✅ CLEAN: Email wallet connected
            // Analytics are handled by LoginScreen to avoid duplicates
            console.log('[useAuth] Email wallet connected, LoginScreen will handle analytics');
          },
        });
      } catch (error) {
        console.error('[useAuth] Email login error:', error);
        
        // Track login failure
        analytics.trackLoginFailure({
          provider: 'privy',
          login_method: 'email',
          error_message: error instanceof Error ? error.message : String(error),
          duration_ms: Date.now() - startTime,
        });
        
        throw error; // Re-throw to allow component-level error handling
      }
    }, [handlePrivyLogin, monitorSolanaWallet, dispatch, navigation, analytics]);

    const logout = useCallback(async () => {
      console.log('[useAuth] Attempting Privy logout...');
      
      // ✅ SAFETY: Prevent logout during active login process
      const lastLoginTime = await AsyncStorage.getItem('lastLoginTime');
      const now = Date.now();
      if (lastLoginTime && (now - parseInt(lastLoginTime)) < 5000) {
        console.log('[useAuth] Logout prevented - login process active (last login:', parseInt(lastLoginTime), 'ms ago)');
        return;
      }
      
      // ✅ DEBOUNCE: Prevent rapid logout/login cycles
      const lastLogoutTime = await AsyncStorage.getItem('lastLogoutTime');
      if (lastLogoutTime && (now - parseInt(lastLogoutTime)) < 2000) {
        console.log('[useAuth] Logout debounced - too soon after previous logout');
        return;
      }
      await AsyncStorage.setItem('lastLogoutTime', now.toString());
      
      // Track logout event
      analytics.trackLogout({
        provider: 'privy',
        wallet_address: storedAddress || undefined,
      });
      
      try {
        // ✅ CLEAN: Skip orchestrator reset - using simple approach
        
        // SDK logout (graceful failure)
        try {
          await handlePrivyLogout(() => {});
          console.log('[useAuth] Privy SDK logout successful.');
        } catch (sdkError) {
          console.error('[useAuth] Error during Privy SDK logout (continuing anyway):', sdkError);
          // Continue with cleanup even if SDK logout fails
        }
        
        // ✅ CACHE CLEARING: Clear biometric auth setting on logout
        try {
          const { biometricAuthService } = require('@/shared/services/biometricAuthService');
          await biometricAuthService.disableBiometricAuth();
          console.log('[useAuth] Biometric auth disabled on logout');
        } catch (biometricError) {
          console.warn('[useAuth] Failed to clear biometric auth (non-critical):', biometricError);
        }
        
        // Analytics cleanup
        analytics.resetUser();
        
        // Redux state cleanup
        console.log('[useAuth] Dispatching logoutSuccess.');
        dispatch(logoutSuccess());
        console.log('[useAuth] Redux logout dispatched. Resetting navigation.');
        
        // Small delay to let state settle before navigation
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // Navigate immediately for smoother transition
        await navigateAfterLogout();
      } catch (error) {
        console.error('[useAuth] Error during Privy logout:', error);
        // Ensure navigation happens even if cleanup fails
        try {
          await navigateAfterLogout();
        } catch (navError) {
          console.error('[useAuth] Navigation after logout failed:', navError);
        }
      }
    }, [handlePrivyLogout, dispatch, navigation, analytics, storedAddress]);

    return {
      status: '',
      loginWithGoogle,
      loginWithApple,
      loginWithEmail,
      logout,
      user,
      solanaWallet, // Keep for backward compatibility
      wallet: standardWallet, // Add standardized wallet
      isReady, // Add Privy ready state
    };
  }

  // ADDED: If we're here, check for MWA wallet in Redux state
  if (storedProvider === 'mwa' && storedAddress) {
    console.log('[useAuth] Using MWA logic.');
    // Create standardized wallet object for MWA
    const mwaWallet: StandardWallet = {
      provider: 'mwa',
      address: storedAddress,
      publicKey: storedAddress,
      rawWallet: { address: storedAddress },
      getWalletInfo: () => ({
        walletType: 'MWA',
        address: storedAddress,
      }),
      // For MWA, we don't have a provider as transactions are handled by the Phantom app
      getProvider: async () => {
        // Throw error with useful message about MWA not having a provider
        throw new Error('MWA uses external wallet for signing. This is expected behavior.');
      }
    };

    // Create a solanaWallet object for backward compatibility
    const solanaWallet = {
      wallets: [{
        publicKey: storedAddress,
        address: storedAddress
      }],
      // Same behavior as the standardized wallet
      getProvider: mwaWallet.getProvider
    };

    const logout = useCallback(async () => {
      console.log('[useAuth] Attempting MWA logout (dispatching Redux action only)...');
      
      // Track logout event
      analytics.trackLogout({
        provider: 'mwa',
        wallet_address: storedAddress || undefined,
      });
      
      try {
        // ✅ CLEAN: Skip orchestrator reset - using simple approach
        
        // ✅ CACHE CLEARING: Clear biometric auth setting on logout
        try {
          const { biometricAuthService } = require('@/shared/services/biometricAuthService');
          await biometricAuthService.disableBiometricAuth();
          console.log('[useAuth] Biometric auth disabled on MWA logout');
        } catch (biometricError) {
          console.warn('[useAuth] Failed to clear biometric auth (non-critical):', biometricError);
        }
        
        // Analytics cleanup
        analytics.resetUser();
        
        // Redux state cleanup
        console.log('[useAuth] Dispatching logoutSuccess for MWA.');
        dispatch(logoutSuccess());
        console.log('[useAuth] Redux logout dispatched for MWA. Resetting navigation.');
        
        // Navigate immediately for smoother transition
        await navigateAfterLogout();
      } catch (error) {
        console.error('[useAuth] Error during MWA logout dispatch:', error);
        // Ensure navigation happens even if cleanup fails
        try {
          await navigateAfterLogout();
        } catch (navError) {
          console.error('[useAuth] Navigation after MWA logout failed:', navError);
        }
      }
    }, [dispatch, navigation, analytics, storedAddress]);

    return {
      status: 'authenticated',
      logout,
      user: { id: storedAddress },
      solanaWallet,
      wallet: mwaWallet,
    };
  }
  
  const safeLogout = async () => { 
    console.warn('[useAuth] Logout called but no provider active.');
    
    // Track logout event even if no provider active
    analytics.trackLogout({
      provider: storedProvider || undefined,
      wallet_address: storedAddress || undefined,
    });
    
    try {
      // ✅ CACHE CLEARING: Clear biometric auth setting on logout
      try {
        const { biometricAuthService } = require('@/shared/services/biometricAuthService');
        await biometricAuthService.disableBiometricAuth();
        console.log('[useAuth] Biometric auth disabled on safe logout');
      } catch (biometricError) {
        console.warn('[useAuth] Failed to clear biometric auth (non-critical):', biometricError);
      }
      
      // Analytics cleanup
      analytics.resetUser();
      
      // Redux state cleanup
      dispatch(logoutSuccess());
      
      // Navigate to intro screen for safety
      await navigateAfterLogout();
    } catch (error) {
      console.error('[useAuth] Error during safe logout:', error);
      // Ensure navigation happens even if cleanup fails
      try {
        await navigateAfterLogout();
      } catch (navError) {
        console.error('[useAuth] Navigation after safe logout failed:', navError);
      }
    }
  };
  
  // Create a complete empty interface with all methods that
  // could be called from any component
  return {
    status: '', 
    logout: safeLogout,
    loginWithGoogle: async () => {},
    loginWithApple: async () => {},
    loginWithEmail: async () => {},
    loginWithSMS: async () => {},
    initEmailOtpLogin: async () => {},
    verifyEmailOtp: async () => {},
    // Data
    user: null,
    solanaWallet: null,
    wallet: null,
    // State
    loading: false,
    otpResponse: null,
    isAuthenticated: false,
    connected: false
  };
}
