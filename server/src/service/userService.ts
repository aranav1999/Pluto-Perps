import supabase from '../db/supabase';

interface UserServiceError {
  message: string;
  statusCode?: number;
}

/**
 * Deletes a user account and all associated data.
 * This function performs operations within the database.
 *
 * @param userId - The ID of the user to delete.
 * @returns Promise<void>
 * @throws Error if deletion fails.
 */
export async function deleteUserAccount(userId: string): Promise<void> {
  console.log(`[UserService deleteUserAccount] Function invoked with userId: ${userId}`);

  if (!userId) {
    console.error('[UserService deleteUserAccount] Error: User ID is undefined or null at function entry.');
    throw new Error('User ID is required to delete an account.');
  }

  console.log(`[UserService] Attempting to delete account for user ID: ${userId}`);

  try {
    // Step 1: (Placeholder) Identify external files for deletion before DB operations.
    // e.g., profile pictures from cloud storage, attachments.
    console.log(`[UserService] TODO: Implement logic to identify external files for user ${userId}`);

    // Step 2: Delete related data first (due to foreign key constraints)
    console.log(`[UserService] Deleting related data for user ${userId}`);

    // Delete referrals where user is the referrer
    await supabase
      .from('referrals')
      .delete()
      .eq('referrer_id', userId);

    // Delete referrals where user is the referred user
    await supabase
      .from('referrals')
      .delete()
      .eq('referred_user_id', userId);

    // Delete referral links
    await supabase
      .from('referral_links')
      .delete()
      .eq('referrer_id', userId);

    // Delete mystery boxes
    await supabase
      .from('mystery_boxes')
      .delete()
      .eq('user_id', userId);

    // Delete social shares
    await supabase
      .from('social_shares')
      .delete()
      .eq('user_id', userId);

    // Delete notifications
    await supabase
      .from('notifications')
      .delete()
      .eq('user_id', userId);

    // Delete notification preferences
    await supabase
      .from('notification_preferences')
      .delete()
      .eq('user_id', userId);

    // Delete tokens created by user
    await supabase
      .from('tokens')
      .delete()
      .eq('creator_id', userId);

    // Step 3: Delete the user from the 'users' table
    const { error, count } = await supabase
      .from('users')
      .delete({ count: 'exact' })
      .eq('id', userId);

    if (error) {
      throw error;
    }

    if (count === 0) {
      console.warn(`[UserService] User with ID ${userId} not found for deletion, or already deleted.`);
    }

    console.log(`[UserService] Successfully deleted user record and related data for user ID: ${userId}`);

    // Step 4: (Placeholder) Delete external files identified in Step 1.
    console.log(`[UserService] TODO: Implement deletion of external files for user ${userId}`);

    console.log(`[UserService] Account deletion process completed successfully for user ID: ${userId}`);

  } catch (error: any) {
    const serviceError = error as UserServiceError;
    console.error(`[UserService] Error deleting user account for ID ${userId}:`, serviceError.message, serviceError);
    throw new Error(`Failed to delete account: ${serviceError.message || 'Internal server error'}`);
  }
} 