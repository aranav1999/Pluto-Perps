import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Text,
  View,
  StyleSheet,
  Platform,
  Dimensions,
  ActivityIndicator,
  Easing,
  Modal,
  TouchableOpacity,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import COLORS from '@/assets/colors';

interface CustomToastProps {
  isVisible: boolean;
  message: string;
  isError?: boolean;
  isSuccess?: boolean;
  onHide?: () => void;
  showLoading?: boolean;
  autoHide?: boolean;
}

const CustomToast: React.FC<CustomToastProps> = ({
  isVisible,
  message,
  isError = false,
  isSuccess = false,
  onHide,
  showLoading = false,
  autoHide = true,
}) => {
  const translateY = useRef(new Animated.Value(-200)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.8)).current;
  const textShimmerAnim = useRef(new Animated.Value(0)).current;
  const dotsAnim = useRef(new Animated.Value(0)).current;
  const { top } = useSafeAreaInsets();
  const [isRendered, setIsRendered] = useState(false);

  // Debug logging
  useEffect(() => {
    console.log('📱 CustomToast props updated:', {
      isVisible,
      message,
      isError,
      isSuccess,
      showLoading,
      autoHide
    });
    
    if (isVisible) {
      console.log('👁️ CustomToast becoming visible with state:', {
        isError,
        isSuccess,
        showLoading,
        message: message.substring(0, 50) + (message.length > 50 ? '...' : '')
      });
    }
  }, [isVisible, message, isError, isSuccess, showLoading, autoHide]);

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

  // Simple text shimmer animation for loading state
  useEffect(() => {
    if (showLoading) {
      const textShimmerAnimation = Animated.loop(
        Animated.timing(textShimmerAnim, {
          toValue: 1,
          duration: 1200,
          useNativeDriver: true,
        })
      );

      const dotsAnimation = Animated.loop(
        Animated.timing(dotsAnim, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: true,
        })
      );

      textShimmerAnimation.start();
      dotsAnimation.start();

      return () => {
        textShimmerAnimation.stop();
        dotsAnimation.stop();
      };
    } else {
      // ✅ FIX: Reset animations when loading stops
      textShimmerAnim.setValue(0);
      dotsAnim.setValue(0);
    }
  }, [showLoading, textShimmerAnim, dotsAnim]);

  useEffect(() => {
    if (isVisible) {
      setIsRendered(true);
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

      // Auto hide after delay only if autoHide is true and not loading
      if (autoHide && !showLoading) {
        const timer = setTimeout(() => {
          onHide?.();
        }, 5000); // Increased to 10 seconds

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
  }, [isVisible, showLoading, autoHide, onHide]);

  // Text shimmer interpolation for subtle loading effect
  const textShimmerOpacity = textShimmerAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.6, 1],
  });

  // Simple dots animation
  const dot1Opacity = dotsAnim.interpolate({
    inputRange: [0, 0.33, 0.66, 1],
    outputRange: [0.3, 1, 0.3, 0.3],
  });

  const dot2Opacity = dotsAnim.interpolate({
    inputRange: [0, 0.33, 0.66, 1],
    outputRange: [0.3, 0.3, 1, 0.3],
  });

  const dot3Opacity = dotsAnim.interpolate({
    inputRange: [0, 0.33, 0.66, 1],
    outputRange: [0.3, 0.3, 0.3, 1],
  });

  // Icon component based on state
  const renderIcon = () => {
    if (showLoading) {
      return (
        <View style={styles.iconContainer}>
          <ActivityIndicator
            size="small"
            color={COLORS.white}
          />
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

    // Default success icon when no error and no loading
    return (
      <View style={[styles.iconContainer, styles.successIcon]}>
        <Text style={styles.iconText}>✓</Text>
      </View>
    );
  };

  if (!isRendered) return null;

  // Gradient colors based on state
  const getGradientColors = (): [string, string, ...string[]] => {
    if (showLoading) {
      return [COLORS.brandPrimary, COLORS.brandPrimaryMedium];
    }
    if (isError) {
      return ['#FF6B6B', '#FF5252'];
    }
    if (isSuccess) {
      return ['#00C851', '#007E33'];
    }
    return ['#4ECDC4', '#44A08D'];
  };

  return (
    <Modal
      transparent
      visible={isRendered}
      statusBarTranslucent
      animationType="none"
      pointerEvents={isVisible ? "box-none" : "none"}
    >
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
          onPress={onHide}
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
                  <Animated.Text 
                    style={[
                      styles.message,
                      showLoading && { opacity: textShimmerOpacity }
                    ]}
                  >
                    {message}
                  </Animated.Text>
                  
                  {showLoading && (
                    <View style={styles.loadingDots}>
                      <Animated.View style={[styles.dot, { opacity: dot1Opacity }]} />
                      <Animated.View style={[styles.dot, { opacity: dot2Opacity }]} />
                      <Animated.View style={[styles.dot, { opacity: dot3Opacity }]} />
                    </View>
                  )}
                </View>
                
                {/* Close button */}
                <TouchableOpacity 
                  style={styles.closeButton}
                  onPress={onHide}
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
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    // No need for zIndex since we're using Modal which creates its own layer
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
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  gradientContainer: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  successIcon: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  errorIcon: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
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
    fontSize: 12, // Decreased from 14 to 12
    fontWeight: '600',
    lineHeight: 16, // Adjusted line height proportionally
  },
  loadingDots: {
    flexDirection: 'row',
    marginTop: 6,
    gap: 3,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
  },
  border: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    pointerEvents: 'none',
  },
  closeButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
  },
  closeButtonText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: 'bold',
    lineHeight: 12,
  },
});

export default CustomToast; 