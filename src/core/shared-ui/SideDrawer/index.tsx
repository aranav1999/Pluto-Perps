import React, { useEffect, useState, useRef } from 'react';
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
import Icons from '@/assets/svgs';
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

  const walletAddress = useAppSelector((state) => state.auth.address);
  const portfolioState = useAppSelector((state) => state.portfolio);
  const { totalPortfolioValue, birdeyeData } = portfolioState;

  // Use Birdeye total if available, otherwise fall back to computed value
  const displayTotalValue = birdeyeData.totalValueInUSD > 0 ? birdeyeData.totalValueInUSD : totalPortfolioValue;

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
    handleDeleteWallet,
    onExportGestureEvent,
    onExportHandlerStateChange,
    onTokenOptionsGestureEvent,
    onTokenOptionsHandlerStateChange,
    onManageWalletGestureEvent,
    onManageWalletHandlerStateChange,
    onDeleteWarningGestureEvent,
    onDeleteWarningHandlerStateChange,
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
    deleteWarningDragY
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
        // Only update renderContent if still not visible
        if (!isVisibleRef.current) {
          setRenderContent(false);
        }
      });
    }
  }, [isVisible]); // Remove all other dependencies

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

  if (!renderContent) {
    return null;
  }

  return (
    <>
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
            onPrivacyPolicy={handlePrivacyPolicy}
            onTermsOfUse={handleTermsOfUse}
            onLanguageToggle={handleLanguageToggle}
            currentLanguage={i18n.language}
          />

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
          console.log('Main component: onLaunchViaPumpFun called');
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
    </>
  );
};

export default SideDrawer; 