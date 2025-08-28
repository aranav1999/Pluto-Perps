import React, { useEffect, useRef, useState, useCallback } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import { biometricAuthService } from '@/shared/services/biometricAuthService';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { authenticationOrchestrator } from '@/shared/services/AuthenticationOrchestrator';
import { useToast } from '@/shared/contexts/ToastContext';
import { privacyBlurOverlayController } from '@/shared/components/PrivacyBlurOverlay';
import { updateManager } from '@/shared/services/updateManager';
import { browserSessionManager } from '@/shared/services/browserSessionManager';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';

/**
 * ✅ NEW: Helper function for performing TP/SL cleanup on app resume
 */
const performTPSLCleanup = async (
  walletAddress: string,
  backgroundTimeMs: number,
  showToast: (message: string, isError?: boolean, isSuccess?: boolean) => void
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
      showToast(
        `Cleaned up ${result.cancelledCount} orphaned TP/SL orders after app resume`,
        false, // isError
        true   // isSuccess
      );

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
        showToast(
          'Unable to verify order status after app resume',
          true,  // isError
          false  // isSuccess
        );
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
  const inactivityTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const { showToast } = useToast();
  const dispatch = useAppDispatch();
  const navigation = useAppNavigation();

  // ✅ TRACK: App lifecycle to prevent auth on cold start
  const isFirstRun = useRef(true);
  const hasPreemptivelyNavigated = useRef(false);

  // ✅ LEGACY: Keep these for backward compatibility with existing code
  const [isBiometricAuthInProgress, setIsBiometricAuthInProgress] = useState(false);
  const [hasNavigatedToIntro, setHasNavigatedToIntro] = useState(false);

  // ✅ NEW: Track long inactivity periods for splash screen restart
  // You can adjust this threshold as needed:
  // - 10 seconds: 10 * 1000 (for testing)
  // - 5 minutes: 5 * 60 * 1000
  // - 15 minutes: 15 * 60 * 1000
  // - 30 minutes: 30 * 60 * 1000 (recommended for production)
  // - 60 minutes: 60 * 60 * 1000
  const LONG_INACTIVITY_THRESHOLD = __DEV__ ? 10 * 1000 : 30 * 60 * 1000; // 10 seconds in dev, 30 minutes in production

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
      await performTPSLCleanup(walletAddress, timeSinceBackground, showToast);
      cleanupTimeoutRef.current = null;
    }, 1000);
  }, [walletAddress, dispatch]);


  const handleAppStateChange = useCallback(async (nextAppState: AppStateStatus) => {
    console.log('[AppStateHandler] App state changing:', appState.current, '->', nextAppState);

    if (appState.current.match(/inactive|background/) && nextAppState === 'active') {
      // App has come to the foreground
      console.log('[AppStateHandler] App coming to foreground');

      // ✅ NEW: Clear the background inactivity timer since app is now active
      if (inactivityTimeoutRef.current) {
        clearTimeout(inactivityTimeoutRef.current);
        inactivityTimeoutRef.current = null;
        console.log('[AppStateHandler] Cleared background inactivity timer');
      }

      // ✅ SKIP: Don't authenticate on resume from background
      if (!isFirstRun.current) {
        console.log('[AppStateHandler] App resumed from background - skipping Face ID authentication');

        // ✅ IMPROVED: Check if we already preemptively navigated to IntroScreen
        if (hasPreemptivelyNavigated.current) {
          console.log('[AppStateHandler] App already preemptively navigated to IntroScreen while backgrounded');
          // Reset the flag for next background session
          hasPreemptivelyNavigated.current = false;
          // IntroScreen will handle hiding the privacy overlay
          backgroundTime.current = null;
          return;
        }

        // Simply hide the privacy overlay without authentication
        privacyBlurOverlayController.hide();

        if (isLoggedIn && walletAddress) {
          const now = Date.now();
          const timeSinceBackground = backgroundTime.current ? now - backgroundTime.current : 0;
          console.log('[AppStateHandler] Background time:', timeSinceBackground, 'ms');

          // ✅ FIX: Wait for drift service to be ready before cleanup operations
          const waitForDriftServiceAndCleanup = async () => {
            try {
              // Wait for drift service to be properly initialized after app resume
              let attempts = 0;
              const maxAttempts = 10; // Wait up to 5 seconds

              while (attempts < maxAttempts) {
                if (unifiedDriftManager.isReady()) {
                  console.log(`✅ Drift service ready after app resume (attempt ${attempts + 1})`);
                  break;
                }

                attempts++;
                console.log(`⏳ Waiting for drift service to be ready after app resume (attempt ${attempts}/${maxAttempts})`);
                await new Promise(resolve => setTimeout(resolve, 500));
              }

              if (!unifiedDriftManager.isReady()) {
                console.warn('⚠️ Drift service not ready after waiting, skipping cleanup operations');
                return;
              }

              // ✅ ENHANCED CLEANUP: Trigger for any background period over 10 seconds
              if (timeSinceBackground > 10000) {
                await performTPSLCleanup(walletAddress, timeSinceBackground, showToast);
              } else if (timeSinceBackground > 5000) {
                // ✅ NEW: Quick health check for shorter background periods (5-10 seconds)
                try {
                  console.log('🔍 Quick health check after short background period');
                  const result = await unifiedDriftManager.triggerImmediateHealthCheck();
                  if (result.success && result.cancelledCount > 0) {
                    showToast(
                      `Quick cleanup: ${result.cancelledCount} orphaned orders removed`,
                      false,
                      true
                    );
                  }
                } catch (error) {
                  console.warn('⚠️ Quick health check failed:', error);
                }
              }
            } catch (error) {
              console.warn('⚠️ Error in drift service cleanup after app resume:', error);
            }
          };

          // ✅ FIX: Delay cleanup operations to allow wallet reconnection
          setTimeout(waitForDriftServiceAndCleanup, 3000); // 3 second delay
        }

        backgroundTime.current = null;
        return;
      }

      // ✅ SKIP: Face ID authentication is now handled by IntroScreen on initial launch
      if (isFirstRun.current) {
        console.log('[AppStateHandler] First app launch - Face ID handled by IntroScreen');
        isFirstRun.current = false;
        privacyBlurOverlayController.hide();
      }

      // ✅ RESET: Clear navigation flags when app becomes active
      setHasNavigatedToIntro(false);
      setIsBiometricAuthInProgress(false);

      backgroundTime.current = null;
    } else if (nextAppState.match(/inactive|background/)) {
      // App is going to background
      console.log('[AppStateHandler] App going to background');
      backgroundTime.current = Date.now();

      // ✅ RESET: Clear auth state flags
      setIsBiometricAuthInProgress(false);
      hasPreemptivelyNavigated.current = false;

      // ✅ NEW: Set up background timer to preemptively navigate to IntroScreen
      if (inactivityTimeoutRef.current) {
        clearTimeout(inactivityTimeoutRef.current);
      }

      inactivityTimeoutRef.current = setTimeout(() => {
        console.log('[AppStateHandler] Background inactivity threshold reached, preemptively navigating to IntroScreen');
        
        // Navigate to IntroScreen while app is still in background
        navigation.reset({
          index: 0,
          routes: [{ name: 'IntroScreen' }],
        });
        
        hasPreemptivelyNavigated.current = true;
        console.log('[AppStateHandler] Preemptive navigation to IntroScreen completed');
      }, LONG_INACTIVITY_THRESHOLD);

      // ✅ CHECK: Don't show privacy overlay if funding/auth flow is active
      if (isLoggedIn && walletAddress) {
        const hasFundingSession = browserSessionManager.hasActiveFundingOrAuthSession();
        if (hasFundingSession) {
          console.log('[AppStateHandler] Funding/auth session active, skipping privacy overlay');
        } else {
          // Show overlay immediately - no delays or conditions
          privacyBlurOverlayController.show();
          console.log('[AppStateHandler] Privacy blur overlay shown immediately on background');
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

    // ✅ REMOVED: Initial Face ID authentication now handled by IntroScreen

    return () => {
      subscription?.remove();
      // ✅ FIX: Cleanup pending timeouts on unmount
      if (cleanupTimeoutRef.current) {
        clearTimeout(cleanupTimeoutRef.current);
      }
      if (inactivityTimeoutRef.current) {
        clearTimeout(inactivityTimeoutRef.current);
      }
      // Cleanup update manager
      updateManager.cleanup();
    };
  }, [handleAppStateChange]); // ✅ FIX: Only depend on the memoized handler

  return null; // This component doesn't render anything
};

export default AppStateHandler;