import React, { useCallback, useState, useEffect, useRef } from 'react';
import { SafeAreaView, View, ImageBackground, Text, TouchableOpacity, ScrollView, RefreshControl, Animated, Alert, Pressable, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import LottieView from 'lottie-react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '@/core/shared-ui';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import TransferBalanceButton from '@/core/profile/components/transfer-balance-button/transferBalanceButton';
import QRCodeModal from '@/components/QRCodeModal';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { styles } from './HomeScreen.styles';
import { ManageTokensDrawer } from './ManageTokensDrawer';
import TokenDetailsSheet from '@/core/shared-ui/TrendingTokenDetails/TokenDetailsSheet';
import SelectPortfolioTokenModal from '@/modules/swap/components/SelectPortfolioTokenModal';
import { useFundSolanaWallet } from '@privy-io/expo';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';
import { fetchAllPortfolioData, toggleAndSaveTokenVisibility } from '@/shared/state/portfolio/reducer';
import dogWakingAnimation from '@/assets/animation/dog-waking.json';
import { SwipeableTokenItem } from './SwipeableTokenItem';

const PlutoImage2 = require('@/assets/images/pluto-bag.png');
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Shooting star interface
interface ShootingStar {
  id: number;
  x: Animated.Value;
  y: Animated.Value;
  opacity: Animated.Value;
  rotation: number;
  segments: Array<{
    x: Animated.Value;
    y: Animated.Value;
    opacity: Animated.Value;
  }>;
}

type HomeScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'HomeScreen'>;

export default function HomeScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigation = useNavigation<HomeScreenNavigationProp>();
  const walletAddress = useAppSelector((state) => state.auth.address);
  const username = useAppSelector((state) => state.auth.username);

  // State for manage tokens drawer
  const [isManageTokensVisible, setIsManageTokensVisible] = useState(false);

  // State for Send and Receive modals
  const [isSendModalVisible, setIsSendModalVisible] = useState(false);
  const [isReceiveModalVisible, setIsReceiveModalVisible] = useState(false);

  // New state for the token selection flow
  const [isTokenSelectionVisible, setIsTokenSelectionVisible] = useState(false);
  const [preselectedToken, setPreselectedToken] = useState<any>(null);

  // Ref to track pending operations and prevent race conditions
  const pendingOperationRef = useRef<NodeJS.Timeout | null>(null);

  // State for token details sheet
  const [selectedToken, setSelectedToken] = useState<any>(null);
  const [isTokenDetailsVisible, setIsTokenDetailsVisible] = useState(false);

  // State for settings drawer
  const [isSettingsDrawerVisible, setIsSettingsDrawerVisible] = useState(false);

  // Shooting stars state
  const [shootingStars, setShootingStars] = useState<ShootingStar[]>([]);
  const shootingStarIdRef = useRef(0);

  // Animation values for smooth transition
  const dogAnimationOpacity = useRef(new Animated.Value(1)).current;
  const netWorthOpacity = useRef(new Animated.Value(0)).current;
  const netWorthScale = useRef(new Animated.Value(0.8)).current;

  // Star animation values for realistic star blinking
  const star2Opacity = useRef(new Animated.Value(0.4)).current;
  const star2Glow = useRef(new Animated.Value(0.6)).current;
  const star3Opacity = useRef(new Animated.Value(0.4)).current;
  const star3Glow = useRef(new Animated.Value(0.6)).current;
  const star4Opacity = useRef(new Animated.Value(0.4)).current;
  const star4Glow = useRef(new Animated.Value(0.6)).current;
  const star5Opacity = useRef(new Animated.Value(0.4)).current;
  const star5Glow = useRef(new Animated.Value(0.6)).current;
  const star6Opacity = useRef(new Animated.Value(0.4)).current;
  const star6Glow = useRef(new Animated.Value(0.6)).current;
  const star7Opacity = useRef(new Animated.Value(0.4)).current;
  const star7Glow = useRef(new Animated.Value(0.6)).current;
  const star8Opacity = useRef(new Animated.Value(0.4)).current;
  const star8Glow = useRef(new Animated.Value(0.6)).current;
  const star9Opacity = useRef(new Animated.Value(0.4)).current;
  const star9Glow = useRef(new Animated.Value(0.6)).current;
  const star10Opacity = useRef(new Animated.Value(0.4)).current;
  const star10Glow = useRef(new Animated.Value(0.6)).current;
  const star11Opacity = useRef(new Animated.Value(0.4)).current;
  const star11Glow = useRef(new Animated.Value(0.6)).current;
  const star12Opacity = useRef(new Animated.Value(0.4)).current;
  const star12Glow = useRef(new Animated.Value(0.6)).current;
  const star13Opacity = useRef(new Animated.Value(0.4)).current;
  const star13Glow = useRef(new Animated.Value(0.6)).current;
  const star14Opacity = useRef(new Animated.Value(0.4)).current;
  const star14Glow = useRef(new Animated.Value(0.6)).current;
  const star15Opacity = useRef(new Animated.Value(0.4)).current;
  const star15Glow = useRef(new Animated.Value(0.6)).current;

  // Use the auth hook to get the logout function
  const { logout } = useAuth();

  // Privy Solana funding hook
  const { fundWallet } = useFundSolanaWallet();

  // Get portfolio data from Redux state with memoized selectors
  const portfolioState = useAppSelector((state) => state.portfolio);
  const {
    heliusData,
    birdeyeData,
    hiddenTokens,
    heliusLoading,
    birdeyeLoading,
    heliusError,
    birdeyeError,
    totalPortfolioValue,
    solBalance,
    solPrice,
    isInitialized
  } = portfolioState;

  // Memoized portfolio values to prevent unnecessary re-renders
  const stablePortfolioData = React.useMemo(() => ({
    totalValue: birdeyeData.totalValueInUSD > 0 ? birdeyeData.totalValueInUSD : totalPortfolioValue,
    solBalance,
    solPrice,
    tokens: birdeyeData.tokens || []
  }), [birdeyeData.totalValueInUSD, birdeyeData.tokens, totalPortfolioValue, solBalance, solPrice]);

  // Get tokens from Helius data
  const tokens = heliusData.items?.filter((item: any) => item.assetType === 'token') || [];

  // Filter visible tokens based on hiddenTokens - memoize to prevent re-renders with stable keys
  const visibleBirdeyeTokens = React.useMemo(() => {
    const tokens = stablePortfolioData.tokens?.filter(
      (token: any) => token && typeof token === 'object' && !hiddenTokens.includes(token.address)
    ) || [];

    // Add stable keys to prevent re-renders
    return tokens.map((token: any, index: number) => ({
      ...token,
      _stableKey: `${token.address}_${index}`,
      _stablePrice: token.priceInUSD,
      _stableBalance: token.balance
    }));
  }, [stablePortfolioData.tokens, hiddenTokens]);

  // Stable reference for portfolio tokens count to prevent unnecessary effects
  const portfolioTokensCount = stablePortfolioData.tokens?.length || 0;

  // Animation values for smooth entrance of holdings section
  const holdingsSectionOpacity = useRef(new Animated.Value(0)).current;
  const holdingsSectionTranslateY = useRef(new Animated.Value(30)).current;

  // Loading state - show loading if either API is loading and we don't have initialized data
  const loading = (heliusLoading || birdeyeLoading) && !isInitialized;

  // Error state - show error only if both APIs failed
  const error = heliusError && birdeyeError;

  // Calculate SOL value
  const solValue = solBalance * solPrice;

  // Use memoized stable portfolio data
  const displayTotalValue = stablePortfolioData.totalValue;

  // Get the first token (usually SOL) for main balance display
  const mainToken = tokens.find((token: any) => token.symbol === 'SOL') || tokens[0];
  const mainTokenBalance = mainToken?.token_info ?
    parseFloat((parseInt(mainToken.token_info.balance) / Math.pow(10, mainToken.token_info.decimals)).toFixed(6)) : solBalance;
  const mainTokenValue = mainToken?.token_info?.price_info?.total_price || solValue;

  // Animation value for 3D transform effect
  const screenAnimation = useRef(new Animated.Value(0)).current;

  // Animate screen when drawer opens/closes
  useEffect(() => {
    const shouldAnimate = isManageTokensVisible || isTokenDetailsVisible || isSendModalVisible || isReceiveModalVisible;
    Animated.spring(screenAnimation, {
      toValue: shouldAnimate ? 1 : 0,
      useNativeDriver: true,
      tension: 50,
      friction: 8,
    }).start();
  }, [isManageTokensVisible, isTokenDetailsVisible, isSendModalVisible, isReceiveModalVisible, screenAnimation]);

  // Transform styles for 3D effect
  const screenTransformStyle = {
    transform: [
      {
        scale: screenAnimation.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 0.95],
        }),
      },
      {
        translateY: screenAnimation.interpolate({
          inputRange: [0, 1],
          outputRange: [0, -20],
        }),
      },
    ],
    borderRadius: screenAnimation.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 16],
    }),
  };

  // Pull to refresh handler
  const onRefresh = useCallback(() => {
    if (walletAddress) {
      dispatch(fetchAllPortfolioData(walletAddress));
    }
  }, [dispatch, walletAddress]);

  // Auto-fetch portfolio data on component mount and wallet change - memoized dispatch
  const fetchPortfolioData = React.useCallback(() => {
    if (walletAddress && !isInitialized) {
      console.log('🚀 Auto-fetching portfolio data for wallet:', walletAddress);
      dispatch(fetchAllPortfolioData(walletAddress));
    }
  }, [dispatch, walletAddress, isInitialized]);

  useEffect(() => {
    fetchPortfolioData();
  }, [fetchPortfolioData]);

  // Smooth transition animation when loading state changes
  useEffect(() => {
    if (loading) {
      // Show dog animation, hide net worth and holdings
      Animated.parallel([
        Animated.timing(dogAnimationOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(netWorthOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(netWorthScale, {
          toValue: 0.8,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(holdingsSectionOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      // Hide dog animation, show net worth with smooth entrance
      Animated.sequence([
        Animated.timing(dogAnimationOpacity, {
          toValue: 0,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.delay(100),
        Animated.parallel([
          Animated.timing(netWorthOpacity, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.spring(netWorthScale, {
            toValue: 1,
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    }
  }, [loading, dogAnimationOpacity, netWorthOpacity, netWorthScale, holdingsSectionOpacity]);

  // Smooth entrance animation for holdings section when tokens are available
  useEffect(() => {
    if (portfolioTokensCount > 0 && !loading) {
      const timer = setTimeout(() => {
        Animated.parallel([
          Animated.timing(holdingsSectionOpacity, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.spring(holdingsSectionTranslateY, {
            toValue: 0,
            tension: 40,
            friction: 8,
            useNativeDriver: true,
          }),
        ]).start();
      }, 300); // Delay after net worth appears

      return () => clearTimeout(timer);
    }
  }, [portfolioTokensCount, loading, holdingsSectionOpacity, holdingsSectionTranslateY]);

  // Initialize star animations
  useEffect(() => {
    // Create realistic star blinking like actual stars
    const createRealisticStarBlink = (
      opacityAnim: Animated.Value,
      glowAnim: Animated.Value,
      delay: number
    ) => {
      const blink = () => {
        // Quick bright flash (like real star scintillation)
        Animated.sequence([
          Animated.parallel([
            Animated.timing(opacityAnim, {
              toValue: 0.9 + Math.random() * 0.1, // More visible brightness (0.9-1.0)
              duration: 150 + Math.random() * 100, // Very quick flash
              useNativeDriver: true,
            }),
            Animated.timing(glowAnim, {
              toValue: 1.2, // More pronounced glow
              duration: 150 + Math.random() * 100,
              useNativeDriver: true,
            }),
          ]),
          // Smooth fade back to dim
          Animated.parallel([
            Animated.timing(opacityAnim, {
              toValue: 0.2 + Math.random() * 0.2, // More visible dim state (0.2-0.4)
              duration: 800 + Math.random() * 600, // Slower fade
              useNativeDriver: true,
            }),
            Animated.timing(glowAnim, {
              toValue: 0.5 + Math.random() * 0.3, // More visible glow
              duration: 800 + Math.random() * 600,
              useNativeDriver: true,
            }),
          ]),
          // Gentle breathing effect
          Animated.parallel([
            Animated.timing(opacityAnim, {
              toValue: 0.4 + Math.random() * 0.2, // More visible breathing (0.4-0.6)
              duration: 1000 + Math.random() * 500,
              useNativeDriver: true,
            }),
            Animated.timing(glowAnim, {
              toValue: 0.6 + Math.random() * 0.3, // More visible scale
              duration: 1000 + Math.random() * 500,
              useNativeDriver: true,
            }),
          ]),
        ]).start(() => {
          // Random pause before next blink (like real star patterns)
          setTimeout(blink, Math.random() * 1500 + 800); // 0.8-2.3 seconds (faster)
        });
      };

      setTimeout(blink, delay);
    };

    // Start realistic star blinking with more stars immediately to prevent transition flicker
    createRealisticStarBlink(star2Opacity, star2Glow, 0);
    createRealisticStarBlink(star3Opacity, star3Glow, 200);
    createRealisticStarBlink(star4Opacity, star4Glow, 400);
    createRealisticStarBlink(star5Opacity, star5Glow, 600);
    createRealisticStarBlink(star6Opacity, star6Glow, 800);
    createRealisticStarBlink(star7Opacity, star7Glow, 1000);
    createRealisticStarBlink(star8Opacity, star8Glow, 1200);
    createRealisticStarBlink(star9Opacity, star9Glow, 1400);
    createRealisticStarBlink(star10Opacity, star10Glow, 1600);
    createRealisticStarBlink(star11Opacity, star11Glow, 1800);
    createRealisticStarBlink(star12Opacity, star12Glow, 2000);
    createRealisticStarBlink(star13Opacity, star13Glow, 2200);
    createRealisticStarBlink(star14Opacity, star14Glow, 2400);
    createRealisticStarBlink(star15Opacity, star15Glow, 2600);
  }, []);

  // Create shooting star animation
  const createShootingStar = (tapX: number, tapY: number) => {
    const id = shootingStarIdRef.current++;

    // Random start position in upper half
    const startX = Math.random() * SCREEN_WIDTH;
    const startY = Math.random() * (SCREEN_HEIGHT * 0.15); // Top 15% of screen

    // Random end position also in upper half
    const endX = Math.random() * SCREEN_WIDTH;
    const endY = Math.random() * (SCREEN_HEIGHT * 0.4) + (SCREEN_HEIGHT * 0.1); // Between 10% and 50% of screen height

    // Calculate angle based on start and end positions
    const angle = Math.atan2(endY - startY, endX - startX);

    // Create main shooting star and trail segments
    const mainX = new Animated.Value(startX);
    const mainY = new Animated.Value(startY);
    const mainOpacity = new Animated.Value(1);

    // Create trail segments for realistic trailing effect
    const trailSegments = Array.from({ length: 8 }, (_, i) => ({
      x: new Animated.Value(startX),
      y: new Animated.Value(startY),
      opacity: new Animated.Value(0.8 - (i * 0.1)), // Decreasing opacity
    }));

    const shootingStar: ShootingStar = {
      id,
      x: mainX,
      y: mainY,
      opacity: mainOpacity,
      rotation: (angle * 180) / Math.PI,
      segments: trailSegments,
    };

    setShootingStars(prev => [...prev, shootingStar]);

    // Animate the shooting star
    const duration = 1200 + Math.random() * 400; // 1.2-1.6 seconds

    // Animate main star
    Animated.parallel([
      Animated.timing(mainX, {
        toValue: endX,
        duration,
        useNativeDriver: true,
      }),
      Animated.timing(mainY, {
        toValue: endY,
        duration,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(duration * 0.6), // Start fading at 60% of journey
        Animated.timing(mainOpacity, {
          toValue: 0,
          duration: duration * 0.4,
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // Animate trail segments with staggered delays
    trailSegments.forEach((segment, i) => {
      const delay = i * 40; // 40ms delay between each segment

      setTimeout(() => {
        Animated.parallel([
          Animated.timing(segment.x, {
            toValue: endX,
            duration: duration - delay,
            useNativeDriver: true,
          }),
          Animated.timing(segment.y, {
            toValue: endY,
            duration: duration - delay,
            useNativeDriver: true,
          }),
          Animated.sequence([
            Animated.delay((duration - delay) * 0.5),
            Animated.timing(segment.opacity, {
              toValue: 0,
              duration: (duration - delay) * 0.5,
              useNativeDriver: true,
            }),
          ]),
        ]).start();
      }, delay);
    });

    // Remove shooting star after animation
    setTimeout(() => {
      setShootingStars(prev => prev.filter(star => star.id !== id));
    }, duration + 200);
  };

  // Handle tap on upper half
  const handleUpperHalfTap = (event: any) => {
    console.log('🌟 Shooting star tap detected!', event.nativeEvent);
    const { locationX, locationY } = event.nativeEvent;

    // Add very light and subtle haptic feedback
    Haptics.selectionAsync();

    createShootingStar(locationX, locationY);
  };

  // Toggle token visibility using Redux
  const handleToggleToken = useCallback((tokenAddress: string) => {
    dispatch(toggleAndSaveTokenVisibility(tokenAddress));
  }, [dispatch]);

  // Handle logout
  const handleLogout = () => {
    logout();
  };

  // Handle Send button press - now opens token selection first
  const handleSendPress = () => {
    setIsTokenSelectionVisible(true);
  };

  // Handle token selection for send flow
  const handleSendTokenSelected = useCallback((token: any) => {
    console.log('🔄 Token selected for send:', token.symbol);

    // Clear any pending operations
    if (pendingOperationRef.current) {
      clearTimeout(pendingOperationRef.current);
    }

    setPreselectedToken(token);
    setIsTokenSelectionVisible(false);
    // Open transfer modal directly without setTimeout to avoid race conditions
    setIsSendModalVisible(true);
  }, []);

  // Handle close token selection modal
  const handleCloseTokenSelection = useCallback(() => {
    // Clear any pending operations
    if (pendingOperationRef.current) {
      clearTimeout(pendingOperationRef.current);
    }
    setIsTokenSelectionVisible(false);
    // Don't clear preselected token here - let it be cleared when transfer modal closes
  }, []);

  // Handle Receive button press
  const handleReceivePress = () => {
    setIsReceiveModalVisible(true);
  };

  // Handle deposit - directly open Privy's funding UI
  const handleDeposit = useCallback(async () => {
    if (!walletAddress) {
      Alert.alert('Error', 'No wallet address available');
      return;
    }

    try {
      console.log('Opening Privy funding UI for wallet:', walletAddress);

      await fundWallet({
        address: walletAddress,
        amount: '0.1', // Default amount, user can change in Privy's UI
      });

      console.log('Funding flow completed');
    } catch (error: any) {
      console.error('Funding error:', error);
      // Don't show alert for user cancellation
      if (!error.message?.includes('cancelled') && !error.message?.includes('canceled')) {
        Alert.alert(
          'Funding Error',
          error.message || 'Failed to open funding flow. Please try again.',
        );
      }
    }
  }, [walletAddress, fundWallet]);

  // Handle token press - open token details sheet - optimized with stable references
  const handleTokenPress = useCallback((token: any) => {
    console.log('Token pressed:', token.symbol, token);
    console.log('Token change24hPercent:', token.change24hPercent);

    // Special handling for SOL
    let tokenForDetails;
    if (token.symbol === 'SOL' ||
      token.address === 'So11111111111111111111111111111111111111112' ||
      token.address === 'So11111111111111111111111111111111111111111') {

      // Always use the standard SOL address
      tokenForDetails = {
        address: 'So11111111111111111111111111111111111111112',
        name: 'Solana',
        symbol: 'SOL',
        logoURI: token.logoURI || 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
        price: token.priceInUSD || solPrice || 0,
        priceChange24h: token.change24hPercent
      };

      console.log('SOL token details:', tokenForDetails);
    } else {
      // Convert token to the format expected by TokenDetailsSheet
      tokenForDetails = {
        address: token.address,
        name: token.name || token.symbol,
        symbol: token.symbol,
        logoURI: token.logoURI,
        price: token.priceInUSD || 0,
        priceChange24h: token.change24hPercent
      };
    }

    console.log('Token for details (mapped):', tokenForDetails);
    setSelectedToken(tokenForDetails);
    setIsTokenDetailsVisible(true);
  }, [solPrice]);

  // Handle close token details
  const handleCloseTokenDetails = useCallback(() => {
    setIsTokenDetailsVisible(false);
    // Clear selected token after animation completes
    setTimeout(() => {
      setSelectedToken(null);
    }, 300);
  }, []);

  // Cleanup effect
  useEffect(() => {
    return () => {
      if (pendingOperationRef.current) {
        clearTimeout(pendingOperationRef.current);
      }
    };
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.background }}>
      <Animated.View style={[{ flex: 1, overflow: 'hidden' }, screenTransformStyle]}>
        <SafeAreaView style={styles.container}>
          {/* Background Image with Fade Effect */}
          <View style={styles.backgroundContainer} pointerEvents="none">
            <ImageBackground
              source={PlutoImage2}
              style={styles.backgroundImage}
              imageStyle={styles.backgroundImageStyle}
            >
              <LinearGradient
                colors={[
                  'transparent',
                  'transparent',
                  'rgba(12, 16, 26, 0.1)',
                  'rgba(12, 16, 26, 0.25)',
                  'rgba(12, 16, 26, 0.45)',
                  'rgba(12, 16, 26, 0.65)',
                  'rgba(12, 16, 26, 0.8)',
                  'rgba(12, 16, 26, 0.92)',
                  COLORS.background,
                  COLORS.background
                ]}
                locations={[0, 0.2, 0.35, 0.5, 0.65, 0.75, 0.85, 0.93, 0.97, 1]}
                style={styles.gradientOverlay}
                pointerEvents="none"
              />
            </ImageBackground>

            {/* Additional bottom fade for stronger effect */}
            <LinearGradient
              colors={[
                'transparent',
                'rgba(12, 16, 26, 0.3)',
                'rgba(12, 16, 26, 0.7)',
                'rgba(12, 16, 26, 0.9)',
                COLORS.background
              ]}
              locations={[0, 0.3, 0.6, 0.85, 1]}
              style={styles.bottomFade}
              pointerEvents="none"
            />
          </View>

          {/* Twinkling Stars */}
          <Animated.View style={[styles.star, styles.star2, {
            opacity: star2Opacity,
            transform: [{ scale: star2Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>
          <Animated.View style={[styles.star, styles.star3, {
            opacity: star3Opacity,
            transform: [{ scale: star3Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>
          <Animated.View style={[styles.star, styles.star4, {
            opacity: star4Opacity,
            transform: [{ scale: star4Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>
          <Animated.View style={[styles.star, styles.star5, {
            opacity: star5Opacity,
            transform: [{ scale: star5Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>
          <Animated.View style={[styles.star, styles.star6, {
            opacity: star6Opacity,
            transform: [{ scale: star6Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>
          <Animated.View style={[styles.star, styles.star7, {
            opacity: star7Opacity,
            transform: [{ scale: star7Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>
          <Animated.View style={[styles.star, styles.star8, {
            opacity: star8Opacity,
            transform: [{ scale: star8Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>
          <Animated.View style={[styles.star, styles.star9, {
            opacity: star9Opacity,
            transform: [{ scale: star9Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>
          <Animated.View style={[styles.star, styles.star10, {
            opacity: star10Opacity,
            transform: [{ scale: star10Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>
          <Animated.View style={[styles.star, styles.star11, {
            opacity: star11Opacity,
            transform: [{ scale: star11Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>
          <Animated.View style={[styles.star, styles.star12, {
            opacity: star12Opacity,
            transform: [{ scale: star12Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>
          <Animated.View style={[styles.star, styles.star13, {
            opacity: star13Opacity,
            transform: [{ scale: star13Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>
          <Animated.View style={[styles.star, styles.star14, {
            opacity: star14Opacity,
            transform: [{ scale: star14Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>
          <Animated.View style={[styles.star, styles.star15, {
            opacity: star15Opacity,
            transform: [{ scale: star15Glow }]
          }]} pointerEvents="none">
            <View style={styles.starDot} />
          </Animated.View>

          {/* Shooting Stars */}
          {shootingStars.map(star => (
            <View key={star.id} style={styles.shootingStarContainer} pointerEvents="none">
              {/* Render trail segments (back to front) */}
              {star.segments.map((segment, index) => (
                <Animated.View
                  key={`trail-${index}`}
                  style={[
                    styles.shootingStarTrail,
                    {
                      opacity: segment.opacity,
                      transform: [
                        { translateX: segment.x },
                        { translateY: segment.y },
                        { rotate: `${star.rotation}deg` },
                      ],
                    },
                  ]}
                />
              ))}
            </View>
          ))}

          <AppHeader
            showBackButton={false}
            showWalletCircle={true}
            showDefaultRightIcons={false}
          />

          <ScrollView
            style={styles.content}
            contentContainerStyle={styles.scrollContainer}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={onRefresh}
                tintColor={COLORS.white}
                colors={[COLORS.brandPrimary]}
              />
            }
          >
            {/* Net Worth Section */}
            <View style={styles.netWorthSection}>
              <Text style={styles.netWorthLabel}>{t('home.netWorth')}</Text>

              {/* Container for smooth transition between dog animation and net worth value */}
              <View style={{ height: 70, justifyContent: 'center', alignItems: 'center', marginVertical: 8 }}>
                {/* Dog Animation - shows during loading */}
                <Animated.View
                  style={{
                    position: 'absolute',
                    opacity: dogAnimationOpacity,
                  }}
                  pointerEvents={loading ? 'auto' : 'none'}
                >
                  <LottieView
                    source={dogWakingAnimation}
                    autoPlay={loading}
                    loop={loading}
                    style={{ width: 100, height: 100 }}
                  />
                </Animated.View>

                {/* Net Worth Value - shows after loading */}
                <Animated.View
                  style={{
                    position: 'absolute',
                    opacity: netWorthOpacity,
                    transform: [{ scale: netWorthScale }],
                  }}
                  pointerEvents={!loading ? 'auto' : 'none'}
                >
                  <Text style={styles.netWorthValue}>
                    ${displayTotalValue.toFixed(2)}
                  </Text>
                </Animated.View>
              </View>

              <TouchableOpacity
                style={styles.depositButton}
                onPress={handleDeposit}
                activeOpacity={0.8}
              >
                <Icons.SolanaDot width={16} height={16} color={COLORS.white} />
                <Text style={styles.depositButtonText}>{t('home.deposit')}</Text>
              </TouchableOpacity>
            </View>

            {/* Send and Receive Buttons */}
            <View style={[styles.actionButtonsRow, { marginTop: 40, marginBottom: 8 }]}>
              <TouchableOpacity style={styles.actionButton} onPress={handleSendPress}>
                <View style={styles.actionButtonIcon}>
                  <Icons.SendIdle width={20} height={20} color={COLORS.brandPrimary} />
                </View>
                <Text style={styles.actionButtonText}>{t('home.send')}</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.actionButton} onPress={handleReceivePress}>
                <View style={styles.actionButtonIcon}>
                  <Icons.ReceiveIcon width={20} height={20} color={COLORS.greyMid} />
                </View>
                <Text style={styles.actionButtonText}>{t('home.receive')}</Text>
              </TouchableOpacity>
            </View>

            {/* Additional Tokens from Birdeye - with smooth entrance animation */}
            {stablePortfolioData.tokens && stablePortfolioData.tokens.length > 0 ? (
              <Animated.View
                style={[
                  styles.additionalTokensSection,
                  {
                    opacity: holdingsSectionOpacity,
                    transform: [{ translateY: holdingsSectionTranslateY }]
                  }
                ]}
              >
                <Text style={styles.additionalTokensTitle}>{t('home.allHoldings')}</Text>

                <View style={styles.tokensContainer}>
                  {visibleBirdeyeTokens.map((token, index) => (
                    <SwipeableTokenItem
                      key={token._stableKey || token.address || index}
                      token={token}
                      index={index}
                      isLast={index === visibleBirdeyeTokens.length - 1}
                      onTokenPress={handleTokenPress}
                    />
                  ))}
                  {/* Show message when all tokens are hidden */}
                  {visibleBirdeyeTokens.length === 0 && (
                    <View style={styles.hiddenTokensMessage}>
                      <Text style={styles.hiddenTokensText}>
                        {t('home.hiddenTokensMessage')}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Manage Tokens Button - Always show when tokens exist in portfolio */}
                <TouchableOpacity
                  style={styles.manageTokensButton}
                  onPress={() => setIsManageTokensVisible(true)}
                >
                  <View style={styles.manageTokensIcon}>
                    <View style={styles.listIcon}>
                      <View style={styles.listLine} />
                      <View style={styles.listLine} />
                      <View style={styles.listLine} />
                    </View>
                  </View>
                  <Text style={styles.manageTokensText}>{t('home.manageTokens')}</Text>
                </TouchableOpacity>
              </Animated.View>
            ) : (
              /* Empty Wallet State */
              <View style={styles.emptyWalletContainer}>
                {/* Subtle background glow effect */}
                <View style={styles.emptyWalletGlowContainer} />

                {/* Empty Wallet Dog Animation */}
                <View style={styles.emptyWalletImageContainer}>
                  <LottieView
                    source={dogWakingAnimation}
                    autoPlay={true}
                    loop={true}
                    style={{ width: 120, height: 120 }}
                  />
                </View>

                <Text style={styles.emptyWalletTitle}>{t('home.emptyWallet.title')}</Text>
                <Text style={styles.emptyWalletDescription}>
                  {t('home.emptyWallet.description')}
                </Text>

              </View>
            )}
          </ScrollView>

          {/* Touchable area for shooting stars - positioned on top of all content */}
          <Pressable
            style={[styles.upperHalfTouchArea, {
              position: 'absolute',
              top: 80, // Below header
              left: 0,
              width: '100%',
              height: SCREEN_HEIGHT * 0.4,
              zIndex: 999, // Very high z-index to be on top
            }]}
            onPress={handleUpperHalfTap}
            pointerEvents="box-none"
          />
        </SafeAreaView>
      </Animated.View>

      {/* Manage Tokens Drawer */}
      <ManageTokensDrawer
        visible={isManageTokensVisible}
        onClose={() => setIsManageTokensVisible(false)}
        tokens={stablePortfolioData.tokens}
        hiddenTokens={new Set(hiddenTokens)}
        onToggleToken={handleToggleToken}
      />

      {/* Token Details Sheet */}
      {selectedToken && (
        <TokenDetailsSheet
          visible={isTokenDetailsVisible}
          onClose={handleCloseTokenDetails}
          token={selectedToken}
          sourceScreen="HomeScreen"
        />
      )}

      {/* Send Modal - Hidden button, modal only */}
      <TransferBalanceButton
        hideButton={true}
        showCustomWalletInput={true}
        buttonLabel={t('home.send')}
        externalModalVisible={isSendModalVisible}
        externalSetModalVisible={(visible) => {
          setIsSendModalVisible(visible);
          // Clear preselected token and reset all states when modal closes
          if (!visible) {
            setPreselectedToken(null);
            // Also ensure token selection modal is closed
            setIsTokenSelectionVisible(false);
          }
        }}
        preselectedToken={preselectedToken}
      />

      {/* Token Selection Modal for Send Flow */}
      <SelectPortfolioTokenModal
        visible={isTokenSelectionVisible}
        onClose={handleCloseTokenSelection}
        onTokenSelected={handleSendTokenSelected}
        portfolioTokens={stablePortfolioData.tokens || []}
      />

      {/* Receive Modal */}
      <QRCodeModal
        visible={isReceiveModalVisible}
        onClose={() => setIsReceiveModalVisible(false)}
        walletAddress={walletAddress || ''}
      />
    </View>
  );
}