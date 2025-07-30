import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { BlurView } from 'expo-blur';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import { BalanceSectionShimmer, Shimmer } from '@/shared/components';

interface BalanceSectionProps {
    activeTab: 'holdings' | 'perps';
    spotBalance: number;
    perpBalance: number;
    availableCollateral: number;
    isLoading?: boolean;
    onTransferToPerps?: () => void;
    onTransferToSpot?: () => void;
    // NEW: Smart button props
    hasDriftUserAccount?: boolean;
    onCreateAccount?: () => void;
    isCreatingAccount?: boolean;
    accountCreationStep?: string;
    solBalance?: number;
    driftServiceReady?: boolean;
}

export function BalanceSection({
    activeTab,
    spotBalance,
    perpBalance,
    availableCollateral,
    isLoading = false,
    onTransferToPerps,
    onTransferToSpot,
    // NEW: Smart button props
    hasDriftUserAccount,
    onCreateAccount,
    isCreatingAccount,
    accountCreationStep,
    solBalance = 0,
    driftServiceReady,
}: BalanceSectionProps) {
    // Show shimmer when truly loading (no cached data available) OR when drift service is initializing for perps tab
    const showShimmer = (isLoading && spotBalance === 0 && availableCollateral === 0) || 
                       (activeTab === 'perps' && !driftServiceReady);

    // NEW: Smart button rendering function
    const renderPerpsButton = () => {
        // Service not ready
        if (!driftServiceReady) {
            return (
                <TouchableOpacity style={[styles.transferButton, styles.disabledButton]} disabled>
                    <ActivityIndicator size="small" color={COLORS.greyMid} />
                    <Text style={[styles.transferButtonText, { color: COLORS.greyMid }]}>Initializing...</Text>
                </TouchableOpacity>
            );
        }

        // Account exists - show transfer
        if (hasDriftUserAccount && onTransferToPerps) {
            return (
                <TouchableOpacity style={styles.transferButton} onPress={onTransferToPerps}>
                    <Text style={styles.transferButtonText}>Transfer to Perps</Text>
                </TouchableOpacity>
            );
        }

        // No account, insufficient SOL
        if (solBalance < 0.035) {
            return (
                <TouchableOpacity style={[styles.transferButton, styles.warningButton]} disabled>
                    <Text style={[styles.transferButtonText, styles.warningText]}>
                        Need 0.035 SOL for Account
                    </Text>
                </TouchableOpacity>
            );
        }

        // No account, sufficient SOL - show create account
        if (onCreateAccount) {
            return (
                <TouchableOpacity 
                    style={[styles.transferButton, isCreatingAccount && styles.loadingButton]} 
                    onPress={onCreateAccount}
                    disabled={isCreatingAccount}
                >
                    {isCreatingAccount ? (
                        <>
                            <ActivityIndicator size="small" color={COLORS.white} />
                            <Text style={styles.transferButtonText}>
                                {accountCreationStep || 'Creating Account...'}
                            </Text>
                        </>
                    ) : (
                        <>
                            <Text style={styles.transferButtonText}>Create Trading Account</Text>
                        </>
                    )}
                </TouchableOpacity>
            );
        }

        return null;
    };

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
                            {activeTab === 'holdings' ? 'Spot Holdings' : 'Perps Balance'}
                        </Text>
                        <Text style={styles.balanceAmount}>
                            {activeTab === 'holdings'
                                ? `$${spotBalance.toFixed(2)}`
                                : `$${availableCollateral.toFixed(2)}`
                            }
                        </Text>
                    </View>

                    {/* Smart button rendering based on tab and account status */}
                    {activeTab === 'holdings' ? (
                        // Smart holdings tab button - create account or transfer based on account status
                        !driftServiceReady ? (
                            <Shimmer width={120} height={20} borderRadius={10} />
                        ) : hasDriftUserAccount && onTransferToPerps ? (
                            <TouchableOpacity
                                style={styles.transferButton}
                                onPress={onTransferToPerps}
                            >
                                <Icons.arrowRIght width={12} height={12} color="#3AC1E1" />
                                <Text style={styles.transferButtonText}>Transfer to Perps</Text>
                            </TouchableOpacity>
                        ) : solBalance < 0.035 ? (
                            <TouchableOpacity style={[styles.transferButton, styles.warningButton]} disabled>
                                <Text style={[styles.transferButtonText, styles.warningText]}>
                                    Need 0.035 SOL for Account
                                </Text>
                            </TouchableOpacity>
                        ) : onCreateAccount ? (
                            <TouchableOpacity 
                                style={[styles.transferButton, isCreatingAccount && styles.loadingButton]} 
                                onPress={onCreateAccount}
                                disabled={isCreatingAccount}
                            >
                                {isCreatingAccount ? (
                                    <>
                                        <ActivityIndicator size="small" color={COLORS.white} />
                                        <Text style={styles.transferButtonText}>
                                            {accountCreationStep || 'Creating Account...'}
                                        </Text>
                                    </>
                                ) : (
                                    <>
                                        <Text style={styles.transferButtonText}>Create Trading Account</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        ) : null
                    ) : activeTab === 'perps' ? (
                        hasDriftUserAccount && onTransferToSpot ? (
                            <TouchableOpacity
                                style={styles.transferButton}
                                onPress={onTransferToSpot}
                            >
                                <Icons.arrowRIght 
                                    width={12} 
                                    height={12} 
                                    color="#3AC1E1" 
                                    style={styles.rotatedArrow} 
                                />
                                <Text style={styles.transferButtonText}>Transfer to Spot</Text>
                            </TouchableOpacity>
                        ) : (
                            renderPerpsButton()
                        )
                    ) : null}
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
    // NEW: Smart button styles
    disabledButton: {
        opacity: 0.6,
        backgroundColor: COLORS.greyDark,
    },
    warningButton: {
        backgroundColor: 'rgba(255, 59, 48, 0.1)', // Subtle red background
        borderWidth: 1,
        borderColor: 'rgba(255, 59, 48, 0.3)', // Subtle red border
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    warningText: {
        color: '#FF6B6B', // Softer red text
        fontWeight: TYPOGRAPHY.weights.medium,
    },
    loadingButton: {
        opacity: 0.8,
    },
}); 