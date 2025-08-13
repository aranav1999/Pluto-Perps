import React, { useRef, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  Animated,
  Easing,
} from 'react-native';
import { PanGestureHandler, PanGestureHandlerGestureEvent } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';

const { width: screenWidth } = Dimensions.get('window');
const SLIDER_WIDTH = '100%';
const THUMB_SIZE = 48;
const TRACK_HEIGHT = 56;
const SWIPE_THRESHOLD = 0.8;

interface SwipeableButtonProps {
  onSwipeComplete: () => void;
  disabled?: boolean;
  loading?: boolean;
  text?: string;
  completedText?: string;
  style?: any;
  children?: React.ReactNode;
}

const SwipeableButton: React.FC<SwipeableButtonProps> = ({
  onSwipeComplete,
  disabled = false,
  loading = false,
  text = 'Swipe to Confirm',
  completedText = 'Processing...',
  style,
  children,
}) => {
  const translateX = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const textOpacity = useRef(new Animated.Value(1)).current;
  const [isCompleted, setIsCompleted] = useState(false);
  const [hasTriggeredHaptic, setHasTriggeredHaptic] = useState(false);
  const [trackWidth, setTrackWidth] = useState(0);

  const maxTranslateX = screenWidth - 40 - THUMB_SIZE - 8;

  // --- Add this useEffect for auto-reset ---
  useEffect(() => {
    if (isCompleted) {
      const timeout = setTimeout(() => {
        Animated.parallel([
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: false,
          }),
          Animated.spring(scale, {
            toValue: 1,
            useNativeDriver: false,
          }),
          Animated.timing(textOpacity, {
            toValue: 1,
            duration: 200,
            useNativeDriver: false,
          }),
        ]).start();
        setIsCompleted(false);
        setHasTriggeredHaptic(false);
      }, 1000); // 1 second delay
      return () => clearTimeout(timeout);
    }
  }, [isCompleted]);

  const onTrackLayout = (event: any) => {
    setTrackWidth(event.nativeEvent.layout.width);
  };

  const onGestureEvent = Animated.event(
    [{ nativeEvent: { translationX: translateX } }],
    {
      useNativeDriver: false,
      listener: (event: PanGestureHandlerGestureEvent) => {
        if (disabled || loading) return;
        const { translationX } = event.nativeEvent;
        const progress = Math.min(Math.max(translationX / maxTranslateX, 0), 1);
        if (progress >= SWIPE_THRESHOLD && !hasTriggeredHaptic) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          setHasTriggeredHaptic(true);
        } else if (progress < SWIPE_THRESHOLD && hasTriggeredHaptic) {
          setHasTriggeredHaptic(false);
        }
        const scaleValue = 1 + (progress * 0.1);
        scale.setValue(scaleValue);
        const opacity = 1 - (progress * 0.7);
        textOpacity.setValue(opacity);
      },
    }
  );

  const onHandlerStateChange = (event: any) => {
    if (disabled || loading) return;
    const { state, translationX } = event.nativeEvent;
    if (state === 5) {
      const progress = translationX / maxTranslateX;
      if (progress >= SWIPE_THRESHOLD && !isCompleted) {
        setIsCompleted(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Animated.timing(translateX, {
          toValue: maxTranslateX,
          duration: 200,
          useNativeDriver: false,
        }).start(() => {
          onSwipeComplete();
        });
        Animated.timing(textOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: false,
        }).start();
      } else {
        Animated.parallel([
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: false,
            tension: 100,
            friction: 8,
          }),
          Animated.spring(scale, {
            toValue: 1,
            useNativeDriver: false,
            tension: 100,
            friction: 8,
          }),
          Animated.timing(textOpacity, {
            toValue: 1,
            duration: 200,
            useNativeDriver: false,
          }),
        ]).start();
        setHasTriggeredHaptic(false);
      }
    }
  };

  const getThumbColor = () => {
    if (disabled) return COLORS.greyMid;
    if (loading || isCompleted) return COLORS.white;
    return COLORS.white;
  };

  return (
    <View style={[styles.container, style]}>
      <View style={styles.track} onLayout={onTrackLayout}>
        {/* Subtle white gradient overlay for glassy effect */}
        <LinearGradient
          colors={["rgba(255,255,255,0.25)", "rgba(200,200,200,0.10)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {/* Progress fill */}
        <Animated.View
          style={[
            styles.progressFill,
            {
              width: Animated.add(translateX, THUMB_SIZE),
            },
          ]}
        >
          <LinearGradient
            colors={["rgba(255,255,255,0.45)", "rgba(200,200,200,0.15)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        {/* Text */}
        <Animated.View style={[styles.textContainer, { opacity: textOpacity }]}> 
          <Text style={styles.swipeText}>{loading || isCompleted ? completedText : text}</Text>
        </Animated.View>
        {/* Thumb */}
        <PanGestureHandler
          onGestureEvent={onGestureEvent}
          onHandlerStateChange={onHandlerStateChange}
          enabled={!disabled && !loading && !isCompleted}
        >
          <Animated.View
            style={[
              styles.thumb,
              {
                backgroundColor: getThumbColor(),
                transform: [
                  { translateX },
                  { scale },
                ],
              },
              disabled && styles.thumbDisabled,
              loading || isCompleted ? styles.thumbLoading : null,
            ]}
          >
            {children ? children : <Icons.ShortArrow width={24} height={24} color={COLORS.brandPrimary} />}
          </Animated.View>
        </PanGestureHandler>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    margin: 0,
    borderRadius: TRACK_HEIGHT / 2,
    overflow: 'hidden',
  },
  track: {
    paddingHorizontal: 16,
    width: SLIDER_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    overflow: 'hidden',
    backgroundColor: COLORS.lightBackground, // Only track has background
  },
  progressFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: '100%',
    borderRadius: TRACK_HEIGHT / 2,
    overflow: 'hidden',
  },
  progressGradient: {
    flex: 1,
  },
  textContainer: {
    position: 'absolute',
    top: 0,
    left: THUMB_SIZE + 16,
    right: 16,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  swipeText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.white,
    textAlign: 'left',
  },
  thumb: {
    position: 'absolute',
    left: 4,
    top: 4,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.black,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  thumbDisabled: {
    shadowOpacity: 0.1,
    elevation: 2,
  },
  thumbLoading: {
    backgroundColor: COLORS.brandPrimary,
  },
});

export default SwipeableButton;