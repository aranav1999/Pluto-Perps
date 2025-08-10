import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Animated,
  TouchableWithoutFeedback,
  Dimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { biometricAuthService } from '@/shared/services/biometricAuthService';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { styles } from './SideDrawer.styles';
import { SideDrawerProps } from './types';
import { useDrawerAnimations } from './hooks/useDrawerAnimations';
import { useDrawerHandlers } from './hooks/useDrawerHandlers';
import WalletHeader from './components/WalletHeader';
import MenuItems from './components/MenuItems';
import SocialLinks from './components/SocialLinks';
import ExportWalletDrawer from './components/ExportWalletDrawer';
import TokenOptionsDrawer from './components/TokenOptionsDrawer';
import ManageWalletDrawer from './components/ManageWalletDrawer';
import DeleteWalletWarningDrawer from './components/DeleteWalletWarningDrawer';
import DeletePerpsAccountModal from './components/DeletePerpsAccountModal';
import CustomToast from '@/shared/components/CustomToast';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const SideDrawer: React.FC<SideDrawerProps> = ({
  isVisible,
  onClose,
  onLogout,
}) => {
  const { t, i18n } = useTranslation();
  const [renderContent, setRenderContent] = useState(false);
  const [showExportDrawer, setShowExportDrawer] = useState(false);
  const [showTokenOptionsDrawer, setShowTokenOptionsDrawer] = useState(false);
  const [showManageWalletDrawer, setShowManageWalletDrawer] = useState(false);
  const [showDeleteWarningDrawer, setShowDeleteWarningDrawer] = useState(false);
  const [isBiometricEnabled, setIsBiometricEnabled] = useState(false);
  const [isBiometricSupported, setIsBiometricSupported] = useState(false);
  const [isBiometricTogglePending, setIsBiometricTogglePending] = useState(false);

  // ✅ Toast state for elegant UX feedback
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastIsError, setToastIsError] = useState(false);
  const [toastShowLoading, setToastShowLoading] = useState(false);
  const [toastIsSuccess, setToastIsSuccess] = useState(false);

  const walletAddress = useAppSelector((state) => state.auth.address);
  const portfolioState = useAppSelector((state) => state.portfolio);
  const { totalPortfolioValue, birdeyeData } = portfolioState;

  // Use Birdeye total if available, otherwise fall back to computed value
  const displayTotalValue = birdeyeData.totalValueInUSD > 0 ? birdeyeData.totalValueInUSD : totalPortfolioValue;

  // ✅ Toast functions to pass down to handlers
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

  // Initialize biometric settings
  useEffect(() => {
    const initBiometricSettings = async () => {
      try {
        const supported = await biometricAuthService.isBiometricSupported();
        const enabled = await biometricAuthService.isBiometricEnabled();
        setIsBiometricSupported(supported);
        setIsBiometricEnabled(enabled);
      } catch (error) {
        console.error('Error initializing biometric settings:', error);
      }
    };

    initBiometricSettings();
  }, []);

  const handleBiometricToggle = async (enabled: boolean) => {
    // Disable flicker by locking the switch and using optimistic UI
    setIsBiometricTogglePending(true);
    const prev = isBiometricEnabled;
    setIsBiometricEnabled(enabled);
    try {
      if (enabled) {
        const result = await biometricAuthService.enableBiometricAuth();
        if (!result.success) {
          // Revert on failure
          setIsBiometricEnabled(prev);
        }
      } else {
        await biometricAuthService.disableBiometricAuth();
        setIsBiometricEnabled(false);
      }
    } catch (error) {
      console.error('Error toggling biometric auth:', error);
      setIsBiometricEnabled(prev);
    } finally {
      setIsBiometricTogglePending(false);
    }
  };

  // Custom hooks
  const {
    slideAnim,
    backdropAnim,
    scaleAnim,
    copyIconOpacity,
    checkIconOpacity,
    checkIconScale,
    copyIconScale,
    buttonBackgroundOpacity,
    copyIconRotation,
    checkIconRotation,
    exportDrawerTranslateY,
    exportBackdropOpacity,
    dragY,
    tokenOptionsTranslateY,
    tokenOptionsBackdropOpacity,
    tokenOptionsDragY,
    manageWalletTranslateY,
    manageWalletBackdropOpacity,
    manageWalletDragY,
    deleteWarningTranslateY,
    deleteWarningBackdropOpacity,
    deleteWarningDragY,
    animateDrawerOpen,
    animateDrawerClose,
    animateExportDrawerOpen,
    animateExportDrawerClose,
    animateTokenOptionsDrawerOpen,
    animateTokenOptionsDrawerClose,
    animateManageWalletDrawerOpen,
    animateManageWalletDrawerClose,
    animateDeleteWarningDrawerOpen,
    animateDeleteWarningDrawerClose,
    animateCopyButton,
  } = useDrawerAnimations();

  const {
    isCopied,
    handleCopyAddress,
    handleNavigateToExplorer,
    handlePrivacyPolicy,
    handleTermsOfUse,
    handleSocialLink,
    handleReview,
    handleFAQ,
    handleSupport,
    handleLaunchViaPumpFun,
    handleViewMyTokens,
    handleLanguageToggle,
    handleDeletePerpsAccount,
    handleDeleteWallet,
    onExportGestureEvent,
    onExportHandlerStateChange,
    onTokenOptionsGestureEvent,
    onTokenOptionsHandlerStateChange,
    onManageWalletGestureEvent,
    onManageWalletHandlerStateChange,
    onDeleteWarningGestureEvent,
    onDeleteWarningHandlerStateChange,
    // Delete Perps Account Modal handlers
    deleteModalVisible,
    deleteModalState,
    deleteProgressStep,
    deleteErrorMessage,
    handleConfirmDelete,
    handleCloseDeleteModal,
    handleRetryDelete,
  } = useDrawerHandlers(
    walletAddress,
    animateCopyButton,
    () => animateExportDrawerClose(() => setShowExportDrawer(false)),
    () => animateTokenOptionsDrawerClose(() => setShowTokenOptionsDrawer(false)),
    () => animateManageWalletDrawerClose(() => setShowManageWalletDrawer(false)),
    () => animateDeleteWarningDrawerClose(() => setShowDeleteWarningDrawer(false)),
    onClose,
    onLogout,
    dragY,
    tokenOptionsDragY,
    manageWalletDragY,
    deleteWarningDragY,
    showToast,
    hideToast
  );

  // Handle drawer visibility with stable reference
  const isVisibleRef = useRef(isVisible);
  isVisibleRef.current = isVisible;

  useEffect(() => {
    if (isVisible) {
      setRenderContent(true);
      const cleanup = animateDrawerOpen();
      return cleanup;
    } else {
      animateDrawerClose(() => {
        // Only update renderContent if still not visible AND modal is not active
        if (!isVisibleRef.current && !deleteModalVisible) {
          setRenderContent(false);
        }
      });
    }
  }, [isVisible, deleteModalVisible]); // Add deleteModalVisible as dependency

  // Handle cleanup when modal closes and drawer should be hidden
  useEffect(() => {
    if (!deleteModalVisible && !isVisible && renderContent) {
      setRenderContent(false);
    }
  }, [deleteModalVisible, isVisible, renderContent]);

  // Export drawer handlers
  const handleOpenExportDrawer = () => {
    setShowExportDrawer(true);
    animateExportDrawerOpen();
  };

  const handleCloseExportDrawer = () => {
    animateExportDrawerClose(() => {
      setShowExportDrawer(false);
    });
  };

  // Token options drawer handlers
  const handleOpenTokenOptionsDrawer = () => {
    setShowTokenOptionsDrawer(true);
    animateTokenOptionsDrawerOpen();
  };

  const handleCloseTokenOptionsDrawer = () => {
    animateTokenOptionsDrawerClose(() => {
      setShowTokenOptionsDrawer(false);
    });
  };

  // Manage wallet drawer handlers
  const handleOpenManageWalletDrawer = () => {
    setShowManageWalletDrawer(true);
    animateManageWalletDrawerOpen();
  };

  const handleCloseManageWalletDrawer = () => {
    animateManageWalletDrawerClose(() => {
      setShowManageWalletDrawer(false);
    });
  };

  // Delete warning drawer handlers
  const handleOpenDeleteWarningDrawer = () => {
    setShowDeleteWarningDrawer(true);
    animateDeleteWarningDrawerOpen();
  };

  const handleCloseDeleteWarningDrawer = () => {
    animateDeleteWarningDrawerClose(() => {
      setShowDeleteWarningDrawer(false);
    });
  };

  // Handle export wallet from manage wallet drawer
  const handleExportFromManageWallet = () => {
    // Close manage wallet drawer immediately
    setShowManageWalletDrawer(false);

    // Force export drawer to show
    setTimeout(() => {
      setShowExportDrawer(true);
      // Force animation values reset and start
      exportDrawerTranslateY.setValue(SCREEN_HEIGHT * 0.9);
      exportBackdropOpacity.setValue(0);
      dragY.setValue(0);
      animateExportDrawerOpen();
    }, 100);
  };

  // Handle delete wallet from manage wallet drawer (show warning first)
  const handleDeleteFromManageWallet = () => {
    // Close manage wallet drawer immediately
    setShowManageWalletDrawer(false);

    // Show delete warning drawer
    setTimeout(() => {
      setShowDeleteWarningDrawer(true);
      deleteWarningTranslateY.setValue(SCREEN_HEIGHT * 0.9);
      deleteWarningBackdropOpacity.setValue(0);
      deleteWarningDragY.setValue(0);
      animateDeleteWarningDrawerOpen();
    }, 100);
  };

  // Final delete confirmation (actual API call)
  const handleConfirmDeleteWallet = () => {
    // Close the warning drawer first
    handleCloseDeleteWarningDrawer();

    // Execute the actual delete
    setTimeout(() => {
      handleDeleteWallet();
    }, 300);
  };

  const handleSmoothClose = () => {
    animateDrawerClose(() => onClose());
  };

  // Keep component mounted if delete modal is active, even if drawer is hidden
  if (!renderContent && !deleteModalVisible) {
    return null;
  }

  return (
    <>
      {/* Only show main drawer UI when drawer is supposed to be visible */}
      {renderContent && (
        <Modal
          transparent
          visible={isVisible}
          onRequestClose={handleSmoothClose}
          animationType="none">
          <TouchableWithoutFeedback onPress={handleSmoothClose}>
            <Animated.View
              style={[
                styles.backdrop,
                {
                  opacity: backdropAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 1],
                  }),
                },
              ]}
            />
          </TouchableWithoutFeedback>

          <Animated.View
            style={[
              styles.drawerContainer,
              {
                transform: [
                  { translateX: slideAnim },
                  { scale: scaleAnim }, // Remove mainContentScale to prevent interference
                ],
              },
            ]}>

            {/* Header Section */}
            <WalletHeader
              walletAddress={walletAddress}
              displayTotalValue={displayTotalValue}
              onCopyAddress={handleCopyAddress}
              isCopied={isCopied}
              copyIconOpacity={copyIconOpacity}
              checkIconOpacity={checkIconOpacity}
              checkIconScale={checkIconScale}
              copyIconScale={copyIconScale}
              buttonBackgroundOpacity={buttonBackgroundOpacity}
              copyIconRotation={copyIconRotation}
              checkIconRotation={checkIconRotation}
              onClose={onClose}
            />

            {/* Menu Items */}
            <MenuItems
              onOpenManageWalletDrawer={handleOpenManageWalletDrawer}
              onNavigateToExplorer={handleNavigateToExplorer}
              onOpenTokenOptionsDrawer={handleOpenTokenOptionsDrawer}
              onLanguageToggle={handleLanguageToggle}
              currentLanguage={i18n.language}
              onBiometricToggle={handleBiometricToggle}
              isBiometricEnabled={isBiometricEnabled}
              isBiometricSupported={isBiometricSupported}
              isBiometricTogglePending={isBiometricTogglePending}
            />

            {/* Privacy Policy and Terms of Use - Right above Logout */}
            <View style={styles.horizontalMenuContainer}>
              <TouchableOpacity
                style={styles.horizontalMenuItem}
                onPress={handlePrivacyPolicy}>
                <View style={styles.horizontalMenuLeft}>
                  <Icons.PrivacyIcon
                    width={16}
                    height={16}
                    color={COLORS.white}
                  />
                  <Text style={styles.horizontalMenuText}>{t('sideDrawer.privacyShort')}</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.horizontalMenuItem}
                onPress={handleTermsOfUse}>
                <View style={styles.horizontalMenuLeft}>
                  <Icons.TermsIcon width={16} height={16} color={COLORS.white} />
                  <Text style={styles.horizontalMenuText}>{t('sideDrawer.termsShort')}</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Logout Section */}
            <View style={styles.logoutSection}>
              <TouchableOpacity
                style={styles.logoutMenuItem}
                onPress={() => {
                  onClose();
                  onLogout();
                }}
                activeOpacity={0.7}>
                <View style={styles.menuLeft}>
                  <Icons.LogoutIcon width={20} height={20} color="#EF4444" />
                  <Text style={styles.logoutMenuText}>{t('sideDrawer.logout')}</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Bottom Section */}
            <SocialLinks
              onReview={handleReview}
              onFAQ={handleFAQ}
              onSupport={handleSupport}
              onSocialLink={handleSocialLink}
            />
          </Animated.View>
        </Modal>
      )}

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

      {/* Token Options Bottom Sheet Drawer */}
      <TokenOptionsDrawer
        isVisible={showTokenOptionsDrawer}
        onClose={handleCloseTokenOptionsDrawer}
        translateY={tokenOptionsTranslateY}
        backdropOpacity={tokenOptionsBackdropOpacity}
        dragY={tokenOptionsDragY}
        onGestureEvent={onTokenOptionsGestureEvent}
        onHandlerStateChange={onTokenOptionsHandlerStateChange}
        onLaunchViaPumpFun={() => {
          console.log('Main component: onLaunchToken called');
          handleLaunchViaPumpFun();
        }}
        onViewMyTokens={() => {
          console.log('Main component: onViewMyTokens called');
          handleViewMyTokens();
        }}
      />

      {/* Manage Wallet Bottom Sheet Drawer */}
      <ManageWalletDrawer
        isVisible={showManageWalletDrawer}
        onClose={handleCloseManageWalletDrawer}
        translateY={manageWalletTranslateY}
        backdropOpacity={manageWalletBackdropOpacity}
        dragY={manageWalletDragY}
        onGestureEvent={onManageWalletGestureEvent}
        onHandlerStateChange={onManageWalletHandlerStateChange}
        onExportWallet={handleExportFromManageWallet}
        onDeleteWallet={handleDeleteFromManageWallet}
        onDeletePerpsAccount={handleDeletePerpsAccount}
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
        onConfirmDelete={handleConfirmDelete}
        modalState={deleteModalState}
        progressStep={deleteProgressStep}
        errorMessage={deleteErrorMessage}
        onRetry={handleRetryDelete}
      />

      {/* ✅ Elegant CustomToast for feedback */}
      <CustomToast
        message={toastMessage}
        isVisible={toastVisible}
        isError={toastIsError}
        isSuccess={toastIsSuccess}
        onHide={hideToast}
        showLoading={toastShowLoading}
        autoHide={!toastShowLoading} // Don't auto-hide when loading
      />
    </>
  );
};

export default SideDrawer; 