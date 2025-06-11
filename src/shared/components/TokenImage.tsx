import React, { useState, useEffect } from 'react';
import { Image, View, Text, StyleSheet } from 'react-native';
import { getTokenImageUri, getFallbackTokenIcon } from '@/shared/utils/tokenImageService';
import { getTokenImageFromBirdeye } from '@/shared/services/birdeyeBulkTokenService';
import COLORS from '@/assets/colors';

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