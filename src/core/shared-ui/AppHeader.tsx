import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useWalletCustomizationRedux } from '@/shared/hooks';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import { useLaunchedTokens } from '@/shared/hooks';
import SideDrawer from './SideDrawer';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import { Z_INDEX_LAYERS, getElevationFromZIndex } from '@/shared/config/zIndexLayers';

interface AppHeaderProps {
  /**
   * Title to display in the center of the header
   */
  title?: string;

  /**
   * Whether to show a back button on the left
   * @default true
   */
  showBackButton?: boolean;

  /**
   * Whether to show the wallet address circle on the left
   * @default false
   */
  showWalletCircle?: boolean;

  /**
   * Whether to show a bottom border gradient
   * @default true
   */
  showBottomGradient?: boolean;

  /**
   * Whether to show default right icons (wallet)
   * @default true
   */
  showDefaultRightIcons?: boolean;

  /**
   * Whether to show the QR scanner button
   * @default true
   */
  showQrScanner?: boolean;

  /**
   * Whether to show the browser button
   * @default true
   */
  showBrowser?: boolean;

  /**
   * Whether to show the referral button
   * @default true
   */
  showReferral?: boolean;

  /**
   * Custom component to render on the left side
   * (replaces back button/wallet circle if provided)
   */
  leftComponent?: React.ReactNode;

  /**
   * Custom component to render on the right side
   * (replaces default icons if provided)
   */
  rightComponent?: React.ReactNode;

  /**
   * Custom function to handle back button press
   * (if not provided, will use navigation.goBack)
   */
  onBackPress?: () => void;

  /**
   * Custom function to handle wallet circle press
   * (if not provided, will open settings drawer)
   */
  onWalletCirclePress?: () => void;

  /**
   * Custom function to handle wallet icon press
   */
  onWalletPress?: () => void;

  /**
   * Custom function to handle QR scanner press
   */
  onQrScannerPress?: () => void;

  /**
   * Custom function to handle browser icon press
   */
  onBrowserPress?: () => void;

  /**
   * Custom function to handle referral button press
   */
  onReferralPress?: () => void;

  /**
   * Additional styles for the header container
   */
  style?: object;

  /**
   * Custom gradient colors for the bottom border
   * @default ['transparent', COLORS.lightBackground]
   */
  gradientColors?: readonly [string, string, ...string[]];
}

/**
 * A reusable header component for app screens with consistent styling
 */
const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  showBackButton = true,
  showWalletCircle = false,
  showBottomGradient = true,
  showDefaultRightIcons = true,
  showQrScanner = false,
  showBrowser = true,
  showReferral = true,
  leftComponent,
  rightComponent,
  onBackPress,
  onWalletCirclePress,
  onWalletPress,
  onQrScannerPress,
  onBrowserPress,
  onReferralPress,
  style,
  gradientColors = ['transparent', COLORS.lightBackground] as readonly [string, string],
}) => {
  const navigation = useNavigation();
  const walletAddress = useAppSelector((state) => state.auth.address);
  const { logout } = useAuth();
  const { walletCustomization, isReady } = useWalletCustomizationRedux(walletAddress);
  const { fetchUserTokens } = useLaunchedTokens();

  // State for settings drawer with improved management
  const [isSettingsDrawerVisible, setIsSettingsDrawerVisible] = useState(false);

  // Default back button handler
  const handleBackPress = () => {
    if (onBackPress) {
      onBackPress();
    } else if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  // Handle wallet circle press with debouncing
  const handleWalletCirclePress = () => {
    if (onWalletCirclePress) {
      onWalletCirclePress();
    } else {
      // Default behavior: open settings drawer and fetch launched tokens
      // Use setTimeout to ensure smooth state transitions
      setTimeout(() => {
        setIsSettingsDrawerVisible(true);
        // Fetch launched tokens when drawer opens for conditional navigation
        if (walletAddress) {
          fetchUserTokens().catch(console.warn);
        }
      }, 50);
    }
  };

  // Handle drawer close with proper cleanup
  const handleDrawerClose = () => {
    setIsSettingsDrawerVisible(false);
  };

  // Handle wallet icon press
  const handleWalletPress = () => {
    if (onWalletPress) {
      onWalletPress();
    } else {
      // @ts-ignore - Navigation type is generic
      navigation.navigate('WalletScreen');
    }
  };

  // Handle QR scanner press
  const handleQrScannerPress = () => {
    if (onQrScannerPress) {
      onQrScannerPress();
    } else {
      // @ts-ignore - Navigation type is generic
      navigation.navigate('QrScannerScreen');
    }
  };

  // Handle browser press
  const handleBrowserPress = () => {
    if (onBrowserPress) {
      onBrowserPress();
    } else {
      // Navigate to integrated BrowserScreen for seamless experience
      // @ts-ignore - Navigation type is generic
      navigation.navigate('BrowserScreen', {
        uri: 'https://www.thesendcoin.com'
      });
    }
  };

  // Handle referral press
  const handleReferralPress = () => {
    if (onReferralPress) {
      onReferralPress();
    } else {
      // @ts-ignore - Navigation type is generic
      navigation.navigate('ReferralScreen');
    }
  };

  // Handle logout
  const handleLogout = () => {
    logout();
  };

  // Get wallet display content
  const getWalletDisplay = () => {
    return walletCustomization.walletEmoji;
  };

  // Check if we have custom components to determine container styling
  const hasCustomLeftComponent = !!leftComponent;
  const hasCustomRightComponent = !!rightComponent;

  // Render left component based on props
  const renderLeftComponent = () => {
    if (leftComponent) {
      return leftComponent;
    }

    if (showWalletCircle && walletAddress && isReady) {
      return (
        <TouchableOpacity onPress={handleWalletCirclePress} style={styles.walletCircle} activeOpacity={0.7}>
          {/* Inner subtle dark layer */}
          <View style={styles.walletCircleInner} />

          {/* Bottom gradient: transparent to rgba(148,148,148,0.4) */}
          <LinearGradient
            colors={["rgba(102,102,102,0)", "rgba(148,148,148,0.4)"]}
            start={{ x: 0.5, y: 0.0 }}
            end={{ x: 0.5, y: 1.0 }}
            style={styles.walletBgGradientBottom}
          />

          {/* Top feather gradient: rgba(102,102,102,0.2) to transparent */}
          <LinearGradient
            colors={["rgba(102,102,102,0.2)", "rgba(102,102,102,0)"]}
            locations={[0, 0.3269]}
            start={{ x: 0.5, y: 0.0 }}
            end={{ x: 0.5, y: 1.0 }}
            style={styles.walletBgGradientTop}
          />

          {/* Diagonal shine border */}
          <LinearGradient
            colors={["rgba(255,255,255,0.35)", "rgba(255,255,255,0)"]}
            start={{ x: 0.0, y: 0.0 }}
            end={{ x: 0.9, y: 0.6 }}
            style={styles.walletShineDiagonal}
          />

          <Text style={styles.walletEmoji}>{getWalletDisplay()}</Text>
        </TouchableOpacity>
      );
    }

    if (showBackButton) {
      return (
        <TouchableOpacity onPress={handleBackPress} style={styles.leftButton}>
          <Icons.ArrowLeft width={18} height={18} color={COLORS.white} />
        </TouchableOpacity>
      );
    }

    return <View style={styles.leftPlaceholder} />;
  };

  // Render right component based on props
  const renderRightComponent = () => {
    if (rightComponent) {
      return rightComponent;
    }

    if (showDefaultRightIcons || showQrScanner || showBrowser || showReferral) {
      return (
        <View style={styles.rightContainer}>
          {/* {showReferral && (
            <TouchableOpacity onPress={handleReferralPress} style={styles.iconButton}>
              <Icons.AddFundsIcon width={28} height={28} color={COLORS.white} />
            </TouchableOpacity>
          )} */}
          {/* {showBrowser && (
            <TouchableOpacity onPress={handleBrowserPress} style={styles.iconButton}>
              <Icons.WebsiteIcon width={28} height={28} color={COLORS.white} />
            </TouchableOpacity>
          )} */}
          {showQrScanner && (
            <TouchableOpacity onPress={handleQrScannerPress} style={styles.iconButtonBackground}>
              <Icons.QRScannerIcon width={26} height={26} color={COLORS.white} />
            </TouchableOpacity>
          )}
        </View>
      );
    }

    return <View style={styles.rightPlaceholder} />;
  };

  return (
    <>
      <View style={[styles.container, style]}>
        {/* Left: Back button, wallet circle, or custom component */}
        <View style={[
          hasCustomLeftComponent ? styles.leftContainerFlexible : styles.leftContainer
        ]}>
          {renderLeftComponent()}
        </View>
        
        {/* Center: Title */}
        <View style={[
          styles.centerContainer,
          (hasCustomLeftComponent || hasCustomRightComponent) && styles.centerContainerCompact
        ]}>
          {title && <Text style={styles.title}>{title}</Text>}
        </View>
        
        {/* Right: Browser, QR scanner or custom component */}
        <View style={[
          hasCustomRightComponent ? styles.rightContainerFlexible : styles.rightContainerWrapper
        ]}>
          {renderRightComponent()}
        </View>
      </View>

      {/* Side Drawer */}
      <SideDrawer
        isVisible={isSettingsDrawerVisible}
        onClose={handleDrawerClose}
        onLogout={handleLogout}
      />
    </>
  );
};

// Styles for the header component
const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'transparent',
    paddingTop: Platform.OS === 'android' ? 12 : 12,
    position: 'absolute',
    top: Platform.OS === 'android' ? 40 : 50,
    left: 0,
    right: 0,
    zIndex: Z_INDEX_LAYERS.HEADER_CONTENT,
    elevation: getElevationFromZIndex(Z_INDEX_LAYERS.HEADER_CONTENT),
  },
  leftContainer: {
    width: 40,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  leftContainerFlexible: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'flex-start',
    maxWidth: '40%', // Prevent taking too much space
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContainerCompact: {
    flex: 0,
    minWidth: 60, // Minimum space for title when custom components are present
  },
  rightContainerWrapper: {
    width: 40,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  rightContainerFlexible: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'flex-end',
    maxWidth: '40%', // Prevent taking too much space
  },
  leftPlaceholder: {
    width: 40,
  },
  rightPlaceholder: {
    width: 40,
  },
  leftButton: {
    width: 30,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
  },
  walletCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(20,20,20,1)',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  walletCircleInner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
    backgroundColor: 'rgba(29,29,29,0.2)',
    overflow: 'hidden',
  },
  walletBgGradientBottom: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 20,
    pointerEvents: 'none',
  },
  walletBgGradientTop: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 20,
    pointerEvents: 'none',
  },
  walletShineDiagonal: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 20,
    pointerEvents: 'none',
  },
  iconButtonBackground: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)', // Glass effect with white transparency
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5, // For Android shadow
  },
  walletEmoji: {
    fontSize: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.white,
    fontFamily: TYPOGRAPHY.fontFamily,
    textAlign: 'center',
  },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    marginLeft: 16,
  },
  bottomGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 50,
    zIndex: -2,
  },
});

export default AppHeader; 