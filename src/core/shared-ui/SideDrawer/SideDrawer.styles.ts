import { StyleSheet, Platform, Dimensions } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

export const DRAWER_WIDTH = 280;
export const DRAWER_HEIGHT = 640; // Will be calculated dynamically in component

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const isSmallScreen = SCREEN_HEIGHT < 700; // Consider screens under 700px as small

export const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
    },
    drawerContainer: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        width: DRAWER_WIDTH,
        backgroundColor: COLORS.background,
        paddingTop: Platform.OS === 'ios' ? (isSmallScreen ? 50 : 60) : (isSmallScreen ? 30 : 40),
        elevation: 5,
        shadowColor: '#000',
        shadowOffset: { width: 2, height: 0 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
    },
    headerSection: {
        paddingHorizontal: 20,
        paddingTop: isSmallScreen ? 12 : 20,
        paddingBottom: isSmallScreen ? 20 : 30,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.borderDarkColor,
    },
    walletCircle: {
        width: isSmallScreen ? 40 : 48,
        height: isSmallScreen ? 40 : 48,
        borderRadius: isSmallScreen ? 20 : 24,
        backgroundColor: COLORS.brandPrimary,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: isSmallScreen ? 12 : 16,
    },
    walletInitials: {
        fontSize: isSmallScreen ? 16 : 18,
        fontWeight: '700',
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    walletEmoji: {
        fontSize: isSmallScreen ? 20 : 24,
    },
    walletTitle: {
        fontSize: isSmallScreen ? 24 : 28,
        fontWeight: '700',
        color: COLORS.brandPrimary,
        fontFamily: TYPOGRAPHY.fontFamily,
        marginBottom: isSmallScreen ? 6 : 8,
    },
    walletBalance: {
        fontSize: isSmallScreen ? 18 : 20,
        fontWeight: '600',
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
        marginBottom: isSmallScreen ? 12 : 16,
    },
    addressContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    walletAddress: {
        fontSize: isSmallScreen ? 13 : 14,
        color: COLORS.greyMid,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    copyButton: {
        padding: 4,
    },
    copyButtonContainer: {
        position: 'relative',
        width: 24,
        height: 24,
        justifyContent: 'center',
        alignItems: 'center',
    },
    copyButtonBackground: {
        position: 'absolute',
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: 'rgba(34, 197, 94, 0.15)',
    },
    menuSection: {
        flex: 1,
        paddingTop: isSmallScreen ? 12 : 20,
        minHeight: 0, // Allow flex shrinking
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: isSmallScreen ? 12 : 16,
    },
    menuLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: isSmallScreen ? 12 : 16,
    },
    menuText: {
        fontSize: isSmallScreen ? 15 : 16,
        fontWeight: '500',
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    // Logout-specific styles to make it stand out
    logoutMenuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: isSmallScreen ? 12 : 16,
        marginTop: isSmallScreen ? 8 : 12,
        marginHorizontal: 16,
        borderRadius: 12,
        backgroundColor: 'rgba(239, 68, 68, 0.1)', // Red background with transparency
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.3)', // Red border
    },
    logoutMenuText: {
        fontSize: isSmallScreen ? 15 : 16,
        fontWeight: '600',
        color: '#EF4444', // Red color for logout text
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    logoutSection: {
        paddingBottom: isSmallScreen ? 12 : 20,
        paddingTop: isSmallScreen ? 8 : 10,
    },
    bottomSection: {
        paddingHorizontal: 20,
        paddingBottom: Platform.OS === 'ios' ? (isSmallScreen ? 20 : 30) : (isSmallScreen ? 12 : 20),
        borderTopWidth: 1,
        borderTopColor: COLORS.borderDarkColor,
    },
    bottomActions: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: isSmallScreen ? 12 : 20,
    },
    bottomButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    bottomButtonText: {
        fontSize: isSmallScreen ? 14 : 16,
        fontWeight: '500',
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    socialLinks: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        paddingTop: isSmallScreen ? 12 : 16,
    },
    socialButton: {
        padding: isSmallScreen ? 6 : 8,
    },
    starIcon: {
        width: 20,
        height: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    starText: {
        fontSize: 16,
        color: COLORS.white,
        fontWeight: 'bold',
    },
    socialIcon: {
        width: 24,
        height: 24,
        justifyContent: 'center',
        alignItems: 'center',
    },
    socialText: {
        fontSize: 16,
        color: COLORS.greyMid,
        fontWeight: 'bold',
    },
    reviewButton: {
        backgroundColor: COLORS.brandPrimary,
        paddingHorizontal: isSmallScreen ? 12 : 16,
        paddingVertical: isSmallScreen ? 10 : 12,
        borderRadius: 12,
        flex: 0.45,
        elevation: 2,
        shadowColor: COLORS.brandPrimary,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
    },
    helpButton: {
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        paddingHorizontal: isSmallScreen ? 12 : 16,
        paddingVertical: isSmallScreen ? 10 : 12,
        borderRadius: 12,
        flex: 0.45,
        borderWidth: 1.5,
        borderColor: COLORS.brandPrimary,
        elevation: 1,
        shadowColor: COLORS.brandPrimary,
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.2,
        shadowRadius: 3,
    },
    buttonContent: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: isSmallScreen ? 6 : 8,
    },
    reviewButtonText: {
        fontSize: isSmallScreen ? 13 : 14,
        fontWeight: '600',
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    helpButtonText: {
        fontSize: isSmallScreen ? 13 : 14,
        fontWeight: '600',
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    // Export Wallet Bottom Sheet Styles
    exportBackdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
    },
    exportBottomSheet: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: '90%',
        backgroundColor: COLORS.background,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        elevation: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.3,
        shadowRadius: 12,
        paddingTop: Platform.OS === 'ios' ? 24 : 20, // Account for safe area
    },
    dragHandle: {
        width: 36,
        height: 4,
        backgroundColor: COLORS.greyMid,
        borderRadius: 2,
        alignSelf: 'center',
        marginBottom: 12,
        opacity: 0.4,
    },
    exportHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 24,
        paddingBottom: 20,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.borderDarkColor,
        backgroundColor: COLORS.background,
    },
    closeButton: {
        padding: 12,
        borderRadius: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
    },
    exportTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    headerSpacer: {
        width: 40, // Same width as close button for centering
    },
    webViewContainer: {
        flex: 1,
        backgroundColor: COLORS.background,
        position: 'relative',
    },
    webView: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    loadingContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: COLORS.background,
        zIndex: 1,
    },
    loadingText: {
        fontSize: 16,
        color: COLORS.greyMid,
        fontFamily: TYPOGRAPHY.fontFamily,
        marginTop: 16,
    },
    // Launch Token Button Styles
    launchTokenItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 20, // Slightly larger than regular menu items (16)
        marginBottom: 12,
        marginHorizontal: 16,
        borderRadius: 16,
        backgroundColor: COLORS.brandBlue,
        elevation: 3,
        shadowColor: COLORS.brandBlue,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
    },
    launchTokenContent: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
    },
    launchTokenLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    launchTokenText: {
        fontSize: isSmallScreen ? 16 : 18, // Slightly larger than regular menu text (16)
        fontWeight: '700',
        color: COLORS.brandBlue,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    // Token Options Bottom Sheet Styles
    tokenOptionsBottomSheet: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: 320, // Increased height for better spacing
        backgroundColor: COLORS.background,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        elevation: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.3,
        shadowRadius: 12,
        paddingTop: 16,
        paddingBottom: Platform.OS === 'ios' ? 34 : 20, // Account for safe area at bottom
    },
    tokenOptionsContent: {
        flex: 1,
        paddingHorizontal: 20,
    },
    tokenOptionsTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
        textAlign: 'center',
        marginBottom: 6,
    },
    tokenOptionsSubtitle: {
        fontSize: 14,
        color: COLORS.greyMid,
        fontFamily: TYPOGRAPHY.fontFamily,
        textAlign: 'center',
        marginBottom: 24,
    },
    tokenOption: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        marginBottom: 8,
        borderRadius: 12,
        // backgroundColor: COLORS.cardBackground,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
        // Add subtle pressed state styling
        shadowColor: COLORS.brandBlue,
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 1,
    },
    tokenOptionLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    tokenOptionIcon: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: COLORS.brandBlue + '15',
        justifyContent: 'center',
        alignItems: 'center',
    },
    tokenOptionInfo: {
        flex: 1,
    },
    tokenOptionTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
        marginBottom: 2,
    },
    tokenOptionDescription: {
        fontSize: 13,
        color: COLORS.greyMid,
        fontFamily: TYPOGRAPHY.fontFamily,
        lineHeight: 16,
    },
    // Language Toggle Styles
    languageToggleContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: isSmallScreen ? 6 : 8,
    },
    languageLabel: {
        fontSize: isSmallScreen ? 13 : 14,
        fontWeight: '500',
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
        minWidth: isSmallScreen ? 20 : 24,
        textAlign: 'center',
    },
    languageSwitch: {
        transform: isSmallScreen 
            ? [{ scaleX: 0.7 }, { scaleY: 0.7 }] 
            : [{ scaleX: 0.8 }, { scaleY: 0.8 }],
    },
    // Horizontal Menu Layout Styles
    horizontalMenuContainer: {
        flexDirection: 'row',
        paddingHorizontal: 20,
        paddingVertical: isSmallScreen ? 8 : 12,
        gap: isSmallScreen ? 8 : 12,
    },
    horizontalMenuItem: {
        flex: 1,
        paddingVertical: isSmallScreen ? 6 : 8,
        paddingHorizontal: isSmallScreen ? 8 : 12,
        borderRadius: 8,
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    horizontalMenuLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: isSmallScreen ? 8 : 10,
        justifyContent: 'center',
    },
    horizontalMenuText: {
        fontSize: isSmallScreen ? 13 : 14,
        fontWeight: '500',
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
        textAlign: 'center',
        flex: 1,
    },
}); 