import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useNavigation } from '@react-navigation/native';
import { styles as homeStyles } from '@/screens/Home/HomeScreen.styles';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useWalletCustomizationRedux } from '@/shared/hooks';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import { useLaunchedTokens } from '@/shared/hooks';
import SideDrawer from './SideDrawer';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import { Z_INDEX_LAYERS, getElevationFromZIndex } from '@/shared/config/zIndexLayers';

// Emoji images from sendEmojis folder
const SEND_EMOJI_IMAGES = [
  require('@/assets/images/sendEmojis/Frame 1707480516.png'),
  require('@/assets/images/sendEmojis/Frame 1707480517.png'),
  require('@/assets/images/sendEmojis/Frame 1707480518.png'),
  require('@/assets/images/sendEmojis/Frame 1707480519.png'),
  require('@/assets/images/sendEmojis/Frame 1707480520.png'),
  require('@/assets/images/sendEmojis/Frame 1707480521.png'),
  require('@/assets/images/sendEmojis/Frame 1707480522.png'),
  require('@/assets/images/sendEmojis/Frame 1707480523.png'),
  require('@/assets/images/sendEmojis/Frame 1707480524.png'),
  require('@/assets/images/sendEmojis/Frame 1707480525.png'),
  require('@/assets/images/sendEmojis/Frame 1707480526.png'),
  require('@/assets/images/sendEmojis/Frame 1707480527.png'),
  require('@/assets/images/sendEmojis/Frame 1707480528.png'),
  require('@/assets/images/sendEmojis/Frame 1707480531.png'),
  require('@/assets/images/sendEmojis/Frame 1707480532.png'),
];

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
  const insets = useSafeAreaInsets();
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
    const { walletEmoji } = walletCustomization;
    
    // If it's an image emoji (starts with 'emoji_'), return the image
    if (walletEmoji && walletEmoji.startsWith('emoji_')) {
      const emojiIndex = parseInt(walletEmoji.replace('emoji_', ''), 10);
      return { type: 'image', index: emojiIndex };
    }
    
    // Otherwise return the emoji text
    return { type: 'emoji', emoji: walletEmoji || '😀' };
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
        <TouchableOpacity style={styles.walletButton} onPress={handleWalletCirclePress} activeOpacity={0.7}>
          <View style={styles.walletIcon}>
            <View style={styles.walletBorder} />
            <View style={styles.walletSharpShine} />
            <BlurView intensity={10} style={styles.walletBlurView} />
            <View style={styles.walletShineContainer}>
              <LinearGradient
                colors={['rgba(255, 255, 255, 0.4)', 'rgba(255, 255, 255, 0.2)', 'rgba(255, 255, 255, 0.05)', 'transparent']}
                locations={[0, 0.3, 0.6, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0.7, y: 0.7 }}
                style={styles.walletShineGradient}
              />
            </View>
            {(() => {
              const displayContent = getWalletDisplay();
              if (displayContent.type === 'image') {
                return (
                  <Image 
                    source={SEND_EMOJI_IMAGES[displayContent.index]} 
                    style={styles.walletEmojiImage}
                  />
                );
              } else {
                return <Text style={styles.walletEmoji}>{displayContent.emoji}</Text>;
              }
            })()}
          </View>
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
            <TouchableOpacity onPress={handleQrScannerPress} style={styles.qrScannerButton} activeOpacity={0.7}>
              <View style={styles.qrScannerIcon}>
                <View style={styles.qrScannerBorder} />
                <View style={styles.qrScannerSharpShine} />
                <BlurView intensity={10} style={styles.qrScannerBlurView} />
                <View style={styles.qrScannerShineContainer}>
                  <LinearGradient
                    colors={['rgba(255, 255, 255, 0.4)', 'rgba(255, 255, 255, 0.2)', 'rgba(255, 255, 255, 0.05)', 'transparent']}
                    locations={[0, 0.3, 0.6, 1]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 0.7, y: 0.7 }}
                    style={styles.qrScannerShineGradient}
                  />
                </View>
                <Icons.QRScannerIcon width={26} height={26} color={COLORS.white} />
              </View>
            </TouchableOpacity>
          )}
        </View>
      );
    }

    return <View style={styles.rightPlaceholder} />;
  };

  return (
    <>
      <View style={[styles.container, { top: insets.top - 10 }, style]}>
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
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: Z_INDEX_LAYERS.HEADER_CONTENT,
    elevation: getElevationFromZIndex(Z_INDEX_LAYERS.HEADER_CONTENT),
  },
  leftContainer: {
    width: 50,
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
    width: 50,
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
  walletButton: {
    width: 50,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  walletIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  walletBorder: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.5)',
    borderBottomColor: 'transparent',
    borderRightColor: 'transparent',
    transform: [{rotate: '45deg'}],
  },
  walletSharpShine: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 0.8,
    borderColor: 'rgba(255, 255, 255, 0.9)',
    borderBottomColor: 'transparent',
    borderRightColor: 'transparent',
    transform: [{rotate: '45deg'}],
    shadowColor: '#FFFFFF',
    shadowOffset: {width: 0, height: 0},
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 5,
  },
  walletBlurView: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
  },
  walletShineContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
  },
  walletShineGradient: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
  },
  // QR Scanner styles - exact copy of wallet button styles
  qrScannerButton: {
    width: 50,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  qrScannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  qrScannerBorder: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.5)',
    borderBottomColor: 'transparent',
    borderRightColor: 'transparent',
    transform: [{rotate: '45deg'}],
  },
  qrScannerSharpShine: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 0.8,
    borderColor: 'rgba(255, 255, 255, 0.9)',
    borderBottomColor: 'transparent',
    borderRightColor: 'transparent',
    transform: [{rotate: '45deg'}],
    shadowColor: '#FFFFFF',
    shadowOffset: {width: 0, height: 0},
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 5,
  },
  qrScannerBlurView: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
  },
  qrScannerShineContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
  },
  qrScannerShineGradient: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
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
  walletEmojiImage: {
    width: 35,
    height: 35,
    resizeMode: 'contain',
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