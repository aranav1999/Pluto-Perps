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
import { updateManager } from '../services/updateManager';

interface CustomToastProps {
  isVisible: boolean;
  message: string;
  isError?: boolean;
  isSuccess?: boolean;
  onHide?: () => void;
  autoHide?: boolean;
  marketLogo?: string;
  // ✅ NEW: Multi-toast support
  stackIndex?: number;
  stackScale?: number;
  animationDelay?: number;
}

const CustomToast: React.FC<CustomToastProps> = ({
  isVisible,
  message,
  isError = false,
  isSuccess = false,
  onHide,
  autoHide = true,
  marketLogo,
  // ✅ NEW: Multi-toast support
  stackIndex = 0,
  stackScale = 1,
  animationDelay = 0,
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
      // Trigger light haptic feedback when toast appears (only for primary toast)
      if (stackIndex === 0) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      
      // ✅ STAGGER: Delay animation for smooth sequential entrance
      const startAnimation = () => {
        // ✅ ULTRA-SMOOTH: Enhanced spring-like entrance animation
        Animated.parallel([
          Animated.spring(translateY, {
            toValue: 0,
            useNativeDriver: true,
            damping: 20,
            mass: 0.8,
            stiffness: 200,
            overshootClamping: false,
            restDisplacementThreshold: 0.01,
            restSpeedThreshold: 0.01,
          }),
          Animated.timing(opacity, {
            toValue: 1,
            duration: 350,
            easing: Easing.bezier(0.25, 0.46, 0.45, 0.94), // easeOutQuart for ultra-smooth
            useNativeDriver: true,
          }),
          Animated.spring(scale, {
            toValue: stackScale, // ✅ NEW: Use provided stack scale
            useNativeDriver: true,
            damping: 18,
            mass: 0.7,
            stiffness: 180,
            overshootClamping: false,
            restDisplacementThreshold: 0.01,
            restSpeedThreshold: 0.01,
          }),
        ]).start();
      };

      // ✅ STAGGER: Apply delay for sequential entrance
      if (animationDelay > 0) {
        setTimeout(startAnimation, animationDelay);
      } else {
        startAnimation();
      }

      // Auto hide after delay if autoHide is true
      if (autoHide) {
        const timer = setTimeout(() => {
          onHide?.();
        }, 5000);

        return () => clearTimeout(timer);
      }
    } else {
      // ✅ ULTRA-SMOOTH: Enhanced exit animation with spring physics
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: -120, // Reduced exit distance for smoother feel
          useNativeDriver: true,
          damping: 15,
          mass: 0.6,
          stiffness: 250,
          overshootClamping: true, // No overshoot on exit
          restDisplacementThreshold: 0.01,
          restSpeedThreshold: 0.01,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 300, // Faster fade for snappier feel
          easing: Easing.bezier(0.55, 0.085, 0.68, 0.53), // easeInQuart for smooth exit
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 0.85, // Less dramatic scale change
          useNativeDriver: true,
          damping: 12,
          mass: 0.5,
          stiffness: 300,
          overshootClamping: true,
          restDisplacementThreshold: 0.01,
          restSpeedThreshold: 0.01,
        }),
      ]).start(() => {
        setIsRendered(false);
      });
    }
  }, [isVisible, autoHide, onHide, stackIndex, stackScale, animationDelay]);


  // Check if this is an update notification
  const isUpdateNotification = message.includes('update available') || message.includes('Update ready') || message.includes('Tap to update') || message.includes('Tap to restart');

  // Handle tap for update notifications
  const handleToastPress = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    if (isUpdateNotification) {
      const currentState = updateManager.getState();
      
      // Always try to apply update when user taps - let the updateManager handle the logic
      try {
        // First try to download if needed
        if (currentState.isUpdateAvailable && !currentState.isUpdatePending) {
          await updateManager.downloadUpdate();
          // Wait a moment for download to complete
          setTimeout(() => {
            updateManager.applyUpdate();
          }, 1000);
        } else {
          // Apply update immediately
          await updateManager.applyUpdate();
        }
      } catch (error) {
        // If anything fails, try a force restart
        await updateManager.applyUpdate();
      }
      
      // Don't hide toast - let the app restart handle it
      return;
    }
    
    onHide?.();
  };

  // Icon component based on state
  const renderIcon = () => {
    // Special icons for update notifications
    if (isUpdateNotification) {
      if (message.includes('Update ready') || message.includes('Tap to restart')) {
        return (
          <View style={[styles.iconContainer, styles.updateReadyIcon]}>
            <Text style={[styles.updateIconText]}>✓</Text>
          </View>
        );
      } else {
        return (
          <View style={[styles.iconContainer, styles.updateAvailableIcon]}>
            <Text style={[styles.updateIconText]}>↓</Text>
          </View>
        );
      }
    }

    // If market logo is provided, show it
    if (marketLogo) {
      const isSvg = typeof marketLogo === 'string' && marketLogo.toLowerCase().endsWith('.svg');
      return (
        <View style={[styles.iconContainer, styles.tokenLogoContainer]}>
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
    if (isUpdateNotification) {
      // Always use neon green for update notifications
      return COLORS.neonGreen;
    }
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
        // ✅ NEW: Remove top positioning when used in MultiToastManager
        stackIndex === undefined && { top: top + 15 },
        {
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
      pointerEvents="box-none"
    >
      {/* Simple solid background */}
      <TouchableOpacity
        style={[styles.touchableContainer, { backgroundColor: getBackgroundColor() }]}
        onPress={handleToastPress}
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
          {isUpdateNotification && (
            <View style={styles.tapIndicator}>
              <Text style={styles.tapText}>TAP</Text>
            </View>
          )}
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
    borderRadius: 24, // More rounded for sleek look
    paddingVertical: 14, // Slightly more padding for better proportions
    paddingHorizontal: 20, // Better horizontal padding
    minHeight: 56, // Slightly taller for better proportions
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 }, // More pronounced shadow
        shadowOpacity: 0.15, // Slightly stronger shadow
        shadowRadius: 8, // Larger shadow radius for depth
      },
      android: {
        elevation: 12, // Higher elevation for more depth
      },
    }),
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 28, // Slightly larger for better proportion
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.background, // Dark circle for contrast
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12, // Better spacing
  },
  successIcon: {
    backgroundColor: COLORS.background,
  },
  errorIcon: {
    backgroundColor: COLORS.white,
  },
  updateAvailableIcon: {
    backgroundColor: COLORS.white,
  },
  updateReadyIcon: {
    backgroundColor: COLORS.white,
  },
  iconText: {
    fontSize: 11, // Slightly smaller for proportional look
    fontWeight: 'bold',
  },
  updateIconText: {
    fontSize: 14,
    fontWeight: '900',
    color: COLORS.background,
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
    width: 24, // Match reduced icon container size
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.background, // Fallback background
  },
  tapIndicator: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    marginLeft: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  tapText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.background,
    letterSpacing: 0.8,
  },
});

export default CustomToast; 