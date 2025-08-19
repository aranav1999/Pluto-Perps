import { StyleSheet } from "react-native";
import COLORS from "@/assets/colors";
import TYPOGRAPHY from "@/assets/typography";

export const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    justifyContent: "space-between", // Changed from flex-start to space-between
    alignItems: "center",
    width: "100%", // Ensure container takes full width
    gap: 12,
  },
  btn: {
    position: "relative" as const,
    backgroundColor: COLORS.lighterBackground,
    height: 40,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    flex: 1, // Make buttons grow equally to fill space
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  fullWidthBtn: {
    width: "100%",
  },
  text: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
    textAlign: "center", // Ensure text is centered
  },
});

export const modalOverlayStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
    padding: 0,
  },
  backdropTouchable: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
  },
  drawerContainer: {
    backgroundColor: COLORS.lighterBackground,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingTop: 16,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: COLORS.borderDarkColor,
    maxHeight: '85%',
    minHeight: '80%',
  },
  title: {
    fontSize: TYPOGRAPHY.size.xl,
    fontWeight: 600,
    marginBottom: 16,
    textAlign: 'center',
    color: COLORS.white,
  },
  sectionTitle: {
    fontWeight: 500,
    fontSize: TYPOGRAPHY.size.sm,
    marginBottom: 8,
    color: COLORS.white,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    columnGap: 6,
    rowGap: 8,
    marginTop: 8, // Reduced margin
    marginBottom: 0, // Remove bottom margin
    flexWrap: 'nowrap',
  },
  inputContainer: {
    marginBottom: 16,
  },
  walletInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    borderRadius: 12,
    backgroundColor: COLORS.lighterBackground,
    overflow: 'hidden',
  },
  walletInput: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    fontSize: TYPOGRAPHY.size.sm,
    backgroundColor: 'transparent',
    color: COLORS.white,
    minHeight: 48,
  },
  pasteButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#4ECDC4',
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginRight: 4,
    marginVertical: 4,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pasteButtonText: {
    color: '#4ECDC4',
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
  },

  label: {
    fontWeight: 500,
    marginTop: 8,
    marginBottom: 8,
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.white,
  },
  inputError: {
    borderColor: COLORS.errorRed,
  },
  errorText: {
    color: COLORS.errorRed,
    fontSize: TYPOGRAPHY.size.xs,
    marginTop: 4,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 4,
    minHeight: 48,
    backgroundColor: COLORS.lightBackground,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  modalButtonText: {
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
    fontSize: TYPOGRAPHY.size.md,
  },
  presetButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  presetButton: {
    flex: 1,
    backgroundColor: COLORS.lightGrey,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignItems: 'center',
    marginHorizontal: 4,
  },
  presetButtonText: {
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
    fontSize: TYPOGRAPHY.size.md,
  },
  amountControlContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    borderRadius: 16,
    backgroundColor: COLORS.lightGrey,
    overflow: 'hidden',
  },
  controlButton: {
    width: 56,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlButtonText: {
    fontSize: 24,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
  },
  amountInput: {
    flex: 1,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
    fontSize: 20,
    textAlign: 'center',
    height: '100%',
  },
  amountDisplayContainer: {
    height: 56,
    borderRadius: 16,
    backgroundColor: COLORS.lightGrey,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  amountDisplay: {
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
    fontSize: 20,
    textAlign: 'center',
  },
  dragHandle: {
    width: 36,
    height: 5,
    backgroundColor: COLORS.borderDarkColor,
    borderRadius: 2.5,
    alignSelf: 'center',
    marginBottom: 16,
  },
  scrollContent: {
    paddingBottom: 4, // Further reduced padding to minimize space
  },
  commissionContainer: {
    backgroundColor: COLORS.darkerBackground,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  commissionText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xs,
    textAlign: 'center',
  },
  amountLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  maxButton: {
    backgroundColor: COLORS.lightGrey,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 28,
  },
  maxButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
  },
  tokenSelectorButton: {
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    borderRadius: 8,
    backgroundColor: COLORS.lighterBackground,
    padding: 12,
  },
  tokenSelectorContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tokenIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 12,
  },
  tokenIconPlaceholder: {
    backgroundColor: COLORS.lightGrey,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tokenIconText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
  },
  tokenInfo: {
    flex: 1,
  },
  tokenSymbol: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
    marginBottom: 2,
  },
  tokenName: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    marginBottom: 2,
  },
  tokenBalance: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
  },
  tokenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lightGrey,
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  changeTokenButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#4ECDC4',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  changeTokenText: {
    color: '#4ECDC4',
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
  },

  // Enhanced Status Display Styles (matching SwapComponents exactly)
  compactStatusContainer: {
    backgroundColor: COLORS.lightBackground,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginVertical: 16,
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
    marginRight: 12,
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
    marginRight: 12,
  },
  compactStatusPrimary: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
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
    gap: 4,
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
  errorTextDisplay: {
    color: COLORS.errorRed,
    fontSize: TYPOGRAPHY.size.sm,
    textAlign: 'center',
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.medium),
  },

  // Keypad Styles (matching modal colors)
  keypadContainer: {
    backgroundColor: COLORS.lighterBackground,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 20,
    borderTopWidth: 1,
    borderColor: COLORS.borderDarkColor,
    marginTop: 4, // Even more minimal spacing
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
    alignItems: 'center',
  },
  keypadButton: {
    width: 60,
    height: 45,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 22,
    backgroundColor: COLORS.lightBackground,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  keypadButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.xl,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.medium),
  },
  keypadActionButton: {
    width: 60,
    height: 45,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: '#4ECDC4' + '20', // Using the same teal color with transparency
    borderWidth: 1,
    borderColor: '#4ECDC4',
  },
  keypadActionButtonText: {
    color: '#4ECDC4',
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
  },
  keypadActionButtonDisabled: {
    backgroundColor: COLORS.greyDark + '20',
    borderColor: COLORS.greyDark,
    opacity: 0.5,
  },
  keypadActionButtonTextDisabled: {
    color: COLORS.greyDark,
  },

  // New Compact Layout Styles
  topSection: {
    flexDirection: 'row',
    gap: 1,
    marginBottom: 16,
    height: 62, // Exact height from specs
  },
  
  // Compact Token Dropdown Styles
  compactTokenDropdown: {
    backgroundColor: COLORS.bgBlue,
    borderRadius: 12,
    borderWidth: 0.86,
    borderColor: COLORS.borderDarkColor,
    paddingTop: 12,
    paddingRight: 16,
    paddingBottom: 12,
    paddingLeft: 16,
    flexDirection: 'row',
    alignItems: 'center',
    width: 154,
    height: 62,
    marginRight: 0,
  },
  compactTokenIcon: {
    width: 40,
    height: 40,
    borderRadius: 40,
    marginRight: 8,
  },
  compactTokenIconPlaceholder: {
    backgroundColor: COLORS.lighterBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  compactTokenIconText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
  },
  compactTokenInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  compactTokenNameRow: {
    marginBottom: 2,
  },
  compactTokenSymbolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start', // Don't stretch across full width
  },
  compactTokenSymbol: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
  },
  compactTokenArrow: {
    marginLeft: 4,
  },
  compactTokenArrowText: {
    color: COLORS.greyMid,
    fontSize: 8,
  },
  compactTokenBalance: {
    color: COLORS.greyMid,
    fontSize: 12,
  },

  // Compact Amount Input Section Styles
  compactAmountSection: {
    marginLeft: 10,
    width: 204,
    height: 62,
  backgroundColor : COLORS.bgBlueLight,
  borderRadius : 12,
  },
  compactAmountHeader: {
    // Remove this - Amount label will be inside container
  },
  compactAmountLabel: {
    color: COLORS.greyMid,
    fontSize: 12,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.medium),
    marginBottom: 1,
  },
  compactAmountInputContainer: {
    backgroundColor: COLORS.darkerBackground,
    borderRadius: 12,
    borderWidth: 0.86,
    borderColor: COLORS.borderDarkColor,
    paddingTop: 6,
    paddingRight: 16,
    paddingBottom: 6,
    paddingLeft: 16,
    width: 204,
    height: 62,
    justifyContent: 'space-between',
  },
  compactAmountInputDisplay: {
    color: COLORS.white,
    fontSize: 22,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
  },
  compactUsdEquivalent: {
    color: COLORS.greyMid,
    fontSize: 12,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.medium),
  },
  compactAmountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  // Balance Notification Styles
  balanceNotification: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  balanceNotificationError: {
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
    borderColor: 'rgba(255, 59, 48, 0.3)',
  },
  balanceNotificationWarning: {
    backgroundColor: 'rgba(255, 193, 7, 0.1)',
    borderColor: 'rgba(255, 193, 7, 0.3)',
  },
  balanceNotificationInfo: {
    backgroundColor: 'rgba(58, 193, 225, 0.1)',
    borderColor: 'rgba(58, 193, 225, 0.3)',
  },
  balanceNotificationText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.medium),
    textAlign: 'center',
  },

  // Legacy styles (keeping for backward compatibility)
  tokenDropdown: {
    backgroundColor: COLORS.darkerBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    flex: 0.4,
    marginRight: 6,
  },
  tokenDropdownIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 12,
  },
  tokenDropdownIconPlaceholder: {
    backgroundColor: COLORS.lighterBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tokenDropdownIconText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
  },
  tokenDropdownContent: {
    flex: 1,
  },
  tokenDropdownSymbol: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.semiBold),
    marginBottom: 2,
  },
  tokenDropdownBalance: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
  },
  tokenDropdownArrow: {
    marginLeft: 8,
  },
  tokenDropdownArrowText: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
  },
  amountInputSection: {
    flex: 0.6,
    marginLeft: 6,
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgBlueLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  amountHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  amountLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.medium),
  },
  amountInputContainer: {
    backgroundColor: COLORS.darkerBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flex: 1,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  amountInputDisplay: {
    color: COLORS.white,
    fontSize: 28,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
  },
  usdEquivalent: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.medium),
  },

  // Address Section Styles
  addressSection: {
    marginBottom: 20,
  },
  addressLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    marginBottom: 8,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.medium),
  },
  addressInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgBlueLight,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    overflow: 'hidden',
    minHeight: 52,
  },
  addressDisplayContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.darkerBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    padding: 16,
    minHeight: 52,
  },
  addressDisplayText: {
    flex: 1,
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
  },
  addressClearButton: {
    marginLeft: 12,
    padding: 4,
  },
  addressInput: {
    flex: 1,
    padding: 16,
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    backgroundColor: 'transparent',
    minHeight: 52,
  },
  addressButtons: {
    flexDirection: 'row',
    marginRight: 8,
    gap: 8,
  },
  addressActionButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    // backgroundColor: COLORS.lightBackground,
    justifyContent: 'center',
    alignItems: 'center',
    // borderWidth: 1,
    // borderColor: COLORS.borderDarkColor,
  },

  // Single Send Button
  singleSendButton: {
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    marginBottom: 20,
  },
  singleSendButtonText: {
    color: COLORS.background,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
  },

  // New Keypad Styles (4x4 grid layout matching the image)
  newKeypadContainer: {
    position: 'absolute',
    bottom: 0,
    left: -24, // Offset the content padding
    right: -24, // Offset the content padding
    height: 360, // Increased height to accommodate slider
    backgroundColor: 'transparent',
    paddingTop: 12,
    paddingBottom: 36,
    paddingHorizontal: 20,
    justifyContent: 'flex-end', // Align content to bottom
    alignItems: 'center',
    zIndex: 1000, // Ensure it's above other content
  },
  sliderContainer: {
    width: '100%',
    paddingHorizontal: 16,
    marginBottom: 20,
    zIndex: 1001,
  },
  newKeypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    width: '100%',
    paddingHorizontal: 12,
  },
  newKeypadButton: {
    width: 77.75,
    height: 56,
    borderRadius: 12,
    paddingTop: 12,
    paddingBottom: 12,
    // backgroundColor: COLORS.darkerBackground,
    // borderWidth: 1,
    // borderColor: COLORS.borderDarkColor,
    justifyContent: 'center',
    alignItems: 'center',
  },
  newKeypadButtonText: {
    color: COLORS.white,
    fontSize: 26,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
  },
  newKeypadActionButton: {
    width: 77.75,
    height: 56,
    borderRadius: 12,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: COLORS.bgBlueLight,
    // borderWidth: 1,
    // borderColor: COLORS.brandPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  newKeypadActionButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.fontWeightToString(TYPOGRAPHY.bold),
  },
  newKeypadActionButtonDisabled: {
    backgroundColor: COLORS.greyDark + '20',
    borderColor: COLORS.greyDark,
    opacity: 0.5,
  },
  newKeypadActionButtonTextDisabled: {
    color: COLORS.greyDark,
  },
});
