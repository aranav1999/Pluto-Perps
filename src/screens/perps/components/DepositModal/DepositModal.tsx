import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from 'react-native';
import styles from './styles';
import COLORS from '@/assets/colors';

interface DepositModalProps {
  visible: boolean;
  onClose: () => void;
  hasUserAccount: boolean;
  onDeposit: (amount: string) => void;
  isProcessingDeposit: boolean;
  selectedToken: string;
  onSelectToken: (token: string) => void;
  onOpenTokenSelection: () => void;
  walletBalances: Record<string, { balance: string; usdValue: number }>;
  tokenImages: Record<string, string>;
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

const DepositModal: React.FC<DepositModalProps> = ({
  visible,
  onClose,
  hasUserAccount,
  onDeposit,
  isProcessingDeposit,
  selectedToken,
  onOpenTokenSelection,
  walletBalances,
  tokenImages,
}) => {
  const [depositAmount, setDepositAmount] = useState('');

  const handleKeypadPress = useCallback((key: string) => {
    if (key === 'backspace') {
      setDepositAmount(prev => prev.slice(0, -1));
    } else if (key === '.') {
      setDepositAmount(prev => prev.includes('.') ? prev : prev + key);
    } else {
      setDepositAmount(prev => (prev === '0' && key !== '.') ? key : prev + key);
    }
  }, []);

  const handleMinimumAmount = () => {
    setDepositAmount('10');
  };

  const handleDeposit = () => {
    onDeposit(depositAmount);
    handleClose();
  };

  const handleClose = () => {
    setDepositAmount('');
    onClose();
  };

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={handleClose}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={handleClose} style={styles.backButton}>
              <Text style={styles.backButtonText}>←</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Deposit Into Pluto Perps</Text>
            <View style={{ width: 40 }} />
          </View>

          {/* Amount and Token Display */}
          <View style={styles.amountSection}>
            <View style={styles.amountContainer}>
              <Text style={styles.amountNumber}>
                {depositAmount || '0'}
              </Text>
              <Text style={styles.tokenSymbol}>
                {selectedToken === 'Solana' ? 'SOL' : selectedToken}
              </Text>
            </View>

            {/* Balance Display */}
            <Text style={styles.balanceText}>
              Balance: {walletBalances[selectedToken]?.balance || '0.00 ' + (selectedToken === 'Solana' ? 'SOL' : selectedToken)}
            </Text>

            {/* Token Selector */}
            <TouchableOpacity
              style={styles.tokenSelector}
              onPress={onOpenTokenSelection}
            >
              <TokenIcon
                tokenName={selectedToken}
                size={24}
                style={{ marginRight: 8 }}
                tokenImages={tokenImages}
              />
              <Text style={styles.tokenSelectorText}>
                {selectedToken === 'Solana' ? 'SOL' : selectedToken}
              </Text>
              <Text style={styles.dropdownIcon}>▼</Text>
            </TouchableOpacity>
          </View>

          {/* Numeric Keypad */}
          <View style={styles.keypad}>
            <View style={styles.keypadRow}>
              {['1', '2', '3'].map((key) => (
                <TouchableOpacity
                  key={key}
                  style={styles.keypadButton}
                  onPress={() => handleKeypadPress(key)}
                >
                  <Text style={styles.keypadText}>{key}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.keypadRow}>
              {['4', '5', '6'].map((key) => (
                <TouchableOpacity
                  key={key}
                  style={styles.keypadButton}
                  onPress={() => handleKeypadPress(key)}
                >
                  <Text style={styles.keypadText}>{key}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.keypadRow}>
              {['7', '8', '9'].map((key) => (
                <TouchableOpacity
                  key={key}
                  style={styles.keypadButton}
                  onPress={() => handleKeypadPress(key)}
                >
                  <Text style={styles.keypadText}>{key}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.keypadRow}>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('.')}
              >
                <Text style={styles.keypadText}>.</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('0')}
              >
                <Text style={styles.keypadText}>0</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keypadButton}
                onPress={() => handleKeypadPress('backspace')}
              >
                <Text style={styles.keypadText}>←</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Action Button with Curve Effect */}
          <View style={styles.bottomSection}>
            <View style={styles.actionContainer}>
              {!hasUserAccount && (
                <Text style={styles.feeNotice}>
                  A $5 refundable deposit will be charged for perps account.
                </Text>
              )}

              {parseFloat(depositAmount) >= 10 ? (
                <TouchableOpacity
                  style={[
                    styles.depositActionButton,
                    isProcessingDeposit && { opacity: 0.7 }
                  ]}
                  onPress={handleDeposit}
                  disabled={isProcessingDeposit}
                >
                  {isProcessingDeposit ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <Text style={styles.depositActionButtonText}>
                      {!hasUserAccount ? `Create Account & Deposit` : `Deposit`}
                    </Text>
                  )}
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={styles.minimumButton}
                  onPress={handleMinimumAmount}
                >
                  <Text style={styles.minimumButtonText}>
                    Minimum $10
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default DepositModal; 