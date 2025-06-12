import React, { useCallback, useState, useEffect, useRef } from 'react';
import { SafeAreaView, View, ImageBackground, Dimensions, Text, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl, Image, Animated, Alert, Vibration, Platform, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import LottieView from 'lottie-react-native';
import { AppHeader } from '@/core/shared-ui';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import TransferBalanceButton from '@/core/profile/components/transfer-balance-button/transferBalanceButton';
import QRCodeModal from '@/components/QRCodeModal';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { styles } from './HomeScreen.styles';
import { ManageTokensDrawer } from './ManageTokensDrawer';
import TokenDetailsSheet from '@/core/shared-ui/TrendingTokenDetails/TokenDetailsSheet';
import { useFundSolanaWallet } from '@privy-io/expo';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';
import ImageColors from 'react-native-image-colors';
import IsolatedTokenGraph from '@/core/shared-ui/SmallTokenGraph/IsolatedTokenGraph';
import { fetchAllPortfolioData, toggleAndSaveTokenVisibility } from '@/shared/state/portfolio/reducer';
import dogWakingAnimation from '@/assets/animation/dog-waking.json';

const PlutoImage2 = require('@/assets/images/pluto-bag.png');

type HomeScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'HomeScreen'>;

// Helper function to format prices with appropriate decimal places
const formatPrice = (price: number): string => {
  if (price >= 1) {
    return price.toFixed(2);
  } else if (price >= 0.01) {
    return price.toFixed(4);
  } else if (price >= 0.0001) {
    return price.toFixed(6);
  } else {
    return price.toExponential(2);
  }
};

// Helper function to format token amounts
const formatTokenAmount = (amount: string | number, decimals?: number): string => {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (isNaN(num)) return '0';

  if (num >= 1000000) {
    return (num / 1000000).toFixed(2) + 'M';
  } else if (num >= 1000) {
    return (num / 1000).toFixed(2) + 'K';
  } else if (num >= 1) {
    return num.toFixed(2);
  } else {
    return num.toFixed(6);
  }
};

// Helper function to format USD values
const formatUsdValue = (value: number): string => {
  if (value >= 1000) {
    return value.toFixed(0);
  } else if (value >= 1) {
    return value.toFixed(2);
  } else {
    return value.toFixed(3);
  }
};

// Token Image Skeleton Component
const TokenImageSkeleton = () => {
  const shimmerAnimatedValue = useRef(new Animated.Value(0)).current;
  const pulseAnimatedValue = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    const shimmerAnimation = Animated.loop(
      Animated.timing(shimmerAnimatedValue, {
        toValue: 1,
        duration: 1500,
        useNativeDriver: true,
      }),
    );

    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnimatedValue, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnimatedValue, {
          toValue: 0.6,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    );

    shimmerAnimation.start();
    pulseAnimation.start();

    return () => {
      shimmerAnimation.stop();
      pulseAnimation.stop();
    };
  }, [shimmerAnimatedValue, pulseAnimatedValue]);

  const translateX = shimmerAnimatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [-40, 40],
  });

  return (
    <Animated.View style={[styles.homeTokenImageSkeleton, { opacity: pulseAnimatedValue }]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.homeTokenImageShimmer,
          { transform: [{ translateX }] },
        ]}
      />
    </Animated.View>
  );
};

export default function HomeScreen() {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<HomeScreenNavigationProp>();
  const walletAddress = useAppSelector((state) => state.auth.address);
  const username = useAppSelector((state) => state.auth.username);

  // State for manage tokens drawer
  const [isManageTokensVisible, setIsManageTokensVisible] = useState(false);

  // State for Send and Receive modals
  const [isSendModalVisible, setIsSendModalVisible] = useState(false);
  const [isReceiveModalVisible, setIsReceiveModalVisible] = useState(false);

  // State for token details sheet
  const [selectedToken, setSelectedToken] = useState<any>(null);
  const [isTokenDetailsVisible, setIsTokenDetailsVisible] = useState(false);

  // State for settings drawer
  const [isSettingsDrawerVisible, setIsSettingsDrawerVisible] = useState(false);

  // Animation values for smooth transition
  const dogAnimationOpacity = useRef(new Animated.Value(1)).current;
  const netWorthOpacity = useRef(new Animated.Value(0)).current;
  const netWorthScale = useRef(new Animated.Value(0.8)).current;

  // Use the auth hook to get the logout function
  const { logout } = useAuth();

  // Privy Solana funding hook
  const { fundWallet } = useFundSolanaWallet();

  // Get portfolio data from Redux state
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

  // Get tokens from Helius data
  const tokens = heliusData.items?.filter((item: any) => item.assetType === 'token') || [];

  // Filter visible tokens based on hiddenTokens - memoize to prevent re-renders
  const visibleBirdeyeTokens = React.useMemo(() => {
    return birdeyeData.tokens?.filter(
      (token: any) => token && typeof token === 'object' && !hiddenTokens.includes(token.address)
    ) || [];
  }, [birdeyeData.tokens, hiddenTokens]);

  // Stable reference for visible tokens count to prevent unnecessary effects
  const visibleTokensCount = visibleBirdeyeTokens.length;

  // Loading state - show loading if either API is loading and we don't have initialized data
  const loading = (heliusLoading || birdeyeLoading) && !isInitialized;

  // Error state - show error only if both APIs failed
  const error = heliusError && birdeyeError;

  // Calculate SOL value
  const solValue = solBalance * solPrice;

  // Use Birdeye total if available, otherwise fall back to computed value
  const displayTotalValue = birdeyeData.totalValueInUSD > 0 ? birdeyeData.totalValueInUSD : totalPortfolioValue;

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

  // Auto-fetch portfolio data on component mount and wallet change
  useEffect(() => {
    if (walletAddress && !isInitialized) {
      console.log('🚀 Auto-fetching portfolio data for wallet:', walletAddress);
      dispatch(fetchAllPortfolioData(walletAddress));
    }
  }, [dispatch, walletAddress, isInitialized]);

  // Smooth transition animation when loading state changes
  useEffect(() => {
    if (loading) {
      // Show dog animation, hide net worth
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
  }, [loading, dogAnimationOpacity, netWorthOpacity, netWorthScale]);

  // Toggle token visibility using Redux
  const handleToggleToken = useCallback((tokenAddress: string) => {
    dispatch(toggleAndSaveTokenVisibility(tokenAddress));
  }, [dispatch]);

  // Handle logout
  const handleLogout = () => {
    logout();
  };

  // Handle Send button press
  const handleSendPress = () => {
    setIsSendModalVisible(true);
  };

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

  // Handle token press - open token details sheet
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

  // SwipeableTokenItem component
  const SwipeableTokenItem = React.memo(({ token, index, isLast }: { token: any; index: number; isLast: boolean }) => {
    // Swipe gesture state
    const translateX = useRef(new Animated.Value(0)).current;
    const quickSellOpacity = useRef(new Animated.Value(0)).current;
    const quickSellScale = useRef(new Animated.Value(0.8)).current;
    const [isSwipeActive, setIsSwipeActive] = useState(false);
    const [hasTriggeredVibration, setHasTriggeredVibration] = useState(false);

    // Image and gradient state - initialize with loaded state for better UX
    const [imageLoaded, setImageLoaded] = useState(false);
    const [imageError, setImageError] = useState(false);
    const [dominantColors, setDominantColors] = useState<[string, string, ...string[]]>([
      'transparent',
      'rgba(255, 255, 255, 0.02)',
      'rgba(255, 255, 255, 0.04)',
      'rgba(255, 255, 255, 0.02)',
      'transparent'
    ]);

    // Animation values for smooth skeleton to image transition
    const skeletonOpacity = useRef(new Animated.Value(1)).current;
    const imageOpacity = useRef(new Animated.Value(0)).current;

    // Normalize token address for proper price history lookup
    const tokenAddress = React.useMemo(() => {
      // Handle SOL token variants
      if (token.symbol === 'SOL' ||
        token.address === 'So11111111111111111111111111111111111111112' ||
        token.address === 'native' ||
        token.address === 'solana') {
        return 'So11111111111111111111111111111111111111112';
      }
      return token.address;
    }, [token.symbol, token.address]);

    const SWIPE_THRESHOLD = -80; // Threshold for triggering quick sell
    const ACTIVATION_THRESHOLD = -60; // Threshold for showing quick sell button

    // Extract dominant colors from token image
    const extractImageColors = async (imageUri: string) => {
      try {
        console.log(`[SwipeableTokenItem] Extracting colors for ${token.symbol}:`, imageUri);

        const result = await ImageColors.getColors(imageUri, {
          fallback: '#FFFFFF',
          cache: true,
          key: imageUri,
        });

        let primaryColor = '#FFFFFF';
        let secondaryColor = '#FFFFFF';

        if (Platform.OS === 'android') {
          const androidResult = result as any;
          primaryColor = androidResult.dominant || '#FFFFFF';
          secondaryColor = androidResult.vibrant || androidResult.dominant || '#FFFFFF';
        } else {
          const iosResult = result as any;
          primaryColor = iosResult.primary || '#FFFFFF';
          secondaryColor = iosResult.secondary || iosResult.primary || '#FFFFFF';
        }

        console.log(`[SwipeableTokenItem] Colors for ${token.symbol}:`, { primaryColor, secondaryColor });

        // Create more subtle gradient colors centered in the card
        const gradientColors: [string, string, ...string[]] = [
          'transparent', // Fully transparent at edges
          `${primaryColor}08`, // Very subtle at 3.1% opacity
          `${primaryColor}12`, // Slightly more visible at 7% opacity in center
          `${secondaryColor}08`, // Back to subtle at 3.1% opacity
          'transparent' // Fade to transparent at other edge
        ];

        // Update colors
        setDominantColors(gradientColors);
      } catch (error) {
        console.warn(`[SwipeableTokenItem] Failed to extract colors for ${token.symbol}:`, error);
        // Keep default gradient on error
      }
    };

    // Extract colors when token image is available
    useEffect(() => {
      if (token.logoURI && !imageError) {
        let imageUrl = token.logoURI;

        // Ensure HTTPS for better compatibility
        if (imageUrl.startsWith('http://')) {
          imageUrl = imageUrl.replace('http://', 'https://');
        }

        extractImageColors(imageUrl);
      }
    }, [token.logoURI, token.symbol, imageError]);

    // Reset animation values when token changes
    useEffect(() => {
      setImageLoaded(false);
      setImageError(false);
      skeletonOpacity.setValue(1);
      imageOpacity.setValue(0);
    }, [token.logoURI, skeletonOpacity, imageOpacity]);

    const handleImageLoad = () => {
      setImageLoaded(true);
      console.log(`[SwipeableTokenItem] Image loaded successfully for ${token.symbol}`);

      // Smooth transition from skeleton to image
      Animated.parallel([
        Animated.timing(skeletonOpacity, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(imageOpacity, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
      ]).start();
    };

    const handleImageError = (error: any) => {
      console.warn(`[SwipeableTokenItem] Failed to load image for ${token.symbol}:`, error?.nativeEvent?.error || 'Unknown error');
      setImageError(true);

      // Fade out skeleton when error occurs
      Animated.timing(skeletonOpacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    };

    // Handle swipe gesture
    const onGestureEvent = Animated.event(
      [{ nativeEvent: { translationX: translateX } }],
      {
        useNativeDriver: false,
        listener: (event: any) => {
          const { translationX: tx } = event.nativeEvent;

          // Only allow left swipe (negative values)
          if (tx > 0) {
            translateX.setValue(0);
            return;
          }

          // Clamp the translation to prevent over-swiping
          const clampedTx = Math.max(tx, -120);
          translateX.setValue(clampedTx);

          // Show quick sell button when past activation threshold
          if (clampedTx <= ACTIVATION_THRESHOLD && !isSwipeActive) {
            setIsSwipeActive(true);
            Animated.parallel([
              Animated.timing(quickSellOpacity, {
                toValue: 1,
                duration: 200,
                useNativeDriver: true,
              }),
              Animated.spring(quickSellScale, {
                toValue: 1,
                tension: 100,
                friction: 8,
                useNativeDriver: true,
              }),
            ]).start();
          } else if (clampedTx > ACTIVATION_THRESHOLD && isSwipeActive) {
            setIsSwipeActive(false);
            Animated.parallel([
              Animated.timing(quickSellOpacity, {
                toValue: 0,
                duration: 150,
                useNativeDriver: true,
              }),
              Animated.spring(quickSellScale, {
                toValue: 0.8,
                tension: 100,
                friction: 8,
                useNativeDriver: true,
              }),
            ]).start();
          }

          // Trigger vibration when reaching threshold
          if (clampedTx <= SWIPE_THRESHOLD && !hasTriggeredVibration) {
            setHasTriggeredVibration(true);
            if (Platform.OS === 'ios') {
              Vibration.vibrate();
            } else {
              Vibration.vibrate(50);
            }
          } else if (clampedTx > SWIPE_THRESHOLD) {
            setHasTriggeredVibration(false);
          }
        }
      }
    );

    const onHandlerStateChange = (event: any) => {
      if (event.nativeEvent.oldState === State.ACTIVE) {
        const { translationX: tx } = event.nativeEvent;

        // If swiped past threshold, navigate to swap screen
        if (tx <= SWIPE_THRESHOLD) {
          // Navigate to SwapScreen with this token as input (quick sell)
          navigation.navigate('SwapScreen', {
            inputToken: {
              address: token.address,
              symbol: token.symbol,
              name: token.name || token.symbol,
              logoURI: token.logoURI,
            },
            showBackButton: true,
            shouldInitialize: true,
          });

          // Reset the swipe state
          setIsSwipeActive(false);
          setHasTriggeredVibration(false);
          Animated.timing(translateX, {
            toValue: 0,
            duration: 300,
            useNativeDriver: false,
          }).start();
          Animated.parallel([
            Animated.timing(quickSellOpacity, {
              toValue: 0,
              duration: 200,
              useNativeDriver: true,
            }),
            Animated.spring(quickSellScale, {
              toValue: 0.8,
              tension: 100,
              friction: 8,
              useNativeDriver: true,
            }),
          ]).start();
        } else {
          // Spring back to original position
          setIsSwipeActive(false);
          setHasTriggeredVibration(false);
          Animated.spring(translateX, {
            toValue: 0,
            tension: 100,
            friction: 8,
            useNativeDriver: false,
          }).start();
          Animated.parallel([
            Animated.timing(quickSellOpacity, {
              toValue: 0,
              duration: 200,
              useNativeDriver: true,
            }),
            Animated.spring(quickSellScale, {
              toValue: 0.8,
              tension: 100,
              friction: 8,
              useNativeDriver: true,
            }),
          ]).start();
        }
      }
    };

    return (
      <View style={styles.tokenRowContainer}>
        {/* Quick Sell Button - Only shows in the revealed area */}
        <Animated.View
          style={[
            styles.quickSellButton,
            {
              opacity: quickSellOpacity,
              transform: [{ scale: quickSellScale }],
            }
          ]}
        >
          <View style={styles.quickSellContainer}>
            <LinearGradient
              colors={['#FF6B35', '#FF5722']}
              style={styles.quickSellGradient}
            >
              <Icons.SendIdle width={16} height={16} color={COLORS.white} />
              <Text style={styles.quickSellText}>Quick Sell</Text>
            </LinearGradient>
          </View>
        </Animated.View>

        {/* Main Token Row with Swipe Gesture */}
        <PanGestureHandler
          onGestureEvent={onGestureEvent}
          onHandlerStateChange={onHandlerStateChange}
          activeOffsetX={[-10, 10]}
          failOffsetY={[-5, 5]}
        >
          <Animated.View
            style={[
              {
                transform: [{ translateX }],
              }
            ]}
          >
            <TouchableOpacity
              style={[
                styles.tokenItem,
                isLast && styles.lastTokenItem
              ]}
              onPress={() => handleTokenPress(token)}
              activeOpacity={0.7}
            >
              {/* Dynamic Gradient Background */}
              <LinearGradient
                colors={dominantColors}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.tokenGradientBackground}
              />

              <View style={styles.tokenLeft}>
                <View style={styles.tokenIconContainer}>
                  {token.logoURI && !imageError ? (
                    <>
                      {/* Skeleton - shows initially and fades out when image loads */}
                      <Animated.View
                        style={[
                          styles.tokenIconPlaceholder,
                          {
                            position: 'absolute',
                            zIndex: 1,
                            opacity: skeletonOpacity
                          }
                        ]}
                        pointerEvents="none"
                      >
                        <TokenImageSkeleton />
                      </Animated.View>

                      {/* Actual Image - fades in when loaded */}
                      <Animated.View
                        style={{
                          opacity: imageOpacity,
                        }}
                      >
                        <Image
                          source={{
                            uri: token.logoURI,
                            ...(Platform.OS === 'android' && {
                              cache: 'force-cache',
                              headers: {
                                'User-Agent': 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36',
                              },
                            }),
                          }}
                          style={styles.tokenIcon}
                          onLoad={handleImageLoad}
                          onError={handleImageError}
                          resizeMode="cover"
                        />
                      </Animated.View>
                    </>
                  ) : (
                    <View style={styles.tokenIconPlaceholder}>
                      <Text style={styles.tokenIconText}>
                        {(token.symbol && typeof token.symbol === 'string') ? token.symbol.charAt(0).toUpperCase() : '?'}
                      </Text>
                    </View>
                  )}
                </View>

                <View style={styles.tokenInfo}>
                  <View style={styles.tokenNameRow}>
                    <Text style={styles.tokenName}>
                      {token.symbol || 'Unknown Token'}
                    </Text>
                  </View>
                  <View style={styles.tokenPriceRow}>
                    <Text style={styles.tokenPrice}>
                      ${token.priceInUSD ? formatPrice(token.priceInUSD) : '0.0000'}
                    </Text>
                    {token.change24hPercent !== null && token.change24hPercent !== undefined && (
                      <Text style={[
                        styles.tokenChange,
                        { color: token.change24hPercent >= 0 ? COLORS.brandPrimary : '#FF5252' }
                      ]}>
                        {token.change24hPercent >= 0 ? '+' : ''}{token.change24hPercent.toFixed(2)}%
                      </Text>
                    )}
                  </View>
                </View>
              </View>

              {/* Background Price Graph - isolated component that manages its own state */}
              <View style={styles.tokenBackgroundGraph}>
                <IsolatedTokenGraph
                  tokenAddress={tokenAddress}
                  width="100%"
                  height={30}
                  delayMs={2000 + (index * 500)} // Stagger graph loading
                />
              </View>

              <View style={styles.tokenRight}>
                <Text style={styles.tokenValue}>
                  ${token.balanceInUSD ? formatUsdValue(token.balanceInUSD) : '0.000'}
                </Text>
                <Text style={styles.tokenAmount}>
                  {formatTokenAmount(token.balance)} {token.symbol || 'TOKEN'}
                </Text>
              </View>

              {/* Abstract Separator */}
              {!isLast && (
                <View style={styles.tokenSeparator} />
              )}
            </TouchableOpacity>
          </Animated.View>
        </PanGestureHandler>
      </View>
    );
  });

  SwipeableTokenItem.displayName = 'SwipeableTokenItem';

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.background }}>
      <Animated.View style={[{ flex: 1, overflow: 'hidden' }, screenTransformStyle]}>
        <SafeAreaView style={styles.container}>
          {/* Background Image with Fade Effect */}
          <View style={styles.backgroundContainer}>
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
            />
          </View>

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
              <Text style={styles.netWorthLabel}>Net Worth</Text>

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
                <Text style={styles.depositButtonText}>Deposit</Text>
              </TouchableOpacity>
            </View>

            {/* Send and Receive Buttons */}
            <View style={[styles.actionButtonsRow, { marginTop: 40, marginBottom: 8 }]}>
              <TouchableOpacity style={styles.actionButton} onPress={handleSendPress}>
                <View style={styles.actionButtonIcon}>
                  <Icons.SendIdle width={20} height={20} color={COLORS.brandPrimary} />
                </View>
                <Text style={styles.actionButtonText}>Send</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.actionButton} onPress={handleReceivePress}>
                <View style={styles.actionButtonIcon}>
                  <Icons.ReceiveIcon width={20} height={20} color={COLORS.greyMid} />
                </View>
                <Text style={styles.actionButtonText}>Receive</Text>
              </TouchableOpacity>
            </View>

            {/* Additional Tokens from Birdeye */}
            {visibleBirdeyeTokens.length > 0 ? (
              <View style={styles.additionalTokensSection}>
                <Text style={styles.additionalTokensTitle}>All Holdings</Text>

                <View style={styles.tokensContainer}>
                  {visibleBirdeyeTokens.map((token, index) => (
                    <SwipeableTokenItem
                      key={token.address || index}
                      token={token}
                      index={index}
                      isLast={index === visibleBirdeyeTokens.length - 1}
                    />
                  ))}
                </View>

                {/* Manage Tokens Button - Only show when tokens exist */}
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
                  <Text style={styles.manageTokensText}>Manage tokens</Text>
                </TouchableOpacity>
              </View>
            ) : (
              /* Empty Wallet State */
              <View style={styles.emptyWalletContainer}>
                <View style={styles.emptyWalletImageContainer}>
                  <Image 
                    source={PlutoImage2} 
                    style={styles.emptyWalletImage} 
                    resizeMode="contain" 
                  />
                </View>
                <Text style={styles.emptyWalletTitle}>Your wallet is empty</Text>
                <Text style={styles.emptyWalletDescription}>
                  Looks like you haven't added any tokens to your wallet yet. 
                  Tap the button below to deposit funds and start your crypto journey.
                </Text>
                <TouchableOpacity
                  style={styles.emptyWalletButton}
                  onPress={handleDeposit}
                  activeOpacity={0.7}
                >
                  <LinearGradient
                    colors={[COLORS.brandPrimary, '#AA29FF']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.emptyWalletButtonGradient}
                  >
                    <Icons.SolanaDot width={18} height={18} color={COLORS.white} />
                    <Text style={styles.emptyWalletButtonText}>Deposit SOL</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </Animated.View>

      {/* Manage Tokens Drawer */}
      <ManageTokensDrawer
        visible={isManageTokensVisible}
        onClose={() => setIsManageTokensVisible(false)}
        tokens={birdeyeData.tokens || []}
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

      {/* Send Modal */}
      <TransferBalanceButton
        showOnlyTransferButton={true}
        showCustomWalletInput={true}
        buttonLabel="Send"
        externalModalVisible={isSendModalVisible}
        externalSetModalVisible={setIsSendModalVisible}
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