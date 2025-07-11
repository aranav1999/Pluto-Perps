import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import { PerpsCashShimmer } from '@/shared/components';

interface CashSectionProps {
    isDriftLoading: boolean;
    driftAvailableCollateral: number;
    driftUtilizedCollateral: number;
    driftUnrealizedProfit: number;
    formatUsd: (value: number) => string;
    getProfitColor: (value: number) => string;
    getProfitPrefix: (value: number) => string;
    onPress: () => void;
}

export function CashSection({
    isDriftLoading,
    driftAvailableCollateral,
    driftUtilizedCollateral,
    driftUnrealizedProfit,
    formatUsd,
    getProfitColor,
    getProfitPrefix,
    onPress,
}: CashSectionProps) {
    // Show shimmer when truly loading
    if (isDriftLoading && driftAvailableCollateral === 0 && driftUtilizedCollateral === 0) {
        return <PerpsCashShimmer />;
    }

    const totalCollateral = driftAvailableCollateral + driftUtilizedCollateral;

    return (
        <TouchableOpacity
            style={styles.container}
            onPress={onPress}
            activeOpacity={0.7}
        >
            <Text style={styles.cashLabel}>More Details</Text>
            <View style={styles.rightSection}>
                <Text style={styles.amount}>{formatUsd(totalCollateral)}</Text>
                <Icons.arrowRIght width={12} height={12} color={COLORS.greyMid} />
            </View>
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 4,
    },
    cashLabel: {
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.weights.medium,
        color: COLORS.brandPrimary, // Blue color
    },
    rightSection: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    amount: {
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.weights.medium,
        color: COLORS.greyMid,
    },
}); 