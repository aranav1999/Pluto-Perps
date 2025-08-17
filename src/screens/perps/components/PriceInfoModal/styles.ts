import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const styles = StyleSheet.create({
  modalContent: {
    backgroundColor: 'transparent', // Same as other components
    marginHorizontal: 16, // Consistent with other components
    marginVertical: 8,
    borderRadius: 12,
    overflow: 'hidden',
  },

  modalContentInner: {
    paddingVertical: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    backgroundColor: 'transparent',
    gap: 8,
  },
  infoRow: {
    width: '48%',
    marginBottom: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: COLORS.bgBlueLight, // Consistent with other component styling
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.bgBlueLight, // Consistent border color
  },
  infoLabel: {
    color: COLORS.greyDark, // Consistent with other label colors
    fontSize: TYPOGRAPHY.size.xs,
    marginBottom: 4,
    fontWeight: TYPOGRAPHY.weights.medium,
    letterSpacing: 0.2,
  },
  infoValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    lineHeight: 18,
    letterSpacing: 0.1,
  },
  infoRowHighlight: {
    backgroundColor: COLORS.lighterBackground,
    borderColor: COLORS.brandPrimary,
  },
});

export default styles; 