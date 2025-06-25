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
 * Handle referral web redirect (for TestFlight compatibility)
 * This endpoint is called when someone clicks https://plutomobile.app/invite/CODE
 */
export async function handleReferralWebRedirect(req: Request, res: Response) {
  try {
    const { code } = req.params;

    if (!code) {
      return res.status(400).send('Missing referral code');
    }

    // Validate the referral code exists and is active
    const validation = await referralService.validateReferralCode(code);
    
    if (!validation.valid) {
      return res.status(404).send(validation.expired ? 'Referral code has expired' : 'Invalid referral code');
    }

    // Create device fingerprint using IP address primarily (more stable across web/app)
    const userAgent = req.get('User-Agent') || 'unknown';
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const deviceOS = (userAgent.includes('iPhone') || userAgent.includes('iPad') || 
                     userAgent.includes('Darwin') || userAgent.includes('CFNetwork')) ? 'ios' : 
                    userAgent.includes('Android') ? 'android' : 'other';
    const deviceFingerprint = Buffer.from(`${ip}-${deviceOS}`).toString('base64').substring(0, 32);

    // Store the referral click with device fingerprint for automatic matching
    await referralService.storeReferralClick(code, deviceFingerprint, ip, userAgent);

    // Increment click count
    await referralService.incrementLinkClicks(code);

    // TestFlight and App Store URLs
    const testFlightURL = 'https://testflight.apple.com/join/bV7NOYOG'; // Replace with your actual TestFlight ID
    const appStoreURL = 'https://apps.apple.com/app/pluto-wallet/id123456789'; // Replace when app is live
    
    // Create a landing page that shows instructions and redirects
    const htmlResponse = `
    <!DOCTYPE html>
    <html>
    <head>
        <title>Join Pluto Wallet - You're invited!</title>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; 
                   padding: 20px; text-align: center; background: #0C101A; color: white; margin: 0; }
            .container { max-width: 400px; margin: 20px auto; }
            .logo { width: 80px; height: 80px; margin: 20px auto; background: linear-gradient(135deg, #6366f1, #8b5cf6); 
                   border-radius: 20px; display: flex; align-items: center; justify-content: center; font-size: 24px; }
            h1 { margin: 20px 0; color: #ffffff; }
            .subtitle { color: #9ca3af; margin-bottom: 30px; }
            .button { display: inline-block; padding: 15px 30px; background: linear-gradient(135deg, #6366f1, #8b5cf6); 
                     color: white; text-decoration: none; border-radius: 10px; margin: 10px; font-weight: bold; 
                     transition: transform 0.2s; }
            .button:hover { transform: translateY(-2px); }
            .success { background: #10b981; padding: 15px; border-radius: 8px; margin: 20px 0; }
            .steps { text-align: left; margin: 20px 0; background: #111827; padding: 20px; border-radius: 10px; }
            .steps ol { padding-left: 20px; }
            .steps li { margin: 10px 0; color: #e5e7eb; }
            .footer { margin-top: 40px; color: #6b7280; font-size: 14px; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="logo">🚀</div>
            <h1>You're invited to Pluto Wallet!</h1>
            <p class="subtitle">The fastest Solana wallet with automatic rewards</p>
            
            <div class="success">
                <strong>✅ Your referral bonus is ready!</strong><br>
                We'll automatically apply it when you sign up.
            </div>
            
            <div class="steps">
                <h3>📱 Simple steps:</h3>
                <ol>
                    <li><strong>Download the app</strong> from TestFlight (button below)</li>
                    <li><strong>Create your account</strong> - your bonus will be applied automatically!</li>
                    <li><strong>Start trading</strong> to unlock your rewards</li>
                </ol>
            </div>
            
            <a href="${testFlightURL}" class="button">📲 Download from TestFlight</a>
            <br><br>
            <small style="color: #9ca3af;">Don't have TestFlight? <a href="${appStoreURL}" style="color: #6366f1;">Get from App Store</a> (when available)</small>
            
            <div class="footer">
                <p>Pluto Wallet - Automatic rewards, no codes needed!</p>
            </div>
            
            <script>
                // Auto redirect on mobile
                if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) {
                    setTimeout(() => {
                        window.location.href = '${testFlightURL}';
                    }, 2000);
                }
            </script>
        </div>
    </body>
    </html>`;

    res.status(200).send(htmlResponse);

  } catch (error: any) {
    console.error('Error handling referral web redirect:', error);
    res.status(500).send('Something went wrong');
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

/**
 * Check for pending referral for automatic processing
 */
export async function checkPendingReferral(req: Request, res: Response) {
  try {
    const { userId } = req.body;
    const userAgent = req.get('User-Agent') || 'unknown';
    const ip = req.ip || req.connection.remoteAddress || 'unknown';

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing userId'
      });
    }

    // Check if this device has a pending referral
    const pendingReferralCode = await referralService.checkPendingReferral(userAgent, ip);
    
    if (pendingReferralCode) {
      console.log(`Found pending referral for user ${userId}: ${pendingReferralCode}`);
      
      // Process the referral automatically
      const referralResult = await referralService.processReferralSignup(userId, pendingReferralCode);
      
      return res.status(200).json({
        success: true,
        found: true,
        referralCode: pendingReferralCode,
        processed: referralResult.success,
        message: referralResult.message
      });
    } else {
      return res.status(200).json({
        success: true,
        found: false,
        message: 'No pending referral found for this device'
      });
    }

  } catch (error: any) {
    console.error('Error checking pending referral:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to check pending referral'
    });
  }
}

/**
 * Track referral click from web (for Next.js app) - NO REDIRECT
 */
export async function trackReferralClick(req: Request, res: Response) {
  try {
    const { code, userAgent, ipAddress } = req.body;

    if (!code) {
      return res.status(400).json({
        success: false,
        error: 'Missing referral code'
      });
    }

    // Validate the referral code exists and is active
    const validation = await referralService.validateReferralCode(code);
    
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: validation.expired ? 'Referral code has expired' : 'Invalid referral code'
      });
    }

    // Create device fingerprint using IP address primarily (more stable across web/app)
    // Enhanced OS detection for both web and native app user agents
    const deviceOS = (userAgent.includes('iPhone') || userAgent.includes('iPad') || 
                     userAgent.includes('Darwin') || userAgent.includes('CFNetwork')) ? 'ios' : 
                    userAgent.includes('Android') ? 'android' : 'other';
    const deviceFingerprint = Buffer.from(`${ipAddress}-${deviceOS}`).toString('base64').substring(0, 32);

    // Store the referral click with device fingerprint for automatic matching
    await referralService.storeReferralClick(code, deviceFingerprint, ipAddress, userAgent);

    // Increment click count
    await referralService.incrementLinkClicks(code);

    return res.status(200).json({
      success: true,
      message: 'Referral click tracked successfully',
      deviceFingerprint: deviceFingerprint // Optional: for debugging
    });

  } catch (error: any) {
    console.error('Error tracking referral click:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to track referral click',
      message: error.message
    });
  }
} 