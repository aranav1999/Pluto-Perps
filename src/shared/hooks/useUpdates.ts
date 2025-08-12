import { useEffect, useState } from 'react';
import { updateManager, UpdateState } from '../services/updateManager';

/**
 * Hook to access update state and controls
 */
export function useUpdates() {
  const [state, setState] = useState<UpdateState>(updateManager.getState());

  useEffect(() => {
    // Subscribe to update state changes
    const unsubscribe = updateManager.subscribe(setState);
    
    return unsubscribe;
  }, []);

  return {
    // State
    ...state,
    
    // Actions
    checkForUpdate: () => updateManager.checkForUpdate(),
    downloadUpdate: () => updateManager.downloadUpdate(),
    applyUpdate: () => updateManager.applyUpdate(),
    showUpdatePrompt: () => updateManager.showUpdatePrompt(),
    
    // Info
    updateInfo: updateManager.getUpdateInfo(),
  };
}

/**
 * Hook for simple update prompting (fire and forget)
 */
export function useAutoUpdatePrompt(options: {
  enableForegroundChecks?: boolean;
  showPromptAutomatically?: boolean;
} = {}) {
  const { 
    isUpdateAvailable, 
    isUpdatePending, 
    showUpdatePrompt,
    checkForUpdate 
  } = useUpdates();

  const {
    enableForegroundChecks = true,
    showPromptAutomatically = true
  } = options;

  useEffect(() => {
    if (showPromptAutomatically && (isUpdateAvailable || isUpdatePending)) {
      // Small delay to avoid showing immediately on app start
      const timer = setTimeout(() => {
        showUpdatePrompt();
      }, 2000);
      
      return () => clearTimeout(timer);
    }
  }, [isUpdateAvailable, isUpdatePending, showPromptAutomatically, showUpdatePrompt]);

  return {
    isUpdateAvailable,
    isUpdatePending,
    manualCheck: checkForUpdate,
    showPrompt: showUpdatePrompt,
  };
}
