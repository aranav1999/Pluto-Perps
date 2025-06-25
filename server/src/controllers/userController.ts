import { Request, Response } from 'express';
import { userService } from '../service/userService';
import supabase from '../db/supabase';
import { ReferralService } from '../service/referralService';
const referralService = new ReferralService();

export async function createOrUpdateUser(req: Request, res: Response) {
  try {
    const { userId, provider, username } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing required field: userId'
      });
    }

    // Check if user already exists
    const { data: existingUser, error: fetchError } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();

    let userData;
    let isNewUser = false;

    if (fetchError && fetchError.code === 'PGRST116') {
      // User doesn't exist, create new one
      isNewUser = true;
      const insertData = {
        id: userId,
        provider: provider || 'unknown',
        username: username || `user_${userId.substring(0, 8)}`,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        last_login: new Date().toISOString()
      };

      const { data: newUser, error: insertError } = await supabase
        .from('users')
        .insert(insertData)
        .select()
        .single();

      if (insertError) {
        console.error('Error creating user:', insertError);
        return res.status(500).json({
          success: false,
          error: 'Failed to create user'
        });
      }

      userData = newUser;

      // For new users, check for pending referrals automatically
      try {
        const userAgent = req.get('User-Agent') || 'unknown';
        const ip = req.ip || req.connection.remoteAddress || 'unknown';
        
        // Use imported referral service
        
        // Check if this device has a pending referral
        const pendingReferralCode = await referralService.checkPendingReferral(userAgent, ip);
        
        if (pendingReferralCode) {
          console.log(`Found pending referral for user ${userId}: ${pendingReferralCode}`);
          
          // Process the referral automatically
          const referralResult = await referralService.processReferralSignup(userId, pendingReferralCode);
          
          if (referralResult.success) {
            console.log(`Successfully processed automatic referral for user ${userId}`);
            
            // Add referral info to response
            userData.referralProcessed = true;
            userData.referralCode = pendingReferralCode;
          } else {
            console.warn(`Failed to process automatic referral for user ${userId}:`, referralResult.message);
          }
        }
      } catch (error) {
        console.error('Error processing automatic referral:', error);
        // Don't fail user creation if referral processing fails
      }

    } else if (fetchError) {
      console.error('Error fetching user:', fetchError);
      return res.status(500).json({
        success: false,
        error: 'Database error'
      });
    } else {
      // User exists, update if needed
      const updateData: any = {
        updated_at: new Date().toISOString()
      };

      if (provider && provider !== existingUser.provider) {
        updateData.provider = provider;
      }

      if (username && username !== existingUser.username) {
        updateData.username = username;
      }

      const { data: updatedUser, error: updateError } = await supabase
        .from('users')
        .update(updateData)
        .eq('id', userId)
        .select()
        .single();

      if (updateError) {
        console.error('Error updating user:', updateError);
        return res.status(500).json({
          success: false,
          error: 'Failed to update user'
        });
      }

      userData = updatedUser;
    }

    res.status(200).json({
      success: true,
      user: userData,
      isNewUser
    });

  } catch (error) {
    console.error('Error in createOrUpdateUser:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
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