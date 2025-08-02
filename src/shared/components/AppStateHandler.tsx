import React, { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import { biometricAuthService } from '@/shared/services/biometricAuthService';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';

const AppStateHandler: React.FC = () => {
  const appState = useRef(AppState.currentState);
  const backgroundTime = useRef<number | null>(null);
  const navigation = useAppNavigation();
  const isLoggedIn = useSelector((state: RootState) => state.auth.isLoggedIn);
  const walletAddress = useSelector((state: RootState) => state.auth.address);

  const handleAppStateChange = async (nextAppState: AppStateStatus) => {
    console.log('[AppStateHandler] App state changing:', appState.current, '->', nextAppState);

    if (appState.current.match(/inactive|background/) && nextAppState === 'active') {
      // App has come to the foreground
      console.log('[AppStateHandler] App coming to foreground');
      
      // Check if user is logged in and if enough time has passed in background
      if (isLoggedIn && walletAddress) {
        const shouldRequireBiometric = await biometricAuthService.shouldRequireBiometric();
        
        if (shouldRequireBiometric) {
          const now = Date.now();
          const timeSinceBackground = backgroundTime.current ? now - backgroundTime.current : 0;
          
          // Require authentication if app was in background for more than 30 seconds
          if (timeSinceBackground > 30000) {
            console.log('[AppStateHandler] App was in background for', timeSinceBackground, 'ms, requiring biometric auth');
            
            // Navigate to IntroScreen which will handle biometric authentication
            navigation.reset({
              index: 0,
              routes: [{ name: 'IntroScreen' }],
            });
          } else {
            console.log('[AppStateHandler] App was in background for only', timeSinceBackground, 'ms, skipping biometric auth');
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
  }, [isLoggedIn, walletAddress, navigation]);

  return null; // This component doesn't render anything
};

export default AppStateHandler;