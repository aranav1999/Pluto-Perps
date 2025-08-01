import { Request, Response } from 'express';
import supabase from '../db/supabase';

/**
 * Update drift account status for a user
 * POST /api/drift/account-status
 */
export async function updateAccountStatus(req: Request, res: Response) {
  try {
    const { userId, walletAddress, accountExists, action } = req.body;

    // Validate required parameters
    if (!userId || !walletAddress) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: userId and walletAddress'
      });
    }

    if (typeof accountExists !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: 'accountExists must be a boolean value'
      });
    }

    console.log(`Updating drift account status for user ${userId} (${walletAddress}): ${accountExists ? 'EXISTS' : 'DELETED'}`);

    // Upsert drift account status
    const { data, error } = await supabase
      .from('drift_accounts')
      .upsert({
        user_id: userId,
        wallet_address: walletAddress,
        account_exists: accountExists,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'user_id,wallet_address'
      })
      .select()
      .single();

    if (error) {
      console.error('Error updating drift account status:', error);
      return res.status(500).json({
        success: false,
        error: 'Failed to update drift account status',
        details: error.message
      });
    }

    console.log(`✅ Successfully updated drift account status for ${userId}`);

    res.status(200).json({
      success: true,
      data,
      message: `Drift account ${accountExists ? 'created/activated' : 'deleted/deactivated'} successfully`
    });

  } catch (error: any) {
    console.error('Error in updateAccountStatus:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while updating drift account status',
      message: error.message
    });
  }
}

/**
 * Get drift account status for a user
 * GET /api/drift/account/:userId
 */
export async function getDriftAccount(req: Request, res: Response) {
  try {
    const { userId } = req.params;
    const { walletAddress } = req.query;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameter: userId'
      });
    }

    console.log(`Fetching drift account for user ${userId}${walletAddress ? ` (${walletAddress})` : ''}`);

    let query = supabase
      .from('drift_accounts')
      .select('*')
      .eq('user_id', userId);

    // If wallet address is provided, filter by it
    if (walletAddress && typeof walletAddress === 'string') {
      query = query.eq('wallet_address', walletAddress);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching drift account:', error);
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch drift account',
        details: error.message
      });
    }

    // If wallet address was specified, return single record
    if (walletAddress) {
      const account = data?.[0] || null;
      return res.status(200).json({
        success: true,
        data: account,
        hasAccount: account?.account_exists || false
      });
    }

    // Return all accounts for the user
    res.status(200).json({
      success: true,
      data,
      hasAnyAccount: data?.some(account => account.account_exists) || false
    });

  } catch (error: any) {
    console.error('Error in getDriftAccount:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error while fetching drift account',
      message: error.message
    });
  }
}