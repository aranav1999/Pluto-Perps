import React, { useEffect, useRef } from 'react';
import { View, Animated, ImageBackground } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import styles from '@/screens/Common/login-screen/LoginScreen.styles';
import COLORS from '@/assets/colors';

const PlutoImage2 = require('@/assets/images/pluto-bag.png');

// ✅ PERFORMANCE: Optimized star configuration (6 stars instead of 14+)
interface StarConfig {
  opacity: Animated.Value;
  scale: Animated.Value;
  styleKey: string;
}

interface AnimatedBackgroundProps {
  // ✅ PERFORMANCE: Shooting stars removed completely
}

export default function AnimatedBackground(_props: AnimatedBackgroundProps) {
  // ✅ PERFORMANCE: Reduced from 14+ stars to 6 stars (12 animated values total vs 28+)
  const stars = useRef<StarConfig[]>([
    {
      opacity: new Animated.Value(0.4),
      scale: new Animated.Value(0.6),
      styleKey: 'star2'
    },
    {
      opacity: new Animated.Value(0.4),
      scale: new Animated.Value(0.6),
      styleKey: 'star4'
    },
    {
      opacity: new Animated.Value(0.4),
      scale: new Animated.Value(0.6),
      styleKey: 'star6'
    },
    {
      opacity: new Animated.Value(0.4),
      scale: new Animated.Value(0.6),
      styleKey: 'star8'
    },
    {
      opacity: new Animated.Value(0.4),
      scale: new Animated.Value(0.6),
      styleKey: 'star10'
    },
    {
      opacity: new Animated.Value(0.4),
      scale: new Animated.Value(0.6),
      styleKey: 'star12'
    }
  ]).current;

  // ✅ PERFORMANCE: Single animation frame controller instead of multiple setTimeout chains
  const animationFrameRef = useRef<number | null>(null);
  const isAnimatingRef = useRef(false);

  // ✅ PERFORMANCE: Shared animation loop using requestAnimationFrame
  useEffect(() => {
    const animateStars = () => {
      if (!isAnimatingRef.current) return;

      // Update each star's animation state
      stars.forEach((star, index) => {
        const time = Date.now() / 1000; // Time in seconds
        const phase = (index * 0.7) + time; // Stagger animations
        
        // Calculate smooth opacity and scale values
        const baseOpacity = 0.3 + Math.sin(phase * 0.8) * 0.3; // 0.0-0.6 range
        const flickerOpacity = baseOpacity + Math.sin(phase * 3.2) * 0.15; // Add flicker
        const scale = 0.8 + Math.sin(phase * 0.6) * 0.4; // 0.4-1.2 range
        
        // Apply values directly (more performant than Animated.timing chains)
        star.opacity.setValue(Math.max(0.1, Math.min(1, flickerOpacity)));
        star.scale.setValue(Math.max(0.5, Math.min(1.5, scale)));
      });

      animationFrameRef.current = requestAnimationFrame(animateStars);
    };

    // Start animation with delay for smooth transition from IntroScreen
    const startDelay = setTimeout(() => {
      isAnimatingRef.current = true;
      animateStars();
    }, 800); // Slightly longer delay for login screen transition

    return () => {
      clearTimeout(startDelay);
      isAnimatingRef.current = false;
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    };
  }, []);

  // ✅ PERFORMANCE: Shooting stars removed for performance optimization

  return (
    <>
      {/* Background Image with Optimized Gradients */}
      <View style={styles.backgroundContainer}>
        <ImageBackground
          source={PlutoImage2}
          style={styles.backgroundImage}
          imageStyle={styles.backgroundImageStyle}>
          <LinearGradient
            colors={[
              'transparent',
              'transparent',
              'rgba(0, 19, 29, 0.1)',
              'rgba(0, 19, 29, 0.25)',
              'rgba(0, 19, 29, 0.45)',
              'rgba(0, 19, 29, 0.65)',
              'rgba(0, 19, 29, 0.8)',
              'rgba(0, 19, 29, 0.92)',
              COLORS.backgroundHomeScreen,
              COLORS.backgroundHomeScreen,
            ]}
            locations={[0, 0.2, 0.35, 0.5, 0.65, 0.75, 0.85, 0.93, 0.97, 1]}
            style={styles.gradientOverlay}
          />
        </ImageBackground>

        {/* Additional bottom fade for stronger effect */}
        <LinearGradient
          colors={[
            'transparent',
            'rgba(0, 19, 29, 0.3)',
            'rgba(0, 19, 29, 0.7)',
            'rgba(0, 19, 29, 0.9)',
            COLORS.backgroundHomeScreen,
          ]}
          locations={[0, 0.3, 0.6, 0.85, 1]}
          style={styles.bottomFade}
        />
      </View>

      {/* ✅ OPTIMIZED: 6 Stars Instead of 14+ (60% reduction in animations) */}
      {stars.map((star) => (
        <Animated.View
          key={star.styleKey}
          style={[
            styles.star,
            styles[star.styleKey as keyof typeof styles],
            {
              opacity: star.opacity,
              transform: [{ scale: star.scale }],
            },
          ]}>
          <View style={styles.starDot} />
        </Animated.View>
      ))}

      {/* ✅ PERFORMANCE: Shooting stars and touch interactions removed */}
    </>
  );
} 