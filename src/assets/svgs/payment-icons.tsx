import React from 'react';
import { View, Text } from 'react-native';
import COLORS from '../colors';

// Simple placeholder components for payment method icons
export const CreditCardIcon = ({ size = 24, color = COLORS.white }) => (
  <View style={{
    width: size,
    height: size * 0.7,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: color,
    justifyContent: 'center',
    alignItems: 'center',
  }}>
    <View style={{
      width: size * 0.6,
      height: 2,
      backgroundColor: color,
      marginBottom: 2,
    }} />
    <View style={{
      width: size * 0.4,
      height: 2,
      backgroundColor: color,
    }} />
  </View>
);

export const ApplePayIcon = ({ size = 24, color = COLORS.white }) => (
  <View style={{
    width: size * 1.5,
    height: size,
    justifyContent: 'center',
    alignItems: 'center',
  }}>
    <Text style={{ 
      color: color, 
      fontSize: size * 0.6, 
      fontWeight: 'bold',
      letterSpacing: -1,
    }}>
      Pay
    </Text>
  </View>
);

export const GooglePayIcon = ({ size = 24, color = COLORS.white }) => (
  <View style={{
    width: size * 1.5,
    height: size,
    justifyContent: 'center',
    alignItems: 'center',
  }}>
    <Text style={{ 
      color: color, 
      fontSize: size * 0.6, 
      fontWeight: 'bold',
      letterSpacing: -1,
    }}>
      GPay
    </Text>
  </View>
); 