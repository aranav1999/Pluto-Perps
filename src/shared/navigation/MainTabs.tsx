import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Platform, StyleSheet } from 'react-native';
import { BlurView } from 'expo-blur';
import { View } from 'react-native';

import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import homeAnimation from '@/assets/animation/home.json';
import historyAnimation from '@/assets/animation/history.json';

import AnimatedTabIcon from './AnimatedTabIcon';
import SwapScreen from '@/modules/swap/screens/SwapScreen';
import HomeScreen from '@/screens/Home/HomeScreen';
import HistoryScreen from '@/screens/History/HistoryScreen';
import SearchScreen from '@/screens/Search/SearchScreen';

const Tab = createBottomTabNavigator();

const iconStyle = {
  shadowColor: COLORS.black,
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.3,
  shadowRadius: 8,
  elevation: 6,
};

export default function MainTabs() {
  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarActiveTintColor: COLORS.brandPrimary,
        tabBarStyle: {
          paddingTop: Platform.OS === 'android' ? 5 : 10,
          backgroundColor: 'transparent',
          borderTopWidth: 0,
          position: 'absolute',
          elevation: 0,
          height: 75,
        },
        tabBarBackground: () => (
          <BlurView
            tint="dark"
            intensity={35}
            style={StyleSheet.absoluteFill}
          >
            <View style={styles.tabBarOverlay} />
          </BlurView>
        ),
      }}>
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarIcon: ({ focused, size }) => (
            <AnimatedTabIcon
              focused={focused}
              size={size * 1.3}
              icon={
                Icons.HomeIcon as React.ComponentType<{
                  width: number;
                  height: number;
                }>
              }
              iconSelected={
                Icons.HomeIconSelected as React.ComponentType<{
                  width: number;
                  height: number;
                }>
              }
              style={iconStyle}
              lottieSource={homeAnimation}
              useLottie={true}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Swap"
        component={SwapScreen}
        options={{
          tabBarIcon: ({ focused, size }) => (
            <AnimatedTabIcon
              focused={focused}
              size={size * 1}
              icon={
                Icons.SwapNavIcon as React.ComponentType<{
                  width: number;
                  height: number;
                }>
              }
              iconSelected={
                Icons.SwapNavIconSelected as React.ComponentType<{
                  width: number;
                  height: number;
                }>
              }
              style={iconStyle}
            />
          ),
        }}
      />
      <Tab.Screen
        name="History"
        component={HistoryScreen}
        options={{
          tabBarIcon: ({ focused, size }) => (
            <AnimatedTabIcon
              focused={focused}
              size={size * 2}
              icon={
                Icons.ClockIcon as React.ComponentType<{
                  width: number;
                  height: number;
                }>
              }
              iconSelected={
                Icons.ClockIconSelected as React.ComponentType<{
                  width: number;
                  height: number;
                }>
              }
              style={iconStyle}
              lottieSource={historyAnimation}
              useLottie={true}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Search"
        component={SearchScreen}
        options={{
          tabBarIcon: ({ focused, size }) => (
            <AnimatedTabIcon
              focused={focused}
              size={size * 1}
              icon={
                Icons.MagnifyingGlass as React.ComponentType<{
                  width: number;
                  height: number;
                }>
              }
              iconSelected={
                Icons.MagnifyingGlassSelected as React.ComponentType<{
                  width: number;
                  height: number;
                }>
              }
              style={iconStyle}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBarOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.background,
  }
});
