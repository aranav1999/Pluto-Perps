import React, { useState, useCallback, useEffect } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    Alert,
    ActivityIndicator,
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

// Emoji categories - trimmed to ensure consistent grid layout (40 emojis each = 5 rows of 8)
const EMOJI_CATEGORIES = {
    'Smileys & Emotion': ['😀', '😃', '😄', '😁', '😅', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '☹️', '😣', '😖'],
    'Animals & Nature': ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦', '🐤', '🐣', '🐥', '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛', '🦋', '🐌', '🐞', '🐜', '🦟', '🦗', '🕷️', '🕸️', '🦂'],
    'Food & Drink': ['🍎', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🍈', '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🍆', '🥑', '🥦', '🥬', '🥒', '🌶️', '🌽', '🥕', '🧄', '🧅', '🥔', '🍠', '🥐', '🥯', '🍞', '🥖', '🥨', '🧀', '🥚', '🍳', '🧈', '🥞', '🧇', '🥓', '🥩'],
    'Activities': ['⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏉', '🥏', '🎱', '🪀', '🏓', '🏸', '🏒', '🏑', '🥍', '🏏', '🪃', '🥅', '⛳', '🪁', '🏹', '🎣', '🤿', '🥊', '🥋', '🎽', '🛹', '🛷', '⛸️', '🥌', '🎿', '⛷️', '🏂', '🪂', '🏋️', '🤼', '🤸', '⛹️', '🤺'],
    'Objects': ['⌚', '📱', '📲', '💻', '⌨️', '🖥️', '🖨️', '🖱️', '🖲️', '🕹️', '🗜️', '💽', '💾', '💿', '📀', '📼', '📷', '📸', '📹', '🎥', '📽️', '🎞️', '📞', '☎️', '📟', '📠', '📺', '📻', '🎙️', '🎚️', '🎛️', '🧭', '⏱️', '⏲️', '⏰', '🕰️', '⌛', '⏳', '📡', '🔋'],
};

const WalletCustomizeScreen: React.FC = () => {
    const { t } = useTranslation();
    const navigation = useNavigation<WalletCustomizeScreenNavigationProp>();
    const walletAddress = useAppSelector((state) => state.auth.address);
    const { walletCustomization, loading, saveCustomization } = useWalletCustomizationRedux(walletAddress);
    const { showToast } = useToast();
    const insets = useSafeAreaInsets();

    // State
    const [walletName, setWalletName] = useState('My Wallet');
    const [selectedEmoji, setSelectedEmoji] = useState('😀');
    const [activeCategory, setActiveCategory] = useState('Smileys & Emotion');
    const [saving, setSaving] = useState(false);
    const [hasInitiallyLoaded, setHasInitiallyLoaded] = useState(false);

    // Update local state when wallet customization data loads
    useEffect(() => {
        setWalletName(walletCustomization.walletName);
        setSelectedEmoji(walletCustomization.walletEmoji);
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
            await saveCustomization(walletName.trim(), selectedEmoji);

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

    const handleEmojiSelect = useCallback((emoji: string) => {
        setSelectedEmoji(emoji);
    }, []);

    const filteredEmojis = EMOJI_CATEGORIES[activeCategory as keyof typeof EMOJI_CATEGORIES] || [];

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

                            <Text style={styles.walletEmoji}>{selectedEmoji}</Text>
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
                    <Text style={styles.sectionTitle}>Emoji</Text>

                    {/* Categories */}
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        style={styles.categoriesContainer}
                    >
                        {Object.keys(EMOJI_CATEGORIES).map((category) => (
                            <TouchableOpacity
                                key={category}
                                style={[
                                    styles.categoryButton,
                                    activeCategory === category && styles.activeCategoryButton
                                ]}
                                onPress={() => setActiveCategory(category)}
                            >
                                <Text style={[
                                    styles.categoryText,
                                    activeCategory === category && styles.activeCategoryText
                                ]}>
                                    {category.split(' ')[0]}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>

                    {/* Emoji Grid */}
                    <View style={styles.emojiGridWrapper}>
                        <ScrollView
                            style={styles.emojiGridContainer}
                            showsVerticalScrollIndicator={false}
                            nestedScrollEnabled={true}
                        >
                            <View style={styles.emojiGrid}>
                                {filteredEmojis.map((emoji: string, index: number) => (
                                    <TouchableOpacity
                                        key={`${emoji}-${index}`}
                                        style={[
                                            styles.emojiButton,
                                            selectedEmoji === emoji && styles.selectedEmojiButton
                                        ]}
                                        onPress={() => handleEmojiSelect(emoji)}
                                    >
                                        <Text style={styles.emojiText}>{emoji}</Text>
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