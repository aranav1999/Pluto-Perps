import {StyleSheet, Dimensions} from 'react-native';
import COLORS from '../../../assets/colors';
import TYPOGRAPHY from '../../../assets/typography';

const {width: SCREEN_WIDTH, height: SCREEN_HEIGHT} = Dimensions.get('window');

const styles = StyleSheet.create({
  fullScreenContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
    position: 'relative',
    paddingHorizontal: 28,
  },
  // Professional UX-focused content container
  contentContainer: {
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    paddingTop: 48,
    paddingBottom: 48,
    paddingHorizontal: 40,
    backgroundColor: 'rgba(12, 16, 26, 0.85)', // More opaque for better readability
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 30 },
    shadowOpacity: 0.4,
    shadowRadius: 40,
    elevation: 20,
  },
  headerContainer: {
    alignItems: 'center',
    marginBottom: 48, // More space for breathing room
  },
  titleText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 32, // Larger, more prominent
    fontWeight: '800', // Bolder for better hierarchy
    color: COLORS.white,
    textAlign: 'center',
    marginBottom: 12,
    letterSpacing: -1,
    lineHeight: 38,
  },
  subtitleText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 17, // Slightly larger for better readability
    fontWeight: '400',
    lineHeight: 24,
    letterSpacing: 0.1,
    color: 'rgba(255, 255, 255, 0.8)', // Better contrast
    textAlign: 'center',
    maxWidth: 280,
  },
  // Professional input container
  inputContainer: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 32, // Better balanced spacing
  },
  inputLabel: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 15,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: 16,
    alignSelf: 'flex-start',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  textInput: {
    width: '100%',
    minWidth: 280, // Fixed minimum width to prevent size changes
    height: 72, // Larger for better UX
    backgroundColor: 'rgba(255, 255, 255, 0.08)', // Subtle background
    borderRadius: 18,
    borderWidth: 2, // Thicker border for prominence
    borderColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 24,
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 24, // Much larger text
    fontWeight: '700',
    color: COLORS.white,
    textAlign: 'center',
    letterSpacing: 6, // More spacing for code readability
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 6,
  },
  textInputFocused: {
    borderColor: 'rgba(60, 193, 225, 0.8)', // Stronger focus color
    backgroundColor: 'rgba(60, 193, 225, 0.08)', // Subtle background tint
    shadowColor: '#3AC1E1',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.6,
    shadowRadius: 24,
    elevation: 10,
    transform: [{ scale: 1.01 }], // Subtle scale for focus
  },
  textInputError: {
    borderColor: 'rgba(255, 107, 107, 0.9)',
    backgroundColor: 'rgba(255, 107, 107, 0.08)',
    shadowColor: '#FF6B6B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
  },
  // Professional primary button with proper proportions
  submitButton: {
    width: '100%',
    height: 56, // Standard button height
    backgroundColor: 'transparent',
    borderRadius: 16, // Slightly less rounded for cleaner look
    borderWidth: 0,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24, // More spacing from input
    shadowColor: '#3AC1E1',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  submitButtonDisabled: {
    backgroundColor: 'transparent',
    shadowColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  submitButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 17, // Better proportions
    fontWeight: '600', // Slightly lighter for better balance
    color: COLORS.white,
    letterSpacing: 0.5,
    zIndex: 1,
    paddingHorizontal: 16,
    lineHeight: 20, // Better text alignment
  },
  submitButtonTextDisabled: {
    color: 'rgba(255, 255, 255, 0.3)',
  },
  // Shimmer effect for button loading state
  shimmerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    zIndex: 1,
  },
  // Professional error styling
  errorContainer: {
    width: '100%',
    marginTop: 16,
    minHeight: 28,
    justifyContent: 'center',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  errorContainerVisible: {
    backgroundColor: 'rgba(255, 107, 107, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 107, 0.2)',
  },
  errorText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 14,
    fontWeight: '500',
    color: '#FF6B6B',
    textAlign: 'center',
    lineHeight: 18,
  },
  // Professional success state
  successContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
  successIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(76, 217, 100, 0.15)',
    borderWidth: 3,
    borderColor: 'rgba(76, 217, 100, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    shadowColor: '#4CD964',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 15,
  },
  successText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 28,
    fontWeight: '800',
    color: '#4CD964',
    textAlign: 'center',
    marginBottom: 12,
    letterSpacing: -0.5,
  },
});

export default styles;