import React, { useEffect, useRef, useState } from 'react';
import {
    Modal,
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    Animated,
    Easing,
    TouchableWithoutFeedback,
    Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import Icons from '@/assets/svgs';

interface AccountSettingsDrawerProps {
    isVisible: boolean;
    onClose: () => void;
    onLogout: () => void;
}

const DRAWER_ANIMATION_DURATION = 250;

function AccountSettingsDrawer({
    isVisible,
    onClose,
    onLogout,
}: AccountSettingsDrawerProps) {
    const slideAnim = useRef(new Animated.Value(0)).current;
    const [renderContent, setRenderContent] = useState(false);
    const navigation = useNavigation();

    useEffect(() => {
        if (isVisible) {
            setRenderContent(true);
            Animated.timing(slideAnim, {
                toValue: 1,
                duration: DRAWER_ANIMATION_DURATION,
                easing: Easing.out(Easing.ease),
                useNativeDriver: true,
            }).start();
        } else {
            Animated.timing(slideAnim, {
                toValue: 0,
                duration: DRAWER_ANIMATION_DURATION,
                easing: Easing.in(Easing.ease),
                useNativeDriver: true,
            }).start(() => {
                setRenderContent(false);
            });
        }
    }, [isVisible, slideAnim]);

    const drawerTranslateY = slideAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [300, 0],
    });

    const backdropOpacity = slideAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0, 0.6],
    });

    if (!renderContent) {
        return null;
    }

    return (
        <Modal
            transparent
            visible={isVisible}
            onRequestClose={onClose}
            animationType="none"
        >
            <TouchableWithoutFeedback onPress={onClose}>
                <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} />
            </TouchableWithoutFeedback>

            <Animated.View
                style={[
                    styles.drawerContainer,
                    { transform: [{ translateY: drawerTranslateY }] },
                ]}
            >
                <TouchableOpacity style={styles.optionButton} onPress={() => { onLogout(); onClose(); }}>
                    <Text style={styles.optionText}>Logout</Text>
                </TouchableOpacity>

                <View style={styles.separator} />

                <TouchableOpacity
                    style={styles.optionButton}
                    onPress={() => {
                        onClose();
                        (navigation as any).navigate('WebViewScreen', {
                            uri: 'https://www.solanaappkit.com/privacy',
                            title: 'Privacy Policy'
                        });
                    }}
                >
                    <Text style={styles.optionText}>Privacy Policy</Text>
                    <Icons.arrowRIght width={16} height={16} color={COLORS.greyDark} />
                </TouchableOpacity>

                <View style={styles.separator} />

                <TouchableOpacity
                    style={styles.optionButton}
                    onPress={() => {
                        onClose();
                        (navigation as any).navigate('WebViewScreen', {
                            uri: 'https://www.solanaappkit.com/tnc',
                            title: 'Terms & Conditions'
                        });
                    }}
                >
                    <Text style={styles.optionText}>Terms & Conditions</Text>
                    <Icons.arrowRIght width={16} height={16} color={COLORS.greyDark} />
                </TouchableOpacity>

                <View style={styles.separator} />

                <TouchableOpacity
                    style={[styles.optionButton, styles.cancelButton]}
                    onPress={onClose}
                >
                    <Text style={styles.optionText}>Cancel</Text>
                </TouchableOpacity>

            </Animated.View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'black',
    },
    drawerContainer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: COLORS.lightBackground,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingVertical: 20,
        paddingHorizontal: 16,
        paddingBottom: Platform.OS === 'ios' ? 30 : 20,
        elevation: 5,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -3 },
        shadowOpacity: 0.1,
        shadowRadius: 3,
    },
    optionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 15,
    },
    optionText: {
        fontSize: TYPOGRAPHY.size.lg,
        color: COLORS.white,
        fontFamily: TYPOGRAPHY.fontFamily,
    },
    separator: {
        height: 1,
        backgroundColor: COLORS.borderDarkColor,
        marginVertical: 8,
    },
    cancelButton: {
        marginTop: 10,
    }
});

export default AccountSettingsDrawer; 