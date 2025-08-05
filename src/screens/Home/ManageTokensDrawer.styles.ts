import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

export const styles = StyleSheet.create({
  subtitleContainer: {
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
  },
  subtitle: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    textAlign: 'center',
    opacity: 0.8,
  },
  tokenList: {
    flex: 1,
    paddingTop: 8,
  },
  tokenItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDarkColor,
    backgroundColor: 'transparent',
  },
  tokenLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  tokenIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 16,
  },
  tokenIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  tokenIconPlaceholder: {
    width: '100%',
    height: '100%',
    borderRadius: 22,
    backgroundColor: COLORS.brandPurpleBg,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  tokenIconText: {
    color: COLORS.brandPrimary,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  tokenInfo: {
    flex: 1,
  },
  tokenNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  tokenName: {
    fontSize: TYPOGRAPHY.size.md,
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    flex: 1,
  },
  tokenSymbol: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.brandPrimary,
    fontWeight: TYPOGRAPHY.weights.medium,
    backgroundColor: COLORS.brandPurpleBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  tokenBalance: {
    fontSize: TYPOGRAPHY.size.sm,
    color: COLORS.greyMid,
    marginTop: 2,
  },
}); 