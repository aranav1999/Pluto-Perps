import { PRIVY_APP_ID, PRIVY_APP_SECRET } from '@env';

interface DeleteUserResponse {
  success: boolean;
  message?: string;
  error?: string;
}

export const deletePrivyUser = async (userDid: string): Promise<DeleteUserResponse> => {
  if (!userDid) {
    return {
      success: false,
      error: 'User DID is required for deletion'
    };
  }

  if (!PRIVY_APP_ID || !PRIVY_APP_SECRET) {
    console.error('[PrivyDeleteUser] Missing credentials - PRIVY_APP_ID:', !!PRIVY_APP_ID, 'PRIVY_APP_SECRET:', !!PRIVY_APP_SECRET);
    return {
      success: false,
      error: 'Privy app credentials not configured'
    };
  }

  try {
    console.log(`[PrivyDeleteUser] Attempting to delete user with DID: ${userDid}`);
    console.log(`[PrivyDeleteUser] Using app ID: ${PRIVY_APP_ID?.substring(0, 8)}...`);
    
    // Prepare basic auth credentials (base64 encoded app_id:app_secret)
    const credentials = `${PRIVY_APP_ID}:${PRIVY_APP_SECRET}`;
    const encodedCredentials = btoa(credentials);

    const response = await fetch(`https://auth.privy.io/api/v1/users/${userDid}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Basic ${encodedCredentials}`,
        'privy-app-id': PRIVY_APP_ID,
        'Content-Type': 'application/json',
      },
    });

    console.log(`[PrivyDeleteUser] Response status: ${response.status}`);

    if (response.status === 204) {
      // Success - user was deleted
      console.log('[PrivyDeleteUser] User successfully deleted');
      return {
        success: true,
        message: 'User successfully deleted'
      };
    } else if (response.status === 404) {
      // User not found
      console.warn('[PrivyDeleteUser] User not found');
      return {
        success: false,
        error: 'User not found with the provided DID'
      };
    } else {
      // Other error
      const errorText = await response.text().catch(() => 'Unknown error');
      console.error(`[PrivyDeleteUser] API error: ${response.status} - ${errorText}`);
      return {
        success: false,
        error: `Failed to delete user. Status: ${response.status}`
      };
    }
  } catch (error: any) {
    console.error('[PrivyDeleteUser] Network or other error:', error);
    return {
      success: false,
      error: error.message || 'Network error during user deletion'
    };
  }
}; 