import React, { useRef, useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Dimensions,
    Animated,
} from 'react-native';
import { PanGestureHandler, PanGestureHandlerGestureEvent } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';

const { width: screenWidth } = Dimensions.get('window');
const SLIDER_WIDTH = '100%'; // Use full width of container
const THUMB_SIZE = 48;
const TRACK_HEIGHT = 56;
const SWIPE_THRESHOLD = 0.8; // 80% of the way to complete

interface SwipeToConfirmSliderProps {
    onSwipeComplete: () => void;
    disabled?: boolean;
    loading?: boolean;
    text?: string;
    completedText?: string;
    style?: any;
    resetTrigger?: number; // Add a trigger to reset the component
}

export const SwipeToConfirmSlider: React.FC<SwipeToConfirmSliderProps> = ({
    onSwipeComplete,
    disabled = false,
    loading = false,
    text = 'Swipe to Swap',
    completedText = 'Swapping...',
    style,
    resetTrigger = 0,
}) => {
    const translateX = useRef(new Animated.Value(0)).current;
    const scale = useRef(new Animated.Value(1)).current;
    const textOpacity = useRef(new Animated.Value(1)).current;
    const [isCompleted, setIsCompleted] = useState(false);
    const [hasTriggeredHaptic, setHasTriggeredHaptic] = useState(false);

    // Wave animation values
    const wave1 = useRef(new Animated.Value(0)).current;
    const wave2 = useRef(new Animated.Value(0)).current;
    const wave3 = useRef(new Animated.Value(0)).current;

    const maxTranslateX = screenWidth - 40 - THUMB_SIZE - 8; // Screen width minus container margins minus thumb size minus padding

    // Reset the slider when resetTrigger changes
    useEffect(() => {
        console.log('[SwipeToConfirmSlider] resetTrigger changed:', resetTrigger);
        if (resetTrigger > 0) {
            console.log('[SwipeToConfirmSlider] Executing reset');
            resetSlider();
        }
    }, [resetTrigger]);

    // Also reset when loading becomes false (immediate reset)
    useEffect(() => {
        if (!loading && isCompleted) {
            console.log('[SwipeToConfirmSlider] Loading finished and slider is completed, auto-resetting');
            const timer = setTimeout(() => {
                resetSlider();
            }, 1000); // Quick reset when loading stops

            return () => clearTimeout(timer);
        }
    }, [loading, isCompleted]);

    // Wave animation effect for loading state
    useEffect(() => {
        if (loading || isCompleted) {
            // Start wave animations with staggered timing
            const startWaveAnimations = () => {
                const createWaveAnimation = (animatedValue: Animated.Value, delay: number) => {
                    return Animated.loop(
                        Animated.sequence([
                            Animated.delay(delay),
                            Animated.timing(animatedValue, {
                                toValue: 1,
                                duration: 1500,
                                useNativeDriver: false,
                            }),
                            Animated.timing(animatedValue, {
                                toValue: 0,
                                duration: 1500,
                                useNativeDriver: false,
                            }),
                        ]),
                        { iterations: -1 }
                    );
                };

                // Start waves with staggered delays
                Animated.parallel([
                    createWaveAnimation(wave1, 0),
                    createWaveAnimation(wave2, 500),
                    createWaveAnimation(wave3, 1000),
                ]).start();
            };

            startWaveAnimations();
        } else {
            // Stop and reset wave animations
            wave1.stopAnimation();
            wave2.stopAnimation();
            wave3.stopAnimation();
            wave1.setValue(0);
            wave2.setValue(0);
            wave3.setValue(0);
        }
    }, [loading, isCompleted, wave1, wave2, wave3]);

    const resetSlider = () => {
        console.log('[SwipeToConfirmSlider] resetSlider called - current state:', { isCompleted, hasTriggeredHaptic });
        setIsCompleted(false);
        setHasTriggeredHaptic(false);

        Animated.parallel([
            Animated.timing(translateX, {
                toValue: 0,
                duration: 300,
                useNativeDriver: false,
            }),
            Animated.timing(scale, {
                toValue: 1,
                duration: 300,
                useNativeDriver: false,
            }),
            Animated.timing(textOpacity, {
                toValue: 1,
                duration: 300,
                useNativeDriver: false,
            }),
        ]).start(() => {
            console.log('[SwipeToConfirmSlider] Reset animation completed');
        });
    };

    const onGestureEvent = Animated.event(
        [{ nativeEvent: { translationX: translateX } }],
        {
            useNativeDriver: false,
            listener: (event: PanGestureHandlerGestureEvent) => {
                if (disabled || loading) return;

                const { translationX } = event.nativeEvent;
                const progress = Math.min(Math.max(translationX / maxTranslateX, 0), 1);

                // Trigger haptic feedback when reaching threshold
                if (progress >= SWIPE_THRESHOLD && !hasTriggeredHaptic) {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    setHasTriggeredHaptic(true);
                } else if (progress < SWIPE_THRESHOLD && hasTriggeredHaptic) {
                    setHasTriggeredHaptic(false);
                }

                // Scale effect when approaching threshold
                const scaleValue = 1 + (progress * 0.1);
                scale.setValue(scaleValue);

                // Fade text as user swipes
                const opacity = 1 - (progress * 0.7);
                textOpacity.setValue(opacity);
            },
        }
    );

    const onHandlerStateChange = (event: any) => {
        if (disabled || loading) return;

        const { state, translationX } = event.nativeEvent;

        if (state === 5) { // ENDED
            const progress = translationX / maxTranslateX;

            if (progress >= SWIPE_THRESHOLD && !isCompleted) {
                // Complete the swipe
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
                // Snap back to start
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

    const getTrackBackground = () => {
        if (loading || isCompleted) {
            return COLORS.brandPrimary; // Prioritize loading/completed state
        }
        if (disabled) {
            return COLORS.lighterBackground; // Grey when disabled
        }
        return COLORS.brandPrimary; // Brand blue when enabled
    };

    return (
        <View style={[styles.container, style]}>
            <View style={[styles.track, { backgroundColor: getTrackBackground() }]}>
                {/* Progress fill */}
                <Animated.View
                    style={[
                        styles.progressFill,
                        {
                            width: Animated.add(translateX, THUMB_SIZE + 8),
                        },
                    ]}
                >
                    <LinearGradient
                        colors={
                            (disabled && !loading && !isCompleted)
                                ? [COLORS.greyMid, COLORS.greyDark]
                                : [COLORS.brandPrimary, COLORS.brandBlue]
                        }
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.progressGradient}
                    />
                </Animated.View>

                {/* Simple wave animation overlay */}
                {(loading || isCompleted) && (
                    <Animated.View
                        style={[
                            styles.simpleWave,
                            {
                                opacity: wave1.interpolate({
                                    inputRange: [0, 1],
                                    outputRange: [0.3, 0.7],
                                }),
                                transform: [{
                                    translateX: wave1.interpolate({
                                        inputRange: [0, 1],
                                        outputRange: [-100, screenWidth],
                                    }),
                                }],
                            },
                        ]}
                    />
                )}

                {/* Text */}
                <Animated.View style={[styles.textContainer, { opacity: textOpacity }]}>
                    <Text style={[styles.swipeText, disabled && styles.swipeTextDisabled]}>
                        {loading || isCompleted ? completedText : text}
                    </Text>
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
                        {loading || isCompleted ? (
                            <Animated.View style={styles.loadingContainer}>
                                <Icons.SwapIcon width={20} height={20} color={COLORS.brandPrimary} style={{ transform: [{ rotate: '90deg' }] }} />
                            </Animated.View>
                        ) : (
                            <Icons.ArrowDown width={20} height={20} color={disabled ? COLORS.greyMid : COLORS.brandPrimary} style={{ transform: [{ rotate: '-90deg' }] }} />
                        )}
                    </Animated.View>
                </PanGestureHandler>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        paddingHorizontal: 0,
        paddingVertical: 0,
    },
    track: {
        width: SLIDER_WIDTH,
        height: TRACK_HEIGHT,
        borderRadius: 28,
        position: 'relative',
        overflow: 'hidden',
    },
    progressFill: {
        position: 'absolute',
        top: 0,
        left: 0,
        bottom: 0,
        borderRadius: 28,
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
        color: COLORS.background,
        textAlign: 'left',
    },
    swipeTextDisabled: {
        color: COLORS.greyMid,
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
    loadingContainer: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    simpleWave: {
        position: 'absolute',
        top: 0,
        width: 120,
        height: '100%',
        backgroundColor: 'rgba(255, 255, 255, 0.3)',
        borderRadius: 28,
    },
}); 