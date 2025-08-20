import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { SERVER_URL } from '@env';
import { store } from '../state/store';

// Storage keys
const STORAGE_KEYS = {
  JWT_TOKEN: '@pluto_jwt_token',
  DEVICE_ID: '@pluto_device_id',
  TOKEN_EXPIRY: '@pluto_token_expiry',
  SESSION_ID: '@pluto_session_id',
} as const;

// Token response interface
interface SecureSessionResponse {
  success: boolean;
  accessToken: string;
  sessionId: string;
  expiresIn: number; // seconds
  tokenType: string;
  user: {
    walletAddress: string;
    provider: string;
  };
  error?: string;
}

// Security context for session creation
interface SecurityContext {
  walletAddress: string;
  provider: string;
  deviceId: string;
  timestamp: number;
  appVersion: string;
  sessionData: {
    platform: string;
    deviceInfo: string;
  };
}

export class SimpleJwtService {
  private static cachedToken: string | null = null;
  private static cachedExpiry: number | null = null;

  /**
   * Generate unique device ID and store it persistently
   */
  private static async getOrCreateDeviceId(): Promise<string> {
    try {
      // Try to get existing device ID
      let deviceId = await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_ID);
      
      if (!deviceId) {
        // Create new device ID using device info + timestamp + random
        const deviceInfo = Device.deviceName || Device.modelName || 'unknown';
        const appInstance = Constants.sessionId || Math.random().toString(36);
        const timestamp = Date.now();
        
        deviceId = `${deviceInfo}_${appInstance}_${timestamp}`;
        
        // Store it persistently
        await AsyncStorage.setItem(STORAGE_KEYS.DEVICE_ID, deviceId);
        console.log('[SimpleJwtService] Created new device ID:', deviceId.substring(0, 20) + '...');
      }
      
      return deviceId;
    } catch (error) {
      console.error('[SimpleJwtService] Error generating device ID:', error);
      // Fallback device ID
      return `fallback_${Date.now()}_${Math.random().toString(36).substring(2)}`;
    }
  }

  /**
   * Get current wallet address from Redux state
   */
  private static getCurrentWalletAddress(): string | null {
    try {
      const state = store.getState();
      const address = state.auth?.address;
      
      if (address) {
        console.log('[SimpleJwtService] Got wallet address from Redux:', address.substring(0, 8) + '...');
        return address;
      } else {
        console.log('[SimpleJwtService] No wallet address in Redux state');
        return null;
      }
    } catch (error) {
      console.error('[SimpleJwtService] Error getting wallet address from Redux:', error);
      return null;
    }
  }

  /**
   * Get current wallet provider from Redux state
   */
  private static getCurrentProvider(): string {
    try {
      const state = store.getState();
      const provider = state.auth?.provider;
      
      if (provider) {
        console.log('[SimpleJwtService] Got provider from Redux:', provider);
        return provider;
      } else {
        console.log('[SimpleJwtService] No provider in Redux state, using default');
        return 'unknown';
      }
    } catch (error) {
      console.error('[SimpleJwtService] Error getting provider from Redux:', error);
      return 'unknown';
    }
  }

  /**
   * Create secure session with the server
   */
  private static async createSecureSession(): Promise<string | null> {
    try {
      const walletAddress = this.getCurrentWalletAddress();
      if (!walletAddress) {
        console.log('[SimpleJwtService] No wallet address available - user might not be logged in');
        return null;
      }

      const provider = this.getCurrentProvider();
      const deviceId = await this.getOrCreateDeviceId();
      const timestamp = Date.now();
      
      console.log('[SimpleJwtService] Creating secure session for wallet:', walletAddress.substring(0, 8) + '...');

      // Prepare security context
      const securityContext: SecurityContext = {
        walletAddress,
        provider,
        deviceId,
        timestamp,
        appVersion: Constants.expoConfig?.version || '1.0.0',
        sessionData: {
          platform: Platform.OS,
          deviceInfo: Device.modelName || Device.deviceName || 'unknown',
        },
      };

      // Security headers required by server
      const headers = {
        'Content-Type': 'application/json',
        'X-App-Instance': deviceId, // Must match deviceId in payload
        'X-Session-Context': JSON.stringify({
          timestamp,
          source: 'pluto-mobile-app', // Required magic identifier
        }),
      };

      console.log('[SimpleJwtService] Sending secure session request...');
      console.log('[SimpleJwtService] Request URL:', `${SERVER_URL}/api/auth/secure-session`);
      console.log('[SimpleJwtService] Request Headers:', headers);
      console.log('[SimpleJwtService] Request Body:', JSON.stringify(securityContext, null, 2));

      const response = await fetch(`${SERVER_URL}/api/auth/secure-session`, {
        method: 'POST',
        headers,
        body: JSON.stringify(securityContext),
      });

      console.log('[SimpleJwtService] Response Status:', response.status);
      console.log('[SimpleJwtService] Response Headers:', Object.fromEntries(response.headers.entries()));

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[SimpleJwtService] ❌ Secure session failed:');
        console.error('[SimpleJwtService] Status:', response.status);
        console.error('[SimpleJwtService] Status Text:', response.statusText);
        console.error('[SimpleJwtService] Error Body:', errorText);
        return null;
      }

      const data: SecureSessionResponse = await response.json();

      if (data.success && data.accessToken) {
        // Calculate expiry time
        const expiryTime = Date.now() + (data.expiresIn * 1000);
        
        // Store token and metadata
        await AsyncStorage.multiSet([
          [STORAGE_KEYS.JWT_TOKEN, data.accessToken],
          [STORAGE_KEYS.TOKEN_EXPIRY, expiryTime.toString()],
          [STORAGE_KEYS.SESSION_ID, data.sessionId],
        ]);

        // Update cache
        this.cachedToken = data.accessToken;
        this.cachedExpiry = expiryTime;

        console.log('[SimpleJwtService] ✅ Secure session created successfully');
        console.log('[SimpleJwtService] Session ID:', data.sessionId);
        console.log('[SimpleJwtService] Token expires in:', data.expiresIn, 'seconds');

        return data.accessToken;
      } else {
        console.error('[SimpleJwtService] Server returned error:', data.error);
        return null;
      }
    } catch (error) {
      console.error('[SimpleJwtService] Error creating secure session:', error);
      return null;
    }
  }

  /**
   * Check if current token is valid (not expired)
   */
  private static async isTokenValid(): Promise<boolean> {
    try {
      // Check cache first
      if (this.cachedToken && this.cachedExpiry) {
        const now = Date.now();
        const buffer = 5 * 60 * 1000; // 5 minute buffer
        return now < (this.cachedExpiry - buffer);
      }

      // Check storage
      const [token, expiryStr] = await AsyncStorage.multiGet([
        STORAGE_KEYS.JWT_TOKEN,
        STORAGE_KEYS.TOKEN_EXPIRY,
      ]);

      const storedToken = token[1];
      const storedExpiry = expiryStr[1];

      if (!storedToken || !storedExpiry) {
        return false;
      }

      const expiry = parseInt(storedExpiry);
      const now = Date.now();
      const buffer = 5 * 60 * 1000; // 5 minute buffer

      const isValid = now < (expiry - buffer);
      
      if (isValid) {
        // Update cache
        this.cachedToken = storedToken;
        this.cachedExpiry = expiry;
      }

      return isValid;
    } catch (error) {
      console.error('[SimpleJwtService] Error checking token validity:', error);
      return false;
    }
  }

  /**
   * Get valid JWT token - creates new session if needed
   */
  public static async getToken(): Promise<string | null> {
    try {
      console.log('[SimpleJwtService] Getting token...');
      
      // Check if current token is valid
      const isValid = await this.isTokenValid();
      console.log('[SimpleJwtService] Current token valid:', isValid);
      
      if (isValid) {
        const token = this.cachedToken || (await AsyncStorage.getItem(STORAGE_KEYS.JWT_TOKEN));
        if (token) {
          console.log('[SimpleJwtService] ✅ Using existing valid token:', token.substring(0, 50) + '...');
          return token;
        }
      }

      // Token is expired or doesn't exist, create new session
      console.log('[SimpleJwtService] Token expired or missing, creating new session...');
      const newToken = await this.createSecureSession();
      
      if (newToken) {
        console.log('[SimpleJwtService] ✅ Created new session token:', newToken.substring(0, 50) + '...');
      } else {
        console.log('[SimpleJwtService] ❌ Failed to create new session token');
      }
      
      return newToken;
    } catch (error) {
      console.error('[SimpleJwtService] ❌ Error getting token:', error);
      return null;
    }
  }

  /**
   * Check if we have a valid token without making network calls
   */
  public static async hasValidToken(): Promise<boolean> {
    return await this.isTokenValid();
  }

  /**
   * Clear stored token and cache
   */
  public static async clearToken(): Promise<void> {
    try {
      await AsyncStorage.multiRemove([
        STORAGE_KEYS.JWT_TOKEN,
        STORAGE_KEYS.TOKEN_EXPIRY,
        STORAGE_KEYS.SESSION_ID,
      ]);
      
      // Clear cache
      this.cachedToken = null;
      this.cachedExpiry = null;
      
      console.log('[SimpleJwtService] Token cleared');
    } catch (error) {
      console.error('[SimpleJwtService] Error clearing token:', error);
    }
  }

  /**
   * Force refresh token by creating new session
   */
  public static async refreshToken(): Promise<string | null> {
    console.log('[SimpleJwtService] Force refreshing token...');
    await this.clearToken();
    return await this.getToken();
  }

  /**
   * Get session info for debugging
   */
  public static async getSessionInfo(): Promise<{
    hasToken: boolean;
    isValid: boolean;
    expiresAt?: Date;
    sessionId?: string;
    deviceId?: string;
  }> {
    try {
      const [token, expiryStr, sessionId] = await AsyncStorage.multiGet([
        STORAGE_KEYS.JWT_TOKEN,
        STORAGE_KEYS.TOKEN_EXPIRY,
        STORAGE_KEYS.SESSION_ID,
      ]);

      const deviceId = await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_ID);
      const hasToken = !!token[1];
      const isValid = await this.isTokenValid();
      
      return {
        hasToken,
        isValid,
        expiresAt: expiryStr[1] ? new Date(parseInt(expiryStr[1])) : undefined,
        sessionId: sessionId[1] || undefined,
        deviceId: deviceId || undefined,
      };
    } catch (error) {
      console.error('[SimpleJwtService] Error getting session info:', error);
      return {
        hasToken: false,
        isValid: false,
      };
    }
  }
}