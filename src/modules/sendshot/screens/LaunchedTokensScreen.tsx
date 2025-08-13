// src/modules/sendshot/screens/LaunchedTokensScreen.tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, SafeAreaView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { useLaunchedTokens } from '@/shared/hooks';
import { useAppNavigation } from '@/shared/hooks';
import AppHeader from '@/core/shared-ui/AppHeader';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import Icons from '@/assets/svgs';
import SendshotTokensList from '../components/SendshotTokensList';
import SendshotLaunchDrawer from '../components/SendshotLaunchDrawer';

function formatMarketCap(totalSupply?: string, price?: number): string {
  if (!totalSupply || !price) return '$— MKT CAP';
  const supplyNum = Number(totalSupply);
  if (!isFinite(supplyNum)) return '$— MKT CAP';
  const cap = supplyNum * price;
  if (cap >= 1_000_000_000) return `$${(cap / 1_000_000_000).toFixed(1)}B MKT CAP`;
  if (cap >= 1_000_000) return `$${(cap / 1_000_000).toFixed(1)}M MKT CAP`;
  if (cap >= 1_000) return `$${(cap / 1_000).toFixed(1)}K MKT CAP`;
  return `$${cap.toFixed(0)} MKT CAP`;
}

export default function LaunchedTokensScreen() {
  const navigation = useAppNavigation();
  const { tokens, loading, fetchUserTokens } = useLaunchedTokens();
  const [showLaunchDrawer, setShowLaunchDrawer] = useState(false);
  const [search, setSearch] = useState('');
  const { solanaWallet } = useAuth();
  const myWallet = solanaWallet?.wallets?.[0]?.publicKey || null;

  const hasLoaded = useRef(false);
  useEffect(() => {
    if (hasLoaded.current) return;
    hasLoaded.current = true;
    // Load user's launched tokens once on mount
    fetchUserTokens().catch(console.warn);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tokens;
    return tokens.filter(t =>
      t.name?.toLowerCase().includes(q) || t.symbol?.toLowerCase().includes(q) || t.address?.toLowerCase().includes(q),
    );
  }, [tokens, search]);

  const renderItem = ({ item }: any) => {
    const percent = item.priceChange24h ?? 0;
    const up = (percent || 0) > 0;
    const imageUri = item.imageUri || item.metadataURI || undefined;
    return (
      <TouchableOpacity
        style={styles.row}
        activeOpacity={0.8}
        onPress={() => {
          // For now, navigate to Swap with this token as output
          navigation.navigate('SwapScreen', {
            outputToken: { address: item.address, symbol: item.symbol, name: item.name, logoURI: imageUri },
            showBackButton: true,
          });
        }}
      >
        <View style={styles.left}>
          <View style={styles.avatarWrap}>
            {imageUri ? (
              <Image source={{ uri: imageUri }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]} />
            )}
          </View>
          <View>
            <Text numberOfLines={1} style={styles.title}>{item.name || item.symbol}</Text>
            <Text style={styles.subtle}>$0.00 earned</Text>
          </View>
        </View>

        <View style={styles.right}>
          <Text style={styles.cap}>{formatMarketCap(item.totalSupply, item.currentPrice)}</Text>
          <View style={styles.percentRow}>
            <View style={[styles.triangle, up ? styles.triangleUp : styles.triangleDown]} />
            <Text style={[styles.percent, up ? styles.percentUp : styles.percentDown]}>{Math.abs(percent).toFixed(0)}%</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <AppHeader title="Launched Tokens" showDefaultRightIcons={false} showQrScanner={false} showBrowser={false} showReferral={false} />
      <View style={styles.container}>
        {/* Search */}
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Icons.MagnifyingGlass width={18} height={18} color={COLORS.textHint} />
            <TextInput
              placeholder="Search your token.."
              placeholderTextColor={COLORS.textHint}
              value={search}
              onChangeText={setSearch}
              style={styles.searchInput}
            />
          </View>
        </View>

        {/* Global list from Sendshot API - only show tokens created by logged-in wallet */}
        <SendshotTokensList prioritizeWallet={myWallet} onlyMine />

        {/* User's launched tokens list (existing) */}
        {loading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator color={COLORS.brandPrimary} />
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(item) => item.address}
            renderItem={renderItem}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            contentContainerStyle={{ paddingBottom: 120 }}
          />
        )}

        {/* Bottom CTA */}
        <TouchableOpacity
          activeOpacity={0.9}
          style={styles.launchBtn}
          onPress={() => setShowLaunchDrawer(true)}
        >
          <View style={styles.launchBtnContent}>
            <Icons.RocketIcon width={22} height={22} color={COLORS.backgroundHomeScreen} />
            <Text style={styles.launchBtnText}>Launch Token</Text>
          </View>
        </TouchableOpacity>
      </View>
      <SendshotLaunchDrawer visible={showLaunchDrawer} onClose={() => setShowLaunchDrawer(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.backgroundHomeScreen,
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 76,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  searchBox: {
    flex: 1,
    height: 52,
    borderRadius: 16,
    paddingHorizontal: 14,
    backgroundColor: '#00B3FF1F',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: {
    flex: 1,
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
    fontWeight: TYPOGRAPHY.weights.regular,
  },
  loaderWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  separator: {
    height: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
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
    backgroundColor: COLORS.bgBlueLight,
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
    maxWidth: 180,
  },
  subtle: {
    color: COLORS.textHint,
    fontSize: TYPOGRAPHY.size.xs,
    lineHeight: TYPOGRAPHY.lineHeight.xs,
    fontWeight: TYPOGRAPHY.weights.regular,
  },
  right: {
    alignItems: 'flex-end',
    gap: 2,
  },
  cap: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  percentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
    borderBottomColor: COLORS.successGreen,
  },
  triangleDown: {
    borderTopWidth: 8,
    borderTopColor: COLORS.errorRed,
  },
  percent: {
    fontSize: TYPOGRAPHY.size.xs,
    lineHeight: TYPOGRAPHY.lineHeight.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  percentUp: {
    color: '#28d26f',
  },
  percentDown: {
    color: '#ff6b6b',
  },
  launchBtn: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    height: 64,
    borderRadius: 18,
    backgroundColor: COLORS.neonGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  launchBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  launchBtnText: {
    color: COLORS.textDark,
    fontSize: TYPOGRAPHY.size.lg,
    lineHeight: TYPOGRAPHY.lineHeight.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
});
