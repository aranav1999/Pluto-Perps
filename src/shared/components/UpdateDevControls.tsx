import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, ScrollView } from 'react-native';
import { useUpdates } from '@/shared/hooks/useUpdates';
import COLORS from '@/assets/colors';
import * as Updates from 'expo-updates';

interface UpdateDevControlsProps {
  visible?: boolean;
  onClose?: () => void;
}

export const UpdateDevControls: React.FC<UpdateDevControlsProps> = ({
  visible = true,
  onClose,
}) => {
  const {
    isCheckingForUpdate,
    isDownloadingUpdate,
    isUpdateAvailable,
    isUpdatePending,
    error,
    lastCheckTime,
    checkForUpdate,
    downloadUpdate,
    applyUpdate,
    updateInfo,
  } = useUpdates();

  const [logs, setLogs] = useState<string[]>([]);

  const addLog = (message: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs(prev => [...prev.slice(-4), `[${timestamp}] ${message}`]);
  };

  const handleCheckForUpdate = async () => {
    addLog('Checking for updates...');
    await checkForUpdate();
    addLog('Check completed');
  };

  const handleDownloadUpdate = async () => {
    addLog('Downloading update...');
    await downloadUpdate();
    addLog('Download completed');
  };

  const handleApplyUpdate = async () => {
    addLog('Applying update...');
    await applyUpdate();
  };

  const showUpdateInfo = () => {
    const info = [
      `Enabled: ${updateInfo.isEnabled}`,
      `Channel: ${updateInfo.channel || 'N/A'}`,
      `Runtime Version: ${updateInfo.runtimeVersion || 'N/A'}`,
      `Check Strategy: ${updateInfo.checkAutomatically || 'N/A'}`,
      `Embedded Launch: ${updateInfo.isEmbeddedLaunch}`,
      `Emergency Launch: ${updateInfo.isEmergencyLaunch}`,
      '',
      `Currently Running:`,
      `  ID: ${updateInfo.currentlyRunning?.updateId || 'embedded'}`,
      `  Channel: ${updateInfo.currentlyRunning?.channel || 'N/A'}`,
      `  Created: ${updateInfo.currentlyRunning?.createdAt ? new Date(updateInfo.currentlyRunning.createdAt).toLocaleString() : 'N/A'}`,
    ];

    Alert.alert('Update Info', info.join('\n'));
  };

  const clearLogs = () => {
    setLogs([]);
  };

  if (!visible) return null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Update Dev Controls</Text>
        {onClose && (
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeText}>×</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView style={styles.content}>
        {/* Status Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Status</Text>
          <View style={styles.statusGrid}>
            <StatusItem label="Checking" value={isCheckingForUpdate} />
            <StatusItem label="Downloading" value={isDownloadingUpdate} />
            <StatusItem label="Available" value={isUpdateAvailable} />
            <StatusItem label="Pending" value={isUpdatePending} />
          </View>
          {lastCheckTime && (
            <Text style={styles.lastCheck}>
              Last Check: {lastCheckTime.toLocaleTimeString()}
            </Text>
          )}
          {error && (
            <Text style={styles.error}>Error: {error}</Text>
          )}
        </View>

        {/* Actions Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Actions</Text>
          <View style={styles.buttonGrid}>
            <ControlButton
              title="Check for Update"
              onPress={handleCheckForUpdate}
              disabled={isCheckingForUpdate}
              color={COLORS.brandPrimary}
            />
            <ControlButton
              title="Download Update"
              onPress={handleDownloadUpdate}
              disabled={!isUpdateAvailable || isDownloadingUpdate}
              color={COLORS.success}
            />
            <ControlButton
              title="Apply Update"
              onPress={handleApplyUpdate}
              disabled={!isUpdatePending}
              color={COLORS.warning}
            />
            <ControlButton
              title="Show Info"
              onPress={showUpdateInfo}
              color={COLORS.textSecondary}
            />
          </View>
        </View>

        {/* Logs Section */}
        <View style={styles.section}>
          <View style={styles.logHeader}>
            <Text style={styles.sectionTitle}>Logs</Text>
            <TouchableOpacity onPress={clearLogs} style={styles.clearButton}>
              <Text style={styles.clearText}>Clear</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.logContainer}>
            {logs.length === 0 ? (
              <Text style={styles.noLogs}>No logs yet</Text>
            ) : (
              logs.map((log, index) => (
                <Text key={index} style={styles.logText}>
                  {log}
                </Text>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const StatusItem: React.FC<{ label: string; value: boolean }> = ({ label, value }) => (
  <View style={styles.statusItem}>
    <Text style={styles.statusLabel}>{label}</Text>
    <View style={[styles.statusIndicator, value && styles.statusIndicatorActive]} />
  </View>
);

const ControlButton: React.FC<{
  title: string;
  onPress: () => void;
  disabled?: boolean;
  color: string;
}> = ({ title, onPress, disabled, color }) => (
  <TouchableOpacity
    style={[
      styles.controlButton,
      { backgroundColor: disabled ? COLORS.textSecondary : color },
    ]}
    onPress={onPress}
    disabled={disabled}
  >
    <Text style={styles.controlButtonText}>{title}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.cardBackground,
    borderRadius: 12,
    margin: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    maxHeight: '80%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
  },
  closeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.textSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  section: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 12,
  },
  statusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statusItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: '45%',
  },
  statusLabel: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginRight: 8,
  },
  statusIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.textSecondary,
  },
  statusIndicatorActive: {
    backgroundColor: COLORS.success,
  },
  lastCheck: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 8,
  },
  error: {
    fontSize: 12,
    color: COLORS.error,
    marginTop: 8,
  },
  buttonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  controlButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    minWidth: '45%',
    alignItems: 'center',
  },
  controlButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  clearButton: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    backgroundColor: COLORS.textSecondary,
    borderRadius: 6,
  },
  clearText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  logContainer: {
    backgroundColor: COLORS.background,
    borderRadius: 8,
    padding: 12,
    minHeight: 80,
  },
  noLogs: {
    color: COLORS.textSecondary,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  logText: {
    color: COLORS.text,
    fontSize: 12,
    fontFamily: 'monospace',
    marginBottom: 4,
  },
});

export default UpdateDevControls;
