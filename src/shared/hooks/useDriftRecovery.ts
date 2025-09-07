/**
 * useDriftRecovery - Hook for accessing drift recovery functionality
 * 
 * This hook provides:
 * 1. Easy access to recovery functions
 * 2. Status monitoring for when recovery is needed
 * 3. Integration with recovery modal
 * 4. Health check capabilities
 */

import { useState, useCallback, useEffect } from 'react';
import { useAppSelector } from './useReduxHooks';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { driftRecoveryService } from '@/shared/services/driftRecoveryService';
import type { DriftHealthCheck } from '@/shared/services/driftRecoveryService';

interface DriftRecoveryState {
  // Health status
  isHealthy: boolean;
  needsRecovery: boolean;
  isStuckInLoading: boolean;
  
  // Current operations
  isRunningHealthCheck: boolean;
  isRunningRecovery: boolean;
  
  // Results
  lastHealthCheck: DriftHealthCheck | null;
  lastError: string | null;
  
  // Methods
  runHealthCheck: () => Promise<void>;
  triggerSmartRecovery: () => Promise<boolean>;
  triggerManualRecovery: () => Promise<boolean>;
  triggerEmergencyReset: () => Promise<boolean>;
  canTriggerRecovery: boolean;
}

export const useDriftRecovery = (): DriftRecoveryState => {
  const walletAddress = useAppSelector(state => state.auth.address);
  const driftService = useAppSelector(state => state.driftService);
  const portfolioLoading = useAppSelector(state => state.portfolio.perpBalanceLoading);
  
  const [isRunningHealthCheck, setIsRunningHealthCheck] = useState(false);
  const [isRunningRecovery, setIsRunningRecovery] = useState(false);
  const [lastHealthCheck, setLastHealthCheck] = useState<DriftHealthCheck | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  // Determine if system is stuck in loading
  const isStuckInLoading = driftService.isInitializing && portfolioLoading && 
    driftService.lastInitializationTime && 
    (Date.now() - driftService.lastInitializationTime) > 60000; // 1 minute

  // Determine if recovery is needed
  const needsRecovery = !driftService.isReady && 
    (driftService.status === 'error' || 
     driftService.circuitBreakerOpen || 
     isStuckInLoading ||
     driftService.errorCount >= 2);

  // Determine overall health
  const isHealthy = driftService.isReady && 
    !driftService.circuitBreakerOpen && 
    !isStuckInLoading && 
    driftService.status !== 'error';

  // Can trigger recovery if we have a wallet and not already running recovery
  const canTriggerRecovery = !!walletAddress && !isRunningRecovery;

  // Auto-run health check when issues are detected
  useEffect(() => {
    if (needsRecovery && walletAddress && !isRunningHealthCheck && !lastHealthCheck) {
      runHealthCheck();
    }
  }, [needsRecovery, walletAddress, isRunningHealthCheck, lastHealthCheck]);

  const runHealthCheck = useCallback(async () => {
    if (!walletAddress || isRunningHealthCheck) return;
    
    setIsRunningHealthCheck(true);
    setLastError(null);
    
    try {
      const result = await driftRecoveryService.performHealthCheck(walletAddress);
      setLastHealthCheck(result);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      setLastError(errorMessage);
      console.error('Health check failed:', error);
    } finally {
      setIsRunningHealthCheck(false);
    }
  }, [walletAddress, isRunningHealthCheck]);

  const triggerSmartRecovery = useCallback(async (): Promise<boolean> => {
    if (!walletAddress || isRunningRecovery) return false;
    
    setIsRunningRecovery(true);
    setLastError(null);
    
    try {
      const result = await driftRecoveryService.performSmartRecovery(walletAddress);
      
      if (result.success) {
        // Refresh health check after successful recovery
        setTimeout(() => {
          runHealthCheck();
        }, 1000);
      } else {
        setLastError(result.errors.join(', ') || 'Smart recovery failed');
      }
      
      return result.success;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      setLastError(errorMessage);
      console.error('Smart recovery failed:', error);
      return false;
    } finally {
      setIsRunningRecovery(false);
    }
  }, [walletAddress, isRunningRecovery, runHealthCheck]);

  const triggerManualRecovery = useCallback(async (): Promise<boolean> => {
    if (!walletAddress || isRunningRecovery) return false;
    
    setIsRunningRecovery(true);
    setLastError(null);
    
    try {
      const result = await unifiedDriftManager.triggerManualRecovery(walletAddress);
      
      if (!result.success) {
        setLastError(result.message);
      } else {
        // Refresh health check after successful recovery
        setTimeout(() => {
          runHealthCheck();
        }, 1000);
      }
      
      return result.success;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      setLastError(errorMessage);
      console.error('Manual recovery failed:', error);
      return false;
    } finally {
      setIsRunningRecovery(false);
    }
  }, [walletAddress, isRunningRecovery, runHealthCheck]);

  const triggerEmergencyReset = useCallback(async (): Promise<boolean> => {
    if (!walletAddress || isRunningRecovery) return false;
    
    setIsRunningRecovery(true);
    setLastError(null);
    
    try {
      const result = await unifiedDriftManager.triggerEmergencyReset(walletAddress);
      
      if (!result.success) {
        setLastError(result.message);
      }
      
      // Note: Emergency reset usually requires app restart, so we don't refresh health check
      return result.success;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      setLastError(errorMessage);
      console.error('Emergency reset failed:', error);
      return false;
    } finally {
      setIsRunningRecovery(false);
    }
  }, [walletAddress, isRunningRecovery]);

  return {
    isHealthy,
    needsRecovery,
    isStuckInLoading,
    isRunningHealthCheck,
    isRunningRecovery,
    lastHealthCheck,
    lastError,
    runHealthCheck,
    triggerSmartRecovery,
    triggerManualRecovery,
    triggerEmergencyReset,
    canTriggerRecovery,
  };
};

/**
 * Hook specifically for showing recovery modal when needed
 */
export const useDriftRecoveryModal = () => {
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);
  const recovery = useDriftRecovery();

  const checkAndShowRecoveryModal = useCallback(() => {
    if (recovery.needsRecovery && recovery.canTriggerRecovery) {
      setShowRecoveryModal(true);
    }
  }, [recovery.needsRecovery, recovery.canTriggerRecovery]);

  const hideRecoveryModal = useCallback(() => {
    setShowRecoveryModal(false);
  }, []);

  // Auto-show modal for critical issues
  useEffect(() => {
    if (recovery.isStuckInLoading || 
        (recovery.lastHealthCheck && recovery.lastHealthCheck.criticalIssues.length > 0)) {
      // Show modal after a delay to avoid showing immediately on app start
      const timer = setTimeout(() => {
        if (recovery.needsRecovery && recovery.canTriggerRecovery) {
          setShowRecoveryModal(true);
        }
      }, 5000); // 5 second delay

      return () => clearTimeout(timer);
    }
  }, [recovery.isStuckInLoading, recovery.lastHealthCheck, recovery.needsRecovery, recovery.canTriggerRecovery]);

  return {
    ...recovery,
    showRecoveryModal,
    checkAndShowRecoveryModal,
    hideRecoveryModal,
  };
};
