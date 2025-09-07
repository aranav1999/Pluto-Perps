/**
 * DriftRecoveryModal - Emergency recovery UI for stuck drift states
 * 
 * This modal provides users with:
 * 1. Health check diagnostics
 * 2. Smart recovery options
 * 3. Emergency reset functionality
 * 4. Clear guidance on next steps
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { unifiedDriftManager } from '@/shared/services/unifiedDriftManager';
import { driftRecoveryService } from '@/shared/services/driftRecoveryService';
import { accountStatusManager } from '@/shared/services/accountStatusManager';
import type { DriftHealthCheck, DriftRecoveryReport } from '@/shared/services/driftRecoveryService';

interface DriftRecoveryModalProps {
  visible: boolean;
  onClose: () => void;
  onRecoverySuccess?: () => void;
}

const DriftRecoveryModal: React.FC<DriftRecoveryModalProps> = ({
  visible,
  onClose,
  onRecoverySuccess,
}) => {
  const walletAddress = useAppSelector(state => state.auth.address);
  const driftService = useAppSelector(state => state.driftService);
  
  const [healthCheck, setHealthCheck] = useState<DriftHealthCheck | null>(null);
  const [isRunningHealthCheck, setIsRunningHealthCheck] = useState(false);
  const [isRunningRecovery, setIsRunningRecovery] = useState(false);
  const [recoveryResult, setRecoveryResult] = useState<DriftRecoveryReport | null>(null);
  const [showAdvancedOptions, setShowAdvancedOptions] = useState(false);
  
  // ✅ NEW: Account status validation state
  const [accountStatusValidation, setAccountStatusValidation] = useState<any>(null);
  const [isValidatingAccountStatus, setIsValidatingAccountStatus] = useState(false);

  useEffect(() => {
    if (visible && walletAddress) {
      runHealthCheck();
      validateAccountStatus();
    }
  }, [visible, walletAddress]);

  const runHealthCheck = async () => {
    if (!walletAddress) return;
    
    setIsRunningHealthCheck(true);
    try {
      const result = await driftRecoveryService.performHealthCheck(walletAddress);
      setHealthCheck(result);
    } catch (error) {
      console.error('Health check failed:', error);
      setHealthCheck({
        isHealthy: false,
        issues: [],
        criticalIssues: ['Health check failed to run'],
        lastInitTime: null,
        cacheCorrupted: false,
        stuckInLoading: false,
        circuitBreakerOpen: false,
        recommendations: ['Try emergency reset or restart the app']
      });
    } finally {
      setIsRunningHealthCheck(false);
    }
  };

  const handleSmartRecovery = async () => {
    if (!walletAddress) return;
    
    setIsRunningRecovery(true);
    setRecoveryResult(null);
    
    try {
      const result = await driftRecoveryService.performSmartRecovery(walletAddress);
      setRecoveryResult(result);
      
      if (result.success) {
        // Refresh health check
        await runHealthCheck();
        
        // Notify parent of success
        onRecoverySuccess?.();
        
        Alert.alert(
          'Recovery Successful',
          'The drift service has been recovered. You can now close this dialog and try again.',
          [{ text: 'OK', onPress: onClose }]
        );
      }
    } catch (error) {
      console.error('Smart recovery failed:', error);
      setRecoveryResult({
        success: false,
        actions: [],
        errors: [String(error)],
        cacheCleared: false,
        servicesReset: false,
        reduxStateCleared: false,
        recommendations: ['Try emergency reset or restart the app']
      });
    } finally {
      setIsRunningRecovery(false);
    }
  };

  const handleEmergencyReset = async () => {
    Alert.alert(
      'Emergency Reset',
      'This will clear all drift data and cache. You will need to restart the app after this action. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            setIsRunningRecovery(true);
            try {
              const result = await unifiedDriftManager.triggerEmergencyReset(walletAddress!);
              
              Alert.alert(
                result.success ? 'Reset Complete' : 'Reset Issues',
                result.message,
                [
                  {
                    text: 'OK',
                    onPress: () => {
                      if (result.requiresAppRestart) {
                        // In a real app, this could trigger app restart
                        onClose();
                      } else {
                        onRecoverySuccess?.();
                        onClose();
                      }
                    }
                  }
                ]
              );
            } catch (error) {
              Alert.alert(
                'Reset Failed',
                'Emergency reset failed. Please force close and restart the app.',
                [{ text: 'OK' }]
              );
            } finally {
              setIsRunningRecovery(false);
            }
          }
        }
      ]
    );
  };

  // ✅ NEW: Account status validation function
  const validateAccountStatus = async () => {
    if (!walletAddress) return;
    
    setIsValidatingAccountStatus(true);
    try {
      const validation = accountStatusManager.validateAccountStatusConsistency(walletAddress);
      const summary = accountStatusManager.getAccountStatusSummary(walletAddress);
      
      setAccountStatusValidation({
        ...validation,
        ...summary
      });
      
      console.log('🔍 Account status validation completed:', validation);
    } catch (error) {
      console.error('❌ Account status validation failed:', error);
      setAccountStatusValidation({
        isConsistent: false,
        inconsistencies: [`Validation error: ${error}`],
        error: true
      });
    } finally {
      setIsValidatingAccountStatus(false);
    }
  };

  // ✅ NEW: Fix account status inconsistencies
  const fixAccountStatusInconsistencies = async () => {
    if (!walletAddress) return;
    
    setIsValidatingAccountStatus(true);
    try {
      console.log('🔧 User initiated account status fix');
      const success = await accountStatusManager.fixStateInconsistencies(walletAddress);
      
      if (success) {
        Alert.alert('✅ Status Fixed', 'Account status inconsistencies have been resolved.');
        // Refresh validation
        await validateAccountStatus();
        onRecoverySuccess?.();
      } else {
        Alert.alert('❌ Fix Failed', 'Could not fix account status inconsistencies. Try emergency reset.');
      }
    } catch (error) {
      console.error('❌ Account status fix failed:', error);
      Alert.alert('❌ Fix Failed', `Account status fix failed: ${error}`);
    } finally {
      setIsValidatingAccountStatus(false);
    }
  };

  // ✅ NEW: Deep account diagnostics to understand real blockchain state
  const runDeepAccountDiagnostics = async () => {
    if (!walletAddress) return;
    
    setIsValidatingAccountStatus(true);
    try {
      const activeDriftService = unifiedDriftManager.getDriftService();
      if (!activeDriftService) {
        Alert.alert('❌ Service Not Available', 'Drift service is not ready for diagnostics.');
        return;
      }

      console.log('🔬 Running deep account diagnostics...');
      
      // Run fresh discovery to see what really exists on blockchain
      const freshAccounts = await activeDriftService.performFreshAccountDiscovery();
      
      // Get server status
      const { store } = require('@/shared/state/store');
      const state = store.getState();
      const serverStatus = state.driftService.serverAccountStatus;
      
      // Get current Redux states
      const perpsHasAccount = state.perpsPositions.hasUserAccount[walletAddress] || false;
      const driftServiceHasAccount = state.driftService.hasUserAccount;
      
      const diagnostics = {
        serverRecord: serverStatus.hasAccount,
        blockchainAccounts: freshAccounts,
        perpsReduxState: perpsHasAccount,
        driftServiceState: driftServiceHasAccount,
        lastServerCheck: serverStatus.lastChecked ? new Date(serverStatus.lastChecked).toLocaleTimeString() : 'Never'
      };
      
      console.log('🔬 Account diagnostics results:', diagnostics);
      
      // Show detailed diagnostics to user
      const message = 
        `🔬 ACCOUNT DIAGNOSTICS:\n\n` +
        `🌐 Server Record: ${diagnostics.serverRecord ? 'HAS ACCOUNT' : 'NO ACCOUNT'}\n` +
        `⛓️ Blockchain: ${diagnostics.blockchainAccounts.length > 0 ? `FOUND [${diagnostics.blockchainAccounts.join(', ')}]` : 'NO ACCOUNTS'}\n` +
        `📊 Redux States:\n` +
        `  • perpsPositions: ${diagnostics.perpsReduxState}\n` +
        `  • driftService: ${diagnostics.driftServiceState}\n\n` +
        `🕐 Last Server Check: ${diagnostics.lastServerCheck}\n\n` +
        `${diagnostics.blockchainAccounts.length === 0 && diagnostics.serverRecord ? 
          '⚠️ DIAGNOSIS: Server has stale record. Account may have been deleted.' : 
          diagnostics.blockchainAccounts.length > 0 && !diagnostics.driftServiceState ?
          '⚠️ DIAGNOSIS: Account exists but state sync failed.' :
          '✅ DIAGNOSIS: States appear consistent.'
        }`;
      
      Alert.alert('🔬 Account Diagnostics', message, [
        { text: 'OK' }
      ]);
      
    } catch (error) {
      console.error('❌ Deep diagnostics failed:', error);
      Alert.alert('❌ Diagnostics Failed', `Could not run diagnostics: ${error}`);
    } finally {
      setIsValidatingAccountStatus(false);
    }
  };

  const handleManualRecovery = async () => {
    setIsRunningRecovery(true);
    try {
      const result = await unifiedDriftManager.triggerManualRecovery(walletAddress!);
      
      Alert.alert(
        result.success ? 'Recovery Complete' : 'Recovery Issues',
        result.message,
        [
          {
            text: 'OK',
            onPress: () => {
              if (result.success) {
                onRecoverySuccess?.();
                onClose();
              }
            }
          }
        ]
      );
    } catch (error) {
      Alert.alert(
        'Recovery Failed',
        'Manual recovery failed. Try emergency reset or restart the app.',
        [{ text: 'OK' }]
      );
    } finally {
      setIsRunningRecovery(false);
    }
  };

  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <View style={styles.modal}>
        <View style={styles.header}>
          <Text style={styles.title}>Drift Service Recovery</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Health Check Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>System Health</Text>
            
            {isRunningHealthCheck ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color="#3B82F6" />
                <Text style={styles.loadingText}>Checking system health...</Text>
              </View>
            ) : healthCheck ? (
              <View>
                <View style={[styles.healthStatus, healthCheck.isHealthy ? styles.healthy : styles.unhealthy]}>
                  <Text style={styles.healthStatusText}>
                    {healthCheck.isHealthy ? '✅ System is healthy' : '⚠️ Issues detected'}
                  </Text>
                </View>

                {healthCheck.criticalIssues.length > 0 && (
                  <View style={styles.issuesContainer}>
                    <Text style={styles.issuesTitle}>Critical Issues:</Text>
                    {healthCheck.criticalIssues.map((issue, index) => (
                      <Text key={index} style={styles.criticalIssue}>• {issue}</Text>
                    ))}
                  </View>
                )}

                {healthCheck.issues.length > 0 && (
                  <View style={styles.issuesContainer}>
                    <Text style={styles.issuesTitle}>Minor Issues:</Text>
                    {healthCheck.issues.map((issue, index) => (
                      <Text key={index} style={styles.minorIssue}>• {issue}</Text>
                    ))}
                  </View>
                )}

                {healthCheck.recommendations.length > 0 && (
                  <View style={styles.recommendationsContainer}>
                    <Text style={styles.recommendationsTitle}>Recommendations:</Text>
                    {healthCheck.recommendations.map((rec, index) => (
                      <Text key={index} style={styles.recommendation}>• {rec}</Text>
                    ))}
                  </View>
                )}
              </View>
            ) : (
              <TouchableOpacity onPress={runHealthCheck} style={styles.retryButton}>
                <Text style={styles.retryButtonText}>Run Health Check</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* ✅ NEW: Account Status Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Account Status</Text>
            
            {isValidatingAccountStatus ? (
              <View style={styles.statusContainer}>
                <ActivityIndicator size="small" color="#007AFF" />
                <Text style={styles.statusText}>Validating account status...</Text>
              </View>
            ) : accountStatusValidation ? (
              <View>
                {accountStatusValidation.isConsistent ? (
                  <View style={[styles.statusContainer, { backgroundColor: '#E8F5E8' }]}>
                    <Text style={styles.successText}>✅ Account status is consistent</Text>
                    <Text style={styles.detailText}>
                      perpsPositions: {accountStatusValidation.perpsHasAccount ? 'Has Account' : 'No Account'}
                    </Text>
                    <Text style={styles.detailText}>
                      driftService: {accountStatusValidation.driftServiceHasAccount ? 'Has Account' : 'No Account'}
                    </Text>
                  </View>
                ) : (
                  <View style={[styles.statusContainer, { backgroundColor: '#FFE8E8' }]}>
                    <Text style={styles.errorText}>❌ Account status inconsistency detected!</Text>
                    <Text style={styles.detailText}>This may cause the "Account Connection Issue" screen.</Text>
                    {accountStatusValidation.inconsistencies?.map((issue: string, index: number) => (
                      <Text key={index} style={styles.issueText}>• {issue}</Text>
                    ))}
                    
                    <TouchableOpacity
                      onPress={fixAccountStatusInconsistencies}
                      disabled={isValidatingAccountStatus}
                      style={[styles.actionButton, styles.primaryButton, { marginTop: 12 }]}
                    >
                      {isValidatingAccountStatus ? (
                        <ActivityIndicator size="small" color="white" />
                      ) : (
                        <Text style={styles.primaryButtonText}>🔧 Fix Account Status</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
                
                {/* ✅ NEW: Advanced diagnostics button */}
                <TouchableOpacity
                  onPress={runDeepAccountDiagnostics}
                  disabled={isValidatingAccountStatus}
                  style={[styles.actionButton, styles.secondaryButton, { marginTop: 8 }]}
                >
                  {isValidatingAccountStatus ? (
                    <ActivityIndicator size="small" color="#4B5563" />
                  ) : (
                    <Text style={styles.secondaryButtonText}>🔬 Deep Diagnostics</Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                <TouchableOpacity onPress={validateAccountStatus} style={styles.retryButton}>
                  <Text style={styles.retryButtonText}>Validate Account Status</Text>
                </TouchableOpacity>
                
                {/* ✅ NEW: Always show diagnostics option */}
                <TouchableOpacity
                  onPress={runDeepAccountDiagnostics}
                  disabled={isValidatingAccountStatus}
                  style={[styles.retryButton, { marginTop: 8, backgroundColor: '#F3F4F6' }]}
                >
                  {isValidatingAccountStatus ? (
                    <ActivityIndicator size="small" color="#4B5563" />
                  ) : (
                    <Text style={[styles.retryButtonText, { color: '#4B5563' }]}>🔬 Deep Diagnostics</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Recovery Options */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recovery Options</Text>
            
            {healthCheck && !healthCheck.isHealthy && (
              <>
                <TouchableOpacity
                  onPress={handleSmartRecovery}
                  disabled={isRunningRecovery}
                  style={[styles.actionButton, styles.primaryButton]}
                >
                  {isRunningRecovery ? (
                    <ActivityIndicator size="small" color="white" />
                  ) : (
                    <Text style={styles.primaryButtonText}>🔧 Smart Recovery</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleManualRecovery}
                  disabled={isRunningRecovery}
                  style={[styles.actionButton, styles.secondaryButton]}
                >
                  <Text style={styles.secondaryButtonText}>🔄 Manual Recovery</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setShowAdvancedOptions(!showAdvancedOptions)}
                  style={styles.advancedToggle}
                >
                  <Text style={styles.advancedToggleText}>
                    {showAdvancedOptions ? '▼' : '▶'} Advanced Options
                  </Text>
                </TouchableOpacity>

                {showAdvancedOptions && (
                  <TouchableOpacity
                    onPress={handleEmergencyReset}
                    disabled={isRunningRecovery}
                    style={[styles.actionButton, styles.dangerButton]}
                  >
                    <Text style={styles.dangerButtonText}>🚨 Emergency Reset</Text>
                  </TouchableOpacity>
                )}
              </>
            )}

            {healthCheck && healthCheck.isHealthy && (
              <View style={styles.healthyMessage}>
                <Text style={styles.healthyMessageText}>
                  System appears healthy. If you're still experiencing issues, try closing and reopening the app.
                </Text>
              </View>
            )}
          </View>

          {/* Recovery Result */}
          {recoveryResult && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Recovery Result</Text>
              <View style={[styles.resultContainer, recoveryResult.success ? styles.successResult : styles.errorResult]}>
                <Text style={styles.resultStatus}>
                  {recoveryResult.success ? '✅ Success' : '❌ Partial Success'}
                </Text>
                {recoveryResult.actions.length > 0 && (
                  <View style={styles.actionsContainer}>
                    <Text style={styles.actionsTitle}>Actions Taken:</Text>
                    {recoveryResult.actions.map((action, index) => (
                      <Text key={index} style={styles.action}>• {action}</Text>
                    ))}
                  </View>
                )}
                {recoveryResult.errors.length > 0 && (
                  <View style={styles.errorsContainer}>
                    <Text style={styles.errorsTitle}>Errors:</Text>
                    {recoveryResult.errors.map((error, index) => (
                      <Text key={index} style={styles.error}>• {error}</Text>
                    ))}
                  </View>
                )}
              </View>
            </View>
          )}

          {/* Debug Info */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Debug Information</Text>
            <View style={styles.debugContainer}>
              <Text style={styles.debugText}>Service Status: {driftService.status}</Text>
              <Text style={styles.debugText}>Is Ready: {driftService.isReady ? 'Yes' : 'No'}</Text>
              <Text style={styles.debugText}>Is Initializing: {driftService.isInitializing ? 'Yes' : 'No'}</Text>
              <Text style={styles.debugText}>Error Count: {driftService.errorCount}</Text>
              <Text style={styles.debugText}>Circuit Breaker: {driftService.circuitBreakerOpen ? 'Open' : 'Closed'}</Text>
              {driftService.error && (
                <Text style={styles.debugText}>Last Error: {driftService.error}</Text>
              )}
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  modal: {
    backgroundColor: 'white',
    borderRadius: 12,
    width: '90%',
    maxHeight: '80%',
    maxWidth: 500,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
  },
  closeButton: {
    padding: 4,
  },
  closeButtonText: {
    fontSize: 18,
    color: '#6B7280',
  },
  content: {
    maxHeight: 400,
  },
  section: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
  },
  loadingText: {
    marginLeft: 8,
    color: '#6B7280',
  },
  healthStatus: {
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
  },
  healthy: {
    backgroundColor: '#D1FAE5',
  },
  unhealthy: {
    backgroundColor: '#FEE2E2',
  },
  healthStatusText: {
    fontSize: 14,
    fontWeight: '500',
  },
  issuesContainer: {
    marginBottom: 12,
  },
  issuesTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 4,
  },
  criticalIssue: {
    fontSize: 13,
    color: '#DC2626',
    marginBottom: 2,
  },
  minorIssue: {
    fontSize: 13,
    color: '#D97706',
    marginBottom: 2,
  },
  recommendationsContainer: {
    backgroundColor: '#F3F4F6',
    padding: 12,
    borderRadius: 8,
  },
  recommendationsTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 4,
  },
  recommendation: {
    fontSize: 13,
    color: '#4B5563',
    marginBottom: 2,
  },
  actionButton: {
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    alignItems: 'center',
  },
  primaryButton: {
    backgroundColor: '#3B82F6',
  },
  primaryButtonText: {
    color: 'white',
    fontWeight: '500',
  },
  secondaryButton: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  secondaryButtonText: {
    color: '#374151',
    fontWeight: '500',
  },
  dangerButton: {
    backgroundColor: '#DC2626',
  },
  dangerButtonText: {
    color: 'white',
    fontWeight: '500',
  },
  advancedToggle: {
    padding: 8,
    marginBottom: 8,
  },
  advancedToggleText: {
    color: '#6B7280',
    fontSize: 14,
  },
  retryButton: {
    backgroundColor: '#F3F4F6',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  retryButtonText: {
    color: '#374151',
    fontWeight: '500',
  },
  healthyMessage: {
    backgroundColor: '#D1FAE5',
    padding: 12,
    borderRadius: 8,
  },
  healthyMessageText: {
    color: '#065F46',
    fontSize: 14,
  },
  resultContainer: {
    padding: 12,
    borderRadius: 8,
  },
  successResult: {
    backgroundColor: '#D1FAE5',
  },
  errorResult: {
    backgroundColor: '#FEE2E2',
  },
  resultStatus: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
  },
  actionsContainer: {
    marginBottom: 8,
  },
  actionsTitle: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 4,
  },
  action: {
    fontSize: 12,
    marginBottom: 2,
  },
  errorsContainer: {
    marginBottom: 8,
  },
  errorsTitle: {
    fontSize: 13,
    fontWeight: '500',
    color: '#DC2626',
    marginBottom: 4,
  },
  error: {
    fontSize: 12,
    color: '#DC2626',
    marginBottom: 2,
  },
  debugContainer: {
    backgroundColor: '#F9FAFB',
    padding: 12,
    borderRadius: 8,
  },
  debugText: {
    fontSize: 12,
    color: '#4B5563',
    marginBottom: 2,
    fontFamily: 'monospace',
  },
  // ✅ NEW: Account status styles
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  statusText: {
    fontSize: 14,
    color: '#4B5563',
    marginLeft: 8,
  },
  successText: {
    fontSize: 14,
    color: '#16A34A',
    fontWeight: '500',
    marginBottom: 8,
  },
  errorText: {
    fontSize: 14,
    color: '#DC2626',
    fontWeight: '500',
    marginBottom: 8,
  },
  detailText: {
    fontSize: 13,
    color: '#4B5563',
    marginBottom: 4,
  },
  issueText: {
    fontSize: 12,
    color: '#B91C1C',
    marginBottom: 2,
    fontFamily: 'monospace',
  },
});

export default DriftRecoveryModal;
