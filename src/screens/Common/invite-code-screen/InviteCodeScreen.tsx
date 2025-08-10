import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Animated,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  Modal,
  Clipboard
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

  // Waitlist drawer state
  const [isDrawerVisible, setIsDrawerVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [telegram, setTelegram] = useState('');
  const [isSubmittingWaitlist, setIsSubmittingWaitlist] = useState(false);
  const [waitlistError, setWaitlistError] = useState('');
  const [waitlistSuccess, setWaitlistSuccess] = useState(false);

  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const successAnim = useRef(new Animated.Value(0)).current;
  const inputGlowAnim = useRef(new Animated.Value(0)).current;
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const drawerSlideAnim = useRef(new Animated.Value(0)).current;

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

  // Track last invite code for reference (no longer needed for error clearing)
  const [lastInviteCode, setLastInviteCode] = useState('');

  // Auto-focus input after error or any state change
  useEffect(() => {
    if (errorMessage && inputRef.current) {
      // Small delay to ensure DOM is updated
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    }
  }, [errorMessage]);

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
    console.log(`[InviteCodeChange] Original: "${text}", Formatted: "${formattedCode}", Length: ${formattedCode.length}`);
    setInviteCode(formattedCode);

    // Clear any existing error message immediately when typing
    if (errorMessage) {
      setErrorMessage('');
    }

    // Auto-submit when 8 characters are entered and valid format
    if (formattedCode.length === 8 && isValidCodeFormat(formattedCode) && !isValidating && !isSuccess) {
      console.log(`[InviteCodeChange] Auto-submit triggered for: "${formattedCode}"`);
      setTimeout(() => {
        handleSubmit(formattedCode);
      }, 150); // Slightly longer delay to ensure state is fully updated
    } else {
      console.log(`[InviteCodeChange] Auto-submit NOT triggered. Length: ${formattedCode.length}, Valid: ${isValidCodeFormat(formattedCode)}, Validating: ${isValidating}, Success: ${isSuccess}`);
    }
  };

  // Validate invite code format
  const isValidCodeFormat = (code: string): boolean => {
    const isValid = /^[A-Z0-9]{8}$/.test(code);
    console.log(`[InviteCodeScreen] Validating code "${code}": ${isValid}`);
    return isValid;
  };

  // Handle submit
  const handleSubmit = async (codeToSubmit?: string) => {
    const codeToUse = codeToSubmit || inviteCode;
    console.log(`[InviteCodeScreen] handleSubmit called with code: "${codeToUse}" (passed: "${codeToSubmit}", state: "${inviteCode}")`);

    if (!codeToUse.trim()) {
      setErrorMessage('Please enter an invite code.');
      return;
    }

    if (!isValidCodeFormat(codeToUse)) {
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
      console.log('[InviteCodeScreen] Validating invite code:', codeToUse);

      const response = await fetch(`${SERVER_BASE_URL}/api/invite/validate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          code: codeToUse,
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

  // Drawer functions
  const openDrawer = () => {
    setIsDrawerVisible(true);
    Animated.timing(drawerSlideAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
  };

  const closeDrawer = () => {
    Animated.timing(drawerSlideAnim, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start(() => {
      setIsDrawerVisible(false);
      setWaitlistError('');
      setWaitlistSuccess(false);
    });
  };

  // Validate email
  const isValidEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  // Handle waitlist submission
  const handleWaitlistSubmit = async () => {
    if (!email.trim()) {
      setWaitlistError('Please enter your email address.');
      return;
    }

    if (!isValidEmail(email)) {
      setWaitlistError('Please enter a valid email address.');
      return;
    }

    setIsSubmittingWaitlist(true);
    setWaitlistError('');

    try {
      const payload = {
        email: email.trim(),
        telegram: telegram.trim() || undefined,
        timestamp: new Date().toISOString(),
      };

      const response = await fetch('https://plutomobile.app/api/waitlist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        setWaitlistSuccess(true);
        setEmail('');
        setTelegram('');

        // Close drawer after 2 seconds
        setTimeout(() => {
          closeDrawer();
        }, 2000);
      } else {
        const errorData = await response.json();
        setWaitlistError(errorData.error || 'Failed to join waitlist. Please try again.');
      }
    } catch (error) {
      console.error('[WaitlistSubmit] Network error:', error);
      setWaitlistError('Connection error. Please check your internet and try again.');
    } finally {
      setIsSubmittingWaitlist(false);
    }
  };

  // Check if waitlist submit button should be enabled
  const isWaitlistSubmitEnabled = email.trim() && isValidEmail(email) && !isSubmittingWaitlist && !waitlistSuccess;

  // Handle paste functionality
  const handlePaste = async () => {
    try {
      const clipboardContent = await Clipboard.getString();
      if (clipboardContent) {
        handleInviteCodeChange(clipboardContent);
      }
    } catch (error) {
      console.log('Failed to read clipboard:', error);
    }
  };

  // Force focus on any interaction in the input area
  const handleInputAreaPress = () => {
    if (inputRef.current && !isValidating && !isSuccess) {
      inputRef.current.focus();
      setIsInputFocused(true);
      Animated.timing(inputGlowAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: false,
      }).start();
    }
  };

  return (
    <View style={styles.fullScreenContainer}>
      <StatusBar
        style="light"
        backgroundColor="transparent"
        translucent={true}
      />

      <SafeAreaView style={styles.container}>
        <AnimatedBackground disableShootingStars={true} />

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
                  {/* <Text style={styles.subtitleText}>
                    You need a valid invite code to access the app
                  </Text> */}
                </View>

                {/* Input Container */}
                <TouchableOpacity
                  style={styles.inputContainer}
                  onPress={handleInputAreaPress}
                  activeOpacity={1}
                >
                  <Text style={styles.inputLabel}>Invite Code</Text>
                  <View style={styles.inputWrapper}>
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
                        keyboardAppearance="dark"
                        onSubmitEditing={() => handleSubmit()}
                        onFocus={() => {
                          setIsInputFocused(true);
                          Animated.timing(inputGlowAnim, {
                            toValue: 1,
                            duration: 200,
                            useNativeDriver: false,
                          }).start();
                        }}
                        onBlur={() => {
                          // Don't actually blur if there's an error - keep it focused
                          if (!errorMessage) {
                            setIsInputFocused(false);
                            Animated.timing(inputGlowAnim, {
                              toValue: 0,
                              duration: 200,
                              useNativeDriver: false,
                            }).start();
                          } else {
                            // Re-focus immediately if there's an error
                            setTimeout(() => {
                              inputRef.current?.focus();
                            }, 50);
                          }
                        }}
                        editable={!isValidating && !isSuccess}
                        blurOnSubmit={false}
                        autoFocus={true}
                      />
                    </Animated.View>
                  </View>

                  {/* Paste Button */}
                  <TouchableOpacity
                    style={styles.pasteButton}
                    onPress={handlePaste}
                    disabled={isValidating || isSuccess}
                    activeOpacity={0.7}
                  >
                    <View style={styles.pasteButtonContent}>
                      <Ionicons
                        name="clipboard-outline"
                        size={16}
                        color="rgba(60, 193, 225, 0.8)"
                        style={styles.pasteIcon}
                      />
                      <Text style={styles.pasteButtonText}>Paste</Text>
                    </View>
                  </TouchableOpacity>

                  {/* Error Message Container */}
                  <View style={[
                    styles.errorContainer,
                    errorMessage && styles.errorContainerVisible
                  ]}>
                    {errorMessage ? (
                      <Text style={styles.errorText}>{errorMessage}</Text>
                    ) : null}
                  </View>
                </TouchableOpacity>

                {/* Submit Button with Gradient */}
                <TouchableOpacity
                  style={[
                    styles.submitButton,
                    !isSubmitEnabled && styles.submitButtonDisabled,
                  ]}
                  onPress={() => handleSubmit()}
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

                {/* Join Waitlist Text */}
                <TouchableOpacity onPress={openDrawer}>
                  <Text style={styles.joinWaitlistText}>
                    Don't have invite code? Join waitlist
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

        {/* Waitlist Drawer Modal */}
        <Modal
          visible={isDrawerVisible}
          transparent={true}
          animationType="none"
          onRequestClose={closeDrawer}
        >
          <View style={styles.drawerOverlay}>
            <TouchableOpacity
              style={styles.drawerBackdrop}
              activeOpacity={1}
              onPress={closeDrawer}
            />
            <Animated.View
              style={[
                styles.drawerContainer,
                {
                  transform: [
                    {
                      translateY: drawerSlideAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [500, 0],
                      }),
                    },
                  ],
                  opacity: drawerSlideAnim,
                }
              ]}
            >
              <KeyboardAvoidingView
                style={styles.drawerContent}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              >
                {!waitlistSuccess ? (
                  <>
                    {/* Drawer Header */}
                    <View style={styles.drawerHeader}>
                      <TouchableOpacity
                        style={styles.closeButton}
                        onPress={closeDrawer}
                      >
                        <Ionicons name="close" size={24} color="rgba(255, 255, 255, 0.8)" />
                      </TouchableOpacity>
                      <Text style={styles.drawerTitle}>Join the Waitlist</Text>
                      <Text style={styles.drawerSubtitle}>
                        Be the first to know when Pluto Mobile is available.
                      </Text>
                    </View>

                    {/* Email Input */}
                    <View style={styles.drawerInputContainer}>
                      <Text style={styles.drawerInputLabel}>Email*</Text>
                      <TextInput
                        style={styles.drawerTextInput}
                        value={email}
                        onChangeText={setEmail}
                        placeholder="your@email.com"
                        placeholderTextColor="rgba(255, 255, 255, 0.4)"
                        keyboardType="email-address"
                        keyboardAppearance="dark"
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                    </View>

                    {/* Telegram Input */}
                    <View style={styles.drawerInputContainer}>
                      <Text style={styles.drawerInputLabel}>Telegram (Optional)</Text>
                      <TextInput
                        style={styles.drawerTextInput}
                        value={telegram}
                        onChangeText={setTelegram}
                        placeholder="@username"
                        placeholderTextColor="rgba(255, 255, 255, 0.4)"
                        keyboardAppearance="dark"
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                    </View>

                    {/* Error Message */}
                    {waitlistError ? (
                      <Text style={styles.drawerErrorText}>{waitlistError}</Text>
                    ) : null}

                    {/* Submit Button */}
                    <TouchableOpacity
                      style={[
                        styles.drawerSubmitButton,
                        !isWaitlistSubmitEnabled && styles.drawerSubmitButtonDisabled,
                      ]}
                      onPress={handleWaitlistSubmit}
                      disabled={!isWaitlistSubmitEnabled}
                    >
                      <LinearGradient
                        colors={
                          isWaitlistSubmitEnabled
                            ? ['#3AC1E1', '#2B9BBF', '#1F7A9D']
                            : ['rgba(255, 255, 255, 0.08)', 'rgba(255, 255, 255, 0.03)']
                        }
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.drawerButtonGradient}
                      />
                      <Text
                        style={[
                          styles.drawerSubmitButtonText,
                          !isWaitlistSubmitEnabled && styles.drawerSubmitButtonTextDisabled,
                        ]}
                      >
                        {isSubmittingWaitlist ? 'Submitting...' : 'Submit'}
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  // Success State
                  <View style={styles.drawerSuccessContainer}>
                    <View style={styles.drawerSuccessIcon}>
                      <Ionicons name="checkmark" size={32} color="#4CD964" />
                    </View>
                    <Text style={styles.drawerSuccessTitle}>You're on the list!</Text>
                    <Text style={styles.drawerSuccessText}>
                      We'll notify you when Pluto is ready for you 🐶
                    </Text>
                  </View>
                )}
              </KeyboardAvoidingView>
            </Animated.View>
          </View>
        </Modal>

      </SafeAreaView>
    </View >
  );
};

export default InviteCodeScreen;