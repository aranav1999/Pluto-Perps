import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Dimensions,
  StyleSheet,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface AccountCreationDrawerProps {
  visible: boolean;
  onClose: () => void;
  onContinue: () => Promise<boolean>;
  solBalance: number;
  isCreating: boolean;
  creationStep?: string;
}

export const AccountCreationDrawer: React.FC<AccountCreationDrawerProps> = ({
  visible,
  onClose,
  onContinue,
  solBalance,
  isCreating,
  creationStep,
}) => {
  const insets = useSafeAreaInsets();
  const translateY = React.useRef(new Animated.Value(SCREEN_HEIGHT)).current;

  React.useEffect(() => {
    if (visible) {
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        tension: 50,
        friction: 8,
      }).start();
    } else {
      Animated.timing(translateY, {
        toValue: SCREEN_HEIGHT,
        duration: 250,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, translateY]);

  const handleContinue = async () => {
    if (solBalance >= 0.035 && !isCreating) {
      await onContinue();
    }
  };

  const isDisabled = isCreating || solBalance < 0.035;

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="none"
      statusBarTranslucent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity 
          style={styles.backdrop} 
          onPress={onClose}
          activeOpacity={1}
        />
        
        <Animated.View
          style={[
            styles.drawer,
            {
              paddingBottom: Math.max(insets.bottom, 20) + 20, // Account for tab bar
              transform: [{ translateY }],
            },
          ]}
        >
        <View style={styles.blurContainer}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.handle} />
            <TouchableOpacity 
              style={styles.closeButton}
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.closeButtonText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Content */}
          <View style={styles.content}>
            <View style={styles.iconContainer}>
              <Icons.AddFundsIcon width={32} height={32} color={COLORS.brandPrimary} />
            </View>
            
            <Text style={styles.title}>Create Perp Account</Text>
            
            <Text style={styles.description}>
              Account creation requires ~0.04 SOL for setup and transaction fees.
            </Text>

            <View style={styles.balanceInfo}>
              <Text style={styles.balanceLabel}>Your current SOL balance:</Text>
                             <Text style={[
                 styles.balanceValue,
                 { color: solBalance >= 0.035 ? COLORS.successGreen : COLORS.errorRed }
               ]}>
                {solBalance.toFixed(3)} SOL
              </Text>
            </View>

            {solBalance < 0.035 && (
              <View style={styles.warningContainer}>
                <Text style={styles.warningText}>
                  ⚠️ Insufficient SOL balance. You need at least 0.035 SOL to proceed.
                </Text>
              </View>
            )}
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={[
                styles.continueButton,
                isDisabled && styles.disabledButton
              ]}
              onPress={handleContinue}
              disabled={isDisabled}
              activeOpacity={0.7}
            >
              {isCreating ? (
                <>
                  <ActivityIndicator size="small" color={COLORS.white} />
                  <Text style={styles.continueButtonText}>
                    {creationStep || 'Creating Account...'}
                  </Text>
                </>
              ) : solBalance < 0.035 ? (
                <Text style={[styles.continueButtonText, { color: COLORS.greyMid }]}>
                  Insufficient SOL Balance
                </Text>
              ) : (
                <Text style={styles.continueButtonText}>Continue</Text>
              )}
            </TouchableOpacity>
                                </View>
         </View>
       </Animated.View>
     </View>
   </Modal>
 );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
  },
  drawer: {
    backgroundColor: COLORS.lightBackground,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: -4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 20,
    maxHeight: '80%',
  },
  blurContainer: {
    paddingHorizontal: 28,
    paddingTop: 12,
    backgroundColor: 'transparent',
  },
  header: {
    alignItems: 'center',
    marginBottom: 36,
    position: 'relative',
  },
  handle: {
    width: 48,
    height: 4,
    backgroundColor: COLORS.greyMid,
    borderRadius: 2,
    marginBottom: 20,
    opacity: 0.6,
  },
  closeButton: {
    position: 'absolute',
    right: 0,
    top: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.lighterBackground,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  closeButtonText: {
    color: COLORS.greyMid,
    fontSize: 16,
    fontWeight: '600',
  },
  content: {
    alignItems: 'center',
    marginBottom: 32,
    paddingHorizontal: 4,
  },
  iconContainer: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: COLORS.brandPrimaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
    borderWidth: 1.5,
    borderColor: COLORS.brandPrimaryBorder,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: COLORS.white,
    marginBottom: 8,
    textAlign: 'center',
    letterSpacing: -0.8,
  },
  description: {
    fontSize: 17,
    color: COLORS.greyMid,
    textAlign: 'center',
    lineHeight: 26,
    marginBottom: 36,
    paddingHorizontal: 12,
    fontWeight: '500',
    opacity: 0.85,
  },
  balanceInfo: {
    backgroundColor: COLORS.lighterBackground,
    paddingVertical: 18,
    paddingHorizontal: 24,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 24,
  },
  balanceLabel: {
    fontSize: 16,
    color: COLORS.greyMid,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  balanceValue: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  warningContainer: {
    backgroundColor: 'rgba(255, 59, 48, 0.08)',
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 48, 0.15)',
    width: '100%',
  },
  warningText: {
    color: COLORS.errorRed,
    fontSize: 15,
    textAlign: 'center',
    fontWeight: '700',
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  footer: {
    paddingTop: 4,
    paddingBottom: 4,
  },
  continueButton: {
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 20,
    borderRadius: 20,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 12,
  },
  disabledButton: {
    backgroundColor: COLORS.lighterBackground,
    shadowOpacity: 0,
    elevation: 0,
  },
  continueButtonText: {
    color: COLORS.background,
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: -0.4,
  },
}); 