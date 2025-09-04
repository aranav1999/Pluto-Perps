import React, { useEffect, useState, useRef, memo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  StyleSheet,
  TextInput,
  StatusBar,
  Animated,
  Easing,
  Dimensions,
  Platform,
  Modal,
  TouchableWithoutFeedback
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SvgUri } from 'react-native-svg';
import LottieView from 'lottie-react-native';
import { useTranslation } from 'react-i18next';

import { styles } from '../screens/SwapScreen.styles';
import COLORS from '@/assets/colors';
import { TokenInfo } from '@/modules/data-module';
import { SwapProvider } from '../services/tradeService';
import dogWakingAnimation from '@/assets/animation/dog-waking.json';
import { useAnalytics } from '@/shared/services/analyticsService';
import TYPOGRAPHY from '@/assets/typography';

const { width } = Dimensions.get('window');

// Utility function to format numbers to 4 decimal places for UI display
export const formatDisplayNumber = (value: string | number): string => {
  if (!value || value === '0' || value === 0) return '0';
  
  const numValue = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(numValue)) return '0';
  
  // For very small numbers, show up to 8 decimal places to avoid scientific notation
  if (numValue < 0.0001 && numValue > 0) {
    return numValue.toFixed(8).replace(/\.?0+$/, '');
  }
  
  // For normal numbers, show up to 4 decimal places
  return numValue.toFixed(4).replace(/\.?0+$/, '');
};

// Animated Number Component for smooth value transitions
export const AnimatedNumber = memo(({
  value,
  style,
  animationDuration = 600,
  prefix = '',
  suffix = '',
  formatFn,
  numberOfLines = 1,
  ellipsizeMode = 'tail',
  highlightColor = COLORS.brandPrimary
}: {
  value: string | number;
  style?: any;
  animationDuration?: number;
  prefix?: string;
  suffix?: string;
  formatFn?: (val: string | number) => string;
  numberOfLines?: number;
  ellipsizeMode?: 'head' | 'middle' | 'tail' | 'clip';
  highlightColor?: string;
}) => {
  const [displayValue, setDisplayValue] = useState(value);
  const animationValue = useRef(new Animated.Value(0)).current;
  const previousValue = useRef(value);

  useEffect(() => {
    // Only animate if the value actually changed and it's not empty
    if (previousValue.current !== value && String(value).trim() !== '') {
      // Reset animation value to 0 and start animation
      animationValue.setValue(0);

      // Start animation sequence
      Animated.sequence([
        // Phase 1: Fade out and transform
        Animated.timing(animationValue, {
          toValue: 0.5,
          duration: animationDuration / 2,
          easing: Easing.bezier(0.4, 0.0, 0.2, 1),
          useNativeDriver: false, // Use JS driver for all animations
        }),
        // Phase 2: Update value and fade back in
        Animated.timing(animationValue, {
          toValue: 1,
          duration: animationDuration / 2,
          easing: Easing.bezier(0.4, 0.0, 0.2, 1),
          useNativeDriver: false,
        })
      ]).start();

      // Update display value at the midpoint
      const timer = setTimeout(() => {
        setDisplayValue(value);
      }, animationDuration / 2);

      previousValue.current = value;

      return () => clearTimeout(timer);
    }
  }, [value, animationDuration, animationValue]);

  const formattedValue = formatFn ? formatFn(displayValue) : String(displayValue);

  // Get the original color from style or use default
  const originalColor = style?.color || COLORS.white;

  // Create interpolated values for smooth animations
  const opacity = animationValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.3, 1],
  });

  const scale = animationValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.96, 1],
  });

  const translateY = animationValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, -3, 0],
  });

  const color = animationValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [originalColor, highlightColor, originalColor],
  });

  return (
    <Animated.Text
      style={[
        style,
        {
          opacity,
          color,
          transform: [
            { scale },
            { translateY }
          ],
        }
      ]}
      numberOfLines={numberOfLines}
      ellipsizeMode={ellipsizeMode}
    >
      {prefix}{formattedValue}{suffix}
    </Animated.Text>
  );
});

// Circular Countdown Timer Component - Ring that progressively empties
export const CircularCountdown = ({
  duration = 5000, // Reduced to 5 seconds to match new API cooldown period
  size = 20,
  onComplete
}: {
  duration?: number;
  size?: number;
  onComplete?: () => void;
}) => {
  const progressValue = useRef(new Animated.Value(1)).current; // Start at 1 (full)

  useEffect(() => {
    // Reset and animate progress from full (1) to empty (0)
    progressValue.setValue(1);

    Animated.timing(progressValue, {
      toValue: 0,
      duration: duration,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start((finished) => {
      if (finished && onComplete) {
        onComplete();
      }
    });

    return () => {
      progressValue.stopAnimation();
      progressValue.setValue(1);
    };
  }, [duration, progressValue, onComplete]);

  const totalSegments = 24; // Reduced segments for better performance with faster animation
  const borderWidth = 2;

  // Create individual segment
  const createSegment = (index: number) => {
    const segmentAngle = 360 / totalSegments;
    const startAngle = index * segmentAngle - 90; // Start from top

    // Each segment disappears when progress reaches its threshold
    const segmentThreshold = (totalSegments - 1 - index) / totalSegments; // Reverse order for clockwise emptying

    const opacity = progressValue.interpolate({
      inputRange: [segmentThreshold - 0.02, segmentThreshold],
      outputRange: [1, 0],
      extrapolate: 'clamp',
    });

    return (
      <Animated.View
        key={index}
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: borderWidth,
          borderColor: 'transparent',
          borderTopColor: COLORS.brandPrimary,
          opacity: opacity,
          transform: [{ rotate: `${startAngle}deg` }],
        }}
      />
    );
  };

  // Generate all segments
  const segments = [];
  for (let i = 0; i < totalSegments; i++) {
    segments.push(createSegment(i));
  }

  return (
    <View style={{
      width: size,
      height: size,
      justifyContent: 'center',
      alignItems: 'center',
      position: 'relative',
    }}>
      {/* Background circle */}
      <View
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 1,
          borderColor: COLORS.greyDark + '15',
        }}
      />

      {/* Animated ring segments that disappear progressively clockwise */}
      {segments}

      {/* Center circle to clean up the middle */}
      <View
        style={{
          position: 'absolute',
          width: size - (borderWidth * 2 + 2),
          height: size - (borderWidth * 2 + 2),
          borderRadius: (size - (borderWidth * 2 + 2)) / 2,
          backgroundColor: COLORS.lighterBackground,
        }}
      />
    </View>
  );
};

// Enhanced Shimmer effect component for loading states
export const Shimmer = ({
  width: componentWidth,
  height,
  style,
  borderRadius = 4
}: {
  width: number | string,
  height: number | string,
  style?: any,
  borderRadius?: number
}) => {
  const animatedValue = useRef(new Animated.Value(0)).current;
  const actualWidth = typeof componentWidth === 'number' ? componentWidth : 100;

  useEffect(() => {
    const shimmerAnimation = Animated.loop(
      Animated.timing(animatedValue, {
        toValue: 1,
        duration: 1200,
        easing: Easing.linear,
        useNativeDriver: false
      })
    );

    shimmerAnimation.start();

    return () => {
      shimmerAnimation.stop();
      animatedValue.setValue(0);
    };
  }, []);

  // Create a more smooth gradient effect
  const shimmerOpacity = animatedValue.interpolate({
    inputRange: [0, 0.3, 0.6, 1],
    outputRange: [0.1, 0.2, 0.1, 0.1]
  });

  // Create a smoother horizontal movement
  const translateX = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [-actualWidth * 1.5, actualWidth * 1.5]
  });

  return (
    <View
      style={[
        {
          width: componentWidth,
          height,
          backgroundColor: COLORS.darkerBackground,
          overflow: 'hidden',
          borderRadius: borderRadius
        },
        style
      ]}
    >
      <Animated.View
        style={{
          width: '150%',
          height: '100%',
          transform: [{ translateX }],
          opacity: shimmerOpacity,
          backgroundColor: COLORS.greyDark,
          position: 'absolute',
          left: '-25%',
          top: 0
        }}
      />
    </View>
  );
};

// Enhanced TokenSkeleton for cohesive loading state
const TokenRowSkeleton = ({ isInput = true }: { isInput?: boolean }) => (
  <View style={styles.tokenRow}>
    <View style={styles.tokenRowMainSection}>
      {/* Token icon placeholder */}
      <Shimmer width={36} height={36} borderRadius={18} style={{ marginRight: 12 }} />

      <View style={styles.tokenInfo}>
        {/* Token symbol placeholder */}
        <Shimmer
          width={80}
          height={20}
          borderRadius={8}
          style={{ marginBottom: isInput ? 6 : 0 }}
        />

        {/* Balance placeholder - only show for input token */}
        {isInput && (
          <Shimmer
            width={120}
            height={14}
            borderRadius={8}
            style={{ marginTop: 2 }}
          />
        )}
      </View>

      <View style={styles.valueContainer}>
        {/* Value label placeholder */}

        {/* Token value placeholder */}
        <Shimmer
          width={90}
          height={22}
          borderRadius={8}
          style={{ marginVertical: 4 }}
        />

        {/* Fiat value placeholder */}
        <Shimmer
          width={60}
          height={12}
          borderRadius={8}
        />
      </View>
    </View>
  </View>
);

// Provider Selection Component
export const ProviderSelector = ({
  providers,
  activeProvider,
  setActiveProvider,
  isProviderAvailable
}: {
  providers: SwapProvider[];
  activeProvider: SwapProvider;
  setActiveProvider: (provider: SwapProvider) => void;
  isProviderAvailable: (provider: SwapProvider) => boolean;
}) => (
  <View style={styles.providerButtons}>
    {providers.map(provider => (
      <TouchableOpacity
        key={provider}
        style={[
          styles.providerButton,
          activeProvider === provider && {
            backgroundColor: COLORS.lightBackground,
            borderWidth: 1,
            borderColor: COLORS.brandPrimary
          },
          !isProviderAvailable(provider) && { opacity: 0.5 }
        ]}
        onPress={() => {
          if (isProviderAvailable(provider)) {
            setActiveProvider(provider);
          } else {
            // Alert is handled in the main component
          }
        }}
      >
        <Text
          style={[
            styles.providerButtonText,
            activeProvider === provider && {
              color: COLORS.brandPrimary
            }
          ]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {provider}{!isProviderAvailable(provider) ? ' (soon)' : ''}
        </Text>
      </TouchableOpacity>
    ))}
  </View>
);

// Token Selection Row Component (memoized to prevent re-renders)
export const TokenRow = memo(({
  token,
  balance,
  isInput,
  value,
  fiatValue,
  onPress,
  connected,
  isLoading = false,
  isCalculatingOutput = false,
  showCooldown = false,
  onCooldownComplete,
  hasInsufficientBalance = false,
  showRateSection = false,
  conversionRate,
  onRatePress
}: {
  token: TokenInfo | null;
  balance: number | null;
  isInput: boolean;
  value: string;
  fiatValue: string;
  onPress: () => void;
  connected?: boolean;
  isLoading?: boolean;
  isCalculatingOutput?: boolean;
  showCooldown?: boolean;
  onCooldownComplete?: () => void;
  hasInsufficientBalance?: boolean;
  showRateSection?: boolean;
  conversionRate?: string;
  onRatePress?: () => void;
}) => {
  const { t } = useTranslation();

  // If loading, render the skeleton version
  if (isLoading) {
    return (
      <TokenRowSkeleton isInput={isInput} />
    );
  }

  // Render the full content when loaded
  return (
    <View style={[
      styles.tokenRow,
      hasInsufficientBalance && isInput && {
        borderWidth: 1,
        borderColor: COLORS.errorRed,
        backgroundColor: COLORS.errorRed + '10'
      },
      showRateSection && styles.tokenRowWithRate // Extended height when showing rate
    ]}>
      <TouchableOpacity
        style={styles.tokenRowMainSection}
        onPress={onPress}
      >
        {token?.logoURI ? (
          token.logoURI.toLowerCase().endsWith('.svg') ? (
            <SvgUri
              uri={token.logoURI}
              width={36}
              height={36}
              style={styles.tokenIcon}
              onLoad={() => console.log(`✅ SVG ${token.symbol}: ${token.logoURI}`)}
              onError={(error) => console.log(`❌ SVG ${token.symbol} FAILED:`, token.logoURI, error)}
            />
          ) : (
            <Image
              source={{ uri: token.logoURI }}
              style={styles.tokenIcon}
              resizeMode="contain"
              onLoad={() => console.log(`✅ ${token.symbol}: ${token.logoURI}`)}
              onError={(error) => console.log(`❌ ${token.symbol} IMAGE FAILED:`, token.logoURI, error.nativeEvent)}
            />
          )
        ) : (
          <View style={[styles.tokenIcon, { backgroundColor: COLORS.lighterBackground, justifyContent: 'center', alignItems: 'center' }]}>
            <Text style={{ color: COLORS.white, fontWeight: 'bold', fontSize: 10 }}>
              {token?.symbol?.charAt(0) || '?'}
            </Text>
          </View>
        )}
        <View style={styles.tokenInfo}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={styles.tokenSymbol} numberOfLines={1} ellipsizeMode="tail">
              {token?.symbol || t('common.select')}
            </Text>
            {hasInsufficientBalance && isInput && (
              <Ionicons name="warning" size={16} color={COLORS.errorRed} />
            )}
            {!isInput && (
              <Ionicons
                name="chevron-down"
                size={16}
                color={COLORS.greyMid}
              />
            )}
          </View>
          {isInput ? (
            <Text
              style={[
                styles.tokenBalance,
                hasInsufficientBalance && { color: COLORS.errorRed }
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {balance !== null
                ? `${t('swap.balance')}: ${formatDisplayNumber(balance)} ${token?.symbol || ''}`
                : t('swap.loading')}
              {hasInsufficientBalance && ` • ${t('swap.insufficient')}`}
            </Text>
          ) : (
            <Text
              style={styles.tokenBalance}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {token?.name || t('swap.selectToken')}
            </Text>
          )}
        </View>
        <View style={styles.valueContainer}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {/* Show countdown timer for output when in cooldown */}
            {!isInput && showCooldown && (
              <CircularCountdown
                duration={5000}
                size={16}
                onComplete={onCooldownComplete}
              />
            )}
          </View>
          {/* Show loading skeleton for output amount when calculating */}
          {!isInput && isCalculatingOutput ? (
            <Shimmer
              width={80}
              height={20}
              borderRadius={8}
              style={{ marginVertical: 4 }}
            />
          ) : (
            <AnimatedNumber
              value={value}
              style={isInput ? styles.tokenValue : styles.receiveValue}
              prefix={!isInput ? '+' : ''}
              animationDuration={500}
              numberOfLines={1}
              ellipsizeMode="tail"
              formatFn={(val) => formatDisplayNumber(val)}
            />
          )}
          {/* Show loading skeleton for fiat value when calculating output */}
          {!isInput && isCalculatingOutput ? (
            <Shimmer
              width={50}
              height={12}
              borderRadius={8}
              style={{ marginTop: 2 }}
            />
          ) : (
            <AnimatedNumber
              value={fiatValue}
              style={styles.fiatValue}
              animationDuration={500}
              numberOfLines={1}
              ellipsizeMode="tail"
            />
          )}
        </View>
      </TouchableOpacity>

      {/* Rate Section - only shown for output token */}
      {showRateSection && (
        <>
          {/* Separator Line */}
          <View style={styles.tokenRowSeparator} />

          {/* Rate Section */}
          <TouchableOpacity
            style={styles.tokenRowRateSection}
            onPress={onRatePress}
            activeOpacity={0.7}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <Ionicons name="flash" size={14} color={COLORS.greyMid} />
              <AnimatedNumber
                value={conversionRate || t('swap.calculating')}
                style={[
                  styles.tokenRowRateValue,
                  {
                    fontSize: TYPOGRAPHY.size.sm,
                    color: COLORS.greyMid,
                    marginLeft: 4,
                    textAlign: 'left',
                    flex: 1,
                  }
                ]}
                animationDuration={500}
                numberOfLines={1}
                ellipsizeMode="tail"
              />
            </View>
            <Ionicons name="chevron-forward" size={16} color={COLORS.greyMid} />
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}, (prevProps, nextProps) => {
  // Only re-render if these props actually changed
  return (
    prevProps.isLoading === nextProps.isLoading &&
    prevProps.isCalculatingOutput === nextProps.isCalculatingOutput &&
    prevProps.showCooldown === nextProps.showCooldown &&
    prevProps.token?.address === nextProps.token?.address &&
    prevProps.balance === nextProps.balance &&
    prevProps.value === nextProps.value &&
    prevProps.fiatValue === nextProps.fiatValue &&
    prevProps.hasInsufficientBalance === nextProps.hasInsufficientBalance &&
    prevProps.showRateSection === nextProps.showRateSection &&
    prevProps.conversionRate === nextProps.conversionRate
  );
});

// Swap Info Component
export const SwapInfo = ({
  conversionRate,
  solscanTxSig,
  activeProvider,
  onViewTransaction
}: {
  conversionRate: string;
  solscanTxSig: string;
  activeProvider: SwapProvider;
  onViewTransaction: () => void;
}) => (
  <View style={styles.swapInfoContainer}>
    <View style={styles.swapInfoRow}>
      <Text style={styles.swapInfoLabel}>Rate</Text>
      <Text style={styles.swapInfoValue} numberOfLines={1} ellipsizeMode="tail">
        {conversionRate}
      </Text>
    </View>
    <View style={styles.swapInfoRow}>
      <Text style={styles.swapInfoLabel}>Network Fee</Text>
      <Text style={styles.swapInfoValue}>~0.00005 SOL</Text>
    </View>
    <View style={styles.swapInfoRow}>
      <Text style={styles.swapInfoLabel}>Price Impact</Text>
      <Text style={styles.swapInfoValue}>
        <Text style={{ color: COLORS.brandPrimary }}>~0.05%</Text>
      </Text>
    </View>
    <View style={styles.swapInfoRow}>
      <Text style={styles.swapInfoLabel}>Provider</Text>
      <Text style={[styles.swapInfoValue, { color: COLORS.brandPrimary }]}>
        {activeProvider}
      </Text>
    </View>
    {solscanTxSig && (
      <View style={styles.swapInfoRow}>
        <Text style={styles.swapInfoLabel}>Transaction</Text>
        <TouchableOpacity onPress={onViewTransaction}>
          <Text style={[styles.swapInfoValue, { color: COLORS.brandPrimary }]}>
            View on Solscan
          </Text>
        </TouchableOpacity>
      </View>
    )}
  </View>
);

// Enhanced Status Display Component with Dog Animation
export const StatusDisplay = ({
  loading,
  resultMsg,
  errorMsg
}: {
  loading: boolean;
  resultMsg: string;
  errorMsg: string;
}) => {
  const { t } = useTranslation();

  // Animation values for smooth transitions
  const dogAnimationOpacity = useRef(new Animated.Value(0)).current;
  const statusContentOpacity = useRef(new Animated.Value(0)).current;
  const statusContentScale = useRef(new Animated.Value(0.8)).current;
  const pulseAnimation = useRef(new Animated.Value(1)).current;

  // State for preventing flickering with persistence
  const [currentStatus, setCurrentStatus] = useState('');
  const [currentStage, setCurrentStage] = useState('routing');
  const [stableStatus, setStableStatus] = useState({ primary: '', secondary: '', stage: 'routing' });
  const statusTimerRef = useRef<NodeJS.Timeout | null>(null);
  const stageProgressRef = useRef<{ [key: string]: boolean }>({
    preparation: false,
    signing: false,
    complete: false
  });

  // Enhanced status parsing for better user experience
  const getDetailedStatus = (status: string) => {
    if (!status) return { primary: '', secondary: '', stage: '' };

    // Map actual Jupiter service status messages to detailed explanations using translations
    const statusMap: { [key: string]: { primary: string; secondary: string; stage: string } } = {
      'Getting swap order...': {
        primary: t('swap.status.preparingTransaction'),
        secondary: t('swap.status.gettingBestRate'),
        stage: 'preparation'
      },
      'Processing RFQ swap...': {
        primary: t('swap.status.processingSwap'),
        secondary: t('swap.status.executingGaslessSwap'),
        stage: 'signing'
      },
      'Preparing transaction for signing...': {
        primary: t('swap.status.preparingTransaction'),
        secondary: t('swap.status.buildingTransaction'),
        stage: 'preparation'
      },
      'Please approve the swap transaction...': {
        primary: t('swap.status.approvalRequired'),
        secondary: t('swap.status.approveInWallet'),
        stage: 'signing'
      },
      'Executing swap...': {
        primary: t('swap.status.executingSwap'),
        secondary: t('swap.status.processingOnBlockchain'),
        stage: 'signing'
      },
      'RFQ swap successful!': {
        primary: t('swap.status.swapComplete'),
        secondary: t('swap.status.rfqSwapSuccessful'),
        stage: 'complete'
      },
      'Swap successful!': {
        primary: t('swap.status.swapComplete'),
        secondary: t('swap.status.swapSuccessful'),
        stage: 'complete'
      },
      'Fetching your balance...': {
        primary: t('swap.status.preparingTransaction'),
        secondary: t('swap.status.verifyingBalance'),
        stage: 'preparation'
      }
    };

    // Check for exact matches first
    if (statusMap[status]) {
      return statusMap[status];
    }

    // Check for partial matches with actual Jupiter service patterns
    const lowerStatus = status.toLowerCase();
    if (lowerStatus.includes('getting') || lowerStatus.includes('order') || lowerStatus.includes('balance') || lowerStatus.includes('fetching')) {
      return { primary: t('swap.status.preparingTransaction'), secondary: status, stage: 'preparation' };
    }
    if (lowerStatus.includes('preparing') || lowerStatus.includes('building')) {
      return { primary: t('swap.status.preparingTransaction'), secondary: status, stage: 'preparation' };
    }
    if (lowerStatus.includes('approve') || lowerStatus.includes('sign') || lowerStatus.includes('executing') || lowerStatus.includes('processing')) {
      return { primary: t('swap.status.processingSwap'), secondary: status, stage: 'signing' };
    }
    if (lowerStatus.includes('success') || lowerStatus.includes('complete')) {
      return { primary: t('swap.status.swapComplete'), secondary: status, stage: 'complete' };
    }

    // Default fallback
    return { primary: t('swap.status.preparingTransaction'), secondary: status, stage: 'preparation' };
  };

  // Debounced status updates to prevent flickering
  useEffect(() => {
    if (resultMsg && resultMsg !== currentStatus) {
      const newStatus = getDetailedStatus(resultMsg);

      // Clear any pending timer
      if (statusTimerRef.current) {
        clearTimeout(statusTimerRef.current);
      }

      // Update immediately for first status or significant stage changes
      const isStageChange = newStatus.stage !== stableStatus.stage;
      const isFirstStatus = !stableStatus.primary;

      if (isFirstStatus || isStageChange) {
        setCurrentStatus(resultMsg);
        setCurrentStage(newStatus.stage);
        setStableStatus(newStatus);

        // Mark current and previous stages as completed
        const stageOrder = ['preparation', 'signing', 'complete']; // Reduced to 3 stages
        const currentStageIndex = stageOrder.indexOf(newStatus.stage);

        const newProgress = { ...stageProgressRef.current };
        for (let i = 0; i <= currentStageIndex; i++) {
          newProgress[stageOrder[i]] = true;
        }
        stageProgressRef.current = newProgress;
      } else {
        // For same stage updates, debounce to prevent flickering
        statusTimerRef.current = setTimeout(() => {
          setCurrentStatus(resultMsg);
          setStableStatus(newStatus);
        }, 1200); // 1.2 second minimum display time
      }
    }
  }, [resultMsg, currentStatus, stableStatus]);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (statusTimerRef.current) {
        clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  const detailedStatus = stableStatus.primary ? stableStatus : getDetailedStatus(resultMsg);

  // Smooth dog animation effects (no rotation)
  useEffect(() => {
    if (loading) {
      // Start dog animation with smooth effects
      Animated.parallel([
        Animated.timing(dogAnimationOpacity, {
          toValue: 1,
          duration: 800,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(statusContentOpacity, {
          toValue: 1,
          duration: 900,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.spring(statusContentScale, {
          toValue: 1,
          tension: 50,
          friction: 12,
          useNativeDriver: true,
        }),
      ]).start();

      // Gentle pulse effect - very smooth and subtle
      const pulseSequence = () => {
        Animated.sequence([
          Animated.timing(pulseAnimation, {
            toValue: 1.03,
            duration: 2000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnimation, {
            toValue: 1,
            duration: 2000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]).start(() => {
          if (loading) pulseSequence();
        });
      };

      pulseSequence();
    } else {
      // Hide dog animation when not loading with smooth fade out
      Animated.parallel([
        Animated.timing(dogAnimationOpacity, {
          toValue: 0,
          duration: 500,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(statusContentOpacity, {
          toValue: 0,
          duration: 400,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [loading, detailedStatus.stage, dogAnimationOpacity, statusContentOpacity, statusContentScale, pulseAnimation]);

  // Reset status state when loading stops or error occurs
  useEffect(() => {
    if (!loading || errorMsg) {
      setCurrentStatus('');
      setCurrentStage('routing');
      setStableStatus({ primary: '', secondary: '', stage: 'preparation' });
      stageProgressRef.current = {
        preparation: false,
        signing: false,
        complete: false
      };

      // Clear any pending timers
      if (statusTimerRef.current) {
        clearTimeout(statusTimerRef.current);
        statusTimerRef.current = null;
      }
    }
  }, [loading, errorMsg]);

  return (
    <>
      {loading && (
        <Animated.View
          style={[
            styles.compactStatusContainer,
            {
              opacity: statusContentOpacity,
              transform: [{ scale: statusContentScale }],
            }
          ]}
        >
          {/* Compact Dog Animation */}
          <Animated.View
            style={[
              styles.compactDogContainer,
              {
                opacity: dogAnimationOpacity,
                transform: [
                  { scale: pulseAnimation }
                ],
              }
            ]}
          >
            {/* Small dog animation */}
            <LottieView
              source={dogWakingAnimation}
              autoPlay={loading}
              loop={loading}
              style={styles.compactDogAnimation}
              speed={1.0}
            />
          </Animated.View>

          {/* Compact Status Text */}
          <View style={styles.compactStatusTextContainer}>
            <Text style={styles.compactStatusPrimary} numberOfLines={1} ellipsizeMode="tail">
              {detailedStatus.primary}
            </Text>
            <Text style={styles.compactStatusSecondary} numberOfLines={1} ellipsizeMode="tail">
              {detailedStatus.secondary}
            </Text>
          </View>

          {/* Compact Progress Dots - Only 3 stages */}
          <View style={styles.compactProgressIndicator}>
            {['preparation', 'signing', 'complete'].map((stage, index) => {
              const stageOrder = ['preparation', 'signing', 'complete'];
              const currentStageIndex = stageOrder.indexOf(detailedStatus.stage);
              const isCompleted = index < currentStageIndex;
              const isCurrent = index === currentStageIndex;
              const isPending = index > currentStageIndex;

              return (
                <Animated.View
                  key={stage}
                  style={[
                    styles.compactProgressDot,
                    {
                      backgroundColor:
                        isCompleted
                          ? COLORS.brandPrimary
                          : isCurrent
                            ? COLORS.brandPrimary
                            : COLORS.greyDark + '30',
                      opacity: isPending ? 0.4 : 1,
                      transform: [
                        {
                          scale: isCurrent
                            ? pulseAnimation.interpolate({
                              inputRange: [1, 1.03],
                              outputRange: [1.1, 1.2],
                            })
                            : isCompleted
                              ? 1
                              : 0.9
                        }
                      ]
                    }
                  ]}
                />
              );
            })}
          </View>
        </Animated.View>
      )}

      {errorMsg ? (
        <Animated.View
          style={[
            styles.errorContainer,
            {
              opacity: statusContentOpacity,
              transform: [{ scale: statusContentScale }],
            }
          ]}
        >
          <Text style={styles.errorText} numberOfLines={3} ellipsizeMode="tail">
            {errorMsg}
          </Text>
        </Animated.View>
      ) : null}
    </>
  );
};

// Enhanced Keypad Component with percentage options
export const Keypad = ({
  onKeyPress,
  currentBalance,
  connected,
  inputToken
}: {
  onKeyPress: (key: string) => void;
  currentBalance: number | null;
  connected: boolean;
  inputToken: TokenInfo | null;
}) => {
  const { t } = useTranslation();

  return (
    <View style={[styles.keypadContainer, Platform.OS === 'android' && androidStyles.keypadContainer]}>
      <View style={styles.keypadRow}>
        {/* Left side - percentage and action buttons */}
        <TouchableOpacity
          style={[
            styles.keypadActionButton,
            (!connected || currentBalance === null || currentBalance <= 0) && styles.keypadActionButtonDisabled
          ]}
          onPress={() => onKeyPress('max')}
          disabled={!connected || currentBalance === null || currentBalance <= 0}
        >
          <Text style={[
            styles.keypadActionButtonText,
            (!connected || currentBalance === null || currentBalance <= 0) && styles.keypadActionButtonTextDisabled
          ]}>
            {t('swap.keypad.max')}
          </Text>
        </TouchableOpacity>

        {/* Right side - number buttons */}
        <TouchableOpacity style={styles.keypadButton} onPress={() => onKeyPress('1')}>
          <Text style={styles.keypadButtonText}>1</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.keypadButton} onPress={() => onKeyPress('2')}>
          <Text style={styles.keypadButtonText}>2</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.keypadButton} onPress={() => onKeyPress('3')}>
          <Text style={styles.keypadButtonText}>3</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.keypadRow}>
        <TouchableOpacity
          style={[
            styles.keypadActionButton,
            (!connected || currentBalance === null || currentBalance <= 0) && styles.keypadActionButtonDisabled
          ]}
          onPress={() => onKeyPress('75%')}
          disabled={!connected || currentBalance === null || currentBalance <= 0}
        >
          <Text style={[
            styles.keypadActionButtonText,
            (!connected || currentBalance === null || currentBalance <= 0) && styles.keypadActionButtonTextDisabled
          ]}>
            75%
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.keypadButton} onPress={() => onKeyPress('4')}>
          <Text style={styles.keypadButtonText}>4</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.keypadButton} onPress={() => onKeyPress('5')}>
          <Text style={styles.keypadButtonText}>5</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.keypadButton} onPress={() => onKeyPress('6')}>
          <Text style={styles.keypadButtonText}>6</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.keypadRow}>
        <TouchableOpacity
          style={[
            styles.keypadActionButton,
            (!connected || currentBalance === null || currentBalance <= 0) && styles.keypadActionButtonDisabled
          ]}
          onPress={() => onKeyPress('50%')}
          disabled={!connected || currentBalance === null || currentBalance <= 0}
        >
          <Text style={[
            styles.keypadActionButtonText,
            (!connected || currentBalance === null || currentBalance <= 0) && styles.keypadActionButtonTextDisabled
          ]}>
            50%
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.keypadButton} onPress={() => onKeyPress('7')}>
          <Text style={styles.keypadButtonText}>7</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.keypadButton} onPress={() => onKeyPress('8')}>
          <Text style={styles.keypadButtonText}>8</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.keypadButton} onPress={() => onKeyPress('9')}>
          <Text style={styles.keypadButtonText}>9</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.keypadRow}>
        <TouchableOpacity style={styles.keypadActionButton} onPress={() => onKeyPress('clear')}>
          <Text style={styles.keypadActionButtonText}>{t('swap.keypad.clear')}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.keypadButton} onPress={() => onKeyPress('.')}>
          <Text style={styles.keypadButtonText}>.</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.keypadButton} onPress={() => onKeyPress('0')}>
          <Text style={styles.keypadButtonText}>0</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.keypadButton} onPress={() => onKeyPress('delete')}>
          <Ionicons name="backspace-outline" size={22} color={COLORS.white} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

// Android-specific styles
export const androidStyles = StyleSheet.create({
  statusBarPlaceholder: {
    height: StatusBar.currentHeight || 24,
    backgroundColor: COLORS.background,
  },
  headerContainer: {
    paddingTop: 8, // Additional padding for Android camera hole
  },
  swapActionButton: {
    bottom: 260, // Adjusted for new keypad position
  },
  keypadContainer: {
    bottom: 40, // Adjusted for Android navigation bar
  }
});

// Rate Line Component - displays just the conversion rate below output card
export const RateLine = memo(({
  conversionRate,
  onPress,
  inputToken,
  outputToken
}: {
  conversionRate: string;
  inputToken: TokenInfo | null;
  outputToken: TokenInfo | null;
  onPress: () => void;
}) => {
  const { t } = useTranslation();

  return (
    <TouchableOpacity
      style={styles.rateLineContainer}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={styles.rateLineLabel}>{t('swap.rate')}</Text>
      <View style={styles.rateLineRight}>
        <Text style={styles.rateLineValue} numberOfLines={1} ellipsizeMode="tail">
          {conversionRate || t('swap.calculating')}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={COLORS.greyMid} />
      </View>
    </TouchableOpacity>
  );
}, (prevProps, nextProps) => {
  return (
    prevProps.conversionRate === nextProps.conversionRate &&
    prevProps.inputToken?.address === nextProps.inputToken?.address &&
    prevProps.outputToken?.address === nextProps.outputToken?.address
  );
});

// Swap Details Drawer Component - full details in a modal/drawer
export const SwapDetailsDrawer = memo(({
  visible,
  onClose,
  conversionRate,
  solscanTxSig,
  onViewTransaction,
  inputToken,
  outputToken
}: {
  visible: boolean;
  onClose: () => void;
  conversionRate: string;
  solscanTxSig: string;
  onViewTransaction: () => void;
  inputToken: TokenInfo | null;
  outputToken: TokenInfo | null;
}) => {
  const { t } = useTranslation();
  const analytics = useAnalytics();
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      analytics.trackModalOpened('SwapDetailsDrawer', {
        input_token: inputToken?.symbol,
        output_token: outputToken?.symbol,
      });

      Animated.timing(slideAnim, {
        toValue: 1,
        duration: 300,
        easing: Easing.bezier(0.4, 0.0, 0.2, 1),
        useNativeDriver: true,
      }).start();
    } else {
      analytics.trackModalClosed('SwapDetailsDrawer', {
        input_token: inputToken?.symbol,
        output_token: outputToken?.symbol,
      });

      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 300,
        easing: Easing.bezier(0.4, 0.0, 0.2, 1),
        useNativeDriver: true,
      }).start();
    }
  }, [visible, slideAnim, analytics, inputToken, outputToken]);

  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [300, 0],
  });

  const opacity = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <Animated.View style={[styles.drawerOverlay, { opacity }]}>
          <TouchableWithoutFeedback>
            <Animated.View
              style={[
                styles.drawerContent,
                { transform: [{ translateY }] }
              ]}
            >
              {/* Header */}
              <View style={styles.drawerHeader}>
                <Text style={styles.drawerTitle}>{t('swap.swapDetails')}</Text>
                <TouchableOpacity onPress={onClose} style={styles.drawerCloseButton}>
                  <Ionicons name="close" size={24} color={COLORS.white} />
                </TouchableOpacity>
              </View>

              {/* Details Content */}
              <View style={styles.drawerDetailsContent}>
                {/* Conversion Rate */}
                <View style={styles.drawerDetailRow}>
                  <Text style={styles.drawerDetailLabel}>{t('swap.rate')}</Text>
                  <Text style={styles.drawerDetailValue} numberOfLines={1} ellipsizeMode="tail">
                    {conversionRate || t('swap.calculating')}
                  </Text>
                </View>

                {/* Network Fee */}
                <View style={styles.drawerDetailRow}>
                  <Text style={styles.drawerDetailLabel}>{t('swap.networkFee')}</Text>
                  <Text style={styles.drawerDetailValue}>~0.00005 SOL</Text>
                </View>

                {/* Price Impact */}
                <View style={styles.drawerDetailRow}>
                  <Text style={styles.drawerDetailLabel}>{t('swap.priceImpact')}</Text>
                  <Text style={styles.drawerDetailValue}>
                    <Text style={{ color: COLORS.brandPrimary }}>~0.05%</Text>
                  </Text>
                </View>

                {/* Provider */}
                <View style={styles.drawerDetailRow}>
                  <Text style={styles.drawerDetailLabel}>{t('swap.provider')}</Text>
                  <Text style={[styles.drawerDetailValue, { color: COLORS.brandPrimary }]}>
                    Jupiter
                  </Text>
                </View>

                {/* Route */}
                {inputToken && outputToken && (
                  <View style={styles.drawerDetailRow}>
                    <Text style={styles.drawerDetailLabel}>{t('swap.route')}</Text>
                    <Text style={styles.drawerDetailValue} numberOfLines={1} ellipsizeMode="tail">
                      {inputToken.symbol} → {outputToken.symbol}
                    </Text>
                  </View>
                )}

                {/* Transaction Link */}
                {solscanTxSig && (
                  <View style={styles.drawerDetailRow}>
                    <Text style={styles.drawerDetailLabel}>{t('swap.transaction')}</Text>
                    <TouchableOpacity
                      onPress={() => {
                        analytics.trackButtonPress('View on Solscan', 'SwapDetailsDrawer', {
                          transaction_signature: solscanTxSig,
                          input_token: inputToken?.symbol,
                          output_token: outputToken?.symbol,
                        });
                        onViewTransaction();
                        onClose();
                      }}
                    >
                      <Text style={[styles.drawerDetailValue, { color: COLORS.brandPrimary }]}>
                        {t('swap.viewOnSolscan')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </Animated.View>
          </TouchableWithoutFeedback>
        </Animated.View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}, (prevProps, nextProps) => {
  return (
    prevProps.visible === nextProps.visible &&
    prevProps.conversionRate === nextProps.conversionRate &&
    prevProps.solscanTxSig === nextProps.solscanTxSig &&
    prevProps.inputToken?.address === nextProps.inputToken?.address &&
    prevProps.outputToken?.address === nextProps.outputToken?.address
  );
});

// ✅ Enhanced Insufficient Balance Warning Component with better UX
export const InsufficientBalanceWarning = ({
  inputToken,
  currentBalance,
  inputValue
}: {
  inputToken: TokenInfo | null;
  currentBalance: number | null;
  inputValue: string;
}) => {
  const { t } = useTranslation();
  const inputAmount = parseFloat(inputValue);
  
  // ✅ Only show warning if we have confirmed balance info and it's truly insufficient
  const hasInsufficientBalance = inputAmount > 0 && currentBalance !== null && currentBalance >= 0 && inputToken && inputAmount > currentBalance;

  if (!hasInsufficientBalance) return null;

  const shortfall = inputAmount - (currentBalance || 0);
  const availableBalance = currentBalance || 0;

  return (
    <View style={styles.insufficientBalanceContainer}>
      <View style={styles.insufficientBalanceContent}>
        <Ionicons name="warning" size={20} color={COLORS.errorRed} />
        <View style={styles.insufficientBalanceTextContainer}>
          <Text style={styles.insufficientBalanceTitle}>Insufficient Balance</Text>
          <Text style={styles.insufficientBalanceText}>
            {availableBalance === 0 
              ? `You don't have any ${inputToken?.symbol} in your wallet.`
              : `You need ${formatDisplayNumber(shortfall)} more ${inputToken?.symbol}. Available: ${formatDisplayNumber(availableBalance)}`
            }
          </Text>
        </View>
      </View>
    </View>
  );
};

// Simple Token Selector Component (without amount input)
export const TokenSelector = memo(({
  token,
  balance,
  isInput,
  onPress,
  connected,
  isLoading = false,
  hasInsufficientBalance = false,
  label
}: {
  token: TokenInfo | null;
  balance: number | null;
  isInput: boolean;
  onPress: () => void;
  connected?: boolean;
  isLoading?: boolean;
  hasInsufficientBalance?: boolean;
  label: string;
}) => {
  const { t } = useTranslation();

  // If loading, render the skeleton version
  if (isLoading) {
    return (
      <View style={styles.tokenSelectorRow}>
        <Shimmer width={36} height={36} borderRadius={18} />
        <View style={styles.tokenInfo}>
          <Shimmer width={80} height={20} borderRadius={8} style={{ marginBottom: 8, marginLeft: 8 }} />
          {isInput && <Shimmer width={120} height={14} borderRadius={8} style={{ marginLeft: 8 }} />}
        </View>
        <View style={styles.selectorLabelContainer}>
          <Text style={styles.selectorLabel}>{label}</Text>
        </View>
      </View>
    );
  }

  return (
    <TouchableOpacity
      style={[
        styles.tokenSelectorRow,
        hasInsufficientBalance && isInput && {
          borderWidth: 1,
          borderColor: COLORS.errorRed,
          backgroundColor: COLORS.errorRed + '10'
        }
      ]}
      onPress={onPress}
    >
      {token?.logoURI ? (
        token.logoURI.toLowerCase().endsWith('.svg') ? (
          <SvgUri
            uri={token.logoURI}
            width={36}
            height={36}
            style={styles.tokenIcon}
            onLoad={() => console.log(`✅ SVG ${token.symbol}: ${token.logoURI}`)}
            onError={(error) => console.log(`❌ SVG ${token.symbol} FAILED:`, token.logoURI, error)}
          />
        ) : (
          <Image
            source={{ uri: token.logoURI }}
            style={styles.tokenIcon}
            resizeMode="contain"
            onLoad={() => console.log(`✅ ${token.symbol}: ${token.logoURI}`)}
            onError={(error) => console.log(`❌ ${token.symbol} IMAGE FAILED:`, token.logoURI, error.nativeEvent)}
          />
        )
      ) : (
        <View style={[styles.tokenIcon, { backgroundColor: COLORS.lighterBackground, justifyContent: 'center', alignItems: 'center' }]}>
          <Text style={{ color: COLORS.white, fontWeight: 'bold', fontSize: 10 }}>
            {token?.symbol?.charAt(0) || '?'}
          </Text>
        </View>
      )}
      <View style={styles.tokenInfo}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={styles.tokenSymbol} numberOfLines={1} ellipsizeMode="tail">
            {token?.symbol || t('common.select')}
          </Text>
          {hasInsufficientBalance && isInput && (
            <Ionicons name="warning" size={16} color={COLORS.errorRed} />
          )}
        </View>
        {isInput && (
          <Text
            style={[
              styles.tokenBalance,
              hasInsufficientBalance && { color: COLORS.errorRed }
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {balance !== null
              ? `${t('swap.balance')}: ${formatDisplayNumber(balance)} ${token?.symbol || ''}`
              : t('swap.loading')}
            {hasInsufficientBalance && ` • ${t('swap.insufficient')}`}
          </Text>
        )}
      </View>
      <View style={styles.selectorLabelContainer}>
        <Text style={styles.selectorLabel}>{label}</Text>
        <Ionicons name="chevron-down" size={16} color={COLORS.greyMid} />
      </View>
    </TouchableOpacity>
  );
}, (prevProps, nextProps) => {
  return (
    prevProps.isLoading === nextProps.isLoading &&
    prevProps.token?.address === nextProps.token?.address &&
    prevProps.balance === nextProps.balance &&
    prevProps.hasInsufficientBalance === nextProps.hasInsufficientBalance
  );
});

// Amount Input Component
export const AmountInput = memo(({
  value,
  fiatValue,
  token,
  onPress,
  isCalculatingOutput = false,
  showCooldown = false,
  onCooldownComplete,
  isOutput = false
}: {
  value: string;
  fiatValue: string;
  token: TokenInfo | null;
  onPress?: () => void;
  isCalculatingOutput?: boolean;
  showCooldown?: boolean;
  onCooldownComplete?: () => void;
  isOutput?: boolean;
}) => {
  const { t } = useTranslation();

  const Component = onPress ? TouchableOpacity : View;

  return (
    <Component
      style={styles.amountInputContainer}
      onPress={onPress}
    >
      <View style={styles.amountInputHeader}>
        <Text style={styles.amountInputLabel}>
          {isOutput ? t('swap.youReceive') : t('swap.amount')}
        </Text>
        {!isOutput && showCooldown && (
          <CircularCountdown
            duration={5000}
            size={16}
            onComplete={onCooldownComplete}
          />
        )}
      </View>

      {isOutput && isCalculatingOutput ? (
        <Shimmer
          width={120}
          height={40}
          borderRadius={8}
          style={{ marginVertical: 8 }}
        />
      ) : (
        <AnimatedNumber
          value={`${value || '0'}${token ? ` ${token.symbol}` : ''}`}
          style={isOutput ? styles.outputAmountValue : styles.inputAmountValue}
          prefix={isOutput && value !== '0' ? '+' : ''}
          animationDuration={500}
          formatFn={(val) => {
            const valStr = String(val);
            const parts = valStr.split(' ');
            if (parts.length > 1) {
              // Format number part, keep symbol
              const numberPart = formatDisplayNumber(parts[0]);
              return `${numberPart} ${parts.slice(1).join(' ')}`;
            }
            return formatDisplayNumber(val);
          }}
        />
      )}

      {isOutput && isCalculatingOutput ? (
        <Shimmer
          width={80}
          height={16}
          borderRadius={8}
          style={{ marginTop: 4 }}
        />
      ) : (
        <AnimatedNumber
          value={fiatValue}
          style={styles.amountFiatValue}
          animationDuration={500}
        />
      )}
    </Component>
  );
}, (prevProps, nextProps) => {
  return (
    prevProps.value === nextProps.value &&
    prevProps.fiatValue === nextProps.fiatValue &&
    prevProps.isCalculatingOutput === nextProps.isCalculatingOutput &&
    prevProps.showCooldown === nextProps.showCooldown &&
    prevProps.token?.address === nextProps.token?.address
  );
}); 