import React, { useState } from 'react';
import {
  View,
  Text,
  Animated,
  PanResponder,
  Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import COLORS from '@/assets/colors';
import styles from './styles';

interface FixedTradeSliderProps {
  amount: string;
  isLoadingBalance: boolean;
  onLongPress: () => void;
  onShortPress: () => void;
}

const FixedTradeSlider: React.FC<FixedTradeSliderProps> = ({
  amount,
  isLoadingBalance,
  onLongPress,
  onShortPress,
}) => {
  // Slider state and animations
  const [sliderAnimation] = useState(new Animated.Value(0));
  const [longProgress] = useState(new Animated.Value(0));
  const [shortProgress] = useState(new Animated.Value(0));
  const [isSliding, setIsSliding] = useState(false);
  const [dragDirection, setDragDirection] = useState<'long' | 'short' | null>(null);

  const screenWidth = Dimensions.get('window').width;
  const sliderWidth = screenWidth - 64; // Account for padding
  const dragThreshold = sliderWidth * 0.5; // Reduced from 0.7 to 0.5 for easier triggering

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    
    onPanResponderGrant: () => {
      console.log('🎯 Slider drag started', { amount, isLoadingBalance });
      if (!amount || parseFloat(amount) <= 0 || isLoadingBalance) {
        console.log('❌ Slider blocked - invalid conditions');
        return;
      }
      setIsSliding(true);
      console.log('✅ Slider ready for drag');
    },
    
    onPanResponderMove: (_, gestureState) => {
      if (!amount || parseFloat(amount) <= 0 || isLoadingBalance) return;
      
      const { dx } = gestureState;
      const normalizedDx = Math.max(-sliderWidth / 2, Math.min(sliderWidth / 2, dx));
      
      if (dx > 10) {
        // Dragging right - Long
        if (dragDirection !== 'long') {
          console.log('🚀 Switched to LONG direction');
          setDragDirection('long');
        }
        const progress = Math.min(Math.abs(normalizedDx) / (sliderWidth / 2), 1);
        longProgress.setValue(progress);
        shortProgress.setValue(0);
      } else if (dx < -10) {
        // Dragging left - Short
        if (dragDirection !== 'short') {
          console.log('📉 Switched to SHORT direction');
          setDragDirection('short');
        }
        const progress = Math.min(Math.abs(normalizedDx) / (sliderWidth / 2), 1);
        shortProgress.setValue(progress);
        longProgress.setValue(0);
      }
      
      sliderAnimation.setValue(normalizedDx);
    },
    
    onPanResponderRelease: (_, gestureState) => {
      console.log('🏁 Slider drag ended', { 
        amount, 
        isLoadingBalance, 
        dx: gestureState.dx, 
        dragDirection,
        dragThreshold 
      });
      
      if (!amount || parseFloat(amount) <= 0 || isLoadingBalance) {
        console.log('❌ Release blocked - invalid conditions');
        return;
      }
      
      const { dx } = gestureState;
      const shouldTrigger = Math.abs(dx) >= dragThreshold;
      
      console.log('🎯 Trigger check:', { 
        shouldTrigger, 
        absDx: Math.abs(dx), 
        threshold: dragThreshold 
      });
      
      if (shouldTrigger && dragDirection === 'long' && dx > 0) {
        console.log('🚀 LONG ACTION TRIGGERED!');
        // Trigger long action with success animation
        Animated.sequence([
          Animated.timing(longProgress, {
            toValue: 1,
            duration: 200,
            useNativeDriver: false,
          }),
          Animated.delay(100),
          Animated.parallel([
            Animated.timing(longProgress, {
              toValue: 0,
              duration: 300,
              useNativeDriver: false,
            }),
            Animated.timing(sliderAnimation, {
              toValue: 0,
              duration: 300,
              useNativeDriver: false,
            }),
          ]),
        ]).start(() => {
          console.log('🚀 Calling onLongPress...');
          onLongPress();
        });
      } else if (shouldTrigger && dragDirection === 'short' && dx < 0) {
        console.log('📉 SHORT ACTION TRIGGERED!');
        // Trigger short action with success animation
        Animated.sequence([
          Animated.timing(shortProgress, {
            toValue: 1,
            duration: 200,
            useNativeDriver: false,
          }),
          Animated.delay(100),
          Animated.parallel([
            Animated.timing(shortProgress, {
              toValue: 0,
              duration: 300,
              useNativeDriver: false,
            }),
            Animated.timing(sliderAnimation, {
              toValue: 0,
              duration: 300,
              useNativeDriver: false,
            }),
          ]),
        ]).start(() => {
          console.log('📉 Calling onShortPress...');
          onShortPress();
        });
      } else {
        console.log('🔄 Resetting slider - trigger conditions not met');
        // Reset animation
        Animated.parallel([
          Animated.timing(sliderAnimation, {
            toValue: 0,
            duration: 200,
            useNativeDriver: false,
          }),
          Animated.timing(longProgress, {
            toValue: 0,
            duration: 200,
            useNativeDriver: false,
          }),
          Animated.timing(shortProgress, {
            toValue: 0,
            duration: 200,
            useNativeDriver: false,
          }),
        ]).start();
      }
      
      setIsSliding(false);
      setDragDirection(null);
    },
  });

  return (
    <View style={styles.fixedSliderWrapper}>
      <View style={styles.sliderContainer}>
        {/* Background Track */}
        <View style={styles.sliderTrack}>
          {/* Long Progress (Green from left) */}
          <Animated.View
            style={[
              styles.longProgressTrack,
              {
                width: longProgress.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0%', '100%'],
                }),
              },
            ]}
          />
          
          {/* Short Progress (Red from right) */}
          <Animated.View
            style={[
              styles.shortProgressTrack,
              {
                width: shortProgress.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0%', '100%'],
                }),
              },
            ]}
          />
          
          {/* Labels */}
          <View style={styles.sliderLabels}>
            <View style={styles.longLabel}>
              <Text style={styles.longLabelText}>🚀 Long</Text>
            </View>
            <View style={styles.centerDivider} />
            <View style={styles.shortLabel}>
              <Text style={styles.shortLabelText}>📉 Short</Text>
            </View>
          </View>
          
          {/* Draggable Handle */}
          <Animated.View
            style={[
              styles.sliderHandle,
              {
                transform: [
                  {
                    translateX: sliderAnimation,
                  },
                ],
              },
              (!amount || parseFloat(amount) <= 0 || isLoadingBalance) && styles.sliderHandleDisabled,
            ]}
            {...panResponder.panHandlers}
          >
            <LinearGradient
              colors={isSliding 
                ? dragDirection === 'long' 
                  ? ['#34C759', '#28A745']
                  : ['#FF3B30', '#DC2626']
                : [COLORS.greyMid, COLORS.greyDark]
              }
              style={styles.sliderHandleGradient}
            >
              <Text style={styles.sliderHandleText}>
                {isSliding 
                  ? dragDirection === 'long' 
                    ? '🚀' 
                    : '📉'
                  : '⚡'
                }
              </Text>
            </LinearGradient>
          </Animated.View>
        </View>
        
        {/* Instruction Text */}
        <Text style={styles.sliderInstructions}>
          {!amount || parseFloat(amount) <= 0 || isLoadingBalance
            ? 'Enter amount to trade'
            : 'Drag left for Short • Drag right for Long'
          }
        </Text>
      </View>
    </View>
  );
};

export default FixedTradeSlider; 