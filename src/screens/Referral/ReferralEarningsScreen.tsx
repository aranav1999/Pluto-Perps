import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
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
import { styles } from './ReferralEarningsScreen.styles';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

interface ReferralEarningsData {
    referralLink: string;
    referralCode: string;
    lifetimeEarnings: number;
    unclaimedEarnings: number;
    currentTier: string;
    tierPercentage: number;
    tierProgress: {
        current: number;
        target: number;
        remaining: number;
    };
    nextTierPercentage: number;
}

const ReferralEarningsScreen: React.FC = () => {
    const authState = useAppSelector(state => state.auth);
    const userAddress = authState.address;
    const navigation = useAppNavigation();

    const [earningsData, setEarningsData] = useState<ReferralEarningsData>({
        referralLink: '',
        referralCode: '',
        lifetimeEarnings: 0,
        unclaimedEarnings: 0,
        currentTier: 'SILVER',
        tierPercentage: 30,
        tierProgress: {
            current: 0,
            target: 20,
            remaining: 20
        },
        nextTierPercentage: 40
    });

    const [loading, setLoading] = useState(true);
    const [showRewardsDrawer, setShowRewardsDrawer] = useState(false);

    // Copy button animation refs
    const copyIconOpacity = useRef(new Animated.Value(1)).current;
    const checkIconOpacity = useRef(new Animated.Value(0)).current;
    const checkIconScale = useRef(new Animated.Value(0)).current;
    const copyIconScale = useRef(new Animated.Value(1)).current;
    const buttonBackgroundOpacity = useRef(new Animated.Value(0)).current;
    const copyIconRotation = useRef(new Animated.Value(0)).current;
    const checkIconRotation = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (userAddress) {
            loadReferralEarningsData();
        }
    }, [userAddress]);

    // Helper function to get tier percentage
    const getTierPercentage = (tierName: string): number => {
        const tierPercentages: { [key: string]: number } = {
            'ROOKIE': 10,
            'NOVICE': 20,
            'EXPERT': 30,
            'MASTER': 40,
            'LEGEND': 50,
            // Alternative naming
            'BRONZE': 10,
            'SILVER': 30,
            'GOLD': 40,
            'PLATINUM': 50,
            'DIAMOND': 60
        };
        return tierPercentages[tierName.toUpperCase()] || 30;
    };

    const loadReferralEarningsData = async () => {
        if (!userAddress) return;

        try {
            setLoading(true);
            
            // Call the referral service to get user stats
            const stats = await referralService.getUserReferralStats(userAddress);
            
            // Transform the data to match our interface
            setEarningsData({
                referralLink: stats.referralLink || '',
                referralCode: stats.referralCode || '',
                lifetimeEarnings: stats.totalEarned || 0,
                unclaimedEarnings: stats.weeklyEarnings || 0, // Use weekly as unclaimed for now
                currentTier: stats.currentTier || 'SILVER',
                tierPercentage: getTierPercentage(stats.currentTier || 'SILVER'),
                tierProgress: {
                    current: stats.tierProgress || 0,
                    target: stats.maxTierProgress || 20,
                    remaining: (stats.maxTierProgress || 20) - (stats.tierProgress || 0)
                },
                nextTierPercentage: getTierPercentage(stats.nextTier || 'GOLD')
            });
        } catch (error) {
            console.error('Error loading referral earnings data:', error);
            Alert.alert('Error', 'Failed to load referral data');
        } finally {
            setLoading(false);
        }
    };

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
            Animated.parallel([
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
            copyIconRotation.setValue(0);
            checkIconRotation.setValue(0);
        });
    };

    const handleCopyLink = async () => {
        try {
            let linkToCopy = earningsData.referralLink;

            if (earningsData.referralLink.startsWith('plutowallet://')) {
                linkToCopy = `Join me on Pluto Wallet with code: ${earningsData.referralCode}`;
            } else if (!earningsData.referralLink.startsWith('http')) {
                linkToCopy = `https://${earningsData.referralLink}`;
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

            if (earningsData.referralLink.startsWith('plutowallet://')) {
                messageToShare = `🚀 Join me on Pluto Wallet and start earning crypto rewards!\n\n💰 Get bonus rewards on your first trade\n🎁 Unlock mystery boxes with SEND tokens\n\nDownload the app and use my referral code: ${earningsData.referralCode}`;
                urlToShare = 'https://pluto-wallet.com';
            } else {
                const linkToShare = earningsData.referralLink.startsWith('http')
                    ? earningsData.referralLink
                    : `https://${earningsData.referralLink}`;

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

    const handleClaimEarnings = async () => {
        try {
            // TODO: Implement claim earnings functionality
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            Alert.alert('Success', 'Earnings claimed successfully!');
        } catch (error) {
            Alert.alert('Error', 'Failed to claim earnings');
        }
    };

    const handlePreviousEarnings = () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        // TODO: Navigate to previous earnings screen
    };

    const handleSeeHowRewardsWork = () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setShowRewardsDrawer(true);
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
                        <View style={styles.drawerHeader}>
                            <Text style={styles.drawerTitle}>Tiers & Rewards</Text>
                            <Text style={styles.drawerSubtitle}>
                                The more friends you invite, the higher your rewards. Here's exactly what you earn at each tier:
                            </Text>
                        </View>

                        <View style={styles.tiersTable}>
                            <View style={styles.tableHeader}>
                                <Text style={styles.tableHeaderText}>Tier</Text>
                                <Text style={styles.tableHeaderText}>Referrals</Text>
                                <Text style={styles.tableHeaderText}>Reward</Text>
                            </View>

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

                {/* Earnings Card with Background */}
                <View style={styles.earningsCardWrapper}>
                    <Icons.ReferralCardBg 
                        width={screenWidth - 32} 
                        height={160}
                        style={styles.cardBackground}
                    />
                    <View style={styles.earningsCardContent}>
                        <View style={styles.earningsHeader}>
                            <Text style={styles.lifetimeEarningsLabel}>Lifetime Earnings</Text>
                            <View style={styles.tierBadge}>
                                <Text style={styles.tierBadgeText}>
                                    {earningsData.currentTier} {earningsData.tierPercentage}%
                                </Text>
                            </View>
                        </View>
                        <Text style={styles.lifetimeEarningsAmount}>
                            ${earningsData.lifetimeEarnings.toLocaleString()}
                        </Text>
                        
                        <View style={styles.tierProgressSection}>
                            <View style={styles.tierProgressHeader}>
                                <Text style={styles.tierProgressLabel}>
                                    {earningsData.currentTier === 'SILVER' ? 'Gold' : 'Next'} Tier Progress
                                </Text>
                                <Text style={styles.tierProgressCount}>
                                    {earningsData.tierProgress.current}/{earningsData.tierProgress.target}
                                </Text>
                            </View>
                            <View style={styles.progressBarContainer}>
                                <View 
                                    style={[
                                        styles.progressBar, 
                                        { 
                                            width: `${(earningsData.tierProgress.current / earningsData.tierProgress.target) * 100}%` 
                                        }
                                    ]} 
                                />
                            </View>
                            <Text style={styles.progressDescription}>
                                {earningsData.tierProgress.remaining} more friends to {earningsData.nextTierPercentage}% commission.
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Unclaimed Earnings Section */}
                <View style={styles.unclaimedEarningsSection}>
                    <View style={styles.unclaimedHeader}>
                        <Text style={styles.unclaimedLabel}>Unclaimed Earnings</Text>
                        <Text style={styles.unclaimedAmount}>${earningsData.unclaimedEarnings}</Text>
                    </View>
                    <View style={styles.earningsButtons}>
                        <TouchableOpacity 
                            style={styles.previousEarningsButton}
                            onPress={handlePreviousEarnings}
                        >
                            <Text style={styles.previousEarningsText}>Previous Earnings</Text>
                        </TouchableOpacity>
                        <TouchableOpacity 
                            style={styles.claimEarningsButton}
                            onPress={handleClaimEarnings}
                        >
                            <Text style={styles.claimEarningsText}>Claim Earnings</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Invite Link Section */}
                <View style={styles.inviteLinkSection}>
                    <Text style={styles.inviteLinkLabel}>Your Invite Link</Text>
                    <View style={styles.inviteLinkContainer}>
                        <Text style={styles.inviteLinkText}>
                            {earningsData.referralLink || 'No referral link available'}
                        </Text>
                        <TouchableOpacity
                            style={styles.copyButton}
                            onPress={handleCopyLink}
                            disabled={!earningsData.referralLink}
                        >
                            <View style={styles.copyButtonContainer}>
                                <Animated.View
                                    style={[
                                        styles.copyButtonBackground,
                                        { opacity: buttonBackgroundOpacity },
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
                                        color={!earningsData.referralLink ? COLORS.greyDark : COLORS.brandPrimary} 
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
                    <TouchableOpacity style={styles.seeHowButton} onPress={handleSeeHowRewardsWork}>
                        <Icons.infoIcon width={16} height={16} color={COLORS.greyMid} />
                        <Text style={styles.seeHowText}>See how reward works</Text>
                    </TouchableOpacity>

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

export default ReferralEarningsScreen; 