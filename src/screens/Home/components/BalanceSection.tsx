import React, { useRef, useEffect, useImperativeHandle, forwardRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Animated } from 'react-native';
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
    // NEW: Gesture support props
    isGestureActive?: boolean;
    gestureProgress?: number;
}

// NEW: Ref interface for direct gesture control
export interface BalanceSectionRef {
    updateGesture: (progress: number, activeTab: 'holdings' | 'perps') => void;
}

export const BalanceSection = forwardRef<BalanceSectionRef, BalanceSectionProps>(({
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
    // NEW: Gesture support props
    isGestureActive = false,
    gestureProgress = 0,
}, ref) => {
    // Cross-dissolve animation states - match main content values
    const holdingsOpacity = useRef(new Animated.Value(activeTab === 'holdings' ? 1 : 0)).current;
    const perpsOpacity = useRef(new Animated.Value(activeTab === 'perps' ? 1 : 0)).current;
    const holdingsSlide = useRef(new Animated.Value(activeTab === 'holdings' ? 0 : -20)).current; // Match main content
    const perpsSlide = useRef(new Animated.Value(activeTab === 'perps' ? 0 : 20)).current; // Match main content

    // NEW: Imperative handle for direct gesture control (maximum responsiveness)
    useImperativeHandle(ref, () => ({
        updateGesture: (progress: number, currentTab: 'holdings' | 'perps') => {
            // Direct setValue calls for maximum responsiveness - matches main content exactly
            if (currentTab === 'holdings') {
                // Transitioning from holdings to perps
                holdingsOpacity.setValue(1 - progress);
                perpsOpacity.setValue(progress);
                holdingsSlide.setValue(-progress * 15);
                perpsSlide.setValue(20 - (progress * 20));
            } else {
                // Transitioning from perps to holdings
                perpsOpacity.setValue(1 - progress);
                holdingsOpacity.setValue(progress);
                perpsSlide.setValue(progress * 15);
                holdingsSlide.setValue(-20 + (progress * 20));
            }
        },
    }), [holdingsOpacity, perpsOpacity, holdingsSlide, perpsSlide]);

    // Note: Real-time gesture interactions are now handled via ref.updateGesture() for maximum responsiveness

    // Animate between tabs with cross-dissolve (when not gesturing)
    useEffect(() => {
        if (!isGestureActive) {
            if (activeTab === 'holdings') {
                Animated.parallel([
                    Animated.spring(holdingsOpacity, {
                        toValue: 1,
                        useNativeDriver: true,
                        tension: 100,
                        friction: 8,
                    }),
                    Animated.spring(perpsOpacity, {
                        toValue: 0,
                        useNativeDriver: true,
                        tension: 100,
                        friction: 8,
                    }),
                    Animated.spring(holdingsSlide, {
                        toValue: 0,
                        useNativeDriver: true,
                        tension: 100,
                        friction: 8,
                    }),
                    Animated.spring(perpsSlide, {
                        toValue: 20, // Match main content
                        useNativeDriver: true,
                        tension: 100,
                        friction: 8,
                    }),
                ]).start();
            } else {
                Animated.parallel([
                    Animated.spring(holdingsOpacity, {
                        toValue: 0,
                        useNativeDriver: true,
                        tension: 100,
                        friction: 8,
                    }),
                    Animated.spring(perpsOpacity, {
                        toValue: 1,
                        useNativeDriver: true,
                        tension: 100,
                        friction: 8,
                    }),
                    Animated.spring(holdingsSlide, {
                        toValue: -20, // Match main content
                        useNativeDriver: true,
                        tension: 100,
                        friction: 8,
                    }),
                    Animated.spring(perpsSlide, {
                        toValue: 0,
                        useNativeDriver: true,
                        tension: 100,
                        friction: 8,
                    }),
                ]).start();
            }
        }
    }, [activeTab, holdingsOpacity, perpsOpacity, holdingsSlide, perpsSlide, isGestureActive]);

    // ✅ CRITICAL FIX: Show shimmer only for full loading state, individual shimmer handled per balance
    const showShimmer = false; // Disabled - individual shimmer components handle loading per balance

    // NEW: Smart button rendering function
    const renderPerpsButton = () => {
        // Service not ready - show grayed disabled "Transfer to Spot" button (no container)
        if (!driftServiceReady) {
            return (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Icons.arrowRIght 
                        width={12} 
                        height={12} 
                        color={COLORS.greyMid}
                        style={styles.rotatedArrow} 
                    />
                    <Text style={[styles.transferButtonText, { color: COLORS.greyMid }]}>Transfer to Spot</Text>
                </View>
            );
        }

        // Account exists - show transfer
        if (hasDriftUserAccount && onTransferToPerps) {
            return (
                <TouchableOpacity style={styles.transferButton} onPress={onTransferToPerps}>
                    <Text style={styles.transferButtonText}>Deposit to Perps</Text>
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
                            <Text style={styles.transferButtonText}>Create Perps Account</Text>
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
                
                {/* Cross-fade content container */}
                <View style={styles.contentContainer}>
                    {/* Invisible height reference - maintains original height */}
                    <View style={[styles.balanceContent, { opacity: 0 }]}>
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
                        {/* Invisible button placeholder */}
                        <View style={styles.transferButton}>
                            <Text style={styles.transferButtonText}>Reference Height</Text>
                        </View>
                    </View>

                    {/* Holdings Content - Animated */}
                    <Animated.View style={[
                        styles.animatedContent,
                        {
                            opacity: holdingsOpacity,
                            transform: [{ translateX: holdingsSlide }],
                            zIndex: activeTab === 'holdings' ? 10 : 1,
                        }
                    ]}>
                        <View style={styles.balanceContent}>
                            <View style={styles.balanceInfo}>
                                <Text style={styles.balanceLabel}>Spot Holdings</Text>
                                {isLoading ? (
                                    <Shimmer width={100} height={22} borderRadius={6} style={styles.balanceAmountShimmer} />
                                ) : (
                                    <Text style={styles.balanceAmount}>${spotBalance.toFixed(2)}</Text>
                                )}
                            </View>
                            
                            {/* Holdings Button */}
                            {!driftServiceReady ? (
                                <Shimmer width={120} height={16} borderRadius={12} />
                            ) : hasDriftUserAccount && onTransferToPerps ? (
                                <TouchableOpacity
                                    style={styles.transferButton}
                                    onPress={onTransferToPerps}
                                >
                                    <Icons.arrowRIght width={12} height={12} color="#3AC1E1" />
                                    <Text style={styles.transferButtonText}>Deposit to Perps</Text>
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
                                            <Text style={styles.transferButtonText}>Create Perps Account</Text>
                                        </>
                                    )}
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </Animated.View>

                    {/* Perps Content - Animated */}
                    <Animated.View style={[
                        styles.animatedContent,
                        {
                            opacity: perpsOpacity,
                            transform: [{ translateX: perpsSlide }],
                            zIndex: activeTab === 'perps' ? 10 : 1,
                        }
                    ]}>
                        <View style={styles.balanceContent}>
                            <View style={styles.balanceInfo}>
                                <Text style={styles.balanceLabel}>Perps Balance</Text>
                                {/* ✅ Show loading shimmer during refresh OR when service not ready */}
                                {isLoading || !driftServiceReady ? (
                                    <Shimmer width={100} height={22} borderRadius={6} style={styles.balanceAmountShimmer} />
                                ) : (
                                    <Text style={styles.balanceAmount}>${availableCollateral.toFixed(2)}</Text>
                                )}
                            </View>
                            
                            {/* Perps Button */}
                            {hasDriftUserAccount && onTransferToSpot ? (
                                (!driftServiceReady || availableCollateral <= 0) ? (
                                    // Disabled state - no container
                                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                        <Icons.arrowRIght 
                                            width={12} 
                                            height={12} 
                                            color={COLORS.greyMid}
                                            style={styles.rotatedArrow} 
                                        />
                                        <Text style={[
                                            styles.transferButtonText,
                                            { color: COLORS.greyMid }
                                        ]}>
                                            Transfer to Spot
                                        </Text>
                                    </View>
                                ) : (
                                    // Enabled state - with container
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
                                        <Text style={[
                                            styles.transferButtonText,
                                            { color: "#3AC1E1" }
                                        ]}>
                                            Transfer to Spot
                                        </Text>
                                    </TouchableOpacity>
                                )
                            ) : (
                                renderPerpsButton()
                            )}
                        </View>
                    </Animated.View>
                </View>
            </View>
        </View>
    );
});

BalanceSection.displayName = 'BalanceSection';

const styles = StyleSheet.create({
    container: {
        marginTop: 8,
        marginBottom: 8,
        paddingHorizontal: 0,
    },
    balanceCard: {
        backgroundColor: 'rgba(12, 16, 26, 0.3)',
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
    // NEW: Cross-fade content container with proper height
    contentContainer: {
        position: 'relative',
    },
    animatedContent: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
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
    balanceAmountShimmer: {
        marginVertical: 2,
    },
}); 