import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Image,
  Animated,
  Dimensions,
  PanResponder,
  StatusBar,
  ImageBackground,
  Alert,
} from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import LottieView from 'lottie-react-native';
import QRCodeStyled from 'react-native-qrcode-styled';
import { captureRef } from 'react-native-view-shot';
import Share from 'react-native-share';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { styles } from './PnLSummaryModal.styles';

interface Position {
  marketIndex: number;
  market: string;
  direction: 'LONG' | 'SHORT';
  leverage: number;
  collateral: number;
  entryPrice: number;
  currentPrice: number;
  pnlValue: number;
  pnlPercentage: number;
  takeProfitPrice: number | null;
  stopLossPrice: number | null;
  liquidationPrice: number;
  baseAssetAmount: number;
  notionalValue: number;
}

interface PnLSummaryModalProps {
  isVisible: boolean;
  position: Position | null;
  onClose: () => void;
  formatUsd: (value: number) => string;
  getProfitColor: (value: number) => string;
  getProfitPrefix: (value: number) => string;
}

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

// Token image mapping (reused from PerpPositionCard)
const getTokenImageUrl = (tokenSymbol: string): string => {
  const tokenImages: Record<string, string> = {
    'BTC': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E/logo.png',
    'SOL': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
    'ETH': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/2FPyTwcZLUg1MDrwsyoP4D6s1tM7hAkHYRjkNb5w6Pxk/logo.png',
    'SUI': 'https://pbs.twimg.com/profile_images/1928528183466373120/4xpp6RSr_400x400.jpg',
    'WIF': 'https://dd.dexscreener.com/ds-data/tokens/solana/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm.png',
    'TAO': 'https://s2.coinmarketcap.com/static/img/coins/64x64/22974.png',
    'XRP': 'https://pbs.twimg.com/profile_images/1864533793945640960/7aJUzLpc_400x400.jpg',
    'BNB': 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/9gP2kCy3wA1ctvYWQk75guqXuHfrEomqydHLtcTCqiLa/logo.png',
    '1MBONK': 'https://arweave.net/hQiPZOsRZXGXBJd_82PhVdlM_hACsT_q6wqwf5cSY7I',
    'HYPE': 'https://pbs.twimg.com/profile_images/1646991609416806408/vKLEZxhh_400x400.png'
  };
  return tokenImages[tokenSymbol] || tokenImages['SOL'];
};

const PnLSummaryModalComponent: React.FC<PnLSummaryModalProps> = ({
  isVisible,
  position,
  onClose,
  formatUsd,
  getProfitColor,
  getProfitPrefix,
}) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const slideAnim = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const confettiRef = useRef<LottieView>(null);
  const cardRef = useRef<View>(null);

  // Simple confetti effect using scale animation
  const confettiScale = useRef(new Animated.Value(0)).current;

  const [showContent, setShowContent] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);


  // Pan responder for swipe-to-dismiss
  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, gestureState) => {
      return Math.abs(gestureState.dy) > 10;
    },
    onPanResponderMove: (_, gestureState) => {
      if (gestureState.dy > 0) {
        slideAnim.setValue(gestureState.dy);
      }
    },
    onPanResponderRelease: (_, gestureState) => {
      if (gestureState.dy > 100) {
        handleClose();
      } else {
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      }
    },
  });

  // Handle modal animations
  useEffect(() => {
    if (isVisible && position) {
      // ✅ NEW: Add delay to ensure DOM is ready and other modals are dismissed
      const showTimer = setTimeout(() => {
        setShowContent(true);

        // Entrance animation
        Animated.parallel([
          Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
          }),
          Animated.spring(scaleAnim, {
            toValue: 1,
            tension: 80,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.spring(slideAnim, {
            toValue: 0,
            tension: 80,
            friction: 8,
            useNativeDriver: true,
          }),
        ]).start();

        // Trigger haptic feedback
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

        // ✅ IMPROVED: Trigger confetti animation for positive PnL with better timing
        if (position.pnlValue > 0) {
          const confettiTimer = setTimeout(() => {
            if (confettiRef.current && isVisible) { // ✅ Check if still visible
              confettiRef.current.play();
              // Also add the scale effect for extra celebration
              Animated.sequence([
                Animated.timing(confettiScale, {
                  toValue: 1.1,
                  duration: 200,
                  useNativeDriver: true,
                }),
                Animated.timing(confettiScale, {
                  toValue: 1,
                  duration: 200,
                  useNativeDriver: true,
                }),
              ]).start();
            }
          }, 600); // ✅ Increased delay to ensure modal is fully visible

          // ✅ NEW: Clear timer on cleanup
          return () => {
            clearTimeout(confettiTimer);
          };
        }
      }, 100); // ✅ Small delay to ensure other UI elements are settled

      // ✅ NEW: Clear show timer on cleanup
      return () => {
        clearTimeout(showTimer);
      };
    } else {
      setShowContent(false);
    }
  }, [isVisible, position?.marketIndex, position?.pnlValue]); // ✅ OPTIMIZED: Only depend on essential position values

  const handleClose = () => {
    // ✅ IMPROVED: Faster close animation
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 0.9,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: SCREEN_HEIGHT,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
    });
  };

  const handleShare = async () => {
    if (!cardRef.current || isSharing) return;

    setIsSharing(true);
    setIsCapturing(true); // Hide UI elements during capture

    try {
      // Small delay to ensure UI elements are hidden
      await new Promise(resolve => setTimeout(resolve, 100));

      const uri = await captureRef(cardRef.current, {
        format: 'png',
        quality: 1.0,
        result: 'tmpfile',
        // Don't set backgroundColor to avoid white corners issue
      });

      const shareOptions = {
        title: 'My Trading Performance',
        message: `Check out my ${position?.direction} position on ${position?.market}! 📈`,
        url: `file://${uri}`,
        type: 'image/png',
        theme: 'dark',
      };

      await Share.open(shareOptions);
    } catch (error) {
      console.log('Error sharing:', error);
      if (error && typeof error === 'object' && 'message' in error && error.message !== 'User did not share') {
        Alert.alert('Share Error', 'Unable to share image. Please try again.');
      }
    } finally {
      setIsSharing(false);
      setIsCapturing(false); // Show UI elements again
    }
  };

  if (!position || !showContent) {
    return null;
  }

  // ✅ REMOVED: Debug logging that was causing excessive re-render logs

  const isPositivePnL = position.pnlValue > 0;
  const tokenImageUri = getTokenImageUrl(position.market);
  const ArrowIcon = position.direction === 'LONG' ? Icons.LongArrow : Icons.ShortArrow;
  const directionColor = position.direction === 'LONG' ? COLORS.successGreen : COLORS.errorRed;

  return (
    <Modal
      visible={isVisible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* Background overlay */}
      <Animated.View
        style={[
          styles.overlay,
          {
            opacity: fadeAnim,
          },
        ]}
      >
        <BlurView intensity={20} tint="dark" style={styles.blurOverlay} />

        {/* Confetti animation for positive PnL */}
        {isPositivePnL && (
          <LottieView
            ref={confettiRef}
            source={require('@/assets/animation/confetti on transparent background.json')}
            style={styles.confetti}
            loop={false}
            speed={1.2}
          />
        )}

        {/* Main card */}
        <Animated.View
          ref={cardRef}
          style={[
            styles.cardContainer,
            isCapturing && styles.cardContainerCapture,
            {
              opacity: fadeAnim,
              transform: [
                { scale: scaleAnim },
                { translateY: slideAnim },
              ],
            },
          ]}
          {...panResponder.panHandlers}
        >
          <ImageBackground
            source={require('@/assets/images/PnL_Card_bg.png')}
            style={[styles.card, isCapturing && styles.cardCapture]}
            imageStyle={isCapturing ? styles.cardBackgroundImageCapture : styles.cardBackgroundImage}
          >
            {/* Close button - hide during capture */}
            {!isCapturing && (
              <TouchableOpacity style={styles.closeButton} onPress={handleClose}>
                <Icons.CloseIcon size={20} color="rgba(255, 255, 255, 0.7)" />
              </TouchableOpacity>
            )}

            {/* Share button - hide during capture */}
            {!isCapturing && (
              <TouchableOpacity
                style={styles.shareButton}
                onPress={handleShare}
                disabled={isSharing}
              >
                <Icons.ShareIdle
                  width={20}
                  height={20}
                  color={isSharing ? "rgba(255, 255, 255, 0.4)" : "rgba(255, 255, 255, 0.7)"}
                />
              </TouchableOpacity>
            )}

            {/* Header with token info */}
            <View style={styles.header}>
              <View style={styles.tokenContainer}>
                <View style={styles.tokenImageContainer}>
                  {tokenImageUri ? (
                    <Image
                      source={{ uri: tokenImageUri }}
                      style={styles.tokenImage}
                    />
                  ) : (
                    <View style={styles.tokenImagePlaceholder}>
                      <Text style={styles.tokenImageText}>
                        {position.market.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={styles.tokenSymbol}>
                  {position.market} {position.direction}
                </Text>
              </View>
            </View>

            {/* Main PnL display */}
            <View style={styles.pnlContainer}>
              <View style={styles.pnlRow}>
                <Text
                  style={[
                    styles.pnlValue,
                    {
                      color: isPositivePnL ? '#00FF87' : '#FF453A',
                    }
                  ]}
                >
                  {isPositivePnL ? '+' : ''}${Math.abs(position.pnlValue || 0).toFixed(2)}
                </Text>
              </View>
            </View>

            {/* Price details */}
            <View style={styles.priceDetails}>
              <View style={styles.priceColumn}>
                <Text style={styles.priceLabel}>Entry Price</Text>
                <Text style={styles.priceValue}>${position.entryPrice.toFixed(2)}</Text>
              </View>
              <View style={styles.priceColumn}>
                <Text style={styles.priceLabel}>Exit Price</Text>
                <Text style={styles.priceValue}>${position.currentPrice.toFixed(2)}</Text>
              </View>
            </View>

            {/* Footer branding */}
            <View style={styles.footer}>
              <View style={styles.brandContainer}>
                <Image
                  source={require('@/assets/images/PlutoLogo.png')}
                  style={styles.logoImage}
                  resizeMode="contain"
                />
                <View style={styles.brandTextContainer}>
                  <Text style={styles.brandTitle}>Pluto</Text>
                  <Text style={styles.brandSubtitle}>plutomobile.app</Text>
                </View>
              </View>

              {/* QR Code */}
              <View style={styles.qrContainer}>
                <View style={styles.qrCode}>
                  <QRCodeStyled
                    data="https://plutomobile.app/"
                    style={{
                      width: 44,
                      height: 44,
                      backgroundColor: '#FFFFFF', // Always keep white background for readability
                      padding: 1
                    }}
                    pieceSize={1.8}
                    pieceBorderRadius={0.3}
                    isPiecesGlued
                    color={'#000000'}
                  />
                </View>
              </View>
            </View>

            {/* Swipe indicator - hide during capture */}
            {!isCapturing && (
              <View style={styles.swipeIndicator}>
                <View style={styles.swipeHandle} />
              </View>
            )}
          </ImageBackground>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

// ✅ OPTIMIZED: Memoized to prevent unnecessary re-renders
export const PnLSummaryModal = React.memo(PnLSummaryModalComponent, (prevProps, nextProps) => {
  // Only re-render if visibility or position data actually changed
  return (
    prevProps.isVisible === nextProps.isVisible &&
    prevProps.position?.marketIndex === nextProps.position?.marketIndex &&
    prevProps.position?.pnlValue === nextProps.position?.pnlValue &&
    prevProps.position?.leverage === nextProps.position?.leverage &&
    prevProps.position?.market === nextProps.position?.market &&
    prevProps.position?.direction === nextProps.position?.direction &&
    prevProps.position?.entryPrice === nextProps.position?.entryPrice &&
    prevProps.position?.currentPrice === nextProps.position?.currentPrice
  );
});