import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Slider from '@react-native-community/slider';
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
    sliderSection: {
        marginBottom: 20,
        paddingHorizontal: 0,
    },
    modernSliderContainer: {
        position: 'relative',
        height: 70, // Increased height for new design
        justifyContent: 'center',
        marginBottom: 6,
    },
    ticksContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center', // Align ticks to their center
        width: '100%',
        height: 24, // Explicitly set to major tick height
    },
    tick: {
        backgroundColor: COLORS.white,
    },
    minorTick: {
        width: 1,
        height: 12,
        backgroundColor: '#4A4A4A',
    },
    majorTick: {
        width: 2,
        height: 24,
        backgroundColor: COLORS.white,
    },
    scaleMarkersContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        width: '100%',
        marginTop: 12,
    },
    scaleMarkerLabel: {
        color: COLORS.white,
        fontSize: 14,
    },
    modernThumbContainer: {
        position: 'absolute',
        top: 6,
        marginLeft: -20, // Half of thumb width to center it
        zIndex: 10,
    },
    modernThumb: {
        width: 38, // Smaller thumb
        height: 38, // Smaller thumb
        borderRadius: 20, // Half of width/height
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#63D4FF',
        shadowOffset: {
            width: 0,
            height: 0,
        },
        shadowOpacity: 0.5,
        shadowRadius: 10,
        elevation: 8,
    },
    modernThumbText: {
        color: COLORS.white,
        fontSize: 12, // Larger font size
        fontWeight: 'bold',
    },
    modernSliderOverlay: {
        position: 'absolute',
        width: '100%',
        height: 80,
        zIndex: 20,
    },
    bottomBalanceSection: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 0,
    },
    balanceWithIcon: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    availableBalanceText: {
        color: COLORS.white,
        fontSize: 14,
        fontWeight: '500',
    },
    balanceValue: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: 'bold',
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
        paddingVertical: 15,
        borderRadius: 25,
        alignItems: 'center',
    },
    longButton: {
        backgroundColor: '#34C759', // Green for Long
        marginRight: 10,
    },
    shortButton: {
        backgroundColor: '#FF3B30', // Red for Short
        marginLeft: 10,
    },
    actionButtonText: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.lg,
        fontWeight: TYPOGRAPHY.weights.bold,
    },
});

export default styles; 