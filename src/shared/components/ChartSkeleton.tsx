import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Dimensions,
} from 'react-native';
import Svg, { Path, Circle, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import COLORS from '@/assets/colors';

interface ChartSkeletonProps {
  width: number;
  height: number;
}

// Sleek gray chart skeleton component with smooth highlighting
const ChartSkeleton: React.FC<ChartSkeletonProps> = React.memo(({ width, height }) => {
  // Shimmer animation
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Fade in animation
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    // Shimmer effect
    const shimmerAnimation = Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 1800,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    shimmerAnimation.start();

    return () => {
      shimmerAnimation.stop();
    };
  }, []);

  // Generate upward trending points for the skeleton
  const points = React.useMemo(() => {
    const pointCount = 25;
    const padding = 16;
    const usableWidth = width - (padding * 2);
    const usableHeight = height - 32;

    const result = [];
    const startY = height * 0.75; // Start from bottom
    const endY = height * 0.25;   // End near top

    for (let i = 0; i < pointCount; i++) {
      const progress = i / (pointCount - 1);
      const x = padding + progress * usableWidth;

      // Create upward trend with realistic variations
      const trendY = startY + (endY - startY) * progress;
      const volatility = Math.sin(i * 0.8) * 12 + Math.cos(i * 1.3) * 8;
      const microMovement = Math.sin(i * 2.1) * 4;

      const y = Math.max(16, Math.min(height - 16, trendY + volatility + microMovement));
      result.push({ x, y });
    }
    return result;
  }, [width, height]);

  // Create smooth path
  const pathData = React.useMemo(() => {
    if (points.length < 2) return '';

    let path = `M ${points[0].x} ${points[0].y}`;

    for (let i = 1; i < points.length; i++) {
      const current = points[i];
      const previous = points[i - 1];

      // Create smooth bezier curves
      const controlX = (previous.x + current.x) / 2;
      path += ` Q ${controlX} ${previous.y} ${current.x} ${current.y}`;
    }

    return path;
  }, [points]);

  // Shimmer gradient position
  const shimmerTranslateX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-width * 0.5, width * 1.5],
  });

  return (
    <Animated.View style={{
      width,
      height,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: COLORS.background,
      opacity: fadeAnim,
      overflow: 'hidden'
    }}>
      <Svg width={width} height={height}>
        <Defs>
          <SvgLinearGradient 
            id="shimmerGradient" 
            x1="0" 
            y1="0" 
            x2="1" 
            y2="0"
          >
            <Stop offset="0" stopColor="#8E8E93" stopOpacity={0.15} />
            <Stop offset="0.5" stopColor="#8E8E93" stopOpacity={0.6} />
            <Stop offset="1" stopColor="#8E8E93" stopOpacity={0.15} />
          </SvgLinearGradient>
        </Defs>

        {/* Main skeleton line with shimmer */}
        <Path
          d={pathData}
          stroke="url(#shimmerGradient)"
          strokeWidth={2.5}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Subtle dots at key points */}
        {points.filter((_, i) => i % 5 === 0 && i > 0).map((point, i) => (
          <Circle
            key={i}
            cx={point.x}
            cy={point.y}
            r={1.5}
            fill="#8E8E93"
            fillOpacity={0.3}
          />
        ))}

        {/* End point highlight */}
        <Circle
          cx={points[points.length - 1]?.x}
          cy={points[points.length - 1]?.y}
          r={4}
          fill="#8E8E93"
          fillOpacity={0.2}
        />
        <Circle
          cx={points[points.length - 1]?.x}
          cy={points[points.length - 1]?.y}
          r={2}
          fill="#8E8E93"
          fillOpacity={0.5}
        />
      </Svg>

      {/* Shimmer overlay using Animated.View instead of SVG */}
      <Animated.View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          transform: [{ translateX: shimmerTranslateX }],
        }}
      >
        <LinearGradient
          colors={['transparent', 'rgba(142, 142, 147, 0.2)', 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{
            width: width * 0.5,
            height: '100%',
          }}
        />
      </Animated.View>
    </Animated.View>
  );
});

export default ChartSkeleton; 