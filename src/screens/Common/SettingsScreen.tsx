import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Switch, StyleSheet, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSelector } from 'react-redux';
import COLORS from '@/assets/colors';
import Icons from '@/assets/svgs';
import TYPOGRAPHY from '@/assets/typography';
import { biometricAuthService } from '@/shared/services/biometricAuthService';
import i18n, { changeLanguage } from '@/shared/i18n';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import { RootState } from '@/shared/state/store';

const SettingsScreen: React.FC = () => {
    const navigation = useNavigation();
    const { logout } = useAuth();
    const walletAddress = useSelector((state: RootState) => state.auth.address);

    const [isBiometricEnabled, setIsBiometricEnabled] = useState(false);
    const [isBiometricSupported, setIsBiometricSupported] = useState(false);
    const [isBiometricTogglePending, setIsBiometricTogglePending] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [currentLanguage, setCurrentLanguage] = useState<'en' | 'zh'>(
        (i18n?.language as 'en' | 'zh') || 'en'
    );

    useEffect(() => {
        const init = async () => {
            try {
                const supported = await biometricAuthService.isBiometricSupported();
                const enabled = await biometricAuthService.isBiometricEnabled();
                setIsBiometricSupported(supported);
                setIsBiometricEnabled(enabled);
            } catch (e) {
                // no-op
            }
        };
        init();
    }, []);

    const handleBiometricToggle = useCallback(async (enabled: boolean) => {
        setIsBiometricTogglePending(true);
        const prev = isBiometricEnabled;
        setIsBiometricEnabled(enabled);
        try {
            if (enabled) {
                await biometricAuthService.enableBiometricAuth();
            } else {
                await biometricAuthService.disableBiometricAuth();
                setIsBiometricEnabled(false);
            }
            
            // ✅ CACHE INVALIDATION: Clear IntroScreen biometric cache when setting changes
            if (walletAddress) {
                try {
                    const biometricCacheKey = `biometric_required_${walletAddress}`;
                    const biometricCacheTimeKey = `biometric_required_time_${walletAddress}`;
                    
                    await Promise.all([
                        AsyncStorage.removeItem(biometricCacheKey),
                        AsyncStorage.removeItem(biometricCacheTimeKey)
                    ]);
                    
                    console.log('[SettingsScreen] Cleared biometric cache for IntroScreen:', {
                        walletAddress: walletAddress.substring(0, 8) + '...',
                        newSetting: enabled
                    });
                } catch (cacheError) {
                    console.warn('[SettingsScreen] Failed to clear biometric cache (non-critical):', cacheError);
                }
            }
        } finally {
            setIsBiometricTogglePending(false);
        }
    }, [isBiometricEnabled, walletAddress]);

    const openUrl = (uri: string) => {
        // @ts-ignore - Navigation type is generic
        navigation.navigate('BrowserScreen', { uri });
    };

    const handlePrivacyPolicy = () => openUrl('https://plutomobile.app/privacy-policy');
    const handleTerms = () => openUrl('https://plutomobile.app/terms-and-conditions');

    const handleLanguageToggle = async (value: boolean) => {
        const newLang: 'en' | 'zh' = value ? 'zh' : 'en';
        await changeLanguage(newLang);
        setCurrentLanguage(newLang);
    };

    const handleBack = () => {
        navigation.goBack();
    };

    const handleLogout = async () => {
        setIsLoggingOut(true);
        try {
            // ✅ COORDINATED LOGOUT: Use smooth logout flow
            await logout();
            
            // ✅ Note: Don't reset setIsLoggingOut here as navigation will change screen
            // The logout function handles navigation which will unmount this component
        } catch (error) {
            console.error('[SettingsScreen] Logout error:', error);
            setIsLoggingOut(false);
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <View style={styles.header}>
                <TouchableOpacity onPress={handleBack} style={styles.backButton}>
                    <Icons.ArrowLeft width={22} height={22} color={COLORS.white} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Settings</Text>
                <View style={{ width: 22 }} />
            </View>

            <View style={styles.content}>
                {isBiometricSupported && (
                    <View style={styles.row}>
                        <View style={styles.rowLeft}>
                            <Icons.LockIcon width={18} height={18} color={COLORS.white} />
                            <Text style={styles.rowText}>Face ID Auth</Text>
                        </View>
                        <Switch
                            value={isBiometricEnabled}
                            onValueChange={handleBiometricToggle}
                            trackColor={{ false: 'rgba(255,255,255,0.12)', true: COLORS.neonGreen }}
                            thumbColor={COLORS.white}
                            ios_backgroundColor={'rgba(255,255,255,0.12)'}
                            style={styles.switch}
                            disabled={isBiometricTogglePending}
                        />
                    </View>
                )}

                {/* <View style={styles.row}>
                    <View style={styles.rowLeft}>
                        <Icons.TranslateIcon width={18} height={18} color={COLORS.white} />
                        <Text style={styles.rowText}>Switch to Chinese</Text>
                    </View>
                    <Switch
                        value={currentLanguage === 'zh'}
                        onValueChange={handleLanguageToggle}
                        trackColor={{ false: 'rgba(255,255,255,0.12)', true: COLORS.neonGreen }}
                        thumbColor={COLORS.white}
                        ios_backgroundColor={'rgba(255,255,255,0.12)'}
                        style={styles.switch}
                    />
                </View> */}

                <TouchableOpacity style={styles.row} onPress={handlePrivacyPolicy} activeOpacity={0.7}>
                    <View style={styles.rowLeft}>
                        <Icons.ShieldIcon width={25} height={25} color={COLORS.white} />
                        <Text style={styles.rowText}>Privacy Policy</Text>
                    </View>
                </TouchableOpacity>

                <TouchableOpacity style={styles.row} onPress={handleTerms} activeOpacity={0.7}>
                    <View style={styles.rowLeft}>
                        <Icons.TermsNewIcon width={18} height={18} color={COLORS.white} />
                        <Text style={styles.rowText}>Terms & Conditions</Text>
                    </View>
                </TouchableOpacity>

                <TouchableOpacity style={styles.row} onPress={handleLogout} activeOpacity={0.7} disabled={isLoggingOut}>
                    <View style={styles.rowLeft}>
                        <Icons.LogoutCircleIcon width={20} height={20} color={COLORS.white} />
                        <Text style={styles.rowText}>{isLoggingOut ? 'Logging out...' : 'Log Out'}</Text>
                    </View>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.backgroundHomeScreen },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingTop: Platform.OS === 'android' ? 12 : 8,
        paddingBottom: 8,
    },
    backButton: { padding: 8 },
    headerTitle: {
        color: COLORS.white,
        fontSize: 20,
        fontWeight: '700',
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    content: { paddingHorizontal: 16, gap: 14, paddingTop: 8 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 16,
        backgroundColor: COLORS.drawerBg,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    rowText: { color: COLORS.white, fontSize: 16, fontFamily: TYPOGRAPHY.fontFamily },
    switch: {
        transform: [{ scaleX: 0.9 }, { scaleY: 0.9 }],
    },
});

export default SettingsScreen;

