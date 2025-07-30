import React, { useRef, useEffect, useState } from 'react';
import { View, Animated, StyleSheet, ViewStyle, Text, DimensionValue } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import MaskedView from '@react-native-masked-view/masked-view';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

interface ShimmerProps {
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
  style?: ViewStyle;
  duration?: number;
}

export const Shimmer: React.FC<ShimmerProps> = ({ 
  width = '100%', 
  height = 20, 
  borderRadius = 8, 
  style,
  duration = 1600 
}) => {
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const startAnimation = () => {
      Animated.loop(
        Animated.timing(animatedValue, {
          toValue: 1,
          duration: duration,
          useNativeDriver: true,
        })
      ).start();
    };

    startAnimation();
  }, [animatedValue, duration]);

  const translateX = animatedValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [-100, 100, -100],
  });

  return (
    <View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: 'rgba(255, 255, 255, 0.04)',
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFillObject,
          {
            transform: [{ translateX }],
          },
        ]}
      >
        <LinearGradient
          colors={[
            'transparent',
            'rgba(255, 255, 255, 0.08)',
            'rgba(255, 255, 255, 0.18)',
            'rgba(255, 255, 255, 0.08)',
            'transparent',
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>
    </View>
  );
};

// Net Worth Shimmer Component
export const NetWorthShimmer: React.FC = () => {
  return (
    <View style={styles.netWorthShimmerContainer}>
      <Shimmer width={120} height={16} borderRadius={6} style={{ marginBottom: 8 }} />
      <Shimmer width={200} height={32} borderRadius={8} />
    </View>
  );
};

// Balance Section Shimmer Component
export const BalanceSectionShimmer: React.FC = () => {
  return (
    <View style={styles.balanceSectionShimmerContainer}>
      <View style={styles.balanceSectionCard}>
        <View style={styles.balanceSectionContent}>
          <View style={styles.balanceInfo}>
            <Shimmer width={100} height={12} borderRadius={4} style={{ marginBottom: 2 }} />
            <Shimmer width={120} height={26} borderRadius={6} />
          </View>
          <View style={styles.transferButtonShimmer}>
            <Shimmer width={12} height={12} borderRadius={6} style={{ marginRight: 5 }} />
            <Shimmer width={80} height={12} borderRadius={4} />
          </View>
        </View>
      </View>
    </View>
  );
};

// Token Item Shimmer Component
export const TokenItemShimmer: React.FC<{ isLast?: boolean }> = ({ isLast = false }) => {
  return (
    <View style={[styles.tokenItemContainer, isLast && styles.lastTokenItem]}>
      <View style={styles.tokenItemContent}>
        <View style={styles.tokenImageShimmer}>
          <Shimmer width={44} height={44} borderRadius={22} />
        </View>
        <View style={styles.tokenInfoShimmer}>
          <View style={styles.tokenMainInfo}>
            <Shimmer width={60} height={16} borderRadius={4} style={{ marginBottom: 4 }} />
            <Shimmer width={40} height={12} borderRadius={3} />
          </View>
          <View style={styles.tokenPriceInfo}>
            <Shimmer width={80} height={16} borderRadius={4} style={{ marginBottom: 4 }} />
            <Shimmer width={60} height={12} borderRadius={3} />
          </View>
        </View>
      </View>
    </View>
  );
};

// Holdings List Shimmer Component
export const HoldingsListShimmer: React.FC = () => {
  return (
    <View style={styles.holdingsListContainer}>
      {[...Array(4)].map((_, index) => (
        <TokenItemShimmer key={index} isLast={index === 3} />
      ))}
    </View>
  );
};

// Perps Cash Section Shimmer Component
export const PerpsCashShimmer: React.FC = () => {
  return (
    <View style={styles.perpsCashContainer}>
      <View style={styles.cashHeader}>
        <Shimmer width={40} height={16} borderRadius={4} />
      </View>
      <View style={styles.balanceContainer}>
        {[...Array(3)].map((_, index) => (
          <View key={index} style={styles.balanceRow}>
            <Shimmer width={120} height={14} borderRadius={4} />
            <Shimmer width={60} height={14} borderRadius={4} />
          </View>
        ))}
      </View>
    </View>
  );
};

// Typing indicator like ChatGPT
const TypingDots: React.FC = () => {
  const dot1 = useRef(new Animated.Value(0.3)).current;
  const dot2 = useRef(new Animated.Value(0.3)).current;
  const dot3 = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const animateDots = () => {
      const createDotAnimation = (dot: Animated.Value, delay: number) => {
        return Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
          }),
          Animated.timing(dot, {
            toValue: 0.3,
            duration: 400,
            useNativeDriver: true,
          }),
        ]);
      };

      Animated.loop(
        Animated.parallel([
          createDotAnimation(dot1, 0),
          createDotAnimation(dot2, 200),
          createDotAnimation(dot3, 400),
        ])
      ).start();
    };

    animateDots();
  }, [dot1, dot2, dot3]);

  return (
    <View style={styles.typingDotsContainer}>
      <Animated.View style={[styles.typingDot, { opacity: dot1 }]} />
      <Animated.View style={[styles.typingDot, { opacity: dot2 }]} />
      <Animated.View style={[styles.typingDot, { opacity: dot3 }]} />
    </View>
  );
};

// Subtle Balance Loading Indicator
interface BalanceLoadingIndicatorProps {
  message: string;
  show: boolean;
  isComplete?: boolean; // New prop for completion state
  onComplete?: () => void; // Callback when animation completes
}

// Shimmer Text Component for loading messages
const ShimmerText: React.FC<{ 
  text: string; 
  isVisible: boolean; 
  isComplete?: boolean;
  shouldFadeOut?: boolean;
  onFadeOutComplete?: () => void;
}> = ({ text, isVisible, isComplete, shouldFadeOut, onFadeOutComplete }) => {
  const textOpacity = useRef(new Animated.Value(0)).current;
  const shimmerTranslateX = useRef(new Animated.Value(-100)).current;

  useEffect(() => {
    // Handle fadeout trigger
    if (shouldFadeOut && isComplete) {
      Animated.timing(textOpacity, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }).start(() => {
        onFadeOutComplete?.();
      });
      return;
    }

    // For completion state, immediately show text at full opacity and keep it there
    if (isComplete) {
      textOpacity.setValue(1); // Set immediately to avoid any fade delays
      return; // Exit early - no animations during completion
    }

    // Normal loading state logic
    if (isVisible) {
      // Fade in text
      Animated.timing(textOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
    } else {
      // Fade out text only if not in completion state
      Animated.timing(textOpacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }
  }, [isVisible, isComplete, shouldFadeOut, textOpacity, onFadeOutComplete]);

  // Separate effect for shimmer animation that doesn't depend on text changes
  useEffect(() => {
    if (isVisible && !isComplete && !shouldFadeOut) {
      // Continuous shimmer animation - smooth left to right movement
      const shimmerAnimation = Animated.loop(
        Animated.timing(shimmerTranslateX, {
          toValue: 100,
          duration: 2000,
          useNativeDriver: true,
        }),
        { resetBeforeIteration: true } // This ensures smooth reset
      );
      shimmerAnimation.start();

      return () => shimmerAnimation.stop();
    }
  }, [isVisible, isComplete, shouldFadeOut, shimmerTranslateX]);

  // For completion state, show solid text with animated opacity
  if (isComplete) {
    return (
      <Animated.View style={[styles.shimmerTextContainer, { opacity: textOpacity }]}>
        <Text style={[styles.loadingText, styles.completionText]}>{text}</Text>
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[styles.shimmerTextContainer, { opacity: textOpacity }]}>
      <MaskedView
        style={styles.maskedViewContainer}
        maskElement={
          <Text style={[styles.loadingText, styles.maskText]}>{text}</Text>
        }
      >
        {/* Base text */}
        <Text style={[styles.loadingText, styles.baseText]}>{text}</Text>
        
        {/* Shimmer overlay */}
        <Animated.View
          style={[
            styles.shimmerOverlayMask,
            {
              transform: [{ translateX: shimmerTranslateX }],
            },
          ]}
        >
          <LinearGradient
            colors={[
              'transparent',
              'transparent',
              'rgba(255, 255, 255, 0.8)',
              'rgba(255, 255, 255, 1)',
              'rgba(255, 255, 255, 0.8)',
              'transparent',
              'transparent',
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFillObject}
          />
        </Animated.View>
      </MaskedView>
    </Animated.View>
  );
};

export const BalanceLoadingIndicator: React.FC<BalanceLoadingIndicatorProps> = ({ 
  message, 
  show,
  isComplete = false,
  onComplete
}) => {
  const opacity = useRef(new Animated.Value(0)).current;
  const [currentMessageIndex, setCurrentMessageIndex] = useState(0);
  const [showingMessage, setShowingMessage] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [shouldFadeOutText, setShouldFadeOutText] = useState(false);

  // Animation refs for dots to check transition (similar to QRCodeModal)
  const dotsOpacity = useRef(new Animated.Value(1)).current;
  const checkOpacity = useRef(new Animated.Value(0)).current;
  const checkScale = useRef(new Animated.Value(0)).current;
  const dotsScale = useRef(new Animated.Value(1)).current;
  const backgroundOpacity = useRef(new Animated.Value(0)).current;
  const dotsRotation = useRef(new Animated.Value(0)).current;
  const checkRotation = useRef(new Animated.Value(0)).current;

  // Loading messages that cycle through
  const loadingMessages = [
    "setting up your perps account",
    "fetching perps balance", 
    "finalizing setup"
  ];

  // Completion messages
  const completionMessages = [
    "All set! Ready to trade?",
  ];

  const handleTextFadeOutComplete = () => {
    // Reset all animations and states
    dotsOpacity.setValue(1);
    checkOpacity.setValue(0);
    checkScale.setValue(0);
    dotsScale.setValue(1);
    backgroundOpacity.setValue(0);
    dotsRotation.setValue(0);
    checkRotation.setValue(0);
    setIsAnimating(false);
    setShouldFadeOutText(false);
    
    // Call completion callback
    onComplete?.();
  };

  const animateCheckmarkOut = () => {
    // Animate checkmark out with rotation, scale, and opacity
    Animated.parallel([
      Animated.timing(checkOpacity, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(checkScale, {
        toValue: 0.3,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(checkRotation, {
        toValue: 3, // Multiple rotations
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(backgroundOpacity, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const animateToCompletion = () => {
    // Ensure we're animating
    setIsAnimating(true);
    
    // Transition to completion state (dots -> checkmark)
    Animated.parallel([
      // Dots disappearing
      Animated.spring(dotsScale, {
        toValue: 0.6,
        tension: 400,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(dotsOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(dotsRotation, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(backgroundOpacity, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
      // Check appearing
      Animated.sequence([
        Animated.delay(80),
        Animated.parallel([
          Animated.spring(checkScale, {
            toValue: 1,
            tension: 200,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.timing(checkOpacity, {
            toValue: 1,
            duration: 250,
            useNativeDriver: true,
          }),
          Animated.timing(checkRotation, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]).start(() => {
      // Keep completion state visible for 2 seconds, then trigger animations
      setTimeout(() => {
        // Start checkmark exit animation
        animateCheckmarkOut();
        
        // Trigger text fadeout
        setShouldFadeOutText(true);
      }, 1000); // 2 seconds delay before exit animations
    });
  };

  useEffect(() => {
    if (show && !isComplete) {
      // Show loading animation - keep container visible
      opacity.setValue(1);

      // Start cycling through messages
      const messageInterval = setInterval(() => {
        setShowingMessage(false);
        
        setTimeout(() => {
          setCurrentMessageIndex((prev) => (prev + 1) % loadingMessages.length);
          setShowingMessage(true);
        }, 200);
      }, 2500); // Change message every 2.5 seconds

      // Start showing first message
      setTimeout(() => setShowingMessage(true), 100);

      return () => clearInterval(messageInterval);
    } else if (isComplete && !isAnimating) {
      // Keep container visible and trigger completion animation
      opacity.setValue(1);
      animateToCompletion();
    } else if (!show && !isComplete && !isAnimating) {
      // Hide animation only if not animating
      Animated.timing(opacity, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }).start();
      
      // Reset states
      setShowingMessage(false);
      setCurrentMessageIndex(0);
      setShouldFadeOutText(false);
    }
  }, [show, isComplete, isAnimating]);

  // Show component if visible, animating, or text is fading out
  if (!show && !isComplete && !isAnimating && !shouldFadeOutText) return null;

  const currentMessage = isComplete 
    ? completionMessages[Math.floor(Math.random() * completionMessages.length)]
    : loadingMessages[currentMessageIndex];

  return (
    <Animated.View style={[styles.balanceLoadingContainer, { opacity: isComplete ? 1 : opacity }]}>
      <View style={styles.loadingColumn}>
        {/* Icon Container - Dots and Checkmark */}
        <View style={styles.iconContainer}>
          {/* Background glow effect */}
          <Animated.View
            style={[
              styles.completionBackground,
              {
                opacity: backgroundOpacity,
              },
            ]}
          />
          
          {/* Loading dots */}
          <Animated.View
            style={{
              position: 'absolute',
              opacity: dotsOpacity,
              transform: [
                { scale: dotsScale },
                { 
                  rotate: dotsRotation.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', '180deg']
                  })
                }
              ],
            }}>
            <TypingDots />
          </Animated.View>
          
          {/* Completion check mark */}
          <Animated.View
            style={{
              position: 'absolute',
              opacity: checkOpacity,
              transform: [
                { scale: checkScale },
                { 
                  rotate: checkRotation.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', '360deg']
                  })
                }
              ],
            }}>
            <View style={styles.checkIcon}>
              <Text style={styles.checkIconText}>✓</Text>
            </View>
          </Animated.View>
        </View>
        
        {/* Text Container */}
        <ShimmerText 
          text={currentMessage} 
          isVisible={showingMessage || isComplete}
          isComplete={isComplete}
          shouldFadeOut={shouldFadeOutText}
          onFadeOutComplete={handleTextFadeOutComplete}
        />
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  // Net Worth Shimmer Styles
  netWorthShimmerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },

  // Balance Section Shimmer Styles
  balanceSectionShimmerContainer: {
    marginTop: 8,
    marginBottom: 8,
    paddingHorizontal: 0,
  },
  balanceSectionCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: 'rgba(0, 0, 0, 0.4)',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 12,
    overflow: 'hidden',
  },
  balanceSectionContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceInfo: {
    flex: 1,
  },
  transferButtonShimmer: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  // Token Item Shimmer Styles
  tokenItemContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  lastTokenItem: {
    borderBottomWidth: 0,
  },
  tokenItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tokenImageShimmer: {
    marginRight: 12,
  },
  tokenInfoShimmer: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tokenMainInfo: {
    flex: 1,
  },
  tokenPriceInfo: {
    alignItems: 'flex-end',
  },

  // Holdings List Shimmer Styles
  holdingsListContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    shadowColor: 'rgba(0, 0, 0, 0.15)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
    borderRadius: 16,
    marginTop: 8,
    overflow: 'hidden',
  },

  // Perps Cash Shimmer Styles
  perpsCashContainer: {
    marginTop: 16,
  },
  cashHeader: {
    marginBottom: 12,
  },
  balanceContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 12,
    padding: 16,
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },

  // Balance Loading Indicator Styles
  balanceLoadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 20,
    marginTop: -4,
  },
  loadingColumn: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
  },
  typingDotsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 4,
  },
  typingDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    shadowColor: 'rgba(255, 255, 255, 0.3)',
    shadowOffset: { width: 0, height: 0.5 },
    shadowOpacity: 0.8,
    shadowRadius: 1,
    marginHorizontal: 1,
  },
  loadingText: {
    fontSize: TYPOGRAPHY.size.xxs,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    letterSpacing: 0.1,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
  },
  shimmerTextContainer: {
    minWidth: 120, // Fixed width to prevent layout shifts
    maxWidth: 170,
    alignItems: 'center',
    justifyContent: 'center',
  },
  maskedViewContainer: {
    flexDirection: 'row',
    height: 20,
  },
  maskText: {
    backgroundColor: 'transparent',
    color: 'black',
  },
  baseText: {
    color: 'rgba(255, 255, 255, 0.7)',
  },
  shimmerOverlayMask: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '300%',
  },
  completionText: {
    color: COLORS.brandPrimary,
    fontWeight: '500',
  },
  checkIcon: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.brandPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.brandPrimary,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
  },
  checkIconText: {
    fontSize: 10,
    color: 'white',
    fontWeight: 'bold',
    lineHeight: 12,
  },
  iconContainer: {
    width: 24,
    height: 16,
    position: 'relative',
    marginBottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  completionBackground: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.brandPrimaryLight,
    top: -4,
    left: -4,
  },
}); 