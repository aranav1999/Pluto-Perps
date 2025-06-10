import React, { useCallback, useState, useEffect, useRef } from 'react';
import { SafeAreaView, View, ImageBackground, Dimensions, Text, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl, Image, Animated, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { AppHeader } from '@/core/shared-ui';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { fetchAllPortfolioData, toggleTokenVisibility } from '@/shared/state/portfolio/reducer';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import AccountSettingsDrawer from '@/core/profile/components/AccountSettingsDrawer';
import TransferBalanceButton from '@/core/profile/components/transfer-balance-button/transferBalanceButton';
import QRCodeModal from '@/components/QRCodeModal';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { styles } from './HomeScreen.styles';
import { ManageTokensDrawer } from './ManageTokensDrawer';
import TokenDetailsSheet from '@/core/shared-ui/TrendingTokenDetails/TokenDetailsSheet';
import { useFundSolanaWallet } from '@privy-io/expo';

const PlutoImage2 = require('@/assets/images/pluto-bag.png');

// Helper function to format prices with appropriate decimal places
const formatPrice = (price: number): string => {
  if (price >= 1) {
    return price.toFixed(2);
  } else if (price >= 0.01) {
    return price.toFixed(4);
  } else if (price >= 0.0001) {
    return price.toFixed(6);
  } else {
    return price.toExponential(2);
  }
};

// Helper function to format token amounts
const formatTokenAmount = (amount: string | number, decimals?: number): string => {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (isNaN(num)) return '0';

  if (num >= 1000000) {
    return (num / 1000000).toFixed(2) + 'M';
  } else if (num >= 1000) {
    return (num / 1000).toFixed(2) + 'K';
  } else if (num >= 1) {
    return num.toFixed(2);
  } else {
    return num.toFixed(6);
  }
};

// Helper function to format USD values
const formatUsdValue = (value: number): string => {
  if (value >= 1000) {
    return value.toFixed(0);
  } else if (value >= 1) {
    return value.toFixed(2);
  } else {
    return value.toFixed(3);
  }
};

export default function HomeScreen() {
  const dispatch = useAppDispatch();
  const walletAddress = useAppSelector((state) => state.auth.address);
  const username = useAppSelector((state) => state.auth.username);

  // State for manage tokens drawer
  const [isManageTokensVisible, setIsManageTokensVisible] = useState(false);

  // State for Send and Receive modals
  const [isSendModalVisible, setIsSendModalVisible] = useState(false);
  const [isReceiveModalVisible, setIsReceiveModalVisible] = useState(false);

  // State for token details sheet
  const [selectedToken, setSelectedToken] = useState<any>(null);
  const [isTokenDetailsVisible, setIsTokenDetailsVisible] = useState(false);

  // State for settings drawer
  const [isSettingsDrawerVisible, setIsSettingsDrawerVisible] = useState(false);

  // Use the auth hook to get the logout function
  const { logout } = useAuth();

  // Privy Solana funding hook
  const { fundWallet } = useFundSolanaWallet();

  // Animation value for 3D transform effect
  const screenAnimation = useRef(new Animated.Value(0)).current;

  // Animate screen when drawer opens/closes
  useEffect(() => {
    const shouldAnimate = isManageTokensVisible || isTokenDetailsVisible || isSendModalVisible || isReceiveModalVisible;
    Animated.spring(screenAnimation, {
      toValue: shouldAnimate ? 1 : 0,
      useNativeDriver: true,
      tension: 50,
      friction: 8,
    }).start();
  }, [isManageTokensVisible, isTokenDetailsVisible, isSendModalVisible, isReceiveModalVisible, screenAnimation]);

  // Transform styles for 3D effect
  const screenTransformStyle = {
    transform: [
      {
        scale: screenAnimation.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 0.95],
        }),
      },
      {
        translateY: screenAnimation.interpolate({
          inputRange: [0, 1],
          outputRange: [0, -20],
        }),
      },
    ],
    borderRadius: screenAnimation.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 16],
    }),
  };

  // Get portfolio data from Redux state
  const portfolioState = useAppSelector((state) => state.portfolio);
  const {
    heliusData,
    birdeyeData,
    hiddenTokens,
    heliusLoading,
    birdeyeLoading,
    heliusError,
    birdeyeError,
    totalPortfolioValue,
    solBalance,
    solPrice,
    isInitialized
  } = portfolioState;

  // Get tokens from Helius data
  const tokens = heliusData.items?.filter((item: any) => item.assetType === 'token') || [];

  // Filter visible tokens based on hiddenTokens
  const visibleBirdeyeTokens = birdeyeData.tokens?.filter(
    (token: any) => token && typeof token === 'object' && !hiddenTokens.includes(token.address)
  ) || [];

  // Loading state - show loading if either API is loading and we don't have initialized data
  const loading = (heliusLoading || birdeyeLoading) && !isInitialized;

  // Error state - show error only if both APIs failed
  const error = heliusError && birdeyeError;

  // Calculate SOL value
  const solValue = solBalance * solPrice;

  // Use Birdeye total if available, otherwise fall back to computed value
  const displayTotalValue = birdeyeData.totalValueInUSD > 0 ? birdeyeData.totalValueInUSD : totalPortfolioValue;

  // Get the first token (usually SOL) for main balance display
  const mainToken = tokens.find((token: any) => token.symbol === 'SOL') || tokens[0];
  const mainTokenBalance = mainToken?.token_info ?
    parseFloat((parseInt(mainToken.token_info.balance) / Math.pow(10, mainToken.token_info.decimals)).toFixed(6)) : solBalance;
  const mainTokenValue = mainToken?.token_info?.price_info?.total_price || solValue;

  // Pull to refresh handler
  const onRefresh = useCallback(() => {
    if (walletAddress) {
      dispatch(fetchAllPortfolioData(walletAddress));
    }
  }, [dispatch, walletAddress]);

  // Auto-fetch portfolio data on component mount and wallet change
  useEffect(() => {
    if (walletAddress && !isInitialized) {
      console.log('🚀 Auto-fetching portfolio data for wallet:', walletAddress);
      dispatch(fetchAllPortfolioData(walletAddress));
    }
  }, [dispatch, walletAddress, isInitialized]);

  // Toggle token visibility using Redux
  const handleToggleToken = useCallback((tokenAddress: string) => {
    dispatch(toggleTokenVisibility(tokenAddress));
  }, [dispatch]);

  // Handle logout
  const handleLogout = () => {
    logout();
  };

  // Handle Send button press
  const handleSendPress = () => {
    setIsSendModalVisible(true);
  };

  // Handle Receive button press
  const handleReceivePress = () => {
    setIsReceiveModalVisible(true);
  };

  // Handle deposit - directly open Privy's funding UI
  const handleDeposit = useCallback(async () => {
    if (!walletAddress) {
      Alert.alert('Error', 'No wallet address available');
      return;
    }

    try {
      console.log('Opening Privy funding UI for wallet:', walletAddress);

      await fundWallet({
        address: walletAddress,
        amount: '0.1', // Default amount, user can change in Privy's UI
      });

      console.log('Funding flow completed');
    } catch (error: any) {
      console.error('Funding error:', error);
      // Don't show alert for user cancellation
      if (!error.message?.includes('cancelled') && !error.message?.includes('canceled')) {
        Alert.alert(
          'Funding Error',
          error.message || 'Failed to open funding flow. Please try again.',
        );
      }
    }
  }, [walletAddress, fundWallet]);

  // Handle token press - open token details sheet
  const handleTokenPress = useCallback((token: any) => {
    console.log('Token pressed:', token.symbol, token);

    // Special handling for SOL
    let tokenForDetails;
    if (token.symbol === 'SOL' || token.address === 'So11111111111111111111111111111111111111112') {
      tokenForDetails = {
        address: 'So11111111111111111111111111111111111111112',
        name: 'Solana',
        symbol: 'SOL',
        logoURI: token.logoURI || 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png',
        price: token.priceInUSD || solPrice || 0,
        priceChange24h: token.change24hPercent || 0
      };
    } else {
      // Convert token to the format expected by TokenDetailsSheet
      tokenForDetails = {
        address: token.address,
        name: token.name || token.symbol,
        symbol: token.symbol,
        logoURI: token.logoURI,
        price: token.priceInUSD || 0,
        priceChange24h: token.change24hPercent || 0
      };
    }

    console.log('Token for details:', tokenForDetails);
    setSelectedToken(tokenForDetails);
    setIsTokenDetailsVisible(true);
  }, [solPrice]);

  // Handle close token details
  const handleCloseTokenDetails = useCallback(() => {
    setIsTokenDetailsVisible(false);
    // Clear selected token after animation completes
    setTimeout(() => {
      setSelectedToken(null);
    }, 300);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.background }}>
      <Animated.View style={[{ flex: 1, overflow: 'hidden' }, screenTransformStyle]}>
        <SafeAreaView style={styles.container}>
          {/* Background Image with Fade Effect */}
          <View style={styles.backgroundContainer}>
            <ImageBackground
              source={PlutoImage2}
              style={styles.backgroundImage}
              imageStyle={styles.backgroundImageStyle}
            >
              <LinearGradient
                colors={[
                  'transparent',
                  'transparent',
                  'rgba(12, 16, 26, 0.1)',
                  'rgba(12, 16, 26, 0.25)',
                  'rgba(12, 16, 26, 0.45)',
                  'rgba(12, 16, 26, 0.65)',
                  'rgba(12, 16, 26, 0.8)',
                  'rgba(12, 16, 26, 0.92)',
                  COLORS.background,
                  COLORS.background
                ]}
                locations={[0, 0.2, 0.35, 0.5, 0.65, 0.75, 0.85, 0.93, 0.97, 1]}
                style={styles.gradientOverlay}
              />
            </ImageBackground>

            {/* Additional bottom fade for stronger effect */}
            <LinearGradient
              colors={[
                'transparent',
                'rgba(12, 16, 26, 0.3)',
                'rgba(12, 16, 26, 0.7)',
                'rgba(12, 16, 26, 0.9)',
                COLORS.background
              ]}
              locations={[0, 0.3, 0.6, 0.85, 1]}
              style={styles.bottomFade}
            />
          </View>

          <AppHeader
            title="Home"
            showBackButton={false}
            showDefaultRightIcons={false}
            rightComponent={
              <TouchableOpacity
                style={{ marginLeft: 16 }}
                onPress={() => setIsSettingsDrawerVisible(true)}
              >
                <Icons.Setting width={24} height={24} color={COLORS.white} />
              </TouchableOpacity>
            }
          />

          <ScrollView
            style={styles.content}
            contentContainerStyle={styles.scrollContainer}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={onRefresh}
                tintColor={COLORS.white}
                colors={[COLORS.brandPrimary]}
              />
            }
          >
            {/* Net Worth Section */}
            <View style={styles.netWorthSection}>
              <Text style={styles.netWorthLabel}>Net Worth</Text>
              {loading ? (
                <ActivityIndicator size="small" color={COLORS.white} style={{ marginVertical: 16 }} />
              ) : (
                <Text style={styles.netWorthValue}>
                  ${displayTotalValue.toFixed(2)}
                </Text>
              )}

              <TouchableOpacity
                style={styles.depositButton}
                onPress={handleDeposit}
                activeOpacity={0.8}
              >
                <Icons.SolanaDot width={16} height={16} color={COLORS.white} />
                <Text style={styles.depositButtonText}>Deposit</Text>
              </TouchableOpacity>

              {/* Send and Receive Buttons */}
              <View style={styles.actionButtonsRow}>
                <TouchableOpacity style={styles.actionButton} onPress={handleSendPress}>
                  <View style={styles.actionButtonIcon}>
                    <Icons.SendIdle width={20} height={20} color={COLORS.brandPrimary} />
                  </View>
                  <Text style={styles.actionButtonText}>Send</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.actionButton} onPress={handleReceivePress}>
                  <View style={styles.actionButtonIcon}>
                    <Icons.ReceiveIcon width={20} height={20} color={COLORS.greyMid} />
                  </View>
                  <Text style={styles.actionButtonText}>Receive</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Holdings Value Section */}
            <View style={styles.holdingsSection}>
              <View style={styles.holdingsHeader}>
                <Text style={styles.holdingsTitle}>Holdings Value</Text>
                <Text style={styles.tokensCount}>
                  {loading ? 'Loading...' : `${visibleBirdeyeTokens.length} Tokens`}
                </Text>
              </View>

              <View style={styles.holdingsValue}>
                {loading ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <>
                    <Text style={styles.holdingsAmount}>
                      ${displayTotalValue.toFixed(2)}
                    </Text>
                    <Text style={styles.holdingsChange}>-$0.01</Text>
                    <Text style={styles.holdingsPercentage}>-0.01%</Text>
                  </>
                )}
              </View>
            </View>

            {/* Additional Tokens from Birdeye */}
            {visibleBirdeyeTokens.length > 0 && (
              <View style={styles.additionalTokensSection}>
                <Text style={styles.additionalTokensTitle}>All Holdings</Text>

                {visibleBirdeyeTokens.map((token, index) => (
                  <TouchableOpacity
                    key={token.address || index}
                    style={styles.tokenItem}
                    onPress={() => handleTokenPress(token)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.tokenLeft}>
                      <View style={styles.tokenIconContainer}>
                        {token.logoURI ? (
                          <Image
                            source={{ uri: token.logoURI }}
                            style={styles.tokenIcon}
                            onError={() => console.log('Failed to load token image:', token.logoURI)}
                          />
                        ) : (
                          <View style={styles.tokenIconPlaceholder}>
                            <Text style={styles.tokenIconText}>
                              {(token.symbol && typeof token.symbol === 'string') ? token.symbol.charAt(0).toUpperCase() : '?'}
                            </Text>
                          </View>
                        )}
                      </View>

                      <View style={styles.tokenInfo}>
                        <View style={styles.tokenNameRow}>
                          <Text style={styles.tokenName}>
                            {token.name || token.symbol || 'Unknown Token'}
                          </Text>
                        </View>
                        <View style={styles.tokenPriceRow}>
                          <Text style={styles.tokenPrice}>
                            ${token.priceInUSD ? formatPrice(token.priceInUSD) : '0.0000'}
                          </Text>
                          {token.change24hPercent !== null && token.change24hPercent !== undefined && token.change24hPercent !== 0 && (
                            <Text style={[
                              styles.tokenChange,
                              token.change24hPercent >= 0 ? styles.tokenChangePositive : styles.tokenChangeNegative
                            ]}>
                              {token.change24hPercent >= 0 ? '+' : ''}{token.change24hPercent.toFixed(2)}%
                            </Text>
                          )}
                        </View>
                      </View>
                    </View>

                    <View style={styles.tokenRight}>
                      <Text style={styles.tokenValue}>
                        ${token.balanceInUSD ? formatUsdValue(token.balanceInUSD) : '0.000'}
                      </Text>
                      <Text style={styles.tokenAmount}>
                        {formatTokenAmount(token.balance)} {token.symbol || 'TOKEN'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Manage Tokens Button */}
            <TouchableOpacity
              style={styles.manageTokensButton}
              onPress={() => setIsManageTokensVisible(true)}
            >
              <View style={styles.manageTokensIcon}>
                <View style={styles.listIcon}>
                  <View style={styles.listLine} />
                  <View style={styles.listLine} />
                  <View style={styles.listLine} />
                </View>
              </View>
              <Text style={styles.manageTokensText}>Manage tokens</Text>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Animated.View>

      {/* Manage Tokens Drawer */}
      <ManageTokensDrawer
        visible={isManageTokensVisible}
        onClose={() => setIsManageTokensVisible(false)}
        tokens={birdeyeData.tokens || []}
        hiddenTokens={new Set(hiddenTokens)}
        onToggleToken={handleToggleToken}
      />

      {/* Token Details Sheet */}
      {selectedToken && (
        <TokenDetailsSheet
          visible={isTokenDetailsVisible}
          onClose={handleCloseTokenDetails}
          token={selectedToken}
        />
      )}

      {/* Settings Drawer */}
      <AccountSettingsDrawer
        isVisible={isSettingsDrawerVisible}
        onClose={() => setIsSettingsDrawerVisible(false)}
        onLogout={handleLogout}
      />

      {/* Send Modal */}
      <TransferBalanceButton
        showOnlyTransferButton={true}
        showCustomWalletInput={true}
        buttonLabel="Send"
        externalModalVisible={isSendModalVisible}
        externalSetModalVisible={setIsSendModalVisible}
      />

      {/* Receive Modal */}
      <QRCodeModal
        visible={isReceiveModalVisible}
        onClose={() => setIsReceiveModalVisible(false)}
        walletAddress={walletAddress || ''}
      />
    </View>
  );
}