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
import { View, ActivityIndicator, StatusBar } from 'react-native';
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

// Import i18n configuration
import './src/shared/i18n';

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
        // Initialize swap data cache first (preload tokens)
        await swapDataCache.initialize();
        console.log('🔄 Swap data cache ready');

        // Then initialize notifications
        await notificationService.initialize();
        console.log('🔔 Notification service ready');
      } catch (error) {
        console.error('❌ Failed to initialize services:', error);
      }
    };

    initServices();

    // Cleanup on unmount
    return () => {
      swapDataCache.cleanup();
      notificationService.cleanup();
    };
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
            <View style={{flex: 1, backgroundColor: COLORS.background}}>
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
