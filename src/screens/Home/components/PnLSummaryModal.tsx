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
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import LottieView from 'lottie-react-native';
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

export const PnLSummaryModal: React.FC<PnLSummaryModalProps> = ({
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
  
  // Simple confetti effect using scale animation
  const confettiScale = useRef(new Animated.Value(0)).current;

  const [showContent, setShowContent] = useState(false);

  // Auto-dismiss timer
  const autoDismissTimer = useRef<NodeJS.Timeout | null>(null);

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
      setShowContent(true);
      
      // Entrance animation
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }),
      ]).start();

      // Trigger confetti animation for positive PnL
      if (position.pnlValue > 0) {
        setTimeout(() => {
          confettiRef.current?.play();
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
        }, 500);
      }

      // Auto-dismiss after 8 seconds
      autoDismissTimer.current = setTimeout(() => {
        handleClose();
      }, 8000);

    } else {
      setShowContent(false);
    }

    return () => {
      if (autoDismissTimer.current) {
        clearTimeout(autoDismissTimer.current);
      }
    };
  }, [isVisible, position]);

  const handleClose = () => {
    if (autoDismissTimer.current) {
      clearTimeout(autoDismissTimer.current);
    }

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 0.8,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: SCREEN_HEIGHT,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
    });
  };

  if (!position || !showContent) {
    return null;
  }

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
          style={[
            styles.cardContainer,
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
          <LinearGradient
            colors={[
              'rgba(20, 25, 40, 0.85)',
              'rgba(30, 35, 50, 0.90)',
              'rgba(25, 30, 45, 0.85)',
            ]}
            style={styles.card}
          >
            {/* Close button */}
            <TouchableOpacity style={styles.closeButton} onPress={handleClose}>
              <Icons.CloseIcon size={20} color="rgba(255, 255, 255, 0.7)" />
            </TouchableOpacity>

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
                  {position.market} {position.direction} {position.leverage}x
                </Text>
                <ArrowIcon width={20} height={20} color={directionColor} />
              </View>
            </View>

            {/* Main PnL display */}
            <Animated.View 
              style={[
                styles.pnlContainer,
                { transform: [{ scale: confettiScale }] }
              ]}
            >
              <Text
                style={[
                  styles.pnlPercentage,
                  { color: getProfitColor(position.pnlValue) }
                ]}
              >
                {getProfitPrefix(position.pnlValue)}{Math.abs(position.pnlPercentage).toFixed(2)}%
              </Text>
              <Text
                style={[
                  styles.pnlValue,
                  { color: getProfitColor(position.pnlValue) }
                ]}
              >
                {getProfitPrefix(position.pnlValue)}{formatUsd(Math.abs(position.pnlValue))}
              </Text>
            </Animated.View>

            {/* Price details */}
            <View style={styles.priceDetails}>
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>Entry Price</Text>
                <Text style={styles.priceValue}>{formatUsd(position.entryPrice)}</Text>
              </View>
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>Current Price</Text>
                <Text style={styles.priceValue}>{formatUsd(position.currentPrice)}</Text>
              </View>
            </View>

            {/* QR Code removed as requested */}

            {/* Footer branding */}
            <View style={styles.footer}>
              <Image
                source={require('@/assets/images/PlutoLogo.png')}
                style={styles.logoImage}
                resizeMode="contain"
              />
              <Text style={styles.footerText}>plutomobile.app</Text>
            </View>

            {/* Swipe indicator */}
            <View style={styles.swipeIndicator}>
              <View style={styles.swipeHandle} />
            </View>
          </LinearGradient>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};