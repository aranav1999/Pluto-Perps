import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    Animated,
    Dimensions,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { updateManager, UpdateState } from '../services/updateManager';
import COLORS from '@/assets/colors';

const { width: screenWidth } = Dimensions.get('window');

interface UpdatePillNotificationProps {
    enableAutoDownload?: boolean;
}

export const UpdatePillNotification: React.FC<UpdatePillNotificationProps> = ({
    enableAutoDownload = false,
}) => {
    const [isVisible, setIsVisible] = useState(false);
    const [updateState, setUpdateState] = useState<UpdateState | null>(null);
    const slideAnim = React.useRef(new Animated.Value(-150)).current; // Start higher up, off-screen
    const insets = useSafeAreaInsets();

    // ✅ NEW: Auto-hide timer ref
    const autoHideTimer = React.useRef<NodeJS.Timeout | null>(null);

    // ✅ NEW: Function to clear auto-hide timer
    const clearAutoHideTimer = () => {
        if (autoHideTimer.current) {
            clearTimeout(autoHideTimer.current);
            autoHideTimer.current = null;
        }
    };

    // ✅ NEW: Function to start auto-hide timer (10 seconds)
    const startAutoHideTimer = () => {
        clearAutoHideTimer(); // Clear any existing timer

        autoHideTimer.current = setTimeout(() => {
            console.log('⏰ Auto-hiding update pill after 10 seconds');

            // Hide the pill with slide-up animation
            Animated.timing(slideAnim, {
                toValue: -150,
                duration: 300,
                useNativeDriver: true,
            }).start(() => {
                console.log('✅ Auto-hide animation completed');
                setIsVisible(false);
            });
        }, 10000); // 10 seconds
    };

    // Initialize the update manager
    useEffect(() => {
        const initialize = async () => {
            try {
                console.log('🔄 Initializing UpdatePillNotification...');
                await updateManager.initialize();
                console.log('✅ UpdatePillNotification initialized');

                // Check for updates on startup after a delay
                setTimeout(() => {
                    console.log('🔍 Performing initial update check...');
                    updateManager.checkForUpdate();
                }, 2000);
            } catch (error) {
                console.error('❌ Failed to initialize UpdatePillNotification:', error);
            }
        };

        initialize();

        return () => {
            updateManager.cleanup();
        };
    }, []);

    useEffect(() => {
        console.log('🔄 Setting up update pill notification listener...');

        const unsubscribe = updateManager.subscribe((currentState) => {
            console.log('📊 Update pill - state change detected:', {
                isUpdateAvailable: currentState.isUpdateAvailable,
                isUpdatePending: currentState.isUpdatePending,
            });

            setUpdateState(currentState);

            // Show pill when update is available or pending
            const shouldShowPill = currentState.isUpdateAvailable || currentState.isUpdatePending;

            if (shouldShowPill && !isVisible) {
                console.log('🔄 Showing update pill with slide-down animation');
                setIsVisible(true);

                // Ensure the pill starts off-screen
                slideAnim.setValue(-150);

                // Animate it sliding down
                Animated.spring(slideAnim, {
                    toValue: 0,
                    useNativeDriver: true,
                    tension: 80,
                    friction: 8,
                    delay: 100, // Small delay for better visual effect
                }).start(() => {
                    console.log('✅ Pill slide-down animation completed');
                    // ✅ NEW: Start auto-hide timer after animation completes
                    startAutoHideTimer();
                });

                // Auto-download if enabled
                if (enableAutoDownload && currentState.isUpdateAvailable && !currentState.isDownloadingUpdate) {
                    console.log('📥 Starting background download of update...');
                    setTimeout(() => {
                        updateManager.autoDownloadUpdate();
                    }, 1000);
                }
            } else if (!shouldShowPill && isVisible) {
                console.log('🔄 Hiding update pill with slide-up animation');
                // ✅ NEW: Clear auto-hide timer when manually hiding
                clearAutoHideTimer();

                Animated.timing(slideAnim, {
                    toValue: -150,
                    duration: 300,
                    useNativeDriver: true,
                }).start(() => {
                    console.log('✅ Pill slide-up animation completed');
                    setIsVisible(false);
                });
            }
        });

        return unsubscribe;
    }, [isVisible, slideAnim, enableAutoDownload]);

    // ✅ NEW: Cleanup timer on component unmount
    useEffect(() => {
        return () => {
            console.log('🧹 Cleaning up auto-hide timer on unmount');
            clearAutoHideTimer();
        };
    }, []);

    const handlePillTap = () => {
        if (!updateState) return;

        // ✅ NEW: Clear auto-hide timer when user interacts with the pill
        console.log('👆 User tapped update pill - clearing auto-hide timer');
        clearAutoHideTimer();

        if (updateState.isUpdateAvailable && !updateState.isDownloadingUpdate) {
            console.log('🔄 User tapped update pill - downloading update');
            updateManager.downloadUpdate();
        } else if (updateState.isUpdatePending) {
            console.log('🔄 User tapped update pill - applying update');
            updateManager.applyUpdate();
        } else if (updateState.isDownloadingUpdate) {
            console.log('🔄 Update already downloading');
        }
    };

    return (
        <Animated.View
            style={[
                styles.container,
                {
                    top: insets.top + 10,
                    transform: [{ translateY: slideAnim }],
                }
            ]}
            pointerEvents={isVisible ? 'auto' : 'none'} // Disable touch when not visible
        >
            {isVisible && (
                <TouchableOpacity
                    style={styles.touchable}
                    onPress={handlePillTap}
                    activeOpacity={0.8}
                >
                    <BlurView intensity={80} style={styles.blurContainer}>
                        <View style={styles.pillContent}>
                            <Text style={styles.pillText}>
                                New update available | Tap to update
                            </Text>
                        </View>
                    </BlurView>
                </TouchableOpacity>
            )}
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        left: 0,
        right: 0,
        zIndex: 9999,
        elevation: 10,
        alignItems: 'center', // Center the pill horizontally
    },
    touchable: {
        borderRadius: 20,
        overflow: 'hidden',
        shadowColor: COLORS.black,
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 8,
        maxWidth: 280, // Limit the maximum width
        minWidth: 240, // Ensure minimum readable width
    },
    blurContainer: {
        borderRadius: 20,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.2)',
        overflow: 'hidden',
    },
    pillContent: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
    },
    pillText: {
        fontSize: 13,
        fontWeight: '600',
        color: COLORS.white,
        textAlign: 'center',
        letterSpacing: 0.3,
    },
});

export default UpdatePillNotification;