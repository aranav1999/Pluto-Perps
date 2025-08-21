import { StyleSheet, Platform } from 'react-native';
import COLORS from '../../../../assets/colors';
import TYPOGRAPHY from '../../../../assets/typography';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingTop: 0,
    paddingBottom: 80,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
  // Section header styles for transaction groups
  sectionHeader: {
    backgroundColor: COLORS.background,
    paddingVertical: 4,
    paddingHorizontal: 8,
    marginTop: 32,
    marginBottom: 4,
    borderRadius: 8,
    marginHorizontal: 2,
  },
  sectionHeaderText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: '500',
    letterSpacing: TYPOGRAPHY.letterSpacing,
    color: COLORS.greyBorder,
  },
  emptyStateIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.brandBlue,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    ...Platform.select({
      ios: {
        shadowColor: COLORS.brandBlue,
        shadowOffset: {width: 0, height: 4},
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  emptyText: {
    marginTop: 8,
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.lg,
    color: COLORS.greyMid,
    fontWeight: '500',
    letterSpacing: TYPOGRAPHY.letterSpacing,
    textAlign: 'center',
  },
  errorText: {
    marginTop: 12,
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.lg,
    color: COLORS.errorRed,
    fontWeight: '500',
    letterSpacing: TYPOGRAPHY.letterSpacing,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: COLORS.brandBlue,
    borderRadius: 8,
  },
  retryButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: '600',
    letterSpacing: TYPOGRAPHY.letterSpacing,
    color: COLORS.white,
  },
  refreshButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: COLORS.brandBlue,
    borderRadius: 8,
  },
  refreshButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: '600',
    letterSpacing: TYPOGRAPHY.letterSpacing,
    color: COLORS.white,
  },
  card: {
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 16,
    marginVertical: 6,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    ...Platform.select({
      ios: {
        shadowColor: 'rgba(0,0,0,0.15)',
        shadowOffset: {width: 0, height: 2},
        shadowOpacity: 1,
        shadowRadius: 8,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
  },
  iconContainerWrapper: {
    marginRight: 14,
    position: 'relative',
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  tokenImage: {
    borderWidth: 1,
    borderColor: COLORS.brandPrimary,
  },
  // Swap token display styles
  swapTokenContainer: {
    width: 40,
    height: 40,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputTokenContainer: {
    position: 'absolute',
    top: -2,
    left: -2,
    zIndex: 1,
  },
  inputTokenImage: {
    borderWidth: 1.5,
    borderColor: COLORS.brandPrimary,
  },
  outputTokenContainer: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    zIndex: 2,
  },
  outputTokenImage: {
    borderWidth: 1.5,
    borderColor: COLORS.brandPrimary,
  },
  swapArrowIcon: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{translateX: -5}, {translateY: -5}],
    backgroundColor: COLORS.darkerBackground,
    borderRadius: 6,
    width: 12,
    height: 12,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
    borderWidth: 1,
    borderColor: COLORS.greyBorderdark,
  },
  groupedIndicator: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  groupedIndicatorText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.white,
  },
  txInfo: {
    flex: 1,
    marginRight: 8,
  },
  description: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: '600',
    letterSpacing: TYPOGRAPHY.letterSpacing,
    color: COLORS.white,
    marginBottom: 6,
    lineHeight: TYPOGRAPHY.size.md * 1.3,
  },
  timeAgo: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    color: COLORS.accessoryDarkColor,
    fontWeight: '500',
  },
  amountContainer: {
    alignItems: 'flex-end',
    minWidth: 80,
  },
  amount: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: '700',
    letterSpacing: TYPOGRAPHY.letterSpacing,
    lineHeight: TYPOGRAPHY.size.lg * 1.2,
  },
  symbol: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    color: COLORS.accessoryDarkColor,
    marginTop: 2,
    fontWeight: '500',
  },
  usdValue: {
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.greyMid,
    marginTop: 2,
    fontWeight: '500',
  },

  // Load More Pagination Styles
  loadMoreContainer: {
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  loadMoreLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadMoreText: {
    fontSize: 14,
    color: COLORS.greyMid,
    marginLeft: 8,
  },
  loadMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
    backgroundColor: `${COLORS.brandBlue}10`,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `${COLORS.brandBlue}30`,
    gap: 8,
  },
  loadMoreButtonText: {
    fontSize: 14,
    color: COLORS.brandBlue,
    fontWeight: '500',
  },

  // Enhanced PERP Card Styles
  perpCard: {
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 16,
    marginVertical: 6,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    ...Platform.select({
      ios: {
        shadowColor: 'rgba(0,0,0,0.2)',
        shadowOffset: {width: 0, height: 3},
        shadowOpacity: 1,
        shadowRadius: 8,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  perpCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  perpCardLeft: {
    flex: 1,
  },
  perpCardRight: {
    alignItems: 'flex-end',
  },
  perpOrderTypeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
    gap: 8,
  },
  perpOrderDirection: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: '700',
    letterSpacing: 0.5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  perpOrderType: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: '500',
    color: COLORS.greyMid,
    backgroundColor: COLORS.borderDarkColor,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  perpMarketSymbol: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: '600',
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  perpStatus: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: '600',
    letterSpacing: 0.5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.05)',
    overflow: 'hidden',
  },
  perpTimeAgo: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.accessoryDarkColor,
    marginTop: 4,
  },
  perpCardContent: {
    gap: 12,
  },
  perpCardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  perpCardField: {
    flex: 1,
    marginRight: 16,
  },
  perpFieldLabel: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: '500',
    color: COLORS.greyMid,
    marginBottom: 2,
    letterSpacing: 0.3,
  },
  perpFieldValue: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: '600',
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  perpTokenImage: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    opacity: 0.8,
    zIndex: 0,
  },
  tokenImageSmall: {
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },

  // New simplified PERP card styles
  newPerpCard: {
    backgroundColor: COLORS.bgBlue,
    borderRadius: 12,
    marginVertical: 4,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    ...Platform.select({
      ios: {
        shadowColor: 'rgba(0,0,0,0.1)',
        shadowOffset: {width: 0, height: 2},
        shadowOpacity: 1,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  newPerpCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  newPerpCardLeft: {
    flex: 1,
  },
  newPerpDirectionContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  newPerpTokenImageContainer: {
    width: 24,
    height: 24,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: COLORS.borderDarkColor,
  },
  newPerpTokenImage: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  newPerpTokenImagePlaceholder: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newPerpTokenImageText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.white,
  },
  newPerpDirection: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: '600',
    letterSpacing: TYPOGRAPHY.letterSpacing,
    color: COLORS.white, // White text as requested
  },
  newPerpTime: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    fontWeight: '500',
  },
  newPerpCardContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  newPerpSizeContainer: {
    flex: 1,
  },
  newPerpSizeLabel: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.greyMid,
    fontWeight: '500',
    marginBottom: 4,
  },
  newPerpSizeValue: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.md,
    color: COLORS.white,
    fontWeight: '600',
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  newPerpSizeValueSmall: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.greyMid,
    fontWeight: '500',
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  newPerpPnlContainer: {
    alignItems: 'flex-end',
  },
  newPerpPnlLabel: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.greyMid,
    fontWeight: '500',
    marginBottom: 4,
  },
  newPerpPnlValue: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: '600',
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },

  // New Wallet Card Styles (matching the image design)
  newWalletCard: {
    backgroundColor: COLORS.bgBlue,
    borderRadius: 12,
    marginVertical: 4,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    ...Platform.select({
      ios: {
        shadowColor: 'rgba(0,0,0,0.1)',
        shadowOffset: {width: 0, height: 2},
        shadowOpacity: 1,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  newWalletCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    marginTop: -5,
  },
  newWalletActionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
    minHeight: 24, // Fixed minimum height
    minWidth: 60, // Fixed minimum width to prevent size changes
  },
  newWalletActionBadgeIcon: {
    width: 16, // Fixed icon container width (increased for larger arrows)
    height: 16, // Fixed icon container height (increased for larger arrows)
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  newWalletActionBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: '600',
    color: COLORS.white,
    letterSpacing: 0.3,
  },
  newWalletTime: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    fontWeight: '500',
  },
  newWalletCardContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  newWalletLeftContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  newWalletTokenContainer: {
    position: 'relative',
  },
  newWalletSwapTokens: {
    width: 36,
    height: 32,
    position: 'relative',
  },
  newWalletInputToken: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 1,
  },
  newWalletOutputToken: {
    position: 'absolute',
    top: 4,
    left: 8,
    zIndex: 2,
  },
  newWalletTokenImage: {
    borderWidth: 1.5,
    borderColor: COLORS.borderDarkColor,
  },
  newWalletConversionContainer: {
    flex: 1,
  },
  newWalletConversion: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: '600',
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    marginBottom: 2,
  },
  newWalletAmountDetails: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.greyMid,
    fontWeight: '500',
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  newWalletAmountContainer: {
    alignItems: 'flex-end',
  },
  newWalletAmount: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: '700',
    letterSpacing: TYPOGRAPHY.letterSpacing,
    marginBottom: 2,
  },
  newWalletUsdValue: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.greyMid,
    fontWeight: '500',
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  newWalletSwapSpentAmount: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.greyMid,
    fontWeight: '500',
    letterSpacing: TYPOGRAPHY.letterSpacing,
    marginTop: 2,
  },

  // Shimmer Loading Styles (matching newWalletCard exactly)
  shimmerContainer: {
    paddingVertical: 8,
  },
  shimmerItem: {
    // Match newWalletCard dimensions exactly
    backgroundColor: COLORS.bgBlue,
    borderRadius: 12, // Same as newWalletCard
    marginVertical: 4, // Same as newWalletCard
    padding: 16, // Same as newWalletCard
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    ...Platform.select({
      ios: {
        shadowColor: 'rgba(0,0,0,0.1)',
        shadowOffset: {width: 0, height: 2},
        shadowOpacity: 1,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  shimmerHeader: {
    // Match newWalletCardHeader exactly
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8, // Same as newWalletCardHeader
    marginTop: -5, // Same as newWalletCardHeader
  },
  shimmerBadge: {
    // Match newWalletActionBadge size
    width: 70,
    height: 22,
    backgroundColor: COLORS.greyBorder,
    borderRadius: 11,
  },
  shimmerTime: {
    // Match newWalletTime text size
    width: 35,
    height: 12,
    backgroundColor: COLORS.greyBorder,
    borderRadius: 6,
  },
  shimmerContent: {
    // Match newWalletCardContent exactly
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  shimmerLeft: {
    // Match newWalletLeftContent exactly
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12, // Same as newWalletLeftContent
  },
  shimmerTokenIcon: {
    // Token images are usually 32x32 for single tokens
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.greyBorder,
  },
  shimmerTextContainer: {
    flex: 1,
  },
  shimmerTitle: {
    // Match newWalletConversion text size (TYPOGRAPHY.size.md)
    width: 100,
    height: 16,
    backgroundColor: COLORS.greyBorder,
    borderRadius: 8,
    marginBottom: 2, // Same spacing as real text
  },
  shimmerSubtitle: {
    // Match newWalletAmountDetails text size (TYPOGRAPHY.size.xs)
    width: 70,
    height: 12,
    backgroundColor: COLORS.greyBorder,
    borderRadius: 6,
  },
  shimmerRight: {
    // Match newWalletAmountContainer
    alignItems: 'flex-end',
  },
  shimmerAmount: {
    // Match newWalletAmount text size (TYPOGRAPHY.size.lg)
    width: 80,
    height: 18,
    backgroundColor: COLORS.greyBorder,
    borderRadius: 9,
    marginBottom: 2, // Same spacing as real text
  },
  shimmerUSD: {
    // Match newWalletUsdValue text size (TYPOGRAPHY.size.xs)
    width: 50,
    height: 12,
    backgroundColor: COLORS.greyBorder,
    borderRadius: 6,
  },
}); 