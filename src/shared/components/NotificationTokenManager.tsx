import React, { useEffect, useRef } from 'react';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { notificationService } from '@/shared/services/notificationService';

console.log('[NotificationTokenManager] 🔥 FILE LOADED - NotificationTokenManager.tsx is being imported');

/**
 * Component that manages automatic push token registration/removal based on authentication state
 * This component should be placed near the root of the app to ensure it's always active
 */
export const NotificationTokenManager: React.FC = () => {
  console.log('[NotificationTokenManager] 🚀 COMPONENT FUNCTION CALLED - Component is being rendered');
  
  let authState;
  try {
    authState = useAppSelector(state => state.auth);
    console.log('[NotificationTokenManager] ✅ Redux store accessible');
    console.log('[NotificationTokenManager] 📋 Auth state at render:', {
      isAuthenticated: authState.isAuthenticated,
      addressPreview: authState.address ? `${authState.address.slice(0, 8)}...` : 'none'
    });
  } catch (error) {
    console.error('[NotificationTokenManager] ❌ Error accessing Redux store:', error);
    return null;
  }
  
  const lastAuthStateRef = useRef<typeof authState>({ isAuthenticated: false, address: null });
  const hasInitialRegistrationRef = useRef(false);

  /**
   * Robust push token registration with retry logic
   * Database constraint ensures no duplicates
   */
  const registerPushTokenRobust = async (userId: string, maxRetries: number = 2): Promise<boolean> => {
    if (!userId) {
      console.warn('[NotificationTokenManager] Cannot register: missing userId');
      return false;
    }

    let attempt = 0;
    while (attempt < maxRetries) {
      attempt++;
      
      try {
        console.log(`[NotificationTokenManager] Registration attempt ${attempt}/${maxRetries} for user: ${userId}`);
        
        // Get current push token
        let pushToken = notificationService.getPushToken();
        console.log(`[NotificationTokenManager] Current push token: ${pushToken ? 'AVAILABLE' : 'NULL'}`);
        
        // If no token, try to initialize service and get token
        if (!pushToken) {
          console.log('[NotificationTokenManager] No push token found, initializing service...');
          await notificationService.initialize();
          
          // Wait a bit for token generation
          console.log('[NotificationTokenManager] Waiting 2 seconds for token generation...');
          await new Promise(resolve => setTimeout(resolve, 2000));
          pushToken = notificationService.getPushToken();
          console.log(`[NotificationTokenManager] Push token after init: ${pushToken ? 'AVAILABLE' : 'STILL NULL'}`);
        }
        
        if (!pushToken) {
          console.warn('[NotificationTokenManager] Still no push token after initialization');
          if (attempt < maxRetries) {
            await new Promise(resolve => setTimeout(resolve, 2000 * attempt)); // Exponential backoff
            continue;
          }
          return false;
        }
        
        // Attempt registration - database constraint will prevent duplicates
        const success = await notificationService.registerTokenWithServer(userId);
        
        if (success) {
          console.log(`[NotificationTokenManager] ✅ Push token registered successfully on attempt ${attempt}`);
          return true;
        } else {
          console.warn(`[NotificationTokenManager] Registration failed on attempt ${attempt}`);
          if (attempt < maxRetries) {
            await new Promise(resolve => setTimeout(resolve, 1000 * attempt)); // Exponential backoff
          }
        }
        
      } catch (error) {
        console.error(`[NotificationTokenManager] Error on attempt ${attempt}:`, error);
        if (attempt < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 1000 * attempt)); // Exponential backoff
        }
      }
    }
    
    console.error(`[NotificationTokenManager] ❌ Failed to register push token after ${maxRetries} attempts`);
    return false;
  };

  // Initial registration effect - runs once on component mount
  useEffect(() => {
    console.log('[NotificationTokenManager] 🔄 Component mounted, starting initialization...');
    
    const performInitialRegistration = async () => {
      console.log('[NotificationTokenManager] 🔍 Initial registration check:', {
        hasRunBefore: hasInitialRegistrationRef.current,
        isAuthenticated: authState.isAuthenticated,
        address: authState.address,
        addressPreview: authState.address ? `${authState.address.slice(0, 8)}...` : 'none'
      });
      
      // Only run once and only if user is already authenticated
      if (hasInitialRegistrationRef.current) {
        console.log('[NotificationTokenManager] ⏭️ Initial registration already attempted, skipping');
        return;
      }
      
      // Check if we have an address (more reliable than isAuthenticated flag)
      if (!authState.address) {
        console.log('[NotificationTokenManager] ⏭️ No user address available, will wait for address');
        return;
      }
      
      // Additional check for isAuthenticated being undefined (timing issue)
      if (authState.isAuthenticated === false) {
        console.log('[NotificationTokenManager] ⏭️ User explicitly not authenticated, will wait for auth state change');
        return;
      }
      
      console.log('[NotificationTokenManager] ✅ Address found, proceeding regardless of isAuthenticated flag status:', authState.isAuthenticated);
      
      hasInitialRegistrationRef.current = true;
      
      console.log('[NotificationTokenManager] 🚀 Starting initial push token registration for authenticated user:', authState.address);
      
      // Small delay to ensure notification service is fully initialized
      console.log('[NotificationTokenManager] ⏰ Waiting 5 seconds for notification service to be ready...');
      await new Promise(resolve => setTimeout(resolve, 5000));
      
      const success = await registerPushTokenRobust(authState.address, 2); // Fewer retries since server handles duplicates
      
      if (success) {
        console.log('[NotificationTokenManager] ✅ Initial push token registration completed');
      } else {
        console.warn('[NotificationTokenManager] ❌ Initial push token registration failed');
      }
    };
    
    performInitialRegistration();
  }, []); // Run only once on mount

  // Fallback: Watch for auth state changes and trigger initial registration if missed
  useEffect(() => {
    const handleAuthAvailability = async () => {
      console.log('[NotificationTokenManager] 🔄 Auth state change detected:', {
        hasRunInitial: hasInitialRegistrationRef.current,
        isAuthenticated: authState.isAuthenticated,
        address: authState.address ? `${authState.address.slice(0, 8)}...` : 'none'
      });
      
      // If we haven't run initial registration yet and we have an address
      if (!hasInitialRegistrationRef.current && authState.address) {
        // Don't check isAuthenticated flag as it might be undefined initially
        console.log('[NotificationTokenManager] 🔄 Address available and initial registration not done, triggering fallback...');
        hasInitialRegistrationRef.current = true;
        
        // Wait for notification service to be ready
        console.log('[NotificationTokenManager] ⏰ Fallback waiting 3 seconds for notification service...');
        await new Promise(resolve => setTimeout(resolve, 3000));
        
        const success = await registerPushTokenRobust(authState.address, 2);
        
        if (success) {
          console.log('[NotificationTokenManager] ✅ Fallback initial registration completed');
        } else {
          console.warn('[NotificationTokenManager] ❌ Fallback initial registration failed');
        }
      } else {
        console.log('[NotificationTokenManager] ⏭️ Fallback skipped - conditions not met');
      }
    };
    
    handleAuthAvailability();
  }, [authState.isAuthenticated, authState.address]);

  useEffect(() => {
    const handleAuthChange = async () => {
      const currentAuth = authState;
      const lastAuth = lastAuthStateRef.current;

      // Check if authentication state actually changed
      const authChanged = currentAuth.isAuthenticated !== lastAuth.isAuthenticated;
      const addressChanged = currentAuth.address !== lastAuth.address;

      if (!authChanged && !addressChanged) {
        return; // No meaningful change in auth state
      }

      console.log('[NotificationTokenManager] Auth state changed:', {
        wasAuthenticated: lastAuth.isAuthenticated,
        nowAuthenticated: currentAuth.isAuthenticated,
        previousAddress: lastAuth.address,
        currentAddress: currentAuth.address,
      });

      try {
        // User just logged in (handle undefined isAuthenticated case)
        if (currentAuth.address && (!lastAuth.isAuthenticated || lastAuth.isAuthenticated === undefined) && currentAuth.isAuthenticated !== false) {
          console.log('[NotificationTokenManager] User logged in (or auth state resolved), registering push token...');
          await registerPushTokenRobust(currentAuth.address);
        }
        
        // User switched accounts (different address)  
        else if (currentAuth.address && lastAuth.address && addressChanged && currentAuth.isAuthenticated !== false) {
          console.log('[NotificationTokenManager] User switched accounts, updating push token registration...');
          
          // Remove token for previous user if we had one
          if (lastAuth.address) {
            console.log('[NotificationTokenManager] Removing token for previous user:', lastAuth.address);
            try {
              await notificationService.unregisterTokenFromServer(lastAuth.address);
              console.log('[NotificationTokenManager] ✅ Token removed for previous user');
            } catch (error) {
              console.warn('[NotificationTokenManager] ⚠️ Failed to remove token for previous user:', error);
            }
          }
          
          // Register token for new user
          await registerPushTokenRobust(currentAuth.address);
        }
        
        // User logged out
        else if (currentAuth.isAuthenticated === false && lastAuth.address && lastAuth.isAuthenticated !== false) {
          console.log('[NotificationTokenManager] User logged out, removing push token...');
          
          try {
            const success = await notificationService.unregisterTokenFromServer(lastAuth.address);
            
            if (success) {
              console.log('[NotificationTokenManager] ✅ Push token removed successfully for user:', lastAuth.address);
            } else {
              console.warn('[NotificationTokenManager] ❌ Failed to remove push token for user:', lastAuth.address);
            }
          } catch (error) {
            console.error('[NotificationTokenManager] Error removing push token:', error);
          }
        }

      } catch (error) {
        console.error('[NotificationTokenManager] Error handling auth state change:', error);
      }

      // Update the ref to current state
      lastAuthStateRef.current = currentAuth;
    };

    handleAuthChange();
  }, [authState.isAuthenticated, authState.address]);

  // Periodic check to ensure token registration is maintained
  useEffect(() => {
    const handleTokenUpdate = async () => {
      // Only check if user has an address (don't rely on isAuthenticated flag)
      if (authState.address && authState.isAuthenticated !== false) {
        const pushToken = notificationService.getPushToken();
        
        if (pushToken) {
          console.log('[NotificationTokenManager] Periodic check: ensuring registration...');
          
          try {
            // Always call register as it handles upsert on the server
            const success = await notificationService.registerTokenWithServer(authState.address);
            
            if (success) {
              console.log('[NotificationTokenManager] ✅ Periodic registration check passed');
            } else {
              console.warn('[NotificationTokenManager] ⚠️ Periodic registration check failed, will retry robustly');
              // Don't use robust registration here as it's just a periodic check
            }
          } catch (error) {
            console.error('[NotificationTokenManager] Error in periodic registration check:', error);
          }
        }
      }
    };

    // Run periodic checks (less frequently)
    const interval = setInterval(handleTokenUpdate, 60000); // Every 60 seconds

    // Run once after a delay to avoid conflicts with initial registration
    const timeoutId = setTimeout(handleTokenUpdate, 10000);

    return () => {
      clearInterval(interval);
      clearTimeout(timeoutId);
    };
  }, [authState.isAuthenticated, authState.address]);

  // This component doesn't render anything - it's purely for side effects
  return null;
};

export default NotificationTokenManager;