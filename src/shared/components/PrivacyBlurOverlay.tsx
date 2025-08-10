import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  Dimensions,
  Platform,
  AccessibilityInfo,
  Text,
  StatusBar,
  Modal,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

interface PrivacyBlurOverlayState {
  isVisible: boolean;
  showFaceIDPrompt: boolean;
  biometricType: string;
  isAnimating: boolean;
}

interface PrivacyBlurOverlayProps {
  visible: boolean;
  showFaceIDPrompt?: boolean;
  biometricType?: string;
  onFaceIDComplete?: () => void;
  onFaceIDCancel?: () => void;
}

const PrivacyBlurOverlay: React.FC<PrivacyBlurOverlayProps> = ({
  visible,
  showFaceIDPrompt = false,
  biometricType = 'Face ID',
  onFaceIDComplete,
  onFaceIDCancel,
}) => {
  const insets = useSafeAreaInsets();
  const [isReduceMotionEnabled, setReduceMotionEnabled] = useState(false);

  // Animation values
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const blurIntensity = useRef(new Animated.Value(0)).current;

  // ✅ SAFETY: Auto-dismiss timeout to prevent stuck overlays
  const autoHideTimeout = useRef<NodeJS.Timeout | null>(null);

  const isLoggedIn = useSelector((state: RootState) => state.auth.isLoggedIn);

  useEffect(() => {
    const checkReduceMotion = async () => {
      try {
        const isEnabled = await AccessibilityInfo.isReduceMotionEnabled();
        setReduceMotionEnabled(isEnabled);
      } catch (error) {
        console.warn('Could not check reduce motion setting:', error);
      }
    };

    checkReduceMotion();
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotionEnabled);
    return () => subscription?.remove();
  }, []);

  // ✅ CLEANUP: Clear timeout and animation listeners on unmount
  useEffect(() => {
    return () => {
      // Clear timeout
      if (autoHideTimeout.current) {
        clearTimeout(autoHideTimeout.current);
        autoHideTimeout.current = null;
      }

      // ✅ FIX: Remove animation listeners to prevent memory leaks
      try {
        overlayOpacity.removeAllListeners();
        blurIntensity.removeAllListeners();
      } catch (error) {
        // Animation may have already been cleaned up
        console.warn('[PrivacyBlurOverlay] Animation cleanup warning:', error);
      }
    };
  }, [overlayOpacity, blurIntensity]);

  useEffect(() => {
    if (visible) {
      showOverlay();

      // ✅ SAFETY: Set auto-hide timeout (60 seconds to allow Face ID authentication)
      const timeout = 60000;
      autoHideTimeout.current = setTimeout(() => {
        console.warn('[PrivacyBlurOverlay] Auto-hiding overlay after timeout');
        privacyBlurOverlayController.hide();
      }, timeout);
    } else {
      hideOverlay();

      // Clear auto-hide timeout
      if (autoHideTimeout.current) {
        clearTimeout(autoHideTimeout.current);
        autoHideTimeout.current = null;
      }
    }
  }, [visible]);


  const showOverlay = () => {
    const duration = isReduceMotionEnabled ? 0 : 300;

    Animated.parallel([
      Animated.timing(overlayOpacity, {
        toValue: 1,
        duration,
        useNativeDriver: false, // BlurView requires non-native driver
      }),
      Animated.timing(blurIntensity, {
        toValue: 20,
        duration,
        useNativeDriver: false,
      }),
    ]).start();

    console.log('[PrivacyBlurOverlay] Overlay shown for privacy protection');
  };

  const hideOverlay = () => {
    const duration = isReduceMotionEnabled ? 0 : 400;

    Animated.parallel([
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration,
        useNativeDriver: false,
      }),
      Animated.timing(blurIntensity, {
        toValue: 0,
        duration,
        useNativeDriver: false,
      }),
    ]).start();

    console.log('[PrivacyBlurOverlay] Overlay hidden after authentication');
  };

  // Don't render if user is not logged in (no need for privacy protection)
  // Use internal visible prop only; avoid relying on Animated private fields
  if (!isLoggedIn || !visible) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="none"
      statusBarTranslucent={true}
      presentationStyle="overFullScreen"
      onRequestClose={() => {
        // Prevent Android back button from dismissing the privacy overlay
        console.log('[PrivacyBlurOverlay] Back button pressed - privacy overlay cannot be dismissed this way');
      }}
    >
      {/* Status Bar - Ensure it's always visible */}
      <StatusBar
        barStyle="light-content"
        backgroundColor="transparent"
        translucent={true}
        hidden={false}
      />

      <Animated.View
        style={[
          styles.container,
          {
            opacity: overlayOpacity,
          },
        ]}
        pointerEvents={visible ? 'auto' : 'none'}
      >
        {/* Main Blur Background */}
        {Platform.OS === 'ios' ? (
          showFaceIDPrompt ? (
            // While Face ID sheet is visible, render a fully transparent view to avoid any dark borders
            <View style={styles.transparentFill} />
          ) : (
            <Animated.View style={styles.blurContainer}>
              <BlurView
                intensity={20}
                tint="dark"
                style={styles.blurView}
              />
            </Animated.View>
          )
        ) : (
          // Android fallback - solid overlay
          <View style={styles.androidFallback} />
        )}

        {/* Additional Privacy Overlay - hidden while Face ID sheet is visible to avoid black border */}
        {!showFaceIDPrompt && <View style={styles.privacyOverlay} />}


        {/* App Logo/Branding for Privacy Screen */}
        {/* <View style={[styles.brandingContainer, { paddingTop: insets.top + 100 }]}>
          <Text style={styles.appName}>Pluto</Text>
          <Text style={styles.privacyText}>Wallet Secured</Text>
        </View> */}
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  blurContainer: {
    ...StyleSheet.absoluteFillObject,
  },
  blurView: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  androidFallback: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
  },
  privacyOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 19, 29, 0.7)', // Match app theme
  },
  transparentFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
  },
  brandingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  appName: {
    fontSize: 36,
    fontWeight: '800',
    color: COLORS.white,
    letterSpacing: 2,
    marginBottom: 8,
  },
  privacyText: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.6)',
    fontWeight: '500',
  },
});

// Singleton instance for global control
class PrivacyBlurOverlayController {
  private setVisibleCallback: ((visible: boolean) => void) | null = null;
  private setFaceIDPromptCallback: ((show: boolean, biometricType?: string) => void) | null = null;

  registerCallbacks(
    setVisible: (visible: boolean) => void,
    setFaceIDPrompt: (show: boolean, biometricType?: string) => void
  ) {
    this.setVisibleCallback = setVisible;
    this.setFaceIDPromptCallback = setFaceIDPrompt;
  }

  show() {
    console.log('[PrivacyBlurOverlayController] Showing privacy overlay');
    this.setVisibleCallback?.(true);
  }

  hide() {
    console.log('[PrivacyBlurOverlayController] Hiding privacy overlay');
    this.setVisibleCallback?.(false);
    this.setFaceIDPromptCallback?.(false);
  }

  showWithFaceID(biometricType: string = 'Face ID') {
    console.log(`[PrivacyBlurOverlayController] Showing overlay for ${biometricType} authentication`);
    this.setVisibleCallback?.(true);
    this.setFaceIDPromptCallback?.(true, biometricType);
  }

  hideFaceIDPrompt() {
    console.log('[PrivacyBlurOverlayController] Hiding overlay');
    this.setFaceIDPromptCallback?.(false);
    this.setVisibleCallback?.(false);
  }
}

export const privacyBlurOverlayController = new PrivacyBlurOverlayController();

// Global Privacy Blur Overlay Manager Component
export const PrivacyBlurOverlayManager: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [showFaceIDPrompt, setShowFaceIDPrompt] = useState(false);
  const [biometricType, setBiometricType] = useState('Face ID');

  useEffect(() => {
    // Register callbacks with controller
    privacyBlurOverlayController.registerCallbacks(
      setVisible,
      (show: boolean, type?: string) => {
        if (type) setBiometricType(type);
        setShowFaceIDPrompt(show);
      }
    );
  }, []);

  return (
    <PrivacyBlurOverlay
      visible={visible}
      showFaceIDPrompt={showFaceIDPrompt}
      biometricType={biometricType}
    />
  );
};

export default PrivacyBlurOverlay;