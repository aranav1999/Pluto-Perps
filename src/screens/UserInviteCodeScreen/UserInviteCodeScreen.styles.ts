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
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 4,
  },
  shareText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
    fontFamily: TYPOGRAPHY.fontFamily,
  },
  usedButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 4,
  },
  usedButtonText: {
    color: COLORS.textHint,
    fontSize: 16,
    fontWeight: '600',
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
    color: COLORS.greyMid, 
    fontSize: 16, 
    fontFamily: TYPOGRAPHY.fontFamily ,
    paddingBottom: 6,
  },
  generateButtonDisabled: {
    opacity: 0.6,
  },
  copyButton: {
    padding: 6,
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
    backgroundColor: 'rgba(1, 42, 64, 0.6)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  instructionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  instructionsTitle: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.white,
  },
  instructionsDescription: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.white,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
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
  codeSection: {
    flex: 1,
    alignItems: 'flex-start',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 4,
  },
  codeContainer: {
    flexDirection: 'row',
    gap: 4,
    flexWrap: 'nowrap',
    marginTop: 0,
  },
  codeBox: {
    width: 20,
    height: 28,
    borderRadius: 5,
    backgroundColor: COLORS.neonGreenBg,
    borderWidth: 0.4,
    borderColor: COLORS.neonGreen,
    justifyContent: 'center',
    alignItems: 'center',
  },
  codeChar: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 16,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
  },
  disabledCodeBox: {
    backgroundColor: COLORS.lightBackground,
    borderColor: COLORS.textHint,
  },
  disabledCodeChar: {
    color: COLORS.textHint,
  },
});