import React, { useState, useEffect } from 'react';
import { Image, View, Text, StyleSheet } from 'react-native';
import { getTokenImageUri, getFallbackTokenIcon } from '@/shared/utils/tokenImageService';
import { getTokenImageFromBirdeye } from '@/shared/services/birdeyeBulkTokenService';
import COLORS from '@/assets/colors';

// Hardcoded token images for supported markets
const HARDCODED_TOKEN_IMAGES: Record<string, string> = {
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

interface TokenImageProps {
  tokenAddress: string;
  symbol: string;
  size?: number;
  style?: any;
}

const TokenImage: React.FC<TokenImageProps> = ({
  tokenAddress,
  symbol,
  size = 32,
  style,
}) => {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    loadTokenImage();
  }, [tokenAddress, symbol]);

  const loadTokenImage = async () => {
    setLoading(true);
    setError(false);

    try {
      // Check hardcoded images first
      if (tokenAddress && HARDCODED_TOKEN_IMAGES[symbol]) {
        setImageUri(HARDCODED_TOKEN_IMAGES[symbol]);
      } else {
        // Try Birdeye bulk service first (faster and more reliable)
        let uri: string | null = null;

        if (tokenAddress) {
          uri = await getTokenImageFromBirdeye(tokenAddress);
        }

        // Fallback to original service if Birdeye fails
        if (!uri) {
          uri = await getTokenImageUri(tokenAddress, symbol);
        }

        setImageUri(uri);
      }
    } catch (err) {
      console.warn('Failed to load token image:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const handleImageError = () => {
    setError(true);
    setImageUri(null);
  };

  const containerStyle = [
    styles.container,
    { width: size, height: size, borderRadius: size / 2 },
    style,
  ];

  // Show loading state
  if (loading) {
    return (
      <View style={[containerStyle, styles.loading]}>
        <View style={[styles.loadingIndicator, { width: size * 0.4, height: size * 0.4 }]} />
      </View>
    );
  }

  // Show token image if available and no error
  if (imageUri && !error) {
    return (
      <Image
        source={{ uri: imageUri }}
        style={containerStyle}
        onError={handleImageError}
        resizeMode="cover"
      />
    );
  }

  // Show fallback image
  const fallbackUri = getFallbackTokenIcon(symbol);
  return (
    <Image
      source={{ uri: fallbackUri }}
      style={containerStyle}
      resizeMode="cover"
    />
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: COLORS.lighterBackground,
  },
  loading: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.greyBorderdark,
  },
  loadingIndicator: {
    backgroundColor: COLORS.greyMid,
    borderRadius: 2,
    opacity: 0.6,
  },
});

export default TokenImage; 