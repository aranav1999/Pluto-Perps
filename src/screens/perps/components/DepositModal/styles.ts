import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';

const newDepositModalStyles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: COLORS.background,
        justifyContent: 'center',
        alignItems: 'center',
    },
    container: {
        backgroundColor: COLORS.background,
        width: '100%',
        height: '100%',
        paddingTop: 50,
        paddingHorizontal: 20,
        paddingBottom: 20,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 40,
        paddingHorizontal: 0,
    },
    backButton: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    backButtonText: {
        color: COLORS.white,
        fontSize: 24,
        fontWeight: 'normal',
    },
    headerTitle: {
        color: COLORS.white,
        fontSize: 18,
        fontWeight: '600',
        textAlign: 'center',
    },
    amountSection: {
        alignItems: 'center',
        marginBottom: 40,
    },
    amountContainer: {
        flexDirection: 'row',
        alignItems: 'baseline',
        marginBottom: 16,
    },
    amountNumber: {
        color: COLORS.white,
        fontSize: 72,
        fontWeight: '300',
        lineHeight: 80,
    },
    tokenSymbol: {
        color: '#63D4FF',
        fontSize: 24,
        fontWeight: '600',
        marginLeft: 8,
    },
    balanceText: {
        color: COLORS.greyMid,
        fontSize: 16,
        marginBottom: 20,
    },
    tokenSelector: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.lighterBackground,
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderRadius: 25,
    },
    tokenSelectorText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: '600',
        marginRight: 8,
    },
    dropdownIcon: {
        color: COLORS.white,
        fontSize: 12,
    },
    keypad: {
        justifyContent: 'center',
        marginBottom: 5, // Minimal margin for tighter visual connection to button section
    },
    keypadRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 44,
    },
    keypadButton: {
        width: 80,
        height: 50,
        justifyContent: 'center',
        alignItems: 'center',
    },
    keypadText: {
        color: COLORS.white,
        fontSize: 24,
        fontWeight: '400',
    },
    keypadUtilityButton: {
        width: 80,
        height: 50,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 10,
        backgroundColor: COLORS.lighterBackground,
    },
    keypadUtilityButtonText: {
        color: COLORS.white,
        fontSize: 14,
        fontWeight: '600',
    },
    feeNotice: {
        color: COLORS.greyMid,
        fontSize: 12,
        textAlign: 'center',
        marginBottom: 12,
        lineHeight: 14,
        paddingHorizontal: 0,
    },
    actionContainer: {
        paddingTop: 16, // Reduced padding to minimize space
        paddingBottom: 24, // Reduced bottom padding for tighter layout
        paddingHorizontal: 20,
    },
    minimumButton: {
        backgroundColor: '#63D4FF',
        paddingVertical: 16,
        borderRadius: 25,
        alignItems: 'center',
        marginBottom: 12,
    },
    minimumButtonText: {
        color: COLORS.background,
        fontSize: 16,
        fontWeight: '600',
    },
    depositActionButton: {
        backgroundColor: '#63D4FF',
        paddingVertical: 16,
        borderRadius: 25,
        alignItems: 'center',
        shadowColor: '#63D4FF',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 8,
    },
    depositActionButtonText: {
        color: COLORS.background,
        fontSize: 16,
        fontWeight: '600',
    },
    bottomSection: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: 120, // Reduced height to minimize unnecessary space
        backgroundColor: COLORS.background,
        borderTopLeftRadius: 35,
        borderTopRightRadius: 35,
        borderTopWidth: 1,
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderTopColor: 'rgba(255, 255, 255, 0.1)',
        borderLeftColor: 'rgba(255, 255, 255, 0.05)',
        borderRightColor: 'rgba(255, 255, 255, 0.05)',
    },
});

export default newDepositModalStyles; 