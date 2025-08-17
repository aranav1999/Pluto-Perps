import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const newDepositModalStyles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: COLORS.backgroundSearchScreen,
        justifyContent: 'center',
        alignItems: 'center',
    },
    container: {
        backgroundColor: COLORS.backgroundSearchScreen,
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
        marginBottom: 0,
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
        marginTop: 70,
    },
    amountContainer: {
        flexDirection: 'row',
        alignItems: 'baseline',
    },
    amountNumber: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.xxl,
        fontWeight: TYPOGRAPHY.weights.bold,
        lineHeight: 80,
    },
    tokenSymbol: {
        color: COLORS.greyMid,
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
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 25,
    },
    tokenSelectorText: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: '600',
        marginRight: 20,
    },
    dropdownIcon: {
        color: COLORS.white,
        fontSize: 12,
    },
    keypad: {
        justifyContent: 'center',
        backgroundColor: COLORS.backgroundSearchScreen,
        paddingTop: 16,
    },
    keypadRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 16,
        alignItems: 'center',
    },
    keypadButton: {
        width: 77,
        height: 56,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 12,
        backgroundColor: 'transparent',
    },
    keypadText: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.xxxl,
        fontWeight: TYPOGRAPHY.weights.bold,
    },
    keypadUtilityButton: {
        width: 77,
        height: 56,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 12,
        backgroundColor: COLORS.bgBlueLight,
    },
    keypadUtilityButtonText: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.xxl,
        fontWeight: TYPOGRAPHY.weights.bold,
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
        color: COLORS.backgroundHomeScreen,
    },
    depositActionButtonText: {
        color: COLORS.background,
        fontSize: 16,
        fontWeight: '600',
    },
    // New lightweight container that sits above keypad using normal flow
    sliderContainer: {
        marginTop: 44,
        backgroundColor: COLORS.backgroundSearchScreen,
    },
    swipeContainer: {
        marginBottom: 0,
    },
    sliderSubText: {
        color: COLORS.greyMid,
        fontSize: 12,
        textAlign: 'center',
    },
});

export default newDepositModalStyles; 