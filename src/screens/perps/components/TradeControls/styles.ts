import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const styles = StyleSheet.create({
    controlsContainer: {
        padding: 20,
        paddingTop: 15, // Extra space from chart
        paddingBottom: 140, // Space for fixed action buttons
    },
    placeOrderHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    headerLeftSection: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    headerRightSection: {
        alignItems: 'flex-end',
    },
    placeOrderTitle: {
        color: COLORS.white,
        fontSize: 18,
        fontWeight: '600',
    },
    orderAmount: {
        color: COLORS.white,
        fontSize: 18,
        fontWeight: '600',
    },
    availableBalanceLabel: {
        color: COLORS.greyMid,
        fontSize: TYPOGRAPHY.size.sm,
        fontWeight: TYPOGRAPHY.weights.medium,
        marginBottom: 2,
    },
    availableBalanceValue: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.weights.semiBold,
    },
    balanceValueClickable: {
        color: COLORS.brandPrimary,
        textDecorationLine: 'underline',
    },
    // Input Section Styles
    inputSection: {
        marginBottom: 24,
    },
    inputLabelContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    inputLabel: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.md,
        fontWeight: TYPOGRAPHY.weights.medium,
    },
    quickActionButtons: {
        flexDirection: 'row',
        gap: 8,
    },
    quickActionButton: {
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 16,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
        overflow: 'hidden',
    },
    activeQuickActionButton: {
        backgroundColor: 'transparent',
        borderWidth: 0,
    },
    quickActionButtonInner: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    quickActionText: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.sm,
        fontWeight: TYPOGRAPHY.weights.medium,
    },
    activeQuickActionText: {
        color: COLORS.white,
        fontWeight: TYPOGRAPHY.weights.semiBold,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
        paddingHorizontal: 16,
        paddingVertical: 4,
        minHeight: 56,
        position: 'relative',
    },
    inputContainerFocused: {
        borderColor: COLORS.brandPrimary,
        backgroundColor: COLORS.brandPrimaryLight,
        shadowColor: COLORS.brandPrimary,
        shadowOffset: {
            width: 0,
            height: 0,
        },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 4,
    },
    inputContainerError: {
        borderColor: '#FF3B30',
        backgroundColor: 'rgba(255, 59, 48, 0.1)',
    },
    currencySymbol: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.medium,
        marginRight: 8,
    },
    amountInput: {
        flex: 1,
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.medium,
        padding: 0,
        margin: 0,
        paddingVertical: 16,
    },
    clearButton: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: COLORS.greyMid,
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 8,
    },
    clearButtonText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: 'bold',
        lineHeight: 18,
    },
    inputError: {
        color: '#FF3B30',
    },
    errorContainer: {
        marginTop: 8,
        marginLeft: 4,
    },
    errorText: {
        color: '#FF3B30',
        fontSize: TYPOGRAPHY.size.sm,
    },
    percentageIndicator: {
        marginTop: 8,
        marginLeft: 4,
    },
    percentageText: {
        color: COLORS.brandPrimary,
        fontSize: TYPOGRAPHY.size.sm,
        fontWeight: TYPOGRAPHY.weights.medium,
    },
    contentSpacer: {
        height: 80, // Space to make Long/Short buttons visible initially
    },
    bottomPadding: {
        height: 100, // Ensure content doesn't hide behind fixed buttons when scrolling
    },
    fixedActionButtonsWrapper: {
        position: 'absolute',
        bottom: 70, // Better spacing above the tab bar
        left: 0,
        right: 0,
        backgroundColor: COLORS.background,
        borderTopLeftRadius: 35,
        borderTopRightRadius: 35,
        borderTopWidth: 1,
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderTopColor: 'rgba(255, 255, 255, 0.1)',
        borderLeftColor: 'rgba(255, 255, 255, 0.05)',
        borderRightColor: 'rgba(255, 255, 255, 0.05)',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: -4,
        },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 10,
    },
    fixedActionButtonsContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        backgroundColor: 'transparent',
        paddingVertical: 10,
        paddingHorizontal: 20,
    },
    actionButton: {
        flex: 1,
        borderRadius: 25,
        alignItems: 'center',
        overflow: 'hidden',
    },
    actionButtonGradient: {
        paddingVertical: 15,
        paddingHorizontal: 20,
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
    },
    actionButtonDisabled: {
        opacity: 0.5,
    },
    longButton: {
        marginRight: 10,
    },
    shortButton: {
        marginLeft: 10,
    },
    actionButtonText: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.bold,
    },
});

export default styles; 