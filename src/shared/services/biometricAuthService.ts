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
  private isAuthenticating = false; // ✅ FIX: Prevent multiple simultaneous auth requests
  private lastAuthAttempt = 0; // ✅ FIX: Track last auth attempt to prevent rapid repeated calls
  
  // ✅ NEW: Coordination flags for Face ID implementation
  private isCoordinatedAuthInProgress = false;
  private authenticationSource: 'legacy' | 'orchestrator' | null = null;

  // ✅ NEW: Suppress one app-resume authentication after explicit enable prompt
  private resumeAuthSuppressionUntil = 0;

  startResumeAuthSuppression(durationMs: number = 5000): void {
    this.resumeAuthSuppressionUntil = Date.now() + durationMs;
    console.log(`🔄 Resume auth suppression set for ${durationMs}ms`);
  }

  shouldSuppressNextResumeAuth(): boolean {
    return Date.now() < this.resumeAuthSuppressionUntil;
  }

  consumeResumeAuthSuppression(): void {
    if (this.resumeAuthSuppressionUntil > 0) {
      this.resumeAuthSuppressionUntil = 0;
      console.log('🔄 Resume auth suppression consumed');
    }
  }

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

  async authenticate(reason?: string, source: 'legacy' | 'orchestrator' = 'legacy'): Promise<BiometricAuthResult> {
    await this.initialize();

    // Note: allow legacy flows to run even if coordinated flag is set.
    // AppState guards will avoid orchestrator collisions. We still block
    // true concurrency via the isAuthenticating check below.

    // ✅ FIX: Prevent multiple simultaneous authentication requests
    if (this.isAuthenticating) {
      console.log('🔐 Authentication already in progress, skipping...');
      return {
        success: false,
        error: 'Authentication already in progress'
      };
    }

    // ✅ FIX: Prevent rapid repeated authentication attempts (within 2 seconds)
    const now = Date.now();
    if (now - this.lastAuthAttempt < 2000) {
      console.log('🔐 Too soon for another authentication attempt, skipping...');
      return {
        success: false,
        error: 'Please wait before trying again'
      };
    }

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
      // ✅ FIX: Set authentication in progress flag
      this.isAuthenticating = true;
      this.authenticationSource = source;
      this.lastAuthAttempt = now;
      
      // ✅ NEW: Set coordinated auth flag if using orchestrator
      if (source === 'orchestrator') {
        this.isCoordinatedAuthInProgress = true;
      }
      
      console.log(`🔐 Starting biometric authentication (${source})...`);
      
      const biometricType = await this.getBiometricType();
      const defaultReason = `Use ${biometricType} to unlock the app`;
      
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: reason || defaultReason,
        fallbackLabel: 'Use Passcode',
        disableDeviceFallback: false,
        cancelLabel: 'Cancel'
      });

      if (result.success) {
        console.log('✅ Biometric authentication successful');
        return {
          success: true,
          biometricType
        };
      } else {
        console.log('❌ Biometric authentication failed:', result.error);
        return {
          success: false,
          error: result.error || 'Authentication failed'
        };
      }
    } catch (error) {
      console.error('❌ Biometric authentication error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Authentication failed'
      };
    } finally {
      // ✅ FIX: Always clear the authentication flags
      this.isAuthenticating = false;
      this.isCoordinatedAuthInProgress = false;
      this.authenticationSource = null;
      console.log(`🔐 Biometric authentication process completed (${source})`);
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
    // Coordinate with AppState to prevent orchestrator from waking up
    this.setCoordinatedAuthenticationState(true, 'legacy');
    // Suppress the very next resume-triggered auth that typically follows the iOS sheet
    this.startResumeAuthSuppression(4000);
    try {
      // First authenticate to enable biometric auth
      const authResult = await this.authenticate('Enable biometric authentication for app security', 'legacy');
      if (authResult.success) {
        await this.setBiometricEnabled(true);
      }
      return authResult;
    } finally {
      this.setCoordinatedAuthenticationState(false, null);
    }
  }

  async disableBiometricAuth(): Promise<void> {
    await this.setBiometricEnabled(false);
  }

  /**
   * ✅ FIX: Check if authentication is currently in progress
   */
  isAuthenticationInProgress(): boolean {
    return this.isAuthenticating;
  }

  /**
   * ✅ FIX: Reset authentication state (useful for cleanup)
   */
  resetAuthenticationState(): void {
    console.log('🔄 Resetting biometric authentication state');
    this.isAuthenticating = false;
    this.isCoordinatedAuthInProgress = false;
    this.authenticationSource = null;
    this.lastAuthAttempt = 0;
  }

  /**
   * ✅ NEW: Checks if coordinated authentication is in progress
   */
  isCoordinatedAuthenticationInProgress(): boolean {
    return this.isCoordinatedAuthInProgress;
  }

  /**
   * ✅ NEW: Gets the current authentication source
   */
  getAuthenticationSource(): 'legacy' | 'orchestrator' | null {
    return this.authenticationSource;
  }

  /**
   * ✅ NEW: Sets coordinated authentication state (for external coordination)
   */
  setCoordinatedAuthenticationState(inProgress: boolean, source: 'legacy' | 'orchestrator' | null = null): void {
    this.isCoordinatedAuthInProgress = inProgress;
    this.authenticationSource = source;
    console.log(`🔄 Coordinated auth state updated: ${inProgress}, source: ${source}`);
  }
}

export const biometricAuthService = new BiometricAuthService();
export default biometricAuthService;