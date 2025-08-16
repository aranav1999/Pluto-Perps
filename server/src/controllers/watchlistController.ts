import { Request, Response } from 'express';
import supabase from '../db/supabase';

/**
 * Get user's watchlist
 * GET /api/watchlist/:userId
 */
export async function getUserWatchlist(req: Request, res: Response) {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameter: userId'
      });
    }

    console.log(`[WatchlistController] Getting watchlist for user: ${userId.substring(0, 8)}...`);

    const { data: user, error } = await supabase
      .from('users')
      .select('watchlist')
      .eq('id', userId)
      .single();

    if (error) {
      console.error('Error fetching user watchlist:', error);
      if (error.code === 'PGRST116') {
        return res.status(404).json({
          success: false,
          error: 'User not found'
        });
      }
      return res.status(500).json({
        success: false,
        error: 'Database error'
      });
    }

    return res.status(200).json({
      success: true,
      watchlist: user?.watchlist || []
    });

  } catch (error) {
    console.error('Error in getUserWatchlist:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
}

/**
 * Add token to user's watchlist
 * POST /api/watchlist/add
 * Body: { userId: string, tokenAddress: string }
 */
export async function addToWatchlist(req: Request, res: Response) {
  try {
    const { userId, tokenAddress } = req.body;

    if (!userId || !tokenAddress) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: userId, tokenAddress'
      });
    }

    // Validate token address format (basic validation)
    if (typeof tokenAddress !== 'string' || tokenAddress.length < 32) {
      return res.status(400).json({
        success: false,
        error: 'Invalid token address format'
      });
    }

    console.log(`[WatchlistController] Adding ${tokenAddress.substring(0, 8)}... to watchlist for user: ${userId.substring(0, 8)}...`);

    // First get the current watchlist
    const { data: user, error: fetchError } = await supabase
      .from('users')
      .select('watchlist')
      .eq('id', userId)
      .single();

    if (fetchError) {
      console.error('Error fetching user for watchlist update:', fetchError);
      if (fetchError.code === 'PGRST116') {
        return res.status(404).json({
          success: false,
          error: 'User not found'
        });
      }
      return res.status(500).json({
        success: false,
        error: 'Database error'
      });
    }

    const currentWatchlist = user?.watchlist || [];
    
    // Check if token is already in watchlist
    if (currentWatchlist.includes(tokenAddress)) {
      return res.status(200).json({
        success: true,
        message: 'Token already in watchlist',
        watchlist: currentWatchlist
      });
    }

    // Add token to watchlist
    const updatedWatchlist = [...currentWatchlist, tokenAddress];

    const { data: updatedUser, error: updateError } = await supabase
      .from('users')
      .update({ 
        watchlist: updatedWatchlist,
        updated_at: new Date().toISOString()
      })
      .eq('id', userId)
      .select('watchlist')
      .single();

    if (updateError) {
      console.error('Error updating user watchlist:', updateError);
      return res.status(500).json({
        success: false,
        error: 'Failed to update watchlist'
      });
    }

    console.log(`[WatchlistController] Successfully added token to watchlist. New count: ${updatedWatchlist.length}`);

    return res.status(200).json({
      success: true,
      message: 'Token added to watchlist',
      watchlist: updatedUser.watchlist
    });

  } catch (error) {
    console.error('Error in addToWatchlist:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
}

/**
 * Remove token from user's watchlist
 * DELETE /api/watchlist/remove
 * Body: { userId: string, tokenAddress: string }
 */
export async function removeFromWatchlist(req: Request, res: Response) {
  try {
    const { userId, tokenAddress } = req.body;

    if (!userId || !tokenAddress) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: userId, tokenAddress'
      });
    }

    console.log(`[WatchlistController] Removing ${tokenAddress.substring(0, 8)}... from watchlist for user: ${userId.substring(0, 8)}...`);

    // First get the current watchlist
    const { data: user, error: fetchError } = await supabase
      .from('users')
      .select('watchlist')
      .eq('id', userId)
      .single();

    if (fetchError) {
      console.error('Error fetching user for watchlist update:', fetchError);
      if (fetchError.code === 'PGRST116') {
        return res.status(404).json({
          success: false,
          error: 'User not found'
        });
      }
      return res.status(500).json({
        success: false,
        error: 'Database error'
      });
    }

    const currentWatchlist = user?.watchlist || [];
    
    // Check if token is in watchlist
    if (!currentWatchlist.includes(tokenAddress)) {
      return res.status(200).json({
        success: true,
        message: 'Token not in watchlist',
        watchlist: currentWatchlist
      });
    }

    // Remove token from watchlist
    const updatedWatchlist = currentWatchlist.filter((addr:any) => addr !== tokenAddress);

    const { data: updatedUser, error: updateError } = await supabase
      .from('users')
      .update({ 
        watchlist: updatedWatchlist,
        updated_at: new Date().toISOString()
      })
      .eq('id', userId)
      .select('watchlist')
      .single();

    if (updateError) {
      console.error('Error updating user watchlist:', updateError);
      return res.status(500).json({
        success: false,
        error: 'Failed to update watchlist'
      });
    }

    console.log(`[WatchlistController] Successfully removed token from watchlist. New count: ${updatedWatchlist.length}`);

    return res.status(200).json({
      success: true,
      message: 'Token removed from watchlist',
      watchlist: updatedUser.watchlist
    });

  } catch (error) {
    console.error('Error in removeFromWatchlist:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
}

/**
 * Check if token is in user's watchlist
 * GET /api/watchlist/check/:userId/:tokenAddress
 */
export async function checkTokenInWatchlist(req: Request, res: Response) {
  try {
    const { userId, tokenAddress } = req.params;

    if (!userId || !tokenAddress) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: userId, tokenAddress'
      });
    }

    const { data: user, error } = await supabase
      .from('users')
      .select('watchlist')
      .eq('id', userId)
      .single();

    if (error) {
      console.error('Error checking token in watchlist:', error);
      if (error.code === 'PGRST116') {
        return res.status(404).json({
          success: false,
          error: 'User not found'
        });
      }
      return res.status(500).json({
        success: false,
        error: 'Database error'
      });
    }

    const watchlist = user?.watchlist || [];
    const isWatchlisted = watchlist.includes(tokenAddress);

    return res.status(200).json({
      success: true,
      isWatchlisted,
      watchlist
    });

  } catch (error) {
    console.error('Error in checkTokenInWatchlist:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
}