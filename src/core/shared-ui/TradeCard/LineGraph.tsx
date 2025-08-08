import React, {
  useEffect,
  useRef,
  useMemo,
  useState,
  useCallback,
  useLayoutEffect,
} from 'react';
import {
  View,
  Dimensions,
  Animated,
  Easing,
  PanResponder,
  StyleSheet,
  Text,
  Platform,
} from 'react-native';
import {
  Canvas,
  Path,
  Circle,
  LinearGradient,
  vec,
  Group,
  Line,
} from '@shopify/react-native-skia';
import { 
  useSharedValue, 
  withTiming, 
  Easing as ReanimatedEasing,
  runOnJS,
} from 'react-native-reanimated';
import { LinearGradient as ExpoLinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

interface LineGraphProps {
  data: number[];
  width?: number;
  executionPrice?: number;
  executionTimestamp?: number;
  timestamps?: number[];
  executionColor?: string;
  userAvatar?: any;
  isLoading?: boolean;
  isLive?: boolean;
  onPriceHover?: (price: number | null, timestamp?: number) => void;
}

const LineGraphSkeleton: React.FC<{ width: number; height: number }> = React.memo(({ width, height }) => {
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const gradientWidth = width * 0.6;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 1200,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    animation.start();
    return () => {
      animation.stop();
    };
  }, [shimmerAnim]);

  const translateX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-gradientWidth, width + gradientWidth],
  });

  const baseColor = COLORS.backgroundHomeScreen;
  const highlightColor = COLORS.backgroundHomeScreen;

  return (
    <View
      style={{
        width,
        height,
        backgroundColor: baseColor,
        overflow: 'hidden',
        borderRadius: 0,
      }}
    >
      <Animated.View
        style={{
          width: gradientWidth,
          height: '100%',
          position: 'absolute',
          transform: [{ translateX }],
        }}
      >
        <ExpoLinearGradient
          colors={['transparent', highlightColor, 'transparent']}
          style={{ flex: 1 }}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
        />
      </Animated.View>
    </View>
  );
});

const LineGraph: React.FC<LineGraphProps> = ({
  data,
  width,
  executionPrice,
  executionTimestamp,
  timestamps,
  userAvatar,
  executionColor = COLORS.brandGreen,
  isLoading = false,
  isLive = false,
  onPriceHover,
}) => {
  const chartHeight = 220;
  const containerWidth = width || Dimensions.get('window').width;

  // State for tooltip and hover
  const [tooltipPos, setTooltipPos] = useState<{
    x: number;
    y: number;
    index: number;
    price: number;
  } | null>(null);

  // Hover state
  const [isHovering, setIsHovering] = useState(false);
  const [hoverPathString, setHoverPathString] = useState('');

  // Haptic feedback refs
  const currentPointIndexRef = useRef<number>(-1);
  const lastHapticPositionRef = useRef<number>(-1);

  // Live animation for last point with forced re-renders
  const [lastPointScale, setLastPointScale] = useState(1);
  const [, forceRender] = useState(0);
  const animationStartTime = useRef<number | null>(null);
  const isAnimating = useRef(false);

  // Start animation immediately when isLive changes to true
  useEffect(() => {
    if (isLive) {
      setLastPointScale(1.1); // Start with slight scale to show immediate feedback
      forceRender(prev => prev + 1);
    }
  }, [isLive]);

    // Fast continuous animation when live
  useEffect(() => {
    let animationFrame: number;
    
    if (isLive) {
      isAnimating.current = true;
      animationStartTime.current = null; // Reset start time
      
      const animate = (timestamp: number) => {
        if (!isAnimating.current) return;
        
        if (!animationStartTime.current) {
          animationStartTime.current = timestamp;
        }
        
        // Calculate elapsed time in seconds
        const elapsed = (timestamp - animationStartTime.current) / 1000;
        
        // Fast pulsing animation - 0.8 second cycle
        const cycle = (elapsed % 0.8) / 0.8; // 0 to 1 over 0.8 seconds
        const pingPong = cycle < 0.5 ? cycle * 2 : (1 - cycle) * 2; // 0 to 1 to 0
        
        // Convert to scale range: 1.0 to 1.2 for visible effect
        const scale = 1 + (pingPong * 0.2); // 1.0 to 1.2
        
        setLastPointScale(scale);
        // Force component re-render to ensure Skia Canvas updates
        forceRender(prev => prev + 1);
        
        // Continue animation
        animationFrame = requestAnimationFrame(animate);
      };
      
      // Start animation immediately
      animationFrame = requestAnimationFrame(animate);
    } else {
      // Stop animation and reset
      isAnimating.current = false;
      setLastPointScale(1);
      animationStartTime.current = null;
      forceRender(prev => prev + 1);
    }

    return () => {
      isAnimating.current = false;
      if (animationFrame) {
        cancelAnimationFrame(animationFrame);
      }
    };
  }, [isLive]);

  // Data management
  const currentData = useRef(data);
  const [displayData, setDisplayData] = useState(data);

  // Calculate data range
  const dataRange = useMemo(() => {
    if (!data || data.length === 0) return { min: 0, max: 0, range: 0 };
    const min = Math.min(...data);
    const max = Math.max(...data);
    return { min, max, range: max - min };
  }, [data]);

  // Convert timestamps
  const convertTimestampToMs = (timestamp: number): number => {
    const year2000 = 946684800000;
    if (timestamp < year2000 / 1000) {
      return timestamp * 1000;
    }
    const now = Date.now();
    if (timestamp > 946684800 && timestamp < now / 100) {
      return timestamp * 1000;
    }
    return timestamp;
  };

  // Calculate points for the line chart - minimal padding to prevent edge cutoff
  const chartPoints = useMemo(() => {
    if (!displayData || displayData.length === 0) return [];
    
    const points: { x: number; y: number }[] = [];
    const padding = 12; // Minimal padding to prevent end points from being cut off
    const availableWidth = containerWidth - (padding * 2);
    const availableHeight = chartHeight - 32;
    
    displayData.forEach((value, index) => {
      const x = padding + (index / Math.max(1, displayData.length - 1)) * availableWidth;
      const normalizedValue = dataRange.range === 0 ? 0.5 : (value - dataRange.min) / dataRange.range;
      const y = padding + availableHeight - (normalizedValue * availableHeight);
      points.push({ x, y });
    });
    
    return points;
  }, [displayData, containerWidth, chartHeight, dataRange]);

  // Create main line path string
  const linePathString = useMemo(() => {
    if (chartPoints.length < 2) return '';
    
    let pathData = `M ${chartPoints[0].x} ${chartPoints[0].y}`;
    
    for (let i = 1; i < chartPoints.length; i++) {
      const prevPoint = chartPoints[i - 1];
      const currentPoint = chartPoints[i];
      
      if (i === 1) {
        pathData += ` L ${currentPoint.x} ${currentPoint.y}`;
      } else {
        const controlX = (prevPoint.x + currentPoint.x) / 2;
        pathData += ` Q ${controlX} ${prevPoint.y} ${currentPoint.x} ${currentPoint.y}`;
      }
    }
    
    return pathData;
  }, [chartPoints]);

  // Find execution index
  const executionIndex = useMemo(() => {
    if (!executionPrice || data.length === 0) return -1;

    if (timestamps && timestamps.length === data.length && executionTimestamp) {
      let parsedExecTs = typeof executionTimestamp === 'number'
        ? executionTimestamp
        : Date.parse(String(executionTimestamp));

      if (!Number.isNaN(parsedExecTs)) {
        parsedExecTs = convertTimestampToMs(parsedExecTs);
        const timeInMs = timestamps.map(t => (t < 10000000000 ? t * 1000 : t));
        
        let closest = 0;
        let minDiff = Math.abs(timeInMs[0] - parsedExecTs);
        for (let i = 1; i < timeInMs.length; i++) {
          const diff = Math.abs(timeInMs[i] - parsedExecTs);
          if (diff < minDiff) {
            minDiff = diff;
            closest = i;
          }
        }
        return closest;
      }
    }

    // Fallback: find by price
    let idx = 0;
    let best = Math.abs(data[0] - executionPrice);
    for (let i = 1; i < data.length; i++) {
      const diff = Math.abs(data[i] - executionPrice);
      if (diff < best) {
        best = diff;
        idx = i;
      }
    }
    return idx;
  }, [data, timestamps, executionPrice, executionTimestamp]);

  // Haptic feedback functions
  const triggerPointBasedHaptic = useCallback((pointIndex: number) => {
    // Trigger haptic only when moving to a different data point
    if (currentPointIndexRef.current !== pointIndex) {
      currentPointIndexRef.current = pointIndex;
      Haptics.selectionAsync();
    }
  }, []);

  // Update hover path when tooltip changes
  useEffect(() => {
    if (!tooltipPos || chartPoints.length === 0) {
      setHoverPathString('');
      return;
    }
    
    const endIndex = Math.min(tooltipPos.index, chartPoints.length - 1);
    
    if (endIndex < 0) {
      setHoverPathString('');
      return;
    }
    
    let pathData = `M ${chartPoints[0].x} ${chartPoints[0].y}`;
    
    for (let i = 1; i <= endIndex; i++) {
      const prevPoint = chartPoints[i - 1];
      const currentPoint = chartPoints[i];
      
      if (i === 1) {
        pathData += ` L ${currentPoint.x} ${currentPoint.y}`;
      } else {
        const controlX = (prevPoint.x + currentPoint.x) / 2;
        pathData += ` Q ${controlX} ${prevPoint.y} ${currentPoint.x} ${currentPoint.y}`;
      }
    }
    
    setHoverPathString(pathData);
  }, [tooltipPos, chartPoints]);

  // Calculate hover position
  const calculateHoverPosition = useCallback((rawX: number) => {
    if (data.length === 0 || chartPoints.length === 0) return -1;

    const clampedX = Math.max(0, Math.min(rawX, containerWidth));
    const segmentWidth = (containerWidth - 24) / Math.max(1, data.length - 1); // Account for padding
    let index = Math.round((clampedX - 12) / segmentWidth);
    index = Math.max(0, Math.min(data.length - 1, index));

    const dataPoint = displayData[index];
    const point = chartPoints[index];
    
    if (point) {
      setTooltipPos({ x: point.x, y: point.y, index, price: dataPoint });
      
      if (onPriceHover) {
        const timestamp = timestamps && timestamps[index] ? timestamps[index] : undefined;
        onPriceHover(dataPoint, timestamp);
      }
    }

    return index;
  }, [data, displayData, containerWidth, chartPoints, onPriceHover, timestamps]);

  // Pan responder for touch handling
  const panResponder = useMemo(() => {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Always capture movement to prevent parent scroll
        return Math.abs(gestureState.dx) > 0 || Math.abs(gestureState.dy) > 0;
      },
      onPanResponderGrant: evt => {
        setIsHovering(true);
        const index = calculateHoverPosition(evt.nativeEvent.locationX);
        if (index >= 0) {
          triggerPointBasedHaptic(index);
        }
      },
      onPanResponderMove: evt => {
        const index = calculateHoverPosition(evt.nativeEvent.locationX);
        if (index >= 0) {
          triggerPointBasedHaptic(index);
        }
      },
      onPanResponderRelease: () => {
        setIsHovering(false);
        setTooltipPos(null);
        setHoverPathString('');
        currentPointIndexRef.current = -1;
        lastHapticPositionRef.current = -1;
        if (onPriceHover) {
          onPriceHover(null);
        }
      },
      onPanResponderTerminate: () => {
        setIsHovering(false);
        setTooltipPos(null);
        setHoverPathString('');
        currentPointIndexRef.current = -1;
        lastHapticPositionRef.current = -1;
        if (onPriceHover) {
          onPriceHover(null);
        }
      },
      // Never allow other gestures to take over when user is interacting with graph
      onPanResponderTerminationRequest: () => false,
      // Always block native responders (including scroll views) when interacting
      onShouldBlockNativeResponder: () => true,
      // Reject other gesture handlers to maintain exclusive control
      onPanResponderReject: () => {
        // Reset state if gesture is rejected
        setIsHovering(false);
        setTooltipPos(null);
        setHoverPathString('');
        currentPointIndexRef.current = -1;
        lastHapticPositionRef.current = -1;
        if (onPriceHover) {
          onPriceHover(null);
        }
      },
    });
  }, [calculateHoverPosition, onPriceHover, triggerPointBasedHaptic]);

  // Animate data changes
  useLayoutEffect(() => {
    const dataChanged = data.length !== currentData.current.length ||
      JSON.stringify(data) !== JSON.stringify(currentData.current);

    if (!dataChanged) return;

    const prevData = [...currentData.current];
    currentData.current = data;

    // Simple data interpolation
    const startTime = Date.now();
    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / 400, 1);
      
      const newData = data.map((target, i) => {
        const start = prevData[i] ?? dataRange.min;
        return start + (target - start) * progress;
      });
      
      setDisplayData(newData);
      
      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };
    
    requestAnimationFrame(animate);
  }, [data, dataRange]);

  // Don't render the chart if we don't have valid path data
  if (!linePathString || chartPoints.length < 2) {
    return (
      <View style={styles.container}>
        <View style={styles.noDataContainer}>
          <Text style={styles.noDataText}>No chart data available</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {isLoading ? (
        <LineGraphSkeleton width={containerWidth} height={chartHeight} />
      ) : (
        <>
          <Canvas style={{width: containerWidth, height: chartHeight}}>
            <Group>
              {/* Main line path - filled initially with brand color */}
              {!isHovering ? (
                <Path
                  path={linePathString}
                  style="stroke"
                  strokeWidth={3}
                  color={COLORS.brandBlue} // Filled with brand color initially
                  strokeCap="round"
                  strokeJoin="round"
                />
              ) : (
                <Group>
                  {/* Left portion - filled with brand color */}
                  {hoverPathString && (
                    <Path
                      path={hoverPathString}
                      style="stroke"
                      strokeWidth={3}
                      color={COLORS.brandBlue} // Left portion filled
                      strokeCap="round"
                      strokeJoin="round"
                    />
                  )}

                  {/* Right portion - unfilled with metallic gray */}
                  {tooltipPos && (
                    <Path
                      path={`M ${chartPoints[tooltipPos.index].x} ${
                        chartPoints[tooltipPos.index].y
                      } ${chartPoints
                        .slice(tooltipPos.index + 1)
                        .map(point => `L ${point.x} ${point.y}`)
                        .join(' ')}`}
                      style="stroke"
                      strokeWidth={3}
                      color="rgba(142, 142, 147, 0.3)" // Right portion unfilled (metallic gray)
                      strokeCap="round"
                      strokeJoin="round"
                    />
                  )}
                </Group>
              )}

              {/* Hover vertical line */}
              {tooltipPos && isHovering && (
                <Line
                  p1={vec(tooltipPos.x, 0)}
                  p2={vec(tooltipPos.x, chartHeight)}
                  color={COLORS.brandBlue}
                  strokeWidth={1.5}
                  opacity={0.6}
                />
              )}

              {/* Data points */}
              {chartPoints.map((point, index) => {
                // Last point indicator with live animation
                if (index === chartPoints.length - 1) {
                  const baseRadius = isLive ? 4 : 6; // Smaller when live
                  // Use direct scale value for smooth rendering
                  const animatedRadius = baseRadius * lastPointScale;

                  return (
                    <Group key={`last-${index}`}>
                      {/* Single filled circle - brand blue color */}
                      <Circle
                        cx={point.x}
                        cy={point.y}
                        r={animatedRadius}
                        color={COLORS.brandBlue}
                      />
                      {/* Subtle outer glow when live */}
                      {isLive && (
                        <Circle
                          cx={point.x}
                          cy={point.y}
                          r={animatedRadius + 2}
                          style="stroke"
                          color={COLORS.brandBlue}
                          strokeWidth={0.5}
                          opacity={0.15}
                        />
                      )}
                    </Group>
                  );
                }

                // Execution marker
                if (executionPrice && index === executionIndex) {
                  return (
                    <Group key={`exec-${index}`}>
                      <Circle
                        cx={point.x}
                        cy={point.y}
                        r={8}
                        color={COLORS.backgroundHomeScreen}
                      />
                      <Circle
                        cx={point.x}
                        cy={point.y}
                        r={8}
                        style="stroke"
                        color={executionColor}
                        strokeWidth={3}
                      />
                      <Circle
                        cx={point.x}
                        cy={point.y}
                        r={4}
                        color={executionColor}
                      />
                    </Group>
                  );
                }

                return null;
              })}

              {/* Hover indicator */}
              {tooltipPos && isHovering && (
                <Group>
                  <Circle
                    cx={tooltipPos.x}
                    cy={tooltipPos.y}
                    r={8}
                    color={COLORS.brandBlue} // Back to original brand blue
                    opacity={0.2}
                  />
                  <Circle
                    cx={tooltipPos.x}
                    cy={tooltipPos.y}
                    r={5}
                    color={COLORS.backgroundHomeScreen}
                  />
                  <Circle
                    cx={tooltipPos.x}
                    cy={tooltipPos.y}
                    r={5}
                    style="stroke"
                    color={COLORS.brandBlue} // Back to original brand blue
                    strokeWidth={2}
                  />
                  <Circle
                    cx={tooltipPos.x}
                    cy={tooltipPos.y}
                    r={2}
                    color={COLORS.backgroundHomeScreen}
                  />
                </Group>
              )}
            </Group>
          </Canvas>

          {/* Touch overlay */}
          <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers} />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    width: '100%',
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.backgroundHomeScreen, // Changed from lightBackground to background for dark theme
    overflow: 'hidden',
    marginTop: 0, // Removed margin to blend seamlessly
  },
  noDataContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    height: '100%',
  },
  noDataText: {
    color: COLORS.accessoryDarkColor,
    fontSize: TYPOGRAPHY.size.sm,
  },
});

export default React.memo(LineGraph, (prev, next) => {
  if (prev.data.length !== next.data.length) return false;
  if (prev.executionPrice !== next.executionPrice) return false;
  if (prev.executionTimestamp !== next.executionTimestamp) return false;
  if (prev.width !== next.width) return false;
  if (prev.isLoading !== next.isLoading) return false;
  if (prev.isLive !== next.isLive) return false;
  if (prev.onPriceHover !== next.onPriceHover) return false;
  if (JSON.stringify(prev.data) !== JSON.stringify(next.data)) return false;

  if (
    prev.timestamps &&
    next.timestamps &&
    JSON.stringify(prev.timestamps) !== JSON.stringify(next.timestamps)
  ) {
    return false;
  }

  return true;
});
