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
import { LineChart } from 'react-native-chart-kit';
import {
  Circle,
  ClipPath,
  Defs,
  Image as SvgImage,
  Line,
  Path,
  Rect,
  G,
  Text as SvgText,
  LinearGradient as SvgLinearGradient,
  Stop,
  Polygon,
} from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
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
  onPriceHover?: (price: number | null, timestamp?: number) => void;
}

const LineGraphSkeleton: React.FC<{ width: number; height: number }> = React.memo(({ width, height }) => {
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const gradientWidth = width * 0.6; // Width of the shimmer gradient

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 1200, // Duration for one shimmer cycle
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
    // Move from off-screen left to off-screen right
    outputRange: [-gradientWidth, width + gradientWidth],
  });

  const baseColor = COLORS.borderDarkColor; // Base color of the skeleton
  const highlightColor = COLORS.lightBackground; // Color of the shimmer highlight

  return (
    <View
      style={{
        width,
        height,
        backgroundColor: baseColor,
        overflow: 'hidden', // Important to clip the gradient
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
        <LinearGradient
          colors={['transparent', highlightColor, 'transparent']}
          style={{ flex: 1 }}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
        />
      </Animated.View>
    </View>
  );
});

/**
 * A line chart that handles its own hover tooltip
 * without the chart's built-in touch events.
 */
const LineGraph: React.FC<LineGraphProps> = ({
  data,
  width,
  executionPrice,
  executionTimestamp,
  timestamps,
  userAvatar,
  executionColor = COLORS.brandGreen,
  isLoading = false,
  onPriceHover,
}) => {
  // The chart height is set to 180px
  const chartHeight = 220;

  // We'll assume the caller either passes a width or we do a default
  const containerWidth = width || Dimensions.get('window').width - 64;

  // Adjusted padding to ensure rightmost points are visible
  const HORIZONTAL_PADDING = 16;
  const usableChartWidth = containerWidth;

  // We'll animate data changes
  const animatedData = useRef(new Animated.Value(0)).current;
  const currentData = useRef(data);
  const [displayData, setDisplayData] = useState(data);

  // Our tooltip state
  const [tooltipPos, setTooltipPos] = useState<{
    x: number;
    y: number;
    index: number;
    price: number;
  } | null>(null);

  // Track if we're currently hovering to change line color
  const [isHovering, setIsHovering] = useState(false);

  // Track current data point index for haptic feedback
  const currentPointIndexRef = useRef<number>(-1);

  // Track last haptic position for distance-based feedback
  const lastHapticPositionRef = useRef<number>(-1);
  const lastHapticTimeRef = useRef<number>(-1);
  const lastPositionRef = useRef<number>(-1);
  const lastTimeRef = useRef<number>(-1);
  const hapticIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isDraggingRef = useRef<boolean>(false);
  const hapticDistanceThreshold = 3; // Trigger haptic every 3 pixels moved - MUCH more responsive

  // Keep track of old data length to see if the data truly changed
  const prevDataLengthRef = useRef(data.length);

  // Precompute min/max
  const dataRange = useMemo(() => {
    if (!data || data.length === 0) return { min: 0, max: 0, range: 0 };
    const min = Math.min(...data);
    const max = Math.max(...data);
    return { min, max, range: max - min };
  }, [data]);

  // Convert potentially second-based timestamps to ms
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

  // Calculate the Y position for a dataPoint
  const interpolateY = useCallback(
    (dataPoint: number) => {
      const availableHeight = chartHeight - 16;
      const ratio =
        (dataPoint - dataRange.min) /
        (dataRange.range === 0 ? 1 : dataRange.range);
      return availableHeight - ratio * availableHeight + 8;
    },
    [dataRange],
  );

  // Simple distance-based haptic feedback - like iOS scroll wheels
  const triggerDistanceBasedHaptic = useCallback((currentX: number) => {
    if (lastHapticPositionRef.current === -1) {
      // First touch
      lastHapticPositionRef.current = currentX;
      Haptics.selectionAsync();
      return;
    }

    // Calculate distance moved since last haptic
    const distanceMoved = Math.abs(currentX - lastHapticPositionRef.current);
    
    // Trigger haptic on EVERY movement - true scroll wheel feel
    if (distanceMoved >= 0.5) {
      // Trigger multiple immediate haptics based on distance
      const hapticCount = Math.min(5, Math.max(1, Math.floor(distanceMoved * 2)));
      
      // Fire haptics immediately without delays
      for (let i = 0; i < hapticCount; i++) {
        Haptics.selectionAsync();
      }
      
      lastHapticPositionRef.current = currentX;
    }
  }, []);

  // Start simple haptic tracking
  const startSimpleHaptics = useCallback(() => {
    // Reset tracking
    lastHapticPositionRef.current = -1;
  }, []);

  const stopSimpleHaptics = useCallback(() => {
    // Reset tracking
    lastHapticPositionRef.current = -1;
  }, []);

  // Called each time the user moves or presses
  const calculateHoverPosition = useCallback(
    (rawX: number) => {
      if (data.length === 0) {
        return;
      }

      // Clamp the X so it doesn't go beyond the chart
      let clampedX = Math.max(0, Math.min(rawX, usableChartWidth));

      const segmentWidth = usableChartWidth / (data.length - 1);
      let index = Math.round(clampedX / segmentWidth);
      index = Math.max(0, Math.min(data.length - 1, index));

      const dataPoint = displayData[index];
      const y = interpolateY(dataPoint);

      setTooltipPos({ x: clampedX, y, index, price: dataPoint });
      
      // Call the callback to update the price in the parent component
      if (onPriceHover) {
        const timestamp = timestamps && timestamps[index] ? timestamps[index] : undefined;
        onPriceHover(dataPoint, timestamp);
      }

      // Return the index for haptic feedback
      return index;
    },
    [data, displayData, usableChartWidth, interpolateY, onPriceHover, timestamps],
  );

  // PanResponder to track finger movement across the overlay
  const panResponder = useMemo(() => {
    return PanResponder.create({
      // Always try to become responder for touches in this area
      onStartShouldSetPanResponder: () => true,
      // Respond to ANY movement - ultra sensitive for scroll wheel feel
      onMoveShouldSetPanResponder: (_, { dx, dy }) => {
        // Capture even the tiniest movements
        return Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001;
      },
      // Grant responder and start continuous haptic stream
      onPanResponderGrant: evt => {
        setIsHovering(true);
        const index = calculateHoverPosition(evt.nativeEvent.locationX);
        // Start continuous haptic stream
        startSimpleHaptics();
        triggerDistanceBasedHaptic(evt.nativeEvent.locationX);
      },
      onPanResponderMove: evt => {
        const index = calculateHoverPosition(evt.nativeEvent.locationX);
        // Track movement to adjust haptic stream speed
        triggerDistanceBasedHaptic(evt.nativeEvent.locationX);
      },
      onPanResponderRelease: () => {
        setIsHovering(false);
        setTooltipPos(null);
        // Stop continuous haptic stream
        stopSimpleHaptics();
        // Reset all tracking
        currentPointIndexRef.current = -1;
        lastHapticPositionRef.current = -1;
        lastHapticTimeRef.current = -1;
        lastPositionRef.current = -1;
        lastTimeRef.current = -1;
        // Reset the price to original when hovering stops
        if (onPriceHover) {
          onPriceHover(null);
        }
      },
      onPanResponderTerminate: () => {
        setIsHovering(false);
        setTooltipPos(null);
        // Stop continuous haptic stream
        stopSimpleHaptics();
        // Reset all tracking
        currentPointIndexRef.current = -1;
        lastHapticPositionRef.current = -1;
        lastHapticTimeRef.current = -1;
        lastPositionRef.current = -1;
        lastTimeRef.current = -1;
        // Reset the price to original when hovering stops
        if (onPriceHover) {
          onPriceHover(null);
        }
      },
      // Request that no parent view intercept this touch
      onPanResponderTerminationRequest: () => false,
      // Prevent other components from becoming responder
      onShouldBlockNativeResponder: () => true,
    });
  }, [calculateHoverPosition, onPriceHover, startSimpleHaptics, stopSimpleHaptics, triggerDistanceBasedHaptic]);

  // Animate from old data to new data only if the array truly changed
  useLayoutEffect(() => {
    const dataChanged =
      data.length !== prevDataLengthRef.current ||
      JSON.stringify(data) !== JSON.stringify(currentData.current);

    if (!dataChanged) {
      return;
    }
    prevDataLengthRef.current = data.length;

    // Start animation
    animatedData.setValue(0);
    const prevData = [...currentData.current];
    currentData.current = data;

    Animated.timing(animatedData, {
      toValue: 1,
      duration: 400,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    }).start();

    // Linear interpolation for the displayed data
    const id = animatedData.addListener(({ value }) => {
      const newData = data.map((target, i) => {
        // If prevData didn't have this point, animate from the bottom of the new data range
        const start = prevData[i] ?? dataRange.min;
        return start + (target - start) * value;
      });
      setDisplayData(newData);
    });

    return () => {
      animatedData.removeListener(id);
    };
  }, [data, animatedData]);

  // Format date/time
  const formatTimestamp = useCallback((ts: number) => {
    if (!ts) return '';
    const inMs = ts < 10000000000 ? ts * 1000 : ts;
    const d = new Date(inMs);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, []);

  // Format price
  const formatPrice = useCallback((price: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }).format(price);
  }, []);

  // Convert userAvatar into a string URI if possible
  const avatarUri = useMemo(() => {
    if (!userAvatar) return null;

    // For iOS, use original avatar directly without transformation
    if (Platform.OS === 'ios') {
      if (typeof userAvatar === 'string') return userAvatar;
      if (userAvatar.uri) return userAvatar.uri;
      return null;
    }

    // For Android - handle IPFS URLs to avoid 403/429 errors
    if (typeof userAvatar === 'string') {
      const avatarStr = String(userAvatar);
      // Handle IPFS URLs
      if (avatarStr.includes('ipfs.io/ipfs/')) {
        const parts = avatarStr.split('/ipfs/');
        if (parts.length > 1) {
          const ipfsHash = parts[1].split('?')[0]?.split('#')[0];
          if (ipfsHash) {
            return `https://nftstorage.link/ipfs/${ipfsHash}`;
          }
        }
      } else if (avatarStr.startsWith('ipfs://')) {
        const ipfsHash = avatarStr.slice(7).split('?')[0]?.split('#')[0];
        if (ipfsHash) {
          return `https://nftstorage.link/ipfs/${ipfsHash}`;
        }
      }
      // Not an IPFS URL or couldn't extract hash
      return avatarStr;
    }

    // Handle object with URI
    if (userAvatar.uri) {
      const uriStr = String(userAvatar.uri);
      if (uriStr.includes('ipfs.io/ipfs/')) {
        const parts = uriStr.split('/ipfs/');
        if (parts.length > 1) {
          const ipfsHash = parts[1].split('?')[0]?.split('#')[0];
          if (ipfsHash) {
            return `https://nftstorage.link/ipfs/${ipfsHash}`;
          }
        }
      }
      return uriStr;
    }

    return null;
  }, [userAvatar]);

  // Figure out where to place the "execution" marker
  const executionIndex = useMemo(() => {
    if (!executionPrice || data.length === 0) return -1;

    // If we have timestamps
    if (timestamps && timestamps.length === data.length && executionTimestamp) {
      let parsedExecTs =
        typeof executionTimestamp === 'number'
          ? executionTimestamp
          : Date.parse(String(executionTimestamp));

      if (Number.isNaN(parsedExecTs)) {
        // fallback to price-based below if parse failed
      } else {
        parsedExecTs = convertTimestampToMs(parsedExecTs);

        const timeInMs = timestamps.map(t => (t < 10000000000 ? t * 1000 : t));
        const first = timeInMs[0];
        const last = timeInMs[timeInMs.length - 1];
        if (parsedExecTs < first) return 0;
        if (parsedExecTs > last) return data.length - 1;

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

    // fallback: find by price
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

  // Chart config
  const chartConfig = useMemo(
    () => ({
      backgroundColor: COLORS.lightBackground,
      backgroundGradientFrom: COLORS.lightBackground,
      backgroundGradientTo: COLORS.lightBackground,
      decimalPlaces: 2,
      color: () => isHovering ? '#3a3a3a' : COLORS.brandBlue, // Dark dull gray when hovering, blue otherwise
      labelColor: () => COLORS.accessoryDarkColor,
      formatYLabel: (v: string) => `$${v}`,
      style: { borderRadius: 0 },
      propsForDots: { r: '0' },
      propsForBackgroundLines: { strokeWidth: 0 },
      propsForLabels: { fontSize: TYPOGRAPHY.size.xs, display: 'none' }, // Hide axis labels
    }),
    [isHovering],
  );

  // Data to feed to the chart library
  const chartData = useMemo(
    () => ({
      labels: ['', '', '', '', '', ''],
      datasets: [
        {
          data: displayData.length > 0 ? displayData : [0, 0],
          strokeWidth: 3,
          color: () => isHovering ? '#3a3a3a' : COLORS.brandBlue,
        },
      ],
    }),
    [displayData, isHovering],
  );

  // Keep track of each data point's (x, y)
  const pointsRef = useRef<{ x: number; y: number }[]>([]);

  // Render the line filling effect - draws the line from start to hover point
  const renderLineFill = useCallback(() => {
    if (!tooltipPos || pointsRef.current.length === 0) return null;
    
    const hoveredIndex = tooltipPos.index;
    if (hoveredIndex <= 0) return null;

    // Create path data for the line from start to hover point
    let pathData = '';
    for (let i = 0; i <= hoveredIndex; i++) {
      const point = pointsRef.current[i];
      if (!point) continue;
      
      if (i === 0) {
        pathData += `M ${point.x} ${point.y}`;
      } else {
        // Use quadratic curves for smooth line (bezier effect)
        const prevPoint = pointsRef.current[i - 1];
        const controlX = (prevPoint.x + point.x) / 2;
        pathData += ` Q ${controlX} ${prevPoint.y} ${point.x} ${point.y}`;
      }
    }

    return (
      <G>
        <Defs>
          <SvgLinearGradient id="lineGradient" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={COLORS.brandGreen} stopOpacity={1} />
            <Stop offset="1" stopColor={COLORS.brandBlue} stopOpacity={1} />
          </SvgLinearGradient>
        </Defs>
        <Path
          d={pathData}
          stroke="url(#lineGradient)"
          strokeWidth={4}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.9}
        />
      </G>
    );
  }, [tooltipPos]);

  // Render a sleek vertical line at hover position
  const renderVerticalLine = useCallback(() => {
    if (!tooltipPos) return null;
    
    const { x } = tooltipPos;

    return (
      <G>
        <Line
          x1={x}
          y1={8}
          x2={x}
          y2={chartHeight - 8}
          stroke={COLORS.brandBlue}
          strokeWidth={1.5}
          strokeOpacity={0.6}
          strokeDasharray="4,4"
        />
      </G>
    );
  }, [tooltipPos]);

  // Render hover indicator with a sleek dot
  const renderHoverIndicator = useCallback(
    (x: number, y: number, idx: number) => {
      return (
        <React.Fragment key={`hover-${idx}`}>
          {/* Outer glow circle */}
          <Circle
            cx={x}
            cy={y}
            r={8}
            fill={COLORS.brandBlue}
            fillOpacity={0.2}
          />
          {/* Main dot */}
          <Circle
            cx={x}
            cy={y}
            r={5}
            fill={COLORS.brandBlue}
            stroke={COLORS.background}
            strokeWidth={2}
          />
          {/* Inner highlight */}
          <Circle
            cx={x}
            cy={y}
            r={2}
            fill={COLORS.background}
          />
        </React.Fragment>
      );
    },
    [],
  );

  // Called by the chart for each data point
  const renderDotContent = useCallback(
    ({ x, y, index }: { x: number; y: number; index: number }) => {
      pointsRef.current[index] = { x, y };

      const elements: JSX.Element[] = [];

      // If we have an execution marker
      if (executionPrice && index === executionIndex) {
        elements.push(
          <React.Fragment key={`exec-${index}`}>
            {avatarUri ? (
              <>
                <Defs>
                  <ClipPath id={`avatar-clip-${index}`}>
                    <Circle cx={x} cy={y} r={10} />
                  </ClipPath>
                </Defs>
                <Circle
                  cx={x}
                  cy={y}
                  r={11}
                  stroke={executionColor}
                  strokeWidth={2}
                  fill={executionColor}
                />
                <SvgImage
                  x={x - 10}
                  y={y - 10}
                  width={20}
                  height={20}
                  href={{ uri: avatarUri }}
                  clipPath={`url(#avatar-clip-${index})`}
                  preserveAspectRatio="xMidYMid slice"
                />
              </>
            ) : (
              <>
                <Circle
                  cx={x}
                  cy={y}
                  r={8}
                  stroke={executionColor}
                  strokeWidth={3}
                  fill={COLORS.background}
                />
                <Circle cx={x} cy={y} r={4} fill={executionColor} />
              </>
            )}
          </React.Fragment>,
        );
      }

      // Make rightmost point visible
      if (index === data.length - 1) {
        elements.push(
          <Circle
            key={`last-point-${index}`}
            cx={x}
            cy={y}
            r={8}
            fill={COLORS.brandBlue}
            stroke={COLORS.background}
            strokeWidth={2}
          />
        );
      }

      // If user is hovering near this point
      if (tooltipPos && index === tooltipPos.index) {
        elements.push(renderHoverIndicator(x, y, index));
      }

      return elements;
    },
    [
      executionPrice,
      executionIndex,
      avatarUri,
      executionColor,
      tooltipPos,
      renderHoverIndicator,
      data.length,
    ],
  );

  // Combined decorator that renders line fill and vertical line (without area highlight)
  const renderChartDecorator = useCallback(() => {
    const elements: JSX.Element[] = [];

    // Add the line filling effect
    const lineFill = renderLineFill();
    if (lineFill) {
      elements.push(<G key="line-fill">{lineFill}</G>);
    }

    // Add the vertical line indicator
    const verticalLine = renderVerticalLine();
    if (verticalLine) {
      elements.push(<G key="vertical-line">{verticalLine}</G>);
    }

    return elements.length > 0 ? <G>{elements}</G> : null;
  }, [tooltipPos, renderLineFill, renderVerticalLine]);

  return (
    <View style={styles.container}>
      {isLoading ? (
        <LineGraphSkeleton width={containerWidth} height={chartHeight} />
      ) : !data || data.length < 2 ? (
        <View style={styles.noDataContainer}>
          <Text style={styles.noDataText}>No chart data available</Text>
        </View>
      ) : (
        <>
          <LineChart
            data={chartData}
            width={containerWidth}
            height={chartHeight}
            chartConfig={chartConfig}
            bezier
            withDots
            withHorizontalLines={false}
            withVerticalLines={false}
            withHorizontalLabels={false}
            withVerticalLabels={false}
            withShadow={false}
            style={{
              borderRadius: 0,
              paddingRight: 0,
              paddingLeft: 0,
              paddingTop: 0,
              paddingBottom: 0,
              margin: 0,
              backgroundColor: COLORS.lightBackground,
            }}
            renderDotContent={renderDotContent}
            decorator={renderChartDecorator}
          />

          {/* Transparent overlay that captures all pointer events */}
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
    backgroundColor: COLORS.lightBackground,
    overflow: 'hidden',
    marginTop: 24,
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
  if (prev.onPriceHover !== next.onPriceHover) return false;
  if (JSON.stringify(prev.data) !== JSON.stringify(next.data)) return false;

  // Compare timestamps array
  if (
    prev.timestamps &&
    next.timestamps &&
    JSON.stringify(prev.timestamps) !== JSON.stringify(next.timestamps)
  ) {
    return false;
  }

  // Return true if none of the above conditions triggered a return false
  return true;
});
