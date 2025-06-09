import React from 'react';
import { SafeAreaView, View, Text, StyleSheet } from 'react-native';
import { AppHeader } from '@/core/shared-ui';
import TransferBalanceButton from '@/core/profile/components/transfer-balance-button/transferBalanceButton';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

export default function TransferScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <AppHeader title="Transfer" showBackButton={false} />
      <View style={styles.content}>
        <Text style={styles.description}>
          Send tokens to any Solana wallet address
        </Text>
        <TransferBalanceButton
          showOnlyTransferButton={true}
          showCustomWalletInput={true}
          buttonLabel="Transfer Funds"
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  description: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    textAlign: 'center',
    marginBottom: 32,
    lineHeight: 24,
  },
}); 