import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform, Dimensions, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { usePrivy } from '@privy-io/expo';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { deletePerpsAccount } from '@/shared/state/driftService/reducer';
import { deletePrivyUser } from '@/core/shared-ui/SideDrawer/services/privyDeleteUser';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import TYPOGRAPHY from '@/assets/typography';
import ExportWalletDrawer from '@/core/shared-ui/SideDrawer/components/ExportWalletDrawer';
import DeleteWalletWarningDrawer from '@/core/shared-ui/SideDrawer/components/DeleteWalletWarningDrawer';
import DeletePerpsAccountModal from '@/core/shared-ui/SideDrawer/components/DeletePerpsAccountModal';
import CustomToast from '@/shared/components/CustomToast';
import { useDrawerAnimations } from '@/core/shared-ui/SideDrawer/hooks/useDrawerAnimations';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const ManageWalletScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { user } = usePrivy();
  const { driftService } = useDrift();
  const dispatch = useAppDispatch();
  const walletAddress = useAppSelector((state) => state.auth.address);

  // Drawer states
  const [showExportDrawer, setShowExportDrawer] = useState(false);
  const [showDeleteWarningDrawer, setShowDeleteWarningDrawer] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deleteModalState, setDeleteModalState] = useState<'confirmation' | 'progress' | 'success' | 'error'>('confirmation');
  const [deleteProgressStep, setDeleteProgressStep] = useState('');
  const [deleteErrorMessage, setDeleteErrorMessage] = useState<string>('');

  // Toast state
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastIsError, setToastIsError] = useState(false);
  const [toastShowLoading, setToastShowLoading] = useState(false);
  const [toastIsSuccess, setToastIsSuccess] = useState(false);

  // Animation hooks
  const {
    exportDrawerTranslateY,
    exportBackdropOpacity,
    dragY,
    deleteWarningTranslateY,
    deleteWarningBackdropOpacity,
    deleteWarningDragY,
    animateExportDrawerOpen,
    animateExportDrawerClose,
    animateDeleteWarningDrawerOpen,
    animateDeleteWarningDrawerClose,
  } = useDrawerAnimations();

  // Toast functions
  const showToast = useCallback((message: string, isError: boolean = false, showLoading: boolean = false, isSuccess: boolean = false) => {
    setToastMessage(message);
    setToastIsError(isError);
    setToastShowLoading(showLoading);
    setToastIsSuccess(isSuccess);
    setToastVisible(true);
  }, []);

  const hideToast = useCallback(() => {
    setToastVisible(false);
    setToastShowLoading(false);
  }, []);

  const handleBack = () => {
    navigation.goBack();
  };

  const handleExportWallet = () => {
    console.log('Export Wallet option pressed');
    setShowExportDrawer(true);
    animateExportDrawerOpen();
  };

  const handleCloseExportDrawer = () => {
    animateExportDrawerClose(() => {
      setShowExportDrawer(false);
    });
  };

  const handleDeletePerpsAccount = useCallback(async () => {
    console.log('handleDeletePerpsAccount called');
    
    if (!driftService) {
      showToast('Drift service not available. Please try again later.', true);
      return;
    }

    setDeleteModalState('confirmation');
    setDeleteModalVisible(true);
  }, [driftService, showToast]);

  const handleConfirmDeletePerpsAccount = useCallback(async () => {
    if (!driftService) {
      setDeleteModalState('error');
      setDeleteErrorMessage('Drift service not available. Please try again later.');
      return;
    }

    try {
      console.log('Starting account deletion...');
      
      setDeleteModalState('progress');
      
      const subAccountId = driftService.getActiveSubAccountId();

      const deletionPromise = dispatch(deletePerpsAccount({
        subAccountId,
        options: {
          allowActiveSubaccountDeletion: true,
          forceDelete: false
        }
      })).unwrap();

      // Visual progress steps
      const visualProgressPromise = (async () => {
        setDeleteProgressStep('Settling positions and orders...');
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        setDeleteProgressStep('Withdrawing funds to wallet...');
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        setDeleteProgressStep('Finalizing account deletion...');
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        setDeleteProgressStep('Cleaning up account data...');
        await new Promise(resolve => setTimeout(resolve, 1000));
      })();

      const [deletionResult] = await Promise.all([
        deletionPromise,
        visualProgressPromise
      ]);

      console.log('Account deletion completed:', deletionResult.message);

      setDeleteModalState('success');

      setTimeout(() => {
        setDeleteModalVisible(false);
        setDeleteModalState('confirmation');
        setDeleteProgressStep('');
      }, 2500);

    } catch (error: any) {
      console.error('Error deleting perps account:', error);
      setDeleteModalState('error');
      setDeleteErrorMessage(error.message || 'Failed to delete perps account. Please try again.');
    }
  }, [driftService, dispatch]);

  const handleDeleteWallet = () => {
    setShowDeleteWarningDrawer(true);
    deleteWarningTranslateY.setValue(SCREEN_HEIGHT * 0.9);
    deleteWarningBackdropOpacity.setValue(0);
    deleteWarningDragY.setValue(0);
    animateDeleteWarningDrawerOpen();
  };

  const handleCloseDeleteWarningDrawer = () => {
    animateDeleteWarningDrawerClose(() => {
      setShowDeleteWarningDrawer(false);
    });
  };

  const handleConfirmDeleteWallet = useCallback(async () => {
    console.log('handleConfirmDeleteWallet called');
    
    handleCloseDeleteWarningDrawer();

    if (!user?.id) {
      Alert.alert(
        'Error',
        'Unable to delete wallet: User not found',
        [{ text: 'OK' }]
      );
      return;
    }

    try {
      console.log(`Attempting to delete user with DID: ${user.id}`);
      
      Alert.alert(
        'Deleting Wallet',
        'Please wait while we delete your wallet...',
        [],
        { cancelable: false }
      );

      const result = await deletePrivyUser(user.id);

      if (result.success) {
        console.log('User deletion successful');
        
        Alert.alert(
          'Wallet Deleted',
          'Your wallet has been successfully deleted. You will now be logged out.',
          [
            {
              text: 'OK',
              onPress: () => {
                navigation.navigate('IntroScreen' as any);
              },
            },
          ],
          { cancelable: false }
        );
      } else {
        console.error('User deletion failed:', result.error);
        Alert.alert(
          'Deletion Failed',
          result.error || 'Failed to delete wallet. Please try again.',
          [{ text: 'OK' }]
        );
      }
    } catch (error: any) {
      console.error('Error deleting wallet:', error);
      Alert.alert(
        'Deletion Failed',
        'An unexpected error occurred. Please try again.',
        [{ text: 'OK' }]
      );
    }
  }, [user, navigation, handleCloseDeleteWarningDrawer]);

  const handleCloseDeleteModal = useCallback(() => {
    setDeleteModalVisible(false);
    setDeleteModalState('confirmation');
    setDeleteProgressStep('');
    setDeleteErrorMessage('');
  }, []);

  const handleRetryDelete = useCallback(() => {
    setDeleteModalState('confirmation');
    setDeleteErrorMessage('');
  }, []);

  // Gesture handlers for export drawer
  const onExportGestureEvent = useCallback(
    (event: any) => {
      const { translationY } = event.nativeEvent;
      const clampedValue = Math.max(0, translationY);
      dragY.setValue(clampedValue);
    },
    [dragY]
  );

  const onExportHandlerStateChange = useCallback((event: any) => {
    if (event.nativeEvent.oldState === 4) { // State.ACTIVE
      const { translationY, velocityY } = event.nativeEvent;

      if (translationY > 150 || velocityY > 1000) {
        handleCloseExportDrawer();
      } else {
        dragY.setValue(0);
      }
    }
  }, [dragY, handleCloseExportDrawer]);

  // Gesture handlers for delete warning drawer
  const onDeleteWarningGestureEvent = useCallback(
    (event: any) => {
      const { translationY } = event.nativeEvent;
      const clampedValue = Math.max(0, translationY);
      deleteWarningDragY.setValue(clampedValue);
    },
    [deleteWarningDragY]
  );

  const onDeleteWarningHandlerStateChange = useCallback((event: any) => {
    if (event.nativeEvent.oldState === 4) { // State.ACTIVE
      const { translationY, velocityY } = event.nativeEvent;

      if (translationY > 150 || velocityY > 1000) {
        handleCloseDeleteWarningDrawer();
      } else {
        deleteWarningDragY.setValue(0);
      }
    }
  }, [deleteWarningDragY, handleCloseDeleteWarningDrawer]);

  return (
    <>
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={styles.backButton}>
            <Icons.ArrowLeft width={22} height={22} color={COLORS.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('sideDrawer.manageWallet.title')}</Text>
          <View style={{ width: 22 }} />
        </View>

        <View style={styles.content}>
          {/* Export Wallet Option */}
          <TouchableOpacity style={styles.row} onPress={handleExportWallet} activeOpacity={0.7}>
            <View style={styles.rowLeft}>
              <Icons.ExportIcon width={23} height={12} />
              <Text style={styles.rowText}>Export Wallet Key</Text>
            </View>
            <Icons.ArrowLeft width={16} height={16} color={COLORS.white} style={{ transform: [{ rotate: '180deg' }] }} />
          </TouchableOpacity>

          {/* Delete Perps Account Option */}
          <TouchableOpacity 
            style={styles.row} 
            onPress={handleDeletePerpsAccount} 
            activeOpacity={0.7}
          >
            <View style={styles.rowLeft}>
              <Icons.ClosePerpIcon width={18} height={16} />
              <Text style={styles.rowText}>Close Perps Account</Text>
            </View>
            <Icons.ArrowLeft width={16} height={16} color={COLORS.white} style={{ transform: [{ rotate: '180deg' }] }} />
          </TouchableOpacity>

          {/* Delete Wallet Option */}
          <TouchableOpacity 
            style={styles.row} 
            onPress={handleDeleteWallet} 
            activeOpacity={0.7}
          >
            <View style={styles.rowLeft}>
              <Icons.DeleteAccountIcon width={17} height={20} />
              <Text style={styles.rowText}>Delete Account</Text>
            </View>
            <Icons.ArrowLeft width={16} height={16} color={COLORS.white} style={{ transform: [{ rotate: '180deg' }] }} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* Export Wallet Bottom Sheet Drawer */}
      <ExportWalletDrawer
        isVisible={showExportDrawer}
        onClose={handleCloseExportDrawer}
        translateY={exportDrawerTranslateY}
        backdropOpacity={exportBackdropOpacity}
        dragY={dragY}
        onGestureEvent={onExportGestureEvent}
        onHandlerStateChange={onExportHandlerStateChange}
      />

      {/* Delete Wallet Warning Bottom Sheet Drawer */}
      <DeleteWalletWarningDrawer
        isVisible={showDeleteWarningDrawer}
        onClose={handleCloseDeleteWarningDrawer}
        translateY={deleteWarningTranslateY}
        backdropOpacity={deleteWarningBackdropOpacity}
        dragY={deleteWarningDragY}
        onGestureEvent={onDeleteWarningGestureEvent}
        onHandlerStateChange={onDeleteWarningHandlerStateChange}
        onConfirmDelete={handleConfirmDeleteWallet}
      />

      {/* Delete Perps Account Modal */}
      <DeletePerpsAccountModal
        isVisible={deleteModalVisible}
        onClose={handleCloseDeleteModal}
        onConfirmDelete={handleConfirmDeletePerpsAccount}
        modalState={deleteModalState}
        progressStep={deleteProgressStep}
        errorMessage={deleteErrorMessage}
        onRetry={handleRetryDelete}
      />

      {/* Toast for feedback */}
      <CustomToast
        message={toastMessage}
        isVisible={toastVisible}
        isError={toastIsError}
        isSuccess={toastIsSuccess}
        onHide={hideToast}
        autoHide={!toastShowLoading}
      />
    </>
  );
};

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: COLORS.backgroundHomeScreen 
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 12 : 8,
    paddingBottom: 8,
  },
  backButton: { 
    padding: 8 
  },
  headerTitle: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: '700',
    fontFamily: TYPOGRAPHY.fontFamily,
  },
  content: { 
    paddingHorizontal: 16, 
    gap: 14, 
    paddingTop: 8 
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: COLORS.drawerBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  rowLeft: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 12 
  },
  rowText: { 
    color: COLORS.white, 
    fontSize: 16, 
    fontFamily: TYPOGRAPHY.fontFamily 
  },
});

export default ManageWalletScreen;