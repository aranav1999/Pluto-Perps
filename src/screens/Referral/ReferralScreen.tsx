import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    Pressable,
    Alert,
    Share,
    Clipboard,
    Animated,
    Modal,
    Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { BlurView } from 'expo-blur';

import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import { AppHeader } from '@/core/shared-ui';
import { referralService } from '@/modules/referral';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';
import { styles } from './ReferralScreen.styles';
import ReferralEarningsScreen from './ReferralEarningsScreen';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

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

const ReferralScreen: React.FC = () => {
    // Get current user data from Redux
    const authState = useAppSelector(state => state.auth);
    const userAddress = authState.address;
    const userPublicKey = authState.address; // Using address as public key for now
    const navigation = useAppNavigation();

    const [stats, setStats] = useState<ReferralStats>({
        totalEarned: 0,
        weeklyEarnings: 0,
        monthlyEarnings: 0,
        bonuses: 0,
        currentTier: 'Bronze',
        nextTier: 'Silver',
        tierProgress: 0,
        maxTierProgress: 20,
        nextTierRequirement: 'refer more friends for higher commission',
        referralLink: 'wallet.crypto/invite/yourcode',
        referralCode: 'YOURCODE'
    });

    const [loading, setLoading] = useState(true);
    const [generatingLink, setGeneratingLink] = useState(false);
    const [showRewardsDrawer, setShowRewardsDrawer] = useState(false);

    // Copy button animation refs
    const copyIconOpacity = useRef(new Animated.Value(1)).current;
    const checkIconOpacity = useRef(new Animated.Value(0)).current;
    const checkIconScale = useRef(new Animated.Value(0)).current;
    const copyIconScale = useRef(new Animated.Value(1)).current;
    const buttonBackgroundOpacity = useRef(new Animated.Value(0)).current;
    const copyIconRotation = useRef(new Animated.Value(0)).current;
    const checkIconRotation = useRef(new Animated.Value(0)).current;

    // Load referral data on component mount
    useEffect(() => {
        console.log('ReferralScreen: userAddress changed:', userAddress);
        if (userAddress) {
            loadReferralData();
        } else {
            console.log('ReferralScreen: No user address, user not logged in');
        }
    }, [userAddress]);

    const animateCopyButton = () => {
        Animated.sequence([
            Animated.parallel([
                Animated.spring(copyIconScale, {
                    toValue: 0.6,
                    tension: 400,
                    friction: 10,
                    useNativeDriver: true,
                }),
                Animated.timing(copyIconOpacity, {
                    toValue: 0,
                    duration: 180,
                    useNativeDriver: true,
                }),
                Animated.timing(copyIconRotation, {
                    toValue: 1,
                    duration: 180,
                    useNativeDriver: true,
                }),
                Animated.timing(buttonBackgroundOpacity, {
                    toValue: 1,
                    duration: 150,
                    useNativeDriver: true,
                }),
                Animated.sequence([
                    Animated.delay(80),
                    Animated.parallel([
                        Animated.spring(checkIconScale, {
                            toValue: 1,
                            tension: 200,
                            friction: 8,
                            useNativeDriver: true,
                        }),
                        Animated.timing(checkIconOpacity, {
                            toValue: 1,
                            duration: 250,
                            useNativeDriver: true,
                        }),
                        Animated.timing(checkIconRotation, {
                            toValue: 1,
                            duration: 300,
                            useNativeDriver: true,
                        }),
                    ]),
                ]),
            ]),
            Animated.delay(400),
            // Make check icon disappearing and copy icon reappearing overlap more
            Animated.parallel([
                // Check icon disappearing
                Animated.parallel([
                    Animated.spring(checkIconScale, {
                        toValue: 0,
                        tension: 200,
                        friction: 10,
                        useNativeDriver: true,
                    }),
                    Animated.timing(checkIconOpacity, {
                        toValue: 0,
                        duration: 150,
                        useNativeDriver: true,
                    }),
                    Animated.timing(checkIconRotation, {
                        toValue: 2,
                        duration: 150,
                        useNativeDriver: true,
                    }),
                    Animated.timing(buttonBackgroundOpacity, {
                        toValue: 0,
                        duration: 200,
                        useNativeDriver: true,
                    }),
                ]),
                // Copy icon reappearing (starts with small delay)
                Animated.sequence([
                    Animated.delay(50),
                    Animated.parallel([
                        Animated.spring(copyIconScale, {
                            toValue: 1,
                            tension: 200,
                            friction: 8,
                            useNativeDriver: true,
                        }),
                        Animated.timing(copyIconOpacity, {
                            toValue: 1,
                            duration: 200,
                            useNativeDriver: true,
                        }),
                        Animated.timing(copyIconRotation, {
                            toValue: 2,
                            duration: 200,
                            useNativeDriver: true,
                        }),
                    ]),
                ]),
            ]),
        ]).start(() => {
            // Reset rotation values after animation completes
            copyIconRotation.setValue(0);
            checkIconRotation.setValue(0);
        });
    };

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
                return;
            }

            const statsData = await referralService.getUserReferralStats(userAddress);
            console.log('ReferralScreen: Received stats:', statsData);

            // Check if referral link is missing and generate one
            if (!statsData.referralLink || !statsData.referralCode) {
                console.log('ReferralScreen: No referral link found, generating one...');
                await generateReferralLinkAndUpdateStats();
            } else {
                setStats(statsData);
            }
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
            setStats(prevStats => ({
                ...prevStats,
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

            setStats(prevStats => ({
                ...prevStats,
                referralLink: linkData.referralLink,
                referralCode: linkData.referralCode
            }));
            
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch (error) {
            console.error('ReferralScreen: Error generating referral link:', error);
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
            animateCopyButton();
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

    const handleSeeHowRewardsWork = () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setShowRewardsDrawer(true);
    };

    // Helper function to determine if user has earnings or referrals
    const hasEarningsOrReferrals = (): boolean => {
        return stats.totalEarned > 0 || stats.tierProgress > 0;
    };

    // Tier data for rewards
    const tierData = [
        { name: 'Rookie', tier: 'Tier 1', referrals: '1-10', reward: '10%' },
        { name: 'Novice', tier: 'Tier 2', referrals: '11-30', reward: '20%' },
        { name: 'Expert', tier: 'Tier 3', referrals: '31-60', reward: '30%' },
        { name: 'Master', tier: 'Tier 4', referrals: '61-100', reward: '40%' },
        { name: 'Legend', tier: 'Tier 5', referrals: '100+', reward: '50%' },
    ];

    const RewardsDrawer = () => (
        <Modal
            visible={showRewardsDrawer}
            transparent
            animationType="slide"
            onRequestClose={() => setShowRewardsDrawer(false)}
        >
            <View style={styles.drawerBackdrop}>
                <TouchableOpacity 
                    style={styles.drawerBackdropTouchable}
                    activeOpacity={1}
                    onPress={() => setShowRewardsDrawer(false)}
                />
                <View style={styles.drawerContainer}>
                    <ScrollView 
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={{ paddingBottom: 24 }}
                    >
                        {/* Header */}
                        <View style={styles.drawerHeader}>
                            <Text style={styles.drawerTitle}>Tiers & Rewards</Text>
                            <Text style={styles.drawerSubtitle}>
                                The more friends you invite, the higher your rewards. Here's exactly what you earn at each tier:
                            </Text>
                        </View>

                        {/* Tiers Table */}
                        <View style={styles.tiersTable}>
                            {/* Table Header */}
                            <View style={styles.tableHeader}>
                                <Text style={styles.tableHeaderText}>Tier</Text>
                                <Text style={styles.tableHeaderText}>Referrals</Text>
                                <Text style={styles.tableHeaderText}>Reward</Text>
                            </View>

                            {/* Table Rows */}
                            {tierData.map((tier, index) => (
                                <View key={index} style={styles.tableRow}>
                                    <View style={styles.tierColumn}>
                                        <Text style={styles.tierName}>{tier.name}</Text>
                                        <Text style={styles.tierNumber}>({tier.tier})</Text>
                                    </View>
                                    <Text style={styles.referralsText}>{tier.referrals}</Text>
                                    <Text style={styles.rewardText}>{tier.reward}</Text>
                                </View>
                            ))}
                        </View>

                        {/* Friends Win Section */}
                        <View style={styles.friendsWinSection}>
                            <View style={styles.giftIconContainer}>
                                <Icons.GiftIcon width={24} height={24} />
                            </View>
                            <Text style={styles.friendsWinTitle}>Your Friends Win Too!</Text>
                            <Text style={styles.friendsWinDescription}>
                                Each friend you invite gets a Mystery Box worth up to $20 — instantly!
                            </Text>
                        </View>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );

    // If user has earnings or referrals, show the earnings screen
    if (hasEarningsOrReferrals() && !loading) {
        return <ReferralEarningsScreen />;
    }

    return (
        <SafeAreaView style={styles.container}>
            {/* Header with Back Button */}
            <View style={styles.header}>
                <TouchableOpacity 
                    style={styles.backButton}
                    onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        navigation.goBack();
                    }}
                >
                    <Icons.ArrowLeft width={24} height={24} color={COLORS.white} />
                </TouchableOpacity>
                <View style={styles.headerSpacer} />
            </View>

            {/* Scrollable Content */}
            <ScrollView
                style={styles.scrollView}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                {/* Main Title */}
                <View style={styles.titleSection}>
                    <Text style={styles.mainTitle}>
                        Invite friends,{'\n'}Earn cash weekly!
                    </Text>
                    <Text style={styles.subtitle}>
                        Friends trade. You get paid. 🤑
                    </Text>
                </View>

                {/* Commission Card */}
                <View style={styles.commissionCard}>
                    <View style={styles.commissionIcon}>
                        <Icons.CoinStack width={32} height={32} />
                    </View>
                    <View style={styles.commissionTextContainer}>
                        <Text style={styles.commissionTitle}>
                            Earn up to <Text style={styles.commissionPercent}>40%</Text> commission
                        </Text>
                        <Text style={styles.commissionSubtitle}>
                            on your friends' trades
                        </Text>
                    </View>
                </View>

                {/* Invite Link Section */}
                <View style={styles.inviteLinkSection}>
                    <Text style={styles.inviteLinkLabel}>Your Invite Link</Text>
                    <View style={styles.inviteLinkContainer}>
                        {generatingLink ? (
                            <Text style={styles.inviteLinkText}>Generating link...</Text>
                        ) : stats.referralLink ? (
                            <Text style={styles.inviteLinkText}>{stats.referralLink}</Text>
                        ) : (
                            <Text style={styles.inviteLinkText}>No referral link available</Text>
                        )}
                        <TouchableOpacity
                            style={styles.copyButton}
                            onPress={handleCopyLink}
                            disabled={!stats.referralLink || generatingLink}
                        >
                            <View style={styles.copyButtonContainer}>
                                <Animated.View
                                    style={[
                                        styles.copyButtonBackground,
                                        {
                                            opacity: buttonBackgroundOpacity,
                                        },
                                    ]}
                                />
                                <Animated.View
                                    style={{
                                        position: 'absolute',
                                        opacity: copyIconOpacity,
                                        transform: [
                                            { scale: copyIconScale },
                                            { 
                                                rotate: copyIconRotation.interpolate({
                                                    inputRange: [0, 1, 2],
                                                    outputRange: ['0deg', '180deg', '360deg']
                                                })
                                            }
                                        ],
                                    }}>
                                    <Icons.copyIcon 
                                        width={20} 
                                        height={20} 
                                        color={(!stats.referralLink || generatingLink) ? COLORS.greyDark : COLORS.brandPrimary} 
                                    />
                                </Animated.View>
                                <Animated.View
                                    style={{
                                        position: 'absolute',
                                        opacity: checkIconOpacity,
                                        transform: [
                                            { scale: checkIconScale },
                                            { 
                                                rotate: checkIconRotation.interpolate({
                                                    inputRange: [0, 1, 2],
                                                    outputRange: ['0deg', '360deg', '720deg']
                                                })
                                            }
                                        ],
                                    }}>
                                    <Icons.CheckIcon width={20} height={20} color="#22C55E" />
                                </Animated.View>
                            </View>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Features List */}
                <View style={styles.featuresList}>
                    <View style={styles.featureItem}>
                        <View style={styles.featureIconContainer}>
                            <Icons.CheckCircle width={16} height={16} />
                        </View>
                        <Text style={styles.featureText}>Earn while your friends trade</Text>
                    </View>

                    <View style={styles.featureItem}>
                        <View style={styles.featureIconContainer}>
                            <Icons.Lightning width={16} height={16} />
                        </View>
                        <Text style={styles.featureText}>Instant rewards payout</Text>
                    </View>

                    <View style={styles.featureItem}>
                        <View style={styles.featureIconContainer}>
                            <Icons.Graph width={16} height={16} />
                        </View>
                        <Text style={styles.featureText}>Track referral status live</Text>
                    </View>
                </View>
            </ScrollView>

            {/* Fixed Bottom Section */}
            <View style={styles.bottomSectionWrapper}>
                <View style={styles.bottomSection}>
                    {/* See How Rewards Work */}
                    <TouchableOpacity style={styles.seeHowButton} onPress={handleSeeHowRewardsWork}>
                        <Icons.infoIcon width={16} height={16} color={COLORS.greyMid} />
                        <Text style={styles.seeHowText}>See how reward works</Text>
                    </TouchableOpacity>

                    {/* Invite Friends Button */}
                    <TouchableOpacity
                        style={styles.inviteButton}
                        onPress={handleInviteFriends}
                    >
                        <Text style={styles.inviteButtonText}>Invite Friends</Text>
                    </TouchableOpacity>
                </View>
            </View>

            <RewardsDrawer />
        </SafeAreaView>
    );
};

export default ReferralScreen; 