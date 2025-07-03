import { StyleSheet, Dimensions } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    zIndex: 1,
  },
  
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  headerSpacer: {
    flex: 1,
  },

  // Scroll View
  scrollView: {
    flex: 1,
  },
  
  scrollContent: {
    paddingBottom: 120,
  },

  // Title Section
  titleSection: {
    paddingHorizontal: 16,
    paddingTop: 8,
    marginBottom: 24,
  },
  
  mainTitle: {
    fontSize: TYPOGRAPHY.size.heading,
    fontWeight: TYPOGRAPHY.weights.bold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    lineHeight: TYPOGRAPHY.lineHeight.heading,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    marginBottom: 8,
  },
  
  subtitle: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.regular,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.greyMid,
    lineHeight: TYPOGRAPHY.lineHeight.lg,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },

  // Earnings Card with Background
  earningsCardWrapper: {
    marginHorizontal: 16,
    marginBottom: 20,
    position: 'relative',
    height: 160,
  },
  
  cardBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    borderRadius: 16,
  },
  
  earningsCardContent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    padding: 20,
    justifyContent: 'space-between',
  },
  
  earningsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  
  lifetimeEarningsLabel: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.brandBlue,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  
  tierBadge: {
    backgroundColor: COLORS.greyDark,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  
  tierBadgeText: {
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.bold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  
  lifetimeEarningsAmount: {
    fontSize: 36,
    fontWeight: TYPOGRAPHY.weights.bold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    marginTop: -8,
  },
  
  tierProgressSection: {
    marginTop: 8,
  },
  
  tierProgressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  
  tierProgressLabel: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  
  tierProgressCount: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.bold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  
  progressBarContainer: {
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 2,
    marginBottom: 6,
  },
  
  progressBar: {
    height: 4,
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 2,
  },
  
  progressDescription: {
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.regular,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.greyMid,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },

  // Unclaimed Earnings Section
  unclaimedEarningsSection: {
    marginHorizontal: 16,
    backgroundColor: COLORS.lightBackground,
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  
  unclaimedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  
  unclaimedLabel: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  
  unclaimedAmount: {
    fontSize: TYPOGRAPHY.size.xxl,
    fontWeight: TYPOGRAPHY.weights.bold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  
  earningsButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  
  previousEarningsButton: {
    flex: 1,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  
  previousEarningsText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  
  claimEarningsButton: {
    flex: 1,
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  
  claimEarningsText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },

  // Invite Link Section
  inviteLinkSection: {
    marginHorizontal: 16,
    marginBottom: 24,
  },
  
  inviteLinkLabel: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    marginBottom: 12,
  },
  
  inviteLinkContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lightBackground,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  
  inviteLinkText: {
    flex: 1,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    marginRight: 12,
  },
  
  copyButton: {
    padding: 8,
  },
  
  copyButtonContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  
  copyButtonBackground: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.successGreen,
  },

  // Features List
  featuresList: {
    marginHorizontal: 16,
    gap: 16,
  },
  
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  
  featureIconContainer: {
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  featureText: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.regular,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.greyMid,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    flex: 1,
  },

  // Bottom Section
  bottomSectionWrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderDarkColor,
  },
  
  bottomSection: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    paddingBottom: 32,
  },
  
  seeHowButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    marginBottom: 12,
  },
  
  seeHowText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.greyMid,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  
  inviteButton: {
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  inviteButtonText: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },

  // Rewards Drawer
  drawerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  
  drawerBackdropTouchable: {
    flex: 1,
  },
  
  drawerContainer: {
    backgroundColor: COLORS.lightBackground,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: screenHeight * 0.8,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  
  drawerHeader: {
    marginBottom: 24,
  },
  
  drawerTitle: {
    fontSize: TYPOGRAPHY.size.xxl,
    fontWeight: TYPOGRAPHY.weights.bold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    marginBottom: 8,
  },
  
  drawerSubtitle: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.greyMid,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    lineHeight: TYPOGRAPHY.lineHeight.md,
  },
  
  tiersTable: {
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
  },
  
  tableHeader: {
    flexDirection: 'row',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
    marginBottom: 12,
  },
  
  tableHeaderText: {
    flex: 1,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.greyMid,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    textAlign: 'center',
  },
  
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    alignItems: 'center',
  },
  
  tierColumn: {
    flex: 1,
    alignItems: 'center',
  },
  
  tierName: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  
  tierNumber: {
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.regular,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.greyMid,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  
  referralsText: {
    flex: 1,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    textAlign: 'center',
  },
  
  rewardText: {
    flex: 1,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.bold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.brandPrimary,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    textAlign: 'center',
  },
  
  friendsWinSection: {
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
  },
  
  giftIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.brandPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  
  friendsWinTitle: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    marginBottom: 8,
  },
  
  friendsWinDescription: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.regular,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.greyMid,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    textAlign: 'center',
    lineHeight: TYPOGRAPHY.lineHeight.md,
  },
}); 