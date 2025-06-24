import React, { useRef, useEffect } from 'react';
import {
    View,
    Text,
    Modal,
    TouchableOpacity,
    StyleSheet,
    Animated,
    Dimensions,
    StatusBar,
    Share,
    Alert,
} from 'react-native';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import QRCode from 'react-native-qrcode-styled';
import * as Clipboard from 'expo-clipboard';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

interface QRCodeModalProps {
    visible: boolean;
    onClose: () => void;
    walletAddress: string;
}

function QRCodeModal({ visible, onClose, walletAddress }: QRCodeModalProps) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const translateY = useRef(new Animated.Value(screenHeight)).current;
    const backdropOpacity = useRef(new Animated.Value(0)).current;
    const qrScale = useRef(new Animated.Value(0.8)).current;

    // Copy button animation refs
    const copyIconOpacity = useRef(new Animated.Value(1)).current;
    const checkIconOpacity = useRef(new Animated.Value(0)).current;
    const checkIconScale = useRef(new Animated.Value(0)).current;
    const copyIconScale = useRef(new Animated.Value(1)).current;
    const buttonBackgroundOpacity = useRef(new Animated.Value(0)).current;
    const copyIconRotation = useRef(new Animated.Value(0)).current;
    const checkIconRotation = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (visible) {
            // Animate drawer up and backdrop in with smoother timing
            Animated.parallel([
                Animated.timing(translateY, {
                    toValue: 0,
                    duration: 350,
                    useNativeDriver: true,
                }),
                Animated.timing(backdropOpacity, {
                    toValue: 1,
                    duration: 250,
                    useNativeDriver: true,
                }),
            ]).start();

            // Delayed QR code scale animation with smoother spring
            setTimeout(() => {
                Animated.spring(qrScale, {
                    toValue: 1,
                    tension: 80,
                    friction: 10,
                    useNativeDriver: true,
                }).start();
            }, 150);
        } else {
            // Animate drawer down and backdrop out
            Animated.parallel([
                Animated.timing(translateY, {
                    toValue: screenHeight,
                    duration: 300,
                    useNativeDriver: true,
                }),
                Animated.timing(backdropOpacity, {
                    toValue: 0,
                    duration: 200,
                    useNativeDriver: true,
                }),
            ]).start();

            // Reset QR scale and copy animations
            qrScale.setValue(0.8);
            copyIconOpacity.setValue(1);
            checkIconOpacity.setValue(0);
            checkIconScale.setValue(0);
            copyIconScale.setValue(1);
            buttonBackgroundOpacity.setValue(0);
            copyIconRotation.setValue(0);
            checkIconRotation.setValue(0);
        }
    }, [visible, translateY, backdropOpacity, qrScale]);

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
            Animated.delay(400), // Reduced from 600ms to 400ms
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
                        duration: 150, // Reduced from 200ms
                        useNativeDriver: true,
                    }),
                    Animated.timing(checkIconRotation, {
                        toValue: 2,
                        duration: 150, // Reduced from 200ms
                        useNativeDriver: true,
                    }),
                    Animated.timing(buttonBackgroundOpacity, {
                        toValue: 0,
                        duration: 200, // Reduced from 250ms
                        useNativeDriver: true,
                    }),
                ]),
                // Copy icon reappearing (starts with small delay)
                Animated.sequence([
                    Animated.delay(50), // Small delay so copy icon starts appearing as check icon is disappearing
                    Animated.parallel([
                        Animated.spring(copyIconScale, {
                            toValue: 1,
                            tension: 200,
                            friction: 8,
                            useNativeDriver: true,
                        }),
                        Animated.timing(copyIconOpacity, {
                            toValue: 1,
                            duration: 200, // Reduced from 250ms
                            useNativeDriver: true,
                        }),
                        Animated.timing(copyIconRotation, {
                            toValue: 2,
                            duration: 200, // Reduced from 250ms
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

    const handleShare = async () => {
        try {
            await Share.share({
                message: t('qrCode.shareMessage', { address: walletAddress }),
                title: t('qrCode.shareTitle'),
            });
        } catch (error) {
            Alert.alert(t('common.error'), t('qrCode.shareError'));
        }
    };

    const handleCopyAddress = async () => {
        await Clipboard.setStringAsync(walletAddress);
        animateCopyButton();
    };

    const handleBackdropPress = () => {
        onClose();
    };

    const onGestureEvent = (event: any) => {
        const { translationY: gestureTranslationY } = event.nativeEvent;

        // Clamp the translation to only allow downward movement (positive values)
        const clampedTranslationY = Math.max(0, gestureTranslationY);

        // Set the clamped value to prevent the drawer from going above the bottom
        translateY.setValue(clampedTranslationY);
    };

    const onHandlerStateChange = (event: any) => {
        if (event.nativeEvent.oldState === State.ACTIVE) {
            const { translationY: gestureTranslationY, velocityY } = event.nativeEvent;

            // Only handle downward gestures since we're clamping upward movement
            // If gesture is minimal or upward, spring back to bottom position
            if (gestureTranslationY <= 0) {
                Animated.spring(translateY, {
                    toValue: 0,
                    tension: 80,
                    friction: 10,
                    useNativeDriver: true,
                }).start();
                return;
            }

            // For significant downward swipes, close the modal
            if (gestureTranslationY > 100 || velocityY > 500) {
                onClose();
            } else {
                // Spring back to anchored position at bottom (translateY: 0)
                Animated.spring(translateY, {
                    toValue: 0,
                    tension: 80,
                    friction: 10,
                    useNativeDriver: true,
                }).start();
            }
        }
    };

    if (!visible) return null;

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            statusBarTranslucent
            onRequestClose={onClose}
        >
            <StatusBar backgroundColor="rgba(0,0,0,0.6)" barStyle="light-content" />

            {/* Backdrop */}
            <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
                <TouchableOpacity
                    style={styles.backdropTouchable}
                    activeOpacity={1}
                    onPress={handleBackdropPress}
                />
            </Animated.View>

            {/* Bottom Drawer */}
            <PanGestureHandler
                onGestureEvent={onGestureEvent}
                onHandlerStateChange={onHandlerStateChange}
            >
                <Animated.View
                    style={[
                        styles.drawerContainer,
                        {
                            transform: [{ translateY }],
                            paddingBottom: Math.max(insets.bottom, 20),
                        },
                    ]}
                >
                    {/* Drag Handle */}
                    <View style={styles.dragHandle} />

                    {/* Header */}
                    <View style={styles.header}>
                        <Text style={styles.title}>{t('qrCode.title')}</Text>
                    </View>

                    {/* QR Code Section */}
                    <View style={styles.qrSection}>
                        <Animated.View style={[styles.qrContainer, { transform: [{ scale: qrScale }] }]}>
                            <View style={styles.qrWrapper}>
                                <QRCode
                                    data={walletAddress}
                                    style={{
                                        backgroundColor: COLORS.white,
                                        padding: 8,
                                    }}
                                    pieceSize={6}
                                    pieceBorderRadius={0}
                                    isPiecesGlued={true}
                                    color={COLORS.black}
                                />
                            </View>

                            {/* Glow effect */}
                            <View style={styles.qrGlow} />
                        </Animated.View>

                        <Text style={styles.qrDescription}>
                            {t('qrCode.description')}
                        </Text>
                    </View>

                    {/* Address Section */}
                    <View style={styles.addressSection}>
                        <Text style={styles.sectionLabel}>{t('qrCode.walletAddress')}</Text>
                        <View style={styles.addressContainer}>
                            <Text style={styles.addressText} numberOfLines={1} ellipsizeMode="middle">
                                {walletAddress}
                            </Text>
                        </View>
                    </View>

                    {/* Action Buttons */}
                    <View style={styles.actionsSection}>
                        <View style={styles.actionButtonsRow}>
                            <TouchableOpacity
                                style={styles.copyButton}
                                onPress={handleCopyAddress}
                                activeOpacity={0.8}
                            >
                                <View style={styles.buttonContent}>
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
                                            <Icons.copyIcon width={20} height={20} color={COLORS.white} />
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
                                    <Text style={styles.buttonText}>{t('common.copy')}</Text>
                                </View>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.shareButton}
                                onPress={handleShare}
                                activeOpacity={0.8}
                            >
                                <View style={styles.buttonContent}>
                                    <Icons.ShareIdle width={20} height={20} color={COLORS.white} />
                                    <Text style={styles.buttonText}>{t('common.share')}</Text>
                                </View>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Security Note */}
                    <View style={styles.securityNote}>
                        <View style={styles.securityIcon}>
                            <Icons.BlueCheck width={16} height={16} color={COLORS.brandPrimary} />
                        </View>
                        <Text style={styles.securityText}>
                            {t('qrCode.securityNote')}
                        </Text>
                    </View>
                </Animated.View>
            </PanGestureHandler>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
    },
    backdropTouchable: {
        flex: 1,
    },
    drawerContainer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: COLORS.lighterBackground,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 20,
        paddingTop: 16,
        borderWidth: 1,
        borderBottomWidth: 0,
        borderColor: COLORS.borderDarkColor,
        maxHeight: screenHeight * 0.85,
        shadowColor: COLORS.black,
        shadowOffset: {
            width: 0,
            height: -4,
        },
        shadowOpacity: 0.3,
        shadowRadius: 16,
        elevation: 20,
    },
    dragHandle: {
        width: 36,
        height: 5,
        backgroundColor: COLORS.borderDarkColor,
        borderRadius: 2.5,
        alignSelf: 'center',
        marginBottom: 16,
    },
    header: {
        marginBottom: 16,
    },
    title: {
        fontSize: TYPOGRAPHY.size.xl,
        fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
        color: COLORS.white,
        textAlign: 'center',
    },
    qrSection: {
        alignItems: 'center',
        marginBottom: 24,
    },
    qrContainer: {
        position: 'relative',
        marginBottom: 16,
    },
    qrWrapper: {
        backgroundColor: COLORS.white,
        overflow: 'hidden',
        width: 240,
        height: 240,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: COLORS.black,
        shadowOffset: {
            width: 0,
            height: 8,
        },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 12,
    },
    qrGlow: {
        position: 'absolute',
        top: -8,
        left: -8,
        right: -8,
        bottom: -8,
        backgroundColor: COLORS.brandPrimary,
        opacity: 0.08,
        zIndex: -1,
    },
    qrDescription: {
        fontSize: TYPOGRAPHY.size.sm,
        color: COLORS.greyMid,
        textAlign: 'center',
        lineHeight: 20,
        marginTop: 8,
    },
    addressSection: {
        marginBottom: 16,
    },
    sectionLabel: {
        fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.medium),
        marginBottom: 8,
        fontSize: TYPOGRAPHY.size.sm,
        color: COLORS.white,
    },
    addressContainer: {
        backgroundColor: COLORS.lightBackground,
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
        alignItems: 'center',
    },
    addressText: {
        fontSize: TYPOGRAPHY.size.sm,
        color: COLORS.white,
        fontFamily: 'monospace',
        lineHeight: 20,
        textAlign: 'center',
    },
    actionsSection: {
        marginBottom: 16,
    },
    actionButtonsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 12,
    },
    copyButton: {
        backgroundColor: COLORS.lightBackground,
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
        flex: 1,
        minHeight: 48,
    },
    shareButton: {
        backgroundColor: COLORS.lightBackground,
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
        flex: 1,
        minHeight: 48,
    },
    buttonContent: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    copyButtonContainer: {
        position: 'relative',
        width: 20,
        height: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    copyButtonBackground: {
        position: 'absolute',
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: 'rgba(34, 197, 94, 0.15)',
    },
    buttonText: {
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
        color: COLORS.white,
    },
    securityNote: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 10,
        paddingHorizontal: 12,
        backgroundColor: COLORS.darkerBackground,
        borderRadius: 6,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    securityIcon: {
        width: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: COLORS.brandPrimary + '20',
        justifyContent: 'center',
        alignItems: 'center',
    },
    securityText: {
        fontSize: TYPOGRAPHY.size.xs,
        color: COLORS.greyMid,
        textAlign: 'center',
    },
});

export default QRCodeModal; 