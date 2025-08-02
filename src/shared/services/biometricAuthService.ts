import * as LocalAuthentication from 'expo-local-authentication';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BIOMETRIC_ENABLED_KEY = 'biometric_enabled';
const BIOMETRIC_FALLBACK_ENABLED_KEY = 'biometric_fallback_enabled';

export interface BiometricAuthResult {
  success: boolean;
  error?: string;
  biometricType?: string;
}

class BiometricAuthService {
  private isInitialized = false;
  private isSupported = false;
  private availableTypes: LocalAuthentication.AuthenticationType[] = [];

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Check if biometric authentication is supported
      this.isSupported = await LocalAuthentication.hasHardwareAsync();
      
      if (this.isSupported) {
        // Get available biometric types
        this.availableTypes = await LocalAuthentication.supportedAuthenticationTypesAsync();
        const isEnrolled = await LocalAuthentication.isEnrolledAsync();
        console.log('🔐 Biometric auth initialized:', {
          isSupported: this.isSupported,
          availableTypes: this.availableTypes,
          isEnrolled
        });
      } else {
        console.log('🔐 Biometric auth not supported on this device');
      }

      this.isInitialized = true;
    } catch (error) {
      console.error('❌ Failed to initialize biometric auth:', error);
      this.isSupported = false;
      this.isInitialized = true;
    }
  }

  async isBiometricSupported(): Promise<boolean> {
    await this.initialize();
    return this.isSupported && this.availableTypes.length > 0;
  }

  async isBiometricEnrolled(): Promise<boolean> {
    await this.initialize();
    if (!this.isSupported) return false;
    
    try {
      return await LocalAuthentication.isEnrolledAsync();
    } catch (error) {
      console.error('Error checking biometric enrollment:', error);
      return false;
    }
  }

  async getBiometricType(): Promise<string> {
    await this.initialize();
    
    if (this.availableTypes.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
      return 'Face ID';
    } else if (this.availableTypes.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
      return 'Touch ID';
    } else if (this.availableTypes.includes(LocalAuthentication.AuthenticationType.IRIS)) {
      return 'Iris';
    }
    
    return 'Biometric';
  }

  async authenticate(reason?: string): Promise<BiometricAuthResult> {
    await this.initialize();

    if (!this.isSupported) {
      return {
        success: false,
        error: 'Biometric authentication not supported on this device'
      };
    }

    const isEnrolled = await this.isBiometricEnrolled();
    if (!isEnrolled) {
      return {
        success: false,
        error: 'No biometric data enrolled on this device'
      };
    }

    try {
      const biometricType = await this.getBiometricType();
      const defaultReason = `Use ${biometricType} to unlock the app`;
      
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: reason || defaultReason,
        fallbackLabel: 'Use Passcode',
        disableDeviceFallback: false,
        cancelLabel: 'Cancel'
      });

      if (result.success) {
        return {
          success: true,
          biometricType
        };
      } else {
        return {
          success: false,
          error: result.error || 'Authentication failed'
        };
      }
    } catch (error) {
      console.error('Biometric authentication error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Authentication failed'
      };
    }
  }

  async isBiometricEnabled(): Promise<boolean> {
    try {
      const enabled = await AsyncStorage.getItem(BIOMETRIC_ENABLED_KEY);
      return enabled === 'true';
    } catch (error) {
      console.error('Error reading biometric enabled setting:', error);
      return false;
    }
  }

  async setBiometricEnabled(enabled: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(BIOMETRIC_ENABLED_KEY, enabled.toString());
    } catch (error) {
      console.error('Error saving biometric enabled setting:', error);
      throw error;
    }
  }

  async shouldRequireBiometric(): Promise<boolean> {
    const isEnabled = await this.isBiometricEnabled();
    const isSupported = await this.isBiometricSupported();
    const isEnrolled = await this.isBiometricEnrolled();
    
    return isEnabled && isSupported && isEnrolled;
  }

  async enableBiometricAuth(): Promise<BiometricAuthResult> {
    // First authenticate to enable biometric auth
    const authResult = await this.authenticate('Enable biometric authentication for app security');
    
    if (authResult.success) {
      await this.setBiometricEnabled(true);
    }
    
    return authResult;
  }

  async disableBiometricAuth(): Promise<void> {
    await this.setBiometricEnabled(false);
  }
}

export const biometricAuthService = new BiometricAuthService();
export default biometricAuthService;