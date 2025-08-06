import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    TextInput,
    Alert,
    ScrollView,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { Cluster, Connection, clusterApiUrl, PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js';
import {
    sendSOL,
    sendToken,
    COMMISSION_PERCENTAGE,
} from '@/shared/services/transactions';
import { useWallet } from '@/modules/wallet-providers/hooks/useWallet';
import {
    setSelectedFeeTier as setFeeTier,
    setTransactionMode as setMode
} from '@/shared/state/transaction/reducer';
import { CLUSTER, HELIUS_STAKED_URL } from '@env';
import { TransactionService } from '@/modules/wallet-providers/services/transaction/transactionService';
import { TokenInfo, fetchTokenBalance, DEFAULT_SOL_TOKEN } from '@/modules/data-module';
import SelectTokenModal from '@/modules/swap/components/SelectTokenModal';
import AppHeader from '@/core/shared-ui/AppHeader';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { ENDPOINTS } from '@/shared/config/constants';
import { RootStackParamList } from '@/shared/navigation/RootNavigator';

type SendFundsScreenRouteProp = RouteProp<RootStackParamList, 'SendFundsScreen'>;

interface SendFundsScreenProps { }

const SendFundsScreen: React.FC<SendFundsScreenProps> = () => {
    const navigation = useNavigation();
    const route = useRoute<SendFundsScreenRouteProp>();
    const { recipientAddress } = route.params || {};

    const dispatch = useAppDispatch();
    const [selectedMode, setSelectedMode] = useState<'jito' | 'priority' | null>('jito');
    const [selectedFeeTier, setSelectedFeeTier] = useState<
        'low' | 'medium' | 'high' | 'very-high'
    >('low');
    const [amountSol, setAmountSol] = useState('');
    const [transactionStatus, setTransactionStatus] = useState<string | null>(null);
    const [customWalletAddress, setCustomWalletAddress] = useState(recipientAddress || '');
    const [walletAddressError, setWalletAddressError] = useState('');
    const [fetchingBalance, setFetchingBalance] = useState(false);

    // Token-related state
    const [selectedToken, setSelectedToken] = useState<TokenInfo>(() => {
        console.log('[SendFundsScreen] Initializing with DEFAULT_SOL_TOKEN:', DEFAULT_SOL_TOKEN.symbol);
        return DEFAULT_SOL_TOKEN;
    });
    const [currentBalance, setCurrentBalance] = useState<number | null>(null);
    const [currentTokenPrice, setCurrentTokenPrice] = useState<number | null>(null);
    const [showSelectTokenModal, setShowSelectTokenModal] = useState(false);
    const [loadingTokenData, setLoadingTokenData] = useState(false);

    const currentProvider = useAppSelector(state => state.auth.provider);
    const transactionState = useAppSelector(state => state.transaction);

    const { wallet, address, isMWA } = useWallet();

    // Debug: Log current selected token whenever it changes
    useEffect(() => {
        console.log('[SendFundsScreen] Selected token changed to:', selectedToken?.symbol);
    }, [selectedToken]);

    useEffect(() => {
        setTransactionStatus(null);
        setWalletAddressError('');
        if (recipientAddress) {
            setCustomWalletAddress(recipientAddress);
        }
    }, [recipientAddress]);

    const validateSolanaAddress = (address: string): boolean => {
        try {
            if (!address || address.trim() === '') return false;
            new PublicKey(address);
            return true;
        } catch (error) {
            return false;
        }
    };

    const handleWalletAddressChange = (text: string) => {
        setCustomWalletAddress(text);
        setWalletAddressError('');
    };

    const handlePasteAddress = async () => {
        try {
            const clipboardText = await Clipboard.getStringAsync();
            if (clipboardText) {
                setCustomWalletAddress(clipboardText);
                setWalletAddressError('');
            }
        } catch (error) {
            console.error('Error pasting from clipboard:', error);
        }
    };

    // Handle token selection
    const handleTokenSelected = useCallback((token: TokenInfo) => {
        console.log('[SendFundsScreen] Token selected:', token.symbol);
        setSelectedToken(token);
        setShowSelectTokenModal(false);
        setAmountSol(''); // Reset amount when token changes
        setCurrentBalance(null); // Reset balance when token changes
    }, []);

    const handleSendTransaction = async () => {
        try {
            if (!validateSolanaAddress(customWalletAddress)) {
                setWalletAddressError('Please enter a valid Solana wallet address');
                return;
            }

            if (!customWalletAddress || !amountSol) {
                Alert.alert('Error', 'Please provide recipient address and amount.');
                return;
            }

            const parsedAmount = parseFloat(amountSol);
            if (isNaN(parsedAmount) || parsedAmount <= 0) {
                Alert.alert('Error', `Invalid ${selectedToken.symbol} amount.`);
                return;
            }

            if (!wallet) {
                Alert.alert('Error', 'Wallet not connected');
                return;
            }

            if (!selectedToken) {
                Alert.alert('Error', 'No token selected');
                return;
            }

            // Always use jito mode
            dispatch(setMode('jito'));

            const rpcUrl =
                HELIUS_STAKED_URL ||
                ENDPOINTS.helius ||
                clusterApiUrl(CLUSTER as Cluster);
            const connection = new Connection(rpcUrl, 'confirmed');

            setTransactionStatus('Preparing transaction...');

            const signature = await sendToken({
                wallet,
                recipientAddress: customWalletAddress,
                amount: parsedAmount,
                tokenInfo: selectedToken,
                connection,
                onStatusUpdate: status => {
                    if (!status.startsWith('Error:')) {
                        console.log(`[SendFundsScreen] ${status}`);
                        setTransactionStatus(status);
                    } else {
                        setTransactionStatus('Processing transaction...');
                    }
                },
            });

            console.log(`[SendFundsScreen] sendToken returned signature: ${signature}`);

            setTimeout(() => {
                navigation.goBack();
            }, 3000);
        } catch (err: any) {
            console.error('Error during transaction initiation:', err);
            setTransactionStatus('Transaction failed');
            TransactionService.showError(err);

            setTimeout(() => {
                setTransactionStatus(null);
            }, 2000);
        }
    };

    // Use refs to prevent re-rendering loops
    const fetchingRef = useRef(false);
    const lastFetchRef = useRef<{ wallet: string | null; token: TokenInfo | null }>({ wallet: null, token: null });

    const fetchMaxBalance = async () => {
        console.log('[SendFundsScreen] MAX clicked for token:', selectedToken?.symbol);

        if (!wallet || !selectedToken) {
            Alert.alert('Error', 'Wallet or token not available');
            return;
        }

        try {
            setFetchingBalance(true);

            // Get fresh balance
            const addr = (wallet as any).address || (wallet as any).publicKey;
            if (!addr) {
                Alert.alert('Error', 'No wallet address available');
                setFetchingBalance(false);
                return;
            }

            const publicKey = typeof addr === 'string' ? new PublicKey(addr) : addr;
            const freshBalance = await fetchTokenBalance(publicKey, selectedToken);

            console.log('[SendFundsScreen] MAX balance for', selectedToken.symbol, ':', freshBalance);

            if (!freshBalance || freshBalance <= 0) {
                Alert.alert('Insufficient Balance', `Your wallet does not have enough ${selectedToken.symbol} to transfer.`);
                setFetchingBalance(false);
                return;
            }

            // Update the current balance state with fresh data
            setCurrentBalance(freshBalance);

            // ✅ FIXED: Smart fee reservation - only for SOL since that's what pays transaction fees
            let maxTransferAmount = freshBalance;
            if (selectedToken.symbol === 'SOL' ||
                selectedToken.address === 'So11111111111111111111111111111111111111112') {
                maxTransferAmount = Math.max(0, freshBalance - 0.01); // Reserve 0.01 SOL for fees
            }
            // ✅ For non-SOL tokens, use 100% since transaction fees are paid in SOL

            if (maxTransferAmount <= 0) {
                Alert.alert('Insufficient Balance', `Your wallet does not have enough ${selectedToken.symbol} to transfer after fees.`);
                setFetchingBalance(false);
                return;
            }

            const formattedAmount = maxTransferAmount.toFixed(Math.min(9, maxTransferAmount.toString().split('.')[1]?.length || 9));
            setAmountSol(formattedAmount);

            setFetchingBalance(false);
        } catch (error) {
            console.error('[SendFundsScreen] Error setting max balance:', error);
            Alert.alert('Error', 'Failed to set max balance. Please try again.');
            setFetchingBalance(false);
        }
    };

    // Memoize wallet address to prevent unnecessary re-renders
    const walletAddress = useMemo(() => {
        if (!wallet) return null;
        const addr = (wallet as any).address || (wallet as any).publicKey;
        if (!addr) return null;
        return typeof addr === 'string' ? addr : addr.toString();
    }, [wallet]);

    // Fetch token balance when selected token or wallet address changes
    useEffect(() => {
        if (!selectedToken || !walletAddress || fetchingRef.current) {
            return;
        }

        // Prevent duplicate fetches for the same wallet/token combination
        const lastFetch = lastFetchRef.current;
        if (lastFetch.wallet === walletAddress &&
            lastFetch.token?.address === selectedToken.address) {
            return;
        }

        const fetchBalance = async () => {
            try {
                fetchingRef.current = true;
                setLoadingTokenData(true);

                const publicKey = typeof walletAddress === 'string'
                    ? new PublicKey(walletAddress)
                    : walletAddress;

                const balance = await fetchTokenBalance(publicKey, selectedToken);
                setCurrentBalance(balance);

                // For price, we can use the price from token info if available
                if (selectedToken.price !== undefined) {
                    setCurrentTokenPrice(selectedToken.price);
                }

                // Update last fetch reference
                lastFetchRef.current = { wallet: walletAddress, token: selectedToken };

            } catch (error) {
                console.error('[SendFundsScreen] Error fetching token balance:', error);
                setCurrentBalance(0);
            } finally {
                setLoadingTokenData(false);
                fetchingRef.current = false;
            }
        };

        fetchBalance();
    }, [selectedToken?.address, walletAddress]);

    const handleBackPress = () => {
        navigation.goBack();
    };

    return (
        <SafeAreaView style={styles.container}>
            <AppHeader
                title={`Send ${selectedToken.symbol}`}
                showBackButton={true}
                onBackPress={handleBackPress}
                showDefaultRightIcons={false}
                showQrScanner={false}
            />

            <KeyboardAvoidingView
                behavior={Platform.OS === "ios" ? "padding" : "height"}
                style={styles.keyboardAvoidingView}
                keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
            >
                <ScrollView
                    style={styles.scrollView}
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    bounces={false}
                >
                    {/* Token Selection Row */}
                    <TouchableOpacity
                        style={styles.tokenRow}
                        onPress={() => setShowSelectTokenModal(true)}
                    >
                        {selectedToken.logoURI ? (
                            <Image source={{ uri: selectedToken.logoURI }} style={styles.tokenIcon} />
                        ) : (
                            <View style={[styles.tokenIcon, { backgroundColor: COLORS.lighterBackground, justifyContent: 'center', alignItems: 'center' }]}>
                                <Text style={{ color: COLORS.white, fontWeight: 'bold', fontSize: 10 }}>
                                    {selectedToken.symbol?.charAt(0) || '?'}
                                </Text>
                            </View>
                        )}
                        <View style={styles.tokenInfo}>
                            <Text style={styles.tokenSymbol} numberOfLines={1} ellipsizeMode="tail">
                                {selectedToken.symbol}
                            </Text>
                            {currentBalance !== null && (
                                <Text style={styles.tokenBalance} numberOfLines={1} ellipsizeMode="tail">
                                    Balance: {currentBalance.toFixed(6)} {selectedToken.symbol}
                                </Text>
                            )}
                            {loadingTokenData && (
                                <Text style={styles.tokenBalance}>Loading balance...</Text>
                            )}
                        </View>
                        <View style={styles.changeTokenButton}>
                            <Text style={styles.changeTokenText}>Change</Text>
                        </View>
                    </TouchableOpacity>

                    {/* Recipient Wallet Address */}
                    <View style={styles.inputContainer}>
                        <Text style={styles.label}>Recipient Wallet Address</Text>
                        <View style={styles.walletInputContainer}>
                            <TextInput
                                style={[styles.walletInput, walletAddressError ? styles.inputError : null]}
                                value={customWalletAddress}
                                onChangeText={handleWalletAddressChange}
                                placeholder="Enter Solana wallet address"
                                placeholderTextColor={COLORS.greyMid}
                                multiline={false}
                                numberOfLines={1}
                            />
                            <TouchableOpacity style={styles.pasteButton} onPress={handlePasteAddress}>
                                <Text style={styles.pasteButtonText}>Paste</Text>
                            </TouchableOpacity>
                        </View>
                        {walletAddressError ? (
                            <Text style={styles.errorText}>{walletAddressError}</Text>
                        ) : null}
                    </View>

                    {/* Amount Input */}
                    <View style={styles.inputContainer}>
                        <View style={styles.amountLabelRow}>
                            <Text style={styles.label}>Amount ({selectedToken.symbol})</Text>
                            <TouchableOpacity
                                style={styles.maxButton}
                                onPress={fetchMaxBalance}
                                disabled={fetchingBalance}
                            >
                                {fetchingBalance ? (
                                    <ActivityIndicator size="small" color={COLORS.white} />
                                ) : (
                                    <Text style={styles.maxButtonText}>MAX</Text>
                                )}
                            </TouchableOpacity>
                        </View>

                        {selectedToken.symbol === 'SOL' && (
                            <View style={styles.presetButtonsRow}>
                                <TouchableOpacity
                                    style={styles.presetButton}
                                    onPress={() => setAmountSol('1')}>
                                    <Text style={styles.presetButtonText}>
                                        1 SOL
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.presetButton}
                                    onPress={() => setAmountSol('5')}>
                                    <Text style={styles.presetButtonText}>
                                        5 SOL
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.presetButton}
                                    onPress={() => setAmountSol('10')}>
                                    <Text style={styles.presetButtonText}>
                                        10 SOL
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        )}

                        <View style={styles.amountControlContainer}>
                            <TouchableOpacity
                                style={styles.controlButton}
                                onPress={() => {
                                    const currentVal = parseFloat(amountSol) || 0;
                                    if (currentVal > 0) {
                                        setAmountSol((currentVal - 1).toString());
                                    }
                                }}>
                                <Text style={styles.controlButtonText}>−</Text>
                            </TouchableOpacity>

                            <TextInput
                                style={styles.amountInput}
                                value={amountSol}
                                onChangeText={setAmountSol}
                                keyboardType="numeric"
                                placeholder="0"
                                placeholderTextColor={COLORS.textHint}
                                textAlign="center"
                            />

                            <TouchableOpacity
                                style={styles.controlButton}
                                onPress={() => {
                                    const currentVal = parseFloat(amountSol) || 0;
                                    setAmountSol((currentVal + 1).toString());
                                }}>
                                <Text style={styles.controlButtonText}>+</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {transactionStatus && (
                        <View style={styles.statusContainer}>
                            <Text style={styles.statusText}>
                                {transactionStatus}
                            </Text>
                        </View>
                    )}

                    {/* Send Button */}
                    <View style={styles.buttonContainer}>
                        <TouchableOpacity
                            style={[
                                styles.sendButton,
                                !!transactionStatus && { opacity: 0.5 },
                            ]}
                            onPress={handleSendTransaction}
                            disabled={!!transactionStatus}>
                            <Text style={styles.sendButtonText}>Send {selectedToken.symbol}</Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>

            {/* Token Selection Modal */}
            <SelectTokenModal
                visible={showSelectTokenModal}
                onClose={() => setShowSelectTokenModal(false)}
                onTokenSelected={handleTokenSelected}
            />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    keyboardAvoidingView: {
        flex: 1,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        padding: 20,
        paddingTop: 40,
        paddingBottom: 40,
    },
    inputContainer: {
        marginBottom: 16,
    },
    label: {
        fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.medium),
        marginBottom: 8,
        fontSize: TYPOGRAPHY.size.sm,
        color: COLORS.white,
    },
    walletInputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
        borderRadius: 12,
        backgroundColor: COLORS.lighterBackground,
        overflow: 'hidden',
    },
    walletInput: {
        flex: 1,
        paddingVertical: 12,
        paddingHorizontal: 16,
        fontSize: TYPOGRAPHY.size.sm,
        backgroundColor: 'transparent',
        color: COLORS.white,
        minHeight: 48,
    },
    pasteButton: {
        backgroundColor: COLORS.brandBlue,
        paddingVertical: 8,
        paddingHorizontal: 16,
        marginRight: 4,
        marginVertical: 4,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    pasteButtonText: {
        color: COLORS.background,
        fontSize: TYPOGRAPHY.size.xs,
        fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
    },
    inputError: {
        borderColor: COLORS.errorRed,
    },
    errorText: {
        color: COLORS.errorRed,
        fontSize: TYPOGRAPHY.size.xs,
        marginTop: 4,
    },
    tokenRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.lightBackground,
        padding: 16,
        borderRadius: 12,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    tokenIcon: {
        width: 32,
        height: 32,
        borderRadius: 16,
        marginRight: 12,
    },
    tokenInfo: {
        flex: 1,
    },
    tokenSymbol: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
        marginBottom: 2,
    },
    tokenBalance: {
        color: COLORS.greyMid,
        fontSize: TYPOGRAPHY.size.xs,
    },
    changeTokenButton: {
        backgroundColor: COLORS.brandBlue,
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 12,
    },
    changeTokenText: {
        color: COLORS.background,
        fontSize: TYPOGRAPHY.size.xs,
        fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
    },
    amountLabelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    maxButton: {
        backgroundColor: COLORS.lightBackground,
        paddingVertical: 4,
        paddingHorizontal: 10,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: 28,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    maxButtonText: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.xs,
        fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
    },
    presetButtonsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 16,
        gap: 8,
    },
    presetButton: {
        flex: 1,
        backgroundColor: COLORS.lightBackground,
        paddingVertical: 12,
        paddingHorizontal: 10,
        borderRadius: 12,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    presetButtonText: {
        color: COLORS.white,
        fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
        fontSize: TYPOGRAPHY.size.sm,
    },
    amountControlContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        height: 56,
        borderRadius: 16,
        backgroundColor: COLORS.lightBackground,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    controlButton: {
        width: 56,
        height: 56,
        justifyContent: 'center',
        alignItems: 'center',
    },
    controlButtonText: {
        fontSize: 24,
        color: COLORS.white,
        fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
    },
    amountInput: {
        flex: 1,
        color: COLORS.white,
        fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
        fontSize: 20,
        textAlign: 'center',
        height: '100%',
    },
    statusContainer: {
        backgroundColor: COLORS.darkerBackground,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 6,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    statusText: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.sm,
        textAlign: 'center',
    },
    buttonContainer: {
        marginTop: 16,
    },
    sendButton: {
        backgroundColor: COLORS.brandBlue,
        paddingVertical: 16,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 56,
    },
    sendButtonText: {
        color: COLORS.background,
        fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
        fontSize: TYPOGRAPHY.size.lg,
    },
});

export default SendFundsScreen; 