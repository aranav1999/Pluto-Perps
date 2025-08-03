import React, { useEffect, useRef, useState } from 'react';
import { Animated, Text, View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { LiquidationDisplayState, LiquidationRiskLevel } from '../services/smartLiquidationService';

interface AnimatedLiquidationDisplayProps {
    liquidationState: LiquidationDisplayState;
    style?: any;
    textStyle?: any;
    showRiskIndicator?: boolean;
    size?: 'small' | 'medium' | 'large';
}

interface SkeletonConfig {
    width: number;
    height: number;
    borderRadius: number;
}

const AnimatedLiquidationDisplay: React.FC<AnimatedLiquidationDisplayProps> = ({
    liquidationState,
    style,
    textStyle,
    showRiskIndicator = true,
    size = 'medium'
}) => {
    // Animation values
    const skeletonOpacity = useRef(new Animated.Value(0.3)).current;
    const textOpacity = useRef(new Animated.Value(1)).current;
    const textScale = useRef(new Animated.Value(1)).current;
    const riskIndicatorScale = useRef(new Animated.Value(0)).current;
    const shimmerTranslateX = useRef(new Animated.Value(-100)).current;

    // Component state
    const [previousState, setPreviousState] = useState<string>('');
    const [isTransitioning, setIsTransitioning] = useState(false);

    // Size configurations
    const sizeConfig = {
        small: { fontSize: 12, indicatorSize: 6, skeletonWidth: 60 },
        medium: { fontSize: 14, indicatorSize: 8, skeletonWidth: 80 },
        large: { fontSize: 16, indicatorSize: 10, skeletonWidth: 100 }
    };

    const config = sizeConfig[size];

    // Handle state changes with smooth animations
    useEffect(() => {
        if (previousState !== liquidationState.state) {
            setIsTransitioning(true);
            animateStateChange();
            setPreviousState(liquidationState.state);
        }
    }, [liquidationState.state]);

    // Start skeleton animation for loading states
    useEffect(() => {
        if (liquidationState.isAnimating || liquidationState.state === 'skeleton' || liquidationState.state === 'estimating') {
            startSkeletonAnimation();
        } else {
            stopSkeletonAnimation();
        }
    }, [liquidationState.isAnimating, liquidationState.state]);

    // Animate risk indicator when risk level changes
    useEffect(() => {
        if (showRiskIndicator && liquidationState.state === 'complete') {
            animateRiskIndicator();
        } else {
            hideRiskIndicator();
        }
    }, [liquidationState.riskLevel, liquidationState.state, showRiskIndicator]);

    const animateStateChange = () => {
        Animated.sequence([
            // Fade out current content
            Animated.parallel([
                Animated.timing(textOpacity, {
                    toValue: 0,
                    duration: 200,
                    useNativeDriver: true,
                }),
                Animated.timing(textScale, {
                    toValue: 0.95,
                    duration: 200,
                    useNativeDriver: true,
                }),
            ]),
            // Fade in new content
            Animated.parallel([
                Animated.timing(textOpacity, {
                    toValue: 1,
                    duration: 300,
                    useNativeDriver: true,
                }),
                Animated.timing(textScale, {
                    toValue: 1,
                    duration: 300,
                    useNativeDriver: true,
                }),
            ]),
        ]).start(() => {
            setIsTransitioning(false);
        });
    };

    const startSkeletonAnimation = () => {
        // Pulsing opacity animation
        Animated.loop(
            Animated.sequence([
                Animated.timing(skeletonOpacity, {
                    toValue: 0.7,
                    duration: 1000,
                    useNativeDriver: true,
                }),
                Animated.timing(skeletonOpacity, {
                    toValue: 0.3,
                    duration: 1000,
                    useNativeDriver: true,
                }),
            ])
        ).start();

        // Shimmer effect
        Animated.loop(
            Animated.sequence([
                Animated.timing(shimmerTranslateX, {
                    toValue: 100,
                    duration: 1500,
                    useNativeDriver: true,
                }),
                Animated.timing(shimmerTranslateX, {
                    toValue: -100,
                    duration: 0,
                    useNativeDriver: true,
                }),
            ])
        ).start();
    };

    const stopSkeletonAnimation = () => {
        skeletonOpacity.stopAnimation();
        shimmerTranslateX.stopAnimation();

        Animated.timing(skeletonOpacity, {
            toValue: 0,
            duration: 300,
            useNativeDriver: true,
        }).start();
    };

    const animateRiskIndicator = () => {
        Animated.spring(riskIndicatorScale, {
            toValue: 1,
            tension: 100,
            friction: 8,
            useNativeDriver: true,
        }).start();
    };

    const hideRiskIndicator = () => {
        Animated.timing(riskIndicatorScale, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
        }).start();
    };

    const renderSkeleton = () => {
        const skeletonConfig: SkeletonConfig = {
            width: config.skeletonWidth,
            height: config.fontSize + 4,
            borderRadius: 4
        };

        return (
            <Animated.View
                style={[
                    styles.skeletonContainer,
                    {
                        width: skeletonConfig.width,
                        height: skeletonConfig.height,
                        borderRadius: skeletonConfig.borderRadius,
                        opacity: skeletonOpacity,
                    }
                ]}
            >
                <LinearGradient
                    colors={['#2A2A2A', '#3A3A3A', '#2A2A2A']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[StyleSheet.absoluteFill, { borderRadius: skeletonConfig.borderRadius }]}
                />
                <Animated.View
                    style={[
                        styles.shimmer,
                        {
                            transform: [{ translateX: shimmerTranslateX }],
                        }
                    ]}
                >
                    <LinearGradient
                        colors={['transparent', 'rgba(255,255,255,0.1)', 'transparent']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={[StyleSheet.absoluteFill, { borderRadius: skeletonConfig.borderRadius }]}
                    />
                </Animated.View>
            </Animated.View>
        );
    };

    const renderRiskIndicator = () => {
        if (!showRiskIndicator) return null;

        return (
            <Animated.View
                style={[
                    styles.riskIndicator,
                    {
                        backgroundColor: liquidationState.color,
                        width: config.indicatorSize,
                        height: config.indicatorSize,
                        borderRadius: config.indicatorSize / 2,
                        transform: [{ scale: riskIndicatorScale }],
                    }
                ]}
            />
        );
    };

    const renderTextContent = () => {
        const finalTextStyle = [
            styles.liquidationText,
            {
                fontSize: config.fontSize,
                color: liquidationState.color || '#FFFFFF',
            },
            textStyle
        ];

        return (
            <Animated.View
                style={[
                    styles.textContainer,
                    {
                        opacity: textOpacity,
                        transform: [{ scale: textScale }],
                    }
                ]}
            >
                <Text style={finalTextStyle}>
                    {liquidationState.displayText}
                </Text>
                {renderRiskIndicator()}
            </Animated.View>
        );
    };

    const shouldShowSkeleton = liquidationState.state === 'skeleton' ||
        (liquidationState.isAnimating && liquidationState.state === 'estimating');

    return (
        <View style={[styles.container, style]}>
            {shouldShowSkeleton ? renderSkeleton() : renderTextContent()}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 20,
    },
    skeletonContainer: {
        backgroundColor: '#2A2A2A',
        overflow: 'hidden',
    },
    shimmer: {
        width: '100%',
        height: '100%',
    },
    textContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },
    liquidationText: {
        fontWeight: '600',
        textAlign: 'center',
    },
    riskIndicator: {
        marginLeft: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.2,
        shadowRadius: 2,
        elevation: 2,
    },
});

export default AnimatedLiquidationDisplay; 