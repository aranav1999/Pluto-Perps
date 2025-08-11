import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const styles = StyleSheet.create({
  controlsContainer: {
    padding: 16,
    paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: COLORS.backgroundHomeScreen,
  },
  // Compact Header Styles
  compactHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionTitle: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
  },
  balanceSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  balanceLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  balanceAmount: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  balanceAmountClickable: {
    color: COLORS.brandPrimary,
  },
  shimmerBalance: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  shimmerText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    opacity: 0.6,
  },
  shimmerContainer: {
    width: 45,
    height: 14,
    borderRadius: 6,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shimmerBase: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 6,
  },
  shimmerOverlay: {
    position: 'absolute',
    top: 0,
    left: -30,
    width: 30,
    height: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    transform: [{skewX: '-20deg'}],
  },
  syncingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  syncingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.brandPrimary,
    opacity: 0.8,
  },
  syncingText: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
    opacity: 0.8,
  },
  // Compact Input Row Styles
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  inputWrapper: {
    flex: 1,
  },
  compactInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    paddingHorizontal: 12,
    paddingVertical: 8,
    height: 40,
  },
  compactCurrencySymbol: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    marginRight: 6,
  },
  compactAmountInput: {
    flex: 1,
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    padding: 0,
    margin: 0,
    height: 24,
  },
  clearButton: {
    marginLeft: 6,
  },
  // Inline Quick Actions
  inlineQuickActions: {
    flexDirection: 'row',
    gap: 6,
  },
  compactQuickButton: {
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    paddingHorizontal: 10,
    paddingVertical: 8,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 50,
  },
  activeQuickButton: {
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  compactQuickButtonInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactQuickText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  activeQuickText: {
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  // Status Messages
  statusMessage: {
    marginTop: -3,
    marginLeft: 4,
  },
  errorText: {
    color: '#FF3B30',
    fontSize: TYPOGRAPHY.size.sm,
  },
  errorMessageContainer: {
    // Simple container for error text (same as previous Animated.View)
  },
  // Deposit Button Styles
  depositButton: {
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 4,
  },
  depositButtonGradient: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  depositButtonText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  percentageText: {
    color: COLORS.brandPrimary,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  placeholderText: {
    color: COLORS.errorRed,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  // Remove old loading styles
  // Legacy styles (keeping for compatibility)
  placeOrderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  headerLeftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerRightSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  placeOrderTitle: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: '600',
  },
  orderAmount: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: '600',
  },
  availableBalanceLabel: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  availableBalanceValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  balanceValueClickable: {
    color: COLORS.brandPrimary,
    textDecorationLine: 'underline',
  },
  // Input Section Styles
  inputSection: {
    marginBottom: 24,
  },
  inputLabelContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  inputLabel: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  quickActionButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  quickActionButton: {
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    overflow: 'hidden',
  },
  activeQuickActionButton: {
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  quickActionButtonInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  activeQuickActionText: {
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.semiBold,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    paddingHorizontal: 16,
    paddingVertical: 4,
    minHeight: 56,
    position: 'relative',
  },
  inputContainerFocused: {
    borderColor: COLORS.brandPrimary,
    backgroundColor: COLORS.brandPrimaryLight,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: {
      width: 0,
      height: 0,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  inputContainerError: {
    borderColor: '#FF3B30',
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
  },
  currencySymbol: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.medium,
    marginRight: 8,
  },
  amountInput: {
    flex: 1,
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.medium,
    padding: 0,
    margin: 0,
  },
  inputError: {
    color: '#FF3B30',
  },
  errorContainer: {
    marginTop: 8,
    marginLeft: 4,
  },
  percentageIndicator: {
    marginTop: 8,
    marginLeft: 4,
  },
  // Fixed Slider Action Controls (positioned outside scroll view)
  fixedSliderWrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 35,
    borderTopRightRadius: 35,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
    borderLeftColor: 'rgba(255, 255, 255, 0.05)',
    borderRightColor: 'rgba(255, 255, 255, 0.05)',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: -4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 1000,
    paddingBottom: 26,
  },
  sliderContainer: {
    paddingVertical: 6,
    paddingHorizontal: 0,
    paddingBottom: 8, // Reduced to minimize gap with tab bar; further reduced dynamically when keyboard opens
    alignItems: 'center',
    width: '100%',
  },
  sliderTrack: {
    width: '100%',
    height: 60,
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 100,
    borderWidth: 0,
    borderTopWidth: 2,
    borderBottomWidth: 2,
    borderColor: COLORS.borderDarkColor,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  longProgressTrack: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(52, 199, 89, 0.3)',
    borderRadius: 0,
  },
  shortProgressTrack: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 59, 48, 0.3)',
    borderRadius: 0,
  },
  sliderLabels: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 32,
    zIndex: 1,
  },
  longLabel: {
    flex: 1,
    alignItems: 'flex-start',
  },
  longLabelText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    opacity: 0.8,
  },
  centerDivider: {
    width: 1,
    height: 40,
    backgroundColor: COLORS.borderDarkColor,
    opacity: 0.5,
  },
  shortLabel: {
    flex: 1,
    alignItems: 'flex-end',
  },
  shortLabelText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    opacity: 0.8,
  },
  sliderHandle: {
    position: 'absolute',
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderColor: COLORS.brandPrimaryBorder,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
    zIndex: 10,
    overflow: 'hidden',
  },
  sliderHandleDisabled: {
    opacity: 0.5,
  },
  sliderHandleGradient: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 22,
  },
  sliderHandleText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  sliderInstructions: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
    textAlign: 'center',
    marginTop: 16,
    opacity: 0.8,
  },
  // Enhanced slider styles
  sliderTrackGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 100,
  },
  progressGradient: {
    width: '100%',
    height: '100%',
    borderRadius: 0,
  },
  centerSection: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  dogAnimation: {
    width: 46,
    height: 46,
  },
  liquidContainer: {
    width: '100%',
    height: '100%',
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 25,
  },
  liquidBlob: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    top: -25,
    left: -25,
  },
  liquidGradient: {
    width: '100%',
    height: '100%',
    borderRadius: 50,
  },
  liquidGlow: {
    transform: [{scale: 1.2}],
    opacity: 0.6,
  },
  liquidOverlay: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    borderRadius: 25,
    top: 0,
    left: 0,
  },
  handleGlowEffect: {
    position: 'absolute',
    top: -5,
    left: -5,
    right: -5,
    bottom: -5,
    borderRadius: 30,
    zIndex: -1,
  },
  instructionContainer: {
    alignItems: 'center',
    marginTop: 16,
  },
  // Gradient overlay styles for sliding feedback
  gradientOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: '95%', // Maximum coverage to reach extremely close to slider circle
    borderRadius: 100,
  },
  leftGradientOverlay: {
    left: 0,
  },
  rightGradientOverlay: {
    right: 0,
  },
  gradientOverlayInner: {
    width: '100%',
    height: '100%',
    borderRadius: 100,
  },
  // Shimmering double arrow indicators
  shimmerArrow: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 15,
    width: 40,
    height: 60,
  },
  shimmerArrowLeft: {
    left: '32%',
  },
  shimmerArrowRight: {
    right: '32%',
  },
  shimmerArrowText: {
    fontSize: 20,
    fontWeight: '400',
    lineHeight: 20,
    textAlign: 'center',
  },
  shimmerArrowTextShort: {
    color: '#FF3B30',
  },
  shimmerArrowTextLong: {
    color: COLORS.successGreen,
  },
});

export default styles; 