import { Request, Response } from 'express';
import supabase from '../db/supabase';

/**
 * Update drift account status for a wallet
 * POST /api/drift/account-status
 */
export async function updateAccountStatus(req: Request, res: Response) {
  try {
    const { walletAddress, driftAccountAddress, accountExists, action } = req.body;

    // Validate required parameters
    if (!walletAddress) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameter: walletAddress'
      });
    }

    if (typeof accountExists !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: 'accountExists must be a boolean value'
      });
    }

    // Handle account deletion by wallet address (delete all accounts for wallet)
    if (action === 'account_deleted' && accountExists === false) {
      console.log(`Deleting all drift accounts for wallet ${walletAddress}`);

      // Update all drift accounts for this wallet to set account_exists = false
      const { data, error } = await supabase
        .from('drift_accounts')
        .update({
          account_exists: false,
          updated_at: new Date().toISOString()
        })
        .eq('wallet_address', walletAddress)
        .select();

      if (error) {
        console.error('Error deleting drift accounts by wallet:', error);
        return res.status(500).json({
          success: false,
          error: 'Failed to delete drift accounts',
          details: error.message
        });
      }

      console.log(`✅ Successfully deleted ${data?.length || 0} drift accounts for wallet ${walletAddress}`);

      return res.status(200).json({
        success: true,
        data,
        message: `All drift accounts deleted for wallet ${walletAddress}`,
        deletedCount: data?.length || 0
      });
    }

    // Handle account creation/update - requires drift account address
    if (!driftAccountAddress) {
      return res.status(400).json({
        success: false,
        error: 'driftAccountAddress is required for account creation/update'
      });
    }

    console.log(`Updating drift account status for wallet ${walletAddress} (${driftAccountAddress}): ${accountExists ? 'EXISTS' : 'DELETED'}`);

    // Upsert drift account status for specific drift account
    const { data, error } = await supabase
      .from('drift_accounts')
      .upsert({
        wallet_address: walletAddress,
        drift_account_address: driftAccountAddress,
        account_exists: accountExists,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'wallet_address,drift_account_address',
        ignoreDuplicates: false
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

    console.log(`✅ Successfully updated drift account status for ${walletAddress}`);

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
 * Get drift account status for a wallet
 * GET /api/drift/account/:walletAddress
 */
export async function getDriftAccount(req: Request, res: Response) {
  try {
    const { walletAddress } = req.params;
    const { driftAccountAddress } = req.query;

    if (!walletAddress) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameter: walletAddress'
      });
    }

    console.log(`Fetching drift account for wallet ${walletAddress}${driftAccountAddress ? ` (${driftAccountAddress})` : ''}`);

    let query = supabase
      .from('drift_accounts')
      .select('*')
      .eq('wallet_address', walletAddress);

    // If drift account address is provided, filter by it
    if (driftAccountAddress && typeof driftAccountAddress === 'string') {
      query = query.eq('drift_account_address', driftAccountAddress);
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

    // If drift account address was specified, return single record
    if (driftAccountAddress) {
      const account = data?.[0] || null;
      return res.status(200).json({
        success: true,
        data: account,
        hasAccount: account?.account_exists || false
      });
    }

    // Return all accounts for the wallet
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