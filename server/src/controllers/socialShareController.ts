import { Request, Response } from 'express';
import { MysteryBoxModel } from '../db/models/mysteryBox';
import { NotificationModel } from '../db/models/notification';
import { generateMysteryBoxReward, getMysteryBoxConfig } from '../utils/mysteryBoxRandomizer';
import supabase from '../db/supabase';
import crypto from 'crypto';

const mysteryBoxModel = new MysteryBoxModel(supabase);
const notificationModel = new NotificationModel(supabase);

/**
 * Submit a social share for verification
 */
export async function submitSocialShare(req: Request, res: Response) {
  try {
    const { userId, mysteryBoxId, postUrl, screenshot } = req.body;
    const platform = 'twitter'; // Default to Twitter/X

    if (!userId || !mysteryBoxId || !postUrl || !screenshot) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: userId, mysteryBoxId, postUrl, screenshot'
      });
    }

    // Verify mystery box exists and belongs to user
    const mysteryBox = await mysteryBoxModel.findMysteryBoxById(mysteryBoxId);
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
        error: 'Mystery box must be unlocked before sharing'
      });
    }

    // Check if user already shared this mystery box
    const existingShare = await mysteryBoxModel.findSocialShareByBox(userId, mysteryBoxId);
    if (existingShare) {
      return res.status(400).json({
        success: false,
        error: 'You have already shared this mystery box'
      });
    }

    // Generate screenshot hash for duplicate detection
    const screenshotHash = crypto.createHash('sha256').update(screenshot).digest('hex');

    // Check for duplicate screenshots
    const isDuplicate = await mysteryBoxModel.checkDuplicateScreenshot(screenshotHash);
    if (isDuplicate) {
      return res.status(400).json({
        success: false,
        error: 'This screenshot has already been used'
      });
    }

    // Create social share record
    const socialShare = await mysteryBoxModel.createSocialShare({
      user_id: userId,
      mystery_box_id: mysteryBoxId,
      platform,
      post_url: postUrl,
      screenshot_hash: screenshotHash,
      verification_status: 'pending'
    });

    // For demo purposes, we'll auto-verify. In production, you'd have a verification service
    await verifySocialShare(socialShare.id);

    res.status(200).json({
      success: true,
      socialShare,
      message: 'Social share submitted for verification'
    });

  } catch (error: any) {
    console.error('Error submitting social share:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to submit social share',
      message: error.message
    });
  }
}

/**
 * Get social share verification status
 */
export async function getSocialShareStatus(req: Request, res: Response) {
  try {
    const { shareId } = req.params;

    if (!shareId) {
      return res.status(400).json({
        success: false,
        error: 'Missing shareId parameter'
      });
    }

    const socialShare = await mysteryBoxModel.findSocialShareById(shareId);
    if (!socialShare) {
      return res.status(404).json({
        success: false,
        error: 'Social share not found'
      });
    }

    res.status(200).json({
      success: true,
      socialShare
    });

  } catch (error: any) {
    console.error('Error getting social share status:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get social share status',
      message: error.message
    });
  }
}

/**
 * Get user's social shares
 */
export async function getUserSocialShares(req: Request, res: Response) {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing userId parameter'
      });
    }

    const socialShares = await mysteryBoxModel.getUserSocialShares(userId);

    res.status(200).json({
      success: true,
      socialShares
    });

  } catch (error: any) {
    console.error('Error getting user social shares:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get user social shares',
      message: error.message
    });
  }
}

/**
 * Verify social share (internal function, could be triggered by webhook or cron job)
 */
async function verifySocialShare(shareId: string): Promise<void> {
  try {
    const socialShare = await mysteryBoxModel.findSocialShareById(shareId);
    if (!socialShare || socialShare.verification_status !== 'pending') {
      return;
    }

    // In a real implementation, you would:
    // 1. Check if the post exists at the given URL
    // 2. Verify it contains required hashtags/mentions
    // 3. Ensure it's posted by the correct user
    
    // For demo purposes, we'll simulate verification
    const isValid = await simulateTwitterVerification(socialShare.post_url);

    if (isValid) {
      // Create reward mystery box
      const mysteryBoxReward = generateMysteryBoxReward(
        socialShare.user_id,
        Date.now(),
        getMysteryBoxConfig('social_share')
      );

      const rewardBox = await mysteryBoxModel.createMysteryBox({
        user_id: socialShare.user_id,
        box_type: 'social_share',
        amount: mysteryBoxReward.amount,
        currency: 'SEND',
        unlock_condition: 'social_share',
        rarity_tier: mysteryBoxReward.rarityTier
      });

      // Automatically unlock the reward box
      await mysteryBoxModel.unlockMysteryBox(rewardBox.id);

      // Update social share as verified
      await mysteryBoxModel.updateSocialShareVerification(
        shareId,
        'verified',
        rewardBox.id
      );

      // Send notification
      await notificationModel.createNotificationByType(
        socialShare.user_id,
        'social_share_bonus',
        'Social Share Bonus!',
        `Your social share was verified! You received ${mysteryBoxReward.amount} SEND tokens as a bonus.`,
        {
          socialShareId: shareId,
          mysteryBoxId: rewardBox.id,
          amount: mysteryBoxReward.amount,
          rarityTier: mysteryBoxReward.rarityTier
        },
        {
          priority: 'high',
          actionUrl: '/mystery-boxes'
        }
      );

    } else {
      // Mark as failed
      await mysteryBoxModel.updateSocialShareVerification(shareId, 'failed');
    }

  } catch (error) {
    console.error('Error verifying social share:', error);
    // Mark as failed on error
    await mysteryBoxModel.updateSocialShareVerification(shareId, 'failed');
  }
}

/**
 * Simulate Twitter verification (replace with real Twitter API integration)
 */
async function simulateTwitterVerification(postUrl: string): Promise<boolean> {
  // In a real implementation, you would:
  // 1. Extract tweet ID from URL
  // 2. Use Twitter API to fetch tweet data
  // 3. Verify tweet content, author, etc.
  
  // For demo purposes, we'll do basic URL validation
  const twitterUrlRegex = /^https?:\/\/(www\.)?(twitter\.com|x\.com)\/\w+\/status\/\d+/;
  return twitterUrlRegex.test(postUrl);
}

/**
 * Manual verification endpoint (admin only)
 */
export async function manualVerification(req: Request, res: Response) {
  try {
    const { shareId } = req.params;
    const { approved } = req.body;

    if (!shareId || typeof approved !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: shareId, approved (boolean)'
      });
    }

    if (approved) {
      await verifySocialShare(shareId);
    } else {
      await mysteryBoxModel.updateSocialShareVerification(shareId, 'failed');
    }

    res.status(200).json({
      success: true,
      message: `Social share ${approved ? 'approved' : 'rejected'} successfully`
    });

  } catch (error: any) {
    console.error('Error in manual verification:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process manual verification',
      message: error.message
    });
  }
}

/**
 * Get pending verifications (admin endpoint)
 */
export async function getPendingVerifications(req: Request, res: Response) {
  try {
    const pendingShares = await mysteryBoxModel.findPendingVerifications();

    res.status(200).json({
      success: true,
      pendingShares
    });

  } catch (error: any) {
    console.error('Error getting pending verifications:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get pending verifications',
      message: error.message
    });
  }
} 