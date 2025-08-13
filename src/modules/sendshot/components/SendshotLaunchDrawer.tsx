import React from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import Icons from '@/assets/svgs';
import BaseDrawer from '@/shared/components/drawers/BaseDrawer';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { SendshotLaunchSection } from './SendshotLaunchSection';

interface Props {
    visible: boolean;
    onClose: () => void;
}

const SendshotLaunchDrawer: React.FC<Props> = ({ visible, onClose }) => {
    return (
        <BaseDrawer
            visible={visible}
            onClose={onClose}
            title="Launch Token"
            height={Math.round(Dimensions.get('window').height * 0.88)}
        >
            <SendshotLaunchSection
                useSwipeToConfirmSlider
                launchButtonLabel="Swipe to Launch"
                showFlywheelRow
                hideDashedMedia
                hideHeader
                contentHorizontalPadding={0}
            />
            <View style={{ alignItems: 'center', marginTop: 8, paddingVertical: 8, backgroundColor: 'transparent' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.poweredBy}>powered by </Text>
                    <Icons.SendshotGlobeBlue width={18} height={17} />
                    <Text style={styles.poweredByBrand}>SendShot</Text>
                </View>
            </View>
        </BaseDrawer>
    );
};

const styles = StyleSheet.create({
    poweredBy: { color: COLORS.textHint, fontSize: 12 },
    poweredByBrand: {
        color: COLORS.brandPrimary,
        fontWeight: '600',
    },
});

export default SendshotLaunchDrawer;

