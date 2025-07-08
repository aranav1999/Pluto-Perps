import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import LottieView from 'lottie-react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

import { SwipeableTokenItem } from '../SwipeableTokenItem';
import { styles } from '../HomeScreen.styles';
import dogWakingAnimation from '@/assets/animation/dog-waking.json';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { BirdeyeToken } from '@/shared/state/portfolio/reducer';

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
  formatUsd: (value: number) => string;
  getProfitColor: (value: number) => string;
  getProfitPrefix: (value: number) => string;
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
  formatUsd,
  getProfitColor,
  getProfitPrefix,
}) => {
  const { t } = useTranslation();

  return (
    <View style={styles.additionalTokensSection}>
      {/* Tab Navigation */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[
            styles.tab,
            activeTab === 'holdings' && styles.activeTab
          ]}
          onPress={() => setActiveTab('holdings')}
        >
          <Text style={[
            styles.tabText,
            activeTab === 'holdings' && styles.activeTabText
          ]}>
            Holdings
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.tab,
            activeTab === 'perps' && styles.activeTab
          ]}
          onPress={() => setActiveTab('perps')}
        >
          <Text style={[
            styles.tabText,
            activeTab === 'perps' && styles.activeTabText
          ]}>
            ♾️ Perps
          </Text>
        </TouchableOpacity>
      </View>

      {/* Holdings Tab Content */}
      {activeTab === 'holdings' && (
        <>
          {tokens && tokens.length > 0 ? (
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
          <View style={styles.cashSection}>
            <View style={styles.cashHeader}>
              <Text style={styles.cashTitle}>Cash</Text>
              <View style={styles.actionButtons}>
                <TouchableOpacity
                  style={styles.actionButton}
                  onPress={onTransferToSpot}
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
                  <Icons.arrowRIght width={16} height={16} color={COLORS.brandPrimary} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.depositButton}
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
                  <Text style={styles.depositButtonText}>Deposit</Text>
                </TouchableOpacity>
              </View>
            </View>

            {isDriftLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color={COLORS.brandPrimary} />
                <Text style={styles.loadingText}>Loading balances...</Text>
              </View>
            ) : (
              <View style={styles.balanceContainer}>
                <View style={styles.balanceRow}>
                  <View style={styles.balanceItem}>
                    <Text style={styles.balanceLabel}>Available collateral</Text>
                    <View style={styles.infoIcon}>
                      <Icons.infoIcon width={16} height={16} color={COLORS.greyMid} />
                    </View>
                  </View>
                  <Text style={styles.balanceValue}>
                    {formatUsd(driftAvailableCollateral)}
                  </Text>
                </View>

                <View style={styles.balanceRow}>
                  <Text style={styles.balanceLabel}>Utilized collateral</Text>
                  <Text style={styles.balanceValue}>
                    {formatUsd(driftUtilizedCollateral)}
                  </Text>
                </View>

                <View style={styles.balanceRow}>
                  <Text style={styles.balanceLabel}>Unrealized profit</Text>
                  <Text style={[
                    styles.balanceValue,
                    { color: getProfitColor(driftUnrealizedProfit) }
                  ]}>
                    {getProfitPrefix(driftUnrealizedProfit)}{formatUsd(driftUnrealizedProfit)}
                  </Text>
                </View>
              </View>
            )}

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
          </View>
        </View>
      )}
    </View>
  );
}; 