import { StyleSheet, Dimensions } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const { width } = Dimensions.get('window');

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.backgroundSearchScreen,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 70, // Increased padding to prevent overlap with header/trending section
    overflow: 'visible',
  },

  resultsHeader: {
    paddingBottom: 8,
  },
  resultsCount: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  listContainer: {
    paddingBottom: 80,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 60,
  },
  loader: {
    marginBottom: 10,
  },
  loaderText: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    textAlign: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
    paddingBottom: '50%',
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
  emptyText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
    textAlign: 'center',
  },
  emptySubText: {
    marginTop: 8,
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    textAlign: 'center',
  },
  // Header row (blends with background, no container)
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 2,
    paddingRight: 2,
    marginBottom: 2,
  },
  headerCell: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.greyMid,
    // width: '100%',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  headerHashColumn: {
    flex: 0.4,
    alignItems: 'center',
    paddingRight: 4,
    minWidth: 32,
  },
  headerTickerColumn: {
    flex: 2.6,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
    paddingLeft: 12,
  },
  headerPriceColumn: {
    flex: 1,
    alignItems: 'flex-end',
    paddingRight: 8,
    minWidth: 90,
  },

  headerSolColumn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 16,
    width: 64,
    gap: 4,
  },
  headerRightAlign: {
    textAlign: 'right',
  },
  headerSolText: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.brandPrimary,
  },
  // Token Row Styles
  tokenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 18,
    paddingLeft: 2,
    paddingRight: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
    borderRadius: 8,
    marginBottom: 2,
    position: 'relative',
    backgroundColor: COLORS.backgroundSearchScreen,
    zIndex: 1,
  },

  // Hash/Index Column
  hashColumn: {
    flex: 0.4,
    alignItems: 'center',
    paddingRight: 4,
    minWidth: 32,
  },

  tokenInfoColumn: {
    flex: 2.6,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  tokenLogoContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.darkerBackground,
    overflow: 'hidden',
    flexShrink: 0,
  },
  tokenLogo: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  tokenLogoPlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.darkerBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tokenLogoText: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.greyMid,
  },
  tokenDetails: {
    flex: 1,
    minWidth: 0,
    marginLeft: 12,
  },
  tokenSymbolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
    width: '120%',
  },
  tokenSymbol: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
  },

  tokenAgeText: {
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.brandBlue,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  priceColumn: {
    flex: 1,
    alignItems: 'flex-end',
    paddingRight: 8,
    minWidth: 90,
  },
  priceText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
  },

  percentText: {
    marginTop: 2,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  rowActionButton: {
    marginLeft: 16,
    marginRight: -8,
    width: 64,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bgBlueLight,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  buyButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  buyButtonText: {
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
  },
  searchStatusInline: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  searchStatusText: {
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.greyMid,
    marginBottom: 8,
  },
  retryButton: {
    padding: 12,
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 8,
    marginTop: 16,
  },
  retryButtonText: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
    textAlign: 'center',
  },

  tableContainer: {
    flex: 1,
  },
  tableList: {
    flex: 1,
  },

  // Filters
  filtersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 12,
    zIndex: 100,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: COLORS.bgBlueLight,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  chipContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chipPrimary: {
    // No flex needed since we only have one chip now
  },
  chipText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xl,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  skeletonElement: {
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 4,
    overflow: 'hidden',
  },
  shimmer: {
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
  },
  tokenSkeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingLeft: 2,
    paddingRight: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
    borderRadius: 8,
    marginBottom: 2,
  },
  skeletonRanking: {
    width: 20,
    height: 16,
  },
  skeletonLogo: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  skeletonSymbol: {
    width: 60,
    height: 16,
    marginBottom: 4,
  },
  skeletonName: {
    width: 80,
    height: 12,
  },
  skeletonPrice: {
    width: 50,
    height: 16,
  },
  skeletonContainer: {
    flex: 1,
    paddingTop: 20,
  },
  tokenRowContainer: {
    position: 'relative',
  },

  tokenImageSkeleton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.lighterBackground,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
  },
  tokenImageShimmer: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
  },
  // Connection status styles
  connectionIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 4,
  },
  statusText: {
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  // Button Bolt Animation Style
  buttonBoltAnimation: {
    width: 24,
    height: 24,
  },

  // Filter dropdown styles
  filterDropdownContainer: {
    position: 'relative',
    flex: 1,
    zIndex: 1000,
  },
  filterDropdown: {
    position: 'absolute',
    top: 54, // Below the chip
    left: 0,
    right: 0,
    backgroundColor: COLORS.backgroundSearchScreen,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    zIndex: 1001,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
    marginTop: 2,
  },
  filterOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  filterOptionSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  filterOptionText: {
    flex: 1,
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  dropdownBackdrop: {
    position: 'absolute',
    top: -1000,
    left: -1000,
    right: -1000,
    bottom: -1000,
    zIndex: 999,
    backgroundColor: 'transparent',
  },

  // Status indicator styles
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    gap: 8,
  },
  statusIndicatorText: {
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
    flex: 1,
  },
});
