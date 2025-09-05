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
              // Animation may have already been cleaned up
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
  const stuckOverlayCheckInterval = useRef<NodeJS.Timeout | null>(null);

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
      console.log(`PrivacyBlur: AppState changed to ${nextAppState}, visible=${visible}, internalVisible=${internalVisible}, animationState=${animationState}`);
      
      // If app becomes active after being inactive, add extra delay to ensure proper state sync
      if (nextAppState === 'active') {
        // Use a longer timeout after long inactivity to let native side settle
        const settleTimeout = setTimeout(() => {
          // CRITICAL FIX: If app becomes active and we're not supposed to be visible,
          // force hide the overlay regardless of current state
          if (!visible && (internalVisible || animationState !== 'idle')) {
            console.log('PrivacyBlur: Force hiding stuck overlay on app active');
            // Clear all timeouts
            if (animationTimeout.current) {
              clearTimeout(animationTimeout.current);
              animationTimeout.current = null;
            }
            if (stateChangeTimeout.current) {
              clearTimeout(stateChangeTimeout.current);
              stateChangeTimeout.current = null;
            }
            if (autoHideTimeout.current) {
              clearTimeout(autoHideTimeout.current);
              autoHideTimeout.current = null;
            }
            
            // Force immediate hide with native driver reset
            overlayOpacity.setValue(0);
            blurIntensity.setValue(0);
            setInternalVisible(false);
            setAnimationState('idle');
          }
          // If we should be visible but aren't, force show
          else if (visible && (!internalVisible || animationState === 'hiding')) {
            console.log('PrivacyBlur: Force showing missing overlay on app active');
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
          }
        }, 150); // Longer delay to let native animations settle
        
        // Clean up settle timeout on unmount
        return () => clearTimeout(settleTimeout);
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription?.remove();
  }, [visible, internalVisible, animationState]);

  // ✅ SAFETY: Periodic check for stuck overlays while app is active
  useEffect(() => {
    const startStuckOverlayCheck = () => {
      if (stuckOverlayCheckInterval.current) {
        clearInterval(stuckOverlayCheckInterval.current);
      }
      
      stuckOverlayCheckInterval.current = setInterval(() => {
        const currentAppState = AppState.currentState;
        if (currentAppState === 'active') {
          // If we're supposed to be hidden but are still visible, force hide
          if (!visible && internalVisible) {
            console.log('PrivacyBlur: Periodic check detected stuck overlay, force hiding');
            overlayOpacity.setValue(0);
            blurIntensity.setValue(0);
            setInternalVisible(false);
            setAnimationState('idle');
          }
          // If we're supposed to be visible but aren't, force show
          else if (visible && !internalVisible && animationState === 'idle') {
            console.log('PrivacyBlur: Periodic check detected missing overlay, force showing');
            overlayOpacity.setValue(1);
            blurIntensity.setValue(20);
            setInternalVisible(true);
            setAnimationState('idle');
          }
        }
      }, 1000); // Check every 1 second when app is active
    };

    const stopStuckOverlayCheck = () => {
      if (stuckOverlayCheckInterval.current) {
        clearInterval(stuckOverlayCheckInterval.current);
        stuckOverlayCheckInterval.current = null;
      }
    };

    const handleAppStateForCheck = (nextAppState: string) => {
      if (nextAppState === 'active') {
        startStuckOverlayCheck();
      } else {
        stopStuckOverlayCheck();
      }
    };

    // Start/stop based on current state
    if (AppState.currentState === 'active') {
      startStuckOverlayCheck();
    }

    const subscription = AppState.addEventListener('change', handleAppStateForCheck);
    
    return () => {
      subscription?.remove();
      stopStuckOverlayCheck();
    };
  }, [visible, internalVisible, animationState]);

  // ✅ CLEANUP: Clear timeouts and animation listeners on unmount
  useEffect(() => {
    return () => {
      // Clear all timeouts and intervals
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
      if (stuckOverlayCheckInterval.current) {
        clearInterval(stuckOverlayCheckInterval.current);
        stuckOverlayCheckInterval.current = null;
      }

      // ✅ FIX: Remove animation listeners to prevent memory leaks
      try {
        overlayOpacity.removeAllListeners();
        blurIntensity.removeAllListeners();
      } catch (error) {
        // Animation may have already been cleaned up
      }
    };
  }, [overlayOpacity, blurIntensity]);

  // Debounced state change handler
  const handleVisibilityChange = useCallback((shouldShow: boolean) => {
    // Prevent unnecessary state changes
    if ((shouldShow && internalVisible) || (!shouldShow && !internalVisible && animationState === 'idle')) {
      return;
    }
    
    // Clear any pending state change
    if (stateChangeTimeout.current) {
      clearTimeout(stateChangeTimeout.current);
      stateChangeTimeout.current = null;
    }
    
    // Debounce rapid state changes
    stateChangeTimeout.current = setTimeout(() => {
      if (shouldShow) {
        showOverlay();
      } else {
        hideOverlay();
      }
    }, 50); // 50ms debounce
  }, [animationState, internalVisible]); // Remove showOverlay/hideOverlay to prevent dependency loops

  useEffect(() => {
    handleVisibilityChange(visible);
    
    // Cleanup on prop change
    return () => {
      if (stateChangeTimeout.current) {
        clearTimeout(stateChangeTimeout.current);
        stateChangeTimeout.current = null;
      }
    };
  }, [visible]); // Remove handleVisibilityChange from deps to prevent loops


  const showOverlay = useCallback(() => {
    // Prevent multiple show operations
    if (animationState === 'showing' || internalVisible) {
      return;
    }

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
    }, 100);
  }, [animationState, internalVisible]);

  const hideOverlay = useCallback(() => {
    // Prevent multiple hide operations or hiding when not visible
    if (animationState === 'hiding') {
      return;
    }
    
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
      }
    });

    // Safety timeout to force completion
    animationTimeout.current = setTimeout(() => {
      overlayOpacity.setValue(0);
      blurIntensity.setValue(0);
      setInternalVisible(false);
      setAnimationState('idle');
    }, duration + 200);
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
    this.setVisibleCallback?.(true);
  }

  hide() {
    this.setVisibleCallback?.(false);
    this.setFaceIDPromptCallback?.(false);
    this.setFailurePromptCallback?.(false);
  }

  showWithFaceID(biometricType: string = 'Face ID') {
    this.setVisibleCallback?.(true);
    this.setFaceIDPromptCallback?.(true, biometricType);
  }

  hideFaceIDPrompt() {
    this.setFaceIDPromptCallback?.(false);
    // Keep the overlay visible. It will be explicitly hidden on successful authentication.
  }

  showFailurePrompt(onRetry?: () => void) {
    this.setVisibleCallback?.(true);
    this.setFailurePromptCallback?.(true, onRetry);
  }

  hideFailurePrompt() {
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

  // Enhanced setVisible with state checking to prevent loops
  const setVisibleWithStateCheck = useCallback((newVisible: boolean) => {
    if (visible !== newVisible) {
      setVisible(newVisible);
    }
  }, [visible]);

  useEffect(() => {
    // Register callbacks with controller
    privacyBlurOverlayController.registerCallbacks(
      setVisibleWithStateCheck,
      (show: boolean, type?: string) => {
        if (type) setBiometricType(type);
        setShowFaceIDPrompt(show);
      },
      (show: boolean, onRetry?: () => void) => {
        retryRef.current = onRetry;
        setShowFailurePrompt(show);
      },
    );
  }, [setVisibleWithStateCheck]);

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