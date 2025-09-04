import { StyleSheet } from 'react-native';
import COLORS from '@/assets/colors';
import TYPOGRAPHY from '@/assets/typography';
import { ButtonVariant, ButtonSize } from './types';

export const getButtonStyles = (variant: ButtonVariant, size: ButtonSize) => {
  const baseStyles = StyleSheet.create({
    // Base button container
    button: {
      borderRadius: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 8,
      overflow: 'hidden',
    },
    
    // Gradient container
    gradientContainer: {
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%',
    },
    
    // Text container for animations
    textContainer: {
      position: 'relative',
      height: 40, // Increased from 20 to 40 to accommodate smooth animations
      justifyContent: 'center',
      alignItems: 'center',
      width: '100%',
      overflow: 'visible', // Prevent text clipping during animations
    },
    
    // Base text style
    text: {
      color: COLORS.white,
      fontWeight: 'bold',
      textAlign: 'center',
    },
    
    // Disabled state
    disabled: {
      opacity: 0.7,
    },
    
    // Loading state
    loading: {
      opacity: 0.8,
    }
  });

  // Size-specific styles
  const sizeStyles = {
    [ButtonSize.SMALL]: {
      paddingVertical: 12,
      paddingHorizontal: 16,
      minHeight: 44,
    },
    [ButtonSize.MEDIUM]: {
      paddingVertical: 14,
      paddingHorizontal: 20,
      minHeight: 48,
    },
    [ButtonSize.LARGE]: {
      paddingVertical: 18,
      paddingHorizontal: 24,
      minHeight: 56,
    }
  };

  // Text size styles
  const textSizeStyles = {
    [ButtonSize.SMALL]: {
      fontSize: 14,
    },
    [ButtonSize.MEDIUM]: {
      fontSize: 15,
    },
    [ButtonSize.LARGE]: {
      fontSize: 16,
    }
  };

  // Variant-specific styles
  const variantStyles = {
    [ButtonVariant.PRIMARY]: {
      // Standard primary button - will use gradients
    },
    [ButtonVariant.FINANCIAL]: {
      // Financial transaction buttons (deposit/withdraw)
      backgroundColor: COLORS.brandPrimary,
    },
    [ButtonVariant.TRADING]: {
      // Trading buttons (long/short)
      // Gradient colors will be passed via props
    },
    [ButtonVariant.MINIMAL]: {
      backgroundColor: COLORS.bgBlue,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.1)',
      shadowOpacity: 0.1,
      elevation: 2,
    }
  };

  return {
    ...baseStyles,
    buttonSize: sizeStyles[size],
    textSize: textSizeStyles[size],
    variant: variantStyles[variant],
  };
};

// Specific styles for different use cases
export const styles = StyleSheet.create({
  // LeverageDrawer button styles
  leverageButton: {
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    overflow: 'hidden',
  },
  
  leverageButtonGradient: {
    paddingVertical: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  
  leverageButtonTextContainer: {
    position: 'relative',
    height: 40, // Increased from 20 to 40 to accommodate smooth animations
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    overflow: 'visible', // Prevent text clipping during animations
  },
  
  leverageButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
  
  // Holdings button styles
  makeTradeButton: {
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  
  makeTradeButtonGradient: {
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  makeTradeButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  
  // Deposit/Withdraw modal button styles
  depositActionButton: {
    paddingVertical: 18,
    paddingHorizontal: 32,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 24,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    overflow: 'hidden',
    minWidth: 280,
  },
  
  depositActionButtonText: {
    color: COLORS.background,
    fontSize: 15,
    fontWeight: 'bold',
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  
  // Create account button styles
  createAccountButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'transparent',
    borderTopWidth: 1.55,
    borderLeftWidth: 1.55,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderTopColor: '#FFFFFF',
    borderLeftColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#F2F2F2',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 8.5,
    elevation: 8,
  },
  
  // Minimum/disabled button styles
  minimumButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingVertical: 18,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 24,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  
  minimumButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  }
});

// Trading gradients
export const TRADING_GRADIENTS = {
  LONG: ['#22c55e', '#16a34a', '#15803d'], // Green gradient for long
  SHORT: ['#ef4444', '#dc2626', '#b91c1c'], // Red gradient for short
  PRIMARY: ['#3E63DD', '#00A3FF'], // Primary blue gradient
  FINANCIAL: [COLORS.brandPrimary, COLORS.brandBlue], // Financial action gradient
  FINANCIAL_DISABLED: ['rgba(58, 193, 225, 0.3)', 'rgba(137, 234, 246, 0.3)'], // Disabled financial gradient
};