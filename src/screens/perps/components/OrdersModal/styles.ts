import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';

const ordersModalStyles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.9)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    container: {
        backgroundColor: COLORS.background,
        width: '95%',
        height: '90%',
        borderRadius: 20,
        padding: 20,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
        paddingBottom: 15,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.lighterBackground,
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
    filterTabs: {
        flexDirection: 'row',
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 10,
        padding: 4,
        marginBottom: 20,
    },
    filterTab: {
        flex: 1,
        paddingVertical: 10,
        alignItems: 'center',
        borderRadius: 8,
    },
    activeFilterTab: {
        backgroundColor: COLORS.brandPrimary,
    },
    filterTabText: {
        color: COLORS.greyMid,
        fontSize: 14,
        fontWeight: '600',
    },
    activeFilterTabText: {
        color: COLORS.white,
    },
    ordersContainer: {
        flex: 1,
        marginBottom: 20,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: {
        color: COLORS.white,
        fontSize: 16,
        marginTop: 10,
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyText: {
        color: COLORS.white,
        fontSize: 18,
        fontWeight: '600',
        marginBottom: 8,
    },
    emptySubtext: {
        color: COLORS.greyMid,
        fontSize: 14,
        textAlign: 'center',
    },
    orderItem: {
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    orderHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    orderHeaderLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    orderHeaderRight: {
        alignItems: 'flex-end',
    },
    directionBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        marginRight: 10,
    },
    directionText: {
        color: COLORS.white,
        fontSize: 12,
        fontWeight: 'bold',
    },
    marketText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: '600',
    },
    statusText: {
        fontSize: 14,
        fontWeight: '600',
    },
    timeText: {
        color: COLORS.greyMid,
        fontSize: 12,
        marginTop: 2,
    },
    orderDetails: {
        gap: 8,
    },
    orderDetailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    orderDetailLabel: {
        color: COLORS.greyMid,
        fontSize: 14,
        fontWeight: '500',
    },
    orderDetailValue: {
        color: COLORS.white,
        fontSize: 14,
        fontWeight: '600',
    },
    refreshButton: {
        backgroundColor: COLORS.brandPrimary,
        paddingVertical: 14,
        borderRadius: 10,
        alignItems: 'center',
    },
    refreshButtonText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: '600',
    },
    debugButton: {
        backgroundColor: COLORS.brandPrimary,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 6,
        marginTop: 10,
    },
    debugButtonText: {
        color: COLORS.white,
        fontSize: 12,
        fontWeight: '600',
    },
});

export default ordersModalStyles; 