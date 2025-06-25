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
   * Creates a new user or retrieves existing user using upsert (more reliable)
   * This is an alternative to createOrGetUser that uses database upsert functionality
   */
  async createOrGetUserWithUpsert(params: CreateOrGetUserParams): Promise<CreateOrGetUserResult> {
    const { userId, provider, username, profilePicUrl, description } = params;

    try {
      console.log(`[UserService] createOrGetUserWithUpsert called for user: ${userId.substring(0, 8)}...`);
      
      const result = await this.userModel.upsertUser({
        id: userId,
        username: username || userId.substring(0, 6), // Default username from wallet address
        provider,
        profile_pic_url: profilePicUrl,
        description,
      });

      console.log(`[UserService] Upsert completed successfully, isNewUser: ${result.isNewUser}`);
      return result;
    } catch (error: any) {
      console.error('[UserService] Error in createOrGetUserWithUpsert:', error);
      throw new Error(`Failed to create or retrieve user with upsert: ${error.message}`);
    }
  }

  /**
   * Creates a new user or retrieves existing user
   * This is the main method that should be called during login flows
   */
  async createOrGetUser(params: CreateOrGetUserParams): Promise<CreateOrGetUserResult> {
    // Try the upsert method first, fall back to the original method if needed
    try {
      return await this.createOrGetUserWithUpsert(params);
    } catch (upsertError: any) {
      console.log(`[UserService] Upsert failed, falling back to original method:`, upsertError.message);
      return await this.createOrGetUserOriginal(params);
    }
  }

  /**
   * Original create or get user method (kept as fallback)
   */
  private async createOrGetUserOriginal(params: CreateOrGetUserParams): Promise<CreateOrGetUserResult> {
    const { userId, provider, username, profilePicUrl, description } = params;

    try {
      console.log(`[UserService] createOrGetUser called for user: ${userId.substring(0, 8)}...`);
      
      // First, try to find existing user with explicit error handling
      let existingUser: User | null = null;
      try {
        existingUser = await this.userModel.findById(userId);
        console.log(`[UserService] User lookup result: ${existingUser ? 'found' : 'not found'}`);
      } catch (findError: any) {
        console.log(`[UserService] Error during user lookup (this might be normal):`, findError.message);
        // If there's an error finding the user, we'll assume they don't exist
        existingUser = null;
      }

      if (existingUser) {
        console.log(`[UserService] Updating existing user: ${userId.substring(0, 8)}...`);
        
        // User exists, update their last login and any new data
        const updatedUser = await this.userModel.updateUser(userId, {
          provider, // Update provider in case it changed
          username: username || existingUser.username,
          profile_pic_url: profilePicUrl || existingUser.profile_pic_url,
          description: description || existingUser.description,
          last_login: new Date().toISOString(),
        });

        console.log(`[UserService] User updated successfully`);
        return {
          user: updatedUser,
          isNewUser: false
        };
      } else {
        console.log(`[UserService] Creating new user: ${userId.substring(0, 8)}...`);
        
        // User doesn't exist, try to create new user
        try {
          const newUser = await this.userModel.createUser({
            id: userId,
            username: username || userId.substring(0, 6), // Default username from wallet address
            provider,
            profile_pic_url: profilePicUrl,
            description,
          });

          console.log(`[UserService] User created successfully`);
          return {
            user: newUser,
            isNewUser: true
          };
        } catch (createError: any) {
          // If we get a duplicate key error, it means the user was created between our check and now
          if (createError.code === '23505' || createError.message?.includes('duplicate key')) {
            console.log(`[UserService] Duplicate key error - user was created concurrently, fetching existing user`);
            
            // Try to fetch the user that was just created
            const existingUser = await this.userModel.findById(userId);
            if (existingUser) {
              // Update the existing user with the new data
              const updatedUser = await this.userModel.updateUser(userId, {
                provider,
                username: username || existingUser.username,
                profile_pic_url: profilePicUrl || existingUser.profile_pic_url,
                description: description || existingUser.description,
                last_login: new Date().toISOString(),
              });

              console.log(`[UserService] Handled duplicate key by updating existing user`);
              return {
                user: updatedUser,
                isNewUser: false
              };
            }
          }
          
          // Re-throw if it's a different error
          throw createError;
        }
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