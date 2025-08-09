import React, { useEffect, useRef } from 'react';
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
  const navigation = useAppNavigation();
  const dispatch = useAppDispatch();
  const isLoggedIn = useSelector((state: RootState) => state.auth.isLoggedIn);
  const walletAddress = useSelector((state: RootState) => state.auth.address);

  const handleAppStateChange = async (nextAppState: AppStateStatus) => {
    console.log('[AppStateHandler] App state changing:', appState.current, '->', nextAppState);

    if (appState.current.match(/inactive|background/) && nextAppState === 'active') {
      // App has come to the foreground
      console.log('[AppStateHandler] App coming to foreground');
      
      if (isLoggedIn && walletAddress) {
        const shouldRequireBiometric = await biometricAuthService.shouldRequireBiometric();
        const now = Date.now();
        const timeSinceBackground = backgroundTime.current ? now - backgroundTime.current : 0;
        
        // ✅ NEW: Trigger TP/SL cleanup for any background period > 30 seconds
        if (timeSinceBackground > 30000) {
          console.log('[AppStateHandler] App was in background for', timeSinceBackground, 'ms');
          
          // Handle biometric auth first (if required)
          if (shouldRequireBiometric) {
            console.log('[AppStateHandler] Requiring biometric auth before cleanup');
            
            // Navigate to IntroScreen which will handle biometric authentication
            navigation.reset({
              index: 0,
              routes: [{ name: 'IntroScreen' }],
            });
            
            // ✅ DELAYED CLEANUP: Schedule cleanup after auth flow completes
            setTimeout(async () => {
              console.log('[AppStateHandler] Triggering delayed TP/SL cleanup after biometric auth');
              await performTPSLCleanup(walletAddress, timeSinceBackground, dispatch);
            }, 3000); // Wait 3s for auth flow to complete
          } else {
            // ✅ IMMEDIATE CLEANUP: No auth required, cleanup immediately
            console.log('[AppStateHandler] Triggering immediate TP/SL cleanup');
            setTimeout(async () => {
              await performTPSLCleanup(walletAddress, timeSinceBackground, dispatch);
            }, 1000); // Small delay to let app settle
          }
        } else {
          console.log('[AppStateHandler] Short background period (' + timeSinceBackground + 'ms), skipping cleanup');
          
          // Handle biometric auth for short periods if required
          if (shouldRequireBiometric) {
            navigation.reset({
              index: 0,
              routes: [{ name: 'IntroScreen' }],
            });
          }
        }
      }
      
      backgroundTime.current = null;
    } else if (nextAppState.match(/inactive|background/)) {
      // App is going to background
      console.log('[AppStateHandler] App going to background');
      backgroundTime.current = Date.now();
    }

    appState.current = nextAppState;
  };

  useEffect(() => {
    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      subscription?.remove();
    };
  }, [isLoggedIn, walletAddress, navigation, dispatch]);

  return null; // This component doesn't render anything
};

export default AppStateHandler;