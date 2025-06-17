import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Alert,
    Dimensions,
    Platform,
    Vibration,
    Modal,
} from 'react-native';
import { CameraView, Camera } from 'expo-camera';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import AppHeader from '@/core/shared-ui/AppHeader';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';

const { width, height } = Dimensions.get('window');

interface QrScannerScreenProps {
    onScanComplete?: (data: string) => void;
}

// Helper function to validate Solana address
const isValidSolanaAddress = (address: string): boolean => {
    try {
        // Solana addresses are base58 encoded and typically 32-44 characters
        if (address.length < 32 || address.length > 44) return false;

        // Check if it's a valid base58 string (rough check)
        const base58Regex = /^[1-9A-HJ-NP-Za-km-z]+$/;
        return base58Regex.test(address);
    } catch {
        return false;
    }
};

// Helper function to format address for display
const formatAddress = (address: string): string => {
    if (address.length <= 8) return address;
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
};

const QrScannerScreen: React.FC<QrScannerScreenProps> = ({ onScanComplete }) => {
    const { t } = useTranslation();
    const navigation = useNavigation();
    const [hasPermission, setHasPermission] = useState<boolean | null>(null);
    const [scanned, setScanned] = useState(false);
    const [showWalletModal, setShowWalletModal] = useState(false);
    const [scannedAddress, setScannedAddress] = useState('');

    useEffect(() => {
        const getCameraPermissions = async () => {
            const { status } = await Camera.requestCameraPermissionsAsync();
            setHasPermission(status === 'granted');
        };

        getCameraPermissions();
    }, []);

    const handleWalletAddressActions = (address: string) => {
        setScannedAddress(address);
        setShowWalletModal(true);
    };

    const handleSendFunds = () => {
        setShowWalletModal(false);
        // @ts-ignore
        navigation.navigate('SendFundsScreen', {
            recipientAddress: scannedAddress,
        });
    };

    const handleCopyAddress = async () => {
        try {
            await Clipboard.setString(scannedAddress);
            Alert.alert(t('qrScanner.copied'), t('qrScanner.contentCopied'));
        } catch (error) {
            console.log('Copy failed:', error);
            Alert.alert(t('qrScanner.copyFailed'), t('qrScanner.couldNotCopy'));
        }
        setShowWalletModal(false);
        setScanned(false);
    };

    const handleScanAgain = () => {
        setShowWalletModal(false);
        setScanned(false);
    };

    const handleBarCodeScanned = ({ type, data }: { type: string; data: string }) => {
        if (scanned) return;

        setScanned(true);

        // Haptic feedback
        if (Platform.OS === 'ios') {
            Vibration.vibrate();
        }

        // Check if custom handler is provided
        if (onScanComplete) {
            onScanComplete(data);
            return;
        }

        // Handle different types of QR codes
        const trimmedData = data.trim();

        // Check if it's a Solana wallet address
        if (isValidSolanaAddress(trimmedData)) {
            handleWalletAddressActions(trimmedData);
            return;
        }

        // Check if it's a Solana Pay URL or other wallet formats
        if (trimmedData.startsWith('solana:')) {
            try {
                const url = new URL(trimmedData);
                const recipient = url.searchParams.get('recipient');
                const amount = url.searchParams.get('amount');
                const label = url.searchParams.get('label');

                const labelText = label ? `${t('actionDetail.from')}: ${label}\n` : '';
                const amountText = amount ? `${t('common.amount')}: ${amount} SOL` : '';

                Alert.alert(
                    t('qrScanner.solanaPayRequest'),
                    t('qrScanner.solanaPayDetails', {
                        label: labelText,
                        recipient: formatAddress(recipient || ''),
                        amount: amountText
                    }),
                    [
                        {
                            text: t('qrScanner.payNow'),
                            onPress: () => {
                                navigation.goBack();
                                // @ts-ignore
                                navigation.navigate('SwapScreen', {
                                    recipientAddress: recipient,
                                    inputAmount: amount,
                                    shouldInitialize: true,
                                });
                            },
                        },
                        {
                            text: t('common.cancel'),
                            onPress: () => setScanned(false),
                            style: 'cancel',
                        },
                    ]
                );
                return;
            } catch (error) {
                console.log('Failed to parse Solana Pay URL:', error);
            }
        }

        // Check if it's a URL
        if (trimmedData.startsWith('http://') || trimmedData.startsWith('https://')) {
            Alert.alert(
                t('qrScanner.webLinkDetected'),
                t('qrScanner.openLink', { url: trimmedData }),
                [
                    {
                        text: t('qrScanner.open'),
                        onPress: () => {
                            navigation.goBack();
                            // @ts-ignore
                            navigation.navigate('WebViewScreen', {
                                uri: trimmedData,
                                title: 'QR Link',
                            });
                        },
                    },
                    {
                        text: t('qrScanner.copyLink'),
                        onPress: async () => {
                            try {
                                await Clipboard.setString(trimmedData);
                                Alert.alert(t('qrScanner.copied'), t('qrScanner.linkCopied'));
                            } catch (error) {
                                Alert.alert(t('qrScanner.copyFailed'), t('qrScanner.couldNotCopy'));
                            }
                            setScanned(false);
                        },
                    },
                    {
                        text: t('common.cancel'),
                        onPress: () => setScanned(false),
                        style: 'cancel',
                    },
                ]
            );
            return;
        }

        // Default behavior for other content
        const displayContent = trimmedData.substring(0, 100) + (trimmedData.length > 100 ? '...' : '');
        Alert.alert(
            t('qrScanner.qrCodeScanned'),
            t('qrScanner.content', { content: displayContent }),
            [
                {
                    text: t('common.copy'),
                    onPress: async () => {
                        try {
                            await Clipboard.setString(trimmedData);
                            Alert.alert(t('qrScanner.copied'), t('qrScanner.contentCopied'));
                        } catch (error) {
                            Alert.alert(t('qrScanner.copyFailed'), t('qrScanner.couldNotCopy'));
                        }
                        setScanned(false);
                    },
                },
                {
                    text: t('qrScanner.scanAgain'),
                    onPress: () => setScanned(false),
                },
                {
                    text: t('qrScanner.done'),
                    onPress: () => navigation.goBack(),
                },
            ]
        );
    };

    const handleBackPress = () => {
        navigation.goBack();
    };

    if (hasPermission === null) {
        return (
            <SafeAreaView style={styles.container}>
                <AppHeader
                    title={t('qrScanner.title')}
                    showBackButton={true}
                    onBackPress={handleBackPress}
                    showDefaultRightIcons={false}
                    showQrScanner={false}
                />
                <View style={styles.centerContainer}>
                    <Text style={styles.permissionText}>{t('qrScanner.requestingPermission')}</Text>
                </View>
            </SafeAreaView>
        );
    }

    if (hasPermission === false) {
        return (
            <SafeAreaView style={styles.container}>
                <AppHeader
                    title={t('qrScanner.title')}
                    showBackButton={true}
                    onBackPress={handleBackPress}
                    showDefaultRightIcons={false}
                    showQrScanner={false}
                />
                <View style={styles.centerContainer}>
                    <Text style={styles.permissionText}>{t('qrScanner.noAccess')}</Text>
                    <TouchableOpacity
                        style={styles.permissionButton}
                        onPress={() => Camera.requestCameraPermissionsAsync()}
                    >
                        <Text style={styles.permissionButtonText}>{t('qrScanner.requestPermission')}</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <View style={styles.container}>
            <CameraView
                style={StyleSheet.absoluteFillObject}
                facing="back"
                onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
                barcodeScannerSettings={{
                    barcodeTypes: ["qr", "pdf417"],
                }}
            />

            {/* Header overlay */}
            <AppHeader
                title={t('qrScanner.scanQrCode')}
                showBackButton={true}
                onBackPress={handleBackPress}
                showDefaultRightIcons={false}
                showQrScanner={false}
            />

            {/* Scanner overlay */}
            <View style={styles.overlay}>
                {/* Top overlay */}
                <LinearGradient
                    colors={['rgba(0,0,0,0.8)', 'rgba(0,0,0,0.4)', 'transparent']}
                    style={styles.topOverlay}
                />

                {/* Scanner frame */}
                <View style={styles.scannerContainer}>
                    <View style={styles.scannerFrame}>
                        {/* Corner frames */}
                        <View style={[styles.corner, styles.topLeft]} />
                        <View style={[styles.corner, styles.topRight]} />
                        <View style={[styles.corner, styles.bottomLeft]} />
                        <View style={[styles.corner, styles.bottomRight]} />

                        {/* Scanning line */}
                        <View style={styles.scanningLine} />
                    </View>

                    <Text style={styles.instructionText}>
                        {t('qrScanner.positionQrCode')}
                    </Text>
                    <Text style={styles.supportedText}>
                        {t('qrScanner.supportedTypes')}
                    </Text>
                </View>

                {/* Bottom overlay with controls */}
                <LinearGradient
                    colors={['transparent', 'rgba(0,0,0,0.4)', 'rgba(0,0,0,0.8)']}
                    style={styles.bottomOverlay}
                >
                    <View style={styles.controlsContainer}>
                        {scanned && (
                            <TouchableOpacity
                                style={styles.scanAgainButton}
                                onPress={() => setScanned(false)}
                            >
                                <Text style={styles.scanAgainText}>{t('qrScanner.scanAgain')}</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </LinearGradient>
            </View>

            {showWalletModal && (
                <Modal
                    animationType="slide"
                    transparent={true}
                    visible={showWalletModal}
                    onRequestClose={handleScanAgain}
                >
                    <TouchableOpacity
                        style={styles.modalContainer}
                        activeOpacity={1}
                        onPress={handleScanAgain}
                    >
                        <TouchableOpacity
                            style={styles.modalContent}
                            activeOpacity={1}
                            onPress={() => { }} // Prevent backdrop close when touching content
                        >
                            <Text style={styles.modalTitle}>{t('qrScanner.walletAddressDetected')}</Text>
                            <Text style={styles.modalMessage}>
                                {t('qrScanner.foundSolanaWallet', { address: formatAddress(scannedAddress) })}
                            </Text>
                            <View style={styles.modalButtons}>
                                <TouchableOpacity
                                    style={styles.modalButton}
                                    onPress={handleSendFunds}
                                >
                                    <Text style={styles.modalButtonText}>{t('qrScanner.sendFunds')}</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.modalButton}
                                    onPress={handleCopyAddress}
                                >
                                    <Text style={styles.modalButtonText}>{t('qrScanner.copyAddress')}</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.modalButton}
                                    onPress={handleScanAgain}
                                >
                                    <Text style={styles.modalButtonText}>{t('qrScanner.scanAgain')}</Text>
                                </TouchableOpacity>
                            </View>
                        </TouchableOpacity>
                    </TouchableOpacity>
                </Modal>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 20,
    },
    permissionText: {
        fontSize: 18,
        color: COLORS.white,
        textAlign: 'center',
        marginBottom: 20,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    permissionButton: {
        backgroundColor: COLORS.brandPrimary,
        paddingHorizontal: 30,
        paddingVertical: 15,
        borderRadius: 25,
    },
    permissionButtonText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: '600',
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'space-between',
    },
    topOverlay: {
        height: height * 0.3,
    },
    scannerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 50,
    },
    scannerFrame: {
        width: width * 0.7,
        height: width * 0.7,
        position: 'relative',
        borderRadius: 20,
    },
    corner: {
        position: 'absolute',
        width: 30,
        height: 30,
        borderColor: COLORS.brandPrimary,
        borderWidth: 3,
    },
    topLeft: {
        top: 0,
        left: 0,
        borderBottomWidth: 0,
        borderRightWidth: 0,
        borderTopLeftRadius: 20,
    },
    topRight: {
        top: 0,
        right: 0,
        borderBottomWidth: 0,
        borderLeftWidth: 0,
        borderTopRightRadius: 20,
    },
    bottomLeft: {
        bottom: 0,
        left: 0,
        borderTopWidth: 0,
        borderRightWidth: 0,
        borderBottomLeftRadius: 20,
    },
    bottomRight: {
        bottom: 0,
        right: 0,
        borderTopWidth: 0,
        borderLeftWidth: 0,
        borderBottomRightRadius: 20,
    },
    scanningLine: {
        position: 'absolute',
        top: '50%',
        left: 20,
        right: 20,
        height: 2,
        backgroundColor: COLORS.brandPrimary,
        opacity: 0.8,
        shadowColor: COLORS.brandPrimary,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.8,
        shadowRadius: 5,
    },
    instructionText: {
        color: COLORS.white,
        fontSize: 16,
        textAlign: 'center',
        marginTop: 30,
        fontFamily: TYPOGRAPHY.fontFamily,
        opacity: 0.9,
    },
    supportedText: {
        color: COLORS.white,
        fontSize: 12,
        textAlign: 'center',
        marginTop: 10,
        fontFamily: TYPOGRAPHY.fontFamily,
        opacity: 0.7,
    },
    bottomOverlay: {
        height: height * 0.3,
        justifyContent: 'flex-end',
    },
    controlsContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 50,
        paddingBottom: 50,
    },
    scanAgainButton: {
        backgroundColor: COLORS.brandPrimary,
        paddingHorizontal: 25,
        paddingVertical: 12,
        borderRadius: 25,
    },
    scanAgainText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: '600',
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    modalContainer: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
    },
    modalContent: {
        backgroundColor: COLORS.background,
        padding: 30,
        borderTopLeftRadius: 25,
        borderTopRightRadius: 25,
        alignItems: 'center',
        minHeight: 300,
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: -2,
        },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
        elevation: 5,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        marginBottom: 8,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    modalMessage: {
        fontSize: 14,
        color: COLORS.white,
        marginBottom: 30,
        fontFamily: TYPOGRAPHY.fontFamily,
        textAlign: 'center',
        opacity: 0.8,
    },
    modalButtons: {
        width: '100%',
        gap: 15,
    },
    modalButton: {
        backgroundColor: COLORS.brandPrimary,
        paddingVertical: 16,
        paddingHorizontal: 24,
        borderRadius: 12,
        alignItems: 'center',
        width: '100%',
    },
    modalButtonText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: '600',
        fontFamily: TYPOGRAPHY.fontFamily,
    },
});

export default QrScannerScreen; 