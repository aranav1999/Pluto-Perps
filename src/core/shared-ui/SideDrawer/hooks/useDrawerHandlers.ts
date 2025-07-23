import { useState, useCallback } from 'react';
import { Platform, Linking, Clipboard, Alert, Animated } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { State } from 'react-native-gesture-handler';
import { usePrivy } from '@privy-io/expo';
import { changeLanguage } from '@/shared/i18n';
import { deletePrivyUser } from '../services/privyDeleteUser';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { startAccountDeletion, endAccountDeletion } from '@/shared/state/driftService/reducer';

const DRAG_THRESHOLD = 150;

export const useDrawerHandlers = (
  walletAddress: string | null,
  animateCopyButton: (onComplete?: () => void) => void,
  animateExportDrawerClose: () => void,
  animateTokenOptionsDrawerClose: () => void,
  animateManageWalletDrawerClose: () => void,
  animateDeleteWarningDrawerClose: () => void,
  onClose: () => void,
  onLogout: () => void,
  dragY: Animated.Value,
  tokenOptionsDragY: Animated.Value,
  manageWalletDragY: Animated.Value,
  deleteWarningDragY: Animated.Value,
  showToast: (message: string, isError?: boolean, showLoading?: boolean, isSuccess?: boolean) => void,
  hideToast: () => void
) => {
  const [isCopied, setIsCopied] = useState(false);
  const navigation = useNavigation();
  const { user } = usePrivy();
  const { driftService } = useDrift();
  const dispatch = useAppDispatch();

  const handleCopyAddress = useCallback(async () => {
    if (walletAddress) {
      Clipboard.setString(walletAddress);
      setIsCopied(true);
      animateCopyButton(() => {
        setIsCopied(false);
      });
    }
  }, [walletAddress, animateCopyButton]);

  const handleNavigateToExplorer = useCallback(() => {
    if (walletAddress) {
      const url = `https://solscan.io/account/${walletAddress}`;
      Linking.openURL(url);
    }
    onClose();
  }, [walletAddress, onClose]);

  const handlePrivacyPolicy = useCallback(() => {
    Linking.openURL('https://plutomobile.app/privacy-policy');
    onClose();
  }, [onClose]);

  const handleTermsOfUse = useCallback(() => {
    Linking.openURL('https://plutomobile.app/terms-and-conditions');
    onClose();
  }, [onClose]);

  const handleSocialLink = useCallback((url: string) => {
    Linking.openURL(url);
  }, []);

  const handleReview = useCallback(() => {
    const appStoreUrl = Platform.OS === 'ios'
      ? 'itms-apps://apps.apple.com'
      : 'market://';

    Linking.canOpenURL(appStoreUrl).then(supported => {
      if (supported) {
        Linking.openURL(appStoreUrl);
      } else {
        const webUrl = Platform.OS === 'ios'
          ? 'https://apps.apple.com'
          : 'https://play.google.com/store';
        Linking.openURL(webUrl);
      }
    }).catch(() => {
      const webUrl = Platform.OS === 'ios'
        ? 'https://apps.apple.com'
        : 'https://play.google.com/store';
      Linking.openURL(webUrl);
    });

    onClose();
  }, [onClose]);

  const handleFAQ = useCallback(() => {
    const faqUrl = 'https://docs.google.com/document/d/1LDBek1feSqv2ymCRkpSX48gLRcM2tfiZ-Z8junLWvfI/edit?tab=t.fre5yjx012o0';
    Linking.openURL(faqUrl);
    onClose();
  }, [onClose]);

  const handleSupport = useCallback(() => {
    const supportUrl = 'https://t.me/plutobysend';
    Linking.openURL(supportUrl);
    onClose();
  }, [onClose]);

  const handleLaunchViaPumpFun = useCallback(() => {
    console.log('handleLaunchViaPumpFun called - navigating to Pumpfun');
    
    // Close the token options drawer first
    animateTokenOptionsDrawerClose();
    
    // Small delay to ensure drawer closes, then close main drawer and navigate
    setTimeout(() => {
      console.log('Closing main drawer and navigating to Pumpfun');
      onClose();
      // @ts-ignore - Navigation type is generic
      navigation.navigate('Pumpfun');
    }, 300); // Slightly longer delay to ensure smooth animation
  }, [animateTokenOptionsDrawerClose, onClose, navigation]);

  const handleViewMyTokens = useCallback(() => {
    console.log('handleViewMyTokens called - navigating to LaunchedTokens');
    
    // Close the token options drawer first
    animateTokenOptionsDrawerClose();
    
    // Small delay to ensure drawer closes, then close main drawer and navigate
    setTimeout(() => {
      console.log('Closing main drawer and navigating to LaunchedTokens');
      onClose();
      // @ts-ignore - Navigation type is generic
      navigation.navigate('LaunchedTokens');
    }, 300); // Slightly longer delay to ensure smooth animation
  }, [animateTokenOptionsDrawerClose, onClose, navigation]);

  const handleLanguageToggle = useCallback(async (value: boolean) => {
    const newLanguage = value ? 'zh' : 'en';
    await changeLanguage(newLanguage);
  }, []);



  const handleDeletePerpsAccount = useCallback(async () => {
    console.log('handleDeletePerpsAccount called');
    
    // Close the manage wallet drawer first
    animateManageWalletDrawerClose();

    if (!driftService) {
      showToast('Drift service not available. Please try again later.', true);
      return;
    }

    // ✅ Enhanced UX: Show confirmation with CustomToast instead of Alert
    // For confirmation, we still need Alert since CustomToast doesn't handle user choice
    // But we'll make it more elegant
    Alert.alert(
      'Delete Perps Account',
      'This will permanently delete your Drift perpetuals trading account. All your funds will be automatically withdrawn to your wallet before deletion. This action cannot be undone.\n\nDo you want to continue?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              console.log('Attempting to delete perps account...');
              
              // ✅ Track deletion in Redux to prevent race conditions
              const subAccountId = driftService.getActiveSubAccountId();
              dispatch(startAccountDeletion({ subAccountId }));
              
              // ✅ Show elegant loading toast instead of blocking alert
              showToast('Deleting perps account...', false, true);

              const result = await driftService.deleteSubAccount(undefined, {
                allowActiveSubaccountDeletion: true, // Allow deletion of active subaccount
                forceDelete: false // Keep safety checks but allow active account deletion
              });

              // ✅ Clear deletion loading state
              dispatch(endAccountDeletion());

              // ✅ Hide loading toast and show success
              hideToast();
              showToast('Account deleted successfully', false, false, true);

              // Close the main drawer after a brief delay to let user see success
              setTimeout(() => {
                onClose();
              }, 2000);

            } catch (error: any) {
              console.error('Error deleting perps account:', error);
              
              // ✅ Clear deletion loading state on error
              dispatch(endAccountDeletion());
              
              // ✅ Hide loading and show error toast
              hideToast();
              showToast(
                error.message || 'Failed to delete perps account. Please try again.',
                true
              );
            }
          },
        },
      ]
    );
  }, [animateManageWalletDrawerClose, driftService, onClose, showToast, hideToast, dispatch]);

  const handleDeleteWallet = useCallback(async () => {
    console.log('handleDeleteWallet called');
    
    // Close the manage wallet drawer first
    animateManageWalletDrawerClose();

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
      
      // Show loading alert
      const loadingAlert = Alert.alert(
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
                // Close the main drawer and logout
                onClose();
                onLogout();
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
  }, [animateManageWalletDrawerClose, user, onClose, onLogout]);

  // Gesture handlers for export drawer
  const onExportGestureEvent = useCallback(
    (event: any) => {
      const { translationY } = event.nativeEvent;
      // Only allow downward movement (positive values)
      const clampedValue = Math.max(0, translationY);
      dragY.setValue(clampedValue);
    },
    [dragY]
  );

  const onExportHandlerStateChange = useCallback((event: any) => {
    if (event.nativeEvent.oldState === State.ACTIVE) {
      const { translationY, velocityY } = event.nativeEvent;

      if (translationY > DRAG_THRESHOLD || velocityY > 1000) {
        animateExportDrawerClose();
      } else {
        Animated.spring(dragY, {
          toValue: 0,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }).start();
      }
    }
  }, [animateExportDrawerClose, dragY]);

  // Gesture handlers for token options drawer
  const onTokenOptionsGestureEvent = useCallback(
    (event: any) => {
      const { translationY } = event.nativeEvent;
      // Only allow downward movement (positive values)
      const clampedValue = Math.max(0, translationY);
      tokenOptionsDragY.setValue(clampedValue);
    },
    [tokenOptionsDragY]
  );

  const onTokenOptionsHandlerStateChange = useCallback((event: any) => {
    if (event.nativeEvent.oldState === State.ACTIVE) {
      const { translationY, velocityY } = event.nativeEvent;

      if (translationY > DRAG_THRESHOLD || velocityY > 1000) {
        animateTokenOptionsDrawerClose();
      } else {
        Animated.spring(tokenOptionsDragY, {
          toValue: 0,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }).start();
      }
    }
  }, [animateTokenOptionsDrawerClose, tokenOptionsDragY]);

  // Gesture handlers for manage wallet drawer
  const onManageWalletGestureEvent = useCallback(
    (event: any) => {
      const { translationY } = event.nativeEvent;
      // Only allow downward movement (positive values)
      const clampedValue = Math.max(0, translationY);
      manageWalletDragY.setValue(clampedValue);
    },
    [manageWalletDragY]
  );

  const onManageWalletHandlerStateChange = useCallback((event: any) => {
    if (event.nativeEvent.oldState === State.ACTIVE) {
      const { translationY, velocityY } = event.nativeEvent;

      if (translationY > DRAG_THRESHOLD || velocityY > 1000) {
        animateManageWalletDrawerClose();
      } else {
        Animated.spring(manageWalletDragY, {
          toValue: 0,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }).start();
      }
    }
  }, [animateManageWalletDrawerClose, manageWalletDragY]);

  // Gesture handlers for delete warning drawer
  const onDeleteWarningGestureEvent = useCallback(
    (event: any) => {
      const { translationY } = event.nativeEvent;
      // Only allow downward movement (positive values)
      const clampedValue = Math.max(0, translationY);
      deleteWarningDragY.setValue(clampedValue);
    },
    [deleteWarningDragY]
  );

  const onDeleteWarningHandlerStateChange = useCallback((event: any) => {
    if (event.nativeEvent.oldState === State.ACTIVE) {
      const { translationY, velocityY } = event.nativeEvent;

      if (translationY > DRAG_THRESHOLD || velocityY > 1000) {
        animateDeleteWarningDrawerClose();
      } else {
        Animated.spring(deleteWarningDragY, {
          toValue: 0,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }).start();
      }
    }
  }, [animateDeleteWarningDrawerClose, deleteWarningDragY]);

  return {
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
  };
}; 