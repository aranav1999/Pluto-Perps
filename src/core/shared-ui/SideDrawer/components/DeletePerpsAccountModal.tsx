import React, { useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Animated,
  ActivityIndicator,
} from 'react-native';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import { styles } from '../SideDrawer.styles';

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
  return (
    <View style={styles.progressStepContainer}>
      <View style={styles.progressStepIndicator}>
        {isCompleted ? (
          <Icons.CheckIcon width={16} height={16} color={COLORS.brandPrimary} />
        ) : isActive ? (
          <ActivityIndicator size="small" color={COLORS.brandPrimary} />
        ) : (
          <View style={styles.progressStepDot} />
        )}
      </View>
      <Text style={[
        styles.progressStepText,
        isActive && styles.progressStepTextActive,
        isCompleted && styles.progressStepTextCompleted
      ]}>
        {step}
      </Text>
    </View>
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
  const translateY = useRef(new Animated.Value(400)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;

  // Progress steps definition
  const progressSteps = [
    'Settling positions and orders...',
    'Withdrawing funds to wallet...',
    'Deleting account permanently...',
    'Cleaning up account data...'
  ];

  // Animation effects
  useEffect(() => {
    if (isVisible) {
      // Show modal
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          tension: 65,
          friction: 11,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      // Hide modal
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 400,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [isVisible]);

  // Reset drag position when modal state changes
  useEffect(() => {
    dragY.setValue(0);
  }, [modalState]);

  // Pan gesture handler
  const onGestureEvent = Animated.event(
    [{ nativeEvent: { translationY: dragY } }],
    { useNativeDriver: true }
  );

  const onHandlerStateChange = (event: any) => {
    if (event.nativeEvent.state === State.END) {
      const { translationY, velocityY } = event.nativeEvent;
      
      // Only allow dismiss on confirmation and error states
      if (modalState === 'confirmation' || modalState === 'error') {
        if (translationY > 100 || velocityY > 500) {
          onClose();
          return;
        }
      }
      
      // Snap back to original position
      Animated.spring(dragY, {
        toValue: 0,
        tension: 65,
        friction: 11,
        useNativeDriver: true,
      }).start();
    }
  };

  const handleConfirmDelete = async () => {
    try {
      await onConfirmDelete();
    } catch (error) {
      console.error('Delete confirmation error:', error);
    }
  };

  const getModalHeight = () => {
    switch (modalState) {
      case 'confirmation':
        return 480;
      case 'progress':
        return 520;
      case 'success':
        return 380;
      case 'error':
        return 450;
      default:
        return 480;
    }
  };

  const renderConfirmationContent = () => (
    <View style={styles.deleteModalContent}>
      <Text style={styles.deleteModalTitle}>
        {t('sideDrawer.deletePerpsModal.title', 'Delete Perps Account')}
      </Text>
      
      <View style={styles.deleteModalWarningContainer}>
        <View style={styles.deleteModalWarningIcon}>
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

  const renderProgressContent = () => (
    <View style={styles.deleteModalContent}>
      <Text style={styles.deleteModalTitle}>
        {t('sideDrawer.deletePerpsModal.progressTitle', 'Deleting Account')}
      </Text>
      
      <Text style={styles.deleteModalProgressSubtext}>
        {t('sideDrawer.deletePerpsModal.progressSubtext', 'Please wait while we safely delete your account...')}
      </Text>

      <View style={styles.progressStepsContainer}>
        {progressSteps.map((step, index) => {
          const isActive = step === progressStep;
          const currentStepIndex = progressSteps.indexOf(progressStep);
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

      <View style={styles.deleteModalProgressIndicator}>
        <ActivityIndicator size="large" color={COLORS.brandPrimary} />
      </View>
    </View>
  );

  const renderSuccessContent = () => (
    <View style={styles.deleteModalContent}>
      <View style={styles.deleteModalSuccessIcon}>
        <Icons.CheckCircle width={48} height={48} color={COLORS.brandPrimary} />
      </View>
      
      <Text style={styles.deleteModalTitle}>
        {t('sideDrawer.deletePerpsModal.successTitle', 'Account Deleted')}
      </Text>
      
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
      
      <Text style={styles.deleteModalTitle}>
        {t('sideDrawer.deletePerpsModal.errorTitle', 'Deletion Failed')}
      </Text>
      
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
    <Modal
      transparent
      visible={isVisible}
      onRequestClose={modalState === 'confirmation' || modalState === 'error' ? onClose : undefined}
      animationType="none"
    >
      {/* Backdrop */}
      <TouchableWithoutFeedback 
        onPress={modalState === 'confirmation' || modalState === 'error' ? onClose : undefined}
      >
        <Animated.View
          style={[
            styles.deleteModalBackdrop,
            {
              opacity: backdropOpacity,
            },
          ]}
        />
      </TouchableWithoutFeedback>

      {/* Modal Container */}
      <PanGestureHandler
        onGestureEvent={onGestureEvent}
        onHandlerStateChange={onHandlerStateChange}
      >
        <Animated.View
          style={[
            styles.deleteModalContainer,
            {
              height: getModalHeight(),
              transform: [
                { translateY: translateY },
                { translateY: dragY },
              ],
            },
          ]}
        >
          {/* Drag Handle - only show on dismissible states */}
          {(modalState === 'confirmation' || modalState === 'error') && (
            <View style={styles.deleteModalDragHandle} />
          )}

          {renderContent()}
        </Animated.View>
      </PanGestureHandler>
    </Modal>
  );
};

export default DeletePerpsAccountModal;