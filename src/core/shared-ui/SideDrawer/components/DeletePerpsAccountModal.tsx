import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Animated,
  Image,
  StyleSheet,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { styles } from '../SideDrawer.styles';
import { BaseDrawer } from '@/shared/components/drawers/BaseDrawer';
import { SwipeToConfirmSlider } from '@/modules/swap/components/SwipeToConfirmSlider';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export interface DeletePerpsAccountModalProps {
  isVisible: boolean;
  onClose: () => void;
  onConfirmDelete: () => Promise<void>;
  modalState: 'confirmation' | 'progress' | 'success' | 'error';
  progressStep: string;
  errorMessage?: string;
  onRetry?: () => void;
}

interface ProgressStepProps {
  step: string;
  isActive: boolean;
  isCompleted: boolean;
}

const ProgressStep: React.FC<ProgressStepProps> = ({ step, isActive, isCompleted }) => {
  const scaleAnim = useRef(new Animated.Value(isCompleted ? 1 : 0.8)).current;
  const opacityAnim = useRef(new Animated.Value(isCompleted ? 1 : isActive ? 0.9 : 0.4)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  
  useEffect(() => {
    if (isActive && !isCompleted) {
      // Subtle pulse animation for active step
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.05,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    }
  }, [isActive, isCompleted, pulseAnim]);
  
  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: isCompleted ? 1 : isActive ? 0.95 : 0.8,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: isCompleted ? 1 : isActive ? 0.9 : 0.4,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isActive, isCompleted, scaleAnim, opacityAnim]);
  
  return (
    <Animated.View 
      style={[
        styles.progressStepContainer,
        {
          transform: [{ scale: scaleAnim }, { scale: isActive ? pulseAnim : 1 }],
          opacity: opacityAnim,
        }
      ]}
    >
      <View style={[
        styles.progressStepIndicator,
        isCompleted && { backgroundColor: COLORS.brandPrimary, borderColor: COLORS.brandPrimary },
        isActive && !isCompleted && { 
          borderColor: COLORS.brandPrimary, 
          borderWidth: 2,
          backgroundColor: 'rgba(58, 193, 225, 0.1)' 
        },
      ]}>
        {isCompleted ? (
          <Icons.CheckIcon width={16} height={16} color={COLORS.white} />
        ) : isActive ? (
          <View style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: COLORS.brandPrimary,
          }} />
        ) : (
          <View style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: COLORS.greyMid,
          }} />
        )}
      </View>
      
      <View style={{ flex: 1, marginLeft: 16 }}>
        <Text style={[
          styles.progressStepText,
          isActive && styles.progressStepTextActive,
          isCompleted && styles.progressStepTextCompleted
        ]}>
          {step}
        </Text>
        
        {/* Progress bar for active step */}
        {isActive && !isCompleted && (
          <View style={{
            height: 2,
            backgroundColor: 'rgba(255, 255, 255, 0.1)',
            borderRadius: 1,
            marginTop: 8,
            overflow: 'hidden',
          }}>
            <Animated.View
              style={[
                {
                  height: '100%',
                  backgroundColor: COLORS.brandPrimary,
                  borderRadius: 1,
                },
                {
                  transform: [{
                    translateX: pulseAnim.interpolate({
                      inputRange: [1, 1.05],
                      outputRange: [-50, 0],
                    })
                  }]
                }
              ]}
            />
          </View>
        )}
        
        {/* Success indicator for completed step */}
        {isCompleted && (
          <Text style={{
            fontSize: 12,
            color: COLORS.brandPrimary,
            marginTop: 4,
            fontWeight: '500',
          }}>
            ✓ Complete
          </Text>
        )}
      </View>
      
    </Animated.View>
  );
};

const DeletePerpsAccountModal: React.FC<DeletePerpsAccountModalProps> = ({
  isVisible,
  onClose,
  onConfirmDelete,
  modalState,
  progressStep,
  errorMessage,
  onRetry,
}) => {
  const { t } = useTranslation();

  // Progress steps definition
  const progressSteps = [
    'Settling positions and orders...',
    'Withdrawing funds to wallet...',
    'Deleting account permanently...',
    'Cleaning up account data...'
  ];

  const handleConfirmDelete = async () => {
    try {
      await onConfirmDelete();
    } catch (error) {
      console.error('Delete confirmation error:', error);
    }
  };

  // Calculate if drag to close is allowed based on modal state
  const allowDragToClose = modalState === 'confirmation' || modalState === 'error';
  const allowBackdropClose = modalState === 'confirmation' || modalState === 'error';

  // Get title based on modal state
  const getTitle = () => {
    switch (modalState) {
      case 'confirmation':
        return t('sideDrawer.deletePerpsModal.title', 'Delete Perps Account');
      case 'progress':
        return t('sideDrawer.deletePerpsModal.progressTitle', 'Deleting Account');
      case 'success':
        return t('sideDrawer.deletePerpsModal.successTitle', 'Account Deleted');
      case 'error':
        return t('sideDrawer.deletePerpsModal.errorTitle', 'Deletion Failed');
      default:
        return t('sideDrawer.deletePerpsModal.title', 'Delete Perps Account');
    }
  };

  const renderConfirmationContent = () => (
    <View style={newStyles.confirmationContainer}>
      {/* Pluto Image */}
      <View style={newStyles.plutoImageContainer}>
        <Image 
          source={require('@/assets/images/mean_pluto_blue.png')}
          style={newStyles.plutoImage}
          resizeMode="contain"
        />
      </View>

      {/* Information Cards */}
      <View style={newStyles.infoCardsContainer}>
        <View style={newStyles.infoCard}>
          <View style={newStyles.iconContainer2}>
            <Icons.DeleteAccountIcon width={24} height={24} color={COLORS.white} />
          </View>
          <Text style={newStyles.infoText}>
            This will permanently delete your Drift perpetuals trading account.
          </Text>
        </View>

        <View style={newStyles.infoCard}>
          <View style={[newStyles.iconContainer, newStyles.dollarIconContainer]}>
            <Text style={newStyles.dollarIcon}>$</Text>
          </View>
          <Text style={newStyles.infoText}>
            Your funds will auto-withdraw before deletion.
          </Text>
        </View>
      </View>

      {/* Warning Text */}
      <Text style={newStyles.warningText}>
        This action cannot be undone
      </Text>

      {/* Swipe to Delete */}
      <View style={newStyles.sliderContainer}>
        <SwipeToConfirmSlider
          onSwipeComplete={handleConfirmDelete}
          disabled={false}
          loading={modalState === 'progress'}
          text="Swipe to Delete"
          completedText="Deleting..."
          style={newStyles.slider}
          rollingStatuses={progressSteps}
          customColor={COLORS.neonRed}
        />
      </View>
    </View>
  );

  const renderProgressContent = () => (
    <View style={newStyles.confirmationContainer}>
      {/* Pluto Image */}
      <View style={newStyles.plutoImageContainer}>
        <Image 
          source={require('@/assets/images/mean_pluto_blue.png')}
          style={newStyles.plutoImage}
          resizeMode="contain"
        />
      </View>

      {/* Progress Message */}
      <Text style={newStyles.progressText}>
        Please wait while we safely delete your account...
      </Text>

      {/* Swipe to Delete with Progress */}
      <View style={newStyles.sliderContainer}>
        <SwipeToConfirmSlider
          onSwipeComplete={() => {}} // No action needed during progress
          disabled={true}
          loading={true}
          text="Deleting Account..."
          completedText="Deleting..."
          style={newStyles.slider}
          rollingStatuses={progressSteps}
          customColor={COLORS.neonRed}
        />
      </View>
    </View>
  );

  const renderSuccessContent = () => (
    <View style={newStyles.confirmationContainer}>
      {/* Pluto Image */}
      <View style={newStyles.plutoImageContainer}>
        <Image 
          source={require('@/assets/images/mean_pluto_blue.png')}
          style={newStyles.plutoImage}
          resizeMode="contain"
        />
      </View>

      {/* Success Message */}
      <View style={newStyles.successCard}>
        <View style={newStyles.successIconContainer}>
          <Icons.CheckCircle width={24} height={24} color={COLORS.neonGreen} />
        </View>
        <Text style={newStyles.successText}>
          Your perps account has been successfully deleted. All funds have been withdrawn to your wallet.
        </Text>
      </View>
    </View>
  );

  const renderErrorContent = () => (
    <View style={newStyles.confirmationContainer}>
      {/* Pluto Image */}
      <View style={newStyles.plutoImageContainer}>
        <Image 
          source={require('@/assets/images/mean_pluto_blue.png')}
          style={newStyles.plutoImage}
          resizeMode="contain"
        />
      </View>

      {/* Error Message */}
      <View style={newStyles.errorCard}>
        <View style={newStyles.errorIconContainer}>
          <Icons.CloseIcon size={24} color={COLORS.neonRed} />
        </View>
        <Text style={newStyles.errorText}>
          {errorMessage || 'Failed to delete your perps account. Please try again.'}
        </Text>
      </View>

      {/* Retry Button */}
      {onRetry && (
        <TouchableOpacity
          style={newStyles.retryButton}
          onPress={onRetry}
          activeOpacity={0.7}
        >
          <Text style={newStyles.retryButtonText}>
            Try Again
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const renderContent = () => {
    switch (modalState) {
      case 'confirmation':
        return renderConfirmationContent();
      case 'progress':
        return renderProgressContent();
      case 'success':
        return renderSuccessContent();
      case 'error':
        return renderErrorContent();
      default:
        return renderConfirmationContent();
    }
  };

  return (
    <BaseDrawer
      visible={isVisible}
      onClose={onClose}
      title={getTitle()}
      height={SCREEN_HEIGHT * 0.6}
      allowDragToClose={allowDragToClose}
      allowBackdropClose={allowBackdropClose}
      showHandle={allowDragToClose}
      springConfig={{
        tension: 65,
        friction: 11,
        useNativeDriver: true,
      }}
    >
      {renderContent()}
    </BaseDrawer>
  );
};

// New styles for the redesigned modal
const newStyles = StyleSheet.create({
  confirmationContainer: {
    flex: 1,
    paddingHorizontal: 0,
    paddingTop: 16,
    paddingBottom: 8,
    alignItems: 'center',
  },
  plutoImageContainer: {
    marginBottom: 20,
    alignItems: 'center',
  },
  plutoImage: {
    width: 80,
    height: 80,
  },
  infoCardsContainer: {
    width: '100%',
    marginBottom: 16,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.brandBlueBg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 8,
  },
  iconContainer: {
    width: 22,
    height: 22,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    flexShrink: 0,
  },
  iconContainer2: {
    width: 32,
    height: 32,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    flexShrink: 0,
  },
  dollarIconContainer: {
    backgroundColor: COLORS.white,
  },
  dollarIcon: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.background,
  },
  infoText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '400',
    color: COLORS.white,
    lineHeight: 22,
  },
  warningText: {
    fontSize: 14,
    fontWeight: '400',
    color: 'rgba(255, 255, 255, 0.6)',
    textAlign: 'center',
    marginBottom: 16,
  },
  sliderContainer: {
    width: '100%',
  },
  slider: {
    // Custom styling for the slider will be handled by the SwipeToConfirmSlider component
  },
  progressText: {
    fontSize: 16,
    fontWeight: '400',
    color: 'rgba(255, 255, 255, 0.8)',
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 22,
  },
  successCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(173, 255, 2, 0.1)',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(173, 255, 2, 0.2)',
    width: '100%',
  },
  successIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(173, 255, 2, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    flexShrink: 0,
  },
  successText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '400',
    color: COLORS.white,
    lineHeight: 22,
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 52, 31, 0.1)',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 52, 31, 0.2)',
    width: '100%',
    marginBottom: 24,
  },
  errorIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 52, 31, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    flexShrink: 0,
  },
  errorText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '400',
    color: COLORS.white,
    lineHeight: 22,
  },
  retryButton: {
    backgroundColor: COLORS.neonRed,
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 32,
    alignItems: 'center',
  },
  retryButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.white,
  },
});

export default DeletePerpsAccountModal;