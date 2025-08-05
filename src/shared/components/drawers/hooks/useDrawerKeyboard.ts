/**
 * Keyboard handling for drawer components
 * Provides consistent keyboard avoidance behavior
 */

import { useEffect, useRef, useState } from 'react';
import { Animated, Keyboard, Platform } from 'react-native';
import { DRAWER_CONFIG } from '../utils/drawerConstants';
import { UseDrawerKeyboardReturn } from '../types/DrawerTypes';

interface UseDrawerKeyboardProps {
  visible: boolean;
  enabled?: boolean;
}

export const useDrawerKeyboard = ({
  visible,
  enabled = true,
}: UseDrawerKeyboardProps): UseDrawerKeyboardReturn => {
  const keyboardOffset = useRef(new Animated.Value(0)).current;
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useEffect(() => {
    if (!visible || !enabled) return;

    const keyboardWillShow = (e: any) => {
      setIsKeyboardVisible(true);
      const keyboardHeight = e.endCoordinates.height;
      
      Animated.timing(keyboardOffset, {
        toValue: -keyboardHeight * 0.5, // Offset by half of keyboard height
        duration: e.duration || 250,
        useNativeDriver: true,
      }).start();
    };

    const keyboardWillHide = (e: any) => {
      setIsKeyboardVisible(false);
      
      Animated.timing(keyboardOffset, {
        toValue: 0,
        duration: e.duration || 250,
        useNativeDriver: true,
      }).start();
    };

    // Use appropriate events for iOS and Android
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showListener = Keyboard.addListener(showEvent, keyboardWillShow);
    const hideListener = Keyboard.addListener(hideEvent, keyboardWillHide);

    return () => {
      showListener?.remove();
      hideListener?.remove();
      
      // Reset keyboard offset when component unmounts
      keyboardOffset.setValue(0);
      setIsKeyboardVisible(false);
    };
  }, [visible, enabled, keyboardOffset]);

  return {
    keyboardOffset,
    isKeyboardVisible,
  };
};