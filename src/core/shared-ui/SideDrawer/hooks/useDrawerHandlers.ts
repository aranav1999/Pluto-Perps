import { useState, useCallback, useRef } from 'react';
import { Platform, Clipboard, Alert, Animated, Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { State } from 'react-native-gesture-handler';
import { usePrivy } from '@privy-io/expo';
import { changeLanguage } from '@/shared/i18n';
import { deletePrivyUser } from '../services/privyDeleteUser';
import { useDrift } from '@/modules/wallet-providers/hooks/useDriftClient';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { startAccountDeletion, endAccountDeletion, deletePerpsAccount } from '@/shared/state/driftService/reducer';
import { clearAllReduxState } from '@/shared/utils/clearReduxState';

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
  hideToast: () => void,
  // New pan gesture handlers
  handleDrawerPanGesture: (translationX: number, velocityX: number) => { clampedTranslation: number; progress: number },
  handleDrawerPanEnd: (translationX: number, velocityX: number, onComplete?: () => void) => void
) => {
  const [isCopied, setIsCopied] = useState(false);
  const navigation = useNavigation();
  const { user } = usePrivy();
  const { driftService } = useDrift();
  const dispatch = useAppDispatch();

  // Delete Perps Account Modal State
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deleteModalState, setDeleteModalState] = useState<'confirmation' | 'progress' | 'success' | 'error'>('confirmation');
  const [deleteProgressStep, setDeleteProgressStep] = useState('');
  const [deleteErrorMessage, setDeleteErrorMessage] = useState<string>('');

  // Protection flag to prevent modal from being affected by drawer state changes
  const deleteModalActiveRef = useRef(false);

  // Instrumented setDeleteModalVisible to track what's setting it
  const setDeleteModalVisibleWithLogging = useCallback((visible: boolean, caller: string) => {
    console.log(`🔥 MODAL STATE CHANGE: ${caller} setting deleteModalVisible to ${visible}`);
    console.trace(`🔍 Stack trace for modal visibility change`);
    setDeleteModalVisible(visible);
  }, []);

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
      // @ts-ignore - Navigation type is generic
      navigation.navigate('BrowserScreen', { uri: url });
    }
    onClose();
  }, [walletAddress, onClose, navigation]);

  const handlePrivacyPolicy = useCallback(() => {
    // @ts-ignore - Navigation type is generic
    navigation.navigate('BrowserScreen', { uri: 'https://plutomobile.app/privacy-policy' });
    onClose();
  }, [onClose, navigation]);

  const handleTermsOfUse = useCallback(() => {
    // @ts-ignore - Navigation type is generic
    navigation.navigate('BrowserScreen', { uri: 'https://plutomobile.app/terms-and-conditions' });
    onClose();
  }, [onClose, navigation]);

  const handleSocialLink = useCallback((url: string) => {
    // @ts-ignore - Navigation type is generic
    navigation.navigate('BrowserScreen', { uri: url });
    onClose();
  }, [navigation, onClose]);

  const handleReview = useCallback(() => {
    const appStoreUrl = Platform.OS === 'ios'
      ? 'https://apps.apple.com'
      : 'https://play.google.com/store';
    
    // @ts-ignore - Navigation type is generic
    navigation.navigate('BrowserScreen', { uri: appStoreUrl });
    onClose();
  }, [onClose, navigation]);

  // Open Twitter directly in app if installed, else fallback to system browser
  const handleOpenTwitterApp = useCallback(async () => {
    try {
      const appUrl = 'twitter://user?screen_name=plutomobileapp';
      const webUrl = 'https://x.com/plutomobileapp';
      const supported = await Linking.canOpenURL(appUrl);
      if (supported) {
        await Linking.openURL(appUrl);
      } else {
        // Fallback to opening in system browser (not in-app)
        await Linking.openURL(webUrl);
      }
    } catch (e) {
      try {
        await Linking.openURL('https://x.com/plutomobileapp');
      } catch (ignored) {
        console.warn('Failed to open Twitter link', e);
      }
    } finally {
      onClose();
    }
  }, [onClose]);

  const handleFAQ = useCallback(() => {
    const faqUrl = 'https://plutomobile.app/faq';
    // @ts-ignore - Navigation type is generic
    navigation.navigate('BrowserScreen', { uri: faqUrl });
    onClose();
  }, [onClose, navigation]);

  const handleSupport = useCallback(() => {
    const supportUrl = 'https://t.me/plutobysend';
    // @ts-ignore - Navigation type is generic
    navigation.navigate('BrowserScreen', { uri: supportUrl });
    onClose();
  }, [onClose, navigation]);

  const handleLaunchViaPumpFun = useCallback(() => {
    console.log('handleLaunchToken called - navigating to LaunchedTokens');
    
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
    
    if (!driftService) {
      showToast('Drift service not available. Please try again later.', true);
      return;
    }

    // TEST: Don't close drawer, show modal immediately to test if drawer closing is the issue
    console.log('🔥 TESTING: Showing modal immediately WITHOUT closing drawer');
    deleteModalActiveRef.current = true;
    setDeleteModalState('confirmation');
    setDeleteModalVisibleWithLogging(true, 'handleDeletePerpsAccount - IMMEDIATE TEST');
  }, [driftService, showToast, setDeleteModalVisibleWithLogging]);

  const handleConfirmDelete = useCallback(async () => {
    if (!driftService) {
      setDeleteModalState('error');
      setDeleteErrorMessage('Drift service not available. Please try again later.');
      return;
    }

    try {
      console.log('🚀 COORDINATED: Starting account deletion with backend sync...');
      
      // Switch to progress state
      setDeleteModalState('progress');
      
      // Get the active subaccount ID for deletion
      const subAccountId = driftService.getActiveSubAccountId();

      // ✅ CRITICAL: Use Redux thunk for coordinated deletion (includes backend sync)
      const deletionPromise = dispatch(deletePerpsAccount({
        subAccountId,
        options: {
          allowActiveSubaccountDeletion: true, // Allow deletion of active subaccount
          forceDelete: false // Keep safety checks but allow active account deletion
        }
      })).unwrap(); // unwrap() to get the actual promise result

      // ✅ VISUAL PROGRESS: Show nice loading steps for UX (runs parallel to deletion)
      const visualProgressPromise = (async () => {
        // Step 1: Settling positions and orders (1.5 seconds for visual appeal)
        setDeleteProgressStep('Settling positions and orders...');
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        // Step 2: Withdrawing funds (2 seconds for visual appeal)
        setDeleteProgressStep('Withdrawing funds to wallet...');
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Step 3: Finalizing deletion (1.5 seconds for visual appeal)
        setDeleteProgressStep('Finalizing account deletion...');
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        // Step 4: Cleanup (1 second for visual appeal)
        setDeleteProgressStep('Cleaning up account data...');
        await new Promise(resolve => setTimeout(resolve, 1000));
      })();

      // Wait for BOTH the actual deletion AND visual progress to complete
      // This ensures deletion happens as fast as possible, but UI shows full progress
      const [deletionResult] = await Promise.all([
        deletionPromise,
        visualProgressPromise
      ]);

      console.log('✅ Coordinated account deletion completed:', deletionResult.message);

      // Show success state
      if (deleteModalActiveRef.current) {
        setDeleteModalState('success');

        // Auto-close after success
        setTimeout(() => {
          if (deleteModalActiveRef.current) {
            deleteModalActiveRef.current = false;
            setDeleteModalVisibleWithLogging(false, 'success auto-close after 2.5s');
            setDeleteModalState('confirmation');
            setDeleteProgressStep('');
            onClose();
          }
        }, 2500); // Slightly longer to appreciate the success state
      }

    } catch (error: any) {
      console.error('Error deleting perps account:', error);
      
      // Show error state only if modal is still active
      if (deleteModalActiveRef.current) {
        setDeleteModalState('error');
        setDeleteErrorMessage(error.message || 'Failed to delete perps account. Please try again.');
      }
    }
  }, [driftService, dispatch, onClose, setDeleteModalVisibleWithLogging]);

  const handleCloseDeleteModal = useCallback(() => {
    deleteModalActiveRef.current = false;
    setDeleteModalVisibleWithLogging(false, 'handleCloseDeleteModal - user manually closed');
    setDeleteModalState('confirmation');
    setDeleteProgressStep('');
    setDeleteErrorMessage('');
  }, [setDeleteModalVisibleWithLogging]);

  const handleRetryDelete = useCallback(() => {
    setDeleteModalState('confirmation');
    setDeleteErrorMessage('');
  }, []);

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
      console.log(`🗑️ Starting wallet deletion process for user DID: ${user.id}`);
      
      // Show loading alert
      Alert.alert(
        'Deleting Wallet',
        'Please wait while we delete your wallet...',
        [],
        { cancelable: false }
      );

      // Step 1: Delete user from Privy servers first (before clearing local state)
      console.log('🌐 Deleting user from Privy servers...');
      const result = await deletePrivyUser(user.id);

      if (!result.success) {
        console.error('User deletion failed:', result.error);
        Alert.alert(
          'Deletion Failed',
          result.error || 'Failed to delete wallet. Please try again.',
          [{ text: 'OK' }]
        );
        return;
      }

      console.log('✅ User deletion from Privy servers successful');

      // Step 2: Clear all local state (Redux + AsyncStorage)
      console.log('🧹 Starting comprehensive local state clearing...');
      await clearAllReduxState();
      console.log('✅ Local state cleared successfully');

      // Step 3: Call logout to handle Privy SDK cleanup and navigation
      console.log('🔄 Performing logout and navigation...');
      onLogout();
      
      // Close the main drawer
      onClose();
      
      console.log('✅ Wallet deletion process completed successfully');
      
      Alert.alert(
        'Wallet Deleted',
        'Your wallet has been successfully deleted. You have been logged out.',
        [{ text: 'OK' }],
        { cancelable: false }
      );

    } catch (error: any) {
      console.error('❌ Error during wallet deletion process:', error);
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

  // Main drawer pan gesture handlers
  const onDrawerGestureEvent = useCallback(
    (event: any) => {
      const { translationX, velocityX } = event.nativeEvent;
      handleDrawerPanGesture(translationX, velocityX);
    },
    [handleDrawerPanGesture]
  );

  const onDrawerHandlerStateChange = useCallback((event: any) => {
    if (event.nativeEvent.oldState === State.ACTIVE) {
      const { translationX, velocityX } = event.nativeEvent;
      handleDrawerPanEnd(translationX, velocityX, onClose);
    }
  }, [handleDrawerPanEnd, onClose]);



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
    handleOpenTwitterApp,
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
    // Pan gesture handlers
    onDrawerGestureEvent,
    onDrawerHandlerStateChange,
  };
}; 