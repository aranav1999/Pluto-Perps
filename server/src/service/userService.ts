import { UserModel, User } from '../db/models/user';
import supabase from '../db/supabase';

interface UserServiceError {
  message: string;
  statusCode?: number;
}

interface CreateOrGetUserParams {
  userId: string;
  provider: 'privy' | 'mwa';
  username?: string;
  profilePicUrl?: string;
  description?: string;
}

interface CreateOrGetUserResult {
  user: User;
  isNewUser: boolean;
}

class UserService {
  private userModel: UserModel;

  constructor() {
    this.userModel = new UserModel(supabase);
  }

  /**
   * Creates a new user or retrieves existing user
   * This is the main method that should be called during login flows
   */
  async createOrGetUser(params: CreateOrGetUserParams): Promise<CreateOrGetUserResult> {
    const { userId, provider, username, profilePicUrl, description } = params;

    try {
      // First, try to find existing user
      const existingUser = await this.userModel.findById(userId);

      if (existingUser) {
        // User exists, update their last login and any new data
        const updatedUser = await this.userModel.updateUser(userId, {
          provider, // Update provider in case it changed
          username: username || existingUser.username,
          profile_pic_url: profilePicUrl || existingUser.profile_pic_url,
          description: description || existingUser.description,
          last_login: new Date().toISOString(),
        });

        return {
          user: updatedUser,
          isNewUser: false
        };
      } else {
        // User doesn't exist, create new user
        const newUser = await this.userModel.createUser({
          id: userId,
          username: username || userId.substring(0, 6), // Default username from wallet address
          provider,
          profile_pic_url: profilePicUrl,
          description,
        });

        return {
          user: newUser,
          isNewUser: true
        };
      }
    } catch (error: any) {
      console.error('[UserService] Error in createOrGetUser:', error);
      throw new Error(`Failed to create or retrieve user: ${error.message}`);
    }
  }

  /**
   * Get user by ID
   */
  async getUserById(userId: string): Promise<User | null> {
    try {
      return await this.userModel.findById(userId);
    } catch (error: any) {
      console.error('[UserService] Error getting user by ID:', error);
      throw new Error(`Failed to get user: ${error.message}`);
    }
  }

  /**
   * Update user data
   */
  async updateUser(userId: string, updates: Partial<Omit<User, 'id' | 'created_at'>>): Promise<User> {
    try {
      return await this.userModel.updateUser(userId, updates);
    } catch (error: any) {
      console.error('[UserService] Error updating user:', error);
      throw new Error(`Failed to update user: ${error.message}`);
    }
  }

  /**
   * Delete user account
   */
  async deleteUserAccount(userId: string): Promise<void> {
    try {
      await this.userModel.deleteUser(userId);
    } catch (error: any) {
      console.error('[UserService] Error deleting user:', error);
      throw new Error(`Failed to delete user: ${error.message}`);
    }
  }

  /**
   * Check if user exists
   */
  async userExists(userId: string): Promise<boolean> {
    try {
      const user = await this.userModel.findById(userId);
      return user !== null;
    } catch (error: any) {
      console.error('[UserService] Error checking if user exists:', error);
      return false;
    }
  }
}

// Export singleton instance
export const userService = new UserService();

// Export the class for testing or other uses
export { UserService };

// Legacy function for backward compatibility
export async function deleteUserAccount(userId: string): Promise<void> {
  return userService.deleteUserAccount(userId);
} 