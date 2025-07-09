import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';

const tokenSelectionModalStyles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.8)',
        justifyContent: 'flex-end',
    },
    container: {
        backgroundColor: COLORS.background,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingHorizontal: 20,
        paddingTop: 20,
        paddingBottom: 40,
        maxHeight: '80%',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 30,
    },
    title: {
        color: COLORS.white,
        fontSize: 20,
        fontWeight: 'bold',
    },
    closeButton: {
        color: COLORS.white,
        fontSize: 24,
        fontWeight: 'bold',
    },
    tokenList: {
        gap: 16,
    },
    tokenOption: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 16,
        paddingHorizontal: 16,
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 12,
    },
    tokenInfo: {
        flexDirection: 'row',
        alignItems: 'center',
    },

    tokenName: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: '600',
    },
    tokenBalance: {
        alignItems: 'flex-end',
    },
    balanceAmount: {
        color: COLORS.white,
        fontSize: 14,
        fontWeight: '600',
    },
    balanceUsd: {
        color: COLORS.greyMid,
        fontSize: 12,
        marginTop: 2,
    },
});

export default tokenSelectionModalStyles; 