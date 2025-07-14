import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useNavigation, CommonActions } from '@react-navigation/native';
import styles from './styles';
import COLORS from '@/assets/colors';
import { TokenInfo } from '@/modules/data-module/types/tokenTypes';
import { fetchTokenPrice } from '@/modules/data-module/services/tokenService';
import { formatUsdValue } from '@/modules/data-module/utils/tokenUtils';

interface WithdrawModalProps {
  visible: boolean;
  onClose: () => void;
  onWithdraw: (amount: string, token: TokenInfo) => Promise<boolean>;
  isProcessingWithdraw: boolean;
  selectedWithdrawToken: TokenInfo;
  onSelectWithdrawToken: (token: TokenInfo) => void;
  onOpenTokenSelection: () => void;
  balance: number;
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

const WithdrawModal: React.FC<WithdrawModalProps> = ({
  visible,
  onClose,
  onWithdraw,
  isProcessingWithdraw,
  selectedWithdrawToken,
  onOpenTokenSelection,
  balance,
  tokenImages,
}) => {
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [tokenPrice, setTokenPrice] = useState<number | null>(null);
  const [isLoadingPrice, setIsLoadingPrice] = useState(false);

  // Function to calculate USD value
  const calculateUsdValue = useCallback((amount: string, price: number | null) => {
    if (!price || !amount || isNaN(parseFloat(amount))) {
      return '$0.00';
    }

    const numericAmount = parseFloat(amount);
    const usdValue = numericAmount * price;
    return formatUsdValue(numericAmount, price);
  }, []);

  // Function to get numeric USD value for validation
  const getUsdValue = useCallback((amount: string, price: number | null): number => {
    if (!price || !amount || isNaN(parseFloat(amount))) {
      return 0;
    }
    const numericAmount = parseFloat(amount);
    return numericAmount * price;
  }, []);

  // Fetch token price when token changes
  useEffect(() => {
    const fetchPrice = async () => {
      if (!selectedWithdrawToken) return;

      setIsLoadingPrice(true);
      try {
        const price = await fetchTokenPrice(selectedWithdrawToken);
        setTokenPrice(price);
      } catch (error) {
        console.error('Error fetching token price:', error);
        setTokenPrice(null);
      } finally {
        setIsLoadingPrice(false);
      }
    };

    fetchPrice();
  }, [selectedWithdrawToken]);

  const handleKeypadPress = useCallback((key: string) => {
    if (key === 'backspace') {
      setWithdrawAmount(prev => prev.slice(0, -1));
    } else if (key === '.') {
      setWithdrawAmount(prev => prev.includes('.') ? prev : prev + key);
    } else {
      setWithdrawAmount(prev => (prev === '0' && key !== '.') ? key : prev + key);
    }
  }, []);

  const navigation = useNavigation();

  const handleWithdraw = async () => {
    try {
      const success = await onWithdraw(withdrawAmount, selectedWithdrawToken);
      if (success) {
        handleClose();
        // Navigate back to wallet screen after successful withdrawal
        navigation.dispatch(
          CommonActions.navigate({
            name: 'MainTabs',
            params: {
              screen: 'Home',
            },
          })
        );
      }
      // If withdrawal failed, stay on current screen - error is already shown by the withdraw function
    } catch (error) {
      console.error('Withdrawal error in modal:', error);
      // Stay on current screen for errors
    }
  };

  const handleClose = () => {
    setWithdrawAmount('');
    onClose();
  };

  // Updated validation logic to check USDC equivalent
  const withdrawAmountNum = parseFloat(withdrawAmount) || 0;
  const usdEquivalent = getUsdValue(withdrawAmount, tokenPrice);
  const isValidAmount = withdrawAmountNum > 0 && usdEquivalent <= balance && usdEquivalent > 0;
  const exceedsBalance = withdrawAmountNum > 0 && usdEquivalent > balance;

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
            <Text style={styles.headerTitle}>Withdraw From Pluto Perps</Text>
            <View style={{ width: 40 }} />
          </View>

          {/* Amount and Token Display */}
          <View style={styles.amountSection}>
            <View style={styles.amountContainer}>
              <Text style={styles.amountNumber}>
                {withdrawAmount || '0'}
              </Text>
              <Text style={styles.tokenSymbol}>
                {selectedWithdrawToken.symbol}
              </Text>
            </View>

            {/* USD Conversion Display */}
            <View style={styles.usdConversionContainer}>
              {isLoadingPrice ? (
                <ActivityIndicator size="small" color={COLORS.greyMid} />
              ) : (
                <Text style={[
                  styles.usdConversionText,
                  exceedsBalance && { color: COLORS.errorRed }
                ]}>
                  {calculateUsdValue(withdrawAmount, tokenPrice)}
                </Text>
              )}
            </View>

            {/* Balance Display */}
            <Text style={styles.balanceText}>
              Available Balance: {(balance || 0).toFixed(2)} USDC
            </Text>

            {/* Token Selector */}
            <TouchableOpacity
              style={styles.tokenSelector}
              onPress={onOpenTokenSelection}
            >
              <TokenIcon
                tokenName={selectedWithdrawToken.symbol}
                size={24}
                style={{ marginRight: 8 }}
                tokenImages={tokenImages}
              />
              <Text style={styles.tokenSelectorText}>
                {selectedWithdrawToken.symbol}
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
              {isValidAmount ? (
                <TouchableOpacity
                  style={[
                    styles.depositActionButton,
                    isProcessingWithdraw && { opacity: 0.7 }
                  ]}
                  onPress={handleWithdraw}
                  disabled={isProcessingWithdraw}
                >
                  {isProcessingWithdraw ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <Text style={styles.depositActionButtonText}>
                      Withdraw
                    </Text>
                  )}
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.minimumButton, { opacity: 0.5 }]}
                  disabled={true}
                >
                  <Text style={styles.minimumButtonText}>
                    {withdrawAmountNum === 0 ? 'Enter Amount' :
                      exceedsBalance ? 'Insufficient Balance' :
                        !tokenPrice ? 'Loading Price...' : 'Enter Amount'}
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

export default WithdrawModal; 