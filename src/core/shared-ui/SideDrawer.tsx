import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Animated,
  Easing,
  TouchableWithoutFeedback,
  Platform,
  Linking,
  Clipboard,
  Alert,
  SafeAreaView,
  ActivityIndicator,
  Dimensions,
  Switch,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import { styles, DRAWER_WIDTH } from './SideDrawer.styles';
import { WebView } from 'react-native-webview';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import { changeLanguage } from '@/shared/i18n';

interface SideDrawerProps {
  isVisible: boolean;
  onClose: () => void;
  onLogout: () => void;
}

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const DRAWER_HEIGHT = SCREEN_HEIGHT * 0.9; // 90% of screen height
const TOKEN_OPTIONS_HEIGHT = 310; // Increased height for better spacing
const DRAG_THRESHOLD = 150; // Distance to drag before closing

function SideDrawer({
  isVisible,
  onClose,
  onLogout,
}: SideDrawerProps) {
  const { t, i18n } = useTranslation();
  const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;
  const [renderContent, setRenderContent] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [showExportDrawer, setShowExportDrawer] = useState(false);
  const [showTokenOptionsDrawer, setShowTokenOptionsDrawer] = useState(false);
  const [isWebViewLoading, setIsWebViewLoading] = useState(true);

  // Bottom sheet animations
  const exportDrawerTranslateY = useRef(new Animated.Value(DRAWER_HEIGHT)).current;
  const exportBackdropOpacity = useRef(new Animated.Value(0)).current;
  const mainContentScale = useRef(new Animated.Value(1)).current;
  const dragY = useRef(new Animated.Value(0)).current;

  // Token options drawer animations
  const tokenOptionsTranslateY = useRef(new Animated.Value(TOKEN_OPTIONS_HEIGHT)).current;
  const tokenOptionsBackdropOpacity = useRef(new Animated.Value(0)).current;
  const tokenOptionsDragY = useRef(new Animated.Value(0)).current;

  const copyIconOpacity = useRef(new Animated.Value(1)).current;
  const checkIconOpacity = useRef(new Animated.Value(0)).current;
  const checkIconScale = useRef(new Animated.Value(0)).current;
  const copyIconScale = useRef(new Animated.Value(1)).current;
  const buttonBackgroundOpacity = useRef(new Animated.Value(0)).current;
  const navigation = useNavigation();
  const walletAddress = useAppSelector((state) => state.auth.address);
  const portfolioState = useAppSelector((state) => state.portfolio);
  const { totalPortfolioValue, birdeyeData } = portfolioState;

  // Use Birdeye total if available, otherwise fall back to computed value
  const displayTotalValue = birdeyeData.totalValueInUSD > 0 ? birdeyeData.totalValueInUSD : totalPortfolioValue;

  // Initialize animation values on component mount
  useEffect(() => {
    // Ensure initial values are set correctly
    slideAnim.setValue(-DRAWER_WIDTH);
    backdropAnim.setValue(0);
    scaleAnim.setValue(0.95);

    // Cleanup on unmount
    return () => {
      slideAnim.stopAnimation();
      backdropAnim.stopAnimation();
      scaleAnim.stopAnimation();
    };
  }, [slideAnim, backdropAnim, scaleAnim]);

  useEffect(() => {
    if (isVisible) {
      // Stop any ongoing animations first
      slideAnim.stopAnimation();
      backdropAnim.stopAnimation();
      scaleAnim.stopAnimation();

      // Reset animation values to initial state for consistent behavior
      slideAnim.setValue(-DRAWER_WIDTH);
      backdropAnim.setValue(0);
      scaleAnim.setValue(0.95);

      // Set render content first
      setRenderContent(true);

      // Use setTimeout to ensure the component is fully mounted before animating
      const animationTimer = setTimeout(() => {
        Animated.parallel([
          Animated.spring(slideAnim, {
            toValue: 0,
            tension: 80,  // Slightly reduced for smoother motion
            friction: 9,  // Increased for less bounce
            useNativeDriver: true,
          }),
          Animated.spring(scaleAnim, {
            toValue: 1,
            tension: 80,
            friction: 9,
            useNativeDriver: true,
          }),
          Animated.timing(backdropAnim, {
            toValue: 1,
            duration: 350,  // Slightly longer for smoother fade
            easing: Easing.out(Easing.cubic), // Smoother easing
            useNativeDriver: true,
          })
        ]).start();
      }, 16); // One frame delay for smooth startup

      // Cleanup function
      return () => {
        clearTimeout(animationTimer);
      };
    } else {
      // Stop any ongoing animations
      slideAnim.stopAnimation();
      backdropAnim.stopAnimation();
      scaleAnim.stopAnimation();

      // Animate drawer slide out with smooth spring
      const closeAnimation = Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: -DRAWER_WIDTH,
          tension: 100, // Slightly faster for close
          friction: 10, // More damping for smooth close
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 0.95,
          tension: 100,
          friction: 10,
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 280,
          easing: Easing.in(Easing.cubic), // Smoother easing for close
          useNativeDriver: true,
        })
      ]);

      closeAnimation.start((finished) => {
        if (finished) {
          // Small delay before hiding content to ensure smooth visual transition
          setTimeout(() => {
            setRenderContent(false);
          }, 50);
        }
      });
    }
  }, [isVisible, slideAnim, backdropAnim, scaleAnim]);

  const formatWalletAddress = (address: string | null) => {
    if (!address) return 'No address';
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
  };

  const handleOpenExportDrawer = () => {
    setShowExportDrawer(true);
    setIsWebViewLoading(true);

    // Reset animations to initial state
    exportDrawerTranslateY.setValue(DRAWER_HEIGHT);
    exportBackdropOpacity.setValue(0);
    mainContentScale.setValue(1);
    dragY.setValue(0);

    // Animate the bottom sheet sliding up with backdrop and main content scaling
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
      Animated.spring(mainContentScale, {
        toValue: 0.92,
        tension: 80,
        friction: 8,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleCloseExportDrawer = () => {
    // Animate the bottom sheet sliding down with backdrop and main content scaling back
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
      Animated.spring(mainContentScale, {
        toValue: 1,
        tension: 100,
        friction: 10,
        useNativeDriver: true,
      }),
    ]).start((finished) => {
      if (finished) {
        setShowExportDrawer(false);
        setIsWebViewLoading(true);
        dragY.setValue(0);
      }
    });
  };

  // Token options drawer functions
  const handleOpenTokenOptionsDrawer = () => {
    setShowTokenOptionsDrawer(true);

    // Reset animations to initial state
    tokenOptionsTranslateY.setValue(TOKEN_OPTIONS_HEIGHT);
    tokenOptionsBackdropOpacity.setValue(0);
    mainContentScale.setValue(1);
    tokenOptionsDragY.setValue(0);

    // Animate the bottom sheet sliding up with backdrop and main content scaling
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
      Animated.spring(mainContentScale, {
        toValue: 0.97,
        tension: 100,
        friction: 10,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleCloseTokenOptionsDrawer = () => {
    // Animate the bottom sheet sliding down with backdrop and main content scaling back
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
      Animated.spring(mainContentScale, {
        toValue: 1,
        tension: 100,
        friction: 10,
        useNativeDriver: true,
      }),
    ]).start((finished) => {
      if (finished) {
        setShowTokenOptionsDrawer(false);
        tokenOptionsDragY.setValue(0);
      }
    });
  };

  const onGestureEvent = Animated.event(
    [{ nativeEvent: { translationY: dragY } }],
    { useNativeDriver: true }
  );

  const onTokenOptionsGestureEvent = Animated.event(
    [{ nativeEvent: { translationY: tokenOptionsDragY } }],
    { useNativeDriver: true }
  );

  const onHandlerStateChange = (event: any) => {
    if (event.nativeEvent.oldState === State.ACTIVE) {
      const { translationY, velocityY } = event.nativeEvent;

      // If dragged down enough or has sufficient velocity, close the drawer
      if (translationY > DRAG_THRESHOLD || velocityY > 1000) {
        handleCloseExportDrawer();
      } else {
        // Snap back to original position
        Animated.spring(dragY, {
          toValue: 0,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }).start();
      }
    }
  };

  const onTokenOptionsHandlerStateChange = (event: any) => {
    if (event.nativeEvent.oldState === State.ACTIVE) {
      const { translationY, velocityY } = event.nativeEvent;

      // If dragged down enough or has sufficient velocity, close the drawer
      if (translationY > DRAG_THRESHOLD || velocityY > 1000) {
        handleCloseTokenOptionsDrawer();
      } else {
        // Snap back to original position
        Animated.spring(tokenOptionsDragY, {
          toValue: 0,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }).start();
      }
    }
  };

  const handleCopyAddress = async () => {
    if (walletAddress) {
      Clipboard.setString(walletAddress);
      setIsCopied(true);

      // Beautiful smooth transition animations
      Animated.sequence([
        // Phase 1: Simultaneous copy out and check in - no empty space
        Animated.parallel([
          // Copy icon exit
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
          // Background glow
          Animated.timing(buttonBackgroundOpacity, {
            toValue: 1,
            duration: 150,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          // Check icon entrance - starts almost immediately
          Animated.sequence([
            Animated.delay(80), // Very short delay for smooth overlap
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
            ]),
          ]),
        ]),
        // Phase 3: Hold success state
        Animated.delay(1200),
        // Phase 4: Beautiful transition back to copy icon
        Animated.parallel([
          Animated.spring(checkIconScale, {
            toValue: 0,
            tension: 200,
            friction: 10,
            useNativeDriver: true,
          }),
          Animated.timing(checkIconOpacity, {
            toValue: 0,
            duration: 250,
            easing: Easing.bezier(0.55, 0.06, 0.68, 0.19),
            useNativeDriver: true,
          }),
          Animated.timing(buttonBackgroundOpacity, {
            toValue: 0,
            duration: 300,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
        // Phase 5: Copy icon springs back in
        Animated.parallel([
          Animated.spring(copyIconScale, {
            toValue: 1,
            tension: 200,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.timing(copyIconOpacity, {
            toValue: 1,
            duration: 300,
            easing: Easing.bezier(0.34, 1.56, 0.64, 1),
            useNativeDriver: true,
          }),
        ]),
      ]).start(() => {
        setIsCopied(false);
      });
    }
  };

  const handleNavigateToExplorer = () => {
    if (walletAddress) {
      const url = `https://solscan.io/account/${walletAddress}`;
      Linking.openURL(url);
    }
    onClose();
  };

  const handlePrivacyPolicy = () => {
    Linking.openURL('https://www.thesendcoin.com/privacy');
    onClose();
  };

  const handleTermsOfUse = () => {
    Linking.openURL('https://www.thesendcoin.com/tnc');
    onClose();
  };

  const handleSocialLink = (url: string) => {
    Linking.openURL(url);
  };

  const handleReview = () => {
    const appStoreUrl = Platform.OS === 'ios'
      ? 'itms-apps://apps.apple.com'
      : 'market://';

    Linking.canOpenURL(appStoreUrl).then(supported => {
      if (supported) {
        Linking.openURL(appStoreUrl);
      } else {
        // Fallback to web URL if native app is not available
        const webUrl = Platform.OS === 'ios'
          ? 'https://apps.apple.com'
          : 'https://play.google.com/store';
        Linking.openURL(webUrl);
      }
    }).catch(() => {
      // Fallback to web URL on error
      const webUrl = Platform.OS === 'ios'
        ? 'https://apps.apple.com'
        : 'https://play.google.com/store';
      Linking.openURL(webUrl);
    });

    onClose();
  };

  const handleGetHelp = () => {
    const emailUrl = 'mailto:build@sendai.fun?subject=Pluto%20Wallet%20Support&body=Hi%2C%20I%20need%20help%20with...';

    Linking.canOpenURL(emailUrl).then(supported => {
      if (supported) {
        Linking.openURL(emailUrl);
      } else {
        Alert.alert(
          'Email Not Available',
          'Please email us at build@sendai.fun for support.',
          [
            {
              text: 'Copy Email',
              onPress: () => {
                Clipboard.setString('build@sendai.fun');
                Alert.alert('Copied', 'Email address copied to clipboard');
              }
            },
            { text: 'OK' }
          ]
        );
      }
    }).catch(() => {
      Alert.alert(
        'Email Not Available',
        'Please email us at build@sendai.fun for support.',
        [
          {
            text: 'Copy Email',
            onPress: () => {
              Clipboard.setString('build@sendai.fun');
              Alert.alert('Copied', 'Email address copied to clipboard');
            }
          },
          { text: 'OK' }
        ]
      );
    });

    onClose();
  };

  // Token options navigation handlers
  const handleLaunchViaPumpFun = () => {
    handleCloseTokenOptionsDrawer();
    onClose(); // Close main drawer
    // @ts-ignore - Navigation type is generic
    navigation.navigate('Pumpfun');
  };

  const handleViewMyTokens = () => {
    handleCloseTokenOptionsDrawer();
    onClose(); // Close main drawer
    // @ts-ignore - Navigation type is generic
    navigation.navigate('LaunchedTokens');
  };

  // Language toggle handler
  const handleLanguageToggle = async (value: boolean) => {
    const newLanguage = value ? 'zh' : 'en';
    await changeLanguage(newLanguage);
  };

  const handleSmoothClose = () => {
    // Trigger smooth close animation then call onClose
    Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: -DRAWER_WIDTH,
        tension: 100,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 0.95,
        tension: 100,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(backdropAnim, {
        toValue: 0,
        duration: 280,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      })
    ]).start(() => {
      onClose();
    });
  };

  if (!renderContent) {
    return null;
  }

  return (
    <Modal
      transparent
      visible={isVisible}
      onRequestClose={handleSmoothClose}
      animationType="none">
      <TouchableWithoutFeedback onPress={handleSmoothClose}>
        <Animated.View
          style={[
            styles.backdrop,
            {
              opacity: backdropAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 1],
              }),
            },
          ]}
        />
      </TouchableWithoutFeedback>

        <Animated.View
          style={[
            styles.drawerContainer,
            {
              transform: [
                {translateX: slideAnim},
                {scale: Animated.multiply(scaleAnim, mainContentScale)},
              ],
            },
          ]}>
          {/* Header Section */}
          <View style={styles.headerSection}>
            <View style={styles.walletCircle}>
              <Text style={styles.walletInitials}>W1</Text>
            </View>

          <Text style={styles.walletTitle}>{t('sideDrawer.walletTitle')}</Text>
          <Text style={styles.walletBalance}>
            ${displayTotalValue.toFixed(2)}
          </Text>

            <View style={styles.addressContainer}>
              <Text style={styles.walletAddress}>
                {formatWalletAddress(walletAddress)}
              </Text>
              <TouchableOpacity
                onPress={handleCopyAddress}
                style={styles.copyButton}
                activeOpacity={0.7}>
                <View style={styles.copyButtonContainer}>
                  <Animated.View
                    style={[
                      styles.copyButtonBackground,
                      {
                        opacity: buttonBackgroundOpacity,
                      },
                    ]}
                  />
                  <Animated.View
                    style={{
                      position: 'absolute',
                      opacity: copyIconOpacity,
                      transform: [{scale: copyIconScale}],
                    }}>
                    <Icons.copyIcon
                      width={16}
                      height={16}
                      color={COLORS.greyMid}
                    />
                  </Animated.View>
                  <Animated.View
                    style={{
                      position: 'absolute',
                      opacity: checkIconOpacity,
                      transform: [{scale: checkIconScale}],
                    }}>
                    <Icons.CheckIcon width={16} height={16} color="#22C55E" />
                  </Animated.View>
                </View>
              </TouchableOpacity>
            </View>
          </View>

        {/* Menu Items */}
        <View style={styles.menuSection}>
          <TouchableOpacity
            style={styles.menuItem}
            onPress={handleOpenExportDrawer}>
            <View style={styles.menuLeft}>
              <Icons.walletIcon width={20} height={20} color={COLORS.white} />
              <Text style={styles.menuText}>{t('sideDrawer.exportWallet')}</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={handleNavigateToExplorer}>
            <View style={styles.menuLeft}>
              <Icons.searchIcon width={20} height={20} color={COLORS.white} />
              <Text style={styles.menuText}>{t('sideDrawer.explorer')}</Text>
            </View>
          </TouchableOpacity>

          {/* Launch Token Button - Now opens token options drawer */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={handleOpenTokenOptionsDrawer}
            activeOpacity={0.7}>
            <View style={styles.menuLeft}>
              <Icons.RocketIcon width={20} height={20} color={COLORS.brandBlue} />
              <Text style={styles.launchTokenText}>{t('sideDrawer.launchToken')}</Text>
            </View>
          </TouchableOpacity>

          {/* Language Toggle */}
          <View style={styles.menuItem}>
            <View style={styles.menuLeft}>
              <Icons.WebsiteIcon width={20} height={20} color={COLORS.white} />
              <Text style={styles.menuText}>{t('sideDrawer.language')}</Text>
            </View>
            <View style={styles.languageToggleContainer}>
              <Text style={[styles.languageLabel, { opacity: i18n.language === 'en' ? 1 : 0.5 }]}>
                EN
              </Text>
              <Switch
                value={i18n.language === 'zh'}
                onValueChange={handleLanguageToggle}
                trackColor={{
                  false: COLORS.borderDarkColor,
                  true: COLORS.brandPrimary
                }}
                thumbColor={COLORS.white}
                ios_backgroundColor={COLORS.borderDarkColor}
                style={styles.languageSwitch}
              />
              <Text style={[styles.languageLabel, { opacity: i18n.language === 'zh' ? 1 : 0.5 }]}>
                中文
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={handlePrivacyPolicy}>
            <View style={styles.menuLeft}>
              <Icons.PrivacyIcon
                width={20}
                height={20}
                color={COLORS.white}
              />
              <Text style={styles.menuText}>{t('sideDrawer.privacyPolicy')}</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={handleTermsOfUse}>
            <View style={styles.menuLeft}>
              <Icons.TermsIcon width={20} height={20} color={COLORS.white} />
              <Text style={styles.menuText}>{t('sideDrawer.termsOfUse')}</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Logout Section - positioned at bottom of middle section */}
        <View style={styles.logoutSection}>
          <TouchableOpacity
            style={styles.logoutMenuItem}
            onPress={() => {
              onClose();
              onLogout();
            }}
            activeOpacity={0.7}>
            <View style={styles.menuLeft}>
              <Icons.LogoutIcon width={20} height={20} color="#EF4444" />
              <Text style={styles.logoutMenuText}>{t('sideDrawer.logout')}</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Bottom Section */}
        <View style={styles.bottomSection}>
          <View style={styles.bottomActions}>
            <TouchableOpacity
              style={[styles.bottomButton, styles.reviewButton]}
              onPress={handleReview}
              activeOpacity={0.7}>
              <View style={styles.buttonContent}>
                <View style={styles.starIcon}>
                  <Text style={styles.starText}>★</Text>
                </View>
                <Text
                  style={[styles.bottomButtonText, styles.reviewButtonText]}>
                  {t('sideDrawer.rateUs')}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.bottomButton, styles.helpButton]}
              onPress={handleGetHelp}
              activeOpacity={0.7}>
              <View style={styles.buttonContent}>
                <Icons.ChatIcon
                  width={20}
                  height={20}
                  color={COLORS.brandPrimary}
                />
                <Text
                  style={[styles.bottomButtonText, styles.helpButtonText]}>
                  {t('sideDrawer.getHelp')}
                </Text>
              </View>
            </TouchableOpacity>
          </View>

            {/* Social Links */}
            <View style={styles.socialLinks}>
              <TouchableOpacity
                style={styles.socialButton}
                onPress={() => handleSocialLink('https://x.com/solanaappkit')}>
                <Icons.TwitterIcon
                  width={20}
                  height={20}
                  color={COLORS.brandPrimary}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.socialButton}
                onPress={() =>
                  handleSocialLink('https://t.me/+Y7PELDpOY2IxNjll')
                }>
                <Icons.TelegramIcon
                  width={20}
                  height={20}
                  color={COLORS.brandPrimary}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.socialButton}
                onPress={() => handleSocialLink('https://plutomobile.app/')}>
                <Icons.WebsiteIcon
                  width={20}
                  height={20}
                  color={COLORS.brandPrimary}
                />
              </TouchableOpacity>
            </View>
          </View>
        </Animated.View>

        {/* Export Wallet Bottom Sheet Drawer */}
        {showExportDrawer && (
          <Modal
            transparent
            visible={showExportDrawer}
            onRequestClose={handleCloseExportDrawer}
            animationType="none">
            {/* Backdrop */}
            <TouchableWithoutFeedback onPress={handleCloseExportDrawer}>
              <Animated.View
                style={[
                  styles.exportBackdrop,
                  {
                    opacity: exportBackdropOpacity,
                  },
                ]}
              />
            </TouchableWithoutFeedback>

            {/* Bottom Sheet Container */}
            <PanGestureHandler
              onGestureEvent={onGestureEvent}
              onHandlerStateChange={onHandlerStateChange}>
              <Animated.View
                style={[
                  styles.exportBottomSheet,
                  {
                    transform: [
                      {translateY: exportDrawerTranslateY},
                      {translateY: dragY},
                    ],
                  },
                ]}>
                {/* Drag Handle */}
                <View style={styles.dragHandle} />

                {/* WebView Container */}
                <View style={styles.webViewContainer}>
                  {isWebViewLoading && (
                    <View style={styles.loadingContainer}>
                      <ActivityIndicator
                        size="large"
                        color={COLORS.brandPrimary}
                      />
                      <Text style={styles.loadingText}>Loading...</Text>
                    </View>
                )}

                  <WebView
                    source={{
                      uri: 'https://privy-export.netlify.app/',
                    }}
                    userAgent="Mozilla/5.0 (Mobile; rv:1.0) Gecko/1.0 Firefox/1.0"
                    style={styles.webView}
                    onLoadStart={() => setIsWebViewLoading(true)}
                    onLoadEnd={() => setIsWebViewLoading(false)}
                    onError={syntheticEvent => {
                      const {nativeEvent} = syntheticEvent;
                      console.warn('WebView error: ', nativeEvent);
                      setIsWebViewLoading(false);
                    }}
                    startInLoadingState={true}
                    javaScriptEnabled={true}
                    domStorageEnabled={true}
                    allowsInlineMediaPlayback={true}
                    mediaPlaybackRequiresUserAction={false}
                    scalesPageToFit={false}
                    userScalable={false}
                    initialScale={1.0}
                    showsHorizontalScrollIndicator={false}
                    showsVerticalScrollIndicator={false}
                    injectedJavaScript={`
                      // Set dark color scheme for keyboard
                      const style = document.createElement('style');
                      style.innerHTML = \`
                        * {
                          color-scheme: dark;
                        }
                        html {
                          color-scheme: dark;
                        }
                        input, textarea, select {
                          color-scheme: dark;
                        }
                      \`;
                      document.head.appendChild(style);
                      
                      // Also add meta tag for color scheme
                      const meta = document.createElement('meta');
                      meta.name = 'color-scheme';
                      meta.content = 'dark';
                      document.head.appendChild(meta);
                      
                      true; // Required for injectedJavaScript
                    `}
                  />
                </View>
              </Animated.View>
            </PanGestureHandler>
          </Modal>
        )}

        {/* Token Options Bottom Sheet Drawer */}
        {showTokenOptionsDrawer && (
          <Modal
            transparent
            visible={showTokenOptionsDrawer}
            onRequestClose={handleCloseTokenOptionsDrawer}
            animationType="none">
            {/* Backdrop */}
            <TouchableWithoutFeedback onPress={handleCloseTokenOptionsDrawer}>
              <Animated.View
                style={[
                  styles.exportBackdrop,
                  {
                    opacity: tokenOptionsBackdropOpacity,
                  },
                ]}
              />
            </TouchableWithoutFeedback>

            {/* Bottom Sheet Container */}
            <PanGestureHandler
              onGestureEvent={onTokenOptionsGestureEvent}
              onHandlerStateChange={onTokenOptionsHandlerStateChange}>
              <Animated.View
                style={[
                  styles.tokenOptionsBottomSheet,
                  {
                    transform: [
                      {translateY: tokenOptionsTranslateY},
                      {translateY: tokenOptionsDragY},
                    ],
                  },
                ]}>
                {/* Drag Handle */}
                <View style={styles.dragHandle} />

              {/* Content */}
              <View style={styles.tokenOptionsContent}>
                <Text style={styles.tokenOptionsTitle}>{t('sideDrawer.tokenOptions.title')}</Text>
                <Text style={styles.tokenOptionsSubtitle}>
                  {t('sideDrawer.tokenOptions.subtitle')}
                </Text>

                {/* Launch via PumpFun Option */}
                <TouchableOpacity
                  style={styles.tokenOption}
                  onPress={handleLaunchViaPumpFun}
                  activeOpacity={0.6}>
                  <View style={styles.tokenOptionLeft}>
                    <View style={styles.tokenOptionIcon}>
                      <Icons.RocketIcon width={22} height={22} color={COLORS.brandBlue} />
                    </View>
                    <View style={styles.tokenOptionInfo}>
                      <Text style={styles.tokenOptionTitle}>{t('sideDrawer.tokenOptions.launchViaPumpFun.title')}</Text>
                      <Text style={styles.tokenOptionDescription}>
                        {t('sideDrawer.tokenOptions.launchViaPumpFun.description')}
                      </Text>
                    </View>
                  </View>
                  {/* <Icons.Arrow width={14} height={14} color={COLORS.greyMid} /> */}
                </TouchableOpacity>

                {/* My Launched Tokens Option */}
                <TouchableOpacity
                  style={styles.tokenOption}
                  onPress={handleViewMyTokens}
                  activeOpacity={0.6}>
                  <View style={styles.tokenOptionLeft}>
                    <View style={styles.tokenOptionIcon}>
                      <Icons.walletIcon width={22} height={22} color={COLORS.brandBlue} />
                    </View>
                    <View style={styles.tokenOptionInfo}>
                      <Text style={styles.tokenOptionTitle}>{t('sideDrawer.tokenOptions.myLaunchedTokens.title')}</Text>
                      <Text style={styles.tokenOptionDescription}>
                        {t('sideDrawer.tokenOptions.myLaunchedTokens.description')}
                      </Text>
                    </View>
                  </View>
                  {/* <Icons.Arrow width={14} height={14} color={COLORS.greyMid} /> */}
                </TouchableOpacity>
              </View>
            </Animated.View>
          </PanGestureHandler>
        </Modal>
      )}
    </Modal>
  );
}

export default SideDrawer;