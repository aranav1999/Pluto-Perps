import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Animated,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { styles } from '../SideDrawer.styles';
import { BaseDrawer } from '@/shared/components/drawers/BaseDrawer';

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
    <View style={styles.deleteModalContent}>
      <View style={styles.deleteModalWarningContainer}>
        <View style={[styles.deleteModalWarningIcon, { 
          backgroundColor: 'rgba(251, 146, 60, 0.15)',
          borderRadius: 8,
          padding: 8,
        }]}>
          <Icons.TrashIcon width={24} height={24} color="#FB923C" />
        </View>
        <Text style={styles.deleteModalWarningText}>
          {t('sideDrawer.deletePerpsModal.warning', 
            'This will permanently delete your Drift perpetuals trading account. All your funds will be automatically withdrawn to your wallet before deletion.'
          )}
        </Text>
      </View>

      <Text style={styles.deleteModalSubtext}>
        {t('sideDrawer.deletePerpsModal.subtext', 'This action cannot be undone.')}
      </Text>

      <View style={styles.deleteModalButtons}>
        <TouchableOpacity
          style={styles.deleteModalCancelButton}
          onPress={onClose}
          activeOpacity={0.7}
        >
          <Text style={styles.deleteModalCancelButtonText}>
            {t('common.cancel', 'Cancel')}
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={styles.deleteModalDeleteButton}
          onPress={handleConfirmDelete}
          activeOpacity={0.7}
        >
          <Text style={styles.deleteModalDeleteButtonText}>
            {t('sideDrawer.deletePerpsModal.deleteButton', 'Delete Account')}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderProgressContent = () => {
    const currentStepIndex = progressSteps.indexOf(progressStep);
    const completedSteps = currentStepIndex;
    const totalSteps = progressSteps.length;
    const progressPercentage = (completedSteps / totalSteps) * 100;
    
    return (
      <View style={styles.deleteModalContent}>
        {/* Overall progress indicator */}
        <View style={{ marginBottom: 24, alignItems: 'center' }}>
          <Text style={{
            fontSize: 14,
            color: COLORS.greyMid,
            marginBottom: 16,
            textAlign: 'center',
            lineHeight: 20,
          }}>
            {t('sideDrawer.deletePerpsModal.progressSubtext', 'Please wait while we safely delete your account...')}
          </Text>
          
          {/* Progress ring or bar */}
          <View style={{
            width: '100%',
            height: 4,
            backgroundColor: 'rgba(255, 255, 255, 0.1)',
            borderRadius: 2,
            overflow: 'hidden',
          }}>
            <Animated.View
              style={{
                width: `${progressPercentage}%`,
                height: '100%',
                backgroundColor: COLORS.brandPrimary,
                borderRadius: 2,
              }}
            />
          </View>
          
          <Text style={{
            fontSize: 12,
            color: COLORS.brandPrimary,
            marginTop: 8,
            fontWeight: '600',
          }}>
            {Math.round(progressPercentage)}% Complete
          </Text>
        </View>

        {/* Step list */}
        <View style={[styles.progressStepsContainer, { paddingVertical: 8 }]}>
          {progressSteps.map((step, index) => {
            const isActive = step === progressStep;
            const isCompleted = index < currentStepIndex;
            
            return (
              <ProgressStep
                key={index}
                step={step}
                isActive={isActive}
                isCompleted={isCompleted}
              />
            );
          })}
        </View>
      </View>
    );
  };

  const renderSuccessContent = () => (
    <View style={styles.deleteModalContent}>
      <View style={styles.deleteModalSuccessIcon}>
        <Icons.CheckCircle width={48} height={48} color={COLORS.brandPrimary} />
      </View>
      
      <Text style={styles.deleteModalSuccessText}>
        {t('sideDrawer.deletePerpsModal.successMessage', 
          'Your perps account has been successfully deleted. All funds have been withdrawn to your wallet.'
        )}
      </Text>
    </View>
  );

  const renderErrorContent = () => (
    <View style={styles.deleteModalContent}>
      <View style={styles.deleteModalErrorIcon}>
        <Icons.CloseIcon size={48} color="#EF4444" />
      </View>
      
      <Text style={styles.deleteModalErrorText}>
        {errorMessage || t('sideDrawer.deletePerpsModal.defaultErrorMessage', 
          'Failed to delete your perps account. Please try again.'
        )}
      </Text>

      <View style={styles.deleteModalButtons}>
        <TouchableOpacity
          style={styles.deleteModalCancelButton}
          onPress={onClose}
          activeOpacity={0.7}
        >
          <Text style={styles.deleteModalCancelButtonText}>
            {t('common.close', 'Close')}
          </Text>
        </TouchableOpacity>
        
        {onRetry && (
          <TouchableOpacity
            style={styles.deleteModalRetryButton}
            onPress={onRetry}
            activeOpacity={0.7}
          >
            <Text style={styles.deleteModalRetryButtonText}>
              {t('common.retry', 'Try Again')}
            </Text>
          </TouchableOpacity>
        )}
      </View>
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
      height={SCREEN_HEIGHT * 0.8}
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

export default DeletePerpsAccountModal;