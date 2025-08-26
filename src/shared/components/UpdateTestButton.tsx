import React from 'react';
import { TouchableOpacity, Text, StyleSheet, Alert } from 'react-native';
import { useToast } from '../contexts/ToastContext';
import { updateManager } from '../services/updateManager';
import COLORS from '@/assets/colors';

/**
 * Test component for debugging update toast functionality
 * Only shows in development mode
 */
export const UpdateTestButton: React.FC = () => {
  const { addToast } = useToast();

  if (!__DEV__) return null;

  const testUpdateToast = () => {
    console.log('🧪 Testing update toast notification...');
    addToast('New update available | Tap to update', false, false, undefined, 'high');
  };

  const testUpdateReadyToast = () => {
    console.log('🧪 Testing update ready toast notification...');
    addToast('Update ready | Tap to restart', false, true, undefined, 'high');
  };

  const checkUpdateState = () => {
    const state = updateManager.getState();
    Alert.alert('Update State', JSON.stringify(state, null, 2));
  };

  return (
    <TouchableOpacity style={styles.container} onPress={testUpdateToast}>
      <Text style={styles.text}>Test Update Toast</Text>
      <TouchableOpacity style={styles.smallButton} onPress={testUpdateReadyToast}>
        <Text style={styles.smallText}>Ready</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.smallButton} onPress={checkUpdateState}>
        <Text style={styles.smallText}>State</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 120,
    right: 20,
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 9999,
  },
  text: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '600',
    marginRight: 8,
  },
  smallButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 4,
    marginLeft: 4,
  },
  smallText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: '600',
  },
});

export default UpdateTestButton;