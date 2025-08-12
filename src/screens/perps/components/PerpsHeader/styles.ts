import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const styles = StyleSheet.create({
    headerLeftContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    clickableContainer: {
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderRadius: 8,
        // backgroundColor: 'rgba(255, 255, 255, 0.05)', // Subtle background to indicate clickability
        // borderWidth: 1,
        // borderColor: 'rgba(255, 255, 255, 0.1)',
    },
    headerTitle: {
        color: COLORS.white,
        marginRight: 4,
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.bold,
    },
    headerBadge: {
        backgroundColor: COLORS.brandPurple,
        borderRadius: 4,
        paddingHorizontal: 6,
        paddingVertical: 2,
        marginRight: 6,
    },
    headerBadgeText: {
        color: COLORS.white,
        fontWeight: 'bold',
        fontSize: TYPOGRAPHY.size.xs,
    },
    dropdownArrow: {
        marginLeft: 1,
        marginBottom: 2,
        opacity: 0.7,
    },
    dropdownArrowText: {
        color: COLORS.white,
        fontSize: 10,
        lineHeight: 12,
    },
    headerRightContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
    },
    headerPrice: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.bold,
    },
    headerChange: {
        color: '#34C759', // Green for positive change
        fontSize: TYPOGRAPHY.size.sm,
        fontWeight: TYPOGRAPHY.weights.medium,
        marginRight: 8,
    },
});

export default styles; 