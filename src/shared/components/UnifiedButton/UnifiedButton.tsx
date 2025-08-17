import React, { useRef, useCallback, useEffect } from 'react';
import { TouchableOpacity, Animated, View, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';

import { UnifiedButtonProps, ButtonVariant, ButtonSize, ButtonState } from './types';
import { useButtonStateMachine } from './hooks/useButtonStateMachine';
import { AnimatedButtonText } from './components/AnimatedButtonText';
import { getButtonStyles, styles, TRADING_GRADIENTS } from './UnifiedButton.styles';

// Import ShimmerText component
import ShimmerText from '@/shared/components/ShimmerText/ShimmerText';

export const UnifiedButton: React.FC<UnifiedButtonProps> = ({
  variant,
  size = ButtonSize.LARGE,
  onPress,
  disabled = false,
  loading = false,
  title,
  animationConfig,
  stateSequence,
  style,
  textStyle,
  gradientColors,
  hapticFeedback = true,
  stateMachine = false,
  customStates,
  loadingText,
  loadingTextColor,
  useShimmerText = false,
  isLong,
  isProcessingOrder = false,
  legacyMode = false,
}) => {
  // Animation refs
  const buttonScale = useRef(new Animated.Value(1)).current;

  // Get button styles
  const buttonStyles = getButtonStyles(variant, size);

  // State machine for complex buttons (like LeverageDrawer)
  const buttonStateMachine = useButtonStateMachine(
    stateMachine ? (loading || isProcessingOrder) : false,
    customStates || stateSequence,
    title,
    isLong
  );

  // Determine current text to display
  const getCurrentText = useCallback(() => {
    if (stateMachine && (loading || isProcessingOrder)) {
      return buttonStateMachine.getCurrentStateData().text;
    }
    if (loading && loadingText) {
      return loadingText;
    }
    return title;
  }, [stateMachine, loading, isProcessingOrder, loadingText, title, buttonStateMachine]);

  // Button pulse animation for state transitions
  const animateButtonPulse = useCallback(() => {
    const buttonPulse = Animated.sequence([
      Animated.timing(buttonScale, {
        toValue: 0.98,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(buttonScale, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
    ]);
    buttonPulse.start();
  }, [buttonScale]);

  // Trigger pulse animation on state transitions
  useEffect(() => {
    if (stateMachine && buttonStateMachine.isTransitioning && animationConfig?.buttonPulse) {
      animateButtonPulse();
    }
  }, [stateMachine, buttonStateMachine.isTransitioning, animationConfig?.buttonPulse, animateButtonPulse]);

  // Handle button press with haptic feedback and scale animation
  const handlePress = useCallback(() => {
    if (disabled || (stateMachine && (loading || isProcessingOrder))) {
      return;
    }

    // Haptic feedback
    if (hapticFeedback) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    // Scale animation on press
    if (animationConfig?.scaleOnPress !== false) {
      Animated.sequence([
        Animated.timing(buttonScale, {
          toValue: 0.95,
          duration: 100,
          useNativeDriver: true,
        }),
        Animated.timing(buttonScale, {
          toValue: 1,
          duration: 100,
          useNativeDriver: true,
        }),
      ]).start();
    }

    onPress();
  }, [disabled, stateMachine, loading, isProcessingOrder, hapticFeedback, animationConfig?.scaleOnPress, buttonScale, onPress]);

  // Determine gradient colors based on variant and props
  const getGradientColors = useCallback(() => {
    if (gradientColors) return gradientColors;

    switch (variant) {
      case ButtonVariant.TRADING:
        return isLong ? TRADING_GRADIENTS.LONG : TRADING_GRADIENTS.SHORT;
      case ButtonVariant.PRIMARY:
        return TRADING_GRADIENTS.PRIMARY;
      case ButtonVariant.FINANCIAL:
        // Use disabled gradient if button is disabled, otherwise use normal gradient
        return disabled ? TRADING_GRADIENTS.FINANCIAL_DISABLED : TRADING_GRADIENTS.FINANCIAL;
      default:
        return undefined;
    }
  }, [variant, gradientColors, isLong, disabled]);

  // Get button style based on variant
  const getButtonStyle = useCallback(() => {
    const baseStyle = [buttonStyles.button, buttonStyles.buttonSize];

    switch (variant) {
      case ButtonVariant.TRADING:
        return [styles.leverageButton, style];
      case ButtonVariant.FINANCIAL:
        return [styles.depositActionButton, style];
      case ButtonVariant.PRIMARY:
        return [styles.makeTradeButton, style];
      case ButtonVariant.MINIMAL:
        // For MINIMAL variant, prioritize external styles over internal ones
        return [baseStyle, buttonStyles.variant, style];
      default:
        return [baseStyle, buttonStyles.variant, style];
    }
  }, [variant, buttonStyles, style]);

  // Get gradient style based on variant
  const getGradientStyle = useCallback(() => {
    switch (variant) {
      case ButtonVariant.TRADING:
        return styles.leverageButtonGradient;
      case ButtonVariant.FINANCIAL:
        return [
          buttonStyles.gradientContainer,
          {
            paddingVertical: 18,
            paddingHorizontal: 32,
            borderRadius: 28,
            minWidth: 280,
          }
        ];
      case ButtonVariant.PRIMARY:
        return styles.makeTradeButtonGradient;
      case ButtonVariant.MINIMAL:
        // For MINIMAL variant, use basic gradient container but let external styles override
        return buttonStyles.gradientContainer;
      default:
        return buttonStyles.gradientContainer;
    }
  }, [variant, buttonStyles]);

  // Get text style based on variant
  const getTextStyle = useCallback(() => {
    const baseTextStyle = [buttonStyles.text, buttonStyles.textSize];

    // Apply loading text color when loading and color is specified
    const colorOverride = (loading || isProcessingOrder) && loadingTextColor ? { color: loadingTextColor } : {};

    switch (variant) {
      case ButtonVariant.TRADING:
        return [styles.leverageButtonText, textStyle, colorOverride];
      case ButtonVariant.FINANCIAL:
        return [styles.depositActionButtonText, textStyle, colorOverride];
      case ButtonVariant.PRIMARY:
        return [styles.makeTradeButtonText, textStyle, colorOverride];
      case ButtonVariant.MINIMAL:
        // For MINIMAL variant, prioritize external textStyle
        return [baseTextStyle, textStyle, colorOverride];
      default:
        return [baseTextStyle, textStyle, colorOverride];
    }
  }, [variant, buttonStyles, textStyle, loading, isProcessingOrder, loadingTextColor]);

  // Render button content
  const renderButtonContent = () => {
    const currentText = getCurrentText();
    const finalTextStyle = getTextStyle();

    // For shimmer text (used in financial modals)
    if (useShimmerText && (loading || isProcessingOrder)) {
      // For FINANCIAL buttons, use a smaller text container to maintain button height
      if (variant === ButtonVariant.FINANCIAL) {
        return (
          <View style={{
            justifyContent: 'center',
            alignItems: 'center',
            width: '100%',
            minHeight: 20,
          }}>
            <ShimmerText
              text={loadingText || currentText}
              isActive={true}
              style={finalTextStyle}
            />
          </View>
        );
      }

      return (
        <View style={variant === ButtonVariant.TRADING ? styles.leverageButtonTextContainer : buttonStyles.textContainer}>
          <ShimmerText
            text={loadingText || currentText}
            isActive={true}
            style={finalTextStyle}
          />
        </View>
      );
    }

    // For state machine buttons (like LeverageDrawer)
    if (stateMachine && animationConfig?.textTransitions) {
      // For FINANCIAL buttons, use a smaller text container to maintain button height
      if (variant === ButtonVariant.FINANCIAL) {
        return (
          <View style={{
            justifyContent: 'center',
            alignItems: 'center',
            width: '100%',
            minHeight: 20,
          }}>
            <AnimatedButtonText
              currentStateData={buttonStateMachine.getCurrentStateData()}
              nextStateData={buttonStateMachine.getNextStateData()}
              isTransitioning={buttonStateMachine.isTransitioning}
              text={currentText}
              style={finalTextStyle}
            />
          </View>
        );
      }

      return (
        <View style={variant === ButtonVariant.TRADING ? styles.leverageButtonTextContainer : buttonStyles.textContainer}>
          <AnimatedButtonText
            currentStateData={buttonStateMachine.getCurrentStateData()}
            nextStateData={buttonStateMachine.getNextStateData()}
            isTransitioning={buttonStateMachine.isTransitioning}
            text={currentText}
            style={finalTextStyle}
          />
        </View>
      );
    }

    // Simple text for other buttons
    return (
      <Text
        style={finalTextStyle}
        numberOfLines={1}
        adjustsFontSizeToFit={true}
        minimumFontScale={0.7}
        allowFontScaling={true}
      >
        {currentText}
      </Text>
    );
  };

  const colors = getGradientColors();
  const buttonStyle = getButtonStyle();
  const gradientStyle = getGradientStyle();

  return (
    <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
      <TouchableOpacity
        style={[
          buttonStyle,
          // Apply disabled style only for non-FINANCIAL variants since FINANCIAL handles disabled state with gradient
          (disabled || (stateMachine && (loading || isProcessingOrder))) &&
          variant !== ButtonVariant.FINANCIAL &&
          buttonStyles.disabled
        ]}
        onPress={handlePress}
        disabled={disabled || (stateMachine && (loading || isProcessingOrder))}
        activeOpacity={0.8}
      >
        {colors && colors.length >= 2 ? (
          <LinearGradient
            colors={colors as [string, string, ...string[]]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={gradientStyle}
          >
            {renderButtonContent()}
          </LinearGradient>
        ) : (
          <View style={gradientStyle}>
            {renderButtonContent()}
          </View>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
};