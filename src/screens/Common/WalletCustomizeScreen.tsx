import React, { useState, useCallback, useEffect } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    Alert,
    ActivityIndicator,
    Image,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '@/core/shared-ui';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useWalletCustomizationRedux } from '@/shared/hooks';
import { useToast } from '@/shared/contexts/ToastContext';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';
import { styles } from './WalletCustomizeScreen.styles';

type WalletCustomizeScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'WalletCustomizeScreen'>;

// Emoji images from sendEmojis folder
const SEND_EMOJI_IMAGES = [
    require('@/assets/images/sendEmojis/Frame 1707480516.png'),
    require('@/assets/images/sendEmojis/Frame 1707480517.png'),
    require('@/assets/images/sendEmojis/Frame 1707480518.png'),
    require('@/assets/images/sendEmojis/Frame 1707480519.png'),
    require('@/assets/images/sendEmojis/Frame 1707480520.png'),
    require('@/assets/images/sendEmojis/Frame 1707480521.png'),
    require('@/assets/images/sendEmojis/Frame 1707480522.png'),
    require('@/assets/images/sendEmojis/Frame 1707480523.png'),
    require('@/assets/images/sendEmojis/Frame 1707480524.png'),
    require('@/assets/images/sendEmojis/Frame 1707480525.png'),
    require('@/assets/images/sendEmojis/Frame 1707480526.png'),
    require('@/assets/images/sendEmojis/Frame 1707480527.png'),
    require('@/assets/images/sendEmojis/Frame 1707480528.png'),
    require('@/assets/images/sendEmojis/Frame 1707480531.png'),
    require('@/assets/images/sendEmojis/Frame 1707480532.png'),
];

const WalletCustomizeScreen: React.FC = () => {
    const { t } = useTranslation();
    const navigation = useNavigation<WalletCustomizeScreenNavigationProp>();
    const walletAddress = useAppSelector((state) => state.auth.address);
    const { walletCustomization, loading, saveCustomization } = useWalletCustomizationRedux(walletAddress);
    const { showToast } = useToast();
    const insets = useSafeAreaInsets();

    // State
    const [walletName, setWalletName] = useState('My Wallet');
    const [selectedEmojiIndex, setSelectedEmojiIndex] = useState(0);
    const [saving, setSaving] = useState(false);
    const [hasInitiallyLoaded, setHasInitiallyLoaded] = useState(false);

    // Update local state when wallet customization data loads
    useEffect(() => {
        setWalletName(walletCustomization.walletName);
        // Find the index of the current emoji image or default to 0
        const currentEmojiIndex = SEND_EMOJI_IMAGES.findIndex((_, index) => 
            `emoji_${index}` === walletCustomization.walletEmoji
        );
        setSelectedEmojiIndex(currentEmojiIndex >= 0 ? currentEmojiIndex : 0);
        if (!hasInitiallyLoaded && !loading) {
            setHasInitiallyLoaded(true);
        }
    }, [walletCustomization, loading, hasInitiallyLoaded]);

    const saveWalletCustomization = async () => {
        if (!walletAddress) {
            Alert.alert('Error', 'No wallet address found');
            return;
        }

        if (!walletName.trim()) {
            Alert.alert('Error', 'Please enter a wallet name');
            return;
        }

        setSaving(true);
        try {
            // Save with emoji index as identifier
            await saveCustomization(walletName.trim(), `emoji_${selectedEmojiIndex}`);

            // Show global toast and navigate back
            showToast('Profile updated successfully!', false, true);
            setTimeout(() => {
                navigation.goBack();
            }, 1500);
        } catch (error) {
            console.error('Failed to save wallet customization:', error);
            Alert.alert('Error', 'Failed to save wallet customization. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    const handleEmojiSelect = useCallback((index: number) => {
        setSelectedEmojiIndex(index);
    }, []);

    // Calculate proper top padding to avoid AppHeader overlap
    // AppHeader height is approximately 60px, add minimal spacing
    const contentTopPadding = 50;

    if (loading && !hasInitiallyLoaded) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
                <AppHeader
                    title="Customize Wallet"
                    showBackButton={true}
                    showDefaultRightIcons={false}
                />
                <View style={[styles.loadingContainer, { paddingTop: contentTopPadding }]}>
                    <ActivityIndicator size="large" color={COLORS.brandPrimary} />
                    <Text style={styles.loadingText}>Loading wallet customization...</Text>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <AppHeader
                title="Customize Wallet"
                showBackButton={true}
                showDefaultRightIcons={false}
            />

            <ScrollView
                style={[styles.content, { paddingTop: contentTopPadding }]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                {/* Preview Section */}
                <View style={styles.previewSection}>
                    <Text style={styles.sectionTitle}>Preview</Text>
                    <View style={styles.previewCard}>
                        <View style={styles.walletCircle}>
                            {/* Inner subtle dark layer */}
                            <View style={styles.walletCircleInner} />

                            {/* Bottom gradient: 180deg, transparent to rgba(148,148,148,0.4) */}
                            <LinearGradient
                                colors={['rgba(102,102,102,0)', 'rgba(148,148,148,0.4)']}
                                start={{ x: 0.5, y: 0.0 }}
                                end={{ x: 0.5, y: 1.0 }}
                                style={styles.walletBgGradientBottom}
                            />

                            {/* Top feather gradient: 180deg, rgba(102,102,102,0.2) to transparent at ~33% */}
                            <LinearGradient
                                colors={['rgba(102,102,102,0.2)', 'rgba(102,102,102,0)']}
                                locations={[0, 0.3269]}
                                start={{ x: 0.5, y: 0.0 }}
                                end={{ x: 0.5, y: 1.0 }}
                                style={styles.walletBgGradientTop}
                            />

                            {/* Diagonal shine border using gradient overlay */}
                            <LinearGradient
                                colors={['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']}
                                start={{ x: 0.0, y: 0.0 }}
                                end={{ x: 0.9, y: 0.6 }}
                                style={styles.walletShineDiagonal}
                            />

                            <Image 
                                source={SEND_EMOJI_IMAGES[selectedEmojiIndex]} 
                                style={styles.walletEmojiImage}
                            />
                        </View>
                        <Text style={styles.walletNamePreview}>{walletName || 'Wallet Name'}</Text>
                        <Text style={styles.walletAddressPreview}>
                            {walletAddress ? `${walletAddress.slice(0, 4)}...${walletAddress.slice(-4)}` : 'Address'}
                        </Text>
                    </View>
                </View>

                {/* Wallet Name Section */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Wallet Name</Text>
                    <TextInput
                        style={styles.nameInput}
                        value={walletName}
                        onChangeText={setWalletName}
                        placeholder="Enter wallet name"
                        placeholderTextColor={COLORS.greyMid}
                        maxLength={20}
                    />
                </View>

                {/* Emoji Section */}
                <View style={styles.emojiSection}>
                    <Text style={styles.sectionTitle}>Avatar</Text>

                    {/* Emoji Grid */}
                    <View style={styles.emojiGridWrapper}>
                        <ScrollView
                            style={styles.emojiGridContainer}
                            showsVerticalScrollIndicator={false}
                            nestedScrollEnabled={true}
                        >
                            <View style={styles.emojiGrid}>
                                {SEND_EMOJI_IMAGES.map((imageSource, index) => (
                                    <TouchableOpacity
                                        key={index}
                                        style={[
                                            styles.emojiButton,
                                            selectedEmojiIndex === index && styles.selectedEmojiButton
                                        ]}
                                        onPress={() => handleEmojiSelect(index)}
                                    >
                                        <Image 
                                            source={imageSource} 
                                            style={styles.emojiImage}
                                        />
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </ScrollView>
                    </View>
                </View>

            </ScrollView>

            {/* Fixed Save Button - Always Visible */}
            <View style={styles.saveButtonContainer}>
                <TouchableOpacity
                    style={[styles.saveButton, saving && styles.saveButtonDisabled]}
                    onPress={saveWalletCustomization}
                    disabled={saving}
                >
                    <Text style={styles.saveButtonText}>
                        {saving ? 'Saving...' : 'Save'}
                    </Text>
                </TouchableOpacity>
            </View>


        </SafeAreaView>
    );
};

export default WalletCustomizeScreen; 