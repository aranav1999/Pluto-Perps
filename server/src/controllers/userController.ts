import { Request, Response } from 'express';
import { userService } from '../service/userService';

export async function createOrUpdateUser(req: Request, res: Response) {
  try {
    const { userId, username, provider, profilePicUrl, description } = req.body;
    
    // Validate required fields
    if (!userId || !provider) {
      return res.status(400).json({ 
        success: false, 
        error: 'Missing required fields: userId, provider' 
      });
    }

    // Validate provider
    if (!['privy', 'mwa'].includes(provider)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid provider. Must be "privy" or "mwa"'
      });
    }

    console.log(`[UserController] createOrUpdateUser called for user: ${userId.substring(0, 8)}... with provider: ${provider}`);
    
    // Use the centralized user service
    const result = await userService.createOrGetUser({
      userId,
      provider: provider as 'privy' | 'mwa',
      username,
      profilePicUrl,
      description
    });
    
    console.log(`[UserController] User service returned successfully, isNewUser: ${result.isNewUser}`);
    
    return res.status(200).json({ 
      success: true, 
      user: {
        id: result.user.id,
        username: result.user.username,
        provider: result.user.provider,
        createdAt: result.user.created_at,
        lastLogin: result.user.last_login,
        profilePicUrl: result.user.profile_pic_url,
        description: result.user.description,
      },
      isNewUser: result.isNewUser
    });
  } catch (error: any) {
    console.error('Error in createOrUpdateUser:', error);
    
    // Check for the specific error related to missing table
    if (error?.message?.includes('relation "users" does not exist')) {
      return res.status(500).json({ 
        success: false, 
        error: 'Database table not found. Please run migrations to set up the database.',
        details: 'The users table does not exist. Check server logs for migration instructions.' 
      });
    }
    
    return res.status(500).json({ 
      success: false, 
      error: 'Server error creating/updating user',
      message: error.message 
    });
  }
}

/**
 * Debug endpoint to test direct user operations
 */
export async function debugUserOperations(req: Request, res: Response) {
  try {
    const { userId, operation } = req.body;
    
    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing userId'
      });
    }

    console.log(`[UserController] Debug operation: ${operation} for user: ${userId.substring(0, 8)}...`);

    let result: any;

    switch (operation) {
      case 'check_exists':
        result = await userService.userExists(userId);
        break;
      case 'get_user':
        result = await userService.getUserById(userId);
        break;
      case 'upsert_test':
        result = await userService.createOrGetUserWithUpsert({
          userId,
          provider: 'privy',
          username: userId.substring(0, 6)
        });
        break;
      default:
        return res.status(400).json({
          success: false,
          error: 'Invalid operation. Use: check_exists, get_user, upsert_test'
        });
    }

    return res.status(200).json({
      success: true,
      operation,
      result
    });
  } catch (error: any) {
    console.error(`Error in debug operation:`, error);
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
}

export async function getUserProfile(req: Request, res: Response) {
  try {
    const { userId } = req.query;
    
    if (!userId || typeof userId !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Missing required query parameter: userId'
      });
    }
    
    // Use the centralized user service
    const user = await userService.getUserById(userId);
    
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }
    
    return res.status(200).json({
      success: true,
      url: user.profile_pic_url,
      username: user.username,
      description: user.description,
      attachmentData: {} // Placeholder for backward compatibility
    });
  } catch (error: any) {
    console.error('Error in getUserProfile:', error);
    
    // Check for the specific error related to missing table
    if (error?.message?.includes('relation "users" does not exist')) {
      return res.status(500).json({ 
        success: false, 
        error: 'Database table not found. Please run migrations to set up the database.',
        details: 'The users table does not exist. Check server logs for migration instructions.' 
      });
    }
    
    return res.status(500).json({
      success: false,
      error: 'Server error fetching user profile',
      message: error.message
    });
  }
}

export async function updateUsername(req: Request, res: Response) {
  try {
    const { userId, username } = req.body;
    
    if (!userId || !username) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: userId, username'
      });
    }
    
    // Use the centralized user service
    const updatedUser = await userService.updateUser(userId, { username });
    
    return res.status(200).json({
      success: true,
      username: updatedUser.username
    });
  } catch (error: any) {
    console.error('Error in updateUsername:', error);
    
    // Check for the specific error related to missing table
    if (error?.message?.includes('relation "users" does not exist')) {
      return res.status(500).json({ 
        success: false, 
        error: 'Database table not found. Please run migrations to set up the database.' 
      });
    }
    
    return res.status(500).json({
      success: false,
      error: 'Server error updating username',
      message: error.message
    });
  }
}

export async function updateDescription(req: Request, res: Response) {
  try {
    const { userId, description } = req.body;
    
    if (!userId || description === undefined) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: userId, description'
      });
    }
    
    // Use the centralized user service
    const updatedUser = await userService.updateUser(userId, { description });
    
    return res.status(200).json({
      success: true,
      description: updatedUser.description
    });
  } catch (error: any) {
    console.error('Error in updateDescription:', error);
    
    // Check for the specific error related to missing table
    if (error?.message?.includes('relation "users" does not exist')) {
      return res.status(500).json({ 
        success: false, 
        error: 'Database table not found. Please run migrations to set up the database.' 
      });
    }
    
    return res.status(500).json({
      success: false,
      error: 'Server error updating description',
      message: error.message
    });
  }
}

export async function deleteAccount(req: Request, res: Response) {
  try {
    const { userId } = req.body;
    
    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing required field: userId'
      });
    }
    
    // Use the centralized user service
    await userService.deleteUserAccount(userId);
    
    return res.status(200).json({
      success: true,
      message: 'Account deleted successfully'
    });
  } catch (error: any) {
    console.error('Error in deleteAccount:', error);
    
    // Check for the specific error related to missing table
    if (error?.message?.includes('relation "users" does not exist')) {
      return res.status(500).json({ 
        success: false, 
        error: 'Database table not found. Please run migrations to set up the database.' 
      });
    }
    
    return res.status(500).json({
      success: false,
      error: 'Server error deleting account',
      message: error.message
    });
  }
} 