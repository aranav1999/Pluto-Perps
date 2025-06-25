import axios from 'axios';
import { SERVER_URL } from '@env';

const SERVER_BASE_URL = SERVER_URL || 'http://localhost:3000';

export interface UserData {
  id: string;
  username: string;
  provider: 'privy' | 'mwa';
  createdAt: string;
  lastLogin: string;
  profilePicUrl?: string;
  description?: string;
}

export interface CreateOrGetUserParams {
  userId: string;
  provider: 'privy' | 'mwa';
  username?: string;
  profilePicUrl?: string;
  description?: string;
}

export interface CreateOrGetUserResponse {
  success: boolean;
  user?: UserData;
  isNewUser?: boolean;
  error?: string;
}

/**
 * Main function to create or get a user - should be called during all login flows
 * This ensures consistent user handling across Privy, MWA, and other providers
 */
export async function createOrGetUser(params: CreateOrGetUserParams): Promise<CreateOrGetUserResponse> {
  try {
    console.log('[UserService] Creating or getting user:', { 
      userId: params.userId.substring(0, 8) + '...',
      provider: params.provider,
      username: params.username
    });

    const response = await axios.post(`${SERVER_BASE_URL}/api/profile/createUser`, {
      userId: params.userId,
      provider: params.provider,
      username: params.username,
      profilePicUrl: params.profilePicUrl,
      description: params.description,
    });

    if (response.data.success) {
      console.log('[UserService] User created/retrieved successfully:', {
        isNewUser: response.data.isNewUser,
        username: response.data.user.username
      });

      return {
        success: true,
        user: response.data.user,
        isNewUser: response.data.isNewUser
      };
    } else {
      console.error('[UserService] Failed to create/get user:', response.data.error);
      return {
        success: false,
        error: response.data.error || 'Failed to create or get user'
      };
    }
  } catch (error: any) {
    console.error('[UserService] Error creating/getting user:', error);
    
    // Handle specific error cases
    const isNonCriticalError = 
      error?.response?.status === 409 || // User already exists
      (error?.response?.status === 500 && 
        (error?.response?.data?.message?.includes('already exists') ||
         error?.response?.data?.message?.includes('duplicate key')));

    if (isNonCriticalError) {
      // For non-critical errors (user already exists), return success
      console.log('[UserService] Non-critical error (user likely exists), continuing...');
      return {
        success: true,
        user: {
          id: params.userId,
          username: params.username || params.userId.substring(0, 6),
          provider: params.provider,
          createdAt: new Date().toISOString(),
          lastLogin: new Date().toISOString(),
          profilePicUrl: params.profilePicUrl,
          description: params.description,
        },
        isNewUser: false
      };
    }

    return {
      success: false,
      error: error?.response?.data?.message || error.message || 'Unknown error occurred'
    };
  }
}

/**
 * Get user profile data
 */
export async function getUserProfile(userId: string): Promise<{
  success: boolean;
  profile?: {
    url?: string;
    username?: string;
    description?: string;
    attachmentData?: any;
  };
  error?: string;
}> {
  try {
    const response = await axios.get(`${SERVER_BASE_URL}/api/profile?userId=${userId}`);
    
    if (response.data.success) {
      return {
        success: true,
        profile: {
          url: response.data.url,
          username: response.data.username,
          description: response.data.description,
          attachmentData: response.data.attachmentData
        }
      };
    } else {
      return {
        success: false,
        error: response.data.error || 'Failed to get user profile'
      };
    }
  } catch (error: any) {
    console.error('[UserService] Error getting user profile:', error);
    return {
      success: false,
      error: error?.response?.data?.message || error.message || 'Failed to get user profile'
    };
  }
}

/**
 * Update username
 */
export async function updateUsername(userId: string, username: string): Promise<{
  success: boolean;
  username?: string;
  error?: string;
}> {
  try {
    const response = await axios.post(`${SERVER_BASE_URL}/api/profile/updateUsername`, {
      userId,
      username
    });

    if (response.data.success) {
      return {
        success: true,
        username: response.data.username
      };
    } else {
      return {
        success: false,
        error: response.data.error || 'Failed to update username'
      };
    }
  } catch (error: any) {
    console.error('[UserService] Error updating username:', error);
    return {
      success: false,
      error: error?.response?.data?.message || error.message || 'Failed to update username'
    };
  }
}

/**
 * Update description
 */
export async function updateDescription(userId: string, description: string): Promise<{
  success: boolean;
  description?: string;
  error?: string;
}> {
  try {
    const response = await axios.post(`${SERVER_BASE_URL}/api/profile/updateDescription`, {
      userId,
      description
    });

    if (response.data.success) {
      return {
        success: true,
        description: response.data.description
      };
    } else {
      return {
        success: false,
        error: response.data.error || 'Failed to update description'
      };
    }
  } catch (error: any) {
    console.error('[UserService] Error updating description:', error);
    return {
      success: false,
      error: error?.response?.data?.message || error.message || 'Failed to update description'
    };
  }
} 