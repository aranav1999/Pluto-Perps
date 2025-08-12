import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const styles = StyleSheet.create({
  container: {
    gap: 12,
    paddingHorizontal: 16,
  },
  header: {
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: TYPOGRAPHY.size.lg,
    fontFamily: TYPOGRAPHY.fontFamily,
    fontWeight: '700',
    color: COLORS.white,
  },
  card: {
    backgroundColor: COLORS.bgBlueLight,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  label: {
    fontSize: TYPOGRAPHY.size.sm,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.greyMid,
    fontWeight: '500',
  },
  value: {
    fontSize: TYPOGRAPHY.size.md,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.white,
    fontWeight: '600',
    textAlign: 'right',
  },
  marketInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  marketIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  sideContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    justifyContent: 'flex-end',
  },
  disclaimer: {
    marginTop: 8,
    fontSize: TYPOGRAPHY.size.xs,
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.accessoryDarkColor,
    textAlign: 'center',
  },
  buttons: {
    marginTop: 16,
    width: '100%',
  },
  btn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.bgBlue,
    backgroundColor: COLORS.bgBlue,
    color: COLORS.white,
  },
  btnCancel: {
    backgroundColor: COLORS.lighterBackground,
    borderColor: COLORS.borderDarkColor,
  },
  btnConfirm: {
    backgroundColor: COLORS.bgBlue,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  btnText: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontFamily: TYPOGRAPHY.fontFamily,
    fontWeight: '600',
  },
});

export default styles;


