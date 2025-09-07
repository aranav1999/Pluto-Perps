import React from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import BaseDrawer from '@/shared/components/drawers/BaseDrawer';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';

export type ClaimFeesSnapshot = {
    totalEarned: number; // SOL
    claimed: number; // SOL
    unclaimed: number; // SOL
};

export interface ClaimFeesDrawerProps {
    visible: boolean;
    onClose: () => void;
    token: {
        address: string;
        name: string;
        ticker: string;
        imageUrl?: string | null;
        marketCap?: number;
    };
    snapshot?: ClaimFeesSnapshot | null;
    onClaim?: () => Promise<void> | void;
    claiming?: boolean;
}

function formatLargeNumber(value?: number) {
    if (!value || value <= 0) return '$0';
    if (value >= 1e9) return `$${(value / 1e9).toFixed(0)}B`;
    if (value >= 1e6) return `$${(value / 1e6).toFixed(0)}M`;
    if (value >= 1e3) return `$${(value / 1e3).toFixed(0)}K`;
    return `$${value.toFixed(0)}`;
}

export const ClaimFeesDrawer: React.FC<ClaimFeesDrawerProps> = ({
    visible,
    onClose,
    token,
    snapshot,
    onClaim,
    claiming,
}) => {
    const logo = token.imageUrl || undefined;
    const unclaimed = snapshot?.unclaimed ?? 0;
    const claimed = snapshot?.claimed ?? 0;
    const totalEarned = snapshot?.totalEarned ?? 0;
    
    // Determine the drawer state
    const hasNeitherClaimedNorUnclaimed = claimed === 0 && unclaimed <= 0.001; // Allow for small precision errors
    const hasUnclaimedFees = unclaimed > 0.001; // More than 0.001 SOL to be claimable
    const hasOnlyClaimedFees = claimed > 0 && unclaimed <= 0.001;
    return (
        <BaseDrawer
            visible={visible}
            onClose={onClose}
            title="Claim Fee"
            height={Math.round(Dimensions.get('window').height * 0.45)}
        >

            {/* Token summary card */}
            <View style={styles.summaryCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                    <View style={styles.avatarWrap}>
                        {logo ? (
                            <Image source={{ uri: logo }} style={styles.avatar} />
                        ) : (
                            <View style={[styles.avatar, styles.avatarPlaceholder]} />
                        )}
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.tokenName}>{token.name}</Text>
                        <Text style={styles.tokenTicker}>${token.ticker}</Text>
                    </View>
                </View>
                <Text style={styles.mcapText}>{formatLargeNumber(token.marketCap)}</Text>
            </View>

            {hasNeitherClaimedNorUnclaimed ? (
                /* State 1: No claimed or unclaimed fees - show basic message */
                <>
                    <View style={styles.noticeCard}>
                        <Text style={styles.noticeText}>
                            This token is still in the bonding curve phase. Fees become claimable after it crosses the migration market cap of 169 SOL.
                        </Text>
                    </View>
                    <View style={[styles.claimCta, styles.claimCtaDisabled]}>
                        <Text style={styles.claimCtaDisabledText}>Not Claimable Yet</Text>
                    </View>
                </>
            ) : (hasUnclaimedFees || hasOnlyClaimedFees) ? (
                /* State 2 & 3: Show metrics and appropriate button */
                <>
                    <View style={styles.metricsRow}>
                        <View style={styles.metricBox}>
                            <Text style={styles.metricLabel}>Total Earned</Text>
                            <Text style={styles.metricValue}>{totalEarned.toFixed(2)} <Text style={styles.metricUnit}>SOL</Text></Text>
                        </View>
                        <View style={styles.metricBox}>
                            <Text style={styles.metricLabel}>Claimed</Text>
                            <Text style={styles.metricValue}>{claimed.toFixed(2)} <Text style={styles.metricUnit}>SOL</Text></Text>
                        </View>
                        <View style={styles.metricBox}>
                            <Text style={styles.metricLabel}>Unclaimed</Text>
                            <Text style={styles.metricValue}>{unclaimed.toFixed(2)} <Text style={styles.metricUnit}>SOL</Text></Text>
                        </View>
                    </View>

                    {hasUnclaimedFees ? (
                        /* State 2: Has unclaimed fees - green claimable button */
                        <TouchableOpacity style={styles.claimCta} activeOpacity={0.9} onPress={onClaim} disabled={!!claiming}>
                            <View style={styles.claimCtaContent}>
                                <Icons.ClaimDiamond width={22} height={22} />
                                <Text style={styles.claimCtaText}>{claiming ? 'Claiming…' : 'Claim Fees'}</Text>
                            </View>
                        </TouchableOpacity>
                    ) : (
                        /* State 3: Only claimed fees - grey disabled button with informative message */
                        <>
                            <View style={styles.infoCard}>
                                <Text style={styles.infoText}>
                                    There's no unclaimed fees left. You'll get more fees whenever there are volume on your token.
                                </Text>
                            </View>
                            <View style={[styles.claimCta, styles.claimCtaDisabled]}>
                                <Text style={styles.claimCtaDisabledText}>No Claimable Fees</Text>
                            </View>
                        </>
                    )}

                    <Text style={styles.disclaimer}>All rewards are generated from claimable trading fees, while LP is locked forever.</Text>
                </>
            ) : null}
        </BaseDrawer>
    );
};

const styles = StyleSheet.create({
    summaryCard: {
        backgroundColor: '#00B3FF1F',
        borderRadius: 16,
        paddingHorizontal: 16,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginHorizontal: 8,
    },
    avatarWrap: {
        height: 40,
        width: 40,
        borderRadius: 20,
        overflow: 'hidden',
        backgroundColor: COLORS.lightBackground,
    },
    avatar: { height: 40, width: 40, borderRadius: 20 },
    avatarPlaceholder: { backgroundColor: COLORS.lighterBackground },
    tokenName: { color: COLORS.white, fontSize: 18, fontWeight: '700' },
    tokenTicker: { color: COLORS.textHint, marginTop: 2 },
    mcapText: { color: COLORS.white, fontSize: 18, fontWeight: '700' },
    metricsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 16,
        paddingHorizontal: 8,
    },
    metricBox: {
        backgroundColor: COLORS.lightBackground,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        width: '31%',
    },
    metricLabel: { color: COLORS.textHint, fontSize: 12, marginBottom: 6 },
    metricValue: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
    metricUnit: { color: COLORS.textHint, fontSize: 12, fontWeight: '600' },
    claimCta: {
        backgroundColor: COLORS.neonGreen,
        height: 56,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 20,
        marginHorizontal: 8,
    },
    claimCtaDisabled: {
        backgroundColor: 'rgba(255,255,255,0.06)',
    },
    claimCtaContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    claimCtaText: {
        color: COLORS.textDark,
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.semiBold,
    },
    claimCtaDisabledText: {
        color: COLORS.textHint,
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.semiBold,
    },
    disclaimer: {
        color: COLORS.textHint,
        textAlign: 'center',
        marginTop: 16,
        marginHorizontal: 24,
    },
    noticeCard: {
        backgroundColor: COLORS.lightBackground,
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 14,
        marginTop: 16,
        marginHorizontal: 8,
    },
    noticeText: {
        color: COLORS.textHint,
    },
    infoCard: {
        backgroundColor: COLORS.lightBackground,
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 14,
        marginTop: 16,
        marginHorizontal: 8,
    },
    infoText: {
        color: COLORS.textHint,
        textAlign: 'center',
        lineHeight: 20,
    },
});

export default ClaimFeesDrawer;

