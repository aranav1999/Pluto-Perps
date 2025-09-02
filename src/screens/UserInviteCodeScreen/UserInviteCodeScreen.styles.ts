import { StyleSheet, Platform } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

export const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: COLORS.backgroundHomeScreen 
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 12 : 8,
    paddingBottom: 8,
  },
  backButton: { 
    padding: 8 
  },
  headerTitle: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: '700',
    fontFamily: TYPOGRAPHY.fontFamily,
  },
  content: { 
    paddingHorizontal: 16, 
    gap: 14, 
    paddingTop: 8 
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: COLORS.drawerBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  rowLeft: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 12 
  },
  rowText: { 
    color: COLORS.white, 
    fontSize: 16, 
    fontFamily: TYPOGRAPHY.fontFamily 
  },
  generateButtonDisabled: {
    opacity: 0.6,
  },
  codeText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.brandPrimary,
    letterSpacing: 2,
    marginTop: 4,
  },
  copyButton: {
    padding: 8,
  },
  copiedText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.successGreen,
    marginTop: 2,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: COLORS.drawerBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.errorRed,
  },
  errorText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.errorRed,
    flex: 1,
    marginLeft: 12,
  },
  retryButton: {
    backgroundColor: COLORS.errorRed,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
  },
  instructionsRow: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: COLORS.drawerBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  instructionText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.regular,
    color: COLORS.textHint,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
    marginTop: 4,
  },
  disabledRow: {
    opacity: 0.5,
    backgroundColor: COLORS.lightBackground,
  },
  disabledText: {
    color: COLORS.textHint,
  },
  disabledCodeText: {
    color: COLORS.textHint,
  },
  usedText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.textHint,
    marginTop: 2,
  },
});