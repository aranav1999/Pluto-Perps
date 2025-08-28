import React, { useState, useRef, useEffect, memo } from 'react';
import {
  View,
  Text,
  Animated,
  PanResponder,
  Dimensions,
  Easing,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import COLORS from '@/assets/colors';
import styles from './styles';
import SVGS from '@/assets/svgs';
import TokenImage from '@/shared/components/TokenImage';

interface FixedTradeSliderProps {
  amount: string;
  isLoadingBalance: boolean;
  disabled?: boolean;
  onLongPress: () => void;
  onShortPress: () => void;
  bottomOffset?: number; // dynamic bottom offset to sit above keyboard
  animationDurationMs?: number; // animate movement to sync with keyboard
  isKeyboardOpen?: boolean; // explicit keyboard state to snap instantly on close
  animatedBottom?: Animated.Value; // external animated bottom value to sync with global keyboard animation
  marketSymbol?: string; // symbol for perp market image in center
  marketTokenAddress?: string; // optional token address to help resolve image
}

const FixedTradeSlider: React.FC<FixedTradeSliderProps> = ({
  amount,
  isLoadingBalance,
  disabled = false,
  onLongPress,
  onShortPress,
  bottomOffset = 0,
  animationDurationMs,
  isKeyboardOpen,
  animatedBottom,
  marketSymbol,
  marketTokenAddress,
}) => {
  // Smoothly animate bottom offset to sync with keyboard
  const bottomAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (animatedBottom) return; // external animation provided; skip internal
    // Snap instantly when keyboard closes (offset 0), animate when opening/moving
    const defaultDuration = typeof animationDurationMs === 'number'
      ? Math.max(100, Math.min(animationDurationMs, 400))
      : (Platform.OS === 'ios' ? 250 : 0);

    bottomAnim.stopAnimation();

    // Prefer the boolean signal to eliminate any race with height updates
    if (isKeyboardOpen === false || bottomOffset === 0) {
      // Immediate snap for ultra-fast close
      bottomAnim.setValue(0);
      return;
    }

    Animated.timing(bottomAnim, {
      toValue: bottomOffset,
      duration: defaultDuration,
      easing: Easing.out(Easing.ease),
      useNativeDriver: false,
    }).start();
  }, [bottomOffset, isKeyboardOpen, animationDurationMs, bottomAnim, animatedBottom]);
  // Slider state and animations
  const [sliderAnimation] = useState(new Animated.Value(0));
  const [isSliding, setIsSliding] = useState(false);
  const [dragDirection, setDragDirection] = useState<'long' | 'short' | null>(null);

  // Haptic feedback tracking
  const lastHapticDirection = useRef<'left' | 'right' | null>(null);
  const hapticThreshold = useRef(15); // Reduced for more responsive haptic feedback

  // Liquid animation refs
  const liquidAnim1 = useRef(new Animated.Value(0)).current;
  const liquidAnim2 = useRef(new Animated.Value(0)).current;
  const liquidAnim3 = useRef(new Animated.Value(0)).current;

  // Handle border animation
  const borderColorAnim = useRef(new Animated.Value(0)).current;

  // Background gradient animations
  const leftGradientProgress = useRef(new Animated.Value(0)).current;
  const rightGradientProgress = useRef(new Animated.Value(0)).current;

  // Text fade animations
  const shortTextOpacity = useRef(new Animated.Value(1)).current;
  const longTextOpacity = useRef(new Animated.Value(1)).current;

  // Arrow shimmer animations
  const leftArrowShimmer = useRef(new Animated.Value(0)).current;
  const rightArrowShimmer = useRef(new Animated.Value(0)).current;
  const arrowsOpacity = useRef(new Animated.Value(1)).current;

  const screenWidth = Dimensions.get('window').width;
  const sliderWidth = screenWidth - 64; // Account for padding
  const dragThreshold = sliderWidth * 0.25; // Reduced to 25% for much easier triggering

  const isDisabled = !amount || parseFloat(amount) <= 0 || isLoadingBalance || disabled;

  // Start shimmer animations
  React.useEffect(() => {
    if (!isSliding && !isDisabled) {
      // Left arrow shimmer
      const leftShimmerAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(leftArrowShimmer, {
            toValue: 1,
            duration: 1500,
            useNativeDriver: true,
          }),
          Animated.timing(leftArrowShimmer, {
            toValue: 0,
            duration: 1500,
            useNativeDriver: true,
          }),
        ])
      );

      // Right arrow shimmer (offset by 750ms for alternating effect)
      const rightShimmerAnimation = Animated.loop(
        Animated.sequence([
          Animated.delay(750),
          Animated.timing(rightArrowShimmer, {
            toValue: 1,
            duration: 1500,
            useNativeDriver: true,
          }),
          Animated.timing(rightArrowShimmer, {
            toValue: 0,
            duration: 1500,
            useNativeDriver: true,
          }),
        ])
      );

      leftShimmerAnimation.start();
      rightShimmerAnimation.start();

      return () => {
        leftShimmerAnimation.stop();
        rightShimmerAnimation.stop();
      };
    }
  }, [isSliding, isDisabled, leftArrowShimmer, rightArrowShimmer]);

  // Start liquid animations
  React.useEffect(() => {
    const createLiquidAnimation = (animValue: Animated.Value, delay: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(animValue, {
            toValue: 1,
            duration: 4000 + Math.random() * 2000,
            useNativeDriver: true,
          }),
          Animated.timing(animValue, {
            toValue: 0,
            duration: 4000 + Math.random() * 2000,
            useNativeDriver: true,
          }),
        ]),
      );
    };

    const anim1 = createLiquidAnimation(liquidAnim1, 0);
    const anim2 = createLiquidAnimation(liquidAnim2, 1500);
    const anim3 = createLiquidAnimation(liquidAnim3, 3000);

    const animationGroup = Animated.parallel([anim1, anim2, anim3]);
    animationGroup.start();

    return () => {
      animationGroup.stop();
    };
  }, [liquidAnim1, liquidAnim2, liquidAnim3]);

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, gestureState) => {
      // More sensitive movement detection for smoother start
      return Math.abs(gestureState.dx) > 2 || Math.abs(gestureState.dy) > 2;
    },

    onPanResponderGrant: () => {
      console.log('🎯 Slider drag started', { amount, isLoadingBalance, disabled });
      if (!amount || parseFloat(amount) <= 0 || isLoadingBalance || disabled) {
        console.log('❌ Slider blocked - invalid conditions');
        return;
      }
      setIsSliding(true);
      console.log('✅ Slider ready for drag');

      // Reset haptic tracking when starting a new drag
      lastHapticDirection.current = null;

      // Fade out arrows when dragging starts - faster for more responsive feel
      Animated.timing(arrowsOpacity, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start();
    },

    onPanResponderMove: (_, gestureState) => {
      if (!amount || parseFloat(amount) <= 0 || isLoadingBalance || disabled) return;

      const { dx } = gestureState;
      // Simple direct mapping - no position tracking needed
      const normalizedDx = Math.max(-sliderWidth / 2, Math.min(sliderWidth / 2, dx));

      // Always update slider position immediately for smooth movement
      sliderAnimation.setValue(normalizedDx);

      // Calculate progress for gradients (0 to 1)
      const progress = Math.min(Math.abs(normalizedDx) / (sliderWidth / 2), 1);

      // More sensitive border color transition (changes sooner)
      const borderSensitivity = sliderWidth / 3; // More sensitive than sliderWidth / 2
      const borderValue = Math.max(-1, Math.min(1, normalizedDx / borderSensitivity));
      borderColorAnim.setValue(borderValue);

      // Haptic feedback for direction changes
      if (Math.abs(dx) > hapticThreshold.current) {
        const currentDirection = dx > 0 ? 'right' : 'left';

        if (lastHapticDirection.current !== currentDirection) {
          // Trigger medium intensity haptic feedback when changing direction
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          lastHapticDirection.current = currentDirection;
        }
      }

      // Update direction for triggering actions - more sensitive for smoother UX
      if (dx > 5) {
        setDragDirection('long');
      } else if (dx < -5) {
        setDragDirection('short');
      }

      // Simple binary logic - eliminates center glitches
      if (normalizedDx >= 0) {
        // Moving right or at center - show green gradient on left, fade short text
        leftGradientProgress.setValue(progress * 0.8);
        rightGradientProgress.setValue(0);
        shortTextOpacity.setValue(Math.max(0, 1 - progress));
        longTextOpacity.setValue(1);
      } else {
        // Moving left - show red gradient on right, fade long text
        rightGradientProgress.setValue(progress * 0.8);
        leftGradientProgress.setValue(0);
        longTextOpacity.setValue(Math.max(0, 1 - progress));
        shortTextOpacity.setValue(1);
      }
    },

    onPanResponderRelease: (_, gestureState) => {
      console.log('🏁 Slider drag ended', {
        amount,
        isLoadingBalance,
        disabled,
        dx: gestureState.dx,
        dragDirection,
        dragThreshold
      });

      // Fade arrows back in when dragging ends - smoother timing
      Animated.timing(arrowsOpacity, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }).start();

      Animated.timing(borderColorAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: false,
      }).start();

      // Reset gradient animations
      Animated.parallel([
        Animated.timing(leftGradientProgress, {
          toValue: 0,
          duration: 300,
          useNativeDriver: false,
        }),
        Animated.timing(rightGradientProgress, {
          toValue: 0,
          duration: 300,
          useNativeDriver: false,
        }),
        // Reset text opacity animations
        Animated.timing(shortTextOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(longTextOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();

      if (!amount || parseFloat(amount) <= 0 || isLoadingBalance || disabled) {
        console.log('❌ Release blocked - invalid conditions');
        return;
      }

      const { dx, vx } = gestureState;
      // Consider both distance and velocity for more natural triggering
      const distanceTrigger = Math.abs(dx) >= dragThreshold;
      const velocityTrigger = Math.abs(vx) > 0.5; // High velocity swipe
      const shouldTrigger = distanceTrigger || velocityTrigger;

      console.log('🎯 Trigger check:', {
        shouldTrigger,
        absDx: Math.abs(dx),
        velocity: Math.abs(vx),
        threshold: dragThreshold,
        distanceTrigger,
        velocityTrigger
      });

      if (shouldTrigger && dragDirection === 'long' && dx > 0) {
        console.log('🚀 LONG ACTION TRIGGERED!');
        // Trigger success haptic feedback
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        onLongPress(); // Action is now instant
        // Animate slider back to center with spring for smoother feel
        Animated.spring(sliderAnimation, {
          toValue: 0,
          tension: 100,
          friction: 8,
          useNativeDriver: false,
        }).start();
      } else if (shouldTrigger && dragDirection === 'short' && dx < 0) {
        console.log('📉 SHORT ACTION TRIGGERED!');
        // Trigger success haptic feedback
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        onShortPress(); // Action is now instant
        // Animate slider back to center with spring for smoother feel
        Animated.spring(sliderAnimation, {
          toValue: 0,
          tension: 100,
          friction: 8,
          useNativeDriver: false,
        }).start();
      } else {
        console.log('🔄 Resetting slider - trigger conditions not met');
        // Reset animation back to center with spring for smoother feel
        Animated.spring(sliderAnimation, {
          toValue: 0,
          tension: 120,
          friction: 9,
          useNativeDriver: false,
        }).start();
      }

      setIsSliding(false);
      setDragDirection(null);
      // Reset haptic tracking when drag ends
      lastHapticDirection.current = null;
    },
  });

  const animatedBorderColor = borderColorAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['#FF3B30', COLORS.brandPrimaryBorder, COLORS.successGreen],
  });

  // Rotate the center token image based on swipe direction
  const tokenRotation = sliderAnimation.interpolate({
    inputRange: [-sliderWidth / 2, 0, sliderWidth / 2],
    outputRange: ['-60deg', '0deg', '60deg'],
    extrapolate: 'clamp',
  });

  // Arrow opacity interpolations for shimmer effect
  const leftArrowOpacity = leftArrowShimmer.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.5, 1, 0.5],
  });

  const rightArrowOpacity = rightArrowShimmer.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.5, 1, 0.5],
  });

  const blob1Style = {
    transform: [
      {
        translateX: liquidAnim1.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [-30, 30, -30],
        }),
      },
      {
        translateY: liquidAnim1.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [-30, 25, -30],
        }),
      },
      {
        scale: liquidAnim1.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [1, 1.5, 1],
        }),
      },
      {
        rotate: liquidAnim1.interpolate({
          inputRange: [0, 1],
          outputRange: ['0deg', '360deg'],
        }),
      },
    ],
    opacity: liquidAnim1.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [0.5, 0.9, 0.5],
    }),
  };

  const blob2Style = {
    transform: [
      {
        translateX: liquidAnim2.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [35, -25, 35],
        }),
      },
      {
        translateY: liquidAnim2.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [30, -30, 30],
        }),
      },
      {
        scale: liquidAnim2.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [1, 1.6, 1],
        }),
      },
      {
        rotate: liquidAnim2.interpolate({
          inputRange: [0, 1],
          outputRange: ['360deg', '0deg'],
        }),
      },
    ],
    opacity: liquidAnim2.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [0.6, 0.8, 0.6],
    }),
  };

  const blob3Style = {
    transform: [
      {
        translateX: liquidAnim3.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [10, -10, 10],
        }),
      },
      {
        translateY: liquidAnim3.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [-25, 25, -25],
        }),
      },
      {
        scale: liquidAnim3.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [1, 1.3, 1],
        }),
      },
    ],
    opacity: 0.4,
  };


  const keyboardOpen = typeof isKeyboardOpen === 'boolean' ? isKeyboardOpen : bottomOffset > 0;
  return (
    <Animated.View
      style={[
        styles.fixedSliderWrapper,
        {
          bottom: animatedBottom ? animatedBottom : bottomAnim, // prefer external animated value
          // Negative padding is not supported in RN – use marginBottom to pull the wrapper down
          paddingBottom: keyboardOpen ? 0 : 26,
          marginBottom: keyboardOpen ? -40 : 0,
        },
      ]}
    >
      <View style={styles.sliderContainer}>
        {/* Enhanced Background Track with gradient borders */}
        <View style={styles.sliderTrack}>
          {/* Background gradient */}
          <LinearGradient
            colors={[COLORS.darkerBackground, COLORS.lighterBackground, COLORS.darkerBackground]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.sliderTrackGradient}
          />

          {/* Left gradient overlay (green for long actions) */}
          <Animated.View
            style={[
              styles.gradientOverlay,
              styles.leftGradientOverlay,
              {
                opacity: leftGradientProgress,
              },
            ]}
          >
            <LinearGradient
              colors={['rgba(34, 197, 94, 0.7)', 'rgba(34, 197, 94, 0.5)', 'rgba(34, 197, 94, 0.2)', 'rgba(34, 197, 94, 0.05)', 'transparent']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.gradientOverlayInner}
            />
          </Animated.View>

          {/* Right gradient overlay (red for short actions) */}
          <Animated.View
            style={[
              styles.gradientOverlay,
              styles.rightGradientOverlay,
              {
                opacity: rightGradientProgress,
              },
            ]}
          >
            <LinearGradient
              colors={['transparent', 'rgba(255, 59, 48, 0.05)', 'rgba(255, 59, 48, 0.2)', 'rgba(255, 59, 48, 0.5)', 'rgba(255, 59, 48, 0.7)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.gradientOverlayInner}
            />
          </Animated.View>

          {/* Enhanced Labels with better positioning */}
          <View style={styles.sliderLabels}>
            <View style={styles.longLabel}>
              <Animated.View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  opacity: shortTextOpacity
                }}
              >
                <SVGS.ShortArrow />
                <Text style={styles.longLabelText}>Short</Text>
              </Animated.View>
            </View>
            <View style={styles.centerSection} />
            <View style={styles.shortLabel}>
              <Animated.View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  opacity: longTextOpacity
                }}
              >
                <Text style={styles.shortLabelText}>Long</Text>
                <SVGS.LongArrow />
              </Animated.View>
            </View>
          </View>

          {/* Enhanced Draggable Handle with glow effect */}
          <Animated.View
            style={[
              styles.sliderHandle,
              {
                borderColor: animatedBorderColor,
                transform: [
                  {
                    translateX: sliderAnimation,
                  },
                ],
              },
              isDisabled && styles.sliderHandleDisabled,
            ]}
            {...panResponder.panHandlers}
          >
            <LinearGradient
              colors={
                isDisabled
                  ? [
                    'rgba(153, 153, 153, 0.2)',
                    'rgba(183, 183, 183, 0.2)',
                  ]
                  : [COLORS.brandPrimaryLight, COLORS.brandPrimaryMedium]
              }
              style={styles.sliderHandleGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              {/* Liquid Gradient Animation */}
              <View style={styles.liquidContainer}>
                {/* Base layer with soft glow */}
                <Animated.View style={[styles.liquidBlob, styles.liquidGlow, blob1Style]}>
                  <LinearGradient
                    colors={['rgba(34, 197, 94, 0.3)', 'rgba(255, 59, 48, 0.3)', 'rgba(34, 197, 94, 0.2)']}
                    style={styles.liquidGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  />
                </Animated.View>

                {/* Primary liquid blobs with better blending */}
                <Animated.View style={[styles.liquidBlob, blob1Style]}>
                  <LinearGradient
                    colors={['rgba(34, 197, 94, 0.8)', 'rgba(255, 59, 48, 0.6)', 'rgba(34, 197, 94, 0.4)']}
                    style={styles.liquidGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  />
                </Animated.View>

                <Animated.View style={[styles.liquidBlob, blob2Style]}>
                  <LinearGradient
                    colors={['rgba(255, 59, 48, 0.7)', 'rgba(34, 197, 94, 0.6)', 'rgba(255, 59, 48, 0.4)']}
                    style={styles.liquidGradient}
                    start={{ x: 1, y: 0 }}
                    end={{ x: 0, y: 1 }}
                  />
                </Animated.View>

                <Animated.View style={[styles.liquidBlob, blob3Style]}>
                  <LinearGradient
                    colors={['rgba(34, 197, 94, 0.5)', 'rgba(255, 59, 48, 0.5)', 'rgba(34, 197, 94, 0.3)']}
                    style={styles.liquidGradient}
                    start={{ x: 0.5, y: 0 }}
                    end={{ x: 0.5, y: 1 }}
                  />
                </Animated.View>

                {/* Overlay blending layer */}
                <View style={styles.liquidOverlay}>
                  <LinearGradient
                    colors={['rgba(34, 197, 94, 0.2)', 'transparent', 'rgba(255, 59, 48, 0.2)']}
                    style={styles.liquidGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  />
                </View>
              </View>

              {/* Center Token Badge with rings */}
              {marketSymbol ? (
                <View pointerEvents="none" style={(styles as any).centerTokenWrapper}>
                  <View style={(styles as any).centerTokenBg}>
                    {/* Background gradient overlays to match figma */}
                    <LinearGradient
                      colors={[
                        'rgba(102,102,102,0)',
                        'rgba(148,148,148,0.4)'
                      ]}
                      start={{ x: 0.5, y: 0 }}
                      end={{ x: 0.5, y: 1 }}
                      style={(styles as any).centerTokenGradient}
                    />
                    <LinearGradient
                      colors={[
                        'rgba(102,102,102,0.2)',
                        'rgba(102,102,102,0)'
                      ]}
                      locations={[0, 0.3269]}
                      start={{ x: 0.5, y: 0 }}
                      end={{ x: 0.5, y: 1 }}
                      style={(styles as any).centerTokenGradient}
                    />
                    {/* Approximate top-left gradient border */}
                    <LinearGradient
                      colors={[
                        'rgba(255,255,255,0.65)',
                        'rgba(255,255,255,0)'
                      ]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 0.8, y: 0.8 }}
                      style={(styles as any).centerTokenBorderGradient}
                    />
                    <View style={(styles as any).centerTokenBorderMask} />
                  </View>
                  <View style={(styles as any).centerTokenInnerRing}>
                    <Animated.View style={{ transform: [{ rotate: tokenRotation }] }}>
                      <TokenImage symbol={marketSymbol} tokenAddress={marketTokenAddress} size={50} />
                    </Animated.View>
                  </View>
                </View>
              ) : null}
            </LinearGradient>
          </Animated.View>

          {/* Shimmering Double Arrow Indicators */}
          {!isDisabled && (
            <>
              {/* Left Double Arrow (Short) */}
              <Animated.View
                style={[
                  styles.shimmerArrow,
                  styles.shimmerArrowLeft,
                  {
                    opacity: Animated.multiply(arrowsOpacity, leftArrowOpacity),
                  },
                ]}
                pointerEvents="none"
              >
                <Text style={[styles.shimmerArrowText, styles.shimmerArrowTextShort]}>‹‹</Text>
              </Animated.View>

              {/* Right Double Arrow (Long) */}
              <Animated.View
                style={[
                  styles.shimmerArrow,
                  styles.shimmerArrowRight,
                  {
                    opacity: Animated.multiply(arrowsOpacity, rightArrowOpacity),
                  },
                ]}
                pointerEvents="none"
              >
                <Text style={[styles.shimmerArrowText, styles.shimmerArrowTextLong]}>››</Text>
              </Animated.View>
            </>
          )}
        </View>

        {/* Enhanced Instruction Text with gradient */}
        <View style={styles.instructionContainer}>
          <Text style={[styles.sliderInstructions, isDisabled && { opacity: 0.5 }]}>
            {isDisabled
              ? ' '
              : ' '}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
};

// Custom comparison function to prevent re-renders from position polling
// Only re-render when slider-essential props actually change
const arePropsEqual = (prevProps: FixedTradeSliderProps, nextProps: FixedTradeSliderProps) => {
  // These are the ONLY props that should trigger slider re-renders
  const isEqual = (
    prevProps.amount === nextProps.amount &&
    prevProps.isLoadingBalance === nextProps.isLoadingBalance &&
    prevProps.disabled === nextProps.disabled &&
    prevProps.bottomOffset === nextProps.bottomOffset &&
    prevProps.animationDurationMs === nextProps.animationDurationMs &&
    prevProps.isKeyboardOpen === nextProps.isKeyboardOpen &&
    prevProps.marketSymbol === nextProps.marketSymbol &&
    prevProps.marketTokenAddress === nextProps.marketTokenAddress &&
    // Compare callback functions by reference (they should be stable)
    prevProps.onLongPress === nextProps.onLongPress &&
    prevProps.onShortPress === nextProps.onShortPress &&
    prevProps.animatedBottom === nextProps.animatedBottom
  );
  
  // Debug logging to verify our fix is working
  if (__DEV__ && !isEqual) {
    console.log('🔄 FixedTradeSlider: Props changed, re-rendering allowed', {
      amountChanged: prevProps.amount !== nextProps.amount,
      loadingChanged: prevProps.isLoadingBalance !== nextProps.isLoadingBalance,
      disabledChanged: prevProps.disabled !== nextProps.disabled,
      marketChanged: prevProps.marketSymbol !== nextProps.marketSymbol
    });
  } else if (__DEV__) {
    console.log('✅ FixedTradeSlider: Props equal, blocking re-render (smooth sliding maintained)');
  }
  
  return isEqual;
  // Note: We intentionally ignore any position/polling-related props that might be added
  // This ensures the slider remains smooth during position updates
};

export default memo(FixedTradeSlider, arePropsEqual); 