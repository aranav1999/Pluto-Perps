import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';

const styles = StyleSheet.create({
    positionsSection: {
        padding: 16,
        paddingTop: 12,
        paddingBottom: 16,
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
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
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
});

export default styles; 