import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 40, // Increased padding to prevent header overlap
    paddingBottom: 120, // Add space for fixed save button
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
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.white,
    fontFamily: TYPOGRAPHY.fontFamily,
    marginBottom: 16,
  },
  previewCard: {
    backgroundColor: COLORS.lightBackground,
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
    backgroundColor: COLORS.brandPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  walletEmoji: {
    fontSize: 36,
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
    marginBottom: 32,
  },
  nameInput: {
    backgroundColor: COLORS.lightBackground,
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
    marginBottom: 20,
  },
  categoryButton: {
    backgroundColor: COLORS.lightBackground,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  activeCategoryButton: {
    backgroundColor: COLORS.brandPrimary,
    borderColor: COLORS.brandPrimary,
  },
  categoryText: {
    fontSize: 14,
    color: COLORS.greyMid,
    fontFamily: TYPOGRAPHY.fontFamily,
    fontWeight: '600',
  },
  activeCategoryText: {
    color: COLORS.background,
  },
  emojiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  emojiButton: {
    width: '11.5%', // Slightly smaller to fit 8 per row with margins
    aspectRatio: 1,
    backgroundColor: COLORS.lightBackground,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    marginRight: '1%', // Small margin between buttons
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  selectedEmojiButton: {
    backgroundColor: COLORS.brandPrimary,
    borderColor: COLORS.brandPrimary,
    transform: [{ scale: 1.1 }],
  },
  emojiText: {
    fontSize: 24,
  },
  saveButton: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    backgroundColor: COLORS.brandPrimary,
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
  // Success overlay styles
  successOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  successCard: {
    backgroundColor: COLORS.lightBackground,
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    marginHorizontal: 40,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  successIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#22C55E',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  successIconText: {
    fontSize: 40,
    color: COLORS.white,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.white,
    fontFamily: TYPOGRAPHY.fontFamily,
    marginBottom: 8,
    textAlign: 'center',
  },
  successMessage: {
    fontSize: 16,
    color: COLORS.greyMid,
    fontFamily: TYPOGRAPHY.fontFamily,
    textAlign: 'center',
    lineHeight: 24,
  },
}); 