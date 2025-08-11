import React, { useEffect, useMemo, useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Image,
  ActivityIndicator,
  ScrollView,
  Linking,
  Dimensions,
  ImageStyle,
  StyleProp,
  Animated,
  PanResponder,
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useAppSelector, useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { styles } from './TokenDetailsDrawer.styles';
import { Timeframe, useCoingecko } from '@/modules/data-module/hooks/useCoingecko';
import { getRiskScoreColor, getRiskLevelColor, RiskLevel } from '@/shared/services/rugCheckService';
import LineGraph from '@/core/shared-ui/TradeCard/LineGraph';
import COLORS from '@/assets/colors';

// Redux imports
import {
  fetchAllTokenDetails,
  closeTokenDetails,
  fetchBirdeyePriceHistory,
} from '@/shared/state/tokenDetails/reducer';
import {
  selectIsDrawerVisible,
  selectSelectedTokenMint,
  selectCurrentTokenData,
  selectCurrentBirdeyeData,
  selectCurrentJupiterData,
  selectCurrentHeliusData,
  selectCurrentRiskReport,
  selectCurrentTokenInfo,
  selectShouldShowLoading,
  selectCurrentTokenError,
  selectLineGraphData,
  selectIsPriceHistoryLoading,
  selectShouldFetchPriceHistory,
  selectHasPriceHistory,
} from '@/shared/state/tokenDetails/selectors';

const { width, height } = Dimensions.get('window');

// Memoized components to prevent unnecessary re-renders
const TokenImage = React.memo<{
  logoURI?: string;
  isCollection?: boolean;
  isNft?: boolean;
}>(({ logoURI, isCollection, isNft }) => {
  const imageStyle = useMemo(() => {
    return (isCollection || isNft ? styles.nftImage : styles.tokenImage) as StyleProp<ImageStyle>;
  }, [isCollection, isNft]);

  return (
    <Image
      source={
        logoURI
          ? { uri: logoURI }
          : require('@/assets/images/SENDlogo.png')
      }
      style={imageStyle}
      resizeMode="cover"
    />
  );
});

const TokenInfo = React.memo<{
  name?: string;
  symbol?: string;
  isCollection?: boolean;
  isNft?: boolean;
  price?: number;
  changePercent?: number;
  onSwapPress?: () => void;
}>(({ name, symbol, isCollection, isNft, price, changePercent, onSwapPress }) => {
  const priceColor = useMemo(() => {
    if (typeof changePercent !== 'number') return '#666666';
    return changePercent > 0 ? '#00C851' : changePercent < 0 ? '#FF5252' : '#666666';
  }, [changePercent]);

  // Safely convert values to display strings
  const displayName = String(name || 'Unknown Token');
  const displaySymbol = symbol ? String(symbol) : '';
  const hasValidPrice = typeof price === 'number' && !isNaN(price) && price >= 0;
  const hasValidChangePercent = typeof changePercent === 'number' && !isNaN(changePercent);

  return (
    <View style={styles.tokenNameContainer}>
      <View style={styles.tokenNameRow}>
        <View style={styles.tokenTextContainer}>
          <Text style={styles.tokenName} numberOfLines={2}>
            {displayName}
          </Text>
          {!isCollection && !isNft && displaySymbol && (
            <Text style={styles.tokenSymbol}>{displaySymbol}</Text>
          )}
        </View>

        {!isCollection && !isNft && onSwapPress && (
          <TouchableOpacity style={styles.swapButton} onPress={onSwapPress}>
            <Text style={styles.swapButtonText}>Swap</Text>
          </TouchableOpacity>
        )}
      </View>

      {hasValidPrice && !isCollection && !isNft && (
        <View style={styles.priceContainer}>
          <Text style={styles.tokenPrice}>
            ${price!.toFixed(4)}
          </Text>
          {hasValidChangePercent && (
            <Text style={[styles.priceChange, { color: priceColor }]}>
              {changePercent! > 0 ? '+' : ''}
              {changePercent!.toFixed(2)}%
            </Text>
          )}
        </View>
      )}
    </View>
  );
});

const RiskAnalysisSection = React.memo<{
  riskReport: any;
  isLoading: boolean;
  error: string | null;
}>(({ riskReport, isLoading, error }) => {
  const getRiskLevelText = useCallback((score: number): string => {
    if (score < 30) return 'Low Risk';
    if (score < 60) return 'Medium Risk';
    if (score < 80) return 'High Risk';
    return 'Critical Risk';
  }, []);

  const getRiskDescription = useCallback((score: number): string => {
    if (score < 30) {
      return 'This token has a low risk score. It shows strong security indicators and appears to have legitimate tokenomics.';
    } else if (score < 60) {
      return 'This token has a medium risk score. While it shows some positive signs, there are potential concerns that should be evaluated.';
    } else if (score < 80) {
      return 'This token has a high risk score. Multiple risk factors have been identified that could indicate potential issues.';
    } else {
      return 'This token has a critical risk score. Significant red flags have been detected that suggest high risk of loss.';
    }
  }, []);

  if (isLoading) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Security Analysis</Text>
        <View style={styles.riskLoadingContainer}>
          <ActivityIndicator size="small" color="#32D4DE" />
          <Text style={styles.riskLoadingText}>Loading security data...</Text>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Security Analysis</Text>
        <View style={styles.riskErrorContainer}>
          <Text style={styles.riskErrorText}>{String(error || 'Unknown error occurred')}</Text>
        </View>
      </View>
    );
  }

  if (!riskReport) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Security Analysis</Text>
        <Text style={styles.sectionText}>No security data available.</Text>
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Security Analysis</Text>
      <View style={styles.riskContainer}>
        {/* Risk Score */}
        <View style={styles.riskScoreContainer}>
          <View style={[
            styles.riskScoreBadge,
            { backgroundColor: getRiskScoreColor(riskReport.score_normalised) }
          ]}>
            <Text style={styles.riskScoreValue}>
              {Math.round(riskReport.score_normalised || 0)}
            </Text>
          </View>

          <View style={styles.riskLabelContainer}>
            <Text style={[
              styles.riskLabel,
              { color: getRiskScoreColor(riskReport.score_normalised || 0) }
            ]}>
              {String(riskReport.rugged ? 'RUGGED' : getRiskLevelText(riskReport.score_normalised || 0))}
            </Text>
            {riskReport.rugged && (
              <Text style={styles.ruggedDescription}>
                This token has been identified as rugged. Trading is not recommended.
              </Text>
            )}
          </View>
        </View>

        {/* Risk description */}
        {!riskReport.rugged && (
          <Text style={styles.riskDescription}>
            {String(getRiskDescription(riskReport.score_normalised || 0))}
          </Text>
        )}

        {/* Risk Factors */}
        {riskReport.risks && riskReport.risks.length > 0 && (
          <>
            <Text style={styles.riskFactorsTitle}>Risk Factors</Text>
            {riskReport.risks.slice(0, 3).map((risk: any, index: number) => {
              // Ensure risk data is properly formatted
              const riskName = risk?.name || `Risk Factor ${index + 1}`;
              const riskLevel = risk?.level || 'unknown';
              const riskDescription = risk?.description || 'No description available';

              return (
                <View key={index} style={styles.riskFactorItem}>
                  <View style={styles.riskFactorHeader}>
                    <Text style={styles.riskFactorName}>
                      {String(riskName || `Risk Factor ${index + 1}`)}
                    </Text>
                    <View style={[
                      styles.riskLevelBadge,
                      { backgroundColor: getRiskLevelColor(riskLevel.toLowerCase() as RiskLevel) }
                    ]}>
                      <Text style={styles.riskLevelText}>
                        {String(riskLevel || 'UNKNOWN').toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.riskFactorDescription}>
                    {String(riskDescription || 'No description available')}
                  </Text>
                </View>
              );
            })}
          </>
        )}
      </View>
    </View>
  );
});

const OverviewTab = React.memo<{
  tokenData: any;
  birdeyeData: any;
  heliusData: any;
  riskReport: any;
  tokenMint: string;
  isLoadingRisk: boolean;
  riskError: string | null;
  lineGraphData: any;
  isPriceHistoryLoading: boolean;
  selectedTimeframe: '24H' | '7D' | '1M' | '1Y';
  setSelectedTimeframe: (timeframe: '24H' | '7D' | '1M' | '1Y') => void;
}>(({ tokenData, birdeyeData, heliusData, riskReport, tokenMint, isLoadingRisk, riskError, lineGraphData, isPriceHistoryLoading, selectedTimeframe, setSelectedTimeframe }) => {
  const formatLargeNumber = useCallback((num: number): string => {
    if (num === null || num === undefined || isNaN(num)) return 'N/A';
    if (num >= 1_000_000_000) return `$${(num / 1_000_000_000).toFixed(2)}B`;
    if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(2)}M`;
    if (num >= 1_000) return `$${(num / 1_000).toFixed(2)}K`;
    return `$${num.toFixed(2)}`;
  }, []);

  const openExplorer = useCallback(() => {
    Linking.openURL(`https://solscan.io/token/${tokenMint}`);
  }, [tokenMint]);

  return (
    <>
      {(lineGraphData || isPriceHistoryLoading) && (
        <View style={styles.section}>
          <View style={styles.chartSection}>
            {/* Price Range Indicators */}
            {lineGraphData?.data && lineGraphData.data.length > 0 && (
              <View style={styles.priceRangeContainer}>
                <Text style={styles.priceRangeHigh}>
                  ${Math.max(...lineGraphData.data).toFixed(2)}
                </Text>
                <Text style={styles.priceRangeLow}>
                  ${Math.min(...lineGraphData.data).toFixed(2)}
                </Text>
              </View>
            )}

            {/* Chart Container */}
            <View style={styles.jupiterChartContainer}>
              <LineGraph
                data={Array.isArray(lineGraphData?.data) ? lineGraphData.data : []}
                timestamps={Array.isArray(lineGraphData?.timestamps) ? lineGraphData.timestamps : []}
                width={Dimensions.get('window').width - 40}
                isLoading={isPriceHistoryLoading}
              />
            </View>

            {/* Timeframe Buttons */}
            <View style={styles.timeframeContainer}>
              {(['24H', '7D', '1M', '1Y'] as const).map((timeframe) => (
                <TouchableOpacity
                  key={timeframe}
                  style={[
                    styles.timeframeButton,
                    selectedTimeframe === timeframe && styles.timeframeButtonActive
                  ]}
                  onPress={() => {
                    setSelectedTimeframe(timeframe);
                    // TODO: Fetch data for selected timeframe
                    // dispatch(fetchBirdeyePriceHistory({ 
                    //   tokenMint: selectedTokenMint, 
                    //   timeframe: timeframe.toLowerCase() 
                    // }));
                  }}
                >
                  <Text style={[
                    styles.timeframeButtonText,
                    selectedTimeframe === timeframe && styles.timeframeButtonTextActive
                  ]}>
                    {timeframe}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>About</Text>
        <Text style={styles.sectionText}>
          {String(tokenData?.extensions?.description || 'No description available.')}
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Token Details</Text>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Token Address</Text>
          <Text
            style={styles.detailValue}
            numberOfLines={1}
            ellipsizeMode="middle">
            {String(tokenMint || 'Unknown')}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Decimals</Text>
          <Text style={styles.detailValue}>
            {String((birdeyeData?.decimals || tokenData?.decimals) ?? '-')}
          </Text>
        </View>

        {birdeyeData && (
          <>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Current Price</Text>
              <Text style={styles.detailValue}>
                ${(birdeyeData.priceInUSD || 0).toFixed(6)}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Balance</Text>
              <Text style={styles.detailValue}>
                {String(birdeyeData.balance || '0')} {String(birdeyeData.symbol || 'TOKEN')}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Balance in USD</Text>
              <Text style={styles.detailValue}>
                ${(birdeyeData.balanceInUSD || 0).toFixed(2)}
              </Text>
            </View>
            {birdeyeData.change24hPercent !== undefined && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>24h Change</Text>
                <Text style={[
                  styles.detailValue,
                  { color: birdeyeData.change24hPercent >= 0 ? '#00C851' : '#FF5252' }
                ]}>
                  {(birdeyeData.change24hPercent || 0) >= 0 ? '+' : ''}
                  {(birdeyeData.change24hPercent || 0).toFixed(2)}%
                </Text>
              </View>
            )}
          </>
        )}

        {heliusData?.token_info && (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Token Standard</Text>
            <Text style={styles.detailValue}>
              {String(heliusData.token_info.token_program ===
                'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
                ? 'SPL Token'
                : heliusData.token_info.token_program || 'Unknown')}
            </Text>
          </View>
        )}

        {tokenData?.tags && tokenData.tags.length > 0 && (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Tags</Text>
            <View style={styles.tagsContainer}>
              {tokenData.tags.map((tag: string, idx: number) => (
                <View key={idx} style={styles.tagPill}>
                  <Text style={styles.tagText}>{String(tag || '')}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {tokenData?.extensions?.website && (
          <View style={[styles.detailRow, { height: 44, alignItems: 'center' }]}>
            <Text style={styles.detailLabel}>Website</Text>
            <TouchableOpacity
              style={{ flexShrink: 0, alignSelf: 'center' }}
              onPress={() => Linking.openURL(tokenData.extensions.website)}>
              <Text
                style={[styles.detailValue, styles.linkText, styles.noWrap, { minWidth: 100, textAlign: 'right' }]}
                numberOfLines={1}>
                {String(tokenData.extensions.website || '')}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Security Analysis Section */}
      <RiskAnalysisSection
        riskReport={riskReport}
        isLoading={isLoadingRisk}
        error={riskError}
      />

      <TouchableOpacity style={[styles.explorerButton, { minWidth: 150 }]} onPress={openExplorer}>
        <Text style={[styles.explorerButtonText, styles.noWrap]}>View on Solscan</Text>
      </TouchableOpacity>
    </>
  );
}, (prevProps, nextProps) => {
  // Custom comparison function to prevent unnecessary re-renders
  return (
    prevProps.tokenMint === nextProps.tokenMint &&
    prevProps.isLoadingRisk === nextProps.isLoadingRisk &&
    prevProps.isPriceHistoryLoading === nextProps.isPriceHistoryLoading &&
    prevProps.riskError === nextProps.riskError &&
    prevProps.selectedTimeframe === nextProps.selectedTimeframe &&
    JSON.stringify(prevProps.tokenData) === JSON.stringify(nextProps.tokenData) &&
    JSON.stringify(prevProps.birdeyeData) === JSON.stringify(nextProps.birdeyeData) &&
    JSON.stringify(prevProps.heliusData) === JSON.stringify(nextProps.heliusData) &&
    JSON.stringify(prevProps.riskReport) === JSON.stringify(nextProps.riskReport) &&
    JSON.stringify(prevProps.lineGraphData) === JSON.stringify(nextProps.lineGraphData)
  );
});

const OptimizedTokenDetailsDrawer: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigation = useNavigation();

  // Use memoized selectors to prevent unnecessary re-renders
  const isVisible = useAppSelector(selectIsDrawerVisible);
  const selectedTokenMint = useAppSelector(selectSelectedTokenMint);
  const tokenInfo = useAppSelector(selectCurrentTokenInfo); // Combined data prioritizing Birdeye
  const birdeyeData = useAppSelector(selectCurrentBirdeyeData);
  const jupiterData = useAppSelector(selectCurrentJupiterData);
  const heliusData = useAppSelector(selectCurrentHeliusData);
  const riskReport = useAppSelector(selectCurrentRiskReport);
  const isLoading = useAppSelector(selectShouldShowLoading);
  const error = useAppSelector(selectCurrentTokenError);
  const lineGraphData = useAppSelector(selectLineGraphData);
  const isPriceHistoryLoading = useAppSelector(selectIsPriceHistoryLoading);
  const shouldFetchPriceHistory = useAppSelector(selectShouldFetchPriceHistory);
  const hasPriceHistory = useAppSelector(selectHasPriceHistory);

  // Animation refs
  const slideAnim = useRef(new Animated.Value(0)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const scrollViewRef = useRef<ScrollView>(null);
  const [isScrolledToTop, setIsScrolledToTop] = useState(true);
  const [selectedTimeframe, setSelectedTimeframe] = useState<'24H' | '7D' | '1M' | '1Y'>('24H');

  // Throttling ref to prevent excessive API calls
  const lastPriceHistoryFetchRef = useRef<number>(0);
  const priceHistoryTimeoutRef = useRef<NodeJS.Timeout>();

  // Use Coingecko hook for market data (if needed)
  const {
    timeframePrice,
    timeframeChangePercent,
    setSelectedCoinId,
  } = useCoingecko();

  // Memoized and throttled price history fetch handler
  const handleFetchPriceHistory = useCallback(() => {
    if (!selectedTokenMint) return;

    const now = Date.now();
    const timeSinceLastFetch = now - lastPriceHistoryFetchRef.current;
    const MIN_FETCH_INTERVAL = 30000; // 30 seconds minimum between fetches

    // Throttle rapid successive calls
    if (timeSinceLastFetch < MIN_FETCH_INTERVAL) {
      console.log('🚫 Price history fetch throttled, too soon since last fetch');
      return;
    }

    lastPriceHistoryFetchRef.current = now;
    console.log('📈 Fetching price history for:', selectedTokenMint);

    dispatch(fetchBirdeyePriceHistory({
      tokenMint: selectedTokenMint,
      timeframe: '24h'
    }));
  }, [dispatch, selectedTokenMint]);

  // Debounced price history fetching with proper conditions
  useEffect(() => {
    // Clear any existing timeout
    if (priceHistoryTimeoutRef.current) {
      clearTimeout(priceHistoryTimeoutRef.current);
    }

    // Only fetch if drawer is visible, token is selected, and we should fetch
    if (isVisible && selectedTokenMint && shouldFetchPriceHistory && !isPriceHistoryLoading) {
      // Debounce the API call by 1 second to prevent rapid calls
      priceHistoryTimeoutRef.current = setTimeout(() => {
        handleFetchPriceHistory();
      }, 1000);
    }

    return () => {
      if (priceHistoryTimeoutRef.current) {
        clearTimeout(priceHistoryTimeoutRef.current);
      }
    };
  }, [isVisible, selectedTokenMint, shouldFetchPriceHistory, isPriceHistoryLoading, handleFetchPriceHistory]);

  // Animation for smooth drawer motion
  useEffect(() => {
    if (isVisible) {
      // Reset animation values
      slideAnim.setValue(1);
      backdropOpacity.setValue(0);

      // Animate in
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
          tension: 65,
          friction: 8,
        })
      ]).start();
    } else {
      // Animate out
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 1,
          useNativeDriver: true,
          tension: 100,
          friction: 8,
        })
      ]).start();
    }
  }, [isVisible, slideAnim, backdropOpacity]);

  // Pan responder for drag-to-close
  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: (evt) => {
      // Only capture gestures in the top area and when scrolled to top
      const { pageY } = evt.nativeEvent;
      const drawerTop = height * 0.15;
      const headerHeight = 100;
      return pageY < drawerTop + headerHeight;
    },
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      const { pageY } = evt.nativeEvent;
      const drawerTop = height * 0.15;
      const headerHeight = 100;
      const isInHeaderArea = pageY < drawerTop + headerHeight;

      // Capture drag down gestures in header or when scrolled to top
      if (isInHeaderArea && gestureState.dy > 5) {
        return true;
      }

      if (!isInHeaderArea && isScrolledToTop && gestureState.dy > 10) {
        return Math.abs(gestureState.dy) > Math.abs(gestureState.dx);
      }

      return false;
    },
    onPanResponderGrant: () => {
      // Successfully captured gesture
    },
    onPanResponderMove: (_, gestureState) => {
      if (gestureState.dy > 0) {
        // Apply drag with resistance
        const dragProgress = Math.min(gestureState.dy / 300, 1);
        slideAnim.setValue(dragProgress);
        backdropOpacity.setValue(1 - dragProgress * 0.5);
      }
    },
    onPanResponderRelease: (_, gestureState) => {
      const shouldClose = gestureState.dy > 80 || gestureState.vy > 0.5;

      if (shouldClose) {
        handleClose();
      } else {
        // Spring back to original position
        Animated.parallel([
          Animated.spring(slideAnim, {
            toValue: 0,
            useNativeDriver: true,
            tension: 65,
            friction: 8,
          }),
          Animated.timing(backdropOpacity, {
            toValue: 1,
            duration: 200,
            useNativeDriver: true,
          })
        ]).start();
      }
    },
    onPanResponderTerminationRequest: () => false,
  });

  // Handle scroll for determining if at top
  const handleScroll = useCallback((event: any) => {
    const yOffset = event.nativeEvent.contentOffset.y;
    setIsScrolledToTop(yOffset <= 5);
  }, []);

  // Fetch token details when drawer opens
  useEffect(() => {
    if (isVisible && selectedTokenMint) {
      dispatch(fetchAllTokenDetails(selectedTokenMint));

      // Set Coingecko ID if available
      if (jupiterData?.extensions?.coingeckoId) {
        setSelectedCoinId(jupiterData.extensions.coingeckoId.toLowerCase());
      }
    }
  }, [isVisible, selectedTokenMint, dispatch, jupiterData?.extensions?.coingeckoId, setSelectedCoinId]);

  // Memoized close handler
  const handleClose = useCallback(() => {
    dispatch(closeTokenDetails());
  }, [dispatch]);

  // Memoized swap handler
  const handleSwapPress = useCallback(() => {
    // Close the drawer first
    handleClose();

    // Prepare token data for swap screen
    const tokenForSwap = {
      address: selectedTokenMint,
      symbol: tokenInfo?.symbol || birdeyeData?.symbol || 'Unknown',
      name: tokenInfo?.name || birdeyeData?.name || 'Unknown Token',
      logoURI: tokenInfo?.logoURI || birdeyeData?.logoURI,
      mint: selectedTokenMint,
    };

    // Navigate via MainTabs → Swap to retain bottom navigation
    // @ts-ignore - navigation types may not be perfectly typed
    navigation.navigate('MainTabs' as never, {
      screen: 'Swap',
      params: {
        inputToken: tokenForSwap,
        shouldInitialize: true,
        showBackButton: false,
      },
    } as never);
  }, [handleClose, navigation, selectedTokenMint, tokenInfo, birdeyeData]);

  // Memoized OverviewTab props to prevent unnecessary re-renders
  const overviewTabProps = useMemo(() => ({
    tokenData: jupiterData,
    birdeyeData,
    heliusData,
    riskReport,
    tokenMint: selectedTokenMint || '',
    isLoadingRisk: isLoading,
    riskError: error,
    lineGraphData,
    isPriceHistoryLoading,
    selectedTimeframe,
    setSelectedTimeframe,
  }), [jupiterData, birdeyeData, heliusData, riskReport, selectedTokenMint, isLoading, error, lineGraphData, isPriceHistoryLoading, selectedTimeframe, setSelectedTimeframe]);

  // Don't render if not visible or no token selected
  if (!isVisible || !selectedTokenMint || typeof selectedTokenMint !== 'string') {
    return null;
  }

  return (
    <Modal
      animationType="none"
      transparent
      visible={isVisible}
      onRequestClose={handleClose}>

      {/* Animated backdrop */}
      <Animated.View
        style={[
          styles.modalOverlay,
          { opacity: backdropOpacity }
        ]}
      >
        <TouchableWithoutFeedback onPress={handleClose}>
          <View style={{ flex: 1 }} />
        </TouchableWithoutFeedback>
      </Animated.View>

      {/* Animated drawer */}
      <Animated.View
        style={[
          styles.drawerContainer,
          {
            transform: [
              {
                translateY: slideAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, height],
                })
              }
            ]
          }
        ]}
        {...panResponder.panHandlers}
      >
        {/* Drag handle */}
        <View style={styles.dragHandle} />

        <View style={styles.drawerHeader}>
          <TouchableOpacity style={styles.closeButton} onPress={handleClose}>
            <Text style={styles.closeButtonText}>{'\u2715'}</Text>
          </TouchableOpacity>
        </View>

        {isLoading && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={COLORS.brandPrimary} />
            <Text style={styles.loadingText}>Loading...</Text>
          </View>
        )}

        <View style={styles.tokenInfoContainer}>
          <TokenImage
            logoURI={tokenInfo?.logoURI}
            isCollection={false}
            isNft={false}
          />
          <TokenInfo
            name={tokenInfo?.name}
            symbol={tokenInfo?.symbol}
            isCollection={false}
            isNft={false}
            price={typeof (birdeyeData?.priceInUSD || timeframePrice) === 'number' ? (birdeyeData?.priceInUSD || timeframePrice) : undefined}
            changePercent={typeof (birdeyeData?.change24hPercent || timeframeChangePercent) === 'number' ? (birdeyeData?.change24hPercent || timeframeChangePercent) : undefined}
            onSwapPress={handleSwapPress}
          />
        </View>

        <ScrollView
          ref={scrollViewRef}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          style={styles.scrollContent}
          contentContainerStyle={styles.scrollContentContainer}
        >
          {selectedTokenMint && (
            <OverviewTab
              {...overviewTabProps}
            />
          )}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
};

export default OptimizedTokenDetailsDrawer; 