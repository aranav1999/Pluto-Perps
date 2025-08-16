import React, { useRef, useEffect } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    Animated,
    Alert,
    Image,
} from 'react-native';
import Share from 'react-native-share';
import { BaseDrawer } from '@/shared/components/drawers';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useToast } from '@/shared/contexts/ToastContext';
import QRCode from 'react-native-qrcode-styled';
import * as Clipboard from 'expo-clipboard';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import meanPlutoLogo from '@/assets/images/mean_pluto.png';



interface QRCodeModalProps {
    visible: boolean;
    onClose: () => void;
    walletAddress: string;
}

function QRCodeModal({ visible, onClose, walletAddress }: QRCodeModalProps) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const { showToast } = useToast();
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
            // Delayed QR code scale animation with smoother spring
            setTimeout(() => {
                Animated.spring(qrScale, {
                    toValue: 1,
                    tension: 80,
                    friction: 10,
                    useNativeDriver: true,
                }).start();
            }, 200);
        } else {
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
    }, [visible, qrScale]);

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
            const shareOptions = {
                title: t('qrCode.shareTitle'),
                message: t('qrCode.shareMessage', { address: walletAddress }),
                theme: 'dark',
            };

            await Share.open(shareOptions);
        } catch (error) {
            console.log('Error sharing:', error);
            if (error && typeof error === 'object' && 'message' in error && error.message !== 'User did not share') {
                Alert.alert(t('common.error'), t('qrCode.shareError'));
            }
        }
    };

    const handleCopyAddress = async () => {
        await Clipboard.setStringAsync(walletAddress);
        animateCopyButton();
        showToast('Address copied to clipboard', false, true);
    };

    const handleBackdropPress = () => {
        onClose();
    };



    return (
        <BaseDrawer
            visible={visible}
            onClose={onClose}
            title={t('qrCode.title')}
            allowDragToClose={true}
            allowBackdropClose={true}
        >
            {/* QR Code Section */}
            <View style={styles.qrSection}>
                <Animated.View style={[styles.qrContainer, { transform: [{ scale: qrScale }] }]}>
                    <View style={styles.qrWrapper}>
                        <QRCode
                            data={walletAddress}
                            style={{ backgroundColor: 'transparent' }}
                            pieceSize={8}
                            pieceBorderRadius={4}
                            color={COLORS.white}
                            outerEyesOptions={{
                                borderRadius: 18,
                                color: COLORS.white,
                            }}
                            innerEyesOptions={{
                                borderRadius: 12,
                                color: COLORS.white,
                            }}
                        />
                        {/* Custom logo overlay */}
                        <View style={styles.logoOverlay}>
                            <Image source={meanPlutoLogo} style={styles.logoImage} resizeMode="contain" />
                        </View>
                    </View>
                </Animated.View>

                <Text style={styles.qrDescription}>
                    Scan this QR code to receive SOL{'\n'}and SPL tokens
                </Text>
            </View>

            {/* Address Section */}
            <View style={styles.addressSection}>
                <Text style={styles.sectionLabel}>Deposit address:</Text>
                <Text style={styles.addressText} numberOfLines={1} ellipsizeMode="middle">
                    {walletAddress}
                </Text>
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
                            <Text style={styles.buttonTextCopy}>{t('common.copy')}</Text>
                        </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.shareButton}
                        onPress={handleShare}
                        activeOpacity={0.8}
                    >
                        <View style={styles.buttonContent}>
                            <Icons.ShareIdle width={20} height={20} color={COLORS.neonGreen} />
                            <Text style={styles.buttonText}>{t('common.share')}</Text>
                        </View>
                    </TouchableOpacity>
                </View>
            </View>
        </BaseDrawer>
    );
}

const styles = StyleSheet.create({
    // Note: backdrop, drawerContainer, dragHandle, header, title styles removed - now handled by BaseDrawer
    qrSection: {
        alignItems: 'center',
        marginBottom: 24,
    },
    qrContainer: {
        position: 'relative',
        marginBottom: 16,
    },
    qrWrapper: {
        overflow: 'hidden',
        width: 320,
        height: 320,
        justifyContent: 'center',
        alignItems: 'center',
    },
    qrGlow: {
        position: 'absolute',
        top: -8,
        left: -8,
        width: 336,
        height: 336,
        borderRadius: 168,
        backgroundColor: 'rgba(30, 35, 43, 0.2)',
        zIndex: -1,
    },
    qrDescription: {
        fontSize: TYPOGRAPHY.size.sm,
        color: COLORS.textBrandPrimary,
        textAlign: 'center',
        lineHeight: 20,
        marginTop: 2,
    },
    addressSection: {
        marginBottom: 20,
        alignItems: 'center',
    },
    sectionLabel: {
        fontSize: TYPOGRAPHY.size.sm,
        color: COLORS.greyMid,
        marginBottom: 8,
        textAlign: 'center',
    },
    addressText: {
        fontSize: TYPOGRAPHY.size.md,
        color: COLORS.white,
        fontFamily: 'monospace',
        lineHeight: 20,
        textAlign: 'center',
        fontWeight: '600',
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
        backgroundColor: COLORS.neonGreenBg,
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
        color: COLORS.neonGreen,
    },
    buttonTextCopy: {
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
        color: COLORS.white,
    },
    logoOverlay: {
        position: 'absolute',
        top: '50%',
        left: '50%',
        width: 72,
        height: 72,
        marginTop: -36,
        marginLeft: -36,
        backgroundColor: COLORS.drawerBg,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
    },
    logoImage: {
        width: 48,
        height: 48,
    },
});

export default QRCodeModal; 