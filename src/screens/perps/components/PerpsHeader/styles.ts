import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const styles = StyleSheet.create({
    headerLeftContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    headerTitle: {
        color: COLORS.white,
        marginRight: 8,
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.bold,
    },
    headerBadge: {
        backgroundColor: COLORS.brandPurple,
        borderRadius: 4,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    headerBadgeText: {
        color: COLORS.white,
        fontWeight: 'bold',
        fontSize: TYPOGRAPHY.size.xs,
    },
    headerRightContainer: {
        alignItems: 'flex-end',
    },
    headerPrice: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.bold,
    },
    headerChange: {
        color: '#34C759', // Green for positive change
        fontSize: TYPOGRAPHY.size.sm,
    },
    liveIndicator: {
        backgroundColor: '#22c55e',
        borderRadius: 4,
        paddingHorizontal: 4,
        paddingVertical: 1,
        marginTop: 2,
    },
    liveText: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.xs,
        fontWeight: TYPOGRAPHY.weights.bold,
    },
});

export default styles; 