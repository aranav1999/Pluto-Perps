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
import { useTranslation } from 'react-i18next';
import LottieView from 'lottie-react-native';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import dogWakingAnimation from '@/assets/animation/dog-waking.json';

const { width: screenWidth } = Dimensions.get('window');
const SLIDER_WIDTH = '100%'; // Use full width of container
const THUMB_SIZE = 48;
const TRACK_HEIGHT = 56;
const SWIPE_THRESHOLD = 0.8; // 80% of the way to complete

// Arrow positions (as percentages of the track width) - reduced to 2 sets
const ARROW_POSITIONS = [0.3, 0.55];

interface SwipeToConfirmSliderProps {
    onSwipeComplete: () => void;
    disabled?: boolean;
    loading?: boolean;
    text?: string;
    completedText?: string;
    style?: any;
    resetTrigger?: number; // Add a trigger to reset the component
    resultMsg?: string; // Status message for swap progress
    errorMsg?: string; // Error message if swap fails
}

export const SwipeToConfirmSlider: React.FC<SwipeToConfirmSliderProps> = ({
    onSwipeComplete,
    disabled = false,
    loading = false,
    text = 'Swipe to Swap',
    completedText = 'Swapping...',
    style,
    resetTrigger = 0,
    resultMsg = '',
    errorMsg = '',
}) => {
    const { t } = useTranslation();
    const translateX = useRef(new Animated.Value(0)).current;
    const scale = useRef(new Animated.Value(1)).current;
    const textOpacity = useRef(new Animated.Value(1)).current;
    const [isCompleted, setIsCompleted] = useState(false);
    const [hasTriggeredHaptic, setHasTriggeredHaptic] = useState(false);

    // Status display animations
    const statusOpacity = useRef(new Animated.Value(0)).current;
    const statusScale = useRef(new Animated.Value(0.8)).current;
    const dogAnimationOpacity = useRef(new Animated.Value(0)).current;

    // Persistent status to avoid losing it during re-renders
    const persistentStatus = useRef<string>('');

    // Track which arrows have been hit to prevent duplicate haptics
    const [hitArrows, setHitArrows] = useState<Set<number>>(new Set());

    // Wave animation values
    const wave1 = useRef(new Animated.Value(0)).current;
    const wave2 = useRef(new Animated.Value(0)).current;
    const wave3 = useRef(new Animated.Value(0)).current;

    // Arrow animation values
    const arrowOpacities = useRef(
        ARROW_POSITIONS.map(() => new Animated.Value(1))
    ).current;

    // Arrow movement animation values
    const arrowTranslateX = useRef(
        ARROW_POSITIONS.map(() => new Animated.Value(0))
    ).current;

    const maxTranslateX = screenWidth - 40 - THUMB_SIZE - 8; // Screen width minus container margins minus thumb size minus padding

    // Simple status processing for inline display
    const getSimpleStatus = (status: string) => {
        if (!status || status.trim() === '') return { primary: '', secondary: '' };

        console.log('[SwipeToConfirmSlider] Processing status:', status);

        const lowerStatus = status.toLowerCase();

        // Check for exact status messages first
        if (status === 'Getting swap order...') {
            return { primary: 'Preparing Swap', secondary: 'Getting best rate...' };
        }
        if (status === 'Processing RFQ swap...') {
            return { primary: 'Processing Swap', secondary: 'Executing transaction...' };
        }
        if (status === 'Preparing transaction for signing...') {
            return { primary: 'Almost Ready', secondary: 'Building transaction...' };
        }
        if (status === 'Please approve the swap transaction...') {
            return { primary: 'Approval Required', secondary: 'Check your wallet...' };
        }
        if (status === 'Executing swap...') {
            return { primary: 'Executing Swap', secondary: 'Processing on blockchain...' };
        }
        if (status === 'RFQ swap successful!' || status === 'Swap successful!') {
            return { primary: 'Swap Complete!', secondary: 'Transaction confirmed' };
        }
        if (status === 'Fetching your balance...') {
            return { primary: 'Checking Balance', secondary: 'Verifying funds...' };
        }

        // Fallback pattern matching
        if (lowerStatus.includes('getting') || lowerStatus.includes('order') || lowerStatus.includes('fetching')) {
            return { primary: 'Preparing Swap', secondary: status };
        }
        if (lowerStatus.includes('preparing') || lowerStatus.includes('building')) {
            return { primary: 'Building Transaction', secondary: status };
        }
        if (lowerStatus.includes('approve') || lowerStatus.includes('sign')) {
            return { primary: 'Waiting for Approval', secondary: status };
        }
        if (lowerStatus.includes('executing') || lowerStatus.includes('processing')) {
            return { primary: 'Processing Swap', secondary: status };
        }
        if (lowerStatus.includes('success') || lowerStatus.includes('complete')) {
            return { primary: 'Swap Complete!', secondary: status };
        }

        // Default: show the actual status message
        return { primary: 'Processing...', secondary: status };
    };

    // Update persistent status when we get a new meaningful status
    useEffect(() => {
        if (resultMsg && resultMsg.trim() !== '') {
            persistentStatus.current = resultMsg;
        }
    }, [resultMsg]);

    // Use persistent status or current resultMsg
    const statusToUse = resultMsg || persistentStatus.current;
    const currentStatus = getSimpleStatus(statusToUse);

    // Debug logging - only when status actually changes
    const debugInfoRef = useRef<string>('');
    const debugInfo = JSON.stringify({
        loading,
        isCompleted,
        resultMsg,
        persistentStatus: persistentStatus.current,
        statusToUse,
        errorMsg,
        hasStatus: !!(statusToUse || errorMsg),
        shouldShowStatus: (loading || isCompleted) || (statusToUse || errorMsg),
        currentStatus: getSimpleStatus(statusToUse)
    });
    
    if (debugInfo !== debugInfoRef.current) {
        console.log('[SwipeToConfirmSlider] Status Debug:', JSON.parse(debugInfo));
        debugInfoRef.current = debugInfo;
    }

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

    // Arrow pulse and movement animation
    useEffect(() => {
        if (!loading && !isCompleted && !disabled) {
            const createPulseAnimation = (animatedValue: Animated.Value, delay: number) => {
                return Animated.loop(
                    Animated.sequence([
                        Animated.delay(delay),
                        Animated.timing(animatedValue, {
                            toValue: 0.4,
                            duration: 800,
                            useNativeDriver: false,
                        }),
                        Animated.timing(animatedValue, {
                            toValue: 1,
                            duration: 800,
                            useNativeDriver: false,
                        }),
                    ]),
                    { iterations: -1 }
                );
            };

            const createSlideAnimation = (animatedValue: Animated.Value, delay: number) => {
                return Animated.loop(
                    Animated.sequence([
                        Animated.delay(delay),
                        Animated.timing(animatedValue, {
                            toValue: 20, // Move 20px to the right
                            duration: 1200,
                            easing: Easing.bezier(0.4, 0.0, 0.2, 1),
                            useNativeDriver: false,
                        }),
                        Animated.timing(animatedValue, {
                            toValue: 0, // Move back to original position
                            duration: 400,
                            easing: Easing.bezier(0.4, 0.0, 0.2, 1),
                            useNativeDriver: false,
                        }),
                    ]),
                    { iterations: -1 }
                );
            };

            // Start arrow pulse animations with staggered delays (keep pulse staggered for visual interest)
            const pulseAnimations = arrowOpacities.map((opacity, index) =>
                createPulseAnimation(opacity, index * 300)
            );

            // Start arrow slide animations in sync (no stagger for movement)
            const slideAnimations = arrowTranslateX.map((translateX, index) =>
                createSlideAnimation(translateX, 0) // Use 0 delay for synchronized movement
            );

            Animated.parallel([...pulseAnimations, ...slideAnimations]).start();
        } else {
            // Stop animations and reset
            arrowOpacities.forEach(opacity => {
                opacity.stopAnimation();
                opacity.setValue(1);
            });
            arrowTranslateX.forEach(translateX => {
                translateX.stopAnimation();
                translateX.setValue(0);
            });
        }
    }, [loading, isCompleted, disabled, arrowOpacities, arrowTranslateX]);

    // Status display animation
    useEffect(() => {
        if ((loading || isCompleted) || (statusToUse || errorMsg)) {
            Animated.parallel([
                Animated.timing(statusOpacity, {
                    toValue: 1,
                    duration: 300,
                    useNativeDriver: false,
                }),
                Animated.spring(statusScale, {
                    toValue: 1,
                    tension: 50,
                    friction: 12,
                    useNativeDriver: false,
                }),
                Animated.timing(dogAnimationOpacity, {
                    toValue: 1,
                    duration: 400,
                    useNativeDriver: false,
                }),
            ]).start();
        } else {
            Animated.parallel([
                Animated.timing(statusOpacity, {
                    toValue: 0,
                    duration: 200,
                    useNativeDriver: false,
                }),
                Animated.timing(dogAnimationOpacity, {
                    toValue: 0,
                    duration: 200,
                    useNativeDriver: false,
                }),
            ]).start();
        }
    }, [loading, isCompleted, resultMsg, errorMsg, statusOpacity, statusScale, dogAnimationOpacity]);

    const resetSlider = () => {
        console.log('[SwipeToConfirmSlider] resetSlider called - current state:', { isCompleted, hasTriggeredHaptic });
        setIsCompleted(false);
        setHasTriggeredHaptic(false);
        setHitArrows(new Set()); // Reset hit arrows

        // Clear persistent status
        persistentStatus.current = '';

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
            // Reset arrow opacities and positions
            ...arrowOpacities.map(opacity =>
                Animated.timing(opacity, {
                    toValue: 1,
                    duration: 300,
                    useNativeDriver: false,
                })
            ),
            ...arrowTranslateX.map(translateX =>
                Animated.timing(translateX, {
                    toValue: 0,
                    duration: 300,
                    useNativeDriver: false,
                })
            ),
        ]).start(() => {
            console.log('[SwipeToConfirmSlider] Reset animation completed');
        });
    };

    const checkArrowHits = (translationX: number) => {
        const thumbPosition = translationX + (THUMB_SIZE / 2);
        const trackWidth = maxTranslateX + THUMB_SIZE;

        ARROW_POSITIONS.forEach((position, index) => {
            const arrowPixelPosition = position * trackWidth;
            const arrowHitZone = 20; // 20px hit zone around each arrow

            // Check if thumb is within hit zone of this arrow
            if (Math.abs(thumbPosition - arrowPixelPosition) <= arrowHitZone &&
                !hitArrows.has(index) &&
                translationX > 0) {

                // Arrow hit! Add to hit set and trigger haptic
                setHitArrows(prev => new Set(prev).add(index));
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

                // Fade out the arrow
                Animated.timing(arrowOpacities[index], {
                    toValue: 0.2,
                    duration: 150,
                    useNativeDriver: false,
                }).start();
            }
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

                // Check for arrow hits
                checkArrowHits(translationX);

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
                // Snap back to start - reset hit arrows
                setHitArrows(new Set());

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
                    // Reset arrow opacities and positions
                    ...arrowOpacities.map(opacity =>
                        Animated.timing(opacity, {
                            toValue: 1,
                            duration: 300,
                            useNativeDriver: false,
                        })
                    ),
                    ...arrowTranslateX.map(translateX =>
                        Animated.timing(translateX, {
                            toValue: 0,
                            duration: 300,
                            useNativeDriver: false,
                        })
                    ),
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

                {/* Rocket arrows */}
                {!loading && !isCompleted && (
                    <>
                        {ARROW_POSITIONS.map((position, index) => (
                            <Animated.View
                                key={index}
                                style={[
                                    styles.arrowContainer,
                                    {
                                        left: `${position * 100}%`,
                                        opacity: arrowOpacities[index],
                                        transform: [{ translateX: arrowTranslateX[index] }],
                                    },
                                ]}
                            >
                                <Text style={[
                                    styles.arrowText,
                                    disabled && styles.arrowTextDisabled
                                ]}>
                                    ›››
                                </Text>
                            </Animated.View>
                        ))}
                    </>
                )}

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

                {/* Text or Status */}
                {(loading || isCompleted) || (statusToUse || errorMsg) ? (
                    <Animated.View style={[
                        styles.statusContainer,
                        {
                            opacity: statusOpacity,
                            transform: [{ scale: statusScale }],
                        }
                    ]}>
                        {/* Compact Dog Animation */}
                        <Animated.View style={[
                            styles.compactDogContainer,
                            { opacity: dogAnimationOpacity }
                        ]}>
                            <LottieView
                                source={dogWakingAnimation}
                                autoPlay={loading}
                                loop={loading}
                                style={styles.compactDogAnimation}
                                speed={1.0}
                            />
                        </Animated.View>

                        {/* Status Text */}
                        <View style={styles.statusTextContainer}>
                            {errorMsg ? (
                                <Text style={styles.errorText} numberOfLines={1}>
                                    {errorMsg}
                                </Text>
                            ) : (
                                <>
                                    <Text style={styles.statusPrimaryText} numberOfLines={1}>
                                        {currentStatus.primary || 'Processing...'}
                                    </Text>
                                    <Text style={styles.statusSecondaryText} numberOfLines={1}>
                                        {currentStatus.secondary || statusToUse || 'Please wait...'}
                                    </Text>
                                </>
                            )}
                        </View>
                    </Animated.View>
                ) : (
                    <Animated.View style={[styles.textContainer, { opacity: textOpacity }]}>
                        <Text style={[styles.swipeText, disabled && styles.swipeTextDisabled]}>
                            {loading || isCompleted ? completedText : text}
                        </Text>
                    </Animated.View>
                )}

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
    arrowContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: 'center',
        alignItems: 'center',
    },
    arrowText: {
        fontSize: 20,
        fontWeight: '600',
        color: COLORS.background,
    },
    arrowTextDisabled: {
        color: COLORS.greyMid,
    },
    // Status display styles
    statusContainer: {
        position: 'absolute',
        top: 0,
        left: 12,
        right: THUMB_SIZE + 12,
        bottom: 0,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
    },
    compactDogContainer: {
        marginRight: 12,
    },
    compactDogAnimation: {
        width: 32,
        height: 32,
    },
    statusTextContainer: {
        flex: 1,
    },
    statusPrimaryText: {
        fontSize: 13,
        fontWeight: '600',
        color: COLORS.background,
        marginBottom: 2,
    },
    statusSecondaryText: {
        fontSize: 11,
        fontWeight: '400',
        color: COLORS.background,
        opacity: 0.8,
    },
    errorText: {
        fontSize: 12,
        fontWeight: '500',
        color: COLORS.errorRed,
    },
}); 