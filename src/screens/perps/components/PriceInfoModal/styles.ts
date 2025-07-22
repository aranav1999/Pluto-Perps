import { StyleSheet, Dimensions } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(6, 16, 23, 0.75)', // Using COLORS.darkerBackground with transparency
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 110,
    paddingRight: 20,
  },
  modalContent: {
    borderRadius: 16,
    width: Dimensions.get('window').width * 0.86,
    elevation: 20,
    shadowColor: COLORS.black,
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 0.3,
    shadowRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: 'rgba(58, 193, 225, 0.05)', // Subtle glass background
  },
  modalBlurView: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
    backgroundColor: 'transparent',
  },
  modalGradient: {
    borderRadius: 20,
    position: 'relative',
  },
  modalSharpShine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    pointerEvents: 'none',
  },
  modalShineContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
    pointerEvents: 'none',
  },
  modalShineGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
    opacity: 0.8,
  },
  modalContentInner: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    backgroundColor: 'transparent',
    borderRadius: 16,
    gap: 3,
  },
  infoRow: {
    width: '48%',
    marginBottom: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.02)', // Very subtle background
    borderRadius: 8,
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  infoLabel: {
    color: COLORS.accessoryDarkColor,
    fontSize: TYPOGRAPHY.size.xs,
    marginBottom: 3,
    fontWeight: '500',
    letterSpacing: 0.3,
    textTransform: 'uppercase' as 'uppercase',
    opacity: 0.8,
  },
  infoValue: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.sm,
    fontWeight: '600',
    lineHeight: 16,
    letterSpacing: 0.2,
  },
  // Additional enhancement styles
  modalBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    pointerEvents: 'none',
  },
  infoRowHighlight: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderColor: `${COLORS.brandPrimary}40`,
  },
});

export default styles; 