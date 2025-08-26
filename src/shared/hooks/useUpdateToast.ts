import { useEffect, useRef } from 'react';
import { updateManager, UpdateState } from '../services/updateManager';
import { useToast } from '../contexts/ToastContext';

interface UseUpdateToastOptions {
  enableAutoDownload?: boolean;
  enableToastNotifications?: boolean;
}

export function useUpdateToast(options: UseUpdateToastOptions = {}) {
  const { 
    enableAutoDownload = true, 
    enableToastNotifications = true 
  } = options;
  
  const { addToast, removeToast } = useToast();
  const previousStateRef = useRef<UpdateState | null>(null);
  const updateNotificationIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enableToastNotifications) {
      console.log('🔕 Update toast notifications disabled');
      return;
    }

    console.log('🔄 Setting up update toast listener...');
    const unsubscribe = updateManager.subscribe((currentState) => {
      const previousState = previousStateRef.current;
      
      console.log('📊 Update state change detected:', {
        previous: previousState ? {
          isUpdateAvailable: previousState.isUpdateAvailable,
          isUpdatePending: previousState.isUpdatePending,
        } : 'null',
        current: {
          isUpdateAvailable: currentState.isUpdateAvailable,
          isUpdatePending: currentState.isUpdatePending,
        }
      });
      
      // Handle first state change (initialization) - show toast if update is available/pending
      if (!previousState) {
        console.log('🔄 Initial state check - checking for existing updates...');
        
        // Show single unified toast with delay if update is available or pending
        if (currentState.isUpdateAvailable || currentState.isUpdatePending) {
          // Always show the same message regardless of state - let the tap handler decide what to do
          const message = 'New update available | Tap to update';
          
          console.log('⏰ Scheduling single unified update toast to show in 2 seconds');
          
          // Delay toast appearance to ensure user notices it after app fully loads
          setTimeout(() => {
            console.log('🎯 Showing single persistent update toast on app start');
            const toastId = addToast(
              message,
              false, // not error
              false, // always neutral for consistency (neon green)
              undefined, // no logo
              'high' // high priority for updates
            );
            
            updateNotificationIdRef.current = toastId;
          }, 2000); // 2 second delay
        }
        
        previousStateRef.current = currentState;
        return;
      }

      // Update available - show toast (only if not already shown)
      if (!previousState.isUpdateAvailable && currentState.isUpdateAvailable) {
        console.log('🔄 New update detected, showing single persistent toast');
        
        // Remove any existing toast first to prevent duplicates
        if (updateNotificationIdRef.current) {
          removeToast(updateNotificationIdRef.current);
        }
        
        const toastId = addToast(
          'New update available | Tap to update',
          false, // not error
          false, // neutral state for consistent neon green
          undefined, // no logo
          'high' // high priority for updates
        );
        
        updateNotificationIdRef.current = toastId;
        console.log('🎯 Single persistent toast notification added with ID:', toastId);

        // Only auto-download if explicitly enabled, but don't auto-install
        if (enableAutoDownload) {
          console.log('📥 Starting background download of update...');
          setTimeout(() => {
            updateManager.autoDownloadUpdate();
          }, 1000); // Small delay to let toast show first
        }
      }

      // Update downloaded and ready - DON'T show new toast, keep the existing one
      if (!previousState.isUpdatePending && currentState.isUpdatePending) {
        console.log('🔄 Update downloaded and ready - keeping existing toast (no new toast)');
        
        // Keep the existing toast, don't create a new one
        // The user can tap the same "Tap to update" toast to install
        // This prevents the second popup from appearing
      }

      // Update applied or error occurred - clear toast
      if (currentState.error || (!currentState.isUpdateAvailable && !currentState.isUpdatePending)) {
        if (updateNotificationIdRef.current) {
          removeToast(updateNotificationIdRef.current);
          updateNotificationIdRef.current = null;
        }

        // Show error toast if there's an error
        if (currentState.error && currentState.error !== previousState?.error) {
          // Remove the existing update toast first
          if (updateNotificationIdRef.current) {
            removeToast(updateNotificationIdRef.current);
            updateNotificationIdRef.current = null;
          }
          
          addToast(
            currentState.error,
            true, // error state
            false,
            undefined,
            'high'
          );
        }
      }

      previousStateRef.current = currentState;
    });

    return unsubscribe;
  }, [enableToastNotifications, enableAutoDownload, addToast, removeToast]);

  // Handle toast tap - trigger appropriate action
  const handleUpdateToastTap = () => {
    const currentState = updateManager.getState();
    
    if (currentState.isUpdateAvailable && !currentState.isDownloadingUpdate) {
      console.log('🔄 User tapped update toast - downloading update');
      updateManager.downloadUpdate();
    } else if (currentState.isUpdatePending) {
      console.log('🔄 User tapped update toast - applying update');
      updateManager.applyUpdate();
    } else if (currentState.isDownloadingUpdate) {
      console.log('🔄 Update already downloading, showing progress');
      // Toast will naturally show the downloading state
    }
  };

  return {
    handleUpdateToastTap,
    currentUpdateState: updateManager.getState(),
  };
}