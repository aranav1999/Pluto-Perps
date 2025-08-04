import {StyleSheet, Dimensions, Platform} from 'react-native';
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
    zIndex: 5, // Ensure input container is above error elements
    position: 'relative',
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
  inputWrapper: {
    width: '100%',
    position: 'relative',
    zIndex: 10, // Ensure wrapper is above other elements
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
    zIndex: 10, // Ensure input is above other elements
  },
  textInputFocused: {
    borderColor: 'rgba(60, 193, 225, 0.8)', // Stronger focus color
    backgroundColor: 'rgba(60, 193, 225, 0.08)', // Subtle background tint
    shadowColor: '#3AC1E1',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.6,
    shadowRadius: 24,
    elevation: 15, // Higher elevation when focused
    zIndex: 15, // Even higher z-index when focused
    transform: [{ scale: 1.01 }], // Subtle scale for focus
  },
  textInputError: {
    borderColor: 'rgba(255, 107, 107, 0.9)',
    backgroundColor: 'rgba(255, 107, 107, 0.08)',
    shadowColor: '#FF6B6B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 12, // Higher elevation for error state
    zIndex: 12, // Higher z-index for error state
  },
  // Professional primary button with proper proportions
  submitButton: {
    width: '100%',
    height: 64, // Increased height for larger button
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
    fontSize: 18, // Slightly larger for bigger button
    fontWeight: '600', // Slightly lighter for better balance
    color: COLORS.white,
    letterSpacing: 0.5,
    zIndex: 1,
    paddingHorizontal: 100,
    lineHeight: 22, // Better text alignment for larger text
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
    zIndex: 1, // Lower z-index to stay below input and paste button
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
  joinWaitlistText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 15,
    fontWeight: '400',
    color: 'rgba(255, 255, 255, 0.6)',
    textAlign: 'center',
    marginTop: 20,
    letterSpacing: 0.2,
  },
  // Paste button styles
  pasteButton: {
    alignSelf: 'center',
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: 'rgba(60, 193, 225, 0.08)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(60, 193, 225, 0.2)',
    shadowColor: 'rgba(60, 193, 225, 0.3)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 100, // Very high elevation for paste button
    zIndex: 1000, // Ensure paste button is above all background elements
  },
  pasteButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pasteIcon: {
    marginRight: 6,
  },
  pasteButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(60, 193, 225, 0.9)',
    letterSpacing: 0.3,
  },
  // Drawer styles
  drawerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  drawerBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  drawerContainer: {
    backgroundColor: 'rgba(12, 16, 26, 0.95)',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  drawerContent: {
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  drawerHeader: {
    alignItems: 'center',
    marginBottom: 32,
    position: 'relative',
  },
  closeButton: {
    position: 'absolute',
    top: 0,
    right: 0,
    padding: 8,
    zIndex: 1,
  },
  drawerTitle: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.white,
    textAlign: 'center',
    marginBottom: 12,
    letterSpacing: -0.5,
  },
  drawerSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 16,
    fontWeight: '400',
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 280,
  },
  drawerInputContainer: {
    marginBottom: 20,
  },
  drawerInputLabel: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 16,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: 8,
  },
  drawerTextInput: {
    width: '100%',
    height: 56,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 16,
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 16,
    color: COLORS.white,
  },
  drawerErrorText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 14,
    fontWeight: '500',
    color: '#FF6B6B',
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 16,
  },
  drawerSubmitButton: {
    width: '100%',
    height: 56,
    backgroundColor: 'transparent',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
    overflow: 'hidden',
  },
  drawerSubmitButtonDisabled: {
    opacity: 0.5,
  },
  drawerButtonGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
  },
  drawerSubmitButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 17,
    fontWeight: '600',
    color: COLORS.white,
    letterSpacing: 0.5,
    zIndex: 1,
  },
  drawerSubmitButtonTextDisabled: {
    color: 'rgba(255, 255, 255, 0.3)',
  },
  drawerSuccessContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  drawerSuccessIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(76, 217, 100, 0.15)',
    borderWidth: 2,
    borderColor: 'rgba(76, 217, 100, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  drawerSuccessTitle: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 24,
    fontWeight: '700',
    color: '#4CD964',
    textAlign: 'center',
    marginBottom: 8,
  },
  drawerSuccessText: {
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: 16,
    fontWeight: '400',
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 280,
  },
});

export default styles;