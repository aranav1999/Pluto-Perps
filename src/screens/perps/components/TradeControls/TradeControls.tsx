import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { LinearGradient } from 'expo-linear-gradient';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import styles from './styles';

interface TradeControlsProps {
  amount: string;
  value: number;
  balance: number;
  isLoadingBalance: boolean;
  hasInsufficientBalance: boolean;
  onValueChange: (val: number) => void;
  onLongPress: () => void;
  onShortPress: () => void;
}

const TradeControls: React.FC<TradeControlsProps> = ({
  amount,
  value,
  balance,
  isLoadingBalance,
  hasInsufficientBalance,
  onValueChange,
  onLongPress,
  onShortPress,
}) => {
  return (
    <View style={styles.controlsContainer}>
      {/* Place Order Header */}
      <View style={styles.placeOrderHeader}>
        <Text style={styles.placeOrderTitle}>Place Order</Text>
        <Text style={styles.orderAmount}>${amount || '0'}</Text>
      </View>

      {/* Exact Clone of Second Image Slider */}
      <View style={styles.sliderSection}>
        <View style={styles.modernSliderContainer}>
          {/* Tick-based Track */}
          <View style={styles.ticksContainer}>
            {Array.from({ length: 45 }).map((_, i) => { // 5 major ticks, with 10 minor ticks between each
              const isMajorTick = i % 11 === 0; // Major ticks are at intervals of 11
              return (
                <View
                  key={i}
                  style={[
                    styles.tick,
                    isMajorTick
                      ? styles.majorTick
                      : styles.minorTick,
                  ]}
                />
              );
            })}
          </View>

          {/* Scale markers */}
          <View style={styles.scaleMarkersContainer}>
            <Text style={styles.scaleMarkerLabel}>0</Text>
            <Text style={styles.scaleMarkerLabel}>25%</Text>
            <Text style={styles.scaleMarkerLabel}>50%</Text>
            <Text style={styles.scaleMarkerLabel}>75%</Text>
            <Text style={styles.scaleMarkerLabel}>100%</Text>
          </View>

          {/* Glossy Thumb */}
          <View
            style={[styles.modernThumbContainer, { left: `${value}%` }]}
          >
            <LinearGradient
              colors={['#63D4FF', '#1AB4E3']}
              style={styles.modernThumb}
            >
              <Text style={styles.modernThumbText}>
                {Math.round(value)}%
              </Text>
            </LinearGradient>
          </View>

          {/* Functional slider overlay */}
          <Slider
            style={styles.modernSliderOverlay}
            minimumValue={0}
            maximumValue={100}
            step={1}
            minimumTrackTintColor="transparent"
            maximumTrackTintColor="transparent"
            thumbTintColor="transparent"
            onValueChange={onValueChange}
            value={value}
          />
        </View>
      </View>

      {/* Available Balance - below slider with wallet icon */}
      <View style={styles.bottomBalanceSection}>
        <View style={styles.balanceWithIcon}>
          <Text style={styles.availableBalanceText}>Available Balance</Text>
        </View>
        <Text style={styles.balanceValue}>
          ${isLoadingBalance ? '0.00' : balance.toFixed(2)}
        </Text>
      </View>

      {/* Spacer to push Long/Short buttons down and create space for scrolling */}
      <View style={styles.contentSpacer} />

      {/* Bottom padding to ensure content doesn't hide behind fixed buttons */}
      <View style={styles.bottomPadding} />

      {/* Fixed Action Buttons */}
      <View style={styles.fixedActionButtonsWrapper}>
        <View style={styles.fixedActionButtonsContainer}>
          <TouchableOpacity
            style={[styles.actionButton, styles.longButton]}
            onPress={onLongPress}
            disabled={isLoadingBalance}
          >
            <Text style={styles.actionButtonText}>Long</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.shortButton]}
            onPress={onShortPress}
            disabled={isLoadingBalance}
          >
            <Text style={styles.actionButtonText}>Short</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

export default TradeControls; 