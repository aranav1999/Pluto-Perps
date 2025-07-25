import React, { useEffect, useRef } from 'react';
import { useAppSelector } from '@/shared/hooks/useReduxHooks';
import { notificationService } from '@/shared/services/notificationService';

/**
 * Component that manages automatic push token registration/removal based on authentication state
 * This component should be placed near the root of the app to ensure it's always active
 */
export const NotificationTokenManager: React.FC = () => {
  const authState = useAppSelector(state => state.auth);
  const lastAuthStateRef = useRef<typeof authState>({ isAuthenticated: false, address: null });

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
        // User just logged in
        if (currentAuth.isAuthenticated && currentAuth.address && !lastAuth.isAuthenticated) {
          console.log('[NotificationTokenManager] User logged in, registering push token...');
          
          // Get the current push token from notification service
          const pushToken = notificationService.getPushToken();
          
          if (pushToken) {
            console.log('[NotificationTokenManager] Push token available, registering with server...');
            const success = await notificationService.registerTokenWithServer(currentAuth.address);
            
            if (success) {
              console.log('[NotificationTokenManager] ✅ Push token registered successfully for user:', currentAuth.address);
            } else {
              console.warn('[NotificationTokenManager] ❌ Failed to register push token for user:', currentAuth.address);
            }
          } else {
            console.warn('[NotificationTokenManager] ⚠️ No push token available to register');
            
            // Try to initialize notification service if push token is missing
            console.log('[NotificationTokenManager] Attempting to re-initialize notification service...');
            try {
              await notificationService.initialize();
              
              // Try registration again after initialization
              const newPushToken = notificationService.getPushToken();
              if (newPushToken) {
                const success = await notificationService.registerTokenWithServer(currentAuth.address);
                if (success) {
                  console.log('[NotificationTokenManager] ✅ Push token registered successfully after re-initialization');
                } else {
                  console.warn('[NotificationTokenManager] ❌ Failed to register push token after re-initialization');
                }
              }
            } catch (initError) {
              console.error('[NotificationTokenManager] Failed to re-initialize notification service:', initError);
            }
          }
        }
        
        // User switched accounts (different address)
        else if (currentAuth.isAuthenticated && currentAuth.address && lastAuth.isAuthenticated && addressChanged) {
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
          const pushToken = notificationService.getPushToken();
          if (pushToken) {
            console.log('[NotificationTokenManager] Registering token for new user:', currentAuth.address);
            const success = await notificationService.registerTokenWithServer(currentAuth.address);
            
            if (success) {
              console.log('[NotificationTokenManager] ✅ Push token registered for new user');
            } else {
              console.warn('[NotificationTokenManager] ❌ Failed to register push token for new user');
            }
          }
        }
        
        // User logged out
        else if (!currentAuth.isAuthenticated && lastAuth.isAuthenticated && lastAuth.address) {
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

  // Also handle the case where notification service gets a push token after auth is already established
  useEffect(() => {
    const handleTokenUpdate = async () => {
      // Only register if user is authenticated and we don't have a registration yet
      if (authState.isAuthenticated && authState.address) {
        const pushToken = notificationService.getPushToken();
        
        if (pushToken) {
          console.log('[NotificationTokenManager] Push token became available, ensuring registration...');
          
          try {
            // Always call register as it handles upsert on the server
            const success = await notificationService.registerTokenWithServer(authState.address);
            
            if (success) {
              console.log('[NotificationTokenManager] ✅ Push token registration confirmed');
            }
          } catch (error) {
            console.error('[NotificationTokenManager] Error confirming token registration:', error);
          }
        }
      }
    };

    // Check token registration status periodically (but not too frequently)
    const interval = setInterval(handleTokenUpdate, 30000); // Every 30 seconds

    // Run once immediately
    handleTokenUpdate();

    return () => clearInterval(interval);
  }, [authState.isAuthenticated, authState.address]);

  // This component doesn't render anything - it's purely for side effects
  return null;
};

export default NotificationTokenManager;