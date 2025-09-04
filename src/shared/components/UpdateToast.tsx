import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Text,
  View,
  StyleSheet,
  Platform,
  Easing,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import COLORS from '@/assets/colors';
import { Z_INDEX_LAYERS } from '@/shared/config/zIndexLayers';
import { useUpdateToast } from '../hooks/useUpdateToast';

interface UpdateToastProps {
  isVisible: boolean;
  message: string;
  isReady?: boolean; // true when update is downloaded and ready to install
  onHide?: () => void;
}

const UpdateToast: React.FC<UpdateToastProps> = ({
  isVisible,
  message,
  isReady = false,
  onHide,
}) => {
  const translateY = useRef(new Animated.Value(-200)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.8)).current;
  const { top } = useSafeAreaInsets();
  const [isRendered, setIsRendered] = React.useState(false);
  
  const { handleUpdateToastTap } = useUpdateToast();

  useEffect(() => {
    if (isVisible) {
      setIsRendered(true);
      
      // Trigger light haptic feedback when toast appears
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      
      // Enhanced spring-like entrance animation
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          useNativeDriver: true,
          damping: 20,
          mass: 0.8,
          stiffness: 200,
          overshootClamping: false,
          restDisplacementThreshold: 0.01,
          restSpeedThreshold: 0.01,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 350,
          easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver: true,
          damping: 18,
          mass: 0.7,
          stiffness: 180,
          overshootClamping: false,
          restDisplacementThreshold: 0.01,
          restSpeedThreshold: 0.01,
        }),
      ]).start();
    } else {
      // Enhanced exit animation
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: -120,
          useNativeDriver: true,
          damping: 15,
          mass: 0.6,
          stiffness: 250,
          overshootClamping: true,
          restDisplacementThreshold: 0.01,
          restSpeedThreshold: 0.01,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 300,
          easing: Easing.bezier(0.55, 0.085, 0.68, 0.53),
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 0.85,
          useNativeDriver: true,
          damping: 12,
          mass: 0.5,
          stiffness: 300,
          overshootClamping: true,
          restDisplacementThreshold: 0.01,
          restSpeedThreshold: 0.01,
        }),
      ]).start(() => {
        setIsRendered(false);
      });
    }
  }, [isVisible]);

  const handleTap = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    handleUpdateToastTap();
    onHide?.();
  };

  if (!isRendered) return null;

  // Icon based on state
  const renderIcon = () => {
    if (isReady) {
      return (
        <View style={[styles.iconContainer, styles.readyIcon]}>
          <Text style={styles.iconText}>🚀</Text>
        </View>
      );
    }
    
    return (
      <View style={[styles.iconContainer, styles.updateIcon]}>
        <Text style={styles.iconText}>⬇️</Text>
      </View>
    );
  };

  const backgroundColor = isReady ? COLORS.neonGreen : COLORS.brandPrimary;

  return (
    <Animated.View
      style={[
        styles.container,
        { top: top + 15 },
        {
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
      pointerEvents="box-none"
    >
      <TouchableOpacity
        style={[styles.touchableContainer, { backgroundColor }]}
        onPress={handleTap}
        activeOpacity={0.9}
      >
        <View style={styles.content}>
          {renderIcon()}
          <View style={styles.textContainer}>
            <Text style={styles.message}>{message}</Text>
          </View>
          <View style={styles.tapIndicator}>
            <Text style={styles.tapText}>TAP</Text>
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: Z_INDEX_LAYERS.TAB_BAR_MAX + 2, // Higher than regular toasts
  },
  touchableContainer: {
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 18,
    minHeight: 56,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
      },
      android: {
        elevation: 10,
      },
    }),
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  updateIcon: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
  },
  readyIcon: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
  },
  iconText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  textContainer: {
    flex: 1,
    alignItems: 'flex-start',
  },
  message: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    color: COLORS.white,
  },
  tapIndicator: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginLeft: 8,
  },
  tapText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.white,
    letterSpacing: 0.5,
  },
});

export default UpdateToast;