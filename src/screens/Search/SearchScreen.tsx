import React, { useState } from 'react';
import { SafeAreaView, View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { AppHeader } from '@/core/shared-ui';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

export default function SearchScreen() {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'tokens' | 'nfts' | 'wallets'>('tokens');

  const categories = [
    { key: 'tokens', label: 'Tokens' },
    { key: 'nfts', label: 'NFTs' },
    { key: 'wallets', label: 'Wallets' },
  ];

  const handleSearch = () => {
    // Implement search functionality
    console.log(`Searching for: ${searchQuery} in category: ${activeCategory}`);
  };

  const renderSearchResults = () => {
    if (!searchQuery.trim()) {
      return (
        <View style={styles.emptyState}>
          <Icons.MagnifyingGlass width={48} height={48} />
          <Text style={styles.emptyStateTitle}>Search the Solana ecosystem</Text>
          <Text style={styles.emptyStateSubtitle}>
            Find tokens, NFT collections, and wallet addresses
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.resultsContainer}>
        <Text style={styles.resultsText}>
          Search results for "{searchQuery}" will appear here
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <AppHeader title="Search" showBackButton={false} showDefaultRightIcons={false} />

      <View style={styles.content}>
        {/* Search Input */}
        <View style={styles.searchContainer}>
          <View style={styles.searchInputContainer}>
            <Icons.MagnifyingGlass width={20} height={20} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search tokens, NFTs, wallets..."
              placeholderTextColor={COLORS.greyMid}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSearch}
              autoCorrect={false}
              autoCapitalize="none"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearButton}>
                <Text style={styles.clearButtonText}>×</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Category Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryContainer}>
          {categories.map((category) => (
            <TouchableOpacity
              key={category.key}
              style={[
                styles.categoryTab,
                activeCategory === category.key && styles.activeCategoryTab
              ]}
              onPress={() => setActiveCategory(category.key as any)}
            >
              <Text style={[
                styles.categoryTabText,
                activeCategory === category.key && styles.activeCategoryTabText
              ]}>
                {category.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Search Results */}
        <ScrollView style={styles.resultsScrollView}>
          {renderSearchResults()}
        </ScrollView>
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
  },
  searchContainer: {
    paddingVertical: 16,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  searchIcon: {
    marginRight: 12,
    tintColor: COLORS.greyMid,
  },
  searchInput: {
    flex: 1,
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontFamily: TYPOGRAPHY.fontFamily,
  },
  clearButton: {
    padding: 4,
    marginLeft: 8,
  },
  clearButtonText: {
    color: COLORS.greyMid,
    fontSize: 20,
    lineHeight: 20,
  },
  categoryContainer: {
    marginBottom: 16,
  },
  categoryTab: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: COLORS.lightBackground,
    marginRight: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  activeCategoryTab: {
    backgroundColor: COLORS.brandPrimary,
    borderColor: COLORS.brandPrimary,
  },
  categoryTabText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  activeCategoryTabText: {
    color: COLORS.black,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  resultsScrollView: {
    flex: 1,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyStateTitle: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    marginTop: 16,
    textAlign: 'center',
  },
  emptyStateSubtitle: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.md,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 22,
  },
  resultsContainer: {
    paddingVertical: 20,
  },
  resultsText: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.md,
    textAlign: 'center',
    fontStyle: 'italic',
  },
}); 