// App.tsx
import 'react-native-get-random-values';
import { Buffer } from 'buffer';
global.Buffer = Buffer;

import 'react-native-gesture-handler';
import React, { useEffect, useState } from 'react';
import { Provider as ReduxProvider } from 'react-redux';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import RootNavigator from './src/shared/navigation/RootNavigator';
import { navigationRef } from './src/shared/hooks/useAppNavigation';
import { store, persistor } from './src/shared/state/store';
import './src/shared/utils/polyfills';
import COLORS from './src/assets/colors';
import { View, ActivityIndicator, StatusBar, Alert } from 'react-native';
import { PersistGate } from 'redux-persist/integration/react';

import { PrivyProvider, PrivyElements } from '@privy-io/expo';
import { PostHogProvider } from 'posthog-react-native';

import TransactionNotification from './src/core/shared-ui/TransactionNotification';

import { DefaultCustomizationConfig } from '@/shared/config';
import { CustomizationProvider } from '@/shared/config/CustomizationProvider';

// Import notification service
import notificationService from './src/shared/services/notificationService';
import { usePortfolioInitializer } from './src/shared/hooks/usePortfolioInitializer';
import { useSwapCacheManager } from './src/shared/hooks/useSwapCacheManager';
import { swapDataCache } from './src/shared/services/swapDataCache';
import { dataPrefetchService } from './src/shared/services/dataPrefetchService';
import { DataPrefetchProvider } from './src/shared/components/DataPrefetchProvider';
import { earlyDriftInitializer } from './src/shared/services/earlyDriftInitializer';
import { earlyWebSocketInitializer } from './src/shared/services/earlyWebSocketInitializer';
import { chartDataCache } from './src/shared/services/chartDataCache';
// Import drift monitor for development debugging
import './src/shared/services/driftInitializationMonitor';

// Import i18n configuration
import './src/shared/i18n';

import * as Linking from 'expo-linking';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { referralService } from '@/modules/referral';
import { webViewPreloadService } from '@/shared/services/webviewPreloadService';

// Loading component for PersistGate
const PersistLoading = () => (
  <View
    style={{
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: COLORS.background,
    }}>
    <ActivityIndicator size="large" color={COLORS.brandPrimary} />
  </View>
);

// Component that handles portfolio initialization (must be inside Redux provider)
const PortfolioInitializer = () => {
  usePortfolioInitializer();
  return null;
};

// Component that handles swap cache management (must be inside Redux provider)
const SwapCacheManager = () => {
  useSwapCacheManager();
  return null;
};

export default function App() {
  const config = DefaultCustomizationConfig;
  // Initialize services
  useEffect(() => {
    const initServices = async () => {
      try {
        // Set the store in data prefetch service
        dataPrefetchService.setStore(store);

        // ✅ Initialize WebSocket connections IMMEDIATELY for instant chart loading
        console.log('🚀 App.tsx: Starting early WebSocket initialization...');
        earlyWebSocketInitializer.initialize().then(() => {
          console.log('✅ App.tsx: Early WebSocket initialization completed');
        }).catch(error => {
          console.error('❌ App.tsx: Early WebSocket initialization failed:', error);
        });

        // ✅ Preload chart data cache for instant display
        console.log('📊 App.tsx: Preloading chart data cache...');
        chartDataCache.preloadCommonMarkets().catch(error => {
          console.warn('Failed to preload chart data:', error);
        });

        // Initialize swap data cache first (preload tokens)
        await swapDataCache.initialize();
        console.log('🔄 Swap data cache ready');

        // Then initialize notifications
        await notificationService.initialize();
        console.log('🔔 Notification service ready');

        // ✅ NEW: Initialize early drift service (if user is already logged in)
        const state = store.getState();
        if (state.auth.isLoggedIn && state.auth.address) {
          console.log('🚀 App.tsx: Starting early Drift initialization for logged in user');
          earlyDriftInitializer.startEarlyInitialization(state.auth.address);
        }
      } catch (error) {
        console.error('❌ Failed to initialize services:', error);
      }
    };

    initServices();

    // Cleanup on unmount
    return () => {
      swapDataCache.cleanup();
      notificationService.cleanup();
      earlyWebSocketInitializer.clear();
    };
  }, []);

  useEffect(() => {
    const setupApp = async () => {
      try {
        // Initialize AsyncStorage
        await AsyncStorage.setItem('app_initialized', 'true');

        // Preload TradingView WebView for better performance
        console.log('App: Starting TradingView WebView preload');
        webViewPreloadService.preloadTradingView().catch(error => {
          console.error('App: Failed to preload TradingView:', error);
        });
      } catch (error) {
        console.error('App initialization error:', error);
      }
    };

    setupApp();

    return () => {
      // Cleanup preloaded WebView on app unmount
      webViewPreloadService.clearPreloadedWebView();
    };
  }, []);

  // Add deep link handling for referral links
  useEffect(() => {
    const handleDeepLink = async (url: string) => {
      console.log('Deep link received:', url);

      // Parse the URL to extract referral code
      const parsed = Linking.parse(url);

      // Handle referral invite links: 
      // Format 1: plutowallet://invite/ABC123 
      // Format 2: https://pluto.app.link/ABC123 (universal link)
      // Format 3: https://plutomobile.app/invite/ABC123 (your domain universal link)
      // Format 4: https://domain.com/invite/ABC123 (web link)

      let referralCode = null;

      if (parsed.path?.startsWith('/invite/')) {
        // Traditional invite format: /invite/ABC123
        referralCode = parsed.path.split('/invite/')[1];
      } else if (parsed.hostname === 'pluto.app.link' || parsed.hostname === 'plutowallet.app.link') {
        // Universal link format: https://pluto.app.link/ABC123
        referralCode = parsed.path?.substring(1); // Remove leading slash
      } else if (parsed.hostname === 'plutomobile.app' && parsed.path?.startsWith('/invite/')) {
        // Your domain universal link: https://plutomobile.app/invite/ABC123
        referralCode = parsed.path.split('/invite/')[1];
      }

      if (referralCode) {
        console.log('Referral code from link:', referralCode, 'URL:', url);

        // Store referral code for when user completes signup
        await AsyncStorage.setItem('pendingReferralCode', referralCode);

        // Navigate to sign up or show referral modal if user is already logged in
        // This will be handled in the auth flow
      }
    };

    // Handle app launch from deep link
    Linking.getInitialURL().then((url) => {
      if (url) {
        handleDeepLink(url);
      }
    });

    // Handle deep links when app is already running
    const subscription = Linking.addEventListener('url', (event) => {
      handleDeepLink(event.url);
    });

    return () => subscription?.remove();
  }, []);

  // Component to render notification and any other global UI elements
  const GlobalUIElements = () => (
    <>
      <TransactionNotification />
    </>
  );

  return (
    <CustomizationProvider config={config}>
      <SafeAreaProvider>
        <StatusBar
          backgroundColor={COLORS.background}
          barStyle="light-content"
          translucent={true}
        />
        <ReduxProvider store={store}>
          <PersistGate loading={<PersistLoading />} persistor={persistor}>
            <View style={{ flex: 1, backgroundColor: COLORS.background }}>
              <PrivyProvider
                appId={config.auth.privy.appId}
                clientId={config.auth.privy.clientId}
                config={{
                  embedded: {
                    solana: {
                      createOnLogin: 'users-without-wallets',
                    },
                  },
                }}>
                <PortfolioInitializer />
                <SwapCacheManager />
                <DataPrefetchProvider>
                  <NavigationContainer ref={navigationRef}>
                    <PostHogProvider
                      apiKey="phc_kOMhMb46zF2RYpgDMe1X1gH9l3gbWb90lfX81ABbhR1"
                      options={{
                        host: 'https://us.i.posthog.com',
                      }}
                      autocapture={{
                        captureTouches: true,
                        captureScreens: true,
                      }}>
                      <RootNavigator />
                    </PostHogProvider>
                  </NavigationContainer>
                </DataPrefetchProvider>
                <GlobalUIElements />
                <PrivyElements
                  config={{
                    appearance: {
                      colorScheme: 'dark',
                      accentColor: COLORS.brandPrimary as `#${string}`,
                    },
                  }}
                />
              </PrivyProvider>
            </View>
          </PersistGate>
        </ReduxProvider>
      </SafeAreaProvider>
    </CustomizationProvider>
  );
}
