import React, { useEffect } from 'react';
import { useUpdates } from '@/shared/hooks/useUpdates';

/**
 * Silent auto-update manager that automatically downloads and applies updates
 * without showing any UI to the user. This replaces the UpdateNotificationBanner
 * for a seamless update experience.
 */
export const AutoUpdateManager: React.FC = () => {
  const {
    isUpdateAvailable,
    isUpdatePending,
    isDownloadingUpdate,
    downloadUpdate,
    applyUpdate,
  } = useUpdates();

  // Automatically download updates when they become available
  useEffect(() => {
    if (isUpdateAvailable && !isDownloadingUpdate) {
      console.log('🔄 Auto-downloading update...');
      downloadUpdate();
    }
  }, [isUpdateAvailable, isDownloadingUpdate, downloadUpdate]);

  // Automatically apply updates when they're ready (with a small delay for better UX)
  useEffect(() => {
    if (isUpdatePending) {
      console.log('⏰ Update downloaded, applying in 3 seconds...');
      const timer = setTimeout(() => {
        console.log('🔄 Auto-applying update...');
        applyUpdate();
      }, 3000); // 3 second delay to let current operations complete

      return () => clearTimeout(timer);
    }
  }, [isUpdatePending, applyUpdate]);

  // This component doesn't render anything - it's purely for side effects
  return null;
};

export default AutoUpdateManager;
