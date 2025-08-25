import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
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
      height={SCREEN_HEIGHT * 0.5}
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