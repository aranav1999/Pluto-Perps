import React, { useState, useEffect, useRef } from 'react';
import { View, ImageBackground, Animated, Pressable, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { styles } from '../HomeScreen.styles';
import COLORS from '@/assets/colors';

const PlutoImage2 = require('@/assets/images/pluto-bag.png');
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Shooting star interface
interface ShootingStar {
  id: number;
  x: Animated.Value;
  y: Animated.Value;
  opacity: Animated.Value;
  rotation: number;
  segments: Array<{
    x: Animated.Value;
    y: Animated.Value;
    opacity: Animated.Value;
  }>;
}

export const BackgroundEffects = () => {
  // Shooting stars state
  const [shootingStars, setShootingStars] = useState<ShootingStar[]>([]);
  const shootingStarIdRef = useRef(0);

  // Star animation values for realistic star blinking
  const star2Opacity = useRef(new Animated.Value(0.4)).current;
  const star2Glow = useRef(new Animated.Value(0.6)).current;
  const star3Opacity = useRef(new Animated.Value(0.4)).current;
  const star3Glow = useRef(new Animated.Value(0.6)).current;
  const star4Opacity = useRef(new Animated.Value(0.4)).current;
  const star4Glow = useRef(new Animated.Value(0.6)).current;
  const star5Opacity = useRef(new Animated.Value(0.4)).current;
  const star5Glow = useRef(new Animated.Value(0.6)).current;
  const star6Opacity = useRef(new Animated.Value(0.4)).current;
  const star6Glow = useRef(new Animated.Value(0.6)).current;
  const star7Opacity = useRef(new Animated.Value(0.4)).current;
  const star7Glow = useRef(new Animated.Value(0.6)).current;
  const star8Opacity = useRef(new Animated.Value(0.4)).current;
  const star8Glow = useRef(new Animated.Value(0.6)).current;
  const star9Opacity = useRef(new Animated.Value(0.4)).current;
  const star9Glow = useRef(new Animated.Value(0.6)).current;
  const star10Opacity = useRef(new Animated.Value(0.4)).current;
  const star10Glow = useRef(new Animated.Value(0.6)).current;
  const star11Opacity = useRef(new Animated.Value(0.4)).current;
  const star11Glow = useRef(new Animated.Value(0.6)).current;
  const star12Opacity = useRef(new Animated.Value(0.4)).current;
  const star12Glow = useRef(new Animated.Value(0.6)).current;
  const star13Opacity = useRef(new Animated.Value(0.4)).current;
  const star13Glow = useRef(new Animated.Value(0.6)).current;
  const star14Opacity = useRef(new Animated.Value(0.4)).current;
  const star14Glow = useRef(new Animated.Value(0.6)).current;
  const star15Opacity = useRef(new Animated.Value(0.4)).current;
  const star15Glow = useRef(new Animated.Value(0.6)).current;
  
  // Initialize star animations
  useEffect(() => {
    // Create realistic star blinking like actual stars
    const createRealisticStarBlink = (
      opacityAnim: Animated.Value,
      glowAnim: Animated.Value,
      delay: number
    ) => {
      const blink = () => {
        // Quick bright flash (like real star scintillation)
        Animated.sequence([
          Animated.parallel([
            Animated.timing(opacityAnim, {
              toValue: 0.9 + Math.random() * 0.1, // More visible brightness (0.9-1.0)
              duration: 150 + Math.random() * 100, // Very quick flash
              useNativeDriver: true,
            }),
            Animated.timing(glowAnim, {
              toValue: 1.2, // More pronounced glow
              duration: 150 + Math.random() * 100,
              useNativeDriver: true,
            }),
          ]),
          // Smooth fade back to dim
          Animated.parallel([
            Animated.timing(opacityAnim, {
              toValue: 0.2 + Math.random() * 0.2, // More visible dim state (0.2-0.4)
              duration: 800 + Math.random() * 600, // Slower fade
              useNativeDriver: true,
            }),
            Animated.timing(glowAnim, {
              toValue: 0.5 + Math.random() * 0.3, // More visible glow
              duration: 800 + Math.random() * 600,
              useNativeDriver: true,
            }),
          ]),
          // Gentle breathing effect
          Animated.parallel([
            Animated.timing(opacityAnim, {
              toValue: 0.4 + Math.random() * 0.2, // More visible breathing (0.4-0.6)
              duration: 1000 + Math.random() * 500,
              useNativeDriver: true,
            }),
            Animated.timing(glowAnim, {
              toValue: 0.6 + Math.random() * 0.3, // More visible scale
              duration: 1000 + Math.random() * 500,
              useNativeDriver: true,
            }),
          ]),
        ]).start(() => {
          // Random pause before next blink (like real star patterns)
          setTimeout(blink, Math.random() * 1500 + 800); // 0.8-2.3 seconds (faster)
        });
      };

      setTimeout(blink, delay);
    };

    // Start realistic star blinking with more stars immediately to prevent transition flicker
    createRealisticStarBlink(star2Opacity, star2Glow, 0);
    createRealisticStarBlink(star3Opacity, star3Glow, 200);
    createRealisticStarBlink(star4Opacity, star4Glow, 400);
    createRealisticStarBlink(star5Opacity, star5Glow, 600);
    createRealisticStarBlink(star6Opacity, star6Glow, 800);
    createRealisticStarBlink(star7Opacity, star7Glow, 1000);
    createRealisticStarBlink(star8Opacity, star8Glow, 1200);
    createRealisticStarBlink(star9Opacity, star9Glow, 1400);
    createRealisticStarBlink(star10Opacity, star10Glow, 1600);
    createRealisticStarBlink(star11Opacity, star11Glow, 1800);
    createRealisticStarBlink(star12Opacity, star12Glow, 2000);
    createRealisticStarBlink(star13Opacity, star13Glow, 2200);
    createRealisticStarBlink(star14Opacity, star14Glow, 2400);
    createRealisticStarBlink(star15Opacity, star15Glow, 2600);
  }, []);

  // Create shooting star animation
  const createShootingStar = (tapX: number, tapY: number) => {
    const id = shootingStarIdRef.current++;

    // Random start position in upper half
    const startX = Math.random() * SCREEN_WIDTH;
    const startY = Math.random() * (SCREEN_HEIGHT * 0.15); // Top 15% of screen

    // Random end position also in upper half
    const endX = Math.random() * SCREEN_WIDTH;
    const endY = Math.random() * (SCREEN_HEIGHT * 0.4) + (SCREEN_HEIGHT * 0.1); // Between 10% and 50% of screen height

    // Calculate angle based on start and end positions
    const angle = Math.atan2(endY - startY, endX - startX);

    // Create main shooting star and trail segments
    const mainX = new Animated.Value(startX);
    const mainY = new Animated.Value(startY);
    const mainOpacity = new Animated.Value(1);

    // Create trail segments for realistic trailing effect
    const trailSegments = Array.from({ length: 8 }, (_, i) => ({
      x: new Animated.Value(startX),
      y: new Animated.Value(startY),
      opacity: new Animated.Value(0.8 - (i * 0.1)), // Decreasing opacity
    }));

    const shootingStar: ShootingStar = {
      id,
      x: mainX,
      y: mainY,
      opacity: mainOpacity,
      rotation: (angle * 180) / Math.PI,
      segments: trailSegments,
    };

    setShootingStars(prev => [...prev, shootingStar]);

    // Animate the shooting star
    const duration = 1200 + Math.random() * 400; // 1.2-1.6 seconds

    // Animate main star
    Animated.parallel([
      Animated.timing(mainX, {
        toValue: endX,
        duration,
        useNativeDriver: true,
      }),
      Animated.timing(mainY, {
        toValue: endY,
        duration,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(duration * 0.6), // Start fading at 60% of journey
        Animated.timing(mainOpacity, {
          toValue: 0,
          duration: duration * 0.4,
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // Animate trail segments with staggered delays
    trailSegments.forEach((segment, i) => {
      const delay = i * 40; // 40ms delay between each segment

      setTimeout(() => {
        Animated.parallel([
          Animated.timing(segment.x, {
            toValue: endX,
            duration: duration - delay,
            useNativeDriver: true,
          }),
          Animated.timing(segment.y, {
            toValue: endY,
            duration: duration - delay,
            useNativeDriver: true,
          }),
          Animated.sequence([
            Animated.delay((duration - delay) * 0.5),
            Animated.timing(segment.opacity, {
              toValue: 0,
              duration: (duration - delay) * 0.5,
              useNativeDriver: true,
            }),
          ]),
        ]).start();
      }, delay);
    });

    // Remove shooting star after animation
    setTimeout(() => {
      setShootingStars(prev => prev.filter(star => star.id !== id));
    }, duration + 200);
  };

  // Handle tap on upper half
  const handleUpperHalfTap = (event: any) => {
    console.log('🌟 Shooting star tap detected!', event.nativeEvent);
    const { locationX, locationY } = event.nativeEvent;

    // Add very light and subtle haptic feedback
    Haptics.selectionAsync();

    createShootingStar(locationX, locationY);
  };

  return (
    <>
      <View style={styles.backgroundContainer} pointerEvents="none">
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

      {/* Twinkling Stars */}
      <Animated.View
        style={[
          styles.star,
          styles.star2,
          {
            opacity: star2Opacity,
            transform: [{scale: star2Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.star,
          styles.star3,
          {
            opacity: star3Opacity,
            transform: [{scale: star3Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.star,
          styles.star4,
          {
            opacity: star4Opacity,
            transform: [{scale: star4Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.star,
          styles.star5,
          {
            opacity: star5Opacity,
            transform: [{scale: star5Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.star,
          styles.star6,
          {
            opacity: star6Opacity,
            transform: [{scale: star6Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.star,
          styles.star7,
          {
            opacity: star7Opacity,
            transform: [{scale: star7Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.star,
          styles.star8,
          {
            opacity: star8Opacity,
            transform: [{scale: star8Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.star,
          styles.star9,
          {
            opacity: star9Opacity,
            transform: [{scale: star9Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.star,
          styles.star10,
          {
            opacity: star10Opacity,
            transform: [{scale: star10Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.star,
          styles.star11,
          {
            opacity: star11Opacity,
            transform: [{scale: star11Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.star,
          styles.star12,
          {
            opacity: star12Opacity,
            transform: [{scale: star12Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.star,
          styles.star13,
          {
            opacity: star13Opacity,
            transform: [{scale: star13Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.star,
          styles.star14,
          {
            opacity: star14Opacity,
            transform: [{scale: star14Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>
      <Animated.View
        style={[
          styles.star,
          styles.star15,
          {
            opacity: star15Opacity,
            transform: [{scale: star15Glow}],
          },
        ]}
        pointerEvents="none">
        <View style={styles.starDot} />
      </Animated.View>

      {/* Shooting Stars */}
      {shootingStars.map(star => (
        <View
          key={star.id}
          style={styles.shootingStarContainer}
          pointerEvents="none">
          {/* Render trail segments (back to front) */}
          {star.segments.map((segment, index) => (
            <Animated.View
              key={`trail-${index}`}
              style={[
                styles.shootingStarTrail,
                {
                  opacity: segment.opacity,
                  transform: [
                    {translateX: segment.x},
                    {translateY: segment.y},
                    {rotate: `${star.rotation}deg`},
                  ],
                },
              ]}
            />
          ))}
        </View>
      ))}

      {/* Touchable area for shooting stars - positioned on top of all content */}
      <Pressable
        style={[
          styles.upperHalfTouchArea,
          {
            position: 'absolute',
            top: 80, // Below header
            left: 0,
            width: '100%',
            height: SCREEN_HEIGHT * 0.4,
            zIndex: 999, // Very high z-index to be on top
          },
        ]}
        onPress={handleUpperHalfTap}
        pointerEvents="box-none"
      />
    </>
  );
}; 