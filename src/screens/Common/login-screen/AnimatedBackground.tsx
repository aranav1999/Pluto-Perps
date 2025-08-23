import React, { useEffect, useRef, useState } from 'react';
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

  // ✅ PERFORMANCE: Simple animation frame controller with login performance boost
  const animationFrameRef = useRef<number | null>(null);
  const isAnimatingRef = useRef(false);
  const [shouldReduceIntensity, setShouldReduceIntensity] = useState(false);

  // ✅ PERFORMANCE: Temporarily reduce animation intensity during login flow
  useEffect(() => {
    // Check if we're in login success flow (user just logged in)
    const handleLoginSuccess = () => {
      console.log('[AnimatedBackground] Reducing animation intensity for smooth login');
      setShouldReduceIntensity(true);
      
      // Resume normal intensity after UI settles
      setTimeout(() => {
        setShouldReduceIntensity(false);
        console.log('[AnimatedBackground] Resuming normal animation intensity');
      }, 2000); // 2 seconds for login flow to complete
    };

    // Listen for navigation events that indicate login success
    const navigationSubscription = require('@react-navigation/native').NavigationContainer?.navigationRef?.current?.addListener?.('state', (e: any) => {
      const currentRoute = e.data?.state?.routes?.[e.data?.state?.index];
      if (currentRoute?.name === 'MainTabs') {
        handleLoginSuccess();
      }
    });

    return () => {
      navigationSubscription?.();
    };
  }, []);

  // ✅ PERFORMANCE: Shared animation loop using requestAnimationFrame
  useEffect(() => {
    const animateStars = () => {
      if (!isAnimatingRef.current) return;

      // Update each star's animation state
      stars.forEach((star, index) => {
        const time = Date.now() / 1000; // Time in seconds
        const phase = (index * 0.7) + time; // Stagger animations
        
        // ✅ PERFORMANCE: Reduce animation intensity during login for smooth UX
        const intensityMultiplier = shouldReduceIntensity ? 0.4 : 1.0;
        
        // Calculate smooth opacity and scale values
        const baseOpacity = 0.3 + Math.sin(phase * 0.8) * 0.3 * intensityMultiplier;
        const flickerOpacity = baseOpacity + Math.sin(phase * 3.2) * 0.15 * intensityMultiplier;
        const scale = 0.8 + Math.sin(phase * 0.6) * 0.4 * intensityMultiplier;
        
        // Apply values directly (more performant than Animated.timing chains)
        star.opacity.setValue(Math.max(0.1, Math.min(1, flickerOpacity)));
        star.scale.setValue(Math.max(0.5, Math.min(1.5, scale)));
      });

      // ✅ PERFORMANCE: Reduce frame rate during login
      if (shouldReduceIntensity) {
        setTimeout(() => {
          animationFrameRef.current = requestAnimationFrame(animateStars);
        }, 32); // ~30fps during login instead of 60fps
      } else {
        animationFrameRef.current = requestAnimationFrame(animateStars);
      }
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
  }, [shouldReduceIntensity]);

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