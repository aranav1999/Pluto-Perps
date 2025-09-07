/**
 * BaseDrawer - Unified drawer component for consistent behavior
 * 
 * This component provides:
 * - Standardized 80% height
 * - Consistent animations and gestures
 * - Unified styling across all drawers
 * - Configurable content slots
 */

import React, { useEffect, useRef } from 'react';
import {
    Modal,
    View,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
    ScrollView,
    Animated,
    ActivityIndicator,
} from 'react-native';
import { PanGestureHandler } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icons from '@/assets/svgs';
import COLORS from '@/assets/colors';
import { useToast } from '../../contexts/ToastContext';
import MultiToastManager from '../MultiToastManager';
import { BaseDrawerProps, DrawerHeaderProps } from './types/DrawerTypes';
import { useDrawerAnimations } from './hooks/useDrawerAnimations';
import { useDrawerGestures } from './hooks/useDrawerGestures';
import { useDrawerKeyboard } from './hooks/useDrawerKeyboard';
import { useDrawerContext } from '../../contexts/DrawerContext';
import styles from './BaseDrawer.styles';

// Default header component
const DrawerHeader: React.FC<DrawerHeaderProps> = ({
    title,
    titleComponent,
    rightContent,
    style,
    titleStyle,
}) => (
    <View style={[styles.header, style]}>
        {titleComponent || (
            <Text style={[styles.title, titleStyle]} numberOfLines={1}>
                {title || ''}
            </Text>
        )}

        {rightContent}
    </View>
);

export const BaseDrawer: React.FC<BaseDrawerProps> = ({
    visible,
    onClose,
    children,
    header,
    title,
    showHandle = true,
    allowDragToClose = true,
    allowBackdropClose = true,
    height,
    containerStyle,
    contentStyle,
    backdropStyle,
    onAnimationStart,
    onAnimationEnd,
    avoidKeyboard = false,
    springConfig,
}) => {
    // Get toast state for rendering toasts inside the modal
    const { toasts, removeToast } = useToast();
    // Generate unique ID for this drawer instance
    const drawerIdRef = useRef(`drawer-${Date.now()}-${Math.random()}`);
    const { registerDrawer, unregisterDrawer } = useDrawerContext();

    // Initialize hooks
    const { animationState, animateIn, animateOut, resetAnimations } = useDrawerAnimations({
        visible,
        onAnimationStart,
        onAnimationEnd,
        springConfig,
    });

    const { gestureHandlers, handleBackdropPress } = useDrawerGestures({
        animationState,
        onClose,
        animateOut,
        allowDragToClose,
        allowBackdropClose,
    });

    const { keyboardOffset, isKeyboardVisible } = useDrawerKeyboard({
        visible,
        enabled: avoidKeyboard,
    });

    // Register/unregister drawer for 3D push back effect
    useEffect(() => {
        if (visible) {
            registerDrawer(drawerIdRef.current);
        } else {
            unregisterDrawer(drawerIdRef.current);
        }

        // Cleanup on unmount
        return () => {
            unregisterDrawer(drawerIdRef.current);
        };
    }, [visible, registerDrawer, unregisterDrawer]);

    // Reset animations when component unmounts
    useEffect(() => {
        return () => {
            if (!visible) {
                resetAnimations();
            }
        };
    }, [visible, resetAnimations]);

    // Calculate transforms
    const containerTransform = [
        { translateY: animationState.translateY },
        { translateY: animationState.dragY },
    ];

    if (avoidKeyboard) {
        containerTransform.push({ translateY: keyboardOffset });
    }

    // Custom height styles
    const heightStyle = height ? { 
        height: height as number, 
        maxHeight: height as number, 
        minHeight: height as number 
    } : {};

    if (!visible) return null;

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            statusBarTranslucent
            onRequestClose={onClose}
        >
            {/* Backdrop */}
            <Animated.View
                style={[
                    styles.overlay,
                    backdropStyle,
                    { opacity: animationState.backdropOpacity }
                ]}
            >
                <TouchableWithoutFeedback onPress={handleBackdropPress}>
                    <View style={styles.backdrop} />
                </TouchableWithoutFeedback>

                {/* Main Drawer Container */}
                <PanGestureHandler
                    onGestureEvent={gestureHandlers.onGestureEvent}
                    onHandlerStateChange={gestureHandlers.onHandlerStateChange}
                    shouldCancelWhenOutside={false}
                    enabled={allowDragToClose}
                >
                    <Animated.View
                        style={[
                            styles.container,
                            heightStyle,
                            containerStyle,
                            {
                                transform: containerTransform,
                            }
                        ]}
                    >
                        {/* Draggable Header Area */}
                        <View style={styles.draggableHeader}>
                            {/* Drag Handle */}
                            {showHandle && (
                                <View style={styles.handleContainer}>
                                    <View style={styles.handle} />
                                </View>
                            )}

                            {/* Header Content */}
                            {header || (
                                <DrawerHeader
                                    title={title}
                                />
                            )}
                        </View>

                        {/* Content Area */}
                        <View style={[styles.content, contentStyle]}>
                            {children}
                        </View>
                    </Animated.View>
                </PanGestureHandler>

                {/* Toast notifications rendered inside modal to appear above drawer */}
                <MultiToastManager
                    toasts={toasts}
                    onRemoveToast={removeToast}
                />
            </Animated.View>
        </Modal>
    );
};

// Convenience component for scrollable content
export const ScrollableBaseDrawer: React.FC<BaseDrawerProps> = (props) => (
    <BaseDrawer {...props}>
        <ScrollView
            style={styles.scrollContent}
            contentContainerStyle={styles.scrollContentContainer}
            showsVerticalScrollIndicator={false}
            bounces={true}
            keyboardShouldPersistTaps="handled"
        >
            {props.children}
        </ScrollView>
    </BaseDrawer>
);

// Loading state component
export const LoadingDrawer: React.FC<Omit<BaseDrawerProps, 'children'> & { message?: string }> = ({
    message = 'Loading...',
    ...props
}) => (
    <BaseDrawer {...props}>
        <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={COLORS.brandPrimary} />
            <Text style={[styles.text, { marginTop: 16, textAlign: 'center' }]}>
                {message}
            </Text>
        </View>
    </BaseDrawer>
);

// Error state component
export const ErrorDrawer: React.FC<Omit<BaseDrawerProps, 'children'> & {
    error: string;
    onRetry?: () => void;
}> = ({
    error,
    onRetry,
    ...props
}) => (
        <BaseDrawer {...props}>
            <View style={styles.errorContainer}>
                <Icons.SwapIcon width={48} height={48} color={COLORS.errorRed} />
                <Text style={styles.errorText}>{error}</Text>
                {onRetry && (
                    <TouchableOpacity
                        style={{
                            backgroundColor: COLORS.brandPrimary,
                            paddingHorizontal: 24,
                            paddingVertical: 12,
                            borderRadius: 12,
                            marginTop: 24,
                        }}
                        onPress={onRetry}
                        activeOpacity={0.8}
                    >
                        <Text style={[styles.text, { fontWeight: '600' }]}>
                            Try Again
                        </Text>
                    </TouchableOpacity>
                )}
            </View>
        </BaseDrawer>
    );

export default BaseDrawer;