import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { BlurView } from 'expo-blur';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import { BalanceSectionShimmer } from '@/shared/components';

interface BalanceSectionProps {
    activeTab: 'holdings' | 'perps';
    spotBalance: number;
    perpBalance: number;
    availableCollateral: number;
    isLoading?: boolean;
    onTransferToPerps?: () => void;
    onTransferToSpot?: () => void;
}

export function BalanceSection({
    activeTab,
    spotBalance,
    perpBalance,
    availableCollateral,
    isLoading = false,
    onTransferToPerps,
    onTransferToSpot
}: BalanceSectionProps) {
    // Show shimmer only when truly loading (no cached data available)
    const showShimmer = isLoading && spotBalance === 0 && availableCollateral === 0;

    if (showShimmer) {
        return <BalanceSectionShimmer />;
    }

    return (
        <View style={styles.container}>
            <View style={styles.balanceCard}>
                <BlurView intensity={10} style={styles.blurView} />
                <View style={styles.balanceContent}>
                    <View style={styles.balanceInfo}>
                        <Text style={styles.balanceLabel}>
                            {activeTab === 'holdings' ? 'Spot Holdings' : 'Available Balance'}
                        </Text>
                        <Text style={styles.balanceAmount}>
                            {activeTab === 'holdings'
                                ? `$${spotBalance.toFixed(2)}`
                                : `$${availableCollateral.toFixed(2)}`
                            }
                        </Text>
                    </View>

                    <TouchableOpacity
                        style={styles.transferButton}
                        onPress={activeTab === 'holdings' ? onTransferToPerps : onTransferToSpot}
                    >
                        <Icons.arrowRIght
                            width={12}
                            height={12}
                            color="#3AC1E1"
                            style={activeTab === 'perps' ? styles.rotatedArrow : undefined}
                        />
                        <Text style={styles.transferButtonText}>
                            {activeTab === 'holdings' ? 'Transfer to Perps' : 'Transfer to Spot'}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginTop: 8,
        marginBottom: 8,
        paddingHorizontal: 0,
    },
    balanceCard: {
        backgroundColor: 'rgba(255, 255, 255, 0.03)',
        borderRadius: 16,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.08)',
        overflow: 'hidden',
        shadowColor: 'rgba(0, 0, 0, 0.4)',
        shadowOffset: {width: 0, height: 8},
        shadowOpacity: 0.2,
        shadowRadius: 24,
        elevation: 12,
    },
    balanceContent: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    balanceInfo: {
        flex: 1,
    },
    balanceLabel: {
        color: 'rgba(255, 255, 255, 0.6)',
        fontSize: TYPOGRAPHY.size.xs,
        fontWeight: TYPOGRAPHY.weights.regular,
        marginBottom: 2,
        letterSpacing: 0.1,
    },
    balanceAmount: {
        color: COLORS.white,
        fontSize: 22,
        fontWeight: '600',
        lineHeight: 26,
    },
    transferButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'transparent',
        paddingHorizontal: 0,
        paddingVertical: 4,
    },
    transferButtonText: {
        color: '#3AC1E1',
        fontSize: TYPOGRAPHY.size.xs,
        fontWeight: TYPOGRAPHY.weights.semiBold,
        marginLeft: 5,
    },
    rotatedArrow: {
        transform: [{ rotate: '180deg' }],
    },
    blurView: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: 16,
    },
}); 