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

      // ✅ ENHANCED: Safe navigation reset with smooth transition
      if (navigation && typeof navigation.reset === 'function') {
        // Use navigate first for smooth transition, then reset
        navigation.navigate('LoginOptions');
        // Small delay to allow the transition to start, then reset stack
        setTimeout(() => {
          navigation.reset({
            index: 0,
            routes: [{ name: 'LoginOptions' }],
          });
        }, 100);
        console.log('[useAuth] Smooth navigation to LoginOptions completed');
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
            
            try {
              // STEP 1: Create or get user in database FIRST
              console.log('[useAuth] Creating user in database...');
              const userData = await handleUserCreation(info.address, 'privy', 'google');
              
              if (!userData) {
                throw new Error('Failed to create user in database');
              }
              
              console.log('[useAuth] User created successfully:', userData.username);
              
              // STEP 2: Dispatch login success to update Redux state
              dispatch(loginSuccess({
                provider: 'privy', 
                address: info.address,
                username: userData.username,
                profilePicUrl: userData.profilePicUrl,
                description: userData.description,
              }));
              
              // STEP 3: Now that user exists in DB, process pending referral codes
              console.log('[useAuth] Processing pending referral codes...');
              await processPendingReferral(info.address);
              
              // STEP 4: Track analytics after successful completion
              analytics.trackLoginSuccess({
                provider: 'privy',
                login_method: 'google',
                wallet_address: info.address,
                duration_ms: Date.now() - startTime,
              });

              analytics.trackWalletConnected({
                provider: 'privy',
                wallet_address: info.address,
                login_method: 'google',
              });

              // Identify user with wallet address
              analytics.identifyUser(info.address, {
                provider: 'privy',
                login_method: 'google',
                username: userData.username,
                wallet_address: info.address,
              });
              
              // STEP 5: Navigate to main app
              navigation.navigate('MainTabs');
            } catch (error) {
              console.error('[useAuth] Error in wallet connection flow:', error);
              // Still allow login even if referral processing fails
              navigation.navigate('MainTabs');
            }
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
            
            try {
              // STEP 1: Create or get user in database FIRST
              console.log('[useAuth] Creating user in database...');
              const userData = await handleUserCreation(info.address, 'privy', 'apple');
              
              if (!userData) {
                throw new Error('Failed to create user in database');
              }
              
              console.log('[useAuth] User created successfully:', userData.username);
              
              // STEP 2: Dispatch login success to update Redux state
              dispatch(loginSuccess({
                provider: 'privy', 
                address: info.address,
                username: userData.username,
                profilePicUrl: userData.profilePicUrl,
                description: userData.description,
              }));
              
              // STEP 3: Now that user exists in DB, process pending referral codes
              console.log('[useAuth] Processing pending referral codes...');
              await processPendingReferral(info.address);
              
              // STEP 4: Track analytics after successful completion
              analytics.trackLoginSuccess({
                provider: 'privy',
                login_method: 'apple',
                wallet_address: info.address,
                duration_ms: Date.now() - startTime,
              });

              analytics.trackWalletConnected({
                provider: 'privy',
                wallet_address: info.address,
                login_method: 'apple',
              });

              // Identify user with wallet address
              analytics.identifyUser(info.address, {
                provider: 'privy',
                login_method: 'apple',
                username: userData.username,
                wallet_address: info.address,
              });
              
              // STEP 5: Navigate to main app
              navigation.navigate('MainTabs');
            } catch (error) {
              console.error('[useAuth] Error in wallet connection flow:', error);
              // Still allow login even if referral processing fails
              navigation.navigate('MainTabs');
            }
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
            
            try {
              // STEP 1: Create or get user in database FIRST
              console.log('[useAuth] Creating user in database...');
              const userData = await handleUserCreation(info.address, 'privy', 'email');
              
              if (!userData) {
                throw new Error('Failed to create user in database');
              }
              
              console.log('[useAuth] User created successfully:', userData.username);
              
              // STEP 2: Dispatch login success to update Redux state
              dispatch(loginSuccess({
                provider: 'privy', 
                address: info.address,
                username: userData.username,
                profilePicUrl: userData.profilePicUrl,
                description: userData.description,
              }));
              
              // STEP 3: Now that user exists in DB, process pending referral codes
              console.log('[useAuth] Processing pending referral codes...');
              await processPendingReferral(info.address);
              
              // STEP 4: Track analytics after successful completion
              analytics.trackLoginSuccess({
                provider: 'privy',
                login_method: 'email',
                wallet_address: info.address,
                duration_ms: Date.now() - startTime,
              });

              analytics.trackWalletConnected({
                provider: 'privy',
                wallet_address: info.address,
                login_method: 'email',
              });

              // Identify user with wallet address
              analytics.identifyUser(info.address, {
                provider: 'privy',
                login_method: 'email',
                username: userData.username,
                wallet_address: info.address,
              });
              
              // STEP 5: Navigate to main app
              navigation.navigate('MainTabs');
            } catch (error) {
              console.error('[useAuth] Error in wallet connection flow:', error);
              // Still allow login even if referral processing fails
              navigation.navigate('MainTabs');
            }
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
      
      // Track logout event
      analytics.trackLogout({
        provider: 'privy',
        wallet_address: storedAddress || undefined,
      });
      
      try {
        // Wrap the SDK call in a try/catch
        try {
          await handlePrivyLogout(() => {});
          console.log('[useAuth] Privy SDK logout successful.');
        } catch (sdkError) {
          console.error('[useAuth] Error during Privy SDK logout (continuing anyway):', sdkError);
          // Continue with Redux state cleanup even if SDK logout fails
        }
        
        // Reset PostHog user identification
        analytics.resetUser();
        
        // Always clean up Redux state
        console.log('[useAuth] Dispatching logoutSuccess.');
        dispatch(logoutSuccess());
        console.log('[useAuth] Redux logout dispatched. Resetting navigation.');
        
        // Navigate immediately for smoother transition
        await navigateAfterLogout();
      } catch (error) {
        console.error('[useAuth] Error during Privy logout:', error);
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
        // For MWA, just clean up Redux state since there's no SDK to log out from
        console.log('[useAuth] Dispatching logoutSuccess for MWA.');
        
        // Reset PostHog user identification
        analytics.resetUser();
        
        dispatch(logoutSuccess());
        console.log('[useAuth] Redux logout dispatched for MWA. Resetting navigation.');
        
        // Navigate immediately for smoother transition
        await navigateAfterLogout();
      } catch (error) {
        console.error('[useAuth] Error during MWA logout dispatch:', error);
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
    
    // Reset PostHog user identification
    analytics.resetUser();
    
    // Still dispatch logout action to ensure clean state
    dispatch(logoutSuccess());
    // Navigate to intro screen for safety
    await navigateAfterLogout();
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
