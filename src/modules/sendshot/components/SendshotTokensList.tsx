// src/modules/sendshot/components/SendshotTokensList.tsx

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, StyleSheet, Text, TouchableOpacity, View, Dimensions, Animated } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import BaseDrawer from '@/shared/components/drawers/BaseDrawer';
// ✅ REMOVED: useTokenWebSocketData - now using unified WebSocket manager
import Icons from '@/assets/svgs';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import { useSendshot } from '../hooks/useSendshot';
import ClaimFeesDrawer from './ClaimFeesDrawer';
import TokenDetailsDrawer from '@/core/shared-ui/TokenDetailsDrawer/TokenDetailsDrawer';
import TokenDetailsSheet from '@/core/shared-ui/TrendingTokenDetails/TokenDetailsSheet';
import { unifiedWebSocketManager } from '@/shared/services/unifiedWebSocketManager';
import { TrendingToken } from '@/shared/state/searchTokens/reducer';

type ApiToken = {
  tokenAddress: string;
  tokenName: string;
  tokenTicker: string;
  description?: string | null;
  website?: string | null;
  twitter?: string | null;
  telegram?: string | null;
  imageUrl?: string | null;
  createdAt?: string;
  launchpad?: string | null;
  type?: string | null;
  flywheel?: boolean | null;
  creatorWalletAddress?: string | null;
  platform?: string | null;
  price?: number; // Added for WebSocket updates
};

interface Props {
  limit?: number;
  prioritizeWallet?: string | null;
  onlyMine?: boolean;
}

const ShimmerPlaceholder = ({ style }: { style: any }) => {
  const shimmerValue = new Animated.Value(0);

  Animated.loop(
    Animated.sequence([
      Animated.timing(shimmerValue, {
        toValue: 1,
        duration: 1000,
        useNativeDriver: true,
      }),
      Animated.timing(shimmerValue, {
        toValue: 0,
        duration: 1000,
        useNativeDriver: true,
      }),
    ])
  ).start();

  const shimmerStyle = {
    opacity: shimmerValue.interpolate({
      inputRange: [0, 1],
      outputRange: [0.3, 1],
    }),
  };

  return <Animated.View style={[style, shimmerStyle]} />;
};

export default function SendshotTokensList({ limit = 50, prioritizeWallet, onlyMine = false }: Props) {
  const [tokens, setTokens] = useState<ApiToken[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<ApiToken | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [showClaim, setShowClaim] = useState(false);
  const [claimSnapshot, setClaimSnapshot] = useState<{ totalEarned: number; claimed: number; unclaimed: number } | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [showTokenDetails, setShowTokenDetails] = useState(false);
  const [selectedTokenMint, setSelectedTokenMint] = useState<string | null>(null);
  const [showTokenDetailsSheet, setShowTokenDetailsSheet] = useState(false);

  const { solanaWallet } = useAuth();
  const myAddress = solanaWallet?.wallets?.[0]?.publicKey || '';
  const { getPendingTokenFees, claimTokenFees } = useSendshot();

  const [isWebSocketConnected, setIsWebSocketConnected] = useState(false);

  useEffect(() => {
    // Connect to unified WebSocket manager
    const connectWebSocket = async () => {
      try {
        await unifiedWebSocketManager.connect();
        setIsWebSocketConnected(true);
        console.log('🔌 SendshotTokensList: Connected to unified WebSocket');
      } catch (error) {
        console.error('❌ SendshotTokensList: WebSocket connection failed:', error);
      }
    };

    connectWebSocket();

    return () => {
      setIsWebSocketConnected(false);
    };
  }, []);

  // Update token prices from WebSocket
  const handleTrendingUpdate = useCallback((tokens: TrendingToken[]) => {
    setTokens(prevTokens =>
      prevTokens.map(token => {
        const updatedToken = tokens.find(t => t.address === token.tokenAddress);
        return updatedToken ? { ...token, price: updatedToken.price } : token;
      })
    );
  }, []);

  // Subscribe to WebSocket updates using unified manager
  useEffect(() => {
    if (isWebSocketConnected) {
      unifiedWebSocketManager.addEventListener('trending_update', handleTrendingUpdate);
      console.log('📡 SendshotTokensList: Subscribed to trending updates');
    }
    return () => {
      unifiedWebSocketManager.removeEventListener('trending_update', handleTrendingUpdate);
    };
  }, [isWebSocketConnected, handleTrendingUpdate]);

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('https://api.sendshot.ag/tokens');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: ApiToken[] = await res.json();
        if (!Array.isArray(data)) throw new Error('Invalid response');
        if (!isMounted) return;
        setTokens(data);
      } catch (e: any) {
        if (!isMounted) return;
        setError(e?.message || 'Failed to load tokens');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, []);

  const sorted = useMemo(() => {
    const target = (prioritizeWallet || '').toLowerCase();
    let working = [...tokens];
    if (onlyMine && target) {
      working = working.filter(t => (t.creatorWalletAddress || '').toLowerCase() === target);
    }
    working.sort((a, b) => {
      const aMine = (a.creatorWalletAddress || '').toLowerCase() === target;
      const bMine = (b.creatorWalletAddress || '').toLowerCase() === target;
      if (aMine !== bMine) return aMine ? -1 : 1; // mine first
      // fallback: newest first
      const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
      const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
      return tb - ta;
    });
    return working.slice(0, limit);
  }, [tokens, limit, prioritizeWallet, onlyMine]);

  if (onlyMine && !prioritizeWallet) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Connect a wallet to see your launched tokens</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.wrapper}>
        {[...Array(3)].map((_, index) => (
          <View key={index} style={styles.cardPlaceholder}>
            <View style={styles.row}>
              <View style={styles.avatarWrap}>
                <ShimmerPlaceholder style={[styles.avatar, styles.avatarPlaceholder]} />
              </View>
              <View style={{ flex: 1 }}>
                <ShimmerPlaceholder style={styles.placeholderLine} />
                <ShimmerPlaceholder style={styles.placeholderLine} />
              </View>
            </View>
            <View style={styles.cardDivider} />
            <View style={styles.bottomRow}>
              <ShimmerPlaceholder style={styles.placeholderButton} />
              <ShimmerPlaceholder style={styles.placeholderIcon} />
            </View>
          </View>
        ))}
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  const openClaimFor = async (item: ApiToken) => {
    try {
      setSelected(item);

      // Fetch pending fees first
      const res: any = await getPendingTokenFees(item.tokenAddress, myAddress);
      console.log('[SendshotTokensList] getPendingTokenFees response:', res);
      const data = res?.data || res; // tolerate different wrappers / shapes

      // Support multiple response shapes
      // Shape A (current): data.curve.quoteToken, data.lp.unclaimedFee.quoteToken, data.lp.claimedFee.quoteToken
      // Shape B (alt): data.curveFee, data.lpFee.unclaimedFee, data.lpFee.claimedFee
      const curveLamports =
        (typeof data?.curveFee === 'number' ? data.curveFee : undefined) ??
        (typeof data?.curve?.quoteToken === 'number' ? data.curve.quoteToken : undefined) ??
        0;

      const claimedLamports =
        (typeof data?.lpFee?.claimedFee === 'number' ? data.lpFee.claimedFee : undefined) ??
        (typeof data?.lp?.claimedFee?.quoteToken === 'number' ? data.lp.claimedFee.quoteToken : undefined) ??
        0;

      const unclaimedLamports =
        (typeof data?.lpFee?.unclaimedFee === 'number' ? data.lpFee.unclaimedFee : undefined) ??
        (typeof data?.lp?.unclaimedFee?.quoteToken === 'number' ? data.lp.unclaimedFee.quoteToken : undefined) ??
        (typeof data?.lp?.quoteToken === 'number' ? data.lp.quoteToken : undefined) ??
        0;

      const anyPositive = (curveLamports || 0) > 0 || (claimedLamports || 0) > 0 || (unclaimedLamports || 0) > 0;

      // Convert lamports -> SOL for snapshot display
      const toSol = (x: number) => (typeof x === 'number' ? x / 1e9 : 0);
      const claimed = toSol(claimedLamports);
      const unclaimed = toSol(unclaimedLamports);

      setClaimSnapshot({ totalEarned: claimed + unclaimed, claimed, unclaimed });

      // Always open the claim drawer - it will handle both claimable and non-claimable states
      setShowClaim(true);
    } catch (e) {
      setClaimSnapshot({ totalEarned: 0, claimed: 0, unclaimed: 0 });
      // Still open the drawer even if there's an error fetching fees
      setShowClaim(true);
    }
  };

  const renderItem = ({ item }: { item: ApiToken }) => (
    <TokenRow
      item={item}
      onPress={() => {
        setSelected(item);
        setShowTokenDetailsSheet(true);
      }}
      onClaimPress={() => openClaimFor(item)}
      onInfoPress={() => setShowInfo(true)}
    />
  );

  return (
    <View style={styles.wrapper}>
      <FlatList
        data={sorted}
        keyExtractor={(it) => `${it.tokenAddress}`}
        renderItem={renderItem}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        scrollEnabled={false}
        removeClippedSubviews
      />

      {showInfo && (
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>
            You'll earn ~ 0.32% of lifetime trading volume, which you can claim anytime from the profile section.
          </Text>
        </View>
      )}

      {selected && (
        <BaseDrawer
          visible={showDetails}
          onClose={() => { setShowDetails(false); setTimeout(() => setSelected(null), 250); }}
          title="Token Details"
          height={Math.round(Dimensions.get('window').height * 0.8)}
        >
          <View style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ height: 40, width: 40, borderRadius: 20, overflow: 'hidden', backgroundColor: COLORS.lightBackground }}>
                {selected.imageUrl ? (
                  <Image source={{ uri: selected.imageUrl }} style={{ height: 40, width: 40, borderRadius: 20 }} />
                ) : (
                  <View style={{ height: 40, width: 40, borderRadius: 20, backgroundColor: COLORS.lighterBackground }} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: COLORS.white, fontSize: TYPOGRAPHY.size.lg, fontWeight: TYPOGRAPHY.weights.semiBold }} numberOfLines={1}>
                  {selected.tokenName}
                </Text>
                <Text style={{ color: COLORS.textHint, marginTop: 2 }}>${selected.tokenTicker}</Text>
              </View>
            </View>
            <View style={{ marginTop: 16 }}>
              <Text style={{ color: COLORS.textHint }}>
                Address
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                <Text style={{ color: COLORS.white }} numberOfLines={1}>{selected.tokenAddress}</Text>
                <TouchableOpacity
                  onPress={() => {
                    try {
                      // @ts-ignore web fallback
                      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                        navigator.clipboard.writeText(selected.tokenAddress);
                      } else {
                        // @ts-ignore
                        const RNClipboard = require('react-native').Clipboard;
                        RNClipboard.setString(selected.tokenAddress);
                      }
                    } catch { }
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Icons.copyIcon width={14} height={14} color={COLORS.textHint} />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </BaseDrawer>
      )}

      {selected && (
        <ClaimFeesDrawer
          visible={showClaim}
          onClose={() => { setShowClaim(false); setTimeout(() => setSelected(null), 250); }}
          token={{
            address: selected.tokenAddress,
            name: selected.tokenName,
            ticker: selected.tokenTicker,
            imageUrl: selected.imageUrl,
            marketCap: undefined,
          }}
          snapshot={claimSnapshot || undefined}
          onClaim={async () => {
            try {
              if (!selected) return;
              await claimTokenFees(selected.tokenAddress, myAddress);
              await openClaimFor(selected); // refresh numbers
            } catch { }
          }}
        />
      )}

      {/* Token Details Drawer */}
      {selectedTokenMint && (
        <TokenDetailsDrawer
          visible={showTokenDetails}
          onClose={() => {
            setShowTokenDetails(false);
            setTimeout(() => setSelectedTokenMint(null), 250);
          }}
          tokenMint={selectedTokenMint}
          initialData={{
            symbol: selected?.tokenTicker,
            name: selected?.tokenName,
            logoURI: selected?.imageUrl || undefined,
          }}
        />
      )}

      {selected && (
        <TokenDetailsSheet
          visible={showTokenDetailsSheet}
          onClose={() => setShowTokenDetailsSheet(false)}
          token={{
            address: selected.tokenAddress,
            symbol: selected.tokenTicker,
            name: selected.tokenName,
            logoURI: selected.imageUrl || undefined,
            price: selected.price || 0, // Use price from WebSocket or default
          }}
          sourceScreen="HomeScreen"
        />
      )}
    </View>
  );
}

function TokenRow({ item, onPress, onClaimPress, onInfoPress }: { item: ApiToken; onPress: () => void; onClaimPress: () => void; onInfoPress: () => void }) {
  // ✅ SIMPLIFIED: Using item data directly instead of WebSocket hook
  const { solanaWallet } = useAuth();
  const { getPendingTokenFees, claimTokenFees } = useSendshot();
  const [claiming, setClaiming] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const logo = item.imageUrl || undefined;
  // ✅ SIMPLIFIED: Use item price from main token updates instead of individual WebSocket data
  const mcap = 0; // Market cap not available from Sendshot API
  const change = 0; // Price change will be updated via main trending WebSocket updates
  const isUp = (change || 0) >= 0;
  const myAddress = solanaWallet?.wallets?.[0]?.publicKey || '';
  const [copied, setCopied] = useState(false);

  const handleCopy = (address: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(address);
      } else {
        const RNClipboard = require('react-native').Clipboard;
        RNClipboard.setString(address);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000); // Reset after 2 seconds
    } catch {}
  };

  const handleClaim = async () => {
    try {
      if (!item.tokenAddress || !myAddress) return;
      setClaiming(true);
      // Open drawer; pending fees will be fetched there
      onClaimPress();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not claim fees');
    } finally {
      setClaiming(false);
    }
  };

  const handleInfoPress = () => {
    setShowInfo(true);
    setTimeout(() => setShowInfo(false), 3000); // Auto-hide after 3 seconds
  };

  return (
    <View style={styles.card}>
      {/* Top Row */}
      <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.9}>
        <View style={styles.left}>
          <View style={styles.avatarWrap}>
            {logo ? (
              <Image source={{ uri: logo }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]} />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <Text numberOfLines={1} style={styles.title}>{item.tokenName}</Text>
              <Text style={styles.ticker}>${item.tokenTicker}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <Text numberOfLines={1} style={styles.addressText}>{shorten(item.tokenAddress, 4)}</Text>
              <TouchableOpacity
                onPress={() => handleCopy(item.tokenAddress)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                {copied ? (
                  <Icons.CheckIcon width={14} height={14} color={COLORS.successGreen} />
                ) : (
                  <Icons.copyIcon width={14} height={14} color={COLORS.textHint} />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
        <View style={styles.right}>
          <Text style={styles.mcapText}>{formatLargeNumber(mcap)}</Text>
        </View>
      </TouchableOpacity>

      {/* Divider */}
      <View style={styles.cardDivider} />

      {/* Bottom Row: Claim + Info */}
      <View style={styles.bottomRow}>
        <TouchableOpacity style={styles.claimBtn} activeOpacity={0.9} onPress={handleClaim} disabled={claiming}>
          <View style={styles.claimBtnContent}>
            <Icons.ClaimDiamond width={18} height={18} />
            <Text style={styles.claimBtnText}>{claiming ? 'Claiming…' : 'Claim Creator Fees'}</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity style={styles.infoPill} activeOpacity={0.8} onPress={handleInfoPress}>
          <Icons.infoIcon width={18} height={18} color={COLORS.textHint} />
        </TouchableOpacity>
      </View>

      {showInfo && (
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>
            You'll earn ~ 0.32% of lifetime trading volume, which you can claim anytime from the profile section.
          </Text>
        </View>
      )}
    </View>
  );
}

function shorten(value?: string | null, len: number = 4) {
  if (!value) return '—';
  if (value.length <= len * 2) return value;
  return `${value.slice(0, len)}…${value.slice(-len)}`;
}

function formatLargeNumber(value?: number) {
  if (!value || value <= 0) return '—';
  if (value >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `$${(value / 1e3).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 0,
    paddingTop: 24,
  },
  center: {
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    color: COLORS.errorRed,
  },
  separator: {
    height: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  card: {
    backgroundColor: '#00B3FF1F',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  cardDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    marginTop: 12,
    marginBottom: 12,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    marginRight: 12,
  },
  avatarWrap: {
    height: 40,
    width: 40,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: COLORS.lightBackground,
  },
  avatar: {
    height: 40,
    width: 40,
    borderRadius: 20,
  },
  avatarPlaceholder: {
    backgroundColor: COLORS.lighterBackground,
  },
  title: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.lg,
    lineHeight: TYPOGRAPHY.lineHeight.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  ticker: {
    color: COLORS.textHint,
    fontSize: TYPOGRAPHY.size.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  addressText: {
    color: COLORS.textHint,
    fontSize: TYPOGRAPHY.size.xs,
  },
  subtle: {
    color: COLORS.textHint,
    fontSize: TYPOGRAPHY.size.xs,
    lineHeight: TYPOGRAPHY.lineHeight.xs,
    fontWeight: TYPOGRAPHY.weights.regular,
  },
  right: {
    alignItems: 'flex-end',
  },
  mcapText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  badge: {
    color: COLORS.white,
    backgroundColor: COLORS.lightBackground,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    fontSize: TYPOGRAPHY.size.xs,
    lineHeight: TYPOGRAPHY.lineHeight.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
    overflow: 'hidden',
  },
  changeText: {
    fontSize: TYPOGRAPHY.size.xs,
    lineHeight: TYPOGRAPHY.lineHeight.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  percentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  triangle: {
    width: 0,
    height: 0,
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderStyle: 'solid',
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  triangleUp: {
    borderBottomWidth: 8,
    borderBottomColor: '#28d26f',
  },
  triangleDown: {
    borderTopWidth: 8,
    borderTopColor: '#ff6b6b',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  claimBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
  },
  claimBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  claimBtnText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  infoPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBox: {
    backgroundColor: '#00131DE5',
    padding: 16,
    borderRadius: 12,
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
  },
  infoText: {
    color: '#FFFFFF99',
    fontSize: 14,
    textAlign: 'center',
  },
  cardPlaceholder: {
    backgroundColor: '#00B3FF1F',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    marginBottom: 12,
  },
  placeholderLine: {
    height: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 5,
    marginVertical: 4,
  },
  placeholderButton: {
    width: 120,
    height: 34,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
  },
  placeholderIcon: {
    width: 34,
    height: 34,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 17,
  },
  poweredByContainer: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
    alignItems: 'center',
  },
  poweredByImage: {
    width: 120,
    height: 30,
  },
});
