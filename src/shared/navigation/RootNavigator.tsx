import React, { useEffect } from 'react';
import { createStackNavigator, TransitionPresets, StackNavigationOptions } from '@react-navigation/stack';
import { Easing } from 'react-native';
import { useSelector } from 'react-redux';
import { RootState } from '../state/store';
import { useDrawerContext } from '@/shared/contexts/DrawerContext';
import MainTabs from './MainTabs';
import { SendshotScreen } from '@/modules/sendshot';
import HomeScreen from '@/screens/Home/HomeScreen';
import HistoryScreen from '@/screens/History/HistoryScreen';
import SearchScreen from '@/screens/Search/SearchScreen';
import SendFundsScreen from '@/screens/SendFunds/SendFundsScreen';

import SwapScreen from '@/modules/swap/screens/SwapScreen';
import OnrampScreen from '@/modules/moonpay/screens/OnrampScreen';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { TokenInfo } from '@/modules/data-module';

import WalletScreen from '@/modules/moonpay/screens/WalletScreen';
import { DeleteAccountConfirmationScreen, IntroScreen, LoginScreen, InviteCodeScreen, WebViewScreen, QrScannerScreen, ReferralScreen, SettingsScreen } from '@/screens';
import UserInviteCodeScreen from '@/screens/UserInviteCodeScreen';
import ManageWalletScreen from '@/screens/Common/ManageWalletScreen';
import BrowserScreen from '@/screens/Common/BrowserScreen';
import WalletCustomizeScreen from '@/screens/Common/WalletCustomizeScreen';
import { StopLossScreen } from '@/screens/perps';
import LaunchedTokensScreen from '@/modules/sendshot/screens/LaunchedTokensScreen';

export type RootStackParamList = {
  IntroScreen: undefined;
  LoginOptions: undefined;
  InviteCodeScreen: undefined;
  UserInviteCodeScreen: undefined;
  MainTabs: undefined;
  CoinDetailPage: undefined;
  Blink: undefined;
  Pumpfun: undefined;
  Sendshot: undefined;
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
  BrowserScreen: { uri?: string };
  DeleteAccountConfirmationScreen: undefined;
  HomeScreen: {
    openSendModal?: boolean;
    recipientAddress?: string;
  };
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
  ReferralScreen: undefined;
  WalletCustomizeScreen: undefined;
  LeverageScreen: {
    isLong: boolean;
    selectedMarket: string;
    amount: string;
  };
  StopLossScreen: {
    marketIndex: number;
    currentPrice: number;
    positionSize: number;
    isLong: boolean;
    symbol: string;
    existingStopLoss?: number;
    existingTakeProfit?: number;
  };
  SettingsScreen: undefined;
  ManageWalletScreen: undefined;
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

// Ultra-smooth liquidy wipe animation for Browser Screen - Perfect blend
const liquidWipeTransition: StackNavigationOptions = {
  cardStyleInterpolator: ({ current, layouts }) => {
    // Silky smooth horizontal slide
    const translateX = current.progress.interpolate({
      inputRange: [0, 0.2, 1],
      outputRange: [layouts.screen.width * 0.3, layouts.screen.width * 0.1, 0],
      extrapolate: 'clamp',
    });

    // Subtle scale for organic feel
    const scale = current.progress.interpolate({
      inputRange: [0, 0.6, 1],
      outputRange: [0.96, 0.98, 1],
      extrapolate: 'clamp',
    });

    // Ultra-smooth opacity progression
    const opacity = current.progress.interpolate({
      inputRange: [0, 0.15, 0.4, 1],
      outputRange: [0, 0.3, 0.85, 1],
      extrapolate: 'clamp',
    });

    // Subtle blur effect for liquid feel
    const borderRadius = current.progress.interpolate({
      inputRange: [0, 0.3, 1],
      outputRange: [20, 8, 0],
      extrapolate: 'clamp',
    });

    return {
      cardStyle: {
        transform: [
          { translateX },
          { scale },
        ],
        opacity,
        borderRadius,
        shadowOpacity: current.progress.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [0, 0.1, 0],
          extrapolate: 'clamp',
        }),
        shadowRadius: 20,
        shadowColor: '#3AC1E1',
        elevation: 8,
      },
    };
  },
  transitionSpec: {
    open: {
      animation: 'timing',
      config: {
        duration: 400, // Faster, more responsive
        easing: Easing.out(Easing.bezier(0.165, 0.84, 0.44, 1)), // Ultra-smooth ease-out
      },
    },
    close: {
      animation: 'timing',
      config: {
        duration: 350, // Snappy close
        easing: Easing.in(Easing.bezier(0.4, 0, 0.6, 1)), // Smooth ease-in
      },
    },
  },
  gestureEnabled: true,
  gestureDirection: 'horizontal',
  gestureResponseDistance: 100, // More responsive gestures
};

export default function RootNavigator() {
  const isLoggedIn = useSelector((state: RootState) => state.auth.isLoggedIn);
  const dispatch = useAppDispatch();
  const { isDrawerVisible } = useDrawerContext();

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
          <Stack.Screen
            name="InviteCodeScreen"
            component={InviteCodeScreen}
            options={{
              ...customTransition,
              gestureEnabled: false, // Disable swipe back gesture
            }}
          />
          <Stack.Screen name="Pumpfun" component={SendshotScreen} />
          <Stack.Screen name="Sendshot" component={SendshotScreen} />
          <Stack.Screen name="HomeScreen" component={HomeScreen} />
          <Stack.Screen name="HistoryScreen" component={HistoryScreen} />
          <Stack.Screen name="SearchScreen" component={SearchScreen} />
          <Stack.Screen name="WalletScreen" component={WalletScreen} />
          <Stack.Screen name="OnrampScreen" component={OnrampScreen} />
          <Stack.Screen name="WebViewScreen" component={WebViewScreen} />
          <Stack.Screen
            name="BrowserScreen"
            component={BrowserScreen}
            options={liquidWipeTransition}
          />
          <Stack.Screen name="DeleteAccountConfirmationScreen" component={DeleteAccountConfirmationScreen} />
          <Stack.Screen name="SwapScreen" component={SwapScreen} />
          <Stack.Screen name="QrScannerScreen" component={QrScannerScreen} />
          <Stack.Screen name="SendFundsScreen" component={SendFundsScreen} />
          <Stack.Screen name="ReferralScreen" component={ReferralScreen} />
          <Stack.Screen name="WalletCustomizeScreen" component={WalletCustomizeScreen} />
          <Stack.Screen name="StopLossScreen" component={StopLossScreen} />
          <Stack.Screen
            name="LaunchedTokens"
            component={LaunchedTokensScreen}
            options={{
              ...TransitionPresets.SlideFromRightIOS,
              gestureEnabled: true,
            }}
          />
          <Stack.Screen
            name="SettingsScreen"
            component={SettingsScreen}
            options={{
              ...TransitionPresets.SlideFromRightIOS,
              gestureEnabled: true,
            }}
          />
          <Stack.Screen
            name="ManageWalletScreen"
            component={ManageWalletScreen}
            options={{
              ...TransitionPresets.SlideFromRightIOS,
              gestureEnabled: true,
            }}
          />
          <Stack.Screen
            name="UserInviteCodeScreen"
            component={UserInviteCodeScreen}
            options={{
              ...TransitionPresets.SlideFromRightIOS,
              gestureEnabled: true,
            }}
          />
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
          <Stack.Screen
            name="InviteCodeScreen"
            component={InviteCodeScreen}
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
        // Apply rounded corners and clipping to card only when drawer is visible
        cardStyle: {
          overflow: isDrawerVisible ? 'hidden' : 'visible',
          borderRadius: isDrawerVisible ? 18 : 0,
        },
      }}
    >
      {PrivateStack()}
    </Stack.Navigator>
  );
}
