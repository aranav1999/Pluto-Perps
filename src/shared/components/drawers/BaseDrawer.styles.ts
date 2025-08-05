/**
 * Shared styles for the unified drawer system
 * Ensures consistent appearance across all drawers
 */

import { StyleSheet, Platform } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { DRAWER_CONFIG } from './utils/drawerConstants';

export const styles = StyleSheet.create({
  // Modal overlay
  overlay: {
    flex: 1,
    backgroundColor: `rgba(0, 0, 0, ${DRAWER_CONFIG.BACKDROP_OPACITY})`,
    justifyContent: 'flex-end',
  },

  // Backdrop touchable area
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
  },

  // Main drawer container
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.background,
    borderTopLeftRadius: DRAWER_CONFIG.BORDER_RADIUS,
    borderTopRightRadius: DRAWER_CONFIG.BORDER_RADIUS,
    maxHeight: DRAWER_CONFIG.HEIGHT,
    minHeight: DRAWER_CONFIG.HEIGHT,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 25,
    zIndex: DRAWER_CONFIG.Z_INDEX.DRAWER,
  },

  // Compact draggable header area
  draggableHeader: {
    paddingTop: 4,
    paddingBottom: 8,
    paddingHorizontal: 24,
    borderTopLeftRadius: DRAWER_CONFIG.BORDER_RADIUS,
    borderTopRightRadius: DRAWER_CONFIG.BORDER_RADIUS,
    backgroundColor: COLORS.background,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
    zIndex: DRAWER_CONFIG.Z_INDEX.HANDLE,
  },

  // Compact drag handle container
  handleContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },

  // Drag handle indicator
  handle: {
    width: 36,
    height: 3,
    backgroundColor: COLORS.greyMid,
    borderRadius: 2,
    opacity: 0.6,
  },

  // Compact header section
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    minHeight: 32,
  },

  // Compact header title
  title: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
    letterSpacing: -0.3,
    flex: 1,
  },

  // Compact close button
  closeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.lighterBackground,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },

  // Content area
  content: {
    flex: 1,
    padding: 24,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20, // Account for safe area
  },

  // Scrollable content
  scrollContent: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },

  // Content container for ScrollView
  scrollContentContainer: {
    flexGrow: 1,
    paddingBottom: 20,
  },

  // Default text styles
  text: {
    color: COLORS.white,
    fontSize: TYPOGRAPHY.size.md,
    fontFamily: TYPOGRAPHY.fontFamily,
  },

  // Secondary text
  secondaryText: {
    color: COLORS.greyMid,
    fontSize: TYPOGRAPHY.size.sm,
    fontFamily: TYPOGRAPHY.fontFamily,
  },

  // Section title
  sectionTitle: {
    fontSize: TYPOGRAPHY.size.lg,
    fontWeight: TYPOGRAPHY.weights.semiBold,
    color: COLORS.white,
    marginBottom: 16,
    marginTop: 8,
  },

  // Separator line
  separator: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginVertical: 16,
  },

  // Loading state
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },

  // Error state
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: 24,
  },

  errorText: {
    color: COLORS.errorRed,
    fontSize: TYPOGRAPHY.size.md,
    textAlign: 'center',
    marginTop: 16,
  },
});

export default styles;