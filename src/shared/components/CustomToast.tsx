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
        <View style={styles.iconContainer}>
          {isSvg ? (
            <SvgUri uri={marketLogo} width={24} height={24} />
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
          <Text style={styles.iconText}>✕</Text>
        </View>
      );
    }

    if (isSuccess) {
      return (
        <View style={[styles.iconContainer, styles.successIcon]}>
          <Text style={styles.iconText}>✓</Text>
        </View>
      );
    }

    // Default success icon
    return (
      <View style={[styles.iconContainer, styles.successIcon]}>
        <Text style={styles.iconText}>✓</Text>
      </View>
    );
  };

  if (!isRendered) return null;

  // Gradient colors based on state
  const getGradientColors = (): [string, string, ...string[]] => {
    if (isError) {
      return [COLORS.lighterBackground, COLORS.brandPurpleBg, COLORS.errorRed + '60'];
    }
    if (isSuccess) {
      return [COLORS.lighterBackground, COLORS.brandPurpleBg, COLORS.successGreen + '60'];
    }
    return [COLORS.lighterBackground, COLORS.brandPurpleBg, COLORS.brandPrimary + '40'];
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
      {/* Blur background */}
      <TouchableOpacity
        style={styles.touchableContainer}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onHide?.();
        }}
        activeOpacity={0.9}
      >
        <BlurView intensity={15} style={styles.blurContainer}>
          {/* Main gradient background */}
          <LinearGradient
            colors={getGradientColors()}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.gradientContainer}
          >
            {/* Content */}
            <View style={styles.content}>
              {renderIcon()}
              <View style={styles.textContainer}>
                <Text style={styles.message}>
                  {message}
                </Text>
              </View>

              {/* Close button */}
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onHide?.();
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Text style={styles.closeButtonText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Subtle border */}
            <View style={styles.border} />
          </LinearGradient>
        </BlurView>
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
    flex: 1,
  },
  blurContainer: {
    borderRadius: 16,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.3,
        shadowRadius: 16,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  gradientContainer: {
    paddingVertical: 16,
    paddingHorizontal: 20,
    minHeight: 64,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  successIcon: {
    backgroundColor: COLORS.successGreen + '30',
  },
  errorIcon: {
    backgroundColor: COLORS.errorRed + '30',
  },
  iconText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: 'bold',
  },
  textContainer: {
    flex: 1,
    alignItems: 'flex-start',
  },
  message: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  marketLogo: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  border: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.brandPrimary + '30',
    pointerEvents: 'none',
  },
  closeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 16,
  },
  closeButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: 'bold',
    lineHeight: 14,
  },
});

export default CustomToast; 