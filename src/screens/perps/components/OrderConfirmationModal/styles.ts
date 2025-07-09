import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';

const orderConfirmationModalStyles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.95)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    container: {
        backgroundColor: COLORS.background,
        width: '90%',
        height: '85%',
        borderRadius: 20,
        padding: 20,
        justifyContent: 'space-between',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    titleContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    directionBadge: {
        backgroundColor: COLORS.brandPrimary,
        width: 30,
        height: 30,
        borderRadius: 15,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    directionBadgeText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: 'bold',
    },
    title: {
        color: COLORS.white,
        fontSize: 24,
        fontWeight: 'bold',
    },
    closeButton: {
        color: COLORS.white,
        fontSize: 24,
        fontWeight: 'bold',
    },
    detailsContainer: {
        flex: 1,
        paddingVertical: 20,
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.lighterBackground,
    },
    detailLabel: {
        color: COLORS.greyMid,
        fontSize: 16,
        fontWeight: '500',
    },
    detailValue: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: '600',
        textAlign: 'right',
        flex: 1,
        marginLeft: 20,
    },
    chartContainer: {
        height: 150,
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginVertical: 20,
    },
    chartPlaceholder: {
        color: COLORS.greyMid,
        fontSize: 14,
        fontStyle: 'italic',
    },
    actionContainer: {
        paddingTop: 20,
    },
    continueButton: {
        backgroundColor: '#34C759',
        paddingVertical: 16,
        borderRadius: 25,
        alignItems: 'center',
        shadowColor: '#34C759',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 8,
    },
    continueButtonText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: 'bold',
    },
});

export default orderConfirmationModalStyles; 