import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

interface CustomToastProps {
  message: string;
  isVisible: boolean;
  isError?: boolean;
  onHide: () => void;
}

const CustomToast: React.FC<CustomToastProps> = ({
  message,
  isVisible,
  isError,
  onHide,
}) => {
  const translateY = useSharedValue(-100);
  const opacity = useSharedValue(0);

  React.useEffect(() => {
    if (isVisible) {
      translateY.value = withSpring(0, {
        damping: 20,
        stiffness: 90,
      });
      opacity.value = withTiming(1, { duration: 300 });

      // Auto hide after 3 seconds
      const timer = setTimeout(() => {
        translateY.value = withSpring(-100, {
          damping: 20,
          stiffness: 90,
        });
        opacity.value = withTiming(0, { duration: 300 });
        setTimeout(onHide, 300);
      }, 3000);

      return () => clearTimeout(timer);
    }
  }, [isVisible, onHide, translateY, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  if (!isVisible) return null;

  return (
    <Animated.View style={[styles.toastContainer, animatedStyle]}>
      <View style={[
        styles.toastContent,
        {
          backgroundColor: isError ? 'rgba(93, 34, 42, 0.95)' : 'rgba(26, 67, 54, 0.95)',
          borderColor: isError ? 'rgba(239, 68, 68, 0.3)' : 'rgba(46, 189, 107, 0.3)',
        }
      ]}>
        <View style={styles.toastIconContainer}>
          {isError ? (
            <Icons.CloseIcon size={20} color={COLORS.errorRed} />
          ) : (
            <Icons.CheckIcon width={20} height={20} color={COLORS.successGreen} />
          )}
        </View>
        <Text style={styles.toastText}>{message}</Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  toastContainer: {
    position: 'absolute',
    top: 60,
    left: 20,
    right: 20,
    zIndex: 1000,
  },
  toastContent: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
    borderWidth: 1,
  },
  toastIconContainer: {
    marginRight: 12,
  },
  toastText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    flex: 1,
  },
});

export default CustomToast; 