import React, { useRef, useEffect } from 'react';
import { View, Animated, StyleSheet, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import COLORS from '@/assets/colors';

interface ShimmerProps {
  width?: number | string;
  height?: number | string;
  borderRadius?: number;
  style?: ViewStyle;
  duration?: number;
}

export const Shimmer: React.FC<ShimmerProps> = ({ 
  width = '100%', 
  height = 20, 
  borderRadius = 8, 
  style,
  duration = 1800 
}) => {
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const startAnimation = () => {
      Animated.loop(
        Animated.timing(animatedValue, {
          toValue: 1,
          duration: duration,
          useNativeDriver: true,
        })
      ).start();
    };

    startAnimation();
  }, [animatedValue, duration]);

  const translateX = animatedValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [-100, 100, -100],
  });

  return (
    <View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: 'rgba(255, 255, 255, 0.03)',
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFillObject,
          {
            transform: [{ translateX }],
          },
        ]}
      >
        <LinearGradient
          colors={[
            'transparent',
            'rgba(255, 255, 255, 0.06)',
            'rgba(255, 255, 255, 0.12)',
            'rgba(255, 255, 255, 0.06)',
            'transparent',
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>
    </View>
  );
};

// Net Worth Shimmer Component
export const NetWorthShimmer: React.FC = () => {
  return (
    <View style={styles.netWorthShimmerContainer}>
      <Shimmer width={120} height={16} borderRadius={6} style={{ marginBottom: 8 }} />
      <Shimmer width={200} height={32} borderRadius={8} />
    </View>
  );
};

// Balance Section Shimmer Component
export const BalanceSectionShimmer: React.FC = () => {
  return (
    <View style={styles.balanceSectionShimmerContainer}>
      <View style={styles.balanceSectionCard}>
        <View style={styles.balanceSectionContent}>
          <View style={styles.balanceInfo}>
            <Shimmer width={100} height={12} borderRadius={4} style={{ marginBottom: 4 }} />
            <Shimmer width={120} height={22} borderRadius={6} />
          </View>
          <View style={styles.transferButtonShimmer}>
            <Shimmer width={12} height={12} borderRadius={6} style={{ marginRight: 6 }} />
            <Shimmer width={80} height={12} borderRadius={4} />
          </View>
        </View>
      </View>
    </View>
  );
};

// Token Item Shimmer Component
export const TokenItemShimmer: React.FC<{ isLast?: boolean }> = ({ isLast = false }) => {
  return (
    <View style={[styles.tokenItemContainer, isLast && styles.lastTokenItem]}>
      <View style={styles.tokenItemContent}>
        <View style={styles.tokenImageShimmer}>
          <Shimmer width={44} height={44} borderRadius={22} />
        </View>
        <View style={styles.tokenInfoShimmer}>
          <View style={styles.tokenMainInfo}>
            <Shimmer width={60} height={16} borderRadius={4} style={{ marginBottom: 4 }} />
            <Shimmer width={40} height={12} borderRadius={3} />
          </View>
          <View style={styles.tokenPriceInfo}>
            <Shimmer width={80} height={16} borderRadius={4} style={{ marginBottom: 4 }} />
            <Shimmer width={60} height={12} borderRadius={3} />
          </View>
        </View>
      </View>
    </View>
  );
};

// Holdings List Shimmer Component
export const HoldingsListShimmer: React.FC = () => {
  return (
    <View style={styles.holdingsListContainer}>
      {[...Array(4)].map((_, index) => (
        <TokenItemShimmer key={index} isLast={index === 3} />
      ))}
    </View>
  );
};

// Perps Cash Section Shimmer Component
export const PerpsCashShimmer: React.FC = () => {
  return (
    <View style={styles.perpsCashContainer}>
      <View style={styles.cashHeader}>
        <Shimmer width={40} height={16} borderRadius={4} />
      </View>
      <View style={styles.balanceContainer}>
        {[...Array(3)].map((_, index) => (
          <View key={index} style={styles.balanceRow}>
            <Shimmer width={120} height={14} borderRadius={4} />
            <Shimmer width={60} height={14} borderRadius={4} />
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  // Net Worth Shimmer Styles
  netWorthShimmerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },

  // Balance Section Shimmer Styles
  balanceSectionShimmerContainer: {
    marginTop: 8,
    marginBottom: 8,
    paddingHorizontal: 0,
  },
  balanceSectionCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  balanceSectionContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceInfo: {
    flex: 1,
  },
  transferButtonShimmer: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  // Token Item Shimmer Styles
  tokenItemContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  lastTokenItem: {
    borderBottomWidth: 0,
  },
  tokenItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tokenImageShimmer: {
    marginRight: 12,
  },
  tokenInfoShimmer: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tokenMainInfo: {
    flex: 1,
  },
  tokenPriceInfo: {
    alignItems: 'flex-end',
  },

  // Holdings List Shimmer Styles
  holdingsListContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    borderRadius: 16,
    marginTop: 8,
    overflow: 'hidden',
  },

  // Perps Cash Shimmer Styles
  perpsCashContainer: {
    marginTop: 16,
  },
  cashHeader: {
    marginBottom: 12,
  },
  balanceContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 12,
    padding: 16,
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
}); 