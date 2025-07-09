import { StyleSheet, Dimensions } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const styles = StyleSheet.create({
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'flex-start',
        alignItems: 'flex-end',
        paddingTop: 110,
        paddingRight: 20,
    },
    modalContent: {
        backgroundColor: COLORS.lighterBackground,
        borderRadius: 12,
        padding: 16,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        elevation: 8,
        shadowColor: COLORS.black,
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        width: Dimensions.get('window').width * 0.9,
        borderWidth: 1,
        borderColor: COLORS.borderDarkColor,
    },
    infoRow: {
        width: '48%',
        marginBottom: 15,
    },
    infoLabel: {
        color: COLORS.greyMid,
        fontSize: TYPOGRAPHY.size.xs,
    },
    infoValue: {
        color: COLORS.white,
        fontSize: TYPOGRAPHY.size.sm,
        fontWeight: 'bold',
    },
});

export default styles; 