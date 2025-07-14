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
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import COLORS from '@/assets/colors';

interface CustomToastProps {
  isVisible: boolean;
  message: string;
  isError?: boolean;
  isSuccess?: boolean; // Add success state
  onHide?: () => void;
  showLoading?: boolean;
  autoHide?: boolean;
}

const CustomToast: React.FC<CustomToastProps> = ({
  isVisible,
  message,
  isError = false,
  isSuccess = false, // Add success prop
  onHide,
  showLoading = false,
  autoHide = true,
}) => {
  const translateY = useRef(new Animated.Value(-200)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.8)).current;
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const { top } = useSafeAreaInsets();
  const [isRendered, setIsRendered] = useState(false);

  // Shimmer animation for loading state
  useEffect(() => {
    if (showLoading) {
      const shimmerAnimation = Animated.loop(
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: true,
        })
      );

      const pulseAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.05,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      );

      shimmerAnimation.start();
      pulseAnimation.start();

      return () => {
        shimmerAnimation.stop();
        pulseAnimation.stop();
      };
    }
  }, [showLoading]);

  useEffect(() => {
    if (isVisible) {
      setIsRendered(true);
      // Show toast with elegant easing animation
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0,
          duration: 500,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 500,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();

      // Auto hide after delay only if autoHide is true and not loading
      if (autoHide && !showLoading) {
        const timer = setTimeout(() => {
          onHide?.();
        }, 3000);

        return () => clearTimeout(timer);
      }
    } else {
      // Hide toast
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: -200,
          duration: 500,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 0.8,
          duration: 500,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(() => {
        setIsRendered(false);
      });
    }
  }, [isVisible, showLoading, autoHide, onHide]);

  // Shimmer interpolation for loading effect
  const shimmerTranslateX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-300, 300],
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
      return [COLORS.brandPrimary, COLORS.brandPrimaryMedium, COLORS.brandPrimary];
    }
    if (isError) {
      return ['#FF6B6B', '#FF5252', '#FF3B30'];
    }
    if (isSuccess) {
      return ['#00C851', '#007E33', '#00C851']; // Brighter green for success
    }
    return ['#4ECDC4', '#44A08D', '#2ECC71']; // Default teal/green
  };

  return (
    <Animated.View
      style={[
        styles.container,
        {
          top: top + 15,
          opacity,
          transform: [{ translateY }, { scale: showLoading ? pulseAnim : scale }],
        },
      ]}
    >
      {/* Blur background */}
      <BlurView intensity={20} style={styles.blurContainer}>
        {/* Main gradient background */}
        <LinearGradient
          colors={getGradientColors()}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.gradientContainer}
        >
          {/* Shimmer overlay for loading state */}
          {showLoading && (
            <Animated.View
              style={[
                styles.shimmerOverlay,
                {
                  transform: [{ translateX: shimmerTranslateX }],
                },
              ]}
            >
              <LinearGradient
                colors={[
                  'transparent',
                  'rgba(255, 255, 255, 0.3)',
                  'rgba(255, 255, 255, 0.6)',
                  'rgba(255, 255, 255, 0.3)',
                  'transparent',
                ]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFillObject}
              />
            </Animated.View>
          )}

          {/* Content */}
          <View style={styles.content}>
            {renderIcon()}
            <View style={styles.textContainer}>
              <Text style={styles.message}>{message}</Text>
              {showLoading && (
                <>
                  <View style={styles.loadingDots}>
                    <Animated.View style={[styles.dot, { opacity: shimmerAnim }]} />
                    <Animated.View
                      style={[
                        styles.dot,
                        {
                          opacity: shimmerAnim.interpolate({
                            inputRange: [0, 0.5, 1],
                            outputRange: [0.3, 1, 0.3],
                          }),
                        },
                      ]}
                    />
                    <Animated.View
                      style={[
                        styles.dot,
                        {
                          opacity: shimmerAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.3, 1],
                          }),
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.subMessage}>
                    It usually takes a bit of time to confirm the order.
                  </Text>
                </>
              )}
            </View>
          </View>

          {/* Border glow effect */}
          <View style={styles.borderGlow} />
        </LinearGradient>
      </BlurView>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9999,
  },
  blurContainer: {
    borderRadius: 20,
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
    paddingVertical: 14,
    paddingHorizontal: 18,
    position: 'relative',
    overflow: 'hidden',
  },
  shimmerOverlay: {
    position: 'absolute',
    top: 0,
    left: '-50%',
    right: '-50%',
    bottom: 0,
    width: '200%',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 2,
  },
  iconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  successIcon: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  errorIcon: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  iconText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
  textContainer: {
    flex: 1,
    alignItems: 'flex-start',
  },
  message: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  subMessage: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 13,
    fontWeight: '400',
    marginTop: 4,
  },
  loadingDots: {
    flexDirection: 'row',
    marginTop: 4,
    gap: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
  },
  borderGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    pointerEvents: 'none',
  },
});

export default CustomToast; 