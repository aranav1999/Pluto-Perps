import React, { useEffect, ReactNode } from 'react';
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useDrift } from '../hooks/useDriftClient';
import { selectIsDriftServiceReady } from '@/shared/state/driftService';
import { Text, View, ActivityIndicator, StyleSheet } from 'react-native';
import Colors from '@/assets/colors';

interface DriftServiceProviderProps {
  children: ReactNode;
  showLoadingState?: boolean;
}

export const DriftServiceProvider: React.FC<DriftServiceProviderProps> = ({ 
  children, 
  showLoadingState = false 
}) => {
  const dispatch = useAppDispatch();
  const isDriftServiceReady = useAppSelector(selectIsDriftServiceReady);
  const { isInitializing } = useDrift();

  // Log drift service state changes
  useEffect(() => {
    console.log('🚀 DriftServiceProvider: Service state changed:', {
      ready: isDriftServiceReady,
      initializing: isInitializing
    });
  }, [isDriftServiceReady, isInitializing]);

  // If showLoadingState is true and service is initializing, show loading screen
  if (showLoadingState && isInitializing && !isDriftServiceReady) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.brandPrimary} />
        <Text style={styles.loadingText}>Initializing Drift Service...</Text>
      </View>
    );
  }

  // Always render children, even if drift service is not ready
  // This allows graceful degradation where components can show limited functionality
  return <>{children}</>;
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: Colors.white,
  },
}); 