import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Text,
  View,
  StyleSheet,
  Platform,
  Easing,
  TouchableOpacity,
  Image,
} from 'react-native';
import { SvgUri } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import COLORS from '@/assets/colors';
import { Z_INDEX_LAYERS } from '@/shared/config/zIndexLayers';

interface CustomToastProps {
  isVisible: boolean;
  message: string;
  isError?: boolean;
  isSuccess?: boolean;
  onHide?: () => void;
  autoHide?: boolean;
  marketLogo?: string;
}

const CustomToast: React.FC<CustomToastProps> = ({
  isVisible,
  message,
  isError = false,
  isSuccess = false,
  onHide,
  autoHide = true,
  marketLogo,
}) => {
  const translateY = useRef(new Animated.Value(-200)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.8)).current;
  const { top } = useSafeAreaInsets();
  const [isRendered, setIsRendered] = useState(false);

  // Debug logging
  useEffect(() => {
    console.log('📱 CustomToast props updated:', {
      isVisible,
      message,
      isError,
      isSuccess,
      autoHide,
      marketLogo
    });

    if (isVisible) {
      console.log('👁️ CustomToast becoming visible with state:', {
        isError,
        isSuccess,
        marketLogo,
        message: message.substring(0, 50) + (message.length > 50 ? '...' : '')
      });
    }
  }, [isVisible, message, isError, isSuccess, autoHide, marketLogo]);

  // Track visibility state changes
  useEffect(() => {
    if (isVisible) {
      console.log('🟢 CustomToast is now VISIBLE');
    } else {
      console.log('🔴 CustomToast is now HIDDEN');
    }
  }, [isVisible]);

  // Track rendering state
  useEffect(() => {
    console.log('🎨 CustomToast render state:', {
      isRendered,
      isVisible,
      willRender: isRendered && isVisible
    });
  }, [isRendered, isVisible]);


  useEffect(() => {
    if (isVisible) {
      setIsRendered(true);
      // Trigger light haptic feedback when toast appears
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      // Show toast with elegant easing animation
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0,
          duration: 400,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 400,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();

      // Auto hide after delay if autoHide is true
      if (autoHide) {
        const timer = setTimeout(() => {
          onHide?.();
        }, 5000);

        return () => clearTimeout(timer);
      }
    } else {
      // Hide toast
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: -200,
          duration: 400,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 0.8,
          duration: 400,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(() => {
        setIsRendered(false);
      });
    }
  }, [isVisible, autoHide, onHide]);


  // Icon component based on state
  const renderIcon = () => {
    // If market logo is provided, show it
    if (marketLogo) {
      const isSvg = typeof marketLogo === 'string' && marketLogo.toLowerCase().endsWith('.svg');
      return (
        <View style={[styles.iconContainer, styles.tokenLogoContainer]}>
          {isSvg ? (
            <SvgUri uri={marketLogo} width={28} height={28} />
          ) : (
            <Image
              source={{ uri: marketLogo }}
              style={styles.marketLogo}
              resizeMode="cover"
            />
          )}
        </View>
      );
    }

    if (isError) {
      return (
        <View style={[styles.iconContainer, styles.errorIcon]}>
          <Text style={[styles.iconText, { color: COLORS.errorRed }]}>✕</Text>
        </View>
      );
    }

    if (isSuccess) {
      return (
        <View style={[styles.iconContainer, styles.successIcon]}>
          <Text style={[styles.iconText, { color: COLORS.neonGreen }]}>✓</Text>
        </View>
      );
    }

    // Default success icon
    return (
      <View style={[styles.iconContainer, styles.successIcon]}>
        <Text style={[styles.iconText, { color: COLORS.neonGreen }]}>✓</Text>
      </View>
    );
  };

  if (!isRendered) return null;

  // Background colors based on state
  const getBackgroundColor = (): string => {
    if (isError) {
      return COLORS.errorRed;
    }
    if (isSuccess) {
      return COLORS.neonGreen;
    }
    return COLORS.neonGreen; // Default to neon green
  };

  return (
    <Animated.View
      style={[
        styles.container,
        {
          top: top + 15,
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
      pointerEvents="box-none"
    >
      {/* Simple solid background */}
      <TouchableOpacity
        style={[styles.touchableContainer, { backgroundColor: getBackgroundColor() }]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onHide?.();
        }}
        activeOpacity={0.9}
      >
        {/* Content */}
        <View style={styles.content}>
          {renderIcon()}
          <View style={styles.textContainer}>
            <Text style={[styles.message, { color: isError ? COLORS.white : COLORS.background }]}>
              {message}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    // Ensure toast is always above tab bar, drawers, and other overlays
    zIndex: Z_INDEX_LAYERS.TAB_BAR_MAX + 1,
  },
  touchableContainer: {
    borderRadius: 24, // More rounded corners like the image
    paddingVertical: 16,
    paddingHorizontal: 20,
    minHeight: 56,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 8,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.background, // Dark circle for contrast
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  successIcon: {
    backgroundColor: COLORS.background,
  },
  errorIcon: {
    backgroundColor: COLORS.white,
  },
  iconText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  textContainer: {
    flex: 1,
    alignItems: 'flex-start',
  },
  message: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  tokenLogoContainer: {
    backgroundColor: 'transparent', // No background for token logos
    borderWidth: 0,
  },
  marketLogo: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.background, // Fallback background
  },
});

export default CustomToast; 