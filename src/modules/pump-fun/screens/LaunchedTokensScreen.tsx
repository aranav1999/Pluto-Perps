import React, { useEffect, useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
    Alert,
    Linking,
    Image,
    Platform,
    Clipboard,
    Animated,
    Easing,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useLaunchedTokens } from '@/shared/hooks/useLaunchedTokens';
import { AppHeader } from '@/core/shared-ui';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';
import ImageColors from 'react-native-image-colors';

export default function LaunchedTokensScreen() {
    const navigation = useNavigation();
    const [refreshing, setRefreshing] = useState(false);

    const {
        tokens,
        loading,
        error,
        saveError,
        fetchUserTokens,
        clearAllErrors,
    } = useLaunchedTokens();

    useEffect(() => {
        // Fetch tokens when component mounts - no dependencies to avoid infinite loop
        fetchUserTokens().catch(console.error);
    }, []); // Empty dependency array - only run once on mount

    const handleRefresh = async () => {
        setRefreshing(true);
        try {
            await fetchUserTokens();
        } catch (error) {
            console.error('Failed to refresh tokens:', error);
        }
        setRefreshing(false);
    };

    const handleBack = () => {
        navigation.goBack();
    };

    const formatAddress = (address: string) => {
        return `${address.slice(0, 6)}...${address.slice(-4)}`;
    };

    const formatPrice = (price?: number) => {
        if (!price || price === 0) return 'N/A';
        if (price < 0.000001) return price.toExponential(2);
        if (price < 0.001) return price.toFixed(8);
        if (price < 1) return price.toFixed(6);
        return `$${price.toFixed(4)}`;
    };

    const formatSupply = (supply: string) => {
        const num = parseInt(supply);
        if (num >= 1000000000) {
            return `${(num / 1000000000).toFixed(1)}B`;
        } else if (num >= 1000000) {
            return `${(num / 1000000).toFixed(1)}M`;
        } else if (num >= 1000) {
            return `${(num / 1000).toFixed(1)}K`;
        }
        return supply;
    };

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        const now = new Date();
        const diffTime = Math.abs(now.getTime() - date.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        if (diffDays === 1) return '1d ago';
        if (diffDays < 30) return `${diffDays}d ago`;
        if (diffDays < 365) return `${Math.floor(diffDays / 30)}mo ago`;
        return `${Math.floor(diffDays / 365)}y ago`;
    };

    const handleViewOnExplorer = (address: string) => {
        const url = `https://solscan.io/token/${address}`;
        Linking.openURL(url);
    };

    const handleClearErrors = () => {
        clearAllErrors();
    };

    // Token item component with sleek design and dynamic gradient
    const TokenItem = React.memo(({ item, index }: { item: any; index: number }) => {
        const [imageLoaded, setImageLoaded] = useState(false);
        const [imageError, setImageError] = useState(false);
        const [isLoading, setIsLoading] = useState(true);
        const [actualImageUri, setActualImageUri] = useState<string | null>(null);
        const [isCopying, setIsCopying] = useState(false);
        const [dominantColors, setDominantColors] = useState<[string, string, ...string[]]>([
            'rgba(255, 255, 255, 0.06)',
            'rgba(255, 255, 255, 0.03)',
            'rgba(255, 255, 255, 0.01)',
            'transparent'
        ]);

        // Animation values for copy/check transition
        const copyIconOpacity = React.useRef(new Animated.Value(1)).current;
        const checkIconOpacity = React.useRef(new Animated.Value(0)).current;
        const checkIconScale = React.useRef(new Animated.Value(0)).current;
        const copyIconScale = React.useRef(new Animated.Value(1)).current;
        const buttonBackgroundOpacity = React.useRef(new Animated.Value(0)).current;

        // Extract dominant colors from image
        const extractImageColors = async (imageUri: string) => {
            try {
                console.log(`[TokenItem] Extracting colors for ${item.symbol}:`, imageUri);

                const result = await ImageColors.getColors(imageUri, {
                    fallback: '#FFFFFF',
                    cache: true,
                    key: imageUri,
                });

                let primaryColor = '#FFFFFF';
                let secondaryColor = '#FFFFFF';

                if (Platform.OS === 'android') {
                    // Type assertion for Android result
                    const androidResult = result as any;
                    primaryColor = androidResult.dominant || '#FFFFFF';
                    secondaryColor = androidResult.vibrant || androidResult.dominant || '#FFFFFF';
                } else {
                    // Type assertion for iOS result  
                    const iosResult = result as any;
                    primaryColor = iosResult.primary || '#FFFFFF';
                    secondaryColor = iosResult.secondary || iosResult.primary || '#FFFFFF';
                }

                console.log(`[TokenItem] Colors for ${item.symbol}:`, { primaryColor, secondaryColor });

                // Create gradient colors with higher opacity for more prominent effect
                const gradientColors: [string, string, ...string[]] = [
                    `${primaryColor}40`, // 25% opacity at start (increased from 12.5%)
                    `${primaryColor}25`, // 14.5% opacity in middle (increased from 6.25%)
                    `${secondaryColor}15`, // 8.2% opacity (increased from 3.125%)
                    `${secondaryColor}08`, // 3.1% opacity for smooth fade
                    'transparent' // Fade to transparent
                ];

                setDominantColors(gradientColors);
            } catch (error) {
                console.warn(`[TokenItem] Failed to extract colors for ${item.symbol}:`, error);
                // Keep default gradient on error
            }
        };

        // Fetch metadata and extract image URL
        useEffect(() => {
            const fetchTokenImage = async () => {
                if (!item.metadataURI) {
                    setIsLoading(false);
                    return;
                }

                try {
                    setIsLoading(true);

                    // Convert IPFS URL to a more reliable gateway if needed
                    let metadataUrl = item.metadataURI;
                    if (metadataUrl.startsWith('https://ipfs.io/ipfs/')) {
                        // Keep using ipfs.io but ensure it's HTTPS
                        metadataUrl = metadataUrl.replace('http://', 'https://');
                    }

                    console.log(`[TokenItem] Fetching metadata for ${item.symbol}:`, metadataUrl);

                    const response = await fetch(metadataUrl, {
                        method: 'GET',
                        headers: {
                            'Accept': 'application/json',
                            'Cache-Control': 'no-cache',
                        },
                    });

                    if (!response.ok) {
                        throw new Error(`Failed to fetch metadata: ${response.status}`);
                    }

                    const metadata = await response.json();
                    console.log(`[TokenItem] Metadata for ${item.symbol}:`, metadata);

                    if (metadata.image) {
                        let imageUrl = metadata.image;

                        // Convert IPFS URLs to HTTPS if needed
                        if (imageUrl.startsWith('ipfs://')) {
                            imageUrl = imageUrl.replace('ipfs://', 'https://ipfs.io/ipfs/');
                        } else if (imageUrl.startsWith('http://')) {
                            imageUrl = imageUrl.replace('http://', 'https://');
                        }

                        console.log(`[TokenItem] Image URL for ${item.symbol}:`, imageUrl);
                        setActualImageUri(imageUrl);

                        // Extract colors after setting image URI
                        await extractImageColors(imageUrl);
                    } else {
                        console.warn(`[TokenItem] No image found in metadata for ${item.symbol}`);
                        setImageError(true);
                    }
                } catch (error) {
                    console.error(`[TokenItem] Failed to fetch metadata for ${item.symbol}:`, error);
                    setImageError(true);
                } finally {
                    setIsLoading(false);
                }
            };

            fetchTokenImage();
        }, [item.metadataURI, item.symbol]);

        const handleImageLoad = () => {
            setImageLoaded(true);
            console.log(`[TokenItem] Image loaded successfully for ${item.symbol}`);
        };

        const handleImageError = (error: any) => {
            console.warn(`[TokenItem] Failed to load image for ${item.symbol}:`, error?.nativeEvent?.error || 'Unknown error');
            setImageError(true);
        };

        const handleCopyAddress = async () => {
            if (isCopying) return; // Prevent multiple clicks

            try {
                await Clipboard.setString(item.address);
                setIsCopying(true);

                // Beautiful smooth transition animations
                Animated.sequence([
                    // Phase 1: Simultaneous copy out and check in
                    Animated.parallel([
                        // Copy icon exit
                        Animated.spring(copyIconScale, {
                            toValue: 0.6,
                            tension: 400,
                            friction: 10,
                            useNativeDriver: true,
                        }),
                        Animated.timing(copyIconOpacity, {
                            toValue: 0,
                            duration: 180,
                            easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
                            useNativeDriver: true,
                        }),
                        // Background glow
                        Animated.timing(buttonBackgroundOpacity, {
                            toValue: 1,
                            duration: 150,
                            easing: Easing.out(Easing.cubic),
                            useNativeDriver: true,
                        }),
                        // Check icon entrance - starts almost immediately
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
                                    easing: Easing.bezier(0.34, 1.56, 0.64, 1),
                                    useNativeDriver: true,
                                }),
                            ]),
                        ]),
                    ]),
                    // Phase 2: Hold success state
                    Animated.delay(1200),
                    // Phase 3: Beautiful transition back to copy icon
                    Animated.parallel([
                        Animated.spring(checkIconScale, {
                            toValue: 0,
                            tension: 200,
                            friction: 10,
                            useNativeDriver: true,
                        }),
                        Animated.timing(checkIconOpacity, {
                            toValue: 0,
                            duration: 250,
                            easing: Easing.bezier(0.55, 0.06, 0.68, 0.19),
                            useNativeDriver: true,
                        }),
                        Animated.timing(buttonBackgroundOpacity, {
                            toValue: 0,
                            duration: 300,
                            easing: Easing.in(Easing.cubic),
                            useNativeDriver: true,
                        }),
                    ]),
                    // Phase 4: Copy icon springs back in
                    Animated.parallel([
                        Animated.spring(copyIconScale, {
                            toValue: 1,
                            tension: 200,
                            friction: 8,
                            useNativeDriver: true,
                        }),
                        Animated.timing(copyIconOpacity, {
                            toValue: 1,
                            duration: 300,
                            easing: Easing.bezier(0.34, 1.56, 0.64, 1),
                            useNativeDriver: true,
                        }),
                    ]),
                ]).start(() => {
                    setIsCopying(false);
                });
            } catch (error) {
                console.error('Failed to copy address:', error);
                setIsCopying(false);
            }
        };

        return (
            <View style={styles.tokenCard}>
                {/* Dynamic Gradient Background */}
                <LinearGradient
                    colors={dominantColors}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.gradientBackground}
                />

                {/* Token Image */}
                <View style={styles.tokenImageContainer}>
                    {actualImageUri && !imageError ? (
                        <>
                            {(!imageLoaded || isLoading) && (
                                <View style={[styles.tokenImagePlaceholder, { position: 'absolute', zIndex: 1 }]}>
                                    <ActivityIndicator size="small" color={COLORS.greyMid} />
                                </View>
                            )}
                            <Image
                                source={{
                                    uri: actualImageUri,
                                    ...(Platform.OS === 'android' && {
                                        cache: 'force-cache',
                                        headers: {
                                            'User-Agent': 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36',
                                        },
                                    }),
                                }}
                                style={[
                                    styles.tokenImage,
                                    (!imageLoaded || isLoading) && { opacity: 0 }
                                ]}
                                onLoad={handleImageLoad}
                                onError={handleImageError}
                                resizeMode="cover"
                            />
                        </>
                    ) : (
                        <View style={styles.tokenImagePlaceholder}>
                            {isLoading ? (
                                <ActivityIndicator size="small" color={COLORS.greyMid} />
                            ) : (
                                <Text style={styles.tokenImageText}>
                                    {item.symbol?.[0]?.toUpperCase() || '?'}
                                </Text>
                            )}
                        </View>
                    )}
                </View>

                {/* Token Info */}
                <View style={styles.tokenInfo}>
                    <Text style={styles.tokenSymbol}>{item.symbol}</Text>
                    <Text style={styles.tokenName} numberOfLines={1}>{item.name}</Text>
                    <Text style={styles.tokenAddress}>{formatAddress(item.address)}</Text>
                </View>

                {/* Action Buttons */}
                <View style={styles.actionButtons}>
                    <TouchableOpacity
                        style={styles.actionButton}
                        onPress={handleCopyAddress}
                        activeOpacity={0.7}
                        disabled={isCopying}
                    >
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
                                    transform: [{ scale: copyIconScale }],
                                }}
                            >
                                <Icons.copyIcon width={16} height={16} color={COLORS.brandBlue} />
                            </Animated.View>
                            <Animated.View
                                style={{
                                    position: 'absolute',
                                    opacity: checkIconOpacity,
                                    transform: [{ scale: checkIconScale }],
                                }}
                            >
                                <Icons.CheckIcon width={16} height={16} color="#22C55E" />
                            </Animated.View>
                        </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.actionButton}
                        onPress={() => handleViewOnExplorer(item.address)}
                        activeOpacity={0.7}
                    >
                        <Icons.ExternalLinkIcon width={16} height={16} color={COLORS.brandBlue} />
                    </TouchableOpacity>
                </View>
            </View>
        );
    });

    TokenItem.displayName = 'TokenItem';

    const renderTokenItem = ({ item, index }: { item: any; index: number }) => {
        return <TokenItem item={item} index={index} />;
    };

    const renderEmptyState = () => (
        <View style={styles.emptyContainer}>
            <Icons.RocketIcon width={64} height={64} color={COLORS.greyMid} />
            <Text style={styles.emptyTitle}>No Tokens Launched Yet</Text>
            <Text style={styles.emptySubtitle}>
                Launch your first token via PumpFun to see it here
            </Text>
            <TouchableOpacity
                style={styles.launchButton}
                onPress={() => {
                    // @ts-ignore
                    navigation.navigate('Pumpfun');
                }}
            >
                <Icons.RocketIcon width={20} height={20} color={COLORS.white} />
                <Text style={styles.launchButtonText}>Launch Token</Text>
            </TouchableOpacity>
        </View>
    );

    const renderErrorState = () => (
        <View style={styles.errorContainer}>
            {/* <Icons.ExclamationIcon width={48} height={48} color="#EF4444" /> */}
            <Text style={styles.errorTitle}>Failed to Load Tokens</Text>
            <Text style={styles.errorMessage}>{error || saveError}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={handleRefresh}>
                <Text style={styles.retryButtonText}>Try Again</Text>
            </TouchableOpacity>
            {(error || saveError) && (
                <TouchableOpacity style={styles.clearErrorButton} onPress={handleClearErrors}>
                    <Text style={styles.clearErrorButtonText}>Clear Error</Text>
                </TouchableOpacity>
            )}
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            <AppHeader
                title="My Launched Tokens"
                showBackButton={true}
                onBackPress={handleBack}
                showDefaultRightIcons={false}
            />

            <View style={styles.content}>
                {loading && !refreshing ? (
                    <View style={styles.loadingContainer}>
                        <ActivityIndicator size="large" color={COLORS.brandBlue} />
                        <Text style={styles.loadingText}>Loading your tokens...</Text>
                    </View>
                ) : (error || saveError) ? (
                    renderErrorState()
                ) : (
                    <FlatList
                        data={tokens}
                        renderItem={renderTokenItem}
                        keyExtractor={(item) => item.address}
                        contentContainerStyle={[
                            styles.listContainer,
                            tokens.length === 0 && styles.emptyListContainer
                        ]}
                        ListEmptyComponent={renderEmptyState}
                        refreshControl={
                            <RefreshControl
                                refreshing={refreshing}
                                onRefresh={handleRefresh}
                                tintColor={COLORS.brandBlue}
                                colors={[COLORS.brandBlue]}
                            />
                        }
                        showsVerticalScrollIndicator={false}
                        removeClippedSubviews={Platform.OS === 'android'}
                        maxToRenderPerBatch={10}
                        updateCellsBatchingPeriod={50}
                        initialNumToRender={8}
                        windowSize={21}
                    />
                )}
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    content: {
        flex: 1,
        paddingHorizontal: 16,
        paddingTop: 60,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    loadingText: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.md,
        marginTop: 12,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    listContainer: {
        paddingBottom: 40,
    },
    emptyListContainer: {
        flex: 1,
        justifyContent: 'center',
    },
    // More compact and sleek token card design
    tokenCard: {
        flexDirection: 'row',
        alignItems: 'center',
        // backgroundColor: COLORS.cardBackground,
        borderRadius: 12,
        padding: 14,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 2,
        elevation: 1,
    },
    tokenImageContainer: {
        width: 48,
        height: 48,
        borderRadius: 24,
        marginRight: 12,
        overflow: 'hidden',
    },
    tokenImage: {
        width: 48,
        height: 48,
        borderRadius: 24,
    },
    tokenImagePlaceholder: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: COLORS.darkerBackground,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    tokenImageText: {
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.weights.bold,
        color: COLORS.greyMid,
    },
    tokenInfo: {
        flex: 1,
        marginRight: 12,
    },
    tokenSymbol: {
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.weights.bold,
        color: COLORS.white,
        marginBottom: 2,
    },
    tokenName: {
        fontSize: TYPOGRAPHY.size.sm,
        color: COLORS.greyLight,
        marginBottom: 2,
        fontWeight: TYPOGRAPHY.weights.medium,
    },
    tokenAddress: {
        fontSize: TYPOGRAPHY.size.xs,
        color: COLORS.greyMid,
        fontFamily: 'monospace',
    },
    actionButtons: {
        flexDirection: 'row',
        gap: 8,
    },
    actionButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: COLORS.brandBlue + '15',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: COLORS.brandBlue + '30',
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 32,
    },
    emptyTitle: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.xl,
        fontWeight: TYPOGRAPHY.weights.bold,
        fontFamily: TYPOGRAPHY.fontFamily,
        marginTop: 20,
        marginBottom: 8,
        textAlign: 'center',
    },
    emptySubtitle: {
        color: COLORS.greyMid,
        fontSize: TYPOGRAPHY.size.md,
        fontFamily: TYPOGRAPHY.fontFamily,
        textAlign: 'center',
        marginBottom: 32,
        lineHeight: 22,
    },
    launchButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.brandBlue,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 12,
        gap: 8,
        elevation: 2,
        shadowColor: COLORS.brandBlue,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
    },
    launchButtonText: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.weights.semiBold,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    errorContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 32,
    },
    errorTitle: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.bold,
        fontFamily: TYPOGRAPHY.fontFamily,
        marginTop: 16,
        marginBottom: 8,
        textAlign: 'center',
    },
    errorMessage: {
        color: COLORS.greyMid,
        fontSize: TYPOGRAPHY.size.md,
        fontFamily: TYPOGRAPHY.fontFamily,
        textAlign: 'center',
        marginBottom: 24,
        lineHeight: 20,
    },
    retryButton: {
        backgroundColor: COLORS.brandBlue,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 8,
        marginBottom: 12,
        elevation: 2,
        shadowColor: COLORS.brandBlue,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
    },
    retryButtonText: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.weights.semiBold,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    clearErrorButton: {
        paddingHorizontal: 16,
        paddingVertical: 8,
    },
    clearErrorButtonText: {
        color: COLORS.greyMid,
        fontSize: TYPOGRAPHY.size.sm,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    copyButtonContainer: {
        position: 'relative',
        width: 36,
        height: 36,
        justifyContent: 'center',
        alignItems: 'center',
    },
    copyButtonBackground: {
        position: 'absolute',
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(34, 197, 94, 0.15)',
    },
    gradientBackground: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        borderRadius: 12,
    },
}); 