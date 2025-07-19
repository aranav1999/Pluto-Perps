import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Easing,
  Dimensions,
  Platform,
  Linking,
} from 'react-native';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { RootState } from '@/shared/state/store';
import { clearNotification } from '@/shared/state/notification/reducer';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const { width } = Dimensions.get('window');

/**
 * A component that displays transaction success and error notifications as an animated bottom drawer
 * with a sleek, modern design
 */
const TransactionNotification = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { visible, message, type, signature } = useSelector(
    (state: RootState) => state.notification,
  );

  // Debug logging
  console.log('[TransactionNotification] State:', { visible, message, type, signature });

  // Animation for sliding up/down
  const slideAnim = useRef(new Animated.Value(100)).current;
  // Animation for opacity
  const opacityAnim = useRef(new Animated.Value(0)).current;
  // Animation for scale
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  // Animation for pulse effect
  const pulseAnim = useRef(new Animated.Value(1)).current;
  
  // Track if component is currently hiding to prevent ghost clicks
  const isHidingRef = useRef(false);

  useEffect(() => {
    if (visible) {
      // Reset hiding state when becoming visible
      isHidingRef.current = false;
      
      // Show the notification with spring-like animation
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
          damping: 15,
          mass: 0.8,
          stiffness: 150,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
          easing: Easing.out(Easing.ease),
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          useNativeDriver: true,
          damping: 12,
          mass: 0.8,
          stiffness: 120,
        }),
      ]).start();

      // Create a subtle pulse animation for the icon
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.15,
            duration: 1000,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            easing: Easing.in(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ).start();

      // Auto-hide after 5 seconds
      const timer = setTimeout(() => {
        hideNotification();
      }, 5000);

      return () => clearTimeout(timer);
    } else {
      // Reset animation values when hidden
      slideAnim.setValue(100);
      opacityAnim.setValue(0);
      scaleAnim.setValue(0.9);
      isHidingRef.current = false; // Reset hiding state when not visible
    }
  }, [visible]);

  const hideNotification = () => {
    isHidingRef.current = true;
    
    // Dispatch clearNotification immediately to prevent ghost clicks
    dispatch(clearNotification());
    
    Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: 100,
        useNativeDriver: true,
        damping: 15,
        mass: 1,
        stiffness: 150,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
        easing: Easing.in(Easing.ease),
      }),
      Animated.spring(scaleAnim, {
        toValue: 0.9,
        useNativeDriver: true,
        damping: 15,
        mass: 1,
        stiffness: 150,
      }),
    ]).start(() => {
      // Reset hiding state after animation completes
      isHidingRef.current = false;
    });
  };

  const handleNotificationPress = () => {
    if (type === 'success' && signature) {
      const solscanUrl = `https://solscan.io/tx/${signature}`;
      Linking.openURL(solscanUrl).catch(err => {
        console.error('Failed to open Solscan URL:', err);
      });
    }
  };

  // If not visible, don't render
  if (!visible || !message) return null;

  // Define appropriate colors for success and error states
  const accentColor = type === 'success' ? '#4CD964' : '#FF3B30';
  const iconColor = type === 'success' ? '#4CD964' : '#FF3B30';
  const iconBackgroundColor = type === 'success'
    ? 'rgba(76, 217, 100, 0.15)'
    : 'rgba(255, 59, 48, 0.15)';

  const statusIcon = type === 'success' ? '✓' : '!';

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [{ translateY: slideAnim }, { scale: scaleAnim }],
          opacity: opacityAnim,
        },
      ]}>
      <TouchableOpacity
        style={[
          styles.notification,
          {
            borderLeftColor: accentColor,
          },
        ]}
        onPress={handleNotificationPress}
        disabled={!(type === 'success' && signature) || isHidingRef.current}
        activeOpacity={type === 'success' && signature && !isHidingRef.current ? 0.7 : 1}>
        <Animated.View
          style={[
            styles.iconContainer,
            {
              backgroundColor: iconBackgroundColor,
              transform: [{ scale: pulseAnim }]
            }
          ]}>
          <Text style={[styles.iconText, { color: iconColor }]}>
            {statusIcon}
          </Text>
        </Animated.View>

        <View style={styles.content}>
          <Text style={styles.title}>
            {type === 'success' ? t('notification.transactionSuccessful') : t('notification.transactionFailed')}
          </Text>
          <Text style={styles.message} numberOfLines={2} ellipsizeMode="tail">
            {message}
          </Text>
          {type === 'success' && signature && (
            <Text style={styles.tapHint}>
              {t('notification.tapToViewOnSolscan', 'Tap to view on Solscan')}
            </Text>
          )}
        </View>

        <TouchableOpacity
          style={styles.closeButton}
          onPress={hideNotification}
          hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
          <Text style={styles.closeButtonText}>×</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 50 : 30,
    width: width,
    zIndex: 999,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  notification: {
    flexDirection: 'row',
    width: '100%',
    padding: 18,
    alignItems: 'center',
    borderRadius: 16,
    backgroundColor: COLORS.lightBackground,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderColor: COLORS.borderDarkColor,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  iconText: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  content: {
    flex: 1,
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
    marginBottom: 4,
  },
  message: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.accessoryDarkColor,
    lineHeight: TYPOGRAPHY.lineHeight.sm * 1.1,
  },
  tapHint: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.accessoryDarkColor,
    marginTop: 2,
    opacity: 0.7,
    fontStyle: 'italic',
  },
  closeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
  },
  closeButtonText: {
    fontSize: 22,
    color: COLORS.accessoryDarkColor,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: -2,
  },
});

export default TransactionNotification;