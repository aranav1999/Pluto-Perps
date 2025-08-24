import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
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
  AppState,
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

type AnimationState = 'idle' | 'showing' | 'hiding' | 'force_complete';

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
  
  // Animation state management
  const [animationState, setAnimationState] = useState<AnimationState>('idle');
  const [internalVisible, setInternalVisible] = useState(false);
  
  // Animation values
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const blurIntensity = useRef(new Animated.Value(0)).current;
  
  // Safety timeouts
  const animationTimeout = useRef<NodeJS.Timeout | null>(null);
  const stateChangeTimeout = useRef<NodeJS.Timeout | null>(null);

  const AnimatedBlurView = useMemo(() => {
    return React.memo<{ animatedIntensity: Animated.Value; tint: 'dark' | 'light' | 'default'; style: any; }>(({ animatedIntensity, tint, style }) => {
      const [intensity, setIntensity] = useState(0);
      const listenerRef = useRef<string | null>(null);
      
      useEffect(() => {
        const updateIntensity = ({ value }: { value: number }) => {
          const clampedValue = Math.max(0, Math.min(100, Math.round(value)));
          setIntensity(clampedValue);
        };
        
        // Add listener and store the ID
        listenerRef.current = animatedIntensity.addListener(updateIntensity);
        
        return () => {
          // Ensure cleanup even if component unmounts during animation
          if (listenerRef.current) {
            try {
              animatedIntensity.removeListener(listenerRef.current);
            } catch (error) {
              console.warn('[AnimatedBlurView] Listener cleanup warning:', error);
            }
            listenerRef.current = null;
          }
        };
      }, [animatedIntensity]);
      
      return <BlurView intensity={intensity} tint={tint} style={style} />;
    });
  }, []);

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

  // App state integration for better inactive/active handling
  useEffect(() => {
    const handleAppStateChange = (nextAppState: string) => {
      console.log('[PrivacyBlurOverlay] App state changed to:', nextAppState);
      
      // If app becomes active, check if we need to force-hide
      if (nextAppState === 'active') {
        console.log('[PrivacyBlurOverlay] App became active - checking overlay state');
        console.log('[PrivacyBlurOverlay] visible prop:', visible, 'internalVisible:', internalVisible, 'animationState:', animationState);
        
        // CRITICAL FIX: If app becomes active and we're not supposed to be visible,
        // force hide the overlay regardless of current state
        if (!visible && (internalVisible || animationState !== 'idle')) {
          console.log('[PrivacyBlurOverlay] FORCE HIDING: App is active but overlay should not be visible');
          
          // Clear all timeouts
          if (animationTimeout.current) {
            clearTimeout(animationTimeout.current);
            animationTimeout.current = null;
          }
          if (stateChangeTimeout.current) {
            clearTimeout(stateChangeTimeout.current);
            stateChangeTimeout.current = null;
          }
          
          // Force immediate hide
          overlayOpacity.setValue(0);
          blurIntensity.setValue(0);
          setInternalVisible(false);
          setAnimationState('idle');
          
          console.log('[PrivacyBlurOverlay] Force hide completed');
        }
        // If we should be visible but aren't, force show
        else if (visible && (!internalVisible || animationState === 'hiding')) {
          console.log('[PrivacyBlurOverlay] FORCE SHOWING: App is active and overlay should be visible');
          
          // Clear all timeouts
          if (animationTimeout.current) {
            clearTimeout(animationTimeout.current);
            animationTimeout.current = null;
          }
          
          // Force immediate show
          overlayOpacity.setValue(1);
          blurIntensity.setValue(20);
          setInternalVisible(true);
          setAnimationState('idle');
          
          console.log('[PrivacyBlurOverlay] Force show completed');
        }
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription?.remove();
  }, [visible, internalVisible, animationState]);

  // ✅ CLEANUP: Clear timeouts and animation listeners on unmount
  useEffect(() => {
    return () => {
      // Clear all timeouts
      if (autoHideTimeout.current) {
        clearTimeout(autoHideTimeout.current);
        autoHideTimeout.current = null;
      }
      if (animationTimeout.current) {
        clearTimeout(animationTimeout.current);
        animationTimeout.current = null;
      }
      if (stateChangeTimeout.current) {
        clearTimeout(stateChangeTimeout.current);
        stateChangeTimeout.current = null;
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

  // Debounced state change handler
  const handleVisibilityChange = useCallback((shouldShow: boolean) => {
    console.log('[PrivacyBlurOverlay] handleVisibilityChange called with shouldShow:', shouldShow);
    console.log('[PrivacyBlurOverlay] Current states - animationState:', animationState, 'internalVisible:', internalVisible);
    
    // Clear any pending state change
    if (stateChangeTimeout.current) {
      clearTimeout(stateChangeTimeout.current);
      stateChangeTimeout.current = null;
    }
    
    // Debounce rapid state changes
    stateChangeTimeout.current = setTimeout(() => {
      console.log('[PrivacyBlurOverlay] Executing debounced action - shouldShow:', shouldShow);
      if (shouldShow) {
        showOverlay();
      } else {
        hideOverlay();
      }
    }, 50); // 50ms debounce
  }, [animationState, internalVisible]);

  useEffect(() => {
    console.log('[PrivacyBlurOverlay] useEffect triggered - visible prop changed to:', visible);
    handleVisibilityChange(visible);
    
    // Cleanup on prop change
    return () => {
      if (stateChangeTimeout.current) {
        clearTimeout(stateChangeTimeout.current);
        stateChangeTimeout.current = null;
      }
    };
  }, [visible, handleVisibilityChange]);


  const showOverlay = useCallback(() => {
    // Prevent multiple show operations
    if (animationState === 'showing' || internalVisible) {
      console.log('[PrivacyBlurOverlay] Already showing or visible, ignoring duplicate show request');
      return;
    }

    console.log('[PrivacyBlurOverlay] Starting show overlay');
    setAnimationState('showing');
    setInternalVisible(true);

    // Clear any existing timeout
    if (animationTimeout.current) {
      clearTimeout(animationTimeout.current);
      animationTimeout.current = null;
    }

    // Set overlay to visible immediately for security
    overlayOpacity.setValue(1);
    blurIntensity.setValue(20); // High blur intensity

    // Safety timeout to ensure state is reset
    animationTimeout.current = setTimeout(() => {
      setAnimationState('idle');
      console.log('[PrivacyBlurOverlay] Show animation completed (safety timeout)');
    }, 100);

    console.log('[PrivacyBlurOverlay] Overlay shown immediately for privacy protection');
  }, [animationState, internalVisible]);

  const hideOverlay = useCallback(() => {
    console.log('[PrivacyBlurOverlay] hideOverlay called');
    console.log('[PrivacyBlurOverlay] Current state - animationState:', animationState, 'internalVisible:', internalVisible);
    
    // Prevent multiple hide operations or hiding when not visible
    if (animationState === 'hiding') {
      console.log('[PrivacyBlurOverlay] Already hiding, ignoring duplicate hide request');
      return;
    }
    
    // Allow hiding even if internalVisible is false - could be stuck
    console.log('[PrivacyBlurOverlay] Starting hide overlay');
    setAnimationState('hiding');

    // Clear any existing timeout
    if (animationTimeout.current) {
      clearTimeout(animationTimeout.current);
      animationTimeout.current = null;
    }
    if (autoHideTimeout.current) {
      clearTimeout(autoHideTimeout.current);
      autoHideTimeout.current = null;
    }

    const duration = isReduceMotionEnabled ? 0 : 400;

    Animated.parallel([
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration,
        useNativeDriver: true, // Use native driver for better performance
      }),
      Animated.timing(blurIntensity, {
        toValue: 0,
        duration,
        useNativeDriver: false, // Blur can't use native driver
      }),
    ]).start((finished) => {
      if (finished) {
        setInternalVisible(false);
        setAnimationState('idle');
        console.log('[PrivacyBlurOverlay] Hide animation completed normally');
      } else {
        console.warn('[PrivacyBlurOverlay] Hide animation was interrupted');
      }
    });

    // Safety timeout to force completion
    animationTimeout.current = setTimeout(() => {
      overlayOpacity.setValue(0);
      blurIntensity.setValue(0);
      setInternalVisible(false);
      setAnimationState('idle');
      console.log('[PrivacyBlurOverlay] Hide animation force completed (safety timeout)');
    }, duration + 200);

    console.log('[PrivacyBlurOverlay] Overlay hidden after authentication');
  }, [animationState, internalVisible, isReduceMotionEnabled]);

  // Don't render if user is not logged in (no need for privacy protection)
  // Use internal visible state for more reliable rendering
  if (!isLoggedIn || (!visible && !internalVisible)) {
    return null;
  }

  return (
    <Modal
      visible={visible || internalVisible}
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
        pointerEvents={visible || internalVisible ? 'auto' : 'none'}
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
    console.log('[PrivacyBlurOverlayController] setVisibleCallback exists:', !!this.setVisibleCallback);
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

  // Enhanced setVisible with logging
  const setVisibleWithLogging = useCallback((newVisible: boolean) => {
    console.log('[PrivacyBlurOverlayManager] setVisible called with:', newVisible);
    console.log('[PrivacyBlurOverlayManager] Current visible state:', visible);
    setVisible(newVisible);
  }, [visible]);

  useEffect(() => {
    // Register callbacks with controller
    privacyBlurOverlayController.registerCallbacks(
      setVisibleWithLogging,
      (show: boolean, type?: string) => {
        if (type) setBiometricType(type);
        setShowFaceIDPrompt(show);
      },
      (show: boolean, onRetry?: () => void) => {
        retryRef.current = onRetry;
        setShowFailurePrompt(show);
      },
    );
  }, [setVisibleWithLogging]);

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