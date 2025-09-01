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
import { View, ActivityIndicator, StatusBar, Alert, AppState } from 'react-native';
import { PersistGate } from 'redux-persist/integration/react';

import { PrivyProvider } from '@privy-io/expo';
import { PrivyElements } from '@privy-io/expo/ui';
import { PostHogProvider } from 'posthog-react-native';

import CustomToast from './src/shared/components/CustomToast';
import MultiToastManager from './src/shared/components/MultiToastManager';
import NotificationTokenManager from './src/shared/components/NotificationTokenManager';
import { GlobalPnLModalManager } from './src/shared/components';
import { DrawerProvider } from './src/shared/contexts/DrawerContext';
import DrawerTransformContainer from './src/shared/components/DrawerTransformContainer';
import { PrivacyBlurOverlayManager } from './src/shared/components/PrivacyBlurOverlay';
import UpdateToastManager from './src/shared/components/UpdateToastManager';
import TradingViewPreloader from './src/shared/components/TradingViewPreloader';

import { DefaultCustomizationConfig } from '@/shared/config';
import { CustomizationProvider } from '@/shared/config/CustomizationProvider';

// Import notification service
import notificationService from './src/shared/services/notificationService';
import { usePortfolioInitializer } from './src/shared/hooks/usePortfolioInitializer';
import { useSwapCacheManager } from './src/shared/hooks/useSwapCacheManager';
import { swapDataCache } from './src/shared/services/swapDataCache';
import { dataPrefetchService } from './src/shared/services/dataPrefetchService';
import { DataPrefetchProvider } from './src/shared/components/DataPrefetchProvider';
import { enhancedImageCache } from './src/shared/services/enhancedImageCache';
import { base64ImageCache } from './src/shared/services/base64ImageCache';
// Import drift monitor for development debugging
import './src/shared/services/driftInitializationMonitor';
import { DriftServiceProvider } from './src/modules/wallet-providers/components/DriftServiceProvider';
import { driftBackgroundInitializer } from './src/shared/services/driftBackgroundInitializer';

// Import i18n configuration
import './src/shared/i18n';

// Import auth initializer
import { AuthInitializer } from './src/shared/services/authInitializer';

// ✅ NEW: Initialize unified WebSocket manager
import { unifiedWebSocketManager } from './src/shared/services/unifiedWebSocketManager';

import * as Linking from 'expo-linking';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ToastProvider, useToast } from './src/shared/contexts/ToastContext';
import AppStateHandler from './src/shared/components/AppStateHandler';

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

// ✅ PERFORMANCE: Progressive service initialization (UI first, services after)
const ServiceInitializer = () => {
  useEffect(() => {
    const initCriticalServices = async () => {
      try {
        console.log('🔐 Privy initialized, starting critical services...');

        // ✅ PHASE 1: Critical UI Services (immediate)
        dataPrefetchService.setStore(store);

        // ✅ CRITICAL: Initialize enhanced image cache FIRST for immediate image availability
        try {
          await enhancedImageCache.initialize();
          console.log('🖼️ Phase 1: Enhanced image cache ready');
        } catch (error) {
          console.warn('⚠️ Phase 1: Image cache initialization failed:', error);
        }

        // Initialize authentication system - critical for API calls
        try {
          await AuthInitializer.initialize();
          console.log('🔐 Phase 1: Authentication system ready');
        } catch (error) {
          console.warn('⚠️ Phase 1: Authentication initialization failed:', error);
        }

        console.log('⚡ Phase 1: Critical services ready');

        // ✅ PHASE 2: User Experience Services (after UI renders)
        const { InteractionManager } = require('react-native');
        InteractionManager.runAfterInteractions(async () => {
          try {
            // Initialize swap data cache for better UX
            await swapDataCache.initialize();
            console.log('🔄 Phase 2: Swap data cache ready');

            // Initialize notifications
            await notificationService.initialize();
            console.log('🔔 Phase 2: Notification service ready');

          } catch (error) {
            console.warn('⚠️ Phase 2 service initialization failed:', error);
          }
        });

        // ✅ PHASE 3: Background Services (defer to avoid blocking)
        setTimeout(() => {
          const { InteractionManager: InteractionManager2 } = require('react-native');
          InteractionManager2.runAfterInteractions(async () => {
            try {
              // Start drift background initialization (non-blocking)
              driftBackgroundInitializer.startBackgroundInit();
              console.log('🚀 Phase 3: Drift background initialization started');

              // Initialize WebSocket manager (non-critical)
              try {
                if (__DEV__) {
                  console.log('🔌 Phase 3: WebSocket manager initializing');
                }
                await unifiedWebSocketManager.connect();
                console.log('🔌 Phase 3: WebSocket manager ready');
              } catch (error) {
                console.warn('⚠️ WebSocket manager initialization deferred:', error);
              }
            } catch (error) {
              console.warn('⚠️ Phase 3 service initialization failed:', error);
            }
          });
        }, 1000); // 1 second delay to ensure UI is fully rendered

      } catch (error) {
        console.error('❌ Critical service initialization failed:', error);
      }
    };

    initCriticalServices();

    // ✅ PERFORMANCE: Optimized cleanup
    return () => {
      try {
        swapDataCache.cleanup();
        notificationService.cleanup();
        driftBackgroundInitializer.stop();
        unifiedWebSocketManager.cleanup();
        AuthInitializer.reset();
      } catch (error) {
        console.warn('⚠️ Service cleanup error:', error);
      }
    };
  }, []);

  return null;
};

export default function App() {
  const config = DefaultCustomizationConfig;

  useEffect(() => {
    const setupApp = async () => {
      try {
        // Initialize AsyncStorage
        await AsyncStorage.setItem('app_initialized', 'true');
      } catch (error) {
        console.error('App initialization error:', error);
      }
    };

    setupApp();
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
  const GlobalUIElements = () => {
    const {
      toastVisible,
      toastMessage,
      toastIsError,
      toastIsSuccess,
      toastMarketLogo,
      hideToast,
      // ✅ NEW: Multi-toast support
      toasts,
      removeToast,
    } = useToast();

    // ✅ Helper functions for PnL modal - shared across entire app
    const formatUsd = (value: number): string => {
      if (isNaN(value) || value === null || value === undefined) return '$0.00';
      return `$${Math.abs(value).toFixed(2)}`;
    };

    const getProfitColor = (value: number): string => {
      if (isNaN(value) || value === null || value === undefined) return '#8E8E93';
      if (value > 0) return COLORS.neonGreen;
      if (value < 0) return COLORS.neonRed;
      return '#8E8E93';
    };

    const getProfitPrefix = (value: number): string => {
      if (isNaN(value) || value === null || value === undefined) return '';
      if (value > 0) return '+';
      if (value < 0) return '-';
      return '';
    };

    return (
      <>
        {/* ✅ ENHANCED: Multi-toast support - always use MultiToastManager */}
        <MultiToastManager
          toasts={toasts}
          onRemoveToast={removeToast}
          maxVisible={3}
          stackSpacing={8}
        />

        {/* ✅ NEW: Global PnL Modal Manager - single instance for entire app */}
        <GlobalPnLModalManager
          formatUsd={formatUsd}
          getProfitColor={getProfitColor}
          getProfitPrefix={getProfitPrefix}
        />
        {/* ✅ NEW: Privacy Blur Overlay Manager - handles Face ID authentication overlays */}
        <PrivacyBlurOverlayManager />
        {/* ✅ NEW: Update toast manager - shows toast notifications for OTA updates with tap-to-update functionality */}
        <UpdateToastManager />
        {/* ✅ NEW: TradingView preloader - loads WebView as soon as drift service is ready */}
        <TradingViewPreloader />
      </>
    );
  };

  return (
    <CustomizationProvider config={config}>
      <View style={{ flex: 1, backgroundColor: COLORS.background }}>
        <SafeAreaProvider>
          <StatusBar
            backgroundColor="transparent"
            barStyle="light-content"
            translucent={true}
            hidden={false}
          />
          <ReduxProvider store={store}>
            <PersistGate loading={<PersistLoading />} persistor={persistor}>
              <View style={{ flex: 1, backgroundColor: COLORS.background }}>
                <ToastProvider>
                  <DrawerProvider>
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
                      <ServiceInitializer />
                      <PortfolioInitializer />
                      <SwapCacheManager />
                      {/* ✅ CRITICAL FIX: NavigationContainer moved outside service providers for immediate UI rendering */}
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
                          <AppStateHandler />
                          {/* ✅ Background Services: Initialize after UI is rendered */}
                          <NotificationTokenManager />
                          <DataPrefetchProvider>
                            <DriftServiceProvider showLoadingState={false}>
                              <DrawerTransformContainer>
                                <RootNavigator />
                              </DrawerTransformContainer>
                            </DriftServiceProvider>
                          </DataPrefetchProvider>
                        </PostHogProvider>
                      </NavigationContainer>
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
                  </DrawerProvider>
                </ToastProvider>
              </View>
            </PersistGate>
          </ReduxProvider>
        </SafeAreaProvider>
      </View>
    </CustomizationProvider>
  );
}
