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
    const isClaimable = unclaimed > 0;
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

            {isClaimable ? (
                <>
                    {/* Metrics when claimable */}
                    <View style={styles.metricsRow}>
                        <View style={styles.metricBox}>
                            <Text style={styles.metricLabel}>Total Earned</Text>
                            <Text style={styles.metricValue}>{(snapshot?.totalEarned ?? 0).toFixed(2)} <Text style={styles.metricUnit}>SOL</Text></Text>
                        </View>
                        <View style={styles.metricBox}>
                            <Text style={styles.metricLabel}>Claimed</Text>
                            <Text style={styles.metricValue}>{(snapshot?.claimed ?? 0).toFixed(2)} <Text style={styles.metricUnit}>SOL</Text></Text>
                        </View>
                        <View style={styles.metricBox}>
                            <Text style={styles.metricLabel}>Unclaimed</Text>
                            <Text style={styles.metricValue}>{(snapshot?.unclaimed ?? 0).toFixed(2)} <Text style={styles.metricUnit}>SOL</Text></Text>
                        </View>
                    </View>

                    {/* Claim button */}
                    <TouchableOpacity style={styles.claimCta} activeOpacity={0.9} onPress={onClaim} disabled={!!claiming}>
                        <View style={styles.claimCtaContent}>
                            <Icons.ClaimDiamond width={22} height={22} />
                            <Text style={styles.claimCtaText}>{claiming ? 'Claiming…' : 'Claim Fees'}</Text>
                        </View>
                    </TouchableOpacity>

                    <Text style={styles.disclaimer}>All rewards are generated from claimable trading fees, while LP is locked forever.</Text>
                </>
            ) : (
                <>
                    {/* Not claimable message */}
                    <View style={styles.noticeCard}>
                        <Text style={styles.noticeText}>
                            This token is still in the bonding curve phase. Fees become claimable after it crosses the migration market cap of 169 SOL.
                        </Text>
                    </View>
                    <View style={[styles.claimCta, styles.claimCtaDisabled]}>
                        <Text style={styles.claimCtaDisabledText}>Not Claimable Yet</Text>
                    </View>
                </>
            )}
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
});

export default ClaimFeesDrawer;

