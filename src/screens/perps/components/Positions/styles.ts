import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';

const styles = StyleSheet.create({
    positionsSection: {
        padding: 16,
        paddingTop: 24,
        paddingBottom: 60,
    },
    positionsSectionNoAccount: {
        paddingTop: 8, // Reduced padding when no account (no header)
    },
    positionsSectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
    },
    positionsSectionTitle: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: '600',
    },
    refreshButton: {
        backgroundColor: 'transparent',
        paddingHorizontal: 10,
        paddingVertical: 8,
        height: 40,
        minWidth: 50,
        justifyContent: 'center',
        alignItems: 'center',
    },
    refreshButtonText: {
        color: COLORS.white,
        fontSize: 14,
        fontWeight: '500',
    },
    positionsLoading: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 24,
        marginTop: 8,
    },
    positionsLoadingText: {
        color: COLORS.greyMid,
        marginLeft: 10,
        fontSize: 14,
        fontWeight: '500',
    },
    noPositions: {
        alignItems: 'center',
        paddingVertical: 24,
        marginTop: 8,
    },
    noPositionsText: {
        color: COLORS.greyMid,
        fontSize: 14,
        fontWeight: '500',
    },
    noPositionsContainer: {
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
        marginTop: 20,
    },
    noPositionsContainerNoAccount: {
        marginTop: 40, // Extra top margin when no account to center better
    },
    noPositionsImage: {
        width: 80,
        height: 80,
        marginBottom: 16,
    },
    noPositionsTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: COLORS.white,
        marginBottom: 12,
    },
    noPositionsSubtitle: {
        fontSize: 14,
        color: COLORS.greyMid,
        textAlign: 'center',
        marginBottom: 16,
        lineHeight: 20,
    },
    positionCard: {
        backgroundColor: '#374151', // Darker teal background to match image
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#4B5563',
    },
    positionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 15,
    },
    positionHeaderLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    positionDirectionBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        marginRight: 8,
    },
    positionDirectionText: {
        color: COLORS.white,
        fontSize: 12,
        fontWeight: 'bold',
    },
    trendIcon: {
        marginLeft: 4,
        marginRight: 8,
    },
    trendIconText: {
        fontSize: 14,
        color: '#22C55E',
    },
    positionLeverageBadge: {
        backgroundColor: '#3B82F6', // Blue color like in the image
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    positionLeverageText: {
        color: COLORS.white,
        fontSize: 14,
        fontWeight: '600',
    },
    closePositionButton: {
        backgroundColor: '#60A5FA', // Light blue to match image
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 8,
    },
    closePositionButtonText: {
        color: COLORS.white,
        fontSize: 12,
        fontWeight: '600',
    },
    positionDetailsGrid: {
        gap: 8,
    },
    positionDetailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 4,
    },
    positionDetailLabel: {
        color: COLORS.greyMid,
        fontSize: 14,
    },
    positionDetailValue: {
        color: COLORS.white,
        fontSize: 14,
        fontWeight: '600',
    },
    positionDetailWithIcon: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    editButton: {
        backgroundColor: COLORS.brandPrimary,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 4,
        marginLeft: 8,
    },
    editButtonText: {
        color: COLORS.white,
        fontSize: 10,
        fontWeight: '600',
    },
    // Pending Position Shimmer Styles
    pendingPositionCard: {
        backgroundColor: 'rgba(255, 255, 255, 0.02)',
        borderRadius: 16,
        marginBottom: 12,
        overflow: 'hidden',
        position: 'relative',
    },
    pendingPositionBlurView: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: 16,
    },
    pendingPositionGradient: {
        borderRadius: 16,
        padding: 16,
        minHeight: 140,
        position: 'relative',
    },
    pendingPositionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
        zIndex: 2,
    },
    pendingPositionHeaderLeft: {
        flex: 1,
    },
    pendingPositionSymbolContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    pendingTokenImageContainer: {
        width: 44,
        height: 44,
        borderRadius: 22,
        overflow: 'hidden',
    },
    pendingPositionTextContainer: {
        flex: 1,
        marginLeft: 8,
    },
    pendingPositionSymbol: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: '600',
    },
    pendingPositionSubtext: {
        color: COLORS.brandPrimary,
        fontSize: 12,
        fontWeight: '500',
        marginTop: 2,
    },
    pendingProcessingIndicator: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        zIndex: 2,
    },
    pendingProcessingText: {
        color: COLORS.brandPrimary,
        fontSize: 12,
        fontWeight: '600',
    },
    pendingPositionGrid: {
        gap: 12,
        zIndex: 2,
    },
    pendingPositionRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 12,
    },
    pendingPositionDetail: {
        flex: 1,
        alignItems: 'flex-start',
    },
    pendingDetailLabel: {
        color: 'rgba(255, 255, 255, 0.6)',
        fontSize: 12,
        fontWeight: '500',
        marginBottom: 6,
    },
    pendingDetailValue: {
        color: COLORS.white,
        fontSize: 14,
        fontWeight: '600',
    },
    pendingPnlContainer: {
        alignItems: 'flex-start',
    },
    
    // Container for position cards - matches Holdings tokensContainer
    positionsContainer: {
        borderRadius: 16,
        backgroundColor: COLORS.background,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.08)',
        overflow: 'hidden',
        shadowColor: 'rgba(0, 0, 0, 0.4)',
        shadowOffset: {width: 0, height: 8},
        shadowOpacity: 0.2,
        shadowRadius: 24,
        elevation: 12,
    },
    
    // Confirmed position card styles - same as HomeScreen
    perpPositionCard: {
        minHeight: 178,
        marginBottom: 16,
    },
    buttonBlurView: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: 12,
    },
    perpPositionGradient: {
        flex: 1,
        padding: 16,
        gap: 16,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    perpPositionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    perpPositionHeaderLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    perpPositionSymbolContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    perpPositionSymbol: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: '600',
    },
    perpCloseButton: {
        backgroundColor: 'rgba(56, 178, 172, 0.2)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    perpCloseButtonText: {
        color: COLORS.brandPrimary,
        fontSize: 14,
        fontWeight: '600',
    },
    perpPositionGrid: {
        gap: 12,
    },
    perpPositionRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 16,
    },
    perpPositionDetail: {
        flex: 1,
    },
    perpDetailLabel: {
        color: COLORS.greyMid,
        fontSize: 12,
        fontWeight: '500',
        marginBottom: 4,
    },
    perpDetailValue: {
        color: COLORS.white,
        fontSize: 14,
        fontWeight: '600',
    },
    // Token image styles for perp position cards
    perpTokenImageContainer: {
        width: 32,
        height: 32,
        marginRight: 8,
    },
    perpTokenImage: {
        width: 32,
        height: 32,
        borderRadius: 16,
    },
    perpTokenImagePlaceholder: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#1a1a2e',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
    },
    perpTokenImageText: {
        color: COLORS.brandPrimary,
        fontSize: 14,
        fontWeight: 'bold',
    },
    // Token image with stripes overlay
    perpTokenImageWrapper: {
        position: 'relative',
        width: 32,
        height: 32,
        borderRadius: 16,
        overflow: 'hidden',
    },
    perpTokenImageStripes: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 2,
    },
    perpTokenStripe: {
        width: 1,
        height: '80%',
        opacity: 0.3,
    },
});

export default styles; 