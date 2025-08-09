import React, { useEffect, useRef, useState, useCallback } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import { biometricAuthService } from '@/shared/services/biometricAuthService';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { showSuccessNotification, showErrorNotification } from '@/shared/state/notification/reducer';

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
  
  // ✅ FIX: Add state to prevent infinite loops
  const [isBiometricAuthInProgress, setIsBiometricAuthInProgress] = useState(false);
  const [hasNavigatedToIntro, setHasNavigatedToIntro] = useState(false);
  
  const navigation = useAppNavigation();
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

  // ✅ FIX: Memoize auth navigation to prevent re-creation
  const navigateToAuth = useCallback(() => {
    if (hasNavigatedToIntro || isBiometricAuthInProgress) {
      console.log('[AppStateHandler] Already navigated to intro or auth in progress, skipping');
      return;
    }
    
    console.log('[AppStateHandler] Navigating to biometric authentication');
    setHasNavigatedToIntro(true);
    setIsBiometricAuthInProgress(true);
    
    // ✅ FIX: Use navigate instead of reset to avoid app re-initialization
    navigation.navigate('IntroScreen' as never);
    
    // Reset flags after navigation settles
    setTimeout(() => {
      setIsBiometricAuthInProgress(false);
    }, 2000);
  }, [navigation, hasNavigatedToIntro, isBiometricAuthInProgress]);

  const handleAppStateChange = useCallback(async (nextAppState: AppStateStatus) => {
    console.log('[AppStateHandler] App state changing:', appState.current, '->', nextAppState);

    if (appState.current.match(/inactive|background/) && nextAppState === 'active') {
      // App has come to the foreground
      console.log('[AppStateHandler] App coming to foreground');
      
      // ✅ FIX: Reset navigation flags when app becomes active
      setHasNavigatedToIntro(false);
      
      if (isLoggedIn && walletAddress && !isBiometricAuthInProgress) {
        try {
          const shouldRequireBiometric = await biometricAuthService.shouldRequireBiometric();
          const now = Date.now();
          const timeSinceBackground = backgroundTime.current ? now - backgroundTime.current : 0;
          
          console.log('[AppStateHandler] Background time:', timeSinceBackground, 'ms, Biometric required:', shouldRequireBiometric);
          
          // ✅ FIX: Handle biometric auth first if required
          if (shouldRequireBiometric) {
            navigateToAuth();
            
            // ✅ FIX: Only schedule cleanup for longer background periods
            if (timeSinceBackground > 30000) {
              // Schedule cleanup after auth flow completes
              setTimeout(async () => {
                if (walletAddress) {
                  await performTPSLCleanup(walletAddress, timeSinceBackground, dispatch);
                }
              }, 4000); // Wait longer for auth to complete
            }
          } else if (timeSinceBackground > 30000) {
            // ✅ FIX: No auth required, schedule immediate cleanup
            await scheduleCleanup(timeSinceBackground);
          }
        } catch (error) {
          console.error('[AppStateHandler] Error in handleAppStateChange:', error);
        }
      }
      
      backgroundTime.current = null;
    } else if (nextAppState.match(/inactive|background/)) {
      // App is going to background
      console.log('[AppStateHandler] App going to background');
      backgroundTime.current = Date.now();
      
      // ✅ FIX: Reset auth state when going to background
      setIsBiometricAuthInProgress(false);
    }

    appState.current = nextAppState;
  }, [isLoggedIn, walletAddress, isBiometricAuthInProgress, navigateToAuth, scheduleCleanup, dispatch]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      subscription?.remove();
      // ✅ FIX: Cleanup pending timeouts on unmount
      if (cleanupTimeoutRef.current) {
        clearTimeout(cleanupTimeoutRef.current);
      }
    };
  }, [handleAppStateChange]); // ✅ FIX: Only depend on the memoized handler

  return null; // This component doesn't render anything
};

export default AppStateHandler;