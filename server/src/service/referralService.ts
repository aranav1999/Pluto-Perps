import supabase from '../db/supabase';
import { ReferralModel, ReferralLink, Referral, ReferralStats } from '../db/models/referral';
import { MysteryBoxModel } from '../db/models/mysteryBox';
import { NotificationModel } from '../db/models/notification';
import { generateReferralCodeFromPublicKey, generateDeviceFingerprint } from '../utils/referralCodeGenerator';
import { generateMysteryBoxReward, getMysteryBoxConfig } from '../utils/mysteryBoxRandomizer';
import { getCurrentTier, getNextTier, getReferralsToNextTier, calculateRewardAmount } from '../utils/rewardCalculator';

export class ReferralService {
  private referralModel: ReferralModel;
  private mysteryBoxModel: MysteryBoxModel;
  private notificationModel: NotificationModel;

  constructor() {
    this.referralModel = new ReferralModel(supabase);
    this.mysteryBoxModel = new MysteryBoxModel(supabase);
    this.notificationModel = new NotificationModel(supabase);
  }

  /**
   * Generate a referral link for a user
   */
  async generateReferralLink(userId: string, publicKey: string, userAgent?: string, ipAddress?: string): Promise<string> {
    // Generate referral code from public key
    const referralCode = generateReferralCodeFromPublicKey(publicKey);
    const deviceFingerprint = generateDeviceFingerprint(userAgent, ipAddress);

    // Check if user already has an active referral link
    const existingLink = await this.referralModel.findReferralLinkByUser(userId);
    if (existingLink) {
      return `${process.env.FRONTEND_URL || 'https://pluto-wallet.com'}/invite/${existingLink.referral_code}`;
    }

    // Create new referral link
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30); // 30 days from now

    await this.referralModel.createReferralLink({
      referrer_id: userId,
      referral_code: referralCode,
      public_key_hash: referralCode,
      expires_at: expiresAt.toISOString(),
      is_active: true,
      device_fingerprint: deviceFingerprint
    });

    return `${process.env.FRONTEND_URL || 'https://pluto-wallet.com'}/invite/${referralCode}`;
  }

  /**
   * Validate a referral code and get referrer info
   */
  async validateReferralCode(code: string): Promise<{
    valid: boolean;
    expired: boolean;
    referrerId?: string;
    message?: string;
  }> {
    const validation = await this.referralModel.validateReferralCode(code);
    
    if (!validation.valid) {
      return {
        valid: false,
        expired: validation.expired,
        message: validation.expired ? 'Referral link has expired' : 'Invalid referral code'
      };
    }

    return {
      valid: true,
      expired: false,
      referrerId: validation.link?.referrer_id,
      message: 'Valid referral code'
    };
  }

  /**
   * Process a referral signup
   */
  async processReferralSignup(
    referredUserId: string, 
    referralCode: string,
    userAgent?: string,
    ipAddress?: string
  ): Promise<{ success: boolean; referral?: Referral; message?: string }> {
    // Validate referral code
    const validation = await this.validateReferralCode(referralCode);
    if (!validation.valid || !validation.referrerId) {
      return { success: false, message: validation.message };
    }

    // Check for self-referral
    const deviceFingerprint = generateDeviceFingerprint(userAgent, ipAddress);
    const isSelfReferral = await this.referralModel.checkSelfReferral(validation.referrerId, deviceFingerprint);
    if (isSelfReferral) {
      return { success: false, message: 'Self-referrals are not allowed' };
    }

    // Check if user is already referred
    const existingReferral = await this.referralModel.findReferralByUser(referredUserId);
    if (existingReferral) {
      return { success: false, message: 'User already has a referrer' };
    }

    try {
      // Create referral record
      const referral = await this.referralModel.createReferral({
        referrer_id: validation.referrerId,
        referred_user_id: referredUserId,
        referral_code: referralCode.toUpperCase(),
        device_fingerprint: deviceFingerprint,
        status: 'pending'
      });

      // Increment click count
      await this.referralModel.incrementLinkClicks(referralCode);

      // Create welcome mystery box
      const mysteryBoxReward = generateMysteryBoxReward(
        referredUserId, 
        Date.now(), 
        getMysteryBoxConfig('first_swap')
      );

      await this.mysteryBoxModel.createMysteryBox({
        user_id: referredUserId,
        referral_id: referral.id,
        box_type: 'first_swap',
        amount: mysteryBoxReward.amount,
        currency: 'SEND',
        unlock_condition: 'first_swap',
        rarity_tier: mysteryBoxReward.rarityTier
      });

      // Send notification to referrer
      await this.notificationModel.createNotificationByType(
        validation.referrerId,
        'referral_signup',
        'Friend Signed Up!',
        `A friend signed up using your referral link. They'll unlock rewards after their first swap.`,
        {
          referralId: referral.id,
          referredUserId: referredUserId
        },
        {
          priority: 'normal',
          actionUrl: '/referrals/dashboard'
        }
      );

      // Automatically refresh referrer's stats to reflect new referral
      try {
        const referrals = await this.referralModel.findReferralsByReferrer(validation.referrerId);
        const totalReferrals = referrals.length;
        const activeReferrals = referrals.filter(r => r.status === 'active').length;
        const completedReferrals = referrals.filter(r => r.status === 'completed').length;
        const totalRewardsEarned = referrals.reduce((sum, r) => sum + (r.referrer_reward_amount || 0), 0);

        // Get tier info
        const tiers = await this.getReferralTiers();
        const currentTier = getCurrentTier(totalReferrals, tiers);
        const nextTier = getNextTier(totalReferrals, tiers);
        const referralsToNext = getReferralsToNextTier(totalReferrals, tiers);

        await this.referralModel.updateReferralStats({
          user_id: validation.referrerId,
          total_referrals: totalReferrals,
          active_referrals: activeReferrals,
          completed_referrals: completedReferrals,
          total_rewards_earned: totalRewardsEarned,
          current_tier: currentTier?.tier_name,
          next_tier: nextTier?.tier_name,
          referrals_to_next_tier: referralsToNext
        });

        console.log(`Updated referrer stats automatically for user ${validation.referrerId}`);
      } catch (error) {
        console.error('Error updating referrer stats:', error);
        // Don't fail the signup if stats update fails
      }

      return { success: true, referral };

    } catch (error) {
      console.error('Error processing referral signup:', error);
      return { success: false, message: 'Failed to process referral' };
    }
  }

  /**
   * Process first swap and unlock mystery box
   */
  async processFirstSwap(
    userId: string, 
    swapVolume: number, 
    transactionHash: string
  ): Promise<{ success: boolean; mysteryBox?: any; reward?: number; message?: string }> {
    try {
      // Check if user was referred
      const referral = await this.referralModel.findReferralByUser(userId);
      if (!referral) {
        return { success: false, message: 'User was not referred' };
      }

      // Check if already processed
      if (referral.first_swap_date && referral.referrer_reward_amount !== null) {
        return { success: false, message: 'First swap and reward already processed' };
      }

      let referrerReward = 0;
      let mysteryBox = null;

      // Calculate referrer reward BEFORE updating swap info (to avoid race conditions)
      if (!referral.referrer_reward_amount) {
        console.log(`[processFirstSwap] Starting referrer reward calculation...`);
        referrerReward = await this.calculateReferrerReward(referral.referrer_id, swapVolume);
        console.log(`[processFirstSwap] Referrer reward calculated: ${referrerReward}`);
        
        if (referrerReward > 0) {
          console.log(`[processFirstSwap] Saving reward ${referrerReward} for referral ${referral.id}`);
          await this.referralModel.updateReferralReward(referral.id, referrerReward);
          console.log(`[processFirstSwap] Reward saved successfully`);

          // Send notification to referrer
          await this.notificationModel.createNotificationByType(
            referral.referrer_id,
            'referral_reward',
            'Referral Reward Earned!',
            `You earned ${referrerReward} SEND from your friend's first swap!`,
            {
              referralId: referral.id,
              amount: referrerReward,
              swapVolume: swapVolume
            },
            {
              priority: 'high',
              actionUrl: '/referrals/rewards'
            }
          );
          console.log(`[processFirstSwap] Notification sent to referrer`);

          // Automatically refresh referrer's stats to reflect swap completion
          try {
            const referrals = await this.referralModel.findReferralsByReferrer(referral.referrer_id);
            const totalReferrals = referrals.length;
            const activeReferrals = referrals.filter(r => r.status === 'active').length;
            const completedReferrals = referrals.filter(r => r.status === 'completed').length;
            const totalRewardsEarned = referrals.reduce((sum, r) => sum + (r.referrer_reward_amount || 0), 0);

            // Get tier info
            const tiers = await this.getReferralTiers();
            const currentTier = getCurrentTier(totalReferrals, tiers);
            const nextTier = getNextTier(totalReferrals, tiers);
            const referralsToNext = getReferralsToNextTier(totalReferrals, tiers);

            await this.referralModel.updateReferralStats({
              user_id: referral.referrer_id,
              total_referrals: totalReferrals,
              active_referrals: activeReferrals,
              completed_referrals: completedReferrals,
              total_rewards_earned: totalRewardsEarned,
              current_tier: currentTier?.tier_name,
              next_tier: nextTier?.tier_name,
              referrals_to_next_tier: referralsToNext
            });

            console.log(`Updated referrer stats automatically after first swap for user ${referral.referrer_id}`);
          } catch (error) {
            console.error('Error updating referrer stats after first swap:', error);
            // Don't fail the process if stats update fails
          }
        } else {
          console.log(`[processFirstSwap] No reward calculated (${referrerReward}), skipping reward save`);
        }
      } else {
        console.log(`[processFirstSwap] Reward already calculated: ${referral.referrer_reward_amount}`);
        referrerReward = referral.referrer_reward_amount;
      }

      // Update referral with swap info (only if not already done)
      if (!referral.first_swap_date) {
        await this.referralModel.updateReferralSwap(referral.id, swapVolume);
      }

      // Unlock mystery box (only if not already processed)
      if (!referral.first_swap_date) {
        const userBoxes = await this.mysteryBoxModel.findUserMysteryBoxes(userId, false);
        mysteryBox = userBoxes.find(box => box.box_type === 'first_swap' && !box.unlocked_at);
        
        if (mysteryBox) {
          await this.mysteryBoxModel.unlockMysteryBox(mysteryBox.id);

          // Send notification to user
          await this.notificationModel.createNotificationByType(
            userId,
            'mystery_box_unlocked',
            'Mystery Box Unlocked!',
            `Your mystery box has been unlocked! You received ${mysteryBox.amount} SEND tokens.`,
            {
              mysteryBoxId: mysteryBox.id,
              amount: mysteryBox.amount,
              rarityTier: mysteryBox.rarity_tier
            },
            {
              priority: 'high',
              actionUrl: '/mystery-boxes'
            }
          );
        }
      }

      return { 
        success: true, 
        mysteryBox: mysteryBox ? {
          ...mysteryBox,
          unlocked_at: new Date().toISOString()
        } : null,
        reward: referrerReward
      };

    } catch (error) {
      console.error('Error processing first swap:', error);
      return { success: false, message: 'Failed to process first swap' };
    }
  }

  /**
   * Get user referral statistics
   */
  async getUserReferralStats(userId: string): Promise<any> {
    try {
      // Get cached stats or calculate fresh
      let stats = await this.referralModel.getReferralStats(userId);
      
      if (!stats) {
        // Calculate fresh stats
        const referrals = await this.referralModel.findReferralsByReferrer(userId);
        const totalReferrals = referrals.length;
        const activeReferrals = referrals.filter(r => r.status === 'active').length;
        const completedReferrals = referrals.filter(r => r.status === 'completed').length;
        const totalRewardsEarned = referrals.reduce((sum, r) => sum + (r.referrer_reward_amount || 0), 0);

        // Get tier info
        const tiers = await this.getReferralTiers();
        const currentTier = getCurrentTier(totalReferrals, tiers);
        const nextTier = getNextTier(totalReferrals, tiers);
        const referralsToNext = getReferralsToNextTier(totalReferrals, tiers);

        stats = await this.referralModel.updateReferralStats({
          user_id: userId,
          total_referrals: totalReferrals,
          active_referrals: activeReferrals,
          completed_referrals: completedReferrals,
          total_rewards_earned: totalRewardsEarned,
          current_tier: currentTier?.tier_name,
          next_tier: nextTier?.tier_name,
          referrals_to_next_tier: referralsToNext
        });
      }

      // Get referral link
      const referralLink = await this.referralModel.findReferralLinkByUser(userId);

      // Get tier information for progress calculation
      const tiers = await this.getReferralTiers();
      const nextTier = getNextTier(stats.total_referrals, tiers);

      return {
        ...stats,
        next_tier_min_referrals: nextTier?.min_referrals,
        referralLink: referralLink ? `${process.env.FRONTEND_URL || 'https://pluto-wallet.com'}/invite/${referralLink.referral_code}` : null,
        referralCode: referralLink?.referral_code
      };

    } catch (error) {
      console.error('Error getting user referral stats:', error);
      throw error;
    }
  }

  /**
   * Get user's referral history
   */
  async getUserReferralHistory(userId: string): Promise<Referral[]> {
    return this.referralModel.findReferralsByReferrer(userId);
  }

  /**
   * Calculate referrer reward based on current tier
   */
  private async calculateReferrerReward(referrerId: string, swapVolume: number): Promise<number> {
    console.log(`[calculateReferrerReward] Starting calculation for referrer: ${referrerId}, swapVolume: ${swapVolume}`);
    
    const stats = await this.referralModel.getReferralStats(referrerId);
    console.log(`[calculateReferrerReward] Referrer stats:`, stats);
    
    const tiers = await this.getReferralTiers();
    console.log(`[calculateReferrerReward] Available tiers:`, tiers.map(t => `${t.tier_name}:${t.min_referrals}-${t.max_referrals}:${t.reward_percentage}%`));
    
    const referralCount = stats?.total_referrals || 0;
    console.log(`[calculateReferrerReward] Using referral count: ${referralCount}`);
    
    const currentTier = getCurrentTier(referralCount, tiers);
    console.log(`[calculateReferrerReward] Current tier:`, currentTier);
    
    if (!currentTier) {
      console.log(`[calculateReferrerReward] No tier found, returning 0`);
      return 0;
    }

    const reward = calculateRewardAmount(swapVolume, currentTier.reward_percentage);
    console.log(`[calculateReferrerReward] Calculated reward: ${reward}`);
    
    return reward;
  }

  /**
   * Get referral tiers from database
   */
  private async getReferralTiers() {
    const { data, error } = await supabase
      .from('referral_tiers')
      .select('*')
      .eq('is_active', true)
      .order('min_referrals', { ascending: true });

    if (error) throw error;
    return data;
  }

  /**
   * Increment link clicks for a referral code
   */
  async incrementLinkClicks(code: string): Promise<void> {
    await this.referralModel.incrementLinkClicks(code);
  }

  /**
   * Store referral click with device fingerprint for automatic matching
   */
  async storeReferralClick(code: string, deviceFingerprint: string, ip: string, userAgent: string): Promise<void> {
    // Store in a temporary table/cache for matching during signup
    // This can be implemented using a simple table or Redis cache
    try {
      const { error } = await supabase
        .from('referral_clicks')
        .insert({
          referral_code: code,
          device_fingerprint: deviceFingerprint,
          ip_address: ip,
          user_agent: userAgent,
          clicked_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() // 24 hour expiry
        });

      if (error) {
        console.error('Error storing referral click:', error);
      }
    } catch (error) {
      console.error('Error storing referral click:', error);
    }
  }

  /**
   * Check for pending referral based on device fingerprint
   */
  async checkPendingReferral(userAgent: string, ip: string): Promise<string | null> {
    try {
      // Use same device fingerprinting logic as tracking
      const deviceOS = (userAgent.includes('iPhone') || userAgent.includes('iPad') || 
                       userAgent.includes('Darwin') || userAgent.includes('CFNetwork')) ? 'ios' : 
                      userAgent.includes('Android') ? 'android' : 'other';
      const deviceFingerprint = Buffer.from(`${ip}-${deviceOS}`).toString('base64').substring(0, 32);
      
      const { data, error } = await supabase
        .from('referral_clicks')
        .select('referral_code')
        .eq('device_fingerprint', deviceFingerprint)
        .gt('expires_at', new Date().toISOString())
        .order('clicked_at', { ascending: false })
        .limit(1);

      if (error || !data || data.length === 0) {
        return null;
      }

      // Return the most recent referral code for this device
      return data[0].referral_code;
    } catch (error) {
      console.error('Error checking pending referral:', error);
      return null;
    }
  }

  /**
   * Clean up expired referral clicks
   */
  async cleanupExpiredClicks(): Promise<void> {
    try {
      await supabase
        .from('referral_clicks')
        .delete()
        .lt('expires_at', new Date().toISOString());
    } catch (error) {
      console.error('Error cleaning up expired clicks:', error);
    }
  }

  /**
   * Clean up expired referral links
   */
  async cleanupExpiredLinks(): Promise<void> {
    await this.referralModel.deactivateExpiredLinks();
  }
} 