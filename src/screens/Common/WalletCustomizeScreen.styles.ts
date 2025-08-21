import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.backgroundHomeScreen,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 40,
    paddingBottom: 10,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: COLORS.greyMid,
    fontFamily: TYPOGRAPHY.fontFamily,
    textAlign: 'center',
  },
  previewSection: {
    marginBottom: 22,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.white,
    fontFamily: TYPOGRAPHY.fontFamily,
    marginBottom: 6,
  },
  previewCard: {
    backgroundColor: COLORS.drawerBg,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  walletCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(20,20,20,1)', // dark glass base
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
    position: 'relative',
  },
  walletCircleInner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 40,
    backgroundColor: 'rgba(29,29,29,0.2)', // subtle inner dark layer
    overflow: 'hidden',
  },
  walletBgGradientBottom: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 40,
    pointerEvents: 'none',
  },
  walletBgGradientTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 40,
    pointerEvents: 'none',
  },
  walletShineDiagonal: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 40,
    pointerEvents: 'none',
  },
  walletEmoji: {
    fontSize: 36,
    zIndex: 2,
  },
  walletNamePreview: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.white,
    fontFamily: TYPOGRAPHY.fontFamily,
    marginBottom: 8,
    textAlign: 'center',
  },
  walletAddressPreview: {
    fontSize: 14,
    color: COLORS.greyMid,
    fontFamily: TYPOGRAPHY.fontFamily,
    textAlign: 'center',
  },
  section: {
    marginBottom: 22,
  },
  emojiSection: {
    marginBottom: 20,
    flex: 1,
  },
  nameInput: {
    backgroundColor: COLORS.drawerBg,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: COLORS.white,
    fontFamily: TYPOGRAPHY.fontFamily,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  searchContainer: {
    marginBottom: 16,
  },
  searchInput: {
    backgroundColor: COLORS.lightBackground,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: COLORS.white,
    fontFamily: TYPOGRAPHY.fontFamily,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  categoriesContainer: {
    marginBottom: 16,
  },
  categoryButton: {
    backgroundColor: COLORS.drawerBg,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  activeCategoryButton: {
    backgroundColor: COLORS.bgBlue,
    borderColor: COLORS.brandPrimary,
  },
  categoryText: {
    fontSize: 14,
    color: COLORS.white,
    fontFamily: TYPOGRAPHY.fontFamily,
    fontWeight: '600',
  },
  activeCategoryText: {
    color: COLORS.brandBlue,
  },
  emojiGridContainer: {
    backgroundColor: COLORS.drawerBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
    height: 'auto', // Fixed height for consistent scrollable area - shows about 4 rows
  },
  emojiGrid: {
    padding: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  emojiButton: {
    width: '11.5%', // Slightly smaller to fit 8 per row with margins
    aspectRatio: 1,
    backgroundColor: 'transparent',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    marginRight: '1%', // Small margin between buttons
  },
  selectedEmojiButton: {
    backgroundColor: COLORS.brandPrimary,
    borderWidth: 1,
    borderColor: COLORS.brandPrimary,
    transform: [{ scale: 1.1 }],
  },
  emojiText: {
    fontSize: 24,
  },
  saveButtonContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    paddingTop: 20,
  },
  saveButton: {
    backgroundColor: COLORS.neonGreen,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 24,
    alignItems: 'center',
    shadowColor: COLORS.brandPrimary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  saveButtonDisabled: {
    backgroundColor: COLORS.greyMid,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.background,
    fontFamily: TYPOGRAPHY.fontFamily,
  },

}); 