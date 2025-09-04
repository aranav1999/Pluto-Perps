import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { useToast } from '@/shared/contexts/ToastContext';
import { runToastTestScenario, quickToastTest, TOAST_TEST_SCENARIOS } from '@/shared/utils/toastTestHelper';
import COLORS from '@/assets/colors';

/**
 * ToastTestPanel - Developer component for testing multi-toast functionality
 * 
 * This component provides easy access to test various concurrent toast scenarios
 * that can occur in the app. Useful for QA and development testing.
 * 
 * Usage: Add this component temporarily to any screen for testing
 */
const ToastTestPanel: React.FC = () => {
  const { addToast, clearAllToasts, toasts } = useToast();

  const handleQuickTest = () => {
    quickToastTest(addToast);
  };

  const handleRunScenario = (scenarioIndex: number) => {
    const scenario = TOAST_TEST_SCENARIOS[scenarioIndex];
    runToastTestScenario(scenario, addToast);
  };

  const handleManualToast = (type: 'success' | 'error' | 'normal') => {
    const timestamp = new Date().toLocaleTimeString();
    switch (type) {
      case 'success':
        addToast(`✅ Success toast at ${timestamp}`, false, true, undefined, 'normal');
        break;
      case 'error':
        addToast(`❌ Error toast at ${timestamp}`, true, false, undefined, 'high');
        break;
      case 'normal':
        addToast(`ℹ️ Info toast at ${timestamp}`, false, false, undefined, 'normal');
        break;
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🧪 Multi-Toast Test Panel</Text>
      <Text style={styles.subtitle}>Active toasts: {toasts.length}</Text>

      <ScrollView style={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        {/* Quick Tests */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Tests</Text>
          
          <TouchableOpacity style={styles.button} onPress={handleQuickTest}>
            <Text style={styles.buttonText}>⚡ Quick Test (3 toasts)</Text>
          </TouchableOpacity>

          <View style={styles.buttonRow}>
            <TouchableOpacity 
              style={[styles.button, styles.successButton]} 
              onPress={() => handleManualToast('success')}
            >
              <Text style={styles.buttonText}>✅ Success</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.button, styles.errorButton]} 
              onPress={() => handleManualToast('error')}
            >
              <Text style={styles.buttonText}>❌ Error</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.button, styles.infoButton]} 
              onPress={() => handleManualToast('normal')}
            >
              <Text style={styles.buttonText}>ℹ️ Info</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity 
            style={[styles.button, styles.clearButton]} 
            onPress={clearAllToasts}
          >
            <Text style={styles.buttonText}>🗑️ Clear All Toasts</Text>
          </TouchableOpacity>
        </View>

        {/* Scenario Tests */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Scenario Tests</Text>
          
          {TOAST_TEST_SCENARIOS.map((scenario, index) => (
            <TouchableOpacity
              key={index}
              style={styles.scenarioButton}
              onPress={() => handleRunScenario(index)}
            >
              <Text style={styles.scenarioTitle}>{scenario.name}</Text>
              <Text style={styles.scenarioDescription}>{scenario.description}</Text>
              <Text style={styles.scenarioActions}>
                {scenario.actions.length} actions over {Math.max(...scenario.actions.map(a => a.delay))}ms
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Active Toasts Info */}
        {toasts.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Active Toasts</Text>
            {toasts.map((toast, index) => (
              <View key={toast.id} style={styles.toastInfo}>
                <Text style={styles.toastIndex}>#{index + 1}</Text>
                <Text style={styles.toastMessage} numberOfLines={2}>
                  {toast.message}
                </Text>
                <Text style={styles.toastType}>
                  {toast.isError ? '❌' : toast.isSuccess ? '✅' : 'ℹ️'} 
                  {toast.priority && ` ${toast.priority}`}
                </Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.drawerBg,
    padding: 16,
    margin: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.brandPrimary,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.white,
    textAlign: 'center',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.greyMid,
    textAlign: 'center',
    marginBottom: 16,
  },
  scrollContainer: {
    maxHeight: 400,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.brandPrimary,
    marginBottom: 12,
  },
  button: {
    backgroundColor: COLORS.brandPrimary,
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  successButton: {
    backgroundColor: COLORS.neonGreen,
    flex: 1,
  },
  errorButton: {
    backgroundColor: COLORS.errorRed,
    flex: 1,
  },
  infoButton: {
    backgroundColor: COLORS.greyMid,
    flex: 1,
  },
  clearButton: {
    backgroundColor: COLORS.greyDark,
  },
  buttonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  scenarioButton: {
    backgroundColor: COLORS.drawerBg,
    borderWidth: 1,
    borderColor: COLORS.greyDark,
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  scenarioTitle: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 4,
  },
  scenarioDescription: {
    color: COLORS.greyMid,
    fontSize: 12,
    marginBottom: 4,
  },
  scenarioActions: {
    color: COLORS.brandPrimary,
    fontSize: 11,
    fontWeight: '500',
  },
  toastInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    padding: 8,
    borderRadius: 6,
    marginBottom: 4,
  },
  toastIndex: {
    color: COLORS.brandPrimary,
    fontSize: 12,
    fontWeight: 'bold',
    width: 30,
  },
  toastMessage: {
    color: COLORS.white,
    fontSize: 12,
    flex: 1,
    marginHorizontal: 8,
  },
  toastType: {
    color: COLORS.greyMid,
    fontSize: 10,
    minWidth: 40,
  },
});

export default ToastTestPanel;
