import {StyleSheet, Dimensions} from 'react-native';
import COLORS from '../../../assets/colors';
import TYPOGRAPHY from '../../../assets/typography';

const {width: SCREEN_WIDTH, height: SCREEN_HEIGHT} = Dimensions.get('window');

const styles = StyleSheet.create({
  fullScreenContainer: {
    flex: 1,
    backgroundColor: COLORS.backgroundHomeScreen,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.backgroundHomeScreen,
    position: 'relative',
  },
  // Background styles - Show more of the bottom of background image
  backgroundContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: SCREEN_HEIGHT * 0.7, // Increased to show more of the bottom of the bg image
    zIndex: 0,
  },
  backgroundImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '100%',
    zIndex: 0,
  },
  backgroundImageStyle: {
    resizeMode: 'cover',
    transform: [{translateY: '0%'}],
    opacity: 1.0,
  },
  gradientOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  bottomFade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: SCREEN_HEIGHT * 0.25, // Same as HomeScreen (25% of screen)
        zIndex: 2,
  },
  // Twinkling Stars (removed star1 - top left)
  star: {
    position: 'absolute',
    zIndex: 1,
  },
  star2: {
    top: SCREEN_HEIGHT * 0.12,
    right: SCREEN_WIDTH * 0.25,
  },
  star3: {
    top: SCREEN_HEIGHT * 0.18,
    left: SCREEN_WIDTH * 0.75,
  },
  star4: {
    top: SCREEN_HEIGHT * 0.06,
    left: SCREEN_WIDTH * 0.65,
  },
  star5: {
    top: SCREEN_HEIGHT * 0.22,
    left: SCREEN_WIDTH * 0.35,
  },
  star6: {
    top: SCREEN_HEIGHT * 0.09,
    right: SCREEN_WIDTH * 0.45,
  },
  star7: {
    top: SCREEN_HEIGHT * 0.14,
    left: SCREEN_WIDTH * 0.2,
  },
  star8: {
    top: SCREEN_HEIGHT * 0.05,
    right: SCREEN_WIDTH * 0.15,
  },
  star9: {
    top: SCREEN_HEIGHT * 0.2,
    right: SCREEN_WIDTH * 0.65,
  },
  star10: {
    top: SCREEN_HEIGHT * 0.11,
    left: SCREEN_WIDTH * 0.45,
  },
  star11: {
    top: SCREEN_HEIGHT * 0.08,
    left: SCREEN_WIDTH * 0.25,
  },
  star12: {
    top: SCREEN_HEIGHT * 0.16,
    right: SCREEN_WIDTH * 0.35,
  },
  star13: {
    top: SCREEN_HEIGHT * 0.13,
    left: SCREEN_WIDTH * 0.55,
  },
  star14: {
    top: SCREEN_HEIGHT * 0.19,
    left: SCREEN_WIDTH * 0.15,
  },
  star15: {
    top: SCREEN_HEIGHT * 0.07,
    right: SCREEN_WIDTH * 0.55,
  },
  starDot: {
    width: 2,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.9)', // Brighter white core
    shadowColor: 'rgba(58, 193, 225, 0.8)', // Strong teal glow
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 20, // Larger glow for twinkling effect
    elevation: 5,
    // Multiple glow layers for realistic twinkling
    borderWidth: 1,
    borderColor: 'rgba(137, 234, 246, 0.6)',
  },
  headerContainer: {
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.32,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  // Enhanced text styles
  subtitleContainer: {
    alignItems: 'center',
    marginBottom: 12,
  },
  subtitleText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: '500',
    lineHeight: TYPOGRAPHY.lineHeight.xl,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    color: COLORS.brandBlue,
    textAlign: 'center',
    marginBottom: 6,
  },
  accentLine: {
    width: 30,
    height: 1,
    backgroundColor: COLORS.brandPrimary,
    borderRadius: 1,
  },
  descriptionText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: '400',
    lineHeight: TYPOGRAPHY.lineHeight.lg,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    color: COLORS.accessoryDarkColor,
    textAlign: 'center',
    maxWidth: SCREEN_WIDTH * 0.8,
  },
  gradient: {
    position: 'absolute',
    bottom: 0,
  },
  svgContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  splashTextContainer: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  smileFaceContainer: {
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.3,
    left: SCREEN_WIDTH * 0.6,
    paddingVertical: 10,
    paddingHorizontal: 30,
    shadowColor: COLORS.black,
    shadowOffset: {width: 0, height: 10},
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 1,
  },
  bottomButtonsContainer: {
    position: 'absolute',
    bottom: 120,
    width: '100%',
    alignItems: 'center',
  },
  loginButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '75%',
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.bgBlueLight,
    marginVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDarkColor,
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  buttonText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.md,
    fontWeight: '600',
    lineHeight: TYPOGRAPHY.lineHeight.md,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    marginLeft: 10,
    color: COLORS.greyMid,
  },
  buttonIcon: {
    marginRight: 8,
  },
  arrowCircle: {
    width: 40,
    height: 40,
    borderRadius: 50,
    backgroundColor: COLORS.lighterBackground,
    justifyContent: 'center',
    alignItems: 'center',
    right: -8,
  },
  arrowText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xxl,
    fontWeight: '900',
    color: COLORS.accessoryDarkColor,
    marginLeft: 2,
  },
  protectedByContainer: {
    position: 'absolute',
    bottom: 90,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  protectedByText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: '400',
    color: COLORS.greyMid,
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
  privyLogo: {
    width: 60,
    height: 20,
    opacity: 0.8,
  },
  agreementText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: '400',
    lineHeight: TYPOGRAPHY.lineHeight.sm,
    letterSpacing: TYPOGRAPHY.letterSpacing,
    position: 'absolute',
    bottom: 40,
    textAlign: 'center',
    color: COLORS.greyDark,
  },
  linkText: {
    color: COLORS.brandPrimary,
    fontWeight: '500',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  loadingContainer: {
    backgroundColor: COLORS.darkerBackground,
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 200,
  },
  loadingText: {
    color: COLORS.white,
    marginTop: 12,
    fontSize: 16,
    fontWeight: '500',
  },

  // Shooting star styles
  upperHalfTouchArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: SCREEN_HEIGHT * 0.5, // Upper half of screen
    zIndex: 2,
  },
  shootingStarContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    zIndex: 1,
  },
  shootingStarHead: {
    position: 'absolute',
    width: 8,
    height: 2,
    backgroundColor: 'rgba(137, 234, 246, 0.95)', // Bright head
    shadowColor: 'rgba(58, 193, 225, 0.8)',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 4,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 1,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 1,
    // Sharp pointed head
  },
  shootingStarTrail: {
    position: 'absolute',
    width: 12,
    height: 1.2,
    backgroundColor: 'rgba(137, 234, 246, 0.4)', // Dimmer trail
    shadowColor: 'rgba(58, 193, 225, 0.2)',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 6,
    elevation: 2,
    borderRadius: 50,
    // Small trail segments
  },
  
  // Clear State Button styles
  clearStateButton: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    backgroundColor: 'rgba(255, 59, 48, 0.1)', // Light red background
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 48, 0.3)', // Red border
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    opacity: 0.7,
    zIndex: 10,
  },
  clearStateButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.size.xs,
    fontWeight: '500',
    color: 'rgba(255, 59, 48, 0.8)', // Red text
    letterSpacing: TYPOGRAPHY.letterSpacing,
  },
});

export default styles;
