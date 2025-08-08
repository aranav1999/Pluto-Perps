import { StyleSheet, Dimensions, Platform } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const { width, height } = Dimensions.get('window');

// Responsive helper functions to ensure consistent UI across different screen sizes
// Fixed: Removed conditional marginTop for showBackButton to ensure consistent spacing
// whether SwapScreen is accessed directly or via swipe from HomeScreen
const getResponsivePadding = (baseSize: number) => {
  if (height < 700) return baseSize * 0.7; // Smaller screens (iPhone SE, etc.)
  if (height > 900) return baseSize; // Keep same size for very large screens
  return baseSize; // Default size for standard phones
};

const getResponsiveSpacing = (baseSize: number) => {
  if (width < 400) return baseSize * 0.8; // Smaller width screens
  if (width > 450) return baseSize; // Keep same size for wider screens
  return baseSize; // Default size
};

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
    marginBottom: height > 900 ? 400 : 320, // Only adjust for very large screens, keep normal for others
  },
  contentContainer: {
    flexGrow: 1, // Changed from flex: 1 to work with ScrollView contentContainerStyle
    paddingBottom: 320, // Space for keypad and swap button
    paddingTop: getResponsivePadding(60), // Increased spacing between app header and token cards
    paddingHorizontal: getResponsiveSpacing(20),
    minHeight: '100%', // Ensure content takes full height when not scrolling
  },
  scrollableContent: {
    paddingTop: getResponsivePadding(60), // Keep normal padding for all devices
    paddingHorizontal: getResponsiveSpacing(20), // Keep horizontal padding for other elements
    paddingBottom: getResponsiveSpacing(40), // Keep normal padding for all devices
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
    marginBottom: getResponsiveSpacing(20),
    backgroundColor: 'transparent', // Remove background
    borderRadius: 0, // Remove border radius
    padding: 0, // Remove padding for full width
    marginHorizontal: 0, // Ensure full width
    borderWidth: 0, // Remove border
    position: 'relative', // For proper positioning of the swap button
    minHeight: getResponsivePadding(200), // Increase height
  },
  tokenRow: {
    marginBottom: getResponsiveSpacing(16), // Increased spacing between rows
    borderRadius: 12,
    backgroundColor: COLORS.lighterBackground,
    marginHorizontal: getResponsiveSpacing(20), // Add horizontal margin for proper spacing
    overflow: 'hidden', // Ensure content doesn't overflow rounded corners
  },
  tokenRowWithRate: {
    // Extended token row when showing rate section
  },
  tokenRowMainSection: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: getResponsiveSpacing(20), // Increased vertical padding for height
    paddingHorizontal: getResponsiveSpacing(20), // Increased horizontal padding
  },
  tokenRowSeparator: {
    height: 1,
    backgroundColor: COLORS.borderDarkColor,
    marginHorizontal: getResponsiveSpacing(20),
  },
  tokenRowRateSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: getResponsiveSpacing(16),
    paddingHorizontal: getResponsiveSpacing(20),
  },
  tokenRowRateLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: String(TYPOGRAPHY.medium) as any,
  },
  tokenRowRateRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    justifyContent: 'flex-end',
  },
  tokenRowRateValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: String(TYPOGRAPHY.medium) as any,
    textAlign: 'right',
    flexShrink: 1,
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
    minWidth: width * 0.25, // Ensure minimum width for consistency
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
    alignSelf: 'center',
    borderRadius: 18, // Reduced from 24 to 18
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    borderWidth: 2,
    borderColor: COLORS.brandPrimary,
    elevation: 5,
    backgroundColor: COLORS.background,
    width: 36, // Reduced from 48 to 36
    height: 36, // Reduced from 48 to 36
    marginVertical: -getResponsiveSpacing(12), // Increased negative margin to overlap more
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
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
    paddingTop: getResponsiveSpacing(15),
    paddingHorizontal: getResponsiveSpacing(15),
    borderTopWidth: 1,
    borderColor: COLORS.borderDarkColor,
    position: 'absolute',
    bottom: height > 900 ? 120 : 90, // Only adjust for very large screens
    left: 0,
    right: 0,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: getResponsiveSpacing(8),
    alignItems: 'center',
  },
  keypadButton: {
    width: (width - getResponsiveSpacing(120)) / 4, // Responsive width for 4 buttons
    height: getResponsivePadding(45),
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
    width: (width - getResponsiveSpacing(120)) / 4,
    height: getResponsivePadding(45),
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
    marginHorizontal: getResponsiveSpacing(20),
    paddingVertical: getResponsivePadding(18),
    borderRadius: 20,
    alignItems: 'center',
    marginBottom: getResponsiveSpacing(20),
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
  // Compact Status Display inline after swap details
  compactStatusContainer: {
    backgroundColor: COLORS.lightBackground,
    borderRadius: 16,
    paddingVertical: getResponsiveSpacing(12),
    paddingHorizontal: getResponsiveSpacing(36), // Increased padding for full-width container
    marginHorizontal: -getResponsiveSpacing(20), // Full width by negating parent container padding
    marginTop: getResponsiveSpacing(16),
    marginBottom: getResponsiveSpacing(20),
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  compactDogContainer: {
    position: 'relative',
    marginRight: getResponsiveSpacing(12),
  },
  compactGlowEffect: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.brandPrimary,
    top: -2,
    left: -2,
    zIndex: 0,
  },
  compactDogAnimation: {
    width: 40,
    height: 40,
    zIndex: 1,
  },
  compactStatusTextContainer: {
    flex: 1,
    marginRight: getResponsiveSpacing(12),
  },
  compactStatusPrimary: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: String(TYPOGRAPHY.bold) as any,
    marginBottom: 2,
  },
  compactStatusSecondary: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
    lineHeight: 16,
  },
  compactProgressIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: getResponsiveSpacing(4),
  },
  compactProgressDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.greyDark,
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
    marginTop: -8, // Move it upwards (was 12)
    marginHorizontal: -20, // Full width by negating parent container padding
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
    paddingHorizontal: 36, // Increased padding for full-width container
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
    paddingHorizontal: 36, // Increased padding for full-width container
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
  // Token Selector Component Styles
  tokenSelectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: getResponsiveSpacing(20),
    paddingHorizontal: getResponsiveSpacing(20),
    borderRadius: 12,
    backgroundColor: COLORS.lighterBackground,
    marginHorizontal: getResponsiveSpacing(20),
    marginBottom: getResponsiveSpacing(16),
  },
  selectorLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  selectorLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: String(TYPOGRAPHY.medium) as any,
  },
  // Amount Input Component Styles
  amountInputContainer: {
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 12,
    padding: getResponsiveSpacing(20),
    marginHorizontal: getResponsiveSpacing(20),
    marginBottom: getResponsiveSpacing(16),
    minHeight: 80,
    justifyContent: 'center',
  },
  amountInputHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  amountInputLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: String(TYPOGRAPHY.medium) as any,
  },
  inputAmountValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xxxl,
    fontWeight: String(TYPOGRAPHY.bold) as any,
    marginBottom: 4,
  },
  outputAmountValue: {
    color: COLORS.brandPrimary,
    fontSize: TYPOGRAPHY.size.xxl,
    fontWeight: String(TYPOGRAPHY.bold) as any,
    marginBottom: 4,
  },
  amountFiatValue: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: String(TYPOGRAPHY.regular) as any,
  },
  // Combined Input Block Styles
  combinedInputBlock: {
    backgroundColor: COLORS.backgroundHomeScreen,
    borderRadius: 20,
    marginHorizontal: getResponsiveSpacing(20),
    marginBottom: getResponsiveSpacing(0), // Reduced margin to bring cards closer
    overflow: 'hidden',
    padding: getResponsiveSpacing(8),
    gap: getResponsiveSpacing(4),
    minHeight: getResponsivePadding(152),
  },
  tokenSelectorSection: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: getResponsiveSpacing(16),
    paddingHorizontal: getResponsiveSpacing(20),
  },
  centeredAmountValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xxxl,
    fontWeight: String(TYPOGRAPHY.bold) as any,
    textAlign: 'center',
    marginBottom: 4,
  },
  centeredAmountFiat: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: String(TYPOGRAPHY.regular) as any,
    textAlign: 'center',
  },
  // Subtle Insufficient Balance Warning Styles
  subtleInsufficientWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: COLORS.errorRed + '15',
    borderRadius: 12,
    gap: 6,
    overflow: 'hidden', // Important for smooth height animation
  },
  subtleInsufficientText: {
    color: COLORS.errorRed,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: String(TYPOGRAPHY.medium) as any,
  },
  // Rate Line Component Styles
  rateLineContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 12,
    paddingVertical: getResponsiveSpacing(16),
    paddingHorizontal: getResponsiveSpacing(20),
    marginHorizontal: getResponsiveSpacing(20),
    marginTop: getResponsiveSpacing(8),
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  rateLineLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: String(TYPOGRAPHY.medium) as any,
  },
  rateLineRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    justifyContent: 'flex-end',
  },
  rateLineValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: String(TYPOGRAPHY.medium) as any,
    textAlign: 'right',
    flexShrink: 1,
  },
  // Swap Details Drawer Styles
  drawerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  drawerContent: {
    backgroundColor: COLORS.lightBackground,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 40,
    maxHeight: '80%',
  },
  drawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
  },
  drawerTitle: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xl,
    fontWeight: String(TYPOGRAPHY.bold) as any,
  },
  drawerCloseButton: {
    padding: 4,
  },
  drawerDetailsContent: {
    paddingHorizontal: 24,
    paddingTop: 20,
  },
  drawerDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor + '30',
  },
  drawerDetailLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: String(TYPOGRAPHY.regular) as any,
  },
  drawerDetailValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: String(TYPOGRAPHY.medium) as any,
    flexShrink: 1,
    textAlign: 'right',
    marginLeft: 16,
  },
  // Responsive SwipeToConfirmSlider positioning
  swipeSliderContainer: {
    bottom: height > 900 ? 330 : 300, // Moved down slightly for both screen types
    marginBottom: getResponsiveSpacing(20),
  },
  // Inside Amount Showing Section
  insideAmountShowingSection: {
    width: getResponsiveSpacing(345),
    height: 80,
    backgroundColor: COLORS.bgBlueLight,
    borderRadius: 12,
    borderWidth: 0.86,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    paddingTop: 12,
    paddingRight: 16,
    paddingBottom: 12,
    paddingLeft: 16,
    gap: 0,
    opacity: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center', // Center the section horizontally
    marginVertical: getResponsiveSpacing(4),
  },
  // Amount text styles for inside amount section
  insideAmountValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xxl, // Reduced from xxxl to lg
    fontWeight: String(TYPOGRAPHY.bold) as any,
    textAlign: 'center',
    lineHeight: TYPOGRAPHY.lineHeight.xl,
  },
  insideAmountFiat: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm, // Reduced from md to sm
    fontWeight: String(TYPOGRAPHY.regular) as any,
    textAlign: 'center',
    lineHeight: TYPOGRAPHY.lineHeight.sm,
  },
  // Token symbol row with chevron
  tokenSymbolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
}); 