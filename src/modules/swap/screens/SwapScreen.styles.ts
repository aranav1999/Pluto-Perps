import { StyleSheet, Dimensions, Platform } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const { width, height } = Dimensions.get('window');

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  mainContainer: {
    flex: 1,
    position: 'relative',
  },
  scrollViewContainer: {
    flex: 1,
    marginBottom: 320, // Reserve space for fixed swap button (60px) + keypad (260px)
  },
  contentContainer: {
    flexGrow: 1, // Changed from flex: 1 to work with ScrollView contentContainerStyle
    paddingBottom: 320, // Space for keypad and swap button
    paddingTop: 60, // Reduced top padding
    paddingHorizontal: 20,
    minHeight: '100%', // Ensure content takes full height when not scrolling
  },
  scrollableContent: {
    paddingTop: 60, // Reduced top padding
    paddingHorizontal: 20,
    paddingBottom: 40, // Extra padding at bottom for content spacing
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  title: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xl,
    fontWeight: String(TYPOGRAPHY.bold) as any,
    flex: 1,
    textAlign: 'center',
  },
  providerButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  providerButton: {
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 16,
    width: (width - 60) / 3, // Equal width for 3 buttons with margins
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  providerButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: String(TYPOGRAPHY.medium) as any,
  },
  poolAddressContainer: {
    marginHorizontal: 20,
    marginBottom: 16,
    backgroundColor: COLORS.lightBackground,
    borderRadius: 12,
    padding: 12,
  },
  poolAddressLabel: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: String(TYPOGRAPHY.medium) as any,
    marginBottom: 8,
  },
  poolAddressInput: {
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 8,
    padding: 12,
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
  },
  swapContainer: {
    marginBottom: 20,
    backgroundColor: COLORS.lightBackground,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    position: 'relative', // For proper positioning of the swap button
  },
  tokenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: COLORS.lighterBackground,
    padding: 12,
  },
  tokenIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginRight: 12,
  },
  tokenInfo: {
    flex: 1,
    marginRight: 8,
  },
  tokenSymbol: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: String(TYPOGRAPHY.bold) as any,
  },
  tokenBalance: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
    marginTop: 2,
  },
  valueContainer: {
    alignItems: 'flex-end',
    maxWidth: width * 0.35, // Prevent overflow by limiting width
  },
  valueLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
    marginBottom: 2,
  },
  tokenValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xxl, // Reduced from xxxl
    fontWeight: String(TYPOGRAPHY.bold) as any,
  },
  fiatValue: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
  },
  swapIcon: {
    position: 'absolute',
    alignSelf: 'center',
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    borderWidth: 1,
    borderColor: COLORS.lightBackground,
    elevation: 5,
    top: '50%',
  },
  receiveContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  receiveLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
    marginBottom: 4,
  },
  receiveValue: {
    color: COLORS.brandPrimary,
    fontSize: TYPOGRAPHY.size.lg, // Reduced from xl
    fontWeight: String(TYPOGRAPHY.bold) as any,
  },
  keypadContainer: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 15,
    paddingHorizontal: 15,
    borderTopWidth: 1,
    borderColor: COLORS.borderDarkColor,
    position: 'absolute',
    bottom: 60, // Position at bottom
    left: 0,
    right: 0,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
    alignItems: 'center',
  },
  keypadButton: {
    width: (width - 120) / 4, // Adjusted for 4 buttons including action button
    height: 45,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 22,
  },
  keypadButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xxl,
    fontWeight: String(TYPOGRAPHY.medium) as any,
  },
  keypadActionButton: {
    width: (width - 120) / 4,
    height: 45,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: COLORS.brandPrimary + '20',
    borderWidth: 1,
    borderColor: COLORS.brandPrimary,
  },
  keypadActionButtonText: {
    color: COLORS.brandPrimary,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: String(TYPOGRAPHY.bold) as any,
  },
  keypadActionButtonDisabled: {
    backgroundColor: COLORS.greyDark + '20',
    borderColor: COLORS.greyDark,
    opacity: 0.5,
  },
  keypadActionButtonTextDisabled: {
    color: COLORS.greyDark,
  },
  deleteButton: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  swapActionButton: {
    backgroundColor: COLORS.white,
    marginHorizontal: 20,
    paddingVertical: 18,
    borderRadius: 20,
    alignItems: 'center',
    marginBottom: 20,
    position: 'absolute',
    bottom: 280, // Position above keypad with proper gap
    left: 0,
    right: 0,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  swapActionButtonDisabled: {
    backgroundColor: COLORS.greyDark,
    borderColor: COLORS.greyDark,
    shadowOpacity: 0.1, // Reduced shadow for disabled state
    elevation: 2, // Reduced elevation for disabled state
  },
  swapActionButtonText: {
    color: COLORS.background,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: String(TYPOGRAPHY.bold) as any,
    letterSpacing: 0.5,
  },
  swapActionButtonTextDisabled: {
    color: COLORS.background,
  },
  maxButtonContainer: {
    alignSelf: 'flex-end',
    marginTop: 4,
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  maxButtonText: {
    color: COLORS.background,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: String(TYPOGRAPHY.bold) as any,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 12,
    paddingHorizontal: 0,
  },
  statusText: {
    color: COLORS.brandPrimary,
    marginLeft: 8,
    fontSize: TYPOGRAPHY.size.sm,
  },
  errorContainer: {
    marginVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: `${COLORS.errorRed}20`,
    paddingVertical: 8,
    borderRadius: 8,
    marginHorizontal: 0,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.errorRed,
  },
  errorText: {
    color: COLORS.errorRed,
    fontSize: TYPOGRAPHY.size.sm,
    textAlign: 'center',
    fontWeight: String(TYPOGRAPHY.medium) as any,
  },
  swapInfoContainer: {
    marginHorizontal: 20,
    marginTop: 12,
    marginBottom: 200, // Added extra space for keypad
    backgroundColor: COLORS.lightBackground,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  swapInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  swapInfoLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
  },
  swapInfoValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: String(TYPOGRAPHY.medium) as any,
    flexShrink: 1,
    textAlign: 'right',
  },
  slippageButtonsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  slippageButton: {
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: (width - 80) / 4, // 4 buttons per row with spacing
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  slippageButtonActive: {
    backgroundColor: COLORS.brandPrimary + '20', // 20% opacity
    borderColor: COLORS.brandPrimary,
  },
  slippageButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: String(TYPOGRAPHY.medium) as any,
  },
  slippageButtonTextActive: {
    color: COLORS.brandPrimary,
    fontWeight: String(TYPOGRAPHY.bold) as any,
  },
  pumpSwapWarningContainer: {
    marginTop: 8,
    padding: 8,
    backgroundColor: COLORS.errorRed + '15', // Slight red tint with low opacity
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.errorRed,
  },
  pumpSwapWarningText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xs,
    lineHeight: 16,
  },
  fullWidthScroll: {
    width: '100%',
    maxHeight : '60%'
  },
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    width: '100%',
    backgroundColor: COLORS.background,
    borderBottomWidth: 0, // Remove border since we're using gradient
    position: 'relative', // For proper positioning of the gradient
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  leftPlaceholder: {
    width: 36, // Same width as profileContainer in Thread.tsx for balance
  },
  titleContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: -1,
  },
  titleText: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
    color: COLORS.white,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  iconsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    paddingHorizontal: 4,
    marginLeft: 8,
  },
  headerBottomGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 50,
    zIndex: -2,
  },
  // Swap Details Dropdown styles
  swapDetailsDropdownContainer: {
    marginTop: 12,
    backgroundColor: COLORS.lightBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    overflow: 'hidden',
  },
  dropdownToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.lightBackground,
  },
  dropdownToggleText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: String(TYPOGRAPHY.medium) as any,
  },
  dropdownContent: {
    overflow: 'hidden',
    backgroundColor: COLORS.lightBackground,
  },
  dropdownInnerContent: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  swapDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor + '30',
  },
  swapDetailLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: String(TYPOGRAPHY.regular) as any,
  },
  swapDetailValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: String(TYPOGRAPHY.medium) as any,
    flexShrink: 1,
    textAlign: 'right',
    marginLeft: 8,
  },
  // Insufficient Balance Warning Styles
  insufficientBalanceContainer: {
    marginTop: 12,
    marginHorizontal: 0,
    backgroundColor: `${COLORS.errorRed}15`,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.errorRed + '40',
    overflow: 'hidden',
  },
  insufficientBalanceContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 10,
  },
  insufficientBalanceTextContainer: {
    flex: 1,
  },
  insufficientBalanceTitle: {
    color: COLORS.errorRed,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: String(TYPOGRAPHY.bold) as any,
    marginBottom: 2,
  },
  insufficientBalanceText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xs,
    lineHeight: 16,
  },
}); 