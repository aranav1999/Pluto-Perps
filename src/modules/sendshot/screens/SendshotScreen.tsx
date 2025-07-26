// src/modules/sendshot/screens/SendshotScreen.tsx

import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  StatusBar,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import SendshotLaunchSection from '../components/SendshotLaunchSection';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import { AppHeader } from '@/core/shared-ui';
import { useAnalytics } from '@/shared/services/analyticsService';

export default function SendshotScreen() {
  const { t } = useTranslation();
  const { solanaWallet } = useAuth();
  const myWallet = useAppSelector(state => state.auth.address);
  const navigation = useNavigation();
  const analytics = useAnalytics();

  const userPublicKey = solanaWallet?.wallets?.[0]?.publicKey || myWallet || null;

  // Track screen view on mount
  useEffect(() => {
    analytics.trackEvent('sendshot_screen_opened', {
      user_wallet: userPublicKey || undefined,
      has_wallet: !!userPublicKey,
    });
  }, [analytics, userPublicKey]);

  const handleBack = useCallback(() => {
    analytics.trackButtonPress('back_button', 'SendshotScreen', {
      user_wallet: userPublicKey || undefined,
    });
    navigation.goBack();
  }, [navigation, analytics, userPublicKey]);

  if (!userPublicKey) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <AppHeader
          title="Sendshot Token Launch"
          showBackButton={true}
          onBackPress={handleBack}
          showDefaultRightIcons={true}
        />
        <View style={styles.centeredMessageContainer}>
          <Text style={styles.warnText}>Please connect your wallet first to launch tokens with Sendshot.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        title="Sendshot Token Launch"
        showBackButton={true}
        onBackPress={handleBack}
        showDefaultRightIcons={true}
      />

      <ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}>
        <Text style={styles.sectionTitle}>Launch Your Token with Sendshot</Text>

        <SendshotLaunchSection
          containerStyle={styles.cardContainer}
          inputStyle={styles.input}
          buttonStyle={styles.button}
          launchButtonLabel="Launch with Sendshot"
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  centeredMessageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  warnText: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.textDark,
    textAlign: 'center',
    lineHeight: TYPOGRAPHY.lineHeight.lg,
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.size.xxl,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.textDark,
    marginBottom: 20,
    textAlign: 'center',
  },
  cardContainer: {
    backgroundColor: COLORS.lightBackground,
    borderRadius: 12,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.greyBorder,
  },
  input: {
    backgroundColor: COLORS.lighterBackground,
    borderColor: COLORS.greyBorderdark,
    color: COLORS.textDark,
  },
  button: {
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 10,
  },
}); 