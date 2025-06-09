import { StyleSheet, Dimensions } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const { height: screenHeight } = Dimensions.get('window');

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  backgroundContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: screenHeight * 0.6,
    zIndex: -1,
  },
  backgroundImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '100%',
    zIndex: 0,
  },
  backgroundImageStyle: {
    resizeMode: 'cover',
    transform: [{translateY: '0%'}],
    opacity: 0.7,
  },
  gradientOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  bottomFade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: screenHeight * 0.25,
    zIndex: 2,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  scrollContainer: {
    paddingBottom: 100, // Extra padding for bottom navigation bar
  },
  netWorthSection: {
    alignItems: 'center',
    marginTop: 40,
    marginBottom: 120,
  },
  netWorthLabel: {
    fontSize: TYPOGRAPHY.size.lg,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.medium,
    marginBottom: 8,
  },
  netWorthValue: {
    fontSize: 48,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.bold,
    marginBottom: 24,
  },
  depositButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  depositButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    marginLeft: 8,
  },
  balanceCards: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 32,
  },
  balanceCard: {
    flex: 1,
    backgroundColor: COLORS.lightBackground,
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  activeCard: {
    borderColor: COLORS.brandPrimary,
    // backgroundColor: 'rgba(0, 255, 163, 0.1)',
  },
  balanceAmount: {
    fontSize: TYPOGRAPHY.size.lg,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    marginTop: 8,
  },
  gridIcon: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 20,
    height: 20,
    justifyContent: 'space-between',
  },
  gridDot: {
    width: 8,
    height: 8,
    backgroundColor: COLORS.greyMid,
    borderRadius: 2,
  },
  holdingsSection: {
    backgroundColor: COLORS.lightBackground,
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  holdingsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  holdingsTitle: {
    fontSize: TYPOGRAPHY.size.lg,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  tokensCount: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
  },
  holdingsValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  holdingsAmount: {
    fontSize: TYPOGRAPHY.size.xl,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  holdingsChange: {
    fontSize: TYPOGRAPHY.size.md,
    color: '#FF6B6B',
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  holdingsPercentage: {
    fontSize: TYPOGRAPHY.size.md,
    color: '#FF6B6B',
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  tokenItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.lightBackground,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  tokenLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  solanaIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  solanaGradient: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  solanaSymbol: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  tokenInfo: {
    flex: 1,
  },
  tokenNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  tokenName: {
    fontSize: TYPOGRAPHY.size.md,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    marginRight: 8,
  },
  tokenPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tokenPrice: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
  },
  tokenRight: {
    alignItems: 'flex-end',
  },
  tokenValue: {
    fontSize: TYPOGRAPHY.size.md,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    marginBottom: 4,
  },
  tokenAmount: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
  },
  manageTokensButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    padding: 16,
    marginBottom: 20,
  },
  manageTokensIcon: {
    marginRight: 12,
  },
  listIcon: {
    width: 24,
    height: 24,
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  listLine: {
    width: '100%',
    height: 2,
    backgroundColor: COLORS.greyMid,
    borderRadius: 1,
  },
  manageTokensText: {
    fontSize: TYPOGRAPHY.size.xl,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  additionalTokensSection: {
    marginTop: 20,
    marginBottom: 12,
  },
  additionalTokensTitle: {
    fontSize: TYPOGRAPHY.size.lg,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    marginBottom: 16,
  },
  tokenIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  tokenIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  tokenIconPlaceholder: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
    backgroundColor: COLORS.accessoryDarkColor,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tokenIconText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  tokenChange: {
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  tokenChangePositive: {
    color: '#4ADE80',
  },
  tokenChangeNegative: {
    color: '#FF6B6B',
  },
  debugSection: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    padding: 10,
    marginBottom: 10,
    borderRadius: 8,
  },
  debugText: {
    color: COLORS.white,
    fontSize: 10,
    fontFamily: 'monospace',
  },
  debugButton: {
    backgroundColor: COLORS.brandPrimary,
    padding: 8,
    borderRadius: 4,
    marginTop: 8,
  },
  debugButtonText: {
    color: COLORS.white,
    fontSize: 12,
    textAlign: 'center',
  },
}); 