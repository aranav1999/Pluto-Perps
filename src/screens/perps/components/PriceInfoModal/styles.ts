import { StyleSheet, Dimensions } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';

const styles = StyleSheet.create({
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
        justifyContent: 'flex-start',
        alignItems: 'flex-end',
        paddingTop: 110,
        paddingRight: 20,
    },
    modalContent: {
        backgroundColor: 'rgba(20, 20, 20, 0.88)',
        borderRadius: 24,
        paddingHorizontal: 18,
        paddingVertical: 16,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        elevation: 30,
        shadowColor: '#000000',
        shadowOffset: {
            width: 0,
            height: 12,
        },
        shadowOpacity: 0.4,
        shadowRadius: 32,
        width: Dimensions.get('window').width * 0.9,
        borderWidth: 1.5,
        borderTopColor: 'rgba(255, 255, 255, 0.6)',
        borderLeftColor: 'rgba(255, 255, 255, 0.4)',
        borderRightColor: 'rgba(255, 255, 255, 0.2)',
        borderBottomColor: 'rgba(255, 255, 255, 0.1)',
        backdropFilter: 'blur(20px)',
        overflow: 'hidden',
    },
    infoRow: {
        width: '48%',
        marginBottom: 12,
        paddingVertical: 4,
    },
    infoLabel: {
        color: 'rgba(255, 255, 255, 0.7)',
        fontSize: TYPOGRAPHY.size.xs,
        marginBottom: 4,
        fontWeight: '500',
    },
    infoValue: {
        color: '#FFFFFF',
        fontSize: TYPOGRAPHY.size.sm,
        fontWeight: '600',
        lineHeight: 20,
    },
    skeletonLabel: {
        height: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        borderRadius: 6,
        marginBottom: 4,
        width: '60%',
    },
    skeletonValue: {
        height: 16,
        backgroundColor: 'rgba(255, 255, 255, 0.15)',
        borderRadius: 8,
        width: '80%',
    },
});

export default styles; 