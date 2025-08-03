import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  tabContainer: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: '18%',
    gap: 3,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
  },
  activeTab: {
    backgroundColor: COLORS.lighterBackground,
  },
  inactiveTab: {
    backgroundColor: 'transparent',
  },
  tabIcon: {
    marginRight: 8,
  },
  tabText: {
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: TYPOGRAPHY.weights.medium,
    color: COLORS.greyMid,
  },
  activeTabText: {
    color: COLORS.brandPrimary,
    fontWeight: TYPOGRAPHY.weights.bold,
  },
  skeletonContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingTop: 2, 
  },
  skeletonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lighterBackground,
    borderRadius: 12,
    padding: 16,
    marginVertical: 6,
  },
  skeletonIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.greyBorderdark,
    marginRight: 14,
  },
  skeletonContent: {
    flex: 1,
    marginRight: 8,
  },
  skeletonTitle: {
    width: '70%',
    height: 16,
    backgroundColor: COLORS.greyBorderdark,
    borderRadius: 8,
    marginBottom: 8,
  },
  skeletonSubtitle: {
    width: '40%',
    height: 12,
    backgroundColor: COLORS.greyBorderdark,
    borderRadius: 6,
  },
  skeletonAmount: {
    alignItems: 'flex-end',
  },
  skeletonAmountText: {
    width: 60,
    height: 16,
    backgroundColor: COLORS.greyBorderdark,
    borderRadius: 8,
    marginBottom: 4,
  },
  skeletonSymbol: {
    width: 30,
    height: 12,
    backgroundColor: COLORS.greyBorderdark,
    borderRadius: 6,
  },
  emptyStateContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: '70%',
  },
  emptyStateImage: {
    width: 70,
    height: 70,
    marginBottom: 18,
  },
  emptyStateTitle: {
    fontSize: TYPOGRAPHY.size.xxl,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyStateDescription: {
    fontSize: TYPOGRAPHY.size.xs,
    color: COLORS.greyMid,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 16,
  },
  perpsEmptyStateContainer: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 60,
  },
  perpsEmptyStateContent: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    maxHeight: 400,
  },
  perpsEmptyStateIcon: {
    marginBottom: 24,
    opacity: 0.6,
  },
  perpsEmptyStateTitle: {
    fontSize: 24,
    fontWeight: TYPOGRAPHY.weights.bold,
    color: COLORS.white,
    marginBottom: 12,
    textAlign: 'center',
  },
  perpsEmptyStateDescription: {
    fontSize: 16,
    color: COLORS.greyMid,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 32,
    paddingHorizontal: 16,
  },
  actionButton: {
    backgroundColor: COLORS.brandPrimary,
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 16,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  actionButtonText: {
    color: COLORS.background,
    fontSize: 16,
    fontWeight: TYPOGRAPHY.weights.bold,
    textAlign: 'center',
  },
  emptyStateScrollContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
});