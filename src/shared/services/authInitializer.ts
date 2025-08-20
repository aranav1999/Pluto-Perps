import { FinalAuthApiService } from './finalAuthApiService';

/**
 * Authentication Initializer
 * 
 * Handles authentication initialization on app startup
 * - Checks for existing valid tokens
 * - Creates new secure sessions when needed
 * - Integrates with Redux auth state
 */
export class AuthInitializer {
  private static isInitialized = false;
  private static initializationPromise: Promise<boolean> | null = null;

  /**
   * Initialize authentication system on app startup
   * Should be called after Redux store is ready and user is logged in
   */
  static async initialize(): Promise<boolean> {
    // Return existing initialization promise if already in progress
    if (this.initializationPromise) {
      console.log('[AuthInitializer] Authentication initialization already in progress...');
      return this.initializationPromise;
    }

    // Skip if already initialized
    if (this.isInitialized) {
      console.log('[AuthInitializer] Authentication already initialized');
      return true;
    }

    // Create initialization promise
    this.initializationPromise = this._doInitialize();
    
    try {
      const result = await this.initializationPromise;
      this.isInitialized = result;
      return result;
    } finally {
      this.initializationPromise = null;
    }
  }

  /**
   * Internal initialization logic
   */
  private static async _doInitialize(): Promise<boolean> {
    try {
      console.log('[AuthInitializer] Starting authentication initialization...');

      // Initialize the authentication system
      const success = await FinalAuthApiService.initializeAuth();

      if (success) {
        console.log('[AuthInitializer] ✅ Authentication system initialized successfully');
        
        // Log session info for debugging
        const sessionInfo = await FinalAuthApiService.getSessionInfo();
        console.log('[AuthInitializer] Session info:', {
          hasToken: sessionInfo.hasToken,
          isValid: sessionInfo.isValid,
          expiresAt: sessionInfo.expiresAt?.toISOString(),
          deviceId: sessionInfo.deviceId?.substring(0, 20) + '...',
        });
      } else {
        console.log('[AuthInitializer] ⚠️ Authentication initialization failed - will retry on first API call');
      }

      return success;
    } catch (error) {
      console.error('[AuthInitializer] Error during authentication initialization:', error);
      return false;
    }
  }

  /**
   * Reset initialization state (for testing or logout)
   */
  static reset(): void {
    console.log('[AuthInitializer] Resetting initialization state');
    this.isInitialized = false;
    this.initializationPromise = null;
  }

  /**
   * Force refresh authentication
   */
  static async refresh(): Promise<boolean> {
    console.log('[AuthInitializer] Force refreshing authentication...');
    this.reset();
    return await this.initialize();
  }

  /**
   * Check if authentication is initialized
   */
  static get initialized(): boolean {
    return this.isInitialized;
  }

  /**
   * Get current authentication status
   */
  static async getStatus(): Promise<{
    initialized: boolean;
    authenticated: boolean;
    sessionInfo: any;
  }> {
    const authenticated = await FinalAuthApiService.isAuthenticated();
    const sessionInfo = await FinalAuthApiService.getSessionInfo();
    
    return {
      initialized: this.isInitialized,
      authenticated,
      sessionInfo,
    };
  }
}