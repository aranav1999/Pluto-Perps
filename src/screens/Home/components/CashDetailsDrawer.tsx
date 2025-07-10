import React, { useRef, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    TouchableWithoutFeedback,
    Animated,
    Modal,
    Dimensions,
} from 'react-native';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import { PerpsCashShimmer } from '@/shared/components';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const DRAG_THRESHOLD = 150; // Distance to drag before closing

interface CashDetailsDrawerProps {
    visible: boolean;
    onClose: () => void;
    isDriftLoading: boolean;
    driftAvailableCollateral: number;
    driftUtilizedCollateral: number;
    driftUnrealizedProfit: number;
    formatUsd: (value: number) => string;
    getProfitColor: (value: number) => string;
    getProfitPrefix: (value: number) => string;
}

export function CashDetailsDrawer({
    visible,
    onClose,
    isDriftLoading,
    driftAvailableCollateral,
    driftUtilizedCollateral,
    driftUnrealizedProfit,
    formatUsd,
    getProfitColor,
    getProfitPrefix,
}: CashDetailsDrawerProps) {
    // Animation refs matching SelectPortfolioTokenModal
    const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
    const backdropOpacity = useRef(new Animated.Value(0)).current;
    const dragY = useRef(new Animated.Value(0)).current;

    // Modal animations matching SelectPortfolioTokenModal
    useEffect(() => {
        if (visible) {
            // Reset animations to initial state
            translateY.setValue(SCREEN_HEIGHT);
            backdropOpacity.setValue(0);
            dragY.setValue(0);

            // Animate the bottom sheet sliding up with backdrop
            Animated.parallel([
                Animated.spring(translateY, {
                    toValue: 0,
                    tension: 80,
                    friction: 8,
                    useNativeDriver: true,
                }),
                Animated.timing(backdropOpacity, {
                    toValue: 1,
                    duration: 300,
                    useNativeDriver: true,
                }),
            ]).start();
        } else {
            // Animate the bottom sheet sliding down with backdrop
            Animated.parallel([
                Animated.spring(translateY, {
                    toValue: SCREEN_HEIGHT,
                    tension: 100,
                    friction: 10,
                    useNativeDriver: true,
                }),
                Animated.timing(backdropOpacity, {
                    toValue: 0,
                    duration: 250,
                    useNativeDriver: true,
                }),
            ]).start(() => {
                dragY.setValue(0);
            });
        }
    }, [visible, translateY, backdropOpacity, dragY]);

    // Gesture handling matching SelectPortfolioTokenModal
    const onGestureEvent = (event: any) => {
        const { translationY } = event.nativeEvent;
        // Only allow downward dragging (positive values)
        if (translationY > 0) {
            dragY.setValue(translationY);
        }
    };

    const onHandlerStateChange = (event: any) => {
        if (event.nativeEvent.oldState === State.ACTIVE) {
            const { translationY, velocityY } = event.nativeEvent;

            // If dragged down enough or has sufficient velocity, close the drawer
            if (translationY > DRAG_THRESHOLD || velocityY > 1000) {
                handleCloseDrawer();
            } else {
                // Snap back to original position
                Animated.spring(dragY, {
                    toValue: 0,
                    tension: 100,
                    friction: 8,
                    useNativeDriver: true,
                }).start();
            }
        }
    };

    const handleCloseDrawer = () => {
        // Animate the bottom sheet sliding down with backdrop
        Animated.parallel([
            Animated.spring(translateY, {
                toValue: SCREEN_HEIGHT,
                tension: 100,
                friction: 10,
                useNativeDriver: true,
            }),
            Animated.timing(backdropOpacity, {
                toValue: 0,
                duration: 250,
                useNativeDriver: true,
            }),
        ]).start((finished) => {
            if (finished) {
                dragY.setValue(0);
                onClose();
            }
        });
    };

    return (
        <Modal visible={visible} transparent animationType="none">
            {/* Backdrop */}
            <TouchableWithoutFeedback onPress={handleCloseDrawer}>
                <Animated.View
                    style={[
                        styles.backdrop,
                        { opacity: backdropOpacity }
                    ]}
                />
            </TouchableWithoutFeedback>

            {/* Bottom Sheet Container with PanGestureHandler */}
            <PanGestureHandler
                onGestureEvent={onGestureEvent}
                onHandlerStateChange={onHandlerStateChange}
            >
                <Animated.View
                    style={[
                        styles.drawer,
                        {
                            transform: [
                                { translateY },
                                { translateY: dragY },
                            ],
                        }
                    ]}
                >
                    {/* Drawer Handle */}
                    <View style={styles.drawerHandleContainer}>
                        <View style={styles.drawerHandle} />
                    </View>

                    {/* Header */}
                    <View style={styles.header}>
                        <Text style={styles.title}>Cash Details</Text>
                        <TouchableOpacity
                            style={styles.closeButton}
                            onPress={handleCloseDrawer}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        >
                            <Icons.CloseIcon size={20} color={COLORS.greyMid} />
                        </TouchableOpacity>
                    </View>

                    {/* Content */}
                    <View style={styles.content}>
                        {isDriftLoading && driftAvailableCollateral === 0 && driftUtilizedCollateral === 0 ? (
                            <View style={styles.loadingContainer}>
                                <PerpsCashShimmer />
                            </View>
                        ) : (
                            <>
                                {/* Main Stats Grid */}
                                <View style={styles.statsGrid}>
                                    {/* Available Collateral */}
                                    <View style={styles.statCard}>
                                        <View style={styles.statHeader}>
                                            <Text style={styles.statLabel}>Available</Text>
                                            <View style={styles.infoIconContainer}>
                                                <Icons.infoIcon width={14} height={14} color={COLORS.greyMid} />
                                            </View>
                                        </View>
                                        <Text style={styles.statValue}>
                                            {formatUsd(driftAvailableCollateral)}
                                        </Text>
                                        <Text style={styles.statDescription}>Ready to use</Text>
                                    </View>

                                    {/* Utilized Collateral */}
                                    <View style={styles.statCard}>
                                        <Text style={styles.statLabel}>Used</Text>
                                        <Text style={styles.statValue}>
                                            {formatUsd(driftUtilizedCollateral)}
                                        </Text>
                                        <Text style={styles.statDescription}>In positions</Text>
                                    </View>
                                </View>

                                {/* P&L Card */}
                                <View style={[
                                    styles.pnlCard,
                                    {
                                        borderColor: driftUnrealizedProfit >= 0
                                            ? 'rgba(52, 199, 89, 0.2)'
                                            : 'rgba(255, 59, 48, 0.2)',
                                        backgroundColor: driftUnrealizedProfit >= 0
                                            ? 'rgba(52, 199, 89, 0.05)'
                                            : 'rgba(255, 59, 48, 0.05)'
                                    }
                                ]}>
                                    <Text style={styles.pnlLabel}>Unrealized P&L</Text>
                                    <Text style={[
                                        styles.pnlValue,
                                        { color: getProfitColor(driftUnrealizedProfit) }
                                    ]}>
                                        {getProfitPrefix(driftUnrealizedProfit)}{formatUsd(Math.abs(driftUnrealizedProfit))}
                                    </Text>
                                    <Text style={styles.pnlDescription}>
                                        {driftUnrealizedProfit >= 0 ? 'Profit from positions' : 'Loss from positions'}
                                    </Text>
                                </View>

                                {/* Total Summary */}
                                <View style={styles.totalCard}>
                                    <View style={styles.totalHeader}>
                                        <Text style={styles.totalLabel}>Total Collateral</Text>
                                        <View style={styles.totalBadge}>
                                            <Text style={styles.totalBadgeText}>
                                                {formatUsd(driftAvailableCollateral + driftUtilizedCollateral)}
                                            </Text>
                                        </View>
                                    </View>
                                    <Text style={styles.totalDescription}>
                                        Total value backing your positions
                                    </Text>
                                </View>

                                {/* Info Section */}
                                <View style={styles.infoSection}>
                                    <View style={styles.infoCard}>
                                        <Icons.infoIcon width={16} height={16} color={COLORS.brandPrimary} />
                                        <Text style={styles.infoText}>
                                            Available collateral can be used for new positions or withdrawn.
                                            Used collateral is currently backing your open positions.
                                        </Text>
                                    </View>
                                </View>
                            </>
                        )}
                    </View>
                </Animated.View>
            </PanGestureHandler>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
    },
    drawer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: COLORS.lightBackground,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        maxHeight: SCREEN_HEIGHT * 0.75,
        shadowColor: COLORS.black,
        shadowOffset: {
            width: 0,
            height: -8,
        },
        shadowOpacity: 0.25,
        shadowRadius: 16,
        elevation: 16,
    },
    drawerHandleContainer: {
        alignItems: 'center',
        paddingTop: 12,
        paddingBottom: 8,
    },
    drawerHandle: {
        width: 40,
        height: 4,
        backgroundColor: COLORS.greyMid,
        borderRadius: 2,
        opacity: 0.6,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingBottom: 20,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    },
    title: {
        fontSize: TYPOGRAPHY.size.xl,
        fontWeight: TYPOGRAPHY.weights.bold,
        color: COLORS.white,
    },
    closeButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    content: {
        flex: 1,
        paddingHorizontal: 24,
        paddingTop: 24,
        paddingBottom: 32,
    },
    loadingContainer: {
        paddingVertical: 40,
    },
    statsGrid: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 16,
    },
    statCard: {
        flex: 1,
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.08)',
    },
    statHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 12,
    },
    statLabel: {
        fontSize: TYPOGRAPHY.size.sm,
        color: COLORS.greyMid,
        fontWeight: TYPOGRAPHY.weights.medium,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    infoIconContainer: {
        padding: 2,
    },
    statValue: {
        fontSize: TYPOGRAPHY.size.xl,
        color: COLORS.white,
        fontWeight: TYPOGRAPHY.weights.bold,
        marginBottom: 4,
    },
    statDescription: {
        fontSize: TYPOGRAPHY.size.xs,
        color: COLORS.greyMid,
        opacity: 0.8,
    },
    pnlCard: {
        backgroundColor: 'rgba(255, 255, 255, 0.02)',
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        marginBottom: 16,
        alignItems: 'center',
    },
    pnlLabel: {
        fontSize: TYPOGRAPHY.size.sm,
        color: COLORS.greyMid,
        fontWeight: TYPOGRAPHY.weights.medium,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 8,
    },
    pnlValue: {
        fontSize: 28,
        fontWeight: TYPOGRAPHY.weights.bold,
        marginBottom: 4,
    },
    pnlDescription: {
        fontSize: TYPOGRAPHY.size.xs,
        color: COLORS.greyMid,
        opacity: 0.8,
    },
    totalCard: {
        backgroundColor: 'rgba(58, 193, 225, 0.08)',
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: 'rgba(58, 193, 225, 0.2)',
        marginBottom: 24,
    },
    totalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    totalLabel: {
        fontSize: TYPOGRAPHY.size.md,
        color: COLORS.white,
        fontWeight: TYPOGRAPHY.weights.semiBold,
    },
    totalBadge: {
        backgroundColor: 'rgba(58, 193, 225, 0.2)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(58, 193, 225, 0.3)',
    },
    totalBadgeText: {
        fontSize: TYPOGRAPHY.size.sm,
        color: COLORS.brandPrimary,
        fontWeight: TYPOGRAPHY.weights.semiBold,
    },
    totalDescription: {
        fontSize: TYPOGRAPHY.size.sm,
        color: COLORS.greyMid,
        opacity: 0.9,
    },
    infoSection: {
        marginTop: 8,
    },
    infoCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: 'rgba(58, 193, 225, 0.05)',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: 'rgba(58, 193, 225, 0.15)',
        gap: 12,
    },
    infoText: {
        flex: 1,
        fontSize: TYPOGRAPHY.size.sm,
        color: COLORS.greyMid,
        lineHeight: 20,
        opacity: 0.9,
    },
}); 