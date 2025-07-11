import React, { useRef, useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Animated } from 'react-native';
import { useTranslation } from 'react-i18next';
import LottieView from 'lottie-react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

import { SwipeableTokenItem } from '../SwipeableTokenItem';
import { BalanceSection } from './BalanceSection';
import { PerpPositionCard } from './PerpPositionCard';
import { styles } from '../HomeScreen.styles';
import dogWakingAnimation from '@/assets/animation/dog-waking.json';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { BirdeyeToken } from '@/shared/state/portfolio/reducer';
import { usePerpsPositions } from '@/screens/perps/hooks/usePerpsPositions';
import { usePerpsData } from '@/screens/perps/hooks/usePerpsData';
import { HoldingsListShimmer, PerpsCashShimmer } from '@/shared/components';
import { CashSection } from './CashSection';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { useBalanceRefresh } from '@/shared/hooks/useBalanceRefresh';

interface VisibleToken extends BirdeyeToken {
  _stableKey: string;
}

interface HoldingsProps {
  activeTab: 'holdings' | 'perps';
  setActiveTab: (tab: 'holdings' | 'perps') => void;
  tokens: BirdeyeToken[];
  visibleTokens: VisibleToken[];
  onTokenPress: (token: any) => void;
  onManageTokens: () => void;
  isDriftLoading: boolean;
  hasDriftUserAccount: boolean;
  driftAvailableCollateral: number;
  driftUtilizedCollateral: number;
  driftUnrealizedProfit: number;
  onDriftDeposit: () => void;
  onTransferToSpot: () => void;
  onCashPress: () => void;
  formatUsd: (value: number) => string;
  getProfitColor: (value: number) => string;
  getProfitPrefix: (value: number) => string;
  onPricesUpdated?: (marketIndex: number, stopLoss: number | null, takeProfit: number | null) => void;
  onRefreshPositions?: (refreshFunction: () => void) => void;
  showToast: (message: string, isError?: boolean, showLoading?: boolean) => void;
  hideToast: () => void;
  // BalanceSection props
  spotBalance: number;
  perpBalance: number;
  balanceSectionLoading: boolean;
}

export const Holdings: React.FC<HoldingsProps> = ({
  activeTab,
  setActiveTab,
  tokens,
  visibleTokens,
  onTokenPress,
  onManageTokens,
  isDriftLoading,
  hasDriftUserAccount,
  driftAvailableCollateral,
  driftUtilizedCollateral,
  driftUnrealizedProfit,
  onDriftDeposit,
  onTransferToSpot,
  onCashPress,
  formatUsd,
  getProfitColor,
  getProfitPrefix,
  onPricesUpdated,
  onRefreshPositions,
  showToast,
  hideToast,
  // BalanceSection props
  spotBalance,
  perpBalance,
  balanceSectionLoading,
}) => {
  const { t } = useTranslation();
  const slideAnim = useRef(new Animated.Value(0)).current;
  const [containerWidth, setContainerWidth] = useState(0);
  const CONTAINER_PADDING = 6; // 3px padding on each side of tabContainer



  // Get balance refresh functions
  const { refreshPerpBalanceOnly } = useBalanceRefresh();

  // Get markets data for positions
  const { markets } = usePerpsData();

  // Use the centralized perps positions hook
  const { positions, isLoadingPositions, handleClosePosition, fetchUserPositions } = usePerpsPositions(
    markets,
    hasDriftUserAccount
  );

  // Pass the fetchUserPositions function to parent component
  useEffect(() => {
    if (onRefreshPositions) {
      console.log('📤 Holdings: Passing fetchUserPositions to parent:', typeof fetchUserPositions);
      onRefreshPositions(fetchUserPositions);
    } else {
      console.log('📤 Holdings: No onRefreshPositions callback provided');
    }
  }, [onRefreshPositions, fetchUserPositions]);

  // ✅ Enhanced refresh function that refreshes both positions and balances
  const handleRefreshPositionsAndBalance = async () => {
    if (!hasDriftUserAccount) return;
    
    console.log('🔄 Holdings: Force refreshing positions and perp balance');
    
    try {
      // Refresh both positions and perp balance in parallel with force refresh
      const promises = [
        fetchUserPositions(true), // Force refresh = true
        refreshPerpBalanceOnly()
      ];
      
      await Promise.allSettled(promises);
      console.log('✅ Holdings: Force refresh completed');
    } catch (error) {
      console.error('❌ Holdings: Error during force refresh:', error);
    }
  };

  useEffect(() => {
    if (containerWidth > 0) {
      // Calculate available width inside the container (excluding padding)
      const availableWidth = containerWidth - CONTAINER_PADDING;
      const tabWidth = availableWidth / 2;
      const targetValue = activeTab === 'holdings' ? 0 : tabWidth;

      Animated.spring(slideAnim, {
        toValue: targetValue,
        useNativeDriver: true,
        tension: 70,
        friction: 12,
      }).start();
    }
  }, [activeTab, containerWidth]);

  const animatedStyle = {
    transform: [{ translateX: slideAnim }],
    width: containerWidth > 0 ? (containerWidth - CONTAINER_PADDING) / 2 : 0,
  };

  return (
    <View style={styles.additionalTokensSection}>
      {/* Tab Navigation */}
      <View
        style={styles.tabContainer}
        onLayout={(event) => {
          const newWidth = event.nativeEvent.layout.width;
          if (containerWidth !== newWidth) {
            setContainerWidth(newWidth);
          }
        }}
      >
        <BlurView intensity={10} style={styles.buttonBlurView} />
        <Animated.View style={[styles.activeTab, animatedStyle]} />
        <TouchableOpacity
          style={styles.tab}
          onPress={() => setActiveTab('holdings')}
        >
          <Text style={[
            styles.tabText,
            activeTab === 'holdings' && styles.activeTabText
          ]}>
            Spot Wallet
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.tab}
          onPress={() => setActiveTab('perps')}
        >
          <Text style={[
            styles.tabText,
            activeTab === 'perps' && styles.activeTabText
          ]}>
            Open Positions
          </Text>
        </TouchableOpacity>
      </View>

      {/* Balance Section - Dynamic based on active tab */}
      <BalanceSection
        activeTab={activeTab}
        spotBalance={spotBalance}
        perpBalance={perpBalance}
        availableCollateral={driftAvailableCollateral}
        isLoading={balanceSectionLoading}
        onTransferToPerps={onDriftDeposit}
        onTransferToSpot={onTransferToSpot}
      />

      {/* Holdings Tab Content */}
      {activeTab === 'holdings' && (
        <>
          {/* Show shimmer when loading and no cached data */}
          {balanceSectionLoading && (!tokens || tokens.length === 0) ? (
            <HoldingsListShimmer />
          ) : tokens && tokens.length > 0 ? (
            <>
              <View style={styles.tokensContainer}>
                {visibleTokens.map((token, index) => (
                  <SwipeableTokenItem
                    key={token._stableKey || token.address || index}
                    token={token}
                    index={index}
                    isLast={index === visibleTokens.length - 1}
                    onTokenPress={onTokenPress}
                  />
                ))}
                {/* Show message when all tokens are hidden */}
                {visibleTokens.length === 0 && (
                  <View style={styles.hiddenTokensMessage}>
                    <Text style={styles.hiddenTokensText}>
                      {t('home.hiddenTokensMessage')}
                    </Text>
                  </View>
                )}
              </View>

              {/* Manage Tokens Button - Always show when tokens exist in portfolio */}
              <TouchableOpacity
                style={styles.manageTokensButton}
                onPress={onManageTokens}
              >
                <View style={styles.manageTokensIcon}>
                  <View style={styles.listIcon}>
                    <View style={styles.listLine} />
                    <View style={styles.listLine} />
                    <View style={styles.listLine} />
                  </View>
                </View>
                <Text style={styles.manageTokensText}>{t('home.manageTokens')}</Text>
              </TouchableOpacity>
            </>
          ) : (
            /* Empty Wallet State */
            <View style={styles.emptyWalletContainer}>
              {/* Subtle background glow effect */}
              <View style={styles.emptyWalletGlowContainer} />

              {/* Empty Wallet Dog Animation */}
              <View style={styles.emptyWalletImageContainer}>
                <LottieView
                  source={dogWakingAnimation}
                  autoPlay={true}
                  loop={true}
                  style={{ width: 120, height: 120 }}
                />
              </View>

              <Text style={styles.emptyWalletTitle}>{t('home.emptyWallet.title')}</Text>
              <Text style={styles.emptyWalletDescription}>
                {t('home.emptyWallet.description')}
              </Text>
            </View>
          )}
        </>
      )}

      {/* Perps Tab Content */}
      {activeTab === 'perps' && (
        <View style={styles.perpsContent}>
          {/* Cash Section */}
          <CashSection
            isDriftLoading={isDriftLoading}
            driftAvailableCollateral={driftAvailableCollateral}
            driftUtilizedCollateral={driftUtilizedCollateral}
            driftUnrealizedProfit={driftUnrealizedProfit}
            formatUsd={formatUsd}
            getProfitColor={getProfitColor}
            getProfitPrefix={getProfitPrefix}
            onPress={onCashPress}
          />

          {!hasDriftUserAccount && !isDriftLoading && (
            <View style={styles.noAccountContainer}>
              <Text style={styles.noAccountText}>
                No Drift account found. Create one to start trading perps.
              </Text>
              <TouchableOpacity
                style={styles.createAccountButton}
                onPress={onDriftDeposit}
              >
                <BlurView intensity={3} style={styles.buttonBlurView} />
                <View style={styles.buttonShineContainer}>
                  <LinearGradient
                    colors={['rgba(255, 255, 255, 0.4)', 'rgba(255, 255, 255, 0.2)', 'rgba(255, 255, 255, 0.05)', 'transparent']}
                    locations={[0, 0.3, 0.6, 1]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 0.7, y: 0.7 }}
                    style={styles.buttonShineGradient}
                  />
                </View>
                <Icons.AddFundsIcon width={20} height={20} color={COLORS.brandPrimary} />
                <Text style={styles.createAccountButtonText}>
                  Create Account
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Open Positions Section */}
          {hasDriftUserAccount && !isDriftLoading && (
            <View style={styles.positionsSection}>
              <View style={styles.cashHeader}>
                <Text style={styles.cashTitle}>Open Positions</Text>
                <TouchableOpacity
                  style={styles.refreshButton}
                  onPress={handleRefreshPositionsAndBalance}
                  disabled={isLoadingPositions}
                >
                  <Text style={[
                    styles.refreshButtonText,
                    { color: isLoadingPositions ? COLORS.greyMid : COLORS.brandPrimary }
                  ]}>
                    ↻
                  </Text>
                </TouchableOpacity>
              </View>

              {isLoadingPositions && (!positions || positions.length === 0) ? (
                <HoldingsListShimmer />
              ) : positions && positions.length > 0 ? (
                <View style={styles.tokensContainer}>
                  {positions.map((position: any, index: number) => (
                    <PerpPositionCard
                      key={`${position.marketIndex}-${position.direction}`}
                      position={position}
                      index={index}
                      isLast={index === positions.length - 1}
                      onClosePosition={handleClosePosition}
                      formatUsd={formatUsd}
                      getProfitColor={getProfitColor}
                      getProfitPrefix={getProfitPrefix}
                      onPricesUpdated={onPricesUpdated}
                      showToast={showToast}
                      hideToast={hideToast}
                      positions={positions}
                      fetchPositions={fetchUserPositions}
                      refreshPerpBalance={refreshPerpBalanceOnly}
                    />
                  ))}
                </View>
              ) : (
                <View style={styles.noPositionsContainer}>
                  <Text style={styles.noPositionsText}>
                    No open positions. Start trading to see your positions here.
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>
      )}
      
    </View>
  );
}; 