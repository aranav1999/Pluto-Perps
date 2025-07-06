import React, { useState, useCallback, useEffect } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    Alert,
    ActivityIndicator,
    SafeAreaView,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '@/core/shared-ui';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useWalletCustomization } from '@/shared/hooks';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';
import { styles } from './WalletCustomizeScreen.styles';
import { walletCustomizationService } from '@/shared/services/walletCustomizationService';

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
    const { walletCustomization, loading, refreshCustomization } = useWalletCustomization(walletAddress);

    // State
    const [walletName, setWalletName] = useState('Wallet 1');
    const [selectedEmoji, setSelectedEmoji] = useState('😀');
    const [activeCategory, setActiveCategory] = useState('Smileys & Emotion');
    const [saving, setSaving] = useState(false);
    const [showSuccess, setShowSuccess] = useState(false);

    // Update local state when wallet customization data loads
    useEffect(() => {
        setWalletName(walletCustomization.walletName);
        setSelectedEmoji(walletCustomization.walletEmoji);
    }, [walletCustomization]);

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
            await walletCustomizationService.saveWalletCustomization(
                walletAddress,
                walletName.trim(),
                selectedEmoji
            );

            // Refresh the wallet customization data in the hook
            refreshCustomization();

            // Show custom success message
            setShowSuccess(true);

            // Auto-close after 2 seconds
            setTimeout(() => {
                setShowSuccess(false);
                navigation.goBack();
            }, 2000);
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

    if (loading) {
        return (
            <SafeAreaView style={styles.container}>
                <AppHeader
                    title="Customize Wallet"
                    showBackButton={true}
                    showDefaultRightIcons={false}
                />
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={COLORS.brandPrimary} />
                    <Text style={styles.loadingText}>Loading wallet customization...</Text>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <AppHeader
                title="Customize Wallet"
                showBackButton={true}
                showDefaultRightIcons={false}
            />

            <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
                {/* Preview Section */}
                <View style={styles.previewSection}>
                    <Text style={styles.sectionTitle}>Preview</Text>
                    <View style={styles.previewCard}>
                        <View style={styles.walletCircle}>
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
                <View style={styles.section}>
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
                </View>
            </ScrollView>

            {/* Fixed Save Button */}
            <TouchableOpacity
                style={[styles.saveButton, saving && styles.saveButtonDisabled]}
                onPress={saveWalletCustomization}
                disabled={saving}
            >
                {saving ? (
                    <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                    <Text style={styles.saveButtonText}>Save</Text>
                )}
            </TouchableOpacity>

            {/* Custom Success Overlay */}
            {showSuccess && (
                <View style={styles.successOverlay}>
                    <View style={styles.successCard}>
                        <View style={styles.successIcon}>
                            <Text style={styles.successIconText}>✓</Text>
                        </View>
                        <Text style={styles.successTitle}>Success!</Text>
                        <Text style={styles.successMessage}>
                            Your wallet customization has been saved successfully.
                        </Text>
                    </View>
                </View>
            )}
        </SafeAreaView>
    );
};

export default WalletCustomizeScreen; 