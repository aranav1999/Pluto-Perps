import { Request, Response } from 'express';
import { ReferralService } from '../service/referralService';
import { MysteryBoxModel } from '../db/models/mysteryBox';
import { NotificationModel } from '../db/models/notification';
import supabase from '../db/supabase';

const referralService = new ReferralService();
const mysteryBoxModel = new MysteryBoxModel(supabase);
const notificationModel = new NotificationModel(supabase);

/**
 * Generate a referral link for the user
 */
export async function generateReferralLink(req: Request, res: Response) {
  try {
    const { userId, publicKey } = req.body;
    const userAgent = req.headers['user-agent'];
    const ipAddress = req.ip || req.connection.remoteAddress;

    if (!userId || !publicKey) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: userId, publicKey'
      });
    }

    const referralLink = await referralService.generateReferralLink(
      userId, 
      publicKey, 
      userAgent, 
      ipAddress
    );

    res.status(200).json({
      success: true,
      referralLink,
      referralCode: referralLink.split('/').pop()
    });

  } catch (error: any) {
    console.error('Error generating referral link:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate referral link',
      message: error.message
    });
  }
}

/**
 * Validate a referral code
 */
export async function validateReferralCode(req: Request, res: Response) {
  try {
    const { code } = req.params;

    if (!code) {
      return res.status(400).json({
        success: false,
        error: 'Missing referral code'
      });
    }

    const validation = await referralService.validateReferralCode(code);

    res.status(200).json({
      success: true,
      ...validation
    });

  } catch (error: any) {
    console.error('Error validating referral code:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to validate referral code',
      message: error.message
    });
  }
}

/**
 * Process referral signup
 */
export async function processReferralSignup(req: Request, res: Response) {
  try {
    const { userId, referralCode } = req.body;
    const userAgent = req.headers['user-agent'];
    const ipAddress = req.ip || req.connection.remoteAddress;

    if (!userId || !referralCode) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: userId, referralCode'
      });
    }

    const result = await referralService.processReferralSignup(
      userId,
      referralCode,
      userAgent,
      ipAddress
    );

    if (result.success) {
      res.status(200).json({
        success: true,
        referral: result.referral,
        message: 'Referral processed successfully'
      });
    } else {
      res.status(400).json({
        success: false,
        error: result.message
      });
    }

  } catch (error: any) {
    console.error('Error processing referral signup:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process referral signup',
      message: error.message
    });
  }
}

/**
 * Process first swap for referral rewards
 */
export async function processFirstSwap(req: Request, res: Response) {
  try {
    const { userId, swapVolume, transactionHash } = req.body;

    if (!userId || !swapVolume || !transactionHash) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: userId, swapVolume, transactionHash'
      });
    }

    const result = await referralService.processFirstSwap(userId, swapVolume, transactionHash);

    if (result.success) {
      res.status(200).json({
        success: true,
        mysteryBox: result.mysteryBox,
        referrerReward: result.reward,
        message: 'First swap processed successfully'
      });
    } else {
      res.status(400).json({
        success: false,
        error: result.message
      });
    }

  } catch (error: any) {
    console.error('Error processing first swap:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process first swap',
      message: error.message
    });
  }
}

/**
 * Get user's referral statistics
 */
export async function getUserReferralStats(req: Request, res: Response) {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing userId parameter'
      });
    }

    const stats = await referralService.getUserReferralStats(userId);

    res.status(200).json({
      success: true,
      stats
    });

  } catch (error: any) {
    console.error('Error getting referral stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get referral stats',
      message: error.message
    });
  }
}

/**
 * Get user's referral history
 */
export async function getUserReferralHistory(req: Request, res: Response) {
  try {
    const { userId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing userId parameter'
      });
    }

    const history = await referralService.getUserReferralHistory(userId);
    
    // Implement pagination
    const pageNum = parseInt(page as string);
    const limitNum = parseInt(limit as string);
    const startIndex = (pageNum - 1) * limitNum;
    const endIndex = startIndex + limitNum;
    
    const paginatedHistory = history.slice(startIndex, endIndex);

    res.status(200).json({
      success: true,
      history: paginatedHistory,
      pagination: {
        currentPage: pageNum,
        totalPages: Math.ceil(history.length / limitNum),
        totalItems: history.length,
        itemsPerPage: limitNum
      }
    });

  } catch (error: any) {
    console.error('Error getting referral history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get referral history',
      message: error.message
    });
  }
}

/**
 * Get user's mystery boxes
 */
export async function getUserMysteryBoxes(req: Request, res: Response) {
  try {
    const { userId } = req.params;
    const { includeUnlocked = true } = req.query;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing userId parameter'
      });
    }

    const mysteryBoxes = await mysteryBoxModel.findUserMysteryBoxes(
      userId,
      includeUnlocked === 'true'
    );

    const unclaimedRewards = await mysteryBoxModel.getTotalUnclaimedRewards(userId);

    res.status(200).json({
      success: true,
      mysteryBoxes,
      totalUnclaimed: unclaimedRewards
    });

  } catch (error: any) {
    console.error('Error getting mystery boxes:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get mystery boxes',
      message: error.message
    });
  }
}

/**
 * Unlock a mystery box (typically called after first swap)
 */
export async function unlockMysteryBox(req: Request, res: Response) {
  try {
    const { boxId } = req.params;
    const { userId } = req.body;

    if (!boxId || !userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: boxId, userId'
      });
    }

    // Verify box belongs to user
    const mysteryBox = await mysteryBoxModel.findMysteryBoxById(boxId);
    if (!mysteryBox) {
      return res.status(404).json({
        success: false,
        error: 'Mystery box not found'
      });
    }

    if (mysteryBox.user_id !== userId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    if (mysteryBox.unlocked_at) {
      return res.status(400).json({
        success: false,
        error: 'Mystery box already unlocked'
      });
    }

    const unlockedBox = await mysteryBoxModel.unlockMysteryBox(boxId);

    res.status(200).json({
      success: true,
      mysteryBox: unlockedBox
    });

  } catch (error: any) {
    console.error('Error unlocking mystery box:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to unlock mystery box',
      message: error.message
    });
  }
}

/**
 * Claim mystery box rewards
 */
export async function claimMysteryBox(req: Request, res: Response) {
  try {
    const { boxId } = req.params;
    const { userId, transactionHash } = req.body;

    if (!boxId || !userId || !transactionHash) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: boxId, userId, transactionHash'
      });
    }

    // Verify box belongs to user and is unlocked
    const mysteryBox = await mysteryBoxModel.findMysteryBoxById(boxId);
    if (!mysteryBox) {
      return res.status(404).json({
        success: false,
        error: 'Mystery box not found'
      });
    }

    if (mysteryBox.user_id !== userId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    if (!mysteryBox.unlocked_at) {
      return res.status(400).json({
        success: false,
        error: 'Mystery box not unlocked yet'
      });
    }

    if (mysteryBox.claimed_at) {
      return res.status(400).json({
        success: false,
        error: 'Mystery box already claimed'
      });
    }

    const claimedBox = await mysteryBoxModel.claimMysteryBox(boxId, transactionHash);

    // Send notification
    await notificationModel.createNotificationByType(
      userId,
      'mystery_box_claimed',
      'Mystery Box Claimed!',
      `You successfully claimed ${claimedBox.amount} SEND tokens from your mystery box.`,
      {
        mysteryBoxId: boxId,
        amount: claimedBox.amount,
        transactionHash
      },
      {
        priority: 'normal'
      }
    );

    res.status(200).json({
      success: true,
      mysteryBox: claimedBox
    });

  } catch (error: any) {
    console.error('Error claiming mystery box:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to claim mystery box',
      message: error.message
    });
  }
}

/**
 * Get referral analytics (admin endpoint)
 */
export async function getReferralAnalytics(req: Request, res: Response) {
  try {
    // This would be an admin-only endpoint in production
    const { data: totalReferrals, error: referralError } = await supabase
      .from('referrals')
      .select('status', { count: 'exact' });

    const { data: totalBoxes, error: boxError } = await supabase
      .from('mystery_boxes')
      .select('rarity_tier, unlocked_at, claimed_at', { count: 'exact' });

    if (referralError || boxError) {
      throw referralError || boxError;
    }

    const stats = {
      totalReferrals: totalReferrals?.length || 0,
      pendingReferrals: totalReferrals?.filter(r => r.status === 'pending').length || 0,
      activeReferrals: totalReferrals?.filter(r => r.status === 'active').length || 0,
      completedReferrals: totalReferrals?.filter(r => r.status === 'completed').length || 0,
      totalMysteryBoxes: totalBoxes?.length || 0,
      unlockedBoxes: totalBoxes?.filter(b => b.unlocked_at).length || 0,
      claimedBoxes: totalBoxes?.filter(b => b.claimed_at).length || 0,
      rarityBreakdown: {
        small: totalBoxes?.filter(b => b.rarity_tier === 'small').length || 0,
        medium: totalBoxes?.filter(b => b.rarity_tier === 'medium').length || 0,
        large: totalBoxes?.filter(b => b.rarity_tier === 'large').length || 0,
      }
    };

    res.status(200).json({
      success: true,
      analytics: stats
    });

  } catch (error: any) {
    console.error('Error getting referral analytics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get referral analytics',
      message: error.message
    });
  }
} 