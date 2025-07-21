import React, { useState, useEffect, useRef } from 'react';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  Animated, 
  KeyboardAvoidingView, 
  Platform,
  SafeAreaView
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useSelector } from 'react-redux';
import { RootState } from '@/shared/state/store';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';
import { SERVER_URL } from '@env';
import styles from './InviteCodeScreen.styles';
import AnimatedBackground from '../login-screen/AnimatedBackground';
import { Ionicons } from '@expo/vector-icons';

const SERVER_BASE_URL = SERVER_URL || 'http://localhost:3000';

const InviteCodeScreen = () => {
  const navigation = useAppNavigation();
  const walletAddress = useSelector((state: RootState) => state.auth.address);
  
  // State management
  const [inviteCode, setInviteCode] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const successAnim = useRef(new Animated.Value(0)).current;
  const inputGlowAnim = useRef(new Animated.Value(0)).current;
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  // Refs
  const inputRef = useRef<TextInput>(null);

  // Initialize animations
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  // Auto-focus input
  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 300);
    return () => clearTimeout(timer);
  }, []);

  // Clear error when user starts typing after an error
  const [lastInviteCode, setLastInviteCode] = useState('');
  useEffect(() => {
    if (errorMessage && inviteCode !== lastInviteCode) {
      setErrorMessage('');
    }
    setLastInviteCode(inviteCode);
  }, [inviteCode]);

  // Shimmer animation for button
  const startShimmerAnimation = () => {
    const animateShimmer = () => {
      Animated.sequence([
        Animated.timing(shimmerAnim, { 
          toValue: 1, 
          duration: 1000, 
          useNativeDriver: true 
        }),
        Animated.timing(shimmerAnim, { 
          toValue: 0, 
          duration: 1000, 
          useNativeDriver: true 
        }),
      ]).start(() => {
        if (isValidating) {
          animateShimmer(); // Loop while validating
        }
      });
    };
    animateShimmer();
  };

  const stopShimmerAnimation = () => {
    shimmerAnim.setValue(0);
  };

  // Format invite code input (uppercase, max 8 chars)
  const handleInviteCodeChange = (text: string) => {
    // Remove any non-alphanumeric characters and convert to uppercase
    const formattedCode = text.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8);
    setInviteCode(formattedCode);
  };

  // Validate invite code format
  const isValidCodeFormat = (code: string): boolean => {
    return /^[A-Z0-9]{8}$/.test(code);
  };

  // Handle submit
  const handleSubmit = async () => {
    if (!inviteCode.trim()) {
      setErrorMessage('Please enter an invite code.');
      return;
    }

    if (!isValidCodeFormat(inviteCode)) {
      setErrorMessage('Invite code must be exactly 8 alphanumeric characters.');
      return;
    }

    if (!walletAddress) {
      setErrorMessage('Wallet address not found. Please try logging in again.');
      return;
    }

    setIsValidating(true);
    setErrorMessage('');
    startShimmerAnimation();

    try {
      console.log('[InviteCodeScreen] Validating invite code:', inviteCode);
      
      const response = await fetch(`${SERVER_BASE_URL}/api/invite/validate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          code: inviteCode,
          walletAddress: walletAddress,
        }),
      });

      const data = await response.json();
      console.log('[InviteCodeScreen] API Response:', data);

      if (data.success) {
        // Show success animation
        setIsSuccess(true);
        Animated.spring(successAnim, {
          toValue: 1,
          tension: 50,
          friction: 8,
          useNativeDriver: true,
        }).start();

        // Navigate to home after success animation
        setTimeout(() => {
          console.log('[InviteCodeScreen] Invite code validated successfully, navigating to MainTabs');
          navigation.reset({
            index: 0,
            routes: [{ name: 'MainTabs' }],
          });
        }, 2000);
      } else {
        // Handle error
        let errorMsg = data.error || 'Invalid invite code. Please try again.';
        
        // Customize error messages for better UX
        if (errorMsg.includes('already used') || errorMsg.includes('already been used')) {
          errorMsg = 'This invite code has already been used by another user.';
        } else if (errorMsg.includes('already used an invite code')) {
          errorMsg = 'Your wallet has already used an invite code. Each wallet can only use one invite code.';
        } else if (errorMsg.includes('Invalid invite code') || errorMsg.includes('invalid') || errorMsg.toLowerCase().includes('not found')) {
          errorMsg = 'Invalid invite code. Please check your code and try again.';
        }
        
        setErrorMessage(errorMsg);
        
        // Shake animation for error
        Animated.sequence([
          Animated.timing(slideAnim, { toValue: -10, duration: 50, useNativeDriver: true }),
          Animated.timing(slideAnim, { toValue: 10, duration: 50, useNativeDriver: true }),
          Animated.timing(slideAnim, { toValue: -5, duration: 50, useNativeDriver: true }),
          Animated.timing(slideAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
        ]).start();
      }
    } catch (error: any) {
      console.error('[InviteCodeScreen] Network error:', error);
      
      let errorMsg = 'Connection error. Please check your internet connection and try again.';
      if (error?.message?.includes('fetch')) {
        errorMsg = 'Unable to connect to server. Please try again later.';
      }
      
      setErrorMessage(errorMsg);
    } finally {
      setIsValidating(false);
      stopShimmerAnimation();
    }
  };

  // Check if submit button should be enabled
  const isSubmitEnabled = inviteCode.length === 8 && !isValidating && !isSuccess;

  return (
    <View style={styles.fullScreenContainer}>
      <StatusBar
        style="light"
        backgroundColor="transparent"
        translucent={true}
      />
      
      <SafeAreaView style={styles.container}>
        <AnimatedBackground />
        
        <KeyboardAvoidingView
          style={styles.container}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        >
          <Animated.View 
            style={[
              styles.contentContainer,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              }
            ]}
          >
            {!isSuccess ? (
              <>
                {/* Header */}
                <View style={styles.headerContainer}>
                  <Text style={styles.titleText}>Enter Invite Code</Text>
                  <Text style={styles.subtitleText}>
                    You need a valid invite code to access the app
                  </Text>
                </View>

                {/* Input Container */}
                <View style={styles.inputContainer}>
                  <Text style={styles.inputLabel}>Invite Code</Text>
                  <Animated.View
                    style={[
                      { 
                        shadowColor: '#3AC1E1',
                        shadowOpacity: inputGlowAnim,
                        shadowRadius: inputGlowAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, 24],
                        }),
                        shadowOffset: {
                          width: 0,
                          height: inputGlowAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0, 8],
                          }),
                        },
                      }
                    ]}
                  >
                    <TextInput
                      ref={inputRef}
                      style={[
                        styles.textInput,
                        isInputFocused && styles.textInputFocused,
                        errorMessage && styles.textInputError,
                      ]}
                      value={inviteCode}
                      onChangeText={handleInviteCodeChange}
                      placeholder="XXXXXXXX"
                      placeholderTextColor="rgba(255, 255, 255, 0.3)"
                      maxLength={8}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      autoComplete="off"
                      returnKeyType="done"
                      onSubmitEditing={handleSubmit}
                      onFocus={() => {
                        setIsInputFocused(true);
                        Animated.timing(inputGlowAnim, {
                          toValue: 1,
                          duration: 200,
                          useNativeDriver: false,
                        }).start();
                      }}
                      onBlur={() => {
                        setIsInputFocused(false);
                        Animated.timing(inputGlowAnim, {
                          toValue: 0,
                          duration: 200,
                          useNativeDriver: false,
                        }).start();
                      }}
                      editable={!isValidating && !isSuccess}
                    />
                  </Animated.View>
                  
                  {/* Error Message Container */}
                  <View style={[
                    styles.errorContainer,
                    errorMessage && styles.errorContainerVisible
                  ]}>
                    {errorMessage ? (
                      <Text style={styles.errorText}>{errorMessage}</Text>
                    ) : null}
                  </View>
                </View>

                {/* Submit Button with Gradient */}
                <TouchableOpacity
                  style={[
                    styles.submitButton,
                    !isSubmitEnabled && styles.submitButtonDisabled,
                  ]}
                  onPress={handleSubmit}
                  disabled={!isSubmitEnabled}
                  activeOpacity={0.8}
                >
                  <LinearGradient
                    colors={
                      isSubmitEnabled 
                        ? ['#3AC1E1', '#2B9BBF', '#1F7A9D'] // Professional blue gradient
                        : ['rgba(255, 255, 255, 0.08)', 'rgba(255, 255, 255, 0.03)'] // Subtle disabled state
                    }
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      borderRadius: 16,
                    }}
                  />
                  {/* Shimmer overlay when validating */}
                  {isValidating && (
                    <Animated.View
                      style={[
                        styles.shimmerOverlay,
                        {
                          opacity: shimmerAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.3, 0.8],
                          }),
                        }
                      ]}
                    />
                  )}
                  <Text 
                    style={[
                      styles.submitButtonText,
                      !isSubmitEnabled && styles.submitButtonTextDisabled,
                    ]}
                  >
                    {isValidating ? 'Verifying...' : 'Verify Code'}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              // Success State
              <Animated.View 
                style={[
                  styles.successContainer,
                  {
                    opacity: successAnim,
                    transform: [
                      {
                        scale: successAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.8, 1],
                        }),
                      },
                    ],
                  }
                ]}
              >
                <View style={styles.successIcon}>
                  <LinearGradient
                    colors={['rgba(76, 217, 100, 0.2)', 'rgba(76, 217, 100, 0.05)']}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      borderRadius: 48,
                    }}
                  />
                  <Ionicons 
                    name="checkmark" 
                    size={48} 
                    color="#4CD964" 
                  />
                </View>
                <Text style={styles.successText}>
                  Welcome to Pluto!
                </Text>
                <Text style={styles.subtitleText}>
                  Your invite code has been verified successfully
                </Text>
              </Animated.View>
            )}
          </Animated.View>
        </KeyboardAvoidingView>

      </SafeAreaView>
    </View>
  );
};

export default InviteCodeScreen;