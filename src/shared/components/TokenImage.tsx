import React, { useState, useMemo } from 'react';
import { View, Image } from 'react-native';
import { SvgUri } from 'react-native-svg';
import { TOKEN_IMAGES } from '@/shared/config/tokenMaps';

interface TokenImageProps {
  symbol: string;
  size: number;
  style?: any;
  tokenAddress?: string; // Kept for potential future use, but symbol is primary
}

const TokenImage: React.FC<TokenImageProps> = ({
  symbol,
  size,
  style,
}) => {
  const [hasError, setHasError] = useState(false);

  const imageUrl = useMemo(() => {
    // Perform a direct lookup using the provided, cleaned symbol
    const img = TOKEN_IMAGES[symbol];

    // Fallback to SOL if no image is found
    return img || 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png';
  }, [symbol]);

  if (hasError) {
    return (
      <View
        style={[
          style,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: '#2C2C2E',
            justifyContent: 'center',
            alignItems: 'center',
          },
        ]}
      >
        <Image
          source={{ uri: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png' }}
          style={{ width: size * 0.8, height: size * 0.8 }}
        />
      </View>
    );
  }

  const isSvg = imageUrl.endsWith('.svg');

  return isSvg ? (
    <SvgUri
      uri={imageUrl}
      width={size}
      height={size}
      style={style}
      onError={() => setHasError(true)}
    />
  ) : (
    <Image
      source={{ uri: imageUrl }}
      style={[
        style,
        {
          width: size,
          height: size,
          borderRadius: style?.borderRadius !== undefined ? style.borderRadius : size / 2,
        },
      ]}
      onError={() => setHasError(true)}
    />
  );
};

export default TokenImage; 