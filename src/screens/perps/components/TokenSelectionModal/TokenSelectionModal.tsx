import React from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  Image,
} from 'react-native';
import styles from './styles';

interface TokenSelectionModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectToken: (token: string) => void;
  walletBalances: Record<string, { balance: string; usdValue: number }>;
  tokenImages: Record<string, string>;
  title?: string;
  isWithdraw?: boolean;
  availableBalance?: number;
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
  tokenImages: Record<string, string>;
}) => {
  const imageUrl = tokenImages[tokenName];
  const fallbackColors = {
    'Solana': '#9945FF',
    'USDC': '#2775CA',
    'SEND': '#4A90E2',
    'Credit / Debit Card': '#666666',
  };

  if (imageUrl) {
    return (
      <View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }, style]}>
        <Image
          source={{ uri: imageUrl }}
          style={{ width: size, height: size }}
          resizeMode="cover"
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
}) => {
  const handleSelectToken = (token: string) => {
    onSelectToken(token);
    onClose();
  };

  const getTokenOptions = () => {
    if (isWithdraw) {
      // For withdraw, only show Solana and USDC
      return ['Solana', 'USDC'];
    } else {
      // For deposit, show all tokens including Credit/Debit Card
      return ['Solana', 'USDC', 'SEND', 'Credit / Debit Card'];
    }
  };

  const getBalanceDisplay = (tokenName: string) => {
    if (isWithdraw) {
      return {
        amount: `Available: $${availableBalance.toFixed(2)}`,
        usd: '',
      };
    } else {
      return {
        amount: walletBalances[tokenName]?.balance || `0.00 ${tokenName === 'Solana' ? 'SOL' : tokenName}`,
        usd: `$${walletBalances[tokenName]?.usdValue?.toFixed(2) || '0.00'}`,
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
            {getTokenOptions().map((tokenName) => {
              const balance = getBalanceDisplay(tokenName);
              
              return (
                <TouchableOpacity
                  key={tokenName}
                  style={styles.tokenOption}
                  onPress={() => handleSelectToken(tokenName)}
                >
                  <View style={styles.tokenInfo}>
                    <TokenIcon tokenName={tokenName} size={40} style={{ marginRight: 12 }} tokenImages={tokenImages} />
                    <Text style={styles.tokenName}>{tokenName}</Text>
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