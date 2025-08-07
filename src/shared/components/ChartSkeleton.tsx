import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Dimensions,
} from 'react-native';
import Svg, { Path, Circle, Defs, LinearGradient as SvgLinearGradient, Stop, ClipPath, Rect } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import COLORS from '@/assets/colors';

interface ChartSkeletonProps {
  width: number;
  height: number;
}

// Sleek gray chart skeleton component with candles and loading shimmer effects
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

    // Faster shimmer effect with loading-style animation
    const shimmerAnimation = Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 1200,
        easing: Easing.bezier(0.4, 0.0, 0.2, 1),
        useNativeDriver: false, // Changed to false for opacity and transform interpolation
      })
    );
    shimmerAnimation.start();

    return () => {
      shimmerAnimation.stop();
    };
  }, []);

  // Generate candle data for the skeleton
  const candles = React.useMemo(() => {
    const candleCount = 25;
    const padding = 8;
    const usableWidth = width - (padding * 2);
    const candleWidth = usableWidth / candleCount * 0.75; // Wider candles, less spacing
    const candleSpacing = usableWidth / candleCount;

    const result = [];
    const minY = 8;
    const maxY = height - 8;
    const usableHeight = maxY - minY;

    for (let i = 0; i < candleCount; i++) {
      const x = padding + i * candleSpacing + candleSpacing / 2;
      
      // Create upward trend with more dramatic variations, moved up in container
      const trendProgress = i / (candleCount - 1);
      const baseY = maxY - (trendProgress * usableHeight * 0.7) - usableHeight * 0.15; // Move up by 15%
      const volatility = Math.sin(i * 0.3) * 25 + Math.cos(i * 0.7) * 20;
      
      const centerY = baseY + volatility;
      
      // Generate much larger candle bodies
      const bodyHeight = 30 + Math.random() * 50; // Increased from 20-60 to 30-80
      const wickLength = 8 + Math.random() * 25; // Slightly shorter wicks
      
      // Create more realistic price spreads
      const priceSpread = 8 + Math.random() * 20;
      const open = centerY + (Math.random() - 0.5) * priceSpread;
      const close = centerY + (Math.random() - 0.5) * priceSpread;
      
      // Ensure larger body height
      const actualBodyHeight = Math.max(bodyHeight, Math.abs(close - open) + 15);
      const bodyTop = Math.min(open, close);
      const bodyBottom = bodyTop + actualBodyHeight;
      
      const high = Math.max(minY, bodyTop - wickLength);
      const low = Math.min(maxY, bodyBottom + wickLength);
      
      result.push({
        x,
        width: candleWidth,
        open: Math.max(minY, Math.min(maxY, open)),
        high: Math.max(minY, Math.min(maxY, high)),
        low: Math.max(minY, Math.min(maxY, low)),
        close: Math.max(minY, Math.min(maxY, close)),
        isGreen: close < open,
      });
    }
    return result;
  }, [width, height]);

  // Loading-style shimmer animation with movement and opacity
  const shimmerOpacity = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.1, 0.6],
  });

  const shimmerTranslateX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-100, 100],
  });

  return (
    <Animated.View style={{
      width,
      height,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: COLORS.backgroundHomeScreen,
      opacity: fadeAnim,
    }}>
      <Svg width={width} height={height}>
        <Defs>
          <SvgLinearGradient 
            id="candleBase" 
            x1="0" 
            y1="0" 
            x2="1" 
            y2="0"
          >
            <Stop offset="0" stopColor="#8E8E93" stopOpacity={0.15} />
            <Stop offset="0.5" stopColor="#8E8E93" stopOpacity={0.25} />
            <Stop offset="1" stopColor="#8E8E93" stopOpacity={0.15} />
          </SvgLinearGradient>
        </Defs>

        {/* Render candles */}
        {candles.map((candle, i) => {
          const bodyTop = Math.min(candle.open, candle.close);
          const bodyBottom = Math.max(candle.open, candle.close);
          
          return (
            <React.Fragment key={i}>
              {/* Wick */}
              <Path
                d={`M ${candle.x} ${candle.high} L ${candle.x} ${candle.low}`}
                stroke="#8E8E93"
                strokeWidth={1}
                strokeOpacity={0.3}
              />
              
              {/* Candle body - base layer */}
              <Rect
                x={candle.x - candle.width/2}
                y={bodyTop}
                width={candle.width}
                height={bodyBottom - bodyTop}
                fill="url(#candleBase)"
                stroke="#8E8E93"
                strokeWidth={0.5}
                strokeOpacity={0.2}
                rx={1}
              />
            </React.Fragment>
          );
        })}
      </Svg>

      {/* Loading shimmer effects with sweep animation */}
      {candles.map((candle, i) => {
        const bodyTop = Math.min(candle.open, candle.close);
        const bodyBottom = Math.max(candle.open, candle.close);
        const bodyHeight = bodyBottom - bodyTop;
        
        return (
          <Animated.View
            key={`shimmer-${i}`}
            style={{
              position: 'absolute',
              left: candle.x - candle.width/2,
              top: bodyTop,
              width: candle.width,
              height: bodyHeight,
              opacity: shimmerOpacity,
              overflow: 'hidden',
              borderRadius: 1,
            }}
          >
            <Animated.View
              style={{
                width: '200%',
                height: '100%',
                transform: [{ translateX: shimmerTranslateX }],
              }}
            >
              <LinearGradient
                colors={[
                  'transparent',
                  'rgba(142, 142, 147, 0.3)',
                  'rgba(142, 142, 147, 0.6)',
                  'rgba(142, 142, 147, 0.3)',
                  'transparent'
                ]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: 1,
                }}
              />
            </Animated.View>
          </Animated.View>
        );
      })}
    </Animated.View>
  );
});

export default ChartSkeleton;
