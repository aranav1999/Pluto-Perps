import React, { useEffect } from 'react';
import { updateManager } from '../services/updateManager';
import { useUpdateToast } from '../hooks/useUpdateToast';

/**
 * Update toast manager that shows toast notifications for OTA updates
 * and allows users to tap to install them. Replaces the silent AutoUpdateManager.
 */
export const UpdateToastManager: React.FC = () => {
  // Initialize the update toast hook - user controls when to download/install via toast
  useUpdateToast({
    enableAutoDownload: false, // Let user tap to download
    enableToastNotifications: true,
  });

  // Initialize the update manager
  useEffect(() => {
    const initialize = async () => {
      try {
        console.log('🔄 Initializing UpdateToastManager with manual control...');
        await updateManager.initialize();
        console.log('✅ UpdateToastManager initialized - user will control updates via toast');
        
        // Immediately check for updates on startup
        setTimeout(() => {
          console.log('🔍 Performing initial update check...');
          updateManager.checkForUpdate();
        }, 2000); // Small delay to let app fully initialize
      } catch (error) {
        console.error('❌ Failed to initialize UpdateToastManager:', error);
      }
    };

    initialize();

    // Cleanup on unmount
    return () => {
      updateManager.cleanup();
    };
  }, []);

  // This component doesn't render anything - it's purely for side effects
  return null;
};

export default UpdateToastManager;