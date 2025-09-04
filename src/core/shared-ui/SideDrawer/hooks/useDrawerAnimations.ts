import { useRef, useEffect, useCallback } from 'react';
import { Animated, Easing, Dimensions } from 'react-native';
import { DRAWER_WIDTH } from '../SideDrawer.styles';

const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_HEIGHT = SCREEN_HEIGHT * 0.9;
const TOKEN_OPTIONS_HEIGHT = 310;

// Native-like animation constants
const SPRING_CONFIG = {
  tension: 100,
  friction: 8,
  useNativeDriver: true,
};

const SMOOTH_SPRING_CONFIG = {
  tension: 120,
  friction: 10,
  useNativeDriver: true,
};

const PARALLAX_FACTOR = 0.15; // Background content moves 15% of drawer movement

export const useDrawerAnimations = () => {
  // Main drawer animations
  const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;
  const parallaxAnim = useRef(new Animated.Value(0)).current; // For background parallax effect
  const drawerPanX = useRef(new Animated.Value(0)).current; // For pan gesture tracking

  // Copy button animations
  const copyIconOpacity = useRef(new Animated.Value(1)).current;
  const checkIconOpacity = useRef(new Animated.Value(0)).current;
  const checkIconScale = useRef(new Animated.Value(0)).current;
  const copyIconScale = useRef(new Animated.Value(1)).current;
  const buttonBackgroundOpacity = useRef(new Animated.Value(0)).current;
  const copyIconRotation = useRef(new Animated.Value(0)).current;
  const checkIconRotation = useRef(new Animated.Value(0)).current;

  // Export drawer animations
  const exportDrawerTranslateY = useRef(new Animated.Value(DRAWER_HEIGHT)).current;
  const exportBackdropOpacity = useRef(new Animated.Value(0)).current;
  const mainContentScale = useRef(new Animated.Value(1)).current;
  const dragY = useRef(new Animated.Value(0)).current;

  // Token options drawer animations
  const tokenOptionsTranslateY = useRef(new Animated.Value(TOKEN_OPTIONS_HEIGHT)).current;
  const tokenOptionsBackdropOpacity = useRef(new Animated.Value(0)).current;
  const tokenOptionsDragY = useRef(new Animated.Value(0)).current;

  // Manage wallet drawer animations
  const manageWalletTranslateY = useRef(new Animated.Value(TOKEN_OPTIONS_HEIGHT)).current;
  const manageWalletBackdropOpacity = useRef(new Animated.Value(0)).current;
  const manageWalletDragY = useRef(new Animated.Value(0)).current;

  // Delete warning drawer animations
  const deleteWarningTranslateY = useRef(new Animated.Value(DRAWER_HEIGHT)).current;
  const deleteWarningBackdropOpacity = useRef(new Animated.Value(0)).current;
  const deleteWarningDragY = useRef(new Animated.Value(0)).current;

  // Initialize animation values on component mount
  useEffect(() => {
    slideAnim.setValue(-DRAWER_WIDTH);
    backdropAnim.setValue(0);
    scaleAnim.setValue(0.95);
    parallaxAnim.setValue(0);
    drawerPanX.setValue(0);

    return () => {
      slideAnim.stopAnimation();
      backdropAnim.stopAnimation();
      scaleAnim.stopAnimation();
      parallaxAnim.stopAnimation();
      drawerPanX.stopAnimation();
    };
  }, [slideAnim, backdropAnim, scaleAnim, parallaxAnim, drawerPanX]);

  const animateDrawerOpen = useCallback(() => {
    slideAnim.stopAnimation();
    backdropAnim.stopAnimation();
    scaleAnim.stopAnimation();
    parallaxAnim.stopAnimation();

    slideAnim.setValue(-DRAWER_WIDTH);
    backdropAnim.setValue(0);
    scaleAnim.setValue(0.95);
    parallaxAnim.setValue(0);
    drawerPanX.setValue(0);

    const animationTimer = setTimeout(() => {
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          ...SMOOTH_SPRING_CONFIG,
          tension: 110, // Slightly higher for snappier feel
          friction: 12, // Higher friction to prevent overshoot
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          ...SMOOTH_SPRING_CONFIG,
          tension: 110,
          friction: 12,
        }),
        Animated.spring(parallaxAnim, {
          toValue: DRAWER_WIDTH * PARALLAX_FACTOR,
          ...SMOOTH_SPRING_CONFIG,
          tension: 110,
          friction: 12,
        }),
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 320, // Slightly faster
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        })
      ]).start();
    }, 8); // Reduced delay for more responsive feel

    return () => clearTimeout(animationTimer);
  }, [slideAnim, backdropAnim, scaleAnim, parallaxAnim, drawerPanX]);

  const animateDrawerClose = useCallback((onComplete?: () => void) => {
    slideAnim.stopAnimation();
    backdropAnim.stopAnimation();
    scaleAnim.stopAnimation();
    parallaxAnim.stopAnimation();

    const closeAnimation = Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: -DRAWER_WIDTH,
        ...SMOOTH_SPRING_CONFIG,
        tension: 120, // Slightly higher for faster close
        friction: 10,
      }),
      Animated.spring(scaleAnim, {
        toValue: 0.95,
        ...SMOOTH_SPRING_CONFIG,
        tension: 120,
        friction: 10,
      }),
      Animated.spring(parallaxAnim, {
        toValue: 0,
        ...SMOOTH_SPRING_CONFIG,
        tension: 120,
        friction: 10,
      }),
      Animated.timing(backdropAnim, {
        toValue: 0,
        duration: 250, // Slightly faster close
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      })
    ]);

    closeAnimation.start((finished) => {
      if (finished && onComplete) {
        drawerPanX.setValue(0); // Reset pan value
        setTimeout(onComplete, 30); // Reduced delay
      }
    });
  }, [slideAnim, backdropAnim, scaleAnim, parallaxAnim, drawerPanX]);

  const animateExportDrawerOpen = useCallback(() => {
    exportDrawerTranslateY.setValue(DRAWER_HEIGHT);
    exportBackdropOpacity.setValue(0);
    dragY.setValue(0);

    Animated.parallel([
      Animated.spring(exportDrawerTranslateY, {
        toValue: 0,
        tension: 80,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.timing(exportBackdropOpacity, {
        toValue: 1,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [exportDrawerTranslateY, exportBackdropOpacity, dragY]);

  const animateExportDrawerClose = useCallback((onComplete?: () => void) => {
    Animated.parallel([
      Animated.spring(exportDrawerTranslateY, {
        toValue: DRAWER_HEIGHT,
        tension: 100,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(exportBackdropOpacity, {
        toValue: 0,
        duration: 250,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start((finished) => {
      if (finished && onComplete) {
        onComplete();
        dragY.setValue(0);
      }
    });
  }, [exportDrawerTranslateY, exportBackdropOpacity, dragY]);

  const animateTokenOptionsDrawerOpen = useCallback(() => {
    tokenOptionsTranslateY.setValue(TOKEN_OPTIONS_HEIGHT);
    tokenOptionsBackdropOpacity.setValue(0);
    tokenOptionsDragY.setValue(0);

    Animated.parallel([
      Animated.spring(tokenOptionsTranslateY, {
        toValue: 0,
        tension: 100,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(tokenOptionsBackdropOpacity, {
        toValue: 1,
        duration: 250,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [tokenOptionsTranslateY, tokenOptionsBackdropOpacity, tokenOptionsDragY]);

  const animateTokenOptionsDrawerClose = useCallback((onComplete?: () => void) => {
    Animated.parallel([
      Animated.spring(tokenOptionsTranslateY, {
        toValue: TOKEN_OPTIONS_HEIGHT,
        tension: 100,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(tokenOptionsBackdropOpacity, {
        toValue: 0,
        duration: 250,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start((finished) => {
      if (finished && onComplete) {
        onComplete();
        tokenOptionsDragY.setValue(0);
      }
    });
  }, [tokenOptionsTranslateY, tokenOptionsBackdropOpacity, tokenOptionsDragY]);

  const animateManageWalletDrawerOpen = useCallback(() => {
    manageWalletTranslateY.setValue(TOKEN_OPTIONS_HEIGHT);
    manageWalletBackdropOpacity.setValue(0);
    manageWalletDragY.setValue(0);

    Animated.parallel([
      Animated.spring(manageWalletTranslateY, {
        toValue: 0,
        tension: 100,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(manageWalletBackdropOpacity, {
        toValue: 1,
        duration: 250,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [manageWalletTranslateY, manageWalletBackdropOpacity, manageWalletDragY]);

  const animateManageWalletDrawerClose = useCallback((onComplete?: () => void) => {
    Animated.parallel([
      Animated.spring(manageWalletTranslateY, {
        toValue: TOKEN_OPTIONS_HEIGHT,
        tension: 100,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(manageWalletBackdropOpacity, {
        toValue: 0,
        duration: 250,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start((finished) => {
      if (finished && onComplete) {
        onComplete();
        manageWalletDragY.setValue(0);
      }
    });
  }, [manageWalletTranslateY, manageWalletBackdropOpacity, manageWalletDragY]);

  const animateDeleteWarningDrawerOpen = useCallback(() => {
    deleteWarningTranslateY.setValue(DRAWER_HEIGHT);
    deleteWarningBackdropOpacity.setValue(0);
    deleteWarningDragY.setValue(0);

    Animated.parallel([
      Animated.spring(deleteWarningTranslateY, {
        toValue: 0,
        tension: 80,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.timing(deleteWarningBackdropOpacity, {
        toValue: 1,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [deleteWarningTranslateY, deleteWarningBackdropOpacity, deleteWarningDragY]);

  const animateDeleteWarningDrawerClose = useCallback((onComplete?: () => void) => {
    Animated.parallel([
      Animated.spring(deleteWarningTranslateY, {
        toValue: DRAWER_HEIGHT,
        tension: 100,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(deleteWarningBackdropOpacity, {
        toValue: 0,
        duration: 250,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start((finished) => {
      if (finished && onComplete) {
        onComplete();
        deleteWarningDragY.setValue(0);
      }
    });
  }, [deleteWarningTranslateY, deleteWarningBackdropOpacity, deleteWarningDragY]);

  const animateCopyButton = useCallback((onComplete?: () => void) => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(copyIconScale, {
          toValue: 0.6,
          tension: 400,
          friction: 10,
          useNativeDriver: true,
        }),
        Animated.timing(copyIconOpacity, {
          toValue: 0,
          duration: 180,
          easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
          useNativeDriver: true,
        }),
        Animated.timing(copyIconRotation, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(buttonBackgroundOpacity, {
          toValue: 1,
          duration: 150,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(80),
          Animated.parallel([
            Animated.spring(checkIconScale, {
              toValue: 1,
              tension: 200,
              friction: 8,
              useNativeDriver: true,
            }),
            Animated.timing(checkIconOpacity, {
              toValue: 1,
              duration: 250,
              easing: Easing.bezier(0.34, 1.56, 0.64, 1),
              useNativeDriver: true,
            }),
            Animated.timing(checkIconRotation, {
              toValue: 1,
              duration: 300,
              useNativeDriver: true,
            }),
          ]),
        ]),
      ]),
      Animated.delay(400),
      Animated.parallel([
        Animated.parallel([
          Animated.spring(checkIconScale, {
            toValue: 0,
            tension: 200,
            friction: 10,
            useNativeDriver: true,
          }),
          Animated.timing(checkIconOpacity, {
            toValue: 0,
            duration: 150,
            easing: Easing.bezier(0.55, 0.06, 0.68, 0.19),
            useNativeDriver: true,
          }),
          Animated.timing(checkIconRotation, {
            toValue: 2,
            duration: 150,
            useNativeDriver: true,
          }),
          Animated.timing(buttonBackgroundOpacity, {
            toValue: 0,
            duration: 200,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.delay(50),
          Animated.parallel([
            Animated.spring(copyIconScale, {
              toValue: 1,
              tension: 200,
              friction: 8,
              useNativeDriver: true,
            }),
            Animated.timing(copyIconOpacity, {
              toValue: 1,
              duration: 200,
              easing: Easing.bezier(0.34, 1.56, 0.64, 1),
              useNativeDriver: true,
            }),
            Animated.timing(copyIconRotation, {
              toValue: 2,
              duration: 200,
              useNativeDriver: true,
            }),
          ]),
        ]),
      ]),
    ]).start(() => {
      copyIconRotation.setValue(0);
      checkIconRotation.setValue(0);
      if (onComplete) onComplete();
    });
  }, [copyIconScale, copyIconOpacity, buttonBackgroundOpacity, checkIconScale, checkIconOpacity, copyIconRotation, checkIconRotation]);

  // Pan gesture handler for smooth dragging
  const handleDrawerPanGesture = useCallback((translationX: number, velocityX: number) => {
    const clampedTranslation = Math.max(-DRAWER_WIDTH, Math.min(0, translationX));
    const progress = (clampedTranslation + DRAWER_WIDTH) / DRAWER_WIDTH;
    
    // Update all related animations smoothly
    slideAnim.setValue(clampedTranslation);
    backdropAnim.setValue(progress);
    scaleAnim.setValue(0.95 + (0.05 * progress));
    parallaxAnim.setValue(DRAWER_WIDTH * PARALLAX_FACTOR * progress);
    
    return { clampedTranslation, progress };
  }, [slideAnim, backdropAnim, scaleAnim, parallaxAnim]);

  // Handle pan gesture end with smooth animations
  const handleDrawerPanEnd = useCallback((translationX: number, velocityX: number, onComplete?: () => void) => {
    const progress = (translationX + DRAWER_WIDTH) / DRAWER_WIDTH;
    const shouldClose = progress < 0.5 || velocityX < -500;

    if (shouldClose) {
      animateDrawerClose(onComplete);
    } else {
      // Snap back to open position
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          ...SMOOTH_SPRING_CONFIG,
        }),
        Animated.spring(backdropAnim, {
          toValue: 1,
          ...SPRING_CONFIG,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          ...SMOOTH_SPRING_CONFIG,
        }),
        Animated.spring(parallaxAnim, {
          toValue: DRAWER_WIDTH * PARALLAX_FACTOR,
          ...SMOOTH_SPRING_CONFIG,
        }),
      ]).start();
    }
  }, [slideAnim, backdropAnim, scaleAnim, parallaxAnim, animateDrawerClose]);



  return {
    // Animation values
    slideAnim,
    backdropAnim,
    scaleAnim,
    parallaxAnim,
    drawerPanX,
    copyIconOpacity,
    checkIconOpacity,
    checkIconScale,
    copyIconScale,
    buttonBackgroundOpacity,
    copyIconRotation,
    checkIconRotation,
    exportDrawerTranslateY,
    exportBackdropOpacity,
    dragY,
    tokenOptionsTranslateY,
    tokenOptionsBackdropOpacity,
    tokenOptionsDragY,
    manageWalletTranslateY,
    manageWalletBackdropOpacity,
    manageWalletDragY,
    deleteWarningTranslateY,
    deleteWarningBackdropOpacity,
    deleteWarningDragY,
    
    // Animation functions
    animateDrawerOpen,
    animateDrawerClose,
    animateExportDrawerOpen,
    animateExportDrawerClose,
    animateTokenOptionsDrawerOpen,
    animateTokenOptionsDrawerClose,
    animateManageWalletDrawerOpen,
    animateManageWalletDrawerClose,
    animateDeleteWarningDrawerOpen,
    animateDeleteWarningDrawerClose,
    animateCopyButton,
    
    // Pan gesture handlers
    handleDrawerPanGesture,
    handleDrawerPanEnd,
  };
}; 