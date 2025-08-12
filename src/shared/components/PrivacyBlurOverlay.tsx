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
  TouchableOpacity,
  BackHandler,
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
  showFailurePrompt?: boolean;
  onRetry?: () => void;
}

const PrivacyBlurOverlay: React.FC<PrivacyBlurOverlayProps> = ({
  visible,
  showFaceIDPrompt = false,
  biometricType = 'Face ID',
  onFaceIDComplete,
  onFaceIDCancel,
  showFailurePrompt = false,
  onRetry,
}) => {
  const insets = useSafeAreaInsets();
  const [isReduceMotionEnabled, setReduceMotionEnabled] = useState(false);

  // Animation values
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const blurIntensity = useRef(new Animated.Value(0)).current;

  const AnimatedBlurView: React.FC<{ animatedIntensity: Animated.Value; tint: 'dark' | 'light' | 'default'; style: any; }> = ({ animatedIntensity, tint, style }) => {
    const [intensity, setIntensity] = useState(0);
    useEffect(() => {
      const listenerId = animatedIntensity.addListener(({ value }) => {
        setIntensity(Math.max(0, Math.min(100, Math.round(value))));
      });
      return () => {
        animatedIntensity.removeListener(listenerId);
      };
    }, [animatedIntensity]);
    return <BlurView intensity={intensity} tint={tint} style={style} />;
  };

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
      // Do not auto-hide the privacy overlay while authentication is required.
      // Keeping the overlay until explicit success ensures no data leak.
    } else {
      hideOverlay();
      // Clear any pending timeout just in case (defensive)
      if (autoHideTimeout.current) {
        clearTimeout(autoHideTimeout.current);
        autoHideTimeout.current = null;
      }
    }
  }, [visible]);


  const showOverlay = () => {
    // Immediate visibility for security - no animation delay
    const duration = 0;

    // Set overlay to visible immediately
    overlayOpacity.setValue(1);
    blurIntensity.setValue(20); // High blur intensity - let the blur effect do the privacy work, not dark overlays

    console.log('[PrivacyBlurOverlay] Overlay shown immediately for privacy protection');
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
        {/* Main Blur Background - Always use strong protection */}
        {Platform.OS === 'ios' ? (
          <Animated.View style={styles.blurContainer}>
            <AnimatedBlurView
              animatedIntensity={blurIntensity}
              tint="default"
              style={styles.blurView}
            />
          </Animated.View>
        ) : (
          // Android fallback - solid overlay
          <View style={styles.androidFallback} />
        )}

        {/* Strong Privacy Overlay - Always visible for maximum security */}
        <View style={styles.strongPrivacyOverlay} />

        {/* Additional blur protection during Face ID */}
        {showFaceIDPrompt && <View style={styles.faceIDPrivacyOverlay} />}

        {/* Failure Prompt - blocks interaction until user retries or exits */}
        {showFailurePrompt && (
          <View style={styles.failureContainer}>
            <Text style={styles.failureTitle}>Authentication Required</Text>
            <Text style={styles.failureSubtitle}>{`Use ${biometricType} to unlock Pluto Wallet.`}</Text>
            <View style={styles.failureButtonsRow}>
              <TouchableOpacity
                onPress={() => { onRetry?.(); }}
                activeOpacity={0.85}
                style={[styles.failureButton, styles.retryButton]}
              >
                <Text style={[styles.failureButtonText, styles.retryButtonText]}>Try Again</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  if (Platform.OS === 'android') {
                    BackHandler.exitApp();
                  }
                }}
                activeOpacity={0.85}
                style={[styles.failureButton, styles.exitButton]}
              >
                <Text style={[styles.failureButtonText, styles.exitButtonText]}>Exit</Text>
              </TouchableOpacity>
            </View>
            {Platform.OS === 'ios' && (
              <Text style={styles.iosExitHint}>On iPhone, close the app from the App Switcher to exit.</Text>
            )}
          </View>
        )}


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
  strongPrivacyOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 19, 29, 0.15)', // Very light tint to enhance blur without darkening
  },
  faceIDPrivacyOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 19, 29, 0.2)', // Light protection during Face ID - let the blur do the work
  },
  failureContainer: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: screenHeight * 0.25,
    backgroundColor: 'rgba(12, 16, 26, 0.75)',
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  failureTitle: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 6,
  },
  failureSubtitle: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 16,
  },
  failureButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  failureButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  retryButton: {
    backgroundColor: 'rgba(60, 193, 225, 0.15)',
    borderColor: 'rgba(60, 193, 225, 0.35)',
  },
  exitButton: {
    backgroundColor: 'rgba(255, 69, 58, 0.15)',
    borderColor: 'rgba(255, 69, 58, 0.35)',
  },
  failureButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
  retryButtonText: {
    color: '#3CC1E1',
  },
  exitButtonText: {
    color: '#FF453A',
  },
  iosExitHint: {
    marginTop: 10,
    color: 'rgba(255,255,255,0.65)',
    fontSize: 12,
    textAlign: 'center',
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
  private setFailurePromptCallback: ((show: boolean, onRetry?: () => void) => void) | null = null;

  registerCallbacks(
    setVisible: (visible: boolean) => void,
    setFaceIDPrompt: (show: boolean, biometricType?: string) => void,
    setFailurePrompt?: (show: boolean, onRetry?: () => void) => void,
  ) {
    this.setVisibleCallback = setVisible;
    this.setFaceIDPromptCallback = setFaceIDPrompt;
    this.setFailurePromptCallback = setFailurePrompt || null;
  }

  show() {
    console.log('[PrivacyBlurOverlayController] Showing privacy overlay');
    this.setVisibleCallback?.(true);
  }

  hide() {
    console.log('[PrivacyBlurOverlayController] Hiding privacy overlay');
    this.setVisibleCallback?.(false);
    this.setFaceIDPromptCallback?.(false);
    this.setFailurePromptCallback?.(false);
  }

  showWithFaceID(biometricType: string = 'Face ID') {
    console.log(`[PrivacyBlurOverlayController] Showing overlay for ${biometricType} authentication`);
    this.setVisibleCallback?.(true);
    this.setFaceIDPromptCallback?.(true, biometricType);
  }

  hideFaceIDPrompt() {
    console.log('[PrivacyBlurOverlayController] Hiding Face ID prompt');
    this.setFaceIDPromptCallback?.(false);
    // Keep the overlay visible. It will be explicitly hidden on successful authentication.
  }

  showFailurePrompt(onRetry?: () => void) {
    console.log('[PrivacyBlurOverlayController] Showing failure prompt');
    this.setVisibleCallback?.(true);
    this.setFailurePromptCallback?.(true, onRetry);
  }

  hideFailurePrompt() {
    console.log('[PrivacyBlurOverlayController] Hiding failure prompt');
    this.setFailurePromptCallback?.(false);
  }
}

export const privacyBlurOverlayController = new PrivacyBlurOverlayController();

// Global Privacy Blur Overlay Manager Component
export const PrivacyBlurOverlayManager: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [showFaceIDPrompt, setShowFaceIDPrompt] = useState(false);
  const [biometricType, setBiometricType] = useState('Face ID');
  const [showFailurePrompt, setShowFailurePrompt] = useState(false);
  const retryRef = React.useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    // Register callbacks with controller
    privacyBlurOverlayController.registerCallbacks(
      setVisible,
      (show: boolean, type?: string) => {
        if (type) setBiometricType(type);
        setShowFaceIDPrompt(show);
      },
      (show: boolean, onRetry?: () => void) => {
        retryRef.current = onRetry;
        setShowFailurePrompt(show);
      },
    );
  }, []);

  return (
    <PrivacyBlurOverlay
      visible={visible}
      showFaceIDPrompt={showFaceIDPrompt}
      biometricType={biometricType}
      showFailurePrompt={showFailurePrompt}
      onRetry={() => retryRef.current?.()}
    />
  );
};

export default PrivacyBlurOverlay;