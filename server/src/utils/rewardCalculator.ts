export interface ReferralTier {
  id: string;
  tier_name: string;
  min_referrals: number;
  max_referrals: number | null;
  reward_percentage: number;
  is_active: boolean;
}

/**
 * Calculate reward amount based on swap volume and tier
 * @param swapVolume - The swap volume in USD
 * @param tierPercentage - The reward percentage for current tier
 * @returns Calculated reward amount in USD
 */
export function calculateRewardAmount(swapVolume: number, tierPercentage: number): number {
  const rewardAmount = (swapVolume * tierPercentage) / 100;
  return Number(rewardAmount.toFixed(8));
}

/**
 * Determine user's current tier based on referral count
 * @param referralCount - Number of referrals user has
 * @param tiers - Available tiers
 * @returns Current tier or null if no tier found
 */
export function getCurrentTier(referralCount: number, tiers: ReferralTier[]): ReferralTier | null {
  // Sort tiers by min_referrals in descending order
  const sortedTiers = tiers
    .filter(tier => tier.is_active)
    .sort((a, b) => b.min_referrals - a.min_referrals);

  // Find the highest tier the user qualifies for
  for (const tier of sortedTiers) {
    if (referralCount >= tier.min_referrals) {
      if (tier.max_referrals === null || referralCount <= tier.max_referrals) {
        return tier;
      }
    }
  }

  return null;
}

/**
 * Get next tier for user
 * @param referralCount - Current number of referrals
 * @param tiers - Available tiers
 * @returns Next tier or null if already at highest tier
 */
export function getNextTier(referralCount: number, tiers: ReferralTier[]): ReferralTier | null {
  const activeTiers = tiers
    .filter(tier => tier.is_active)
    .sort((a, b) => a.min_referrals - b.min_referrals);

  for (const tier of activeTiers) {
    if (referralCount < tier.min_referrals) {
      return tier;
    }
  }

  return null;
}

/**
 * Calculate how many more referrals needed for next tier
 * @param referralCount - Current number of referrals
 * @param tiers - Available tiers
 * @returns Number of referrals needed for next tier
 */
export function getReferralsToNextTier(referralCount: number, tiers: ReferralTier[]): number {
  const nextTier = getNextTier(referralCount, tiers);
  if (!nextTier) {
    return 0; // Already at highest tier
  }
  
  return Math.max(0, nextTier.min_referrals - referralCount);
}

/**
 * Calculate total potential rewards for a user across all tiers
 * @param totalSwapVolume - Total volume from all referrals
 * @param referralsByTier - Breakdown of referrals by tier
 * @param tiers - Available tiers
 * @returns Total reward amount
 */
export function calculateTotalRewards(
  totalSwapVolume: number,
  referralsByTier: { [tierName: string]: number },
  tiers: ReferralTier[]
): number {
  let totalRewards = 0;

  // Calculate rewards for each tier
  for (const tier of tiers) {
    const referralsInTier = referralsByTier[tier.tier_name] || 0;
    if (referralsInTier > 0) {
      const tierReward = calculateRewardAmount(totalSwapVolume, tier.reward_percentage);
      totalRewards += tierReward * referralsInTier;
    }
  }

  return Number(totalRewards.toFixed(8));
}

/**
 * Get tier progression information for UI
 * @param referralCount - Current number of referrals
 * @param tiers - Available tiers
 * @returns Tier progression info
 */
export function getTierProgression(referralCount: number, tiers: ReferralTier[]) {
  const currentTier = getCurrentTier(referralCount, tiers);
  const nextTier = getNextTier(referralCount, tiers);
  const referralsToNext = getReferralsToNextTier(referralCount, tiers);

  return {
    currentTier: currentTier?.tier_name || 'None',
    currentTierPercentage: currentTier?.reward_percentage || 0,
    nextTier: nextTier?.tier_name || null,
    nextTierPercentage: nextTier?.reward_percentage || null,
    referralsToNextTier: referralsToNext,
    progressPercentage: currentTier && nextTier 
      ? Math.min(100, ((referralCount - currentTier.min_referrals) / (nextTier.min_referrals - currentTier.min_referrals)) * 100)
      : 100
  };
} 