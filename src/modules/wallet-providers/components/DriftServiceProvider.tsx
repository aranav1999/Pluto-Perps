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
  const isDriftServiceReady = useAppSelector(selectIsDriftServiceReady);
  const { isInitializing } = useDrift();

  if (showLoadingState && isInitializing && !isDriftServiceReady) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.brandPrimary} />
        <Text style={styles.loadingText}>Initializing Drift Service...</Text>
      </View>
    );
  }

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