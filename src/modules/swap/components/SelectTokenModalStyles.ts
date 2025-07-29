import { StyleSheet, Dimensions, Platform } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const { height, width } = Dimensions.get('window');

export const styles = StyleSheet.create({
  // Background parallax effect
  backgroundParallax: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.background,
    zIndex: -1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    flex: 1,
  },
  keyboardAvoidingView: {
    flex: 0,
  },
  modalContainer: {
    backgroundColor: COLORS.lightBackground,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    maxHeight: height * 0.95,
    minHeight: height * 0.85,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: -8,
    },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 20,
  },
  // Enhanced drawer handle with container
  drawerHandleContainer: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerHandle: {
    width: 40,
    height: 4,
    backgroundColor: COLORS.greyMid,
    borderRadius: 2,
    opacity: 0.6,
  },
  // Enhanced modal header
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 16,
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.white,
    letterSpacing: -0.5,
  },
  modalCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.darkerBackground,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  // Enhanced search container
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.darkerBackground,
    marginHorizontal: 24,
    marginBottom: 20,
    paddingHorizontal: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    height: 52,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  searchIcon: {
    marginRight: 12,
    opacity: 0.7,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: COLORS.white,
    padding: 0,
    fontWeight: '500',
  },
  clearButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.greyMid + '40',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  // List styling
  listContentContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    flexGrow: 1, // Ensure content container grows to fill available space
  },
  // Enhanced token item
  tokenItem: {
    backgroundColor: 'transparent',
    borderRadius: 16,
    marginHorizontal: 4,
    marginVertical: 3,
    overflow: 'hidden',
  },
  tokenItemContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: COLORS.darkerBackground + '60',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor + '80',
  },
  tokenItemPressed: {
    backgroundColor: COLORS.brandPrimary + '20',
    borderColor: COLORS.brandPrimary + '40',
    transform: [{ scale: 0.98 }],
  },
  tokenItemDisabled: {
    backgroundColor: COLORS.greyMid + '20',
    borderColor: COLORS.errorRed + '60',
    borderWidth: 2,
    opacity: 0.7,
  },
  disabledOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 59, 48, 0.15)',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Enhanced token logo
  tokenLogo: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.lightBackground,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.borderDarkColor,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  tokenLogoText: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 16,
  },
  // Enhanced text container
  tokenTextContainer: {
    marginLeft: 16,
    flex: 1,
    justifyContent: 'center',
  },
  tokenMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  tokenSymbol: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.white,
    letterSpacing: -0.3,
  },
  tokenPrice: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.greyLight,
  },
  tokenSecondRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tokenName: {
    fontSize: 14,
    color: COLORS.greyMid,
    fontWeight: '500',
    flex: 1,
    marginRight: 8,
  },
  tokenChange: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden',
  },
  // Loading states
  loadingContainer: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: COLORS.greyMid,
    fontWeight: '500',
  },
  // Empty state
  emptyContainer: {
    paddingVertical: 80,
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyIcon: {
    marginBottom: 16,
    opacity: 0.6,
  },
  emptyText: {
    fontSize: 16,
    color: COLORS.greyMid,
    textAlign: 'center',
    lineHeight: 24,
    fontWeight: '500',
  },
  emptySubtext: {
    fontSize: 14,
    color: COLORS.greyMid + '80',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  // Footer loading
  loadingFooter: {
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Skeleton loader
  tokenSkeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 20,
    marginHorizontal: 4,
    marginVertical: 3,
    backgroundColor: COLORS.darkerBackground + '40',
    borderRadius: 16,
  },
  // Enhanced selection overlay
  selectionOverlay: {
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
  },
  selectionBlur: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
  },
  selectionTextContainer: {
    backgroundColor: COLORS.lightBackground,
    padding: 24,
    borderRadius: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    width: '80%',
    maxWidth: 300,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 10,
  },
  selectionText: {
    color: COLORS.white,
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 16,
    fontWeight: '600',
    lineHeight: 22,
  },
  // Popular tokens header
  favoriteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: COLORS.darkerBackground + '40',
    marginHorizontal: 4,
    borderRadius: 12,
    marginBottom: 8,
  },
  favoriteHeaderText: {
    color: COLORS.greyLight,
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
    letterSpacing: 0.2,
  },
  // Separator
  separator: {
    height: 1,
    backgroundColor: COLORS.borderDarkColor + '60',
    marginHorizontal: 20,
    marginVertical: 8,
  },
  // Performance optimizations
  flatListContainer: {
    flex: 1, // Take all available vertical space
  },
  // Accessibility
  accessibilityLabel: {
    position: 'absolute',
    left: -10000,
    width: 1,
    height: 1,
    overflow: 'hidden',
  },
}); 