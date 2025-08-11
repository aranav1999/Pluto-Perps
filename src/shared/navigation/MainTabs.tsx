import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { View } from 'react-native';

import SwapScreen from '@/modules/swap/screens/SwapScreen';
import HomeScreen from '@/screens/Home/HomeScreen';
import HistoryScreen from '@/screens/History/HistoryScreen';
import SearchScreen from '@/screens/Search/SearchScreen';
import PerpsScreen from '@/screens/perps/PerpsScreen';
import CustomTabBar from './MainTabBar/CustomTabBar';
import COLORS from '@/assets/colors';

const Tab = createBottomTabNavigator();

export default function MainTabs() {
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.backgroundHomeScreen }}>
      <Tab.Navigator
        initialRouteName="Home"
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: false,
          lazy: true,
        }}
        tabBar={(props) => <CustomTabBar {...props} />}
        backBehavior="none"
      >
        <Tab.Screen name="Home" component={HomeScreen} />
        <Tab.Screen name="Perps" component={PerpsScreen} />
        <Tab.Screen name="Swap" component={SwapScreen} />
        <Tab.Screen name="History" component={HistoryScreen} />
        <Tab.Screen name="Search" component={SearchScreen} />
      </Tab.Navigator>
    </View>
  );
}
