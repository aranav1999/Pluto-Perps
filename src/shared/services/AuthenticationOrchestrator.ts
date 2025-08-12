import { biometricAuthService, BiometricAuthResult } from './biometricAuthService';
import { navigationStateManager } from './NavigationStateManager';
import { privacyBlurOverlayController } from '@/shared/components/PrivacyBlurOverlay';
import { store } from '@/shared/state/store';
import { setFaceIDAuthenticationState } from '@/shared/state/auth/reducer';

export interface AuthenticationResult {
  success: boolean;
  error?: string;
  biometricType?: string;
  navigationRestored: boolean;
  requiresNavigation?: boolean;
  targetRoute?: string;
}

export type AuthenticationTrigger = 
  | 'app_resume'        // App coming from background
  | 'manual'            // User manually triggered
  | 'app_start'         // App cold start
  | 'navigation_guard'; // Navigation requires auth

class AuthenticationOrchestrator {
  private isAuthenticating = false;
  private authenticationQueue: (() => void)[] = [];
  private failureCount = 0;
  private lastFailureTime = 0;
  private readonly maxFailures = 5;
  private readonly failureResetTimeout = 300000; // 5 minutes

  /**
   * Circuit breaker pattern to prevent excessive authentication attempts
   */
  private canAttemptAuthentication(): boolean {
    if (this.failureCount >= this.maxFailures) {
      if (Date.now() - this.lastFailureTime > this.failureResetTimeout) {
        console.log('[AuthenticationOrchestrator] Resetting failure count after timeout');
        this.failureCount = 0;
        return true;
      }
      console.warn('[AuthenticationOrchestrator] Circuit breaker active - too many failures');
      return false;
    }
    return true;
  }

  /**
   * Process authentication queue with bounds checking
   */
  private processQueue(): void {
    // ✅ LIMIT: Prevent unbounded queue growth
    if (this.authenticationQueue.length > 10) {
      console.warn('[AuthenticationOrchestrator] Queue overflow, clearing old requests');
      this.authenticationQueue.splice(0, this.authenticationQueue.length - 5);
    }

    if (this.authenticationQueue.length > 0) {
      const nextAuth = this.authenticationQueue.shift();
      if (nextAuth) {
        setTimeout(nextAuth, 100);
      }
    }
  }

  /**
   * Main authentication method that coordinates all auth flows
   */
  async authenticate(trigger: AuthenticationTrigger = 'app_resume'): Promise<AuthenticationResult> {
    // ✅ CIRCUIT BREAKER: Check if we can attempt authentication
    if (!this.canAttemptAuthentication()) {
      return {
        success: false,
        error: 'Authentication temporarily disabled due to repeated failures',
        navigationRestored: false,
      };
    }

    // Prevent multiple simultaneous authentications
    if (this.isAuthenticating) {
      console.log('[AuthenticationOrchestrator] Authentication already in progress, queuing request');
      return new Promise((resolve) => {
        this.authenticationQueue.push(() => {
          this.authenticate(trigger).then(resolve);
        });
      });
    }

    // ✅ TIMEOUT: Add 10 second timeout to prevent stuck overlays
    const authTimeout = setTimeout(() => {
      console.warn('[AuthenticationOrchestrator] Authentication timeout - forcing cleanup');
      this.cleanup();
    }, 10000);

    this.isAuthenticating = true;
    
    try {
      if (__DEV__) {
        console.log(`[AuthenticationOrchestrator] Starting authentication for trigger: ${trigger}`);
      }
      
      // Update Redux state
      store.dispatch(setFaceIDAuthenticationState({
        isAuthenticating: true,
        trigger,
        timestamp: Date.now(),
      }));

      // Clear any prior failure prompt before starting a new attempt
      privacyBlurOverlayController.hideFailurePrompt?.();

      // Check if biometric authentication is required
      const shouldRequire = await biometricAuthService.shouldRequireBiometric();
      
      if (!shouldRequire) {
        console.log('[AuthenticationOrchestrator] Biometric auth not required');
        return await this.handleAuthSuccess(null, trigger, false);
      }

      // Set navigation state manager flag
      navigationStateManager.setFaceIDInProgress(true);

      // Get biometric type for UI
      const biometricType = await biometricAuthService.getBiometricType();

      // Show Face ID prompt on the blur overlay
      privacyBlurOverlayController.showWithFaceID(biometricType);

      console.log(`[AuthenticationOrchestrator] Prompting for ${biometricType} authentication`);

      // Perform biometric authentication
      const authResult = await biometricAuthService.authenticate(
        `Use ${biometricType} to unlock Pluto Wallet`,
        'orchestrator' // Mark as orchestrator source
      );

      // Hide Face ID prompt
      privacyBlurOverlayController.hideFaceIDPrompt();

      if (authResult.success) {
        console.log('[AuthenticationOrchestrator] Biometric authentication successful');
        return await this.handleAuthSuccess(authResult, trigger, true);
      } else {
        console.log('[AuthenticationOrchestrator] Biometric authentication failed:', authResult.error);
        return await this.handleAuthFailure(authResult, trigger);
      }

    } catch (error) {
      console.error('[AuthenticationOrchestrator] Authentication error:', error);
      return await this.handleAuthError(error, trigger);
    } finally {
      // ✅ CLEAR: Always clear timeout and flags
      clearTimeout(authTimeout);
      this.isAuthenticating = false;
      navigationStateManager.setFaceIDInProgress(false);

      // Do not force-hide the overlay here. Success path hides it in handleAuthSuccess.
      // Failure/error paths intentionally keep it visible for security.

      // Update Redux state
      store.dispatch(setFaceIDAuthenticationState({
        isAuthenticating: false,
        trigger: null,
        timestamp: Date.now(),
      }));

      // Process queued authentication requests
      this.processQueue();
    }
  }

  /**
   * Handles successful authentication
   */
  private async handleAuthSuccess(
    authResult: BiometricAuthResult | null, 
    trigger: AuthenticationTrigger,
    hadBiometricAuth: boolean
  ): Promise<AuthenticationResult> {
    try {
      // ✅ RESET: Clear failure count on success
      this.failureCount = 0;
      let navigationRestored = false;
      let requiresNavigation = false;
      let targetRoute: string | undefined;

      // Hide failure prompt (if any) and privacy overlay
      privacyBlurOverlayController.hideFailurePrompt?.();
      privacyBlurOverlayController.hide();

      // Handle navigation restoration based on trigger
      if (trigger === 'app_resume') {
        // Try to restore previous navigation state
        navigationRestored = await navigationStateManager.restoreState();
        
        if (!navigationRestored) {
          // No saved state, stay on current screen (don't navigate anywhere)
          console.log('[AuthenticationOrchestrator] No navigation state to restore, staying on current screen');
        }
      } else if (trigger === 'app_start') {
        // For app start, we might need to navigate to a specific route
        requiresNavigation = true;
        targetRoute = 'MainTabs';
      }

      console.log(`[AuthenticationOrchestrator] Auth success handled for ${trigger}:`, {
        hadBiometricAuth,
        navigationRestored,
        requiresNavigation,
        targetRoute,
      });

      return {
        success: true,
        biometricType: authResult?.biometricType,
        navigationRestored,
        requiresNavigation,
        targetRoute,
      };
    } catch (error) {
      console.error('[AuthenticationOrchestrator] Error handling auth success:', error);
      return {
        success: true,
        navigationRestored: false,
        error: 'Navigation restoration failed',
      };
    }
  }

  /**
   * Handles authentication failure
   */
  private async handleAuthFailure(
    authResult: BiometricAuthResult,
    trigger: AuthenticationTrigger
  ): Promise<AuthenticationResult> {
    console.log(`[AuthenticationOrchestrator] Handling auth failure for ${trigger}`);

    // ✅ TRACK: Record failure for circuit breaker
    this.failureCount++;
    this.lastFailureTime = Date.now();
    
    console.warn(`[AuthenticationOrchestrator] Failure count: ${this.failureCount}/${this.maxFailures}`);

    // Keep privacy overlay visible for security
    // Don't hide it on failure - user needs to authenticate

    // Show a blocking failure prompt with Retry and Exit options
    privacyBlurOverlayController.showFailurePrompt?.(() => {
      // Retry using a manual trigger to avoid navigation confusion
      this.authenticate('manual').catch(() => {
        // swallow errors; overlay remains visible
      });
    });

    // For app resume failures, we can retry
    if (trigger === 'app_resume') {
      console.log('[AuthenticationOrchestrator] App resume auth failed, keeping overlay visible');
      // User can retry by backgrounding and foregrounding app again
    }

    return {
      success: false,
      error: authResult.error,
      navigationRestored: false,
    };
  }

  /**
   * Handles authentication errors
   */
  private async handleAuthError(
    error: any,
    trigger: AuthenticationTrigger
  ): Promise<AuthenticationResult> {
    console.error(`[AuthenticationOrchestrator] Handling auth error for ${trigger}:`, error);

    // Hide Face ID prompt but keep blur for security
    privacyBlurOverlayController.hideFaceIDPrompt();

    // Show a blocking failure prompt for errors as well
    privacyBlurOverlayController.showFailurePrompt?.(() => {
      this.authenticate('manual').catch(() => {});
    });

    return {
      success: false,
      error: error instanceof Error ? error.message : 'Authentication failed',
      navigationRestored: false,
    };
  }

  /**
   * Processes queued authentication requests
   */
  private processQueue(): void {
    if (this.authenticationQueue.length > 0) {
      const nextAuth = this.authenticationQueue.shift();
      if (nextAuth) {
        setTimeout(nextAuth, 100); // Small delay to prevent rapid fire
      }
    }
  }

  /**
   * Prepares for authentication by capturing navigation state
   */
  async prepareForAuthentication(): Promise<void> {
    try {
      console.log('[AuthenticationOrchestrator] Preparing for authentication');
      
      // Ensure overlay is visible first (redundant but safe)
      privacyBlurOverlayController.show();
      
      // Capture current navigation state for later restoration
      await navigationStateManager.captureCurrentState();
      
      console.log('[AuthenticationOrchestrator] Preparation complete');
    } catch (error) {
      console.error('[AuthenticationOrchestrator] Error preparing for authentication:', error);
      // Ensure overlay is still shown even if preparation fails
      privacyBlurOverlayController.show();
    }
  }

  /**
   * Validates authentication state consistency
   */
  private validateAuthenticationState(): boolean {
    const isCoordinatedAuth = biometricAuthService.isCoordinatedAuthenticationInProgress();
    const isNavigationAuth = navigationStateManager.isFaceIDAuthInProgress();
    const isOrchestratorAuth = this.isAuthenticating;
    
    if (isCoordinatedAuth !== isNavigationAuth || isNavigationAuth !== isOrchestratorAuth) {
      console.warn('[AuthenticationOrchestrator] Authentication state mismatch detected:', {
        coordinatedAuth: isCoordinatedAuth,
        navigationAuth: isNavigationAuth,
        orchestratorAuth: isOrchestratorAuth,
      });
      return false;
    }
    return true;
  }

  /**
   * Recovers from inconsistent authentication state
   */
  async recoverFromInconsistentState(): Promise<void> {
    console.warn('[AuthenticationOrchestrator] Recovering from inconsistent authentication state');
    
    try {
      // Force cleanup all services
      this.isAuthenticating = false;
      this.authenticationQueue = [];
      
      // Reset biometric service
      biometricAuthService.resetAuthenticationState();
      
      // Reset navigation state
      navigationStateManager.setFaceIDInProgress(false);
      await navigationStateManager.clearSavedState();
      
      // Hide all overlays
      privacyBlurOverlayController.hide();
      
      // Reset Redux state
      store.dispatch(setFaceIDAuthenticationState({
        isAuthenticating: false,
        trigger: null,
        timestamp: Date.now(),
      }));
      
      console.log('[AuthenticationOrchestrator] Recovery complete');
    } catch (error) {
      console.error('[AuthenticationOrchestrator] Error during recovery:', error);
    }
  }

  /**
   * Cleans up authentication state
   */
  async cleanup(): Promise<void> {
    try {
      console.log('[AuthenticationOrchestrator] Cleaning up authentication state');
      
      // ✅ VALIDATE: Check state consistency before cleanup
      if (!this.validateAuthenticationState()) {
        await this.recoverFromInconsistentState();
        return;
      }
      
      this.isAuthenticating = false;
      this.authenticationQueue = [];
      navigationStateManager.setFaceIDInProgress(false);
      
      // Clear saved navigation state
      await navigationStateManager.clearSavedState();
      
      // Hide overlays
      privacyBlurOverlayController.hide();
      
      // Reset Redux state
      store.dispatch(setFaceIDAuthenticationState({
        isAuthenticating: false,
        trigger: null,
        timestamp: Date.now(),
      }));
      
      console.log('[AuthenticationOrchestrator] Cleanup complete');
    } catch (error) {
      console.error('[AuthenticationOrchestrator] Error during cleanup:', error);
      // Force recovery on cleanup errors
      await this.recoverFromInconsistentState();
    }
  }

  /**
   * Checks if authentication is currently in progress
   */
  isAuthenticationInProgress(): boolean {
    return this.isAuthenticating;
  }

  /**
   * Gets information about saved navigation state
   */
  getSavedNavigationInfo(): { routeName: string; tabName?: string; timestamp: Date } | null {
    return navigationStateManager.getSavedStateInfo();
  }

  /**
   * Forces authentication bypass (for development/testing)
   */
  async bypassAuthentication(): Promise<AuthenticationResult> {
    if (__DEV__) {
      console.log('[AuthenticationOrchestrator] Bypassing authentication (DEV MODE)');
      
      privacyBlurOverlayController.hide();
      const navigationRestored = await navigationStateManager.restoreState();
      
      return {
        success: true,
        navigationRestored,
      };
    }
    
    throw new Error('Bypass authentication only available in development mode');
  }
}

// Singleton instance
export const authenticationOrchestrator = new AuthenticationOrchestrator();
export default authenticationOrchestrator;