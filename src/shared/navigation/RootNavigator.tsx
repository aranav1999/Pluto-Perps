import React, { useEffect } from 'react';
import { createStackNavigator, TransitionPresets, StackNavigationOptions } from '@react-navigation/stack';
import { useSelector } from 'react-redux';
import { RootState } from '../state/store';
import MainTabs from './MainTabs';
import { PumpfunScreen, PumpSwapScreen } from '@/modules/pump-fun';
import LaunchedTokensScreen from '@/modules/pump-fun/screens/LaunchedTokensScreen';
import { TokenMillScreen } from '@/modules/token-mill';
import { NftScreen } from '@/modules/nft';
import { MeteoraScreen } from '@/modules/meteora';
import LaunchlabsScreen from '@/modules/raydium/screens/LaunchlabsScreen';
import FollowersFollowingListScreen from '@/core/profile/components/followers-following-listScreen/FollowersFollowingListScreen';
import HomeScreen from '@/screens/Home/HomeScreen';
import HistoryScreen from '@/screens/History/HistoryScreen';
import SearchScreen from '@/screens/Search/SearchScreen';
import SendFundsScreen from '@/screens/SendFunds/SendFundsScreen';

import { MercuroScreen } from '@/modules/mercuryo';
import SwapScreen from '@/modules/swap/screens/SwapScreen';
import OnrampScreen from '@/modules/moonpay/screens/OnrampScreen';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { TokenInfo } from '@/modules/data-module';

import WalletScreen from '@/modules/moonpay/screens/WalletScreen';
import { DeleteAccountConfirmationScreen, IntroScreen, LoginScreen, WebViewScreen, QrScannerScreen } from '@/screens';

export type RootStackParamList = {
  IntroScreen: undefined;
  LoginOptions: undefined;
  MainTabs: undefined;
  CoinDetailPage: undefined;
  Blink: undefined;
  Pumpfun: undefined;
  LaunchedTokens: undefined;
  TokenMill: undefined;
  NftScreen: undefined;
  ChatListScreen: undefined;
  ChatScreen: {
    chatId: string;
    chatName: string;
    isGroup: boolean;
  };
  UserSelectionScreen: undefined;
  PumpSwap: undefined;
  MercuroScreen: undefined;
  LaunchlabsScreen: undefined;
  MeteoraScreen: undefined;
  OtherProfile: { userId: string };
  PostThread: { postId: string };
  FollowersFollowingList: undefined;
  ProfileScreen: undefined;
  WalletScreen: {
    walletAddress?: string;
    walletBalance?: string;
  };
  OnrampScreen: undefined;
  WebViewScreen: { uri: string; title: string };
  DeleteAccountConfirmationScreen: undefined;
  HomeScreen: undefined;
  HistoryScreen: undefined;
  SearchScreen: undefined;
  SwapScreen: {
    inputToken?: Partial<TokenInfo>;
    outputToken?: {
      address: string;
      symbol: string;
      mint?: string;
      logoURI?: string;
      name?: string;
    };
    inputAmount?: string;
    shouldInitialize?: boolean;
    showBackButton?: boolean;
  };
  QrScannerScreen: undefined;
  SendFundsScreen: {
    recipientAddress?: string;
  };
};

const Stack = createStackNavigator<RootStackParamList>();

// Custom transition for seamless image animation - completely invisible
const customTransition: StackNavigationOptions = {
  cardStyleInterpolator: ({ current }) => ({
    cardStyle: {
      opacity: current.progress,
    },
  }),
  transitionSpec: {
    open: {
      animation: 'timing' as const,
      config: {
        duration: 0, // Completely instant transition to prevent any flicker
      },
    },
    close: {
      animation: 'timing' as const,
      config: {
        duration: 0, // Completely instant transition to prevent any flicker
      },
    },
  },
  // Prevent gesture conflicts that might cause flickers
  gestureEnabled: false,
};

export default function RootNavigator() {
  const isLoggedIn = useSelector((state: RootState) => state.auth.isLoggedIn);
  const dispatch = useAppDispatch();

  // Initialize app data when user is logged in
  useEffect(() => {
    if (isLoggedIn) {
      // Any app initialization logic
    }
  }, [isLoggedIn, dispatch]);

  const PrivateStack = () => {
    if (isLoggedIn) {
      return (
        <>
          {/* Always include IntroScreen even when logged in for initial load only */}
          <Stack.Screen
            name="IntroScreen"
            component={IntroScreen}
            options={{
              ...customTransition,
              gestureEnabled: false, // Disable swipe back gesture
            }}
          />
          <Stack.Screen
            name="MainTabs"
            component={MainTabs}
            options={{
              ...customTransition,
              gestureEnabled: false, // Disable swipe back gesture
            }}
          />
          <Stack.Screen name="Pumpfun" component={PumpfunScreen} />
          <Stack.Screen name="LaunchedTokens" component={LaunchedTokensScreen} />
          <Stack.Screen name="TokenMill" component={TokenMillScreen} />
          <Stack.Screen name="NftScreen" component={NftScreen} />
          <Stack.Screen name="PumpSwap" component={PumpSwapScreen} />
          <Stack.Screen name="MercuroScreen" component={MercuroScreen} />
          <Stack.Screen name="LaunchlabsScreen" component={LaunchlabsScreen} />
          <Stack.Screen name="MeteoraScreen" component={MeteoraScreen} />
          <Stack.Screen name="HomeScreen" component={HomeScreen} />
          <Stack.Screen name="HistoryScreen" component={HistoryScreen} />
          <Stack.Screen name="SearchScreen" component={SearchScreen} />
          <Stack.Screen name="WalletScreen" component={WalletScreen} />
          <Stack.Screen name="OnrampScreen" component={OnrampScreen} />
          <Stack.Screen name="WebViewScreen" component={WebViewScreen} />
          <Stack.Screen name="DeleteAccountConfirmationScreen" component={DeleteAccountConfirmationScreen} />
          <Stack.Screen name="SwapScreen" component={SwapScreen} />
          <Stack.Screen name="QrScannerScreen" component={QrScannerScreen} />
          <Stack.Screen name="SendFundsScreen" component={SendFundsScreen} />
        </>
      );
    } else {
      return (
        <>
          <Stack.Screen
            name="IntroScreen"
            component={IntroScreen}
            options={{
              ...customTransition,
              gestureEnabled: false, // Disable swipe back gesture
            }}
          />
          <Stack.Screen
            name="LoginOptions"
            component={LoginScreen}
            options={{
              ...customTransition,
              gestureEnabled: false, // Disable swipe back gesture
            }}
          />
          {/* Still include MainTabs for navigation from IntroScreen if user is found to be logged in */}
          <Stack.Screen
            name="MainTabs"
            component={MainTabs}
            options={{
              ...customTransition,
              gestureEnabled: false, // Disable swipe back gesture
            }}
          />
        </>
      );
    }
  };

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        ...customTransition,
      }}
    >
      {PrivateStack()}
    </Stack.Navigator>
  );
}
