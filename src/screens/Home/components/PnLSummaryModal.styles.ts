import { StyleSheet, Dimensions } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  blurOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  confetti: {
    position: 'absolute',
    top: -50,
    left: -50,
    right: -50,
    bottom: -50,
    zIndex: 15,
    pointerEvents: 'none',
  },
  cardContainer: {
    width: SCREEN_WIDTH * 0.9,
    // Match image aspect ratio (height = width * 3/4)
    height: SCREEN_WIDTH * 0.9 * 0.75,
    borderRadius: 20,
    overflow: 'hidden',
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 10},
    shadowOpacity: 0.5,
    shadowRadius: 20,
  },
  cardContainerCapture: {
    elevation: 0,
    shadowOpacity: 0,
    backgroundColor: 'transparent',
    borderRadius: 0, // Square corners for capture to avoid white borders
    margin: 0,
    padding: 0,
    overflow: 'hidden', // Crop any excess content
    height: SCREEN_WIDTH * 0.9 * 0.69, // Aggressively reduce height to completely eliminate the line
  },
  card: {
    flex: 1,
    padding: 18,
    paddingTop: 25,
    paddingBottom: 30,
    borderRadius: 20,
    position: 'relative',
    justifyContent: 'flex-start',
  },
  cardCapture: {
    borderRadius: 0, // Square corners for capture
    backgroundColor: 'transparent',
  },
  cardBackgroundImage: {
    borderRadius: 20,
    resizeMode: 'cover',
  },
  cardBackgroundImageCapture: {
    borderRadius: 0,
    resizeMode: 'cover',
  },
  closeButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
  },
  shareButton: {
    position: 'absolute',
    top: 12,
    right: 52,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
  },
  header: {
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  tokenContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tokenImageContainer: {
    width: 35,
    height: 35,
    borderRadius: 17.5,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  tokenImage: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  tokenImagePlaceholder: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.brandPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tokenImageText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '700',
  },
  tokenSymbol: {
    color: 'white',
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  pnlContainer: {
    alignItems: 'flex-start',
    marginBottom: 6,
    marginTop: 0,
  },
  pnlRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginLeft: 4,
  },
  pnlPercentage: {
    fontSize: 48,
    fontWeight: '900',
    letterSpacing: -2,
    textAlign: 'left',
    textShadowColor: 'rgba(0, 0, 0, 0.5)',
    textShadowOffset: {width: 0, height: 2},
    textShadowRadius: 4,
  },
  pnlValue: {
    fontSize: 48,
    fontWeight: '700',
    letterSpacing: -1.5,
    textAlign: 'left',
    textShadowColor: 'rgba(0, 0, 0, 0.2)',
    textShadowOffset: {width: 0, height: 2},
    textShadowRadius: 12,
  },
  priceDetails: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
    marginTop: 2,
    marginLeft: -4,
    marginBottom: 0,
    paddingHorizontal: 0,
  },
  priceColumn: {
    flexGrow: 0,
    alignItems: 'flex-start',
    marginRight: 26,
  },
  priceLabel: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 2,
  },
  priceValue: {
    color: 'white',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoImage: {
    width: 28,
    height: 28,
    marginRight: 8,
  },
  brandTextContainer: {
    justifyContent: 'center',
  },
  brandTitle: {
    color: 'white',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 18,
  },
  brandSubtitle: {
    color: '#00BFFF',
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 13,
  },
  qrContainer: {
    alignItems: 'center',
  },
  qrCode: {
    width: 50,
    height: 50,
    borderRadius: 6,
    backgroundColor: 'white',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 3,
  },
  swipeIndicator: {
    position: 'absolute',
    bottom: 5,
    left: '50%',
    marginLeft: -15,
    alignItems: 'center',
  },
  swipeHandle: {
    width: 30,
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
    borderRadius: 1.5,
  },
});