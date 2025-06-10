import React, { useEffect } from 'react';
import { SafeAreaView, StyleSheet } from 'react-native';
import { AppHeader } from '@/core/shared-ui';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import ActionsPage from '@/core/profile/components/actions/ActionsPage';
import { fetchWalletActionsWithCache } from '@/shared/state/profile/reducer';
import COLORS from '@/assets/colors';

export default function HistoryScreen() {
  const dispatch = useAppDispatch();
  const walletAddress = useAppSelector((state) => state.auth.address);
  const myActions = useAppSelector((state) =>
    walletAddress ? state.profile.actions.data[walletAddress] || [] : []
  );
  const loadingActions = useAppSelector((state) =>
    walletAddress ? state.profile.actions.loading[walletAddress] || false : false
  );
  const fetchActionsError = useAppSelector((state) =>
    walletAddress ? state.profile.actions.error[walletAddress] || null : null
  );

  // Fetch actions when component mounts and wallet address is available
  useEffect(() => {
    if (walletAddress) {
      dispatch(fetchWalletActionsWithCache({ walletAddress }));
    }
  }, [dispatch, walletAddress]);

  return (
    <SafeAreaView style={styles.container}>
      <AppHeader title="Transaction History" showBackButton={false} showDefaultRightIcons={false} />
      <ActionsPage
        myActions={myActions}
        loadingActions={loadingActions}
        fetchActionsError={fetchActionsError}
        walletAddress={walletAddress || undefined}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
}); 