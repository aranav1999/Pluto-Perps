import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const modalStyles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0,0,0,0.5)',
    },
    container: {
        backgroundColor: COLORS.background,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 20,
        height: '85%',
        borderTopWidth: 1,
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    handle: {
        width: 40,
        height: 4,
        backgroundColor: COLORS.greyMid,
        borderRadius: 2,
        alignSelf: 'center',
    },
    draggableArea: {
        paddingVertical: 20,
        width: '100%',
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 12,
        paddingHorizontal: 16,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    searchInput: {
        flex: 1,
        height: 44,
        color: COLORS.white,
        marginLeft: 8,
        fontSize: TYPOGRAPHY.size.md,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.lighterBackground,
    },
    headerText: {
        color: COLORS.greyMid,
        fontSize: TYPOGRAPHY.size.xs,
    },
    title: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.xl,
        fontWeight: 'bold',
        marginBottom: 20,
        textAlign: 'center',
    },
    item: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 15,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.lighterBackground,
    },
    itemLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    itemRight: {
        alignItems: 'flex-end',
    },
    itemSymbol: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: 'bold',
    },
    itemVolume: {
        color: COLORS.greyMid,
        fontSize: TYPOGRAPHY.size.sm,
        marginTop: 2,
    },
    itemPrice: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: 'bold',
    },
    itemChange: {
        fontSize: TYPOGRAPHY.size.sm,
        marginTop: 2,
    },
    itemText: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.md,
        textAlign: 'center',
    },
});

export default modalStyles; 