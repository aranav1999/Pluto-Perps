import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.backgroundHomeScreen,
  },
  scrollContainer: {
    flexGrow: 1,
    paddingBottom: 180, // Extra space for fixed trade slider
    marginTop: 110,
  },
  chartSection: {
    flex: 1,
    marginTop: 118,
    marginBottom: 10,
  },
  chartContainer: {
    height: 430,
    backgroundColor: COLORS.background,
    overflow: 'hidden',
  },
  timeframeContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 12,
  },
  timeframeScrollView: {
    flexGrow: 0,
  },
  timeframeButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 8,
    borderRadius: 8,
    backgroundColor: COLORS.lighterBackground,
    minWidth: 44,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  activeTimeframeButton: {
    backgroundColor: COLORS.brandPrimary,
    borderColor: COLORS.brandPrimary,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  timeframeButtonText: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: TYPOGRAPHY.weights.medium,
  },
  activeTimeframeButtonText: {
    color: COLORS.white,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
});

export default styles; 