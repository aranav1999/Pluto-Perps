import React, { useState, useCallback, useEffect, useRef } from 'react';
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
import CustomToast from '@/shared/components/CustomToast';
import { parseSimulationError, getOperationMessages } from '../../utils/errorParsing';

interface DepositModalProps {
  visible: boolean;
  onClose: () => void;
  hasUserAccount: boolean;
  onDeposit: (amount: string, token: TokenInfo) => Promise<boolean>;
  isProcessingDeposit: boolean;
  selectedToken: TokenInfo;
  onSelectToken: (token: TokenInfo) => void;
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
  
  // Toast state
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastIsError, setToastIsError] = useState(false);
  const [toastIsSuccess, setToastIsSuccess] = useState(false);
  const [toastShowLoading, setToastShowLoading] = useState(false);

  // Ref to track if component is mounted and operation is in progress
  const isMountedRef = useRef(true);
  const operationInProgressRef = useRef(false);
  const timeoutRefs = useRef<NodeJS.Timeout[]>([]);
  const loadingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Cleanup timeouts when component unmounts or modal closes
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      // Clear all pending timeouts
      timeoutRefs.current.forEach(clearTimeout);
      timeoutRefs.current = [];
      if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
      }
    };
  }, []);

  // Reset state when modal visibility changes
  useEffect(() => {
    if (!visible) {
      // Clear timeouts and reset state when modal closes
      timeoutRefs.current.forEach(clearTimeout);
      timeoutRefs.current = [];
      if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
      }
      operationInProgressRef.current = false;
      hideToast();
      setDepositAmount('');
    } else {
      // Reset mounted ref when modal opens
      isMountedRef.current = true;
    }
  }, [visible]);

  // Safe setTimeout that tracks refs for cleanup
  const safeSetTimeout = useCallback((callback: () => void, delay: number) => {
    const timeoutId = setTimeout(() => {
      if (isMountedRef.current) {
        callback();
      }
      // Remove from tracking array
      timeoutRefs.current = timeoutRefs.current.filter(id => id !== timeoutId);
    }, delay);
    
    timeoutRefs.current.push(timeoutId);
    return timeoutId;
  }, []);

  const showToast = useCallback((message: string, isError: boolean = false, showLoading: boolean = false, isSuccess: boolean = false) => {
    if (!isMountedRef.current) return;
    
    console.log('🎯 showToast called with:', { message, isError, showLoading, isSuccess });
    setToastMessage(message);
    setToastIsError(isError);
    setToastShowLoading(showLoading);
    setToastIsSuccess(isSuccess);
    setToastVisible(true);
    console.log('🎯 Toast state should be updated now');
  }, []);

  const hideToast = useCallback(() => {
    if (!isMountedRef.current) return;
    
    console.log('🎯 hideToast called');
    setToastVisible(false);
    setToastShowLoading(false);
    setToastIsError(false);
    setToastIsSuccess(false);
  }, []);

  // Safety mechanism to clear loading states after maximum time
  const clearLoadingStatesAfterTimeout = useCallback(() => {
    if (loadingTimeoutRef.current) {
      clearTimeout(loadingTimeoutRef.current);
    }
    
    loadingTimeoutRef.current = setTimeout(() => {
      if (isMountedRef.current && (toastShowLoading || operationInProgressRef.current)) {
        console.log('⏰ Safety timeout: Force clearing all loading states');
        operationInProgressRef.current = false;
        hideToast();
        showToast('Operation completed. Please check your balance.', false, false, false);
      }
    }, 90000); // 90 second absolute maximum
  }, [toastShowLoading, hideToast, showToast]);

  const handleKeypadPress = useCallback((key: string) => {
    if (operationInProgressRef.current) return; // Prevent input during operation
    
    if (key === 'backspace') {
      setDepositAmount(prev => prev.slice(0, -1));
    } else if (key === '.') {
      setDepositAmount(prev => prev.includes('.') ? prev : prev + key);
    } else {
      setDepositAmount(prev => (prev === '0' && key !== '.') ? key : prev + key);
    }
  }, []);

  const handleMinimumAmount = () => {
    if (operationInProgressRef.current) return; // Prevent changes during operation
    setDepositAmount('10');
  };

  const navigation = useNavigation();

  const handleDeposit = async () => {
    if (isProcessingDeposit || toastShowLoading || operationInProgressRef.current) {
      console.log('⚠️ Deposit already in progress, ignoring request');
      return; // Prevent multiple simultaneous deposits
    }

    // Validate amount before starting
    const amount = parseFloat(depositAmount);
    if (isNaN(amount) || amount <= 0) {
      console.log('❌ Validation failed: Invalid amount');
      showToast('Please enter a valid amount', true, false, false);
      return;
    }

    // Check minimum amount for non-SOL tokens
    if (selectedToken.symbol !== 'SOL' && amount < 10) {
      console.log('❌ Validation failed: Amount below minimum');
      showToast('Minimum amount is $10', true, false, false);
      return;
    }

    console.log('✅ All validations passed, starting deposit operation');
    operationInProgressRef.current = true;
    const messages = getOperationMessages('deposit');
    
    // Add timeout mechanism to prevent infinite loading
    const timeoutId = safeSetTimeout(() => {
      if (isMountedRef.current && operationInProgressRef.current) {
        console.log('⏰ Deposit operation timeout - resetting loading state');
        operationInProgressRef.current = false;
        hideToast();
        showToast('Operation timed out. Please check your transaction and try again.', true, false, false);
      }
    }, 60000); // 60 second timeout
    
    // Activate safety mechanism for absolute maximum timeout
    clearLoadingStatesAfterTimeout();
    
    try {
      console.log('🚀 Starting deposit process...');
      
      // Clear any existing toast first, then show loading
      hideToast();
      safeSetTimeout(() => {
        if (isMountedRef.current && operationInProgressRef.current) {
          showToast(messages.processing, false, true, false);
          console.log('📱 Loading toast should be visible now');
        }
      }, 100); // Small delay to ensure state is cleared
      
      console.log('🔄 Calling onDeposit function...');
      const success = await onDeposit(depositAmount, selectedToken);
      console.log('📤 onDeposit completed with success value:', success);
      
      // Clear timeout since operation completed
      clearTimeout(timeoutId);
      
      // Check if component is still mounted and operation is still current
      if (!isMountedRef.current || !operationInProgressRef.current) {
        console.log('⚠️ Component unmounted or operation cancelled during deposit');
        return;
      }
      
      if (success === true) {
        console.log('✅ SUCCESS PATH: Showing success immediately');
        
        // Show success immediately - don't wait for balance refresh
        hideToast();
        safeSetTimeout(() => {
          if (isMountedRef.current) {
            console.log('🎉 Displaying success toast immediately');
            showToast(messages.success, false, false, true);
          }
        }, 200); // Ensure loading state is cleared before showing success
        
        // Close modal immediately and navigate - no delay
        safeSetTimeout(() => {
          if (isMountedRef.current) {
            console.log('🏠 Closing modal immediately and navigating home');
            handleClose();
            // Navigate back to wallet screen after successful deposit
            navigation.dispatch(
              CommonActions.navigate({
                name: 'MainTabs',
                params: {
                  screen: 'Home',
                },
              })
            );
          }
        }, 500); // Very brief delay just to show success toast, then close immediately
      } else {
        console.log('❌ FAILURE PATH: success value is not true, value:', success);
        // Clear loading toast first, then show error
        hideToast();
        safeSetTimeout(() => {
          if (isMountedRef.current && operationInProgressRef.current) {
            console.log('🚨 Displaying failure toast');
            showToast(messages.failed, true, false, false);
          }
        }, 200);
      }
    } catch (error) {
      console.error('❌ EXCEPTION PATH: Deposit error in modal:', error);
      
      // Clear timeout since operation completed (with error)
      clearTimeout(timeoutId);
      
      // Check if component is still mounted
      if (!isMountedRef.current || !operationInProgressRef.current) {
        console.log('⚠️ Component unmounted or operation cancelled during error handling');
        return;
      }
      
      // Clear loading toast first, then show parsed error
      hideToast();
      
      // Add delay to ensure loading state is cleared
      safeSetTimeout(() => {
        if (isMountedRef.current && operationInProgressRef.current) {
          const errorMessage = parseSimulationError(error, 'deposit');
          console.log('🎯 Parsed error message:', errorMessage);
          console.log('📱 About to show error toast with message:', errorMessage);
          showToast(errorMessage, true, false, false);
          console.log('📱 Error toast should be visible now');
        }
      }, 200);
    } finally {
      console.log('🔚 Deposit operation finished, cleaning up');
      operationInProgressRef.current = false;
    }
  };

  const handleClose = () => {
    // Only allow closing if no operation is in progress
    if (operationInProgressRef.current) {
      console.log('⚠️ Cannot close modal while operation is in progress');
      return;
    }
    
    setDepositAmount('');
    hideToast();
    // Clear all timeouts
    timeoutRefs.current.forEach(clearTimeout);
    timeoutRefs.current = [];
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
                {selectedToken.symbol}
              </Text>
            </View>

            {/* Balance Display */}
            <Text style={styles.balanceText}>
              Balance: {walletBalances[selectedToken.symbol]?.balance || '0.00 ' + selectedToken.symbol}
            </Text>

            {/* Token Selector */}
            <TouchableOpacity
              style={styles.tokenSelector}
              onPress={onOpenTokenSelection}
            >
              <TokenIcon
                tokenName={selectedToken.symbol}
                size={24}
                style={{ marginRight: 8 }}
                tokenImages={tokenImages}
              />
              <Text style={styles.tokenSelectorText}>
                {selectedToken.symbol}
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

              {selectedToken.symbol !== 'SOL' && parseFloat(depositAmount) < 10 ? (
                <TouchableOpacity
                  style={styles.minimumButton}
                  onPress={handleMinimumAmount}
                >
                  <Text style={styles.minimumButtonText}>
                    Minimum $10
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[
                    styles.depositActionButton,
                    (isProcessingDeposit || toastShowLoading) && { opacity: 0.7 }
                  ]}
                  onPress={handleDeposit}
                  disabled={isProcessingDeposit || toastShowLoading}
                >
                  {(isProcessingDeposit || toastShowLoading) ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <Text style={styles.depositActionButtonText}>
                      {!hasUserAccount ? `Create Account & Deposit` : `Deposit`}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>

        {/* Custom Toast - Positioned inside Modal with high z-index */}
        <View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 99999,
          pointerEvents: toastVisible ? 'auto' : 'none', // Allow interaction when toast is visible
        }}>
          <CustomToast
            isVisible={toastVisible}
            message={toastMessage}
            isError={toastIsError}
            isSuccess={toastIsSuccess}
            showLoading={toastShowLoading}
            onHide={hideToast}
            autoHide={!toastShowLoading} // Don't auto-hide when loading
          />
        </View>
      </View>
    </Modal>
  );
};

export default DepositModal; 