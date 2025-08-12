import React, { useEffect, useRef, useState, useCallback } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import { biometricAuthService } from '@/shared/services/biometricAuthService';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { showSuccessNotification, showErrorNotification } from '@/shared/state/notification/reducer';
import { authenticationOrchestrator } from '@/shared/services/AuthenticationOrchestrator';
import { privacyBlurOverlayController } from '@/shared/components/PrivacyBlurOverlay';
import { updateManager } from '@/shared/services/updateManager';

/**
 * ✅ NEW: Helper function for performing TP/SL cleanup on app resume
 */
const performTPSLCleanup = async (
  walletAddress: string,
  backgroundTimeMs: number,
  dispatch: any
) => {
  try {
    console.log('🧹 Starting app resume TP/SL cleanup...', {
      walletAddress: walletAddress.substring(0, 8) + '...',
      backgroundTimeMs
    });

    const result = await unifiedDriftManager.cleanupOrphanedTPSLOrders(
      'app_resume',
      backgroundTimeMs
    );

    if (result.success && result.cancelledCount > 0) {
      // ✅ SUCCESS NOTIFICATION: User-friendly message
      dispatch(showSuccessNotification({
        message: `Cleaned up ${result.cancelledCount} orphaned TP/SL orders after app resume`
      }));

      console.log('✅ App resume cleanup successful:', {
        cancelledCount: result.cancelledCount,
        affectedMarkets: result.affectedMarkets.length,
        duration: result.duration
      });
    } else if (!result.success && result.error) {
      // ✅ ERROR LOGGING: Silent error for most cases, notification only for critical failures
      console.warn('⚠️ App resume cleanup failed:', result.error);

      // Only show error notification for critical failures (timeouts, network issues)
      if (result.error.includes('timeout') || result.error.includes('fetch failed')) {
        dispatch(showErrorNotification({
          message: 'Unable to verify order status after app resume'
        }));
      }
    } else {
      // ✅ SUCCESS: No orphaned orders found
      console.log('✅ App resume cleanup complete: no orphaned orders found');
    }

  } catch (error: any) {
    console.error('❌ App resume cleanup error:', error);
    // Silent error - don't show notification for unexpected errors
    // This prevents users from being bothered by edge case errors
  }
};

const AppStateHandler: React.FC = () => {
  const appState = useRef(AppState.currentState);
  const backgroundTime = useRef<number | null>(null);
  const cleanupTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // ✅ TRACK: App lifecycle to prevent auth on cold start
  const isFirstRun = useRef(true);

  // ✅ LEGACY: Keep these for backward compatibility with existing code
  const [isBiometricAuthInProgress, setIsBiometricAuthInProgress] = useState(false);
  const [hasNavigatedToIntro, setHasNavigatedToIntro] = useState(false);

  const dispatch = useAppDispatch();
  const isLoggedIn = useSelector((state: RootState) => state.auth.isLoggedIn);
  const walletAddress = useSelector((state: RootState) => state.auth.address);

  // ✅ FIX: Memoize the cleanup function to prevent re-creation
  const scheduleCleanup = useCallback(async (timeSinceBackground: number) => {
    if (!walletAddress) return;

    // Clear any existing timeout
    if (cleanupTimeoutRef.current) {
      clearTimeout(cleanupTimeoutRef.current);
    }

    cleanupTimeoutRef.current = setTimeout(async () => {
      console.log('[AppStateHandler] Executing scheduled TP/SL cleanup');
      await performTPSLCleanup(walletAddress, timeSinceBackground, dispatch);
      cleanupTimeoutRef.current = null;
    }, 1000);
  }, [walletAddress, dispatch]);


  const handleAppStateChange = useCallback(async (nextAppState: AppStateStatus) => {
    console.log('[AppStateHandler] App state changing:', appState.current, '->', nextAppState);

    if (appState.current.match(/inactive|background/) && nextAppState === 'active') {
      // App has come to the foreground
      console.log('[AppStateHandler] App coming to foreground');

      // ✅ SKIP: Don't authenticate on first app launch (cold start)
      if (isFirstRun.current) {
        console.log('[AppStateHandler] First app launch - skipping Face ID authentication');
        isFirstRun.current = false;
        privacyBlurOverlayController.hide(); // Hide any overlay from preparation
        return;
      }

      // ✅ RESET: Clear navigation flags when app becomes active
      setHasNavigatedToIntro(false);
      setIsBiometricAuthInProgress(false);

      if (isLoggedIn && walletAddress) {
        try {
          const now = Date.now();
          const timeSinceBackground = backgroundTime.current ? now - backgroundTime.current : 0;

          console.log('[AppStateHandler] Background time:', timeSinceBackground, 'ms');

          // ✅ NEW: If any biometric authentication is already in progress (e.g., enabling Face ID from SideDrawer),
          // skip app-resume authentication to prevent double prompts
          if (
            biometricAuthService.isAuthenticationInProgress() ||
            authenticationOrchestrator.isAuthenticationInProgress()
          ) {
            console.log('[AppStateHandler] Biometric/authentication already in progress - skipping app-resume auth');
            // Do not hide the privacy overlay here; let the orchestrator manage it.
            backgroundTime.current = null;
            return;
          }

          // ✅ NEW: Use AuthenticationOrchestrator for coordinated auth
          // If a recent explicit biometric prompt occurred (enable flow), suppress one resume auth
          if (biometricAuthService.shouldSuppressNextResumeAuth()) {
            console.log('[AppStateHandler] Suppressing this app-resume authentication (post-enable flow)');
            biometricAuthService.consumeResumeAuthSuppression();
            // Ensure no overlay remains from preparation and exit early
            privacyBlurOverlayController.hide();
            backgroundTime.current = null;
            return;
          }

          const authResult = await authenticationOrchestrator.authenticate('app_resume');

          if (authResult.success) {
            console.log('[AppStateHandler] Authentication successful:', {
              navigationRestored: authResult.navigationRestored,
              biometricType: authResult.biometricType,
            });

            // ✅ SCHEDULE CLEANUP: Only for longer background periods (30+ seconds)
            if (timeSinceBackground > 30000) {
              // Schedule cleanup after authentication completes
              setTimeout(async () => {
                if (walletAddress) {
                  await performTPSLCleanup(walletAddress, timeSinceBackground, dispatch);
                }
              }, 2000); // Reduced delay since auth is already complete
            }
          } else {
            console.log('[AppStateHandler] Authentication failed:', authResult.error);
            // Privacy blur remains visible on auth failure
          }
        } catch (error) {
          console.error('[AppStateHandler] Error during app resume authentication:', error);
        }
      } else {
        // User not logged in, just hide any privacy overlay
        privacyBlurOverlayController.hide();
      }

      backgroundTime.current = null;
    } else if (nextAppState.match(/inactive|background/)) {
      // App is going to background
      console.log('[AppStateHandler] App going to background');
      backgroundTime.current = Date.now();

      // ✅ RESET: Clear auth state flags
      setIsBiometricAuthInProgress(false);

      // ✅ IMMEDIATE: Show overlay immediately when backgrounding for security
      if (isLoggedIn && walletAddress) {
        // Show overlay immediately - no delays or conditions
        privacyBlurOverlayController.show();
        console.log('[AppStateHandler] Privacy overlay shown immediately on background');

        // Then handle state capture async (don't await to avoid delays)
        if (
          !biometricAuthService.isAuthenticationInProgress() &&
          !authenticationOrchestrator.isAuthenticationInProgress()
        ) {
          // Async state capture without blocking overlay display
          authenticationOrchestrator.prepareForAuthentication().catch((error) => {
            console.error('[AppStateHandler] Error during state preparation:', error);
          });
        } else {
          console.log('[AppStateHandler] Authentication in progress - skipping state capture');
        }
      }
    }

    appState.current = nextAppState;
  }, [isLoggedIn, walletAddress, dispatch]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    
    // Initialize update manager
    updateManager.initialize().catch(error => {
      console.error('[AppStateHandler] Failed to initialize update manager:', error);
    });

    return () => {
      subscription?.remove();
      // ✅ FIX: Cleanup pending timeouts on unmount
      if (cleanupTimeoutRef.current) {
        clearTimeout(cleanupTimeoutRef.current);
      }
      // Cleanup update manager
      updateManager.cleanup();
    };
  }, [handleAppStateChange]); // ✅ FIX: Only depend on the memoized handler

  return null; // This component doesn't render anything
};

export default AppStateHandler;