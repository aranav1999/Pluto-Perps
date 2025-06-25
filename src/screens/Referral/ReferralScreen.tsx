import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Pressable,
    Alert,
    Share,
    Clipboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { BlurView } from 'expo-blur';

import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import { referralService } from '@/modules/referral';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';

interface ReferralStats {
    totalEarned: number;
    weeklyEarnings: number;
    monthlyEarnings: number;
    bonuses: number;
    currentTier: string;
    nextTier: string;
    tierProgress: number;
    maxTierProgress: number;
    nextTierRequirement: string;
    referralLink: string;
    referralCode: string;
}

interface RecentEarning {
    id: string;
    name: string;
    timeAgo: string;
    amount: number;
}

const ReferralScreen: React.FC = () => {
    // Get current user data from Redux
    const authState = useAppSelector(state => state.auth);
    const userAddress = authState.address;
    const userPublicKey = authState.address; // Using address as public key for now
    const navigation = useAppNavigation();

    const [stats, setStats] = useState<ReferralStats>({
        totalEarned: 1247.85,
        weeklyEarnings: 127.50,
        monthlyEarnings: 127,
        bonuses: 300,
        currentTier: 'Silver',
        nextTier: 'Gold',
        tierProgress: 12,
        maxTierProgress: 30,
        nextTierRequirement: 'refer 18 more friends for 60% commission',
        referralLink: 'invite.plutomobile.app/ray',
        referralCode: 'RAY'
    });

    const [recentEarnings, setRecentEarnings] = useState<RecentEarning[]>([
        { id: '1', name: 'Sarah J.', timeAgo: '2h ago', amount: 12.5 },
        { id: '2', name: 'Mike C.', timeAgo: '1d ago', amount: 25 },
        { id: '3', name: 'Emma W.', timeAgo: '2d ago', amount: 8.75 },
    ]);

    const [expandedEarnings, setExpandedEarnings] = useState(false);
    const [loading, setLoading] = useState(true);
    const [generatingLink, setGeneratingLink] = useState(false);

    // Load referral data on component mount
    useEffect(() => {
        console.log('ReferralScreen: userAddress changed:', userAddress);
        if (userAddress) {
            loadReferralData();
        } else {
            console.log('ReferralScreen: No user address, user not logged in');
        }
    }, [userAddress]);

    const loadReferralData = async () => {
        if (!userAddress) {
            console.log('ReferralScreen: No user address available');
            return;
        }

        try {
            setLoading(true);
            console.log('ReferralScreen: Loading referral data for user:', userAddress);

            // Test API connection first
            const apiConnected = await referralService.testApiConnection();
            console.log('ReferralScreen: API connection test result:', apiConnected);

            if (!apiConnected) {
                console.error('ReferralScreen: API not reachable, using mock data');
                Alert.alert('Connection Error', 'Unable to connect to server. Using mock data.');
                return;
            }

            console.log('ReferralScreen: Fetching stats and history...');
            const [statsData, historyData] = await Promise.all([
                referralService.getUserReferralStats(userAddress),
                referralService.getUserReferralHistory(userAddress)
            ]);

            console.log('ReferralScreen: Received stats:', statsData);
            console.log('ReferralScreen: Received history:', historyData);

            // Check if referral link is missing and generate one
            if (!statsData.referralLink || !statsData.referralCode) {
                console.log('ReferralScreen: No referral link found, generating one...');
                await generateReferralLinkAndUpdateStats();
            } else {
                setStats(statsData);
            }

            setRecentEarnings(historyData);
        } catch (error) {
            console.error('ReferralScreen: Error loading referral data:', error);
            // If no referral link exists, try to generate one
            if (userAddress && userPublicKey) {
                console.log('ReferralScreen: No referral stats found, generating referral link...');
                await generateReferralLink();
            } else {
                console.log('ReferralScreen: User not logged in, cannot generate referral link');
                Alert.alert('Error', 'Please log in to access referral features');
            }
        } finally {
            setLoading(false);
        }
    };

    const generateReferralLink = async () => {
        if (!userAddress || !userPublicKey) {
            Alert.alert('Error', 'User not logged in');
            return;
        }

        try {
            setGeneratingLink(true);
            const linkData = await referralService.generateReferralLink(userAddress, userPublicKey);

            // Update stats with new link
            setStats(prev => ({
                ...prev,
                referralLink: linkData.referralLink,
                referralCode: linkData.referralCode
            }));

            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch (error) {
            console.error('Error generating referral link:', error);
            Alert.alert('Error', 'Failed to generate referral link');
        } finally {
            setGeneratingLink(false);
        }
    };

    const generateReferralLinkAndUpdateStats = async () => {
        if (!userAddress || !userPublicKey) {
            console.log('ReferralScreen: User not logged in, cannot generate referral link');
            return;
        }

        try {
            setGeneratingLink(true);
            console.log('ReferralScreen: Generating referral link...');

            const linkData = await referralService.generateReferralLink(userAddress, userPublicKey);
            console.log('ReferralScreen: Generated link data:', linkData);

            // Fetch updated stats after link generation
            const updatedStats = await referralService.getUserReferralStats(userAddress);
            console.log('ReferralScreen: Updated stats after link generation:', updatedStats);

            setStats(updatedStats);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch (error) {
            console.error('ReferralScreen: Error generating referral link:', error);
            // Set stats with empty link to show the UI
            try {
                const statsData = await referralService.getUserReferralStats(userAddress);
                setStats(statsData);
            } catch (statsError) {
                console.error('ReferralScreen: Error loading stats after link generation failed:', statsError);
            }
        } finally {
            setGeneratingLink(false);
        }
    };

    const handleCopyLink = async () => {
        try {
            // For deep links, provide a more user-friendly format
            let linkToCopy = stats.referralLink;

            if (stats.referralLink.startsWith('plutowallet://')) {
                // Convert deep link to a shareable format
                linkToCopy = `Join me on Pluto Wallet with code: ${stats.referralCode}`;
            } else if (!stats.referralLink.startsWith('http')) {
                linkToCopy = `https://${stats.referralLink}`;
            }

            await Clipboard.setString(linkToCopy);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            Alert.alert('Copied!', 'Referral link copied to clipboard');
        } catch (error) {
            Alert.alert('Error', 'Failed to copy link');
        }
    };

    const handleInviteFriends = async () => {
        try {
            let messageToShare = '';
            let urlToShare = '';

            if (stats.referralLink.startsWith('plutowallet://')) {
                // For deep links, create a more engaging message with the code
                messageToShare = `🚀 Join me on Pluto Wallet and start earning crypto rewards!\n\n💰 Get bonus rewards on your first trade\n🎁 Unlock mystery boxes with SEND tokens\n\nDownload the app and use my referral code: ${stats.referralCode}`;

                // For sharing, we might want to direct to app store or a web landing page
                urlToShare = 'https://pluto-wallet.com'; // Replace with your actual landing page
            } else {
                // For web links, use the URL directly
                const linkToShare = stats.referralLink.startsWith('http')
                    ? stats.referralLink
                    : `https://${stats.referralLink}`;

                messageToShare = `🚀 Join me on Pluto Wallet and start earning crypto rewards!\n\n💰 Get bonus rewards on your first trade\n🎁 Unlock mystery boxes with SEND tokens\n\nUse my referral link: ${linkToShare}`;
                urlToShare = linkToShare;
            }

            await Share.share({
                message: messageToShare,
                url: urlToShare,
                title: 'Join Pluto Wallet - Get Crypto Rewards!'
            });
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        } catch (error) {
            console.error('Error sharing:', error);
        }
    };

    const formatCurrency = (amount: number) => {
        return `$${amount.toFixed(2)}`;
    };

    const formatEarning = (amount: number) => {
        return `+$${amount.toFixed(amount < 1 ? 2 : 0)}`;
    };

    const getTierProgressPercentage = () => {
        return (stats.tierProgress / stats.maxTierProgress) * 100;
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* Back Button */}
            <View style={styles.backButtonContainer}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        navigation.goBack();
                    }}
                >
                    <Icons.ArrowLeft width={24} height={24} color={COLORS.white} />
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.scrollView}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                {/* Header */}
                <View style={styles.header}>
                    <Text style={styles.totalEarnedAmount}>
                        {formatCurrency(stats.totalEarned)}
                    </Text>
                    <Text style={styles.totalEarnedLabel}>Total Earned</Text>
                </View>

                {/* Weekly Earnings Card */}
                <View style={styles.weeklyCard}>
                    <Text style={styles.weeklyAmount}>
                        {formatCurrency(stats.weeklyEarnings)}
                    </Text>
                    <Text style={styles.weeklyLabel}>This Week's Earnings</Text>
                </View>

                {/* Claim Earnings Button */}
                <TouchableOpacity
                    style={styles.claimButton}
                    onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        Alert.alert('Coming Soon', 'Claim earnings feature will be available soon');
                    }}
                >
                    <Text style={styles.claimButtonText}>$ Claim Earnings</Text>
                </TouchableOpacity>

                {/* Current Tier Section */}
                <View style={styles.tierSection}>
                    <View style={styles.tierHeader}>
                        <Text style={styles.tierLabel}>Current Tier</Text>
                        <View style={styles.tierBadge}>
                            <Text style={styles.tierBadgeText}>
                                {stats.currentTier} • {Math.round(getTierProgressPercentage())}%
                            </Text>
                        </View>
                    </View>

                    {/* Progress Section */}
                    <View style={styles.progressSection}>
                        <View style={styles.progressHeader}>
                            <Text style={styles.progressTitle}>Progress to {stats.nextTier}</Text>
                            <Text style={styles.progressCount}>
                                {stats.tierProgress}/{stats.maxTierProgress}
                            </Text>
                        </View>

                        <View style={styles.progressBarContainer}>
                            <View style={styles.progressBarBackground}>
                                <View
                                    style={[
                                        styles.progressBarFill,
                                        { width: `${getTierProgressPercentage()}%` }
                                    ]}
                                />
                            </View>
                        </View>

                        <Text style={styles.progressDescription}>
                            {stats.nextTierRequirement}
                        </Text>
                    </View>
                </View>

                {/* Invite Section */}
                <View style={styles.inviteSection}>
                    <Text style={styles.inviteTitle}>Invite friends, earn cash</Text>
                    <Text style={styles.inviteSubtitle}>
                        Earn fees on every trade your friends make
                    </Text>
                </View>

                {/* Earnings Details */}
                <TouchableOpacity
                    style={styles.earningsDetailHeader}
                    onPress={() => setExpandedEarnings(!expandedEarnings)}
                >
                    <View style={styles.earningsDetailIcon}>
                        <Icons.Target width={24} height={24} color={COLORS.white} />
                    </View>
                    <Text style={styles.earningsDetailTitle}>Earnings Details</Text>
                    <Icons.ArrowDown
                        width={16}
                        height={16}
                        color={COLORS.greyMid}
                        style={{
                            transform: [{ rotate: expandedEarnings ? '180deg' : '0deg' }]
                        }}
                    />
                </TouchableOpacity>

                {expandedEarnings && (
                    <View style={styles.earningsDetailContent}>
                        <View style={styles.earningsRow}>
                            <View style={styles.earningsCard}>
                                <Text style={styles.earningsCardAmount}>
                                    {formatCurrency(stats.monthlyEarnings)}
                                </Text>
                                <Text style={styles.earningsCardLabel}>This Month</Text>
                            </View>
                            <View style={styles.earningsCard}>
                                <Text style={styles.earningsCardAmount}>
                                    {formatCurrency(stats.bonuses)}
                                </Text>
                                <Text style={styles.earningsCardLabel}>Bonuses</Text>
                            </View>
                        </View>
                    </View>
                )}

                {/* Recent Earnings */}
                <View style={styles.recentEarningsSection}>
                    <Text style={styles.recentEarningsTitle}>Recent Earnings</Text>

                    {recentEarnings.map((earning) => (
                        <View key={earning.id} style={styles.earningItem}>
                            <View style={styles.earningInfo}>
                                <Text style={styles.earningName}>{earning.name}</Text>
                                <Text style={styles.earningTime}>{earning.timeAgo}</Text>
                            </View>
                            <Text style={styles.earningAmount}>
                                {formatEarning(earning.amount)}
                            </Text>
                        </View>
                    ))}
                </View>

                {/* Referral Link Section */}
                <View style={styles.referralLinkSection}>
                    <View style={styles.referralLinkContainer}>
                        {generatingLink ? (
                            <Text style={styles.referralLinkText}>Generating link...</Text>
                        ) : stats.referralLink ? (
                            <Text style={styles.referralLinkText}>{stats.referralLink}</Text>
                        ) : (
                            <Text style={styles.referralLinkText}>No referral link available</Text>
                        )}
                        <TouchableOpacity
                            style={styles.copyButton}
                            onPress={handleCopyLink}
                            disabled={!stats.referralLink || generatingLink}
                        >
                            <Icons.copyIcon
                                width={20}
                                height={20}
                                color={(!stats.referralLink || generatingLink) ? COLORS.greyDark : COLORS.greyMid}
                            />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Invite Button */}
                <TouchableOpacity
                    style={styles.inviteButton}
                    onPress={handleInviteFriends}
                >
                    <Icons.TradeShare width={20} height={20} color={COLORS.textDark} />
                    <Text style={styles.inviteButtonText}>Invite Friends</Text>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    backButtonContainer: {
        flexDirection: 'row',
        justifyContent: 'flex-start',
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 10,
    },
    backButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: COLORS.lighterBackground,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
        alignItems: 'center',
        justifyContent: 'center',
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 100,
    },
    header: {
        alignItems: 'center',
        marginBottom: 30,
    },
    totalEarnedAmount: {
        fontSize: 48,
        fontWeight: TYPOGRAPHY.weights.bold,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
        marginBottom: 8,
    },
    totalEarnedLabel: {
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.medium,
        color: COLORS.greyMid,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    weeklyCard: {
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 16,
        padding: 24,
        alignItems: 'center',
        marginBottom: 20,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    weeklyAmount: {
        fontSize: 32,
        fontWeight: TYPOGRAPHY.weights.bold,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
        marginBottom: 8,
    },
    weeklyLabel: {
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.weights.medium,
        color: COLORS.greyMid,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    claimButton: {
        backgroundColor: COLORS.white,
        borderRadius: 12,
        paddingVertical: 16,
        paddingHorizontal: 24,
        alignItems: 'center',
        marginBottom: 30,
    },
    claimButtonText: {
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.semiBold,
        color: COLORS.textDark,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    tierSection: {
        marginBottom: 30,
    },
    tierHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    tierLabel: {
        fontSize: TYPOGRAPHY.size.xl,
        fontWeight: TYPOGRAPHY.weights.semiBold,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    tierBadge: {
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 20,
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    tierBadgeText: {
        fontSize: TYPOGRAPHY.size.sm,
        fontWeight: TYPOGRAPHY.weights.medium,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    progressSection: {
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    progressHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    progressTitle: {
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.semiBold,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    progressCount: {
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.semiBold,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    progressBarContainer: {
        marginBottom: 16,
    },
    progressBarBackground: {
        height: 8,
        backgroundColor: COLORS.background,
        borderRadius: 4,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        backgroundColor: COLORS.brandPrimary,
        borderRadius: 4,
    },
    progressDescription: {
        fontSize: TYPOGRAPHY.size.sm,
        fontWeight: TYPOGRAPHY.weights.regular,
        color: COLORS.greyMid,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    inviteSection: {
        alignItems: 'center',
        marginBottom: 30,
        paddingHorizontal: 20,
    },
    inviteTitle: {
        fontSize: TYPOGRAPHY.size.xxl,
        fontWeight: TYPOGRAPHY.weights.bold,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
        marginBottom: 8,
        textAlign: 'center',
    },
    inviteSubtitle: {
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.weights.regular,
        color: COLORS.greyMid,
        fontFamily: TYPOGRAPHY.fontFamily,
        textAlign: 'center',
    },
    earningsDetailHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.borderDarkColor,
        marginBottom: 20,
    },
    earningsDetailIcon: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: COLORS.lighterBackground,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    earningsDetailTitle: {
        flex: 1,
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.semiBold,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    earningsDetailContent: {
        marginBottom: 20,
    },
    earningsRow: {
        flexDirection: 'row',
        gap: 12,
    },
    earningsCard: {
        flex: 1,
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 12,
        padding: 20,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    earningsCardAmount: {
        fontSize: TYPOGRAPHY.size.xl,
        fontWeight: TYPOGRAPHY.weights.bold,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
        marginBottom: 4,
    },
    earningsCardLabel: {
        fontSize: TYPOGRAPHY.size.sm,
        fontWeight: TYPOGRAPHY.weights.medium,
        color: COLORS.greyMid,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    recentEarningsSection: {
        marginBottom: 30,
    },
    recentEarningsTitle: {
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.semiBold,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
        marginBottom: 16,
    },
    earningItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.borderDarkColor,
    },
    earningInfo: {
        flex: 1,
    },
    earningName: {
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.weights.medium,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
        marginBottom: 4,
    },
    earningTime: {
        fontSize: TYPOGRAPHY.size.sm,
        fontWeight: TYPOGRAPHY.weights.regular,
        color: COLORS.greyMid,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    earningAmount: {
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.weights.semiBold,
        color: '#4ADE80',
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    referralLinkSection: {
        marginBottom: 20,
    },
    referralLinkContainer: {
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 12,
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    referralLinkText: {
        flex: 1,
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.weights.medium,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    copyButton: {
        padding: 8,
    },
    inviteButton: {
        backgroundColor: COLORS.white,
        borderRadius: 12,
        paddingVertical: 16,
        paddingHorizontal: 24,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    inviteButtonText: {
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.semiBold,
        color: COLORS.textDark,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
});

export default ReferralScreen; 