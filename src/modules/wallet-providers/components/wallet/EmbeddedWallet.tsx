import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, Alert, Platform, Image, Animated } from 'react-native';
import LottieView from 'lottie-react-native';
import Icons from '@/assets/svgs';
import { useAuth } from '@/modules/wallet-providers/hooks/useAuth';
import styles from '@/screens/Common/login-screen/LoginScreen.styles';
import { useCustomization } from '@/shared/config/CustomizationProvider';
import { useAppNavigation } from '@/shared/hooks/useAppNavigation';
import { useAppDispatch } from '@/shared/hooks/useReduxHooks';
import { loginSuccess } from '@/shared/state/auth/reducer';
import COLORS from '@/assets/colors';
import dogWakingAnimation from '@/assets/animation/dog-waking.json';
import { useAnalytics } from '@/shared/services/analyticsService';

import type { Web3MobileWallet } from '@solana-mobile/mobile-wallet-adapter-protocol-web3js';
import type { Cluster, PublicKey as SolanaPublicKey } from '@solana/web3.js';

// Add Solana Mobile image import
import SolanaMobileImage from '@/assets/images/solana-mobile.jpg';

// Animated Login Button Component
interface AnimatedLoginButtonProps {
  onPress: () => void;
  icon: React.ReactNode;
  text: string;
  isLoading?: boolean;
  isConnecting?: boolean; // New prop to control animation state
}

const AnimatedLoginButton: React.FC<AnimatedLoginButtonProps> = ({
  onPress,
  icon,
  text,
  isLoading = false,
  isConnecting = false,
}) => {
  const lottieRef = useRef<LottieView>(null);
  const arrowRotation = useRef(new Animated.Value(0)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(1)).current;

  // Play animation when connecting state changes
  useEffect(() => {
    if (isConnecting && lottieRef.current) {
      console.log(`[${text}] Starting dog animation`);
      lottieRef.current.play();
    }
  }, [isConnecting, text]);

  // Smooth transition animations when connecting state changes
  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: isConnecting ? 0.9 : 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [isConnecting, fadeAnim]);

  const handlePress = () => {
    // Don't allow new presses while connecting or loading
    if (isConnecting || isLoading) {
      console.log(`[${text}] Button press blocked - already connecting`);
      return;
    }

    console.log(`[${text}] Button pressed`);

    // Start button press animation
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

    // Start arrow flip animation
    Animated.timing(arrowRotation, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start(() => {
      // Reset arrow rotation after animation
      arrowRotation.setValue(0);
    });

    // Call the actual onPress handler
    onPress();
  };

  const arrowRotationStyle = arrowRotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  // Enhanced button styling when connecting
  const buttonStyle = [
    styles.loginButton,
    isConnecting && {
      borderColor: COLORS.brandPrimary,
      borderWidth: 2,
      backgroundColor: COLORS.darkerBackground,
    }
  ];

  const textStyle = [
    styles.buttonText,
    isConnecting && {
      color: COLORS.white,
      fontWeight: '600' as const,
    }
  ];

  return (
    <Animated.View style={{ 
      transform: [{ scale: buttonScale }],
      opacity: fadeAnim,
    }}>
      <TouchableOpacity 
        style={buttonStyle} 
        onPress={handlePress} 
        disabled={isLoading || isConnecting}
      >
        <View style={styles.buttonContent}>
          <View style={{ 
            width: 40, 
            height: 40, 
            justifyContent: 'center', 
            alignItems: 'center',
            backgroundColor: isConnecting ? COLORS.brandPrimary + '20' : 'transparent',
            borderRadius: 20,
            borderWidth: isConnecting ? 2 : 0,
            borderColor: COLORS.brandPrimary
          }}>
            {isConnecting ? (
              <LottieView
                ref={lottieRef}
                source={dogWakingAnimation}
                style={{ 
                  width: 40, 
                  height: 40,
                }}
                loop={true}
                autoPlay={true}
                resizeMode="contain"
              />
            ) : (
              <View style={{ width: 24, height: 24, justifyContent: 'center', alignItems: 'center' }}>
                {icon}
              </View>
            )}
          </View>
          <Text style={textStyle}>
            {isConnecting ? 'Connecting...' : text}
          </Text>
        </View>
        <Animated.View 
          style={[
            styles.arrowCircle,
            isConnecting && { backgroundColor: COLORS.brandPrimary },
            { transform: [{ rotate: arrowRotationStyle }] }
          ]}
        >
          <Text style={[
            styles.arrowText,
            isConnecting && { color: COLORS.white }
          ]}>›</Text>
        </Animated.View>
      </TouchableOpacity>
    </Animated.View>
  );
};

type TransactFunction = <T>(
  callback: (wallet: Web3MobileWallet) => Promise<T>
) => Promise<T>;

let transact: TransactFunction | undefined;
let PublicKey: typeof SolanaPublicKey | undefined;
let Buffer: { from: (data: string, encoding: string) => Uint8Array } | undefined;

// Only attempt to load Android-specific modules if we're on Android
// And wrap in try/catch to handle Expo Go environment
if (Platform.OS === 'android') {
  try {
    // Attempt to load MWA module
    const mwaModule = require('@solana-mobile/mobile-wallet-adapter-protocol-web3js');
    transact = mwaModule.transact as TransactFunction;
  } catch (error) {
    console.warn('Mobile Wallet Adapter not available:', error);
  }

  try {
    // Attempt to load Web3 module
    const web3Module = require('@solana/web3.js');
    PublicKey = web3Module.PublicKey;
  } catch (error) {
    console.warn('Solana Web3 module not available:', error);
  }

  try {
    // Attempt to load Buffer module
    const bufferModule = require('buffer');
    Buffer = bufferModule.Buffer;
  } catch (error) {
    console.warn('Buffer module not available:', error);
  }
}

export interface EmbeddedWalletAuthProps {
  onWalletConnected: (info: {
    provider: 'privy' | 'mwa';
    address: string;
  }) => void;
  onAuthStart?: () => void;
  onAuthError?: () => void;
  authMode?: 'login' | 'signup';
  isAuthenticating?: boolean;
}

const EmbeddedWalletAuth: React.FC<EmbeddedWalletAuthProps> = ({
  onWalletConnected,
  onAuthStart,
  onAuthError,
  authMode = 'login',
  isAuthenticating = false,
}) => {
  const {
    status,
    loginWithGoogle,
    loginWithApple,
    loginWithEmail,
    user,
    solanaWallet,
  } = useAuth();

  const { auth: authConfig } = useCustomization();
  const navigation = useAppNavigation();
  const dispatch = useAppDispatch();
  const analytics = useAnalytics();
  
  // Local state to track which button is connecting
  const [connectingButton, setConnectingButton] = useState<string | null>(null);
  // Track if authentication has actually started
  const [authStarted, setAuthStarted] = useState(false);

  // Debug logging for authentication state
  useEffect(() => {
    console.log('[EmbeddedWalletAuth] Auth state:', {
      isAuthenticating,
      connectingButton,
      authStarted,
      user: !!user,
      solanaWallet: !!solanaWallet
    });
  }, [isAuthenticating, connectingButton, authStarted, user, solanaWallet]);
  
  // Track when authentication actually starts
  useEffect(() => {
    if (isAuthenticating && !authStarted) {
      console.log('[EmbeddedWalletAuth] Authentication started');
      setAuthStarted(true);
    }
  }, [isAuthenticating, authStarted]);

  // Reset connecting button only when authentication that was started completes
  useEffect(() => {
    if (authStarted && !isAuthenticating && connectingButton) {
      console.log('[EmbeddedWalletAuth] Authentication completed - resetting connecting button');
      const resetTimeout = setTimeout(() => {
        setConnectingButton(null);
        setAuthStarted(false);
      }, 500); // Small delay for smooth transition
      
      return () => clearTimeout(resetTimeout);
    }
  }, [authStarted, isAuthenticating, connectingButton]);

  const loginWithMWA = async () => {
    console.log('[EmbeddedWalletAuth] MWA login button pressed');
    setConnectingButton('mwa');
    onAuthStart?.(); // Notify parent that auth is starting
    
    // Track MWA login attempt
    analytics.trackButtonPress('Continue with MWA', 'LoginScreen');
    analytics.trackLoginStarted({
      provider: 'mwa',
      login_method: 'mwa',
    });
    
    try {
      // Check if we're on Android AND if all required modules are available
      if (Platform.OS !== 'android') {
        console.log('MWA not supported on this platform');
        analytics.trackLoginFailure({
          provider: 'mwa',
          login_method: 'mwa',
          error_message: 'MWA not supported on this platform',
        });
        setConnectingButton(null);
        setAuthStarted(false);
        onAuthError?.();
        return;
      }

      // Check if MWA modules are available (might not be in Expo Go)
      if (!transact || !PublicKey || !Buffer) {
        console.log('MWA modules not available in this environment');
        analytics.trackLoginFailure({
          provider: 'mwa',
          login_method: 'mwa',
          error_message: 'MWA modules not available in this environment',
        });
        setConnectingButton(null);
        setAuthStarted(false);
        onAuthError?.();
        return;
      }

      const APP_IDENTITY = {
        name: 'Solana App Kit',
        uri: 'https://solanaappkit.com',
        icon: 'favicon.ico',
      };

      const authorizationResult = await transact(async (wallet: Web3MobileWallet) => {
        return await wallet.authorize({
          chain: 'solana:mainnet',
          identity: APP_IDENTITY,
          sign_in_payload: {
            domain: 'solanaappkit.com',
            statement: 'You are signing in to Solana App Kit',
            uri: 'https://solanaappkit.com',
          },
        });
      });

      if (authorizationResult?.accounts?.length) {
        // Convert base64 pubkey to a Solana PublicKey
        const encodedPublicKey = authorizationResult.accounts[0].address;
        const publicKeyBuffer = Buffer.from(encodedPublicKey, 'base64');
        const publicKey = new PublicKey(publicKeyBuffer);
        const base58Address = publicKey.toBase58();

        console.log('MWA connection successful, address:', base58Address);

        // Track successful MWA login
        analytics.trackLoginSuccess({
          provider: 'mwa',
          login_method: 'mwa',
          wallet_address: base58Address,
        });

        analytics.trackWalletConnected({
          provider: 'mwa',
          wallet_address: base58Address,
          login_method: 'mwa',
        });

        // Identify user with wallet address
        analytics.identifyUser(base58Address, {
          provider: 'mwa',
          login_method: 'mwa',
          wallet_address: base58Address,
        });

        // First dispatch the loginSuccess action directly
        dispatch(
          loginSuccess({
            provider: 'mwa',
            address: base58Address,
          })
        );

        // Then call the onWalletConnected callback
        onWalletConnected({
          provider: 'mwa',
          address: base58Address,
        });

        // Navigate to MainTabs after a short delay
        setTimeout(() => {
          navigation.navigate('MainTabs' as never);
        }, 100);
      } else {
        console.log('MWA connection failed: No accounts found');
        analytics.trackLoginFailure({
          provider: 'mwa',
          login_method: 'mwa',
          error_message: 'No accounts found in MWA authorization result',
        });
        setConnectingButton(null);
        setAuthStarted(false);
        onAuthError?.();
      }
    } catch (error) {
      console.log('MWA connection cancelled or failed:', error);
      
      // Track MWA login failure or cancellation
      const errorMessage = error instanceof Error ? error.message : String(error);
      const isUserCancellation = errorMessage.includes('cancelled') || errorMessage.includes('cancel');
      
      if (isUserCancellation) {
        analytics.trackLoginCancelled({
          provider: 'mwa',
          login_method: 'mwa',
          error_message: errorMessage,
        });
      } else {
        analytics.trackLoginFailure({
          provider: 'mwa',
          login_method: 'mwa',
          error_message: errorMessage,
        });
      }
      
      setConnectingButton(null);
      setAuthStarted(false);
      onAuthError?.();
    }
  };

  // If user + solanaWallet are present, it implies a Privy login
  useEffect(() => {
    if (authConfig.provider === 'privy' && user && onWalletConnected) {
      console.log('Checking Privy wallet status after auth...');
      
      if (!solanaWallet) {
        console.log('Solana wallet not available yet');
        return;
      }
      
      // Check if it's the Privy SDK wallet type with status property
      const isPrivySDKWallet = solanaWallet && 'status' in solanaWallet;
      console.log('Is Privy SDK wallet:', isPrivySDKWallet);
      
      // Handle case where wallet isn't created yet (if it's the SDK type)
      if (isPrivySDKWallet && solanaWallet.status === 'not-created') {
        console.log('Wallet not created, waiting for creation...');
        // We'll let the monitorSolanaWallet function in useAuth handle creation
        return;
      }
      
      // If we have a connected wallet with wallets in the array, use it
      if (solanaWallet.wallets && solanaWallet.wallets.length > 0) {
        const wallet = solanaWallet.wallets[0];
        const walletPublicKey = wallet.publicKey;
        
        // Only proceed if we have a valid public key
        if (walletPublicKey) {
          console.log('Found Solana wallet with public key:', walletPublicKey);
          onWalletConnected({ provider: 'privy', address: walletPublicKey });
        } else {
          console.log('Wallet found but public key is null');
        }
      } else if (isPrivySDKWallet && solanaWallet.status === 'connected') {
        console.log('Wallet shows connected but no wallets in array');
      }
    }
  }, [user, onWalletConnected, solanaWallet, authConfig.provider]);

  // Handle login with error handling
  const handleGoogleLogin = async () => {
    console.log('[EmbeddedWalletAuth] Google login button pressed');
    setConnectingButton('google');
    onAuthStart?.(); // Notify parent that auth is starting
    
    // Track Google login button press
    analytics.trackButtonPress('Continue with Google', 'LoginScreen');
    
    try {
      if (loginWithGoogle) {
        console.log('Logging in with Google and passing navigation');
        await loginWithGoogle();
        // Navigation will now be handled inside loginWithGoogle
      }
    } catch (error) {
      console.log('Google login cancelled or failed:', error);
      setConnectingButton(null);
      setAuthStarted(false);
      onAuthError?.();
    }
  };

  const handleAppleLogin = async () => {
    console.log('[EmbeddedWalletAuth] Apple login button pressed');
    setConnectingButton('apple');
    onAuthStart?.(); // Notify parent that auth is starting
    
    // Track Apple login button press
    analytics.trackButtonPress('Continue with Apple', 'LoginScreen');
    
    try {
      if (loginWithApple) {
        console.log('Starting Apple login in EmbeddedWallet...');
        
        // Check if we're on iOS
        if (Platform.OS !== 'ios') {
          console.log('Apple login not available on this platform');
          analytics.trackLoginFailure({
            provider: 'privy',
            login_method: 'apple',
            error_message: 'Apple login not available on this platform',
          });
          setConnectingButton(null);
          setAuthStarted(false);
          onAuthError?.();
          return;
        }
        
        await loginWithApple();
        // Navigation will now be handled inside loginWithApple
      }
    } catch (error) {
      console.log('Apple login cancelled or failed:', error);
      
      // Handle cancellation silently - no alerts for user cancellations
      if (error instanceof Error && (error.message.includes('cancelled') || error.message.includes('cancel'))) {
        console.log('User cancelled Apple login');
        setConnectingButton(null);
        setAuthStarted(false);
        onAuthError?.();
        return;
      }
      
      // For non-cancellation errors, just log and reset silently
      console.log('Apple login error:', error);
      setConnectingButton(null);
      setAuthStarted(false);
      onAuthError?.();
    }
  };

  const handleEmailLogin = async () => {
    console.log('[EmbeddedWalletAuth] Email login button pressed');
    setConnectingButton('email');
    onAuthStart?.(); // Notify parent that auth is starting
    
    // Track Email login button press
    analytics.trackButtonPress('Continue with Email', 'LoginScreen');
    
    try {
      console.log('Starting email login process...');
      if (loginWithEmail) {
        await loginWithEmail();
        console.log('Email login successful, proceeding to wallet monitoring');
        // The onWalletConnected callback in monitorSolanaWallet will handle the next steps
      }
    } catch (error) {
      console.log('Email login cancelled or failed:', error);
      setConnectingButton(null);
      setAuthStarted(false);
      onAuthError?.();
    }
  };

  return (
    <View style={styles.bottomButtonsContainer}>
      {Platform.OS === 'android' && transact && PublicKey && Buffer && (
        <AnimatedLoginButton
          onPress={loginWithMWA}
          icon={
            <Image 
              source={SolanaMobileImage} 
              style={{ width: 24, height: 24, borderRadius: 12 }} 
            />
          }
          text="Continue with MWA"
          isConnecting={connectingButton === 'mwa'}
        />
      )}

      <AnimatedLoginButton
        onPress={handleGoogleLogin}
        icon={<Icons.Google width={24} height={24} />}
        text="Continue with Google"
        isConnecting={connectingButton === 'google'}
      />

      {Platform.OS === 'ios' && (
        <AnimatedLoginButton
          onPress={handleAppleLogin}
          icon={<Icons.Apple width={24} height={24} fill={COLORS.white} />}
          text="Continue with Apple"
          isConnecting={connectingButton === 'apple'}
        />
      )}

      <AnimatedLoginButton
        onPress={handleEmailLogin}
        icon={<Icons.Device width={24} height={24} stroke={COLORS.white} />}
        text="Continue with Email"
        isConnecting={connectingButton === 'email'}
      />
    </View>
  );
};

export default EmbeddedWalletAuth;
