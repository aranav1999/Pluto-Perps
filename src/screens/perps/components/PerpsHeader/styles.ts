import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const styles = StyleSheet.create({
    headerLeftContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    headerTextBlock: {
        flexDirection: 'column',
        alignItems: 'flex-start',
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    clickableContainer: {
        paddingVertical: 4,
        borderRadius: 8,
        // backgroundColor: 'rgba(255, 255, 255, 0.05)', // Subtle background to indicate clickability
        // borderWidth: 1,
        // borderColor: 'rgba(255, 255, 255, 0.1)',
    },
    headerTitle: {
        color: COLORS.white,
        marginRight: 4,
        fontSize: TYPOGRAPHY.size.xl,
        fontWeight: TYPOGRAPHY.weights.bold,
    },
    leverageText: {
        marginTop: 2,
        color: COLORS.brandBlue,
        fontSize: TYPOGRAPHY.size.xs,
        fontWeight: TYPOGRAPHY.weights.medium,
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
        flexDirection: 'column',
        alignItems: 'flex-end',
        justifyContent: 'center',
    },
    priceRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    priceChevron: {
        marginLeft: 4,
        marginTop: 1,
        opacity: 0.7,
    },
    headerPrice: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.xl,
        fontWeight: TYPOGRAPHY.weights.bold,
    },
    headerChange: {
        color: '#34C759',
        fontSize: TYPOGRAPHY.size.sm,
        fontWeight: TYPOGRAPHY.weights.medium,
        marginLeft: 4,
    },
    changeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 2,
    },
});

export default styles; 