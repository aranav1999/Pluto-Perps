import React, { useEffect, useRef, useMemo } from 'react';
import { Animated, Platform, StyleSheet, Dimensions, AccessibilityInfo } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Z_INDEX_LAYERS, getElevationFromZIndex } from '@/shared/config/zIndexLayers';
import { useHeaderBlurOptimization } from './useHeaderBlurOptimization';
import COLORS from '@/assets/colors';

interface AnimatedHeaderBlurProps {
    /**
     * Animated scroll Y value from the parent ScrollView
     */
    scrollY: Animated.Value;

    /**
     * Whether the blur effect should be active
     * @default true
     */
    enabled?: boolean;

    /**
     * Custom blur intensity multiplier
     * @default 1.0
     */
    intensityMultiplier?: number;

    /**
     * Scroll threshold to start blur effect (in pixels)
     * @default 30
     */
    startThreshold?: number;

    /**
     * Scroll distance to reach full blur effect (in pixels)
     * @default 100
     */
    fullBlurDistance?: number;
}

/**
 * AnimatedHeaderBlur Component
 * 
 * Provides a smooth, performance-optimized blur background for the header
 * that animates based on scroll position. Uses platform-specific optimizations
 * and follows the app's design system.
 * 
 * Features:
 * - Progressive blur intensity based on scroll
 * - Platform-specific blur implementation (iOS) with Android fallback
 * - Performance optimized with native driver where possible
 * - Safe area aware positioning
 * - Memory efficient with proper cleanup
 */
const AnimatedHeaderBlur: React.FC<AnimatedHeaderBlurProps> = ({
    scrollY,
    enabled = true,
    intensityMultiplier = 1.0,
    startThreshold = 30,
    fullBlurDistance = 100,
}) => {
    const insets = useSafeAreaInsets();
    const { width: screenWidth } = Dimensions.get('window');

    // Refs for performance optimization
    const lastScrollValue = useRef(0);
    const animationFrameId = useRef<number>();
    const blurViewRef = useRef<any>(null);

    // Performance optimization hook
    const { createOptimizedListener } = useHeaderBlurOptimization(scrollY);

    // Accessibility state
    const [isReduceMotionEnabled, setReduceMotionEnabled] = React.useState(false);

    // Calculate header dimensions - reduced for tighter fit around header text
    // Reduced from 118px to be more precise around header content only
    const headerHeight = 110;
    const fullThreshold = startThreshold + fullBlurDistance;

    // Optimized interpolations with clamping for performance
    const blurOpacity = useMemo(
        () =>
            scrollY.interpolate({
                inputRange: [0, startThreshold, fullThreshold],
                outputRange: [0, 0, 1],
                extrapolate: 'clamp',
            }),
        [scrollY, startThreshold, fullThreshold]
    );

    const blurIntensity = useMemo(
        () =>
            scrollY.interpolate({
                inputRange: [0, startThreshold, fullThreshold],
                outputRange: [0, 0, 20 * intensityMultiplier],
                extrapolate: 'clamp',
            }),
        [scrollY, startThreshold, fullThreshold, intensityMultiplier]
    );

    const backgroundOpacity = useMemo(
        () =>
            scrollY.interpolate({
                inputRange: [0, startThreshold, fullThreshold],
                outputRange: [0, 0, 0.5],
                extrapolate: 'clamp',
            }),
        [scrollY, startThreshold, fullThreshold]
    );

    // Accessibility: Check for reduced motion preference
    useEffect(() => {
        const checkReduceMotion = async () => {
            try {
                const isEnabled = await AccessibilityInfo.isReduceMotionEnabled();
                setReduceMotionEnabled(isEnabled);
            } catch (error) {
                console.warn('Could not check reduce motion setting:', error);
            }
        };

        checkReduceMotion();

        // Listen for accessibility changes
        const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotionEnabled);

        return () => subscription?.remove();
    }, []);

    // Performance monitoring in development
    useEffect(() => {
        if (__DEV__) {
            const listener = createOptimizedListener((value) => {
                const delta = Math.abs(value - lastScrollValue.current);

                // Log performance warnings in dev mode
                if (delta > 100) {
                    console.log('🔍 AnimatedHeaderBlur: Large scroll delta detected:', {
                        delta,
                        value,
                        timestamp: Date.now(),
                    });
                }

                lastScrollValue.current = value;
            });

            return () => scrollY.removeListener(listener);
        }
    }, [scrollY, createOptimizedListener]);

    // Cleanup animation frames on unmount
    useEffect(() => {
        return () => {
            if (animationFrameId.current) {
                cancelAnimationFrame(animationFrameId.current);
            }
        };
    }, []);

    // Don't render if disabled or user prefers reduced motion
    if (!enabled || isReduceMotionEnabled) {
        return null;
    }

    const containerStyle = [
        styles.container,
        {
            height: headerHeight,
            width: screenWidth,
            top: 0,
            zIndex: Z_INDEX_LAYERS.HEADER_BLUR_BACKGROUND,
            elevation: getElevationFromZIndex(Z_INDEX_LAYERS.HEADER_BLUR_BACKGROUND),
        },
    ];

    const blurStyle = [
        styles.blur,
        {
            opacity: blurOpacity,
        },
    ];

    const backgroundStyle = [
        styles.background,
        {
            opacity: backgroundOpacity,
        },
    ];

    return (
        <Animated.View style={containerStyle} pointerEvents="none">
            {Platform.OS === 'ios' ? (
                // iOS: Use native BlurView for optimal performance
                <Animated.View style={blurStyle}>
                    <BlurView
                        ref={blurViewRef}
                        intensity={20} // Static value, animated via opacity
                        tint="dark"
                        style={styles.blurView}
                    />
                </Animated.View>
            ) : (
                // Android: Use gradient background fallback
                <Animated.View style={backgroundStyle} />
            )}

            {/* Subtle gradient overlay for enhanced depth */}
            <Animated.View style={[styles.gradientOverlay, { opacity: backgroundOpacity }]} />
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        left: 0,
        right: 0,
        backgroundColor: 'transparent',
    },
    blur: {
        ...StyleSheet.absoluteFillObject,
    },
    blurView: {
        flex: 1,
        backgroundColor: 'transparent',
    },
    background: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
    },
    gradientOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0, 0, 0, 0.1)',
    },
});

export default React.memo(AnimatedHeaderBlur);