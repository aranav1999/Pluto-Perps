import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  Image,
} from 'react-native';
import styles from './styles';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { formatPriceWithSubscript } from '@/shared/utils/priceFormatting';

interface TokenSelectionModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectToken: (token: TokenInfo) => void;
  walletBalances: Record<string, { balance: string; usdValue: number }>;
  tokenImages: Record<string, any>;
  title?: string;
  isWithdraw?: boolean;
  availableBalance?: number;
  tokenOptions: TokenInfo[];
}

// Component for token icon with fallback colors
const TokenIcon = ({
  tokenName,
  size = 20,
  style,
  tokenImages
}: {
  tokenName: string;
  size?: number;
  style?: any;
  tokenImages: Record<string, any>;
}) => {
  const [imageError, setImageError] = useState(false);
  const imageSource = tokenImages[tokenName];
  const fallbackColors = {
    'Solana': '#9945FF',
    'USDC': '#2775CA',
    'SEND': '#4A90E2',
    'Credit / Debit Card': '#666666',
  };

  if (imageSource && !imageError) {
    // Determine if it's a local image (object) or remote URL (string)
    const source = typeof imageSource === 'string'
      ? { uri: imageSource }
      : imageSource;

    return (
      <View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }, style]}>
        <Image
          source={source}
          style={{ width: size, height: size }}
          resizeMode="cover"
          onError={() => {
            console.warn(`Failed to load image for token ${tokenName}:`, imageSource);
            setImageError(true);
          }}
        />
      </View>
    );
  }

  // Fallback to colored circle
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: fallbackColors[tokenName as keyof typeof fallbackColors] || '#666666',
        },
        style,
      ]}
    />
  );
};

const TokenSelectionModal: React.FC<TokenSelectionModalProps> = ({
  visible,
  onClose,
  onSelectToken,
  walletBalances,
  tokenImages,
  title = 'Select Payment Method',
  isWithdraw = false,
  availableBalance = 0,
  tokenOptions,
}) => {
  const handleSelectToken = (token: TokenInfo) => {
    onSelectToken(token);
    onClose();
  };

  const getBalanceDisplay = (token: TokenInfo) => {
    if (isWithdraw) {
      return {
        amount: '',
        usd: '',
      };
    } else {
      return {
        amount: walletBalances[token.symbol]?.balance || `0.00 ${token.symbol}`,
        usd: formatPriceWithSubscript(walletBalances[token.symbol]?.usdValue || 0),
      };
    }
  };

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.closeButton}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Token Options */}
          <View style={styles.tokenList}>
            {tokenOptions.map((token) => {
              const balance = getBalanceDisplay(token);

              return (
                <TouchableOpacity
                  key={token.address}
                  style={styles.tokenOption}
                  onPress={() => handleSelectToken(token)}
                >
                  <View style={styles.tokenInfo}>
                    <TokenIcon tokenName={token.symbol} size={40} style={{ marginRight: 12 }} tokenImages={tokenImages} />
                    <Text style={styles.tokenName}>{token.name}</Text>
                  </View>
                  <View style={styles.tokenBalance}>
                    <Text style={styles.balanceAmount}>
                      {balance.amount}
                    </Text>
                    {balance.usd && (
                      <Text style={styles.balanceUsd}>
                        {balance.usd}
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default TokenSelectionModal; 