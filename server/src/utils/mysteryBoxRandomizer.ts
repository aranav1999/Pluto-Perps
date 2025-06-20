import crypto from 'crypto';

export interface MysteryBoxConfig {
  small: {
    weight: number;
    minAmount: number;
    maxAmount: number;
  };
  medium: {
    weight: number;
    minAmount: number;
    maxAmount: number;
  };
  large: {
    weight: number;
    minAmount: number;
    maxAmount: number;
  };
}

// Default configuration: 95% small, 4% medium, 1% large
export const DEFAULT_MYSTERY_BOX_CONFIG: MysteryBoxConfig = {
  small: {
    weight: 95,
    minAmount: 1,
    maxAmount: 10
  },
  medium: {
    weight: 4,
    minAmount: 11,
    maxAmount: 50
  },
  large: {
    weight: 1,
    minAmount: 51,
    maxAmount: 200
  }
};

// Social share bonus config (smaller amounts)
export const SOCIAL_SHARE_MYSTERY_BOX_CONFIG: MysteryBoxConfig = {
  small: {
    weight: 90,
    minAmount: 0.5,
    maxAmount: 5
  },
  medium: {
    weight: 8,
    minAmount: 5.1,
    maxAmount: 25
  },
  large: {
    weight: 2,
    minAmount: 25.1,
    maxAmount: 100
  }
};

/**
 * Generate a random mystery box reward
 * @param userId - User ID for deterministic randomness
 * @param timestamp - Timestamp for additional entropy
 * @param config - Mystery box configuration
 * @returns Object containing rarity tier and amount
 */
export function generateMysteryBoxReward(
  userId: string,
  timestamp: number,
  config: MysteryBoxConfig = DEFAULT_MYSTERY_BOX_CONFIG
): { rarityTier: 'small' | 'medium' | 'large'; amount: number } {
  // Generate deterministic but unpredictable seed
  const seed = crypto.createHash('sha256')
    .update(`${userId}_${timestamp}_${Date.now()}`)
    .digest('hex');
  
  // Convert hex to number for randomness
  const randomValue = parseInt(seed.substring(0, 8), 16) / 0xffffffff;
  
  // Determine rarity tier based on weights
  const totalWeight = config.small.weight + config.medium.weight + config.large.weight;
  const normalizedRandom = randomValue * totalWeight;
  
  let rarityTier: 'small' | 'medium' | 'large';
  let tierConfig;
  
  if (normalizedRandom < config.small.weight) {
    rarityTier = 'small';
    tierConfig = config.small;
  } else if (normalizedRandom < config.small.weight + config.medium.weight) {
    rarityTier = 'medium';
    tierConfig = config.medium;
  } else {
    rarityTier = 'large';
    tierConfig = config.large;
  }
  
  // Generate amount within tier range
  const amountSeed = crypto.createHash('sha256')
    .update(`${seed}_amount`)
    .digest('hex');
  const amountRandom = parseInt(amountSeed.substring(0, 8), 16) / 0xffffffff;
  
  const amount = Number((tierConfig.minAmount + 
    (amountRandom * (tierConfig.maxAmount - tierConfig.minAmount))).toFixed(8));
  
  return { rarityTier, amount };
}

/**
 * Get mystery box configuration by type
 * @param boxType - Type of mystery box
 * @returns Appropriate configuration
 */
export function getMysteryBoxConfig(boxType: 'first_swap' | 'social_share'): MysteryBoxConfig {
  switch (boxType) {
    case 'first_swap':
      return DEFAULT_MYSTERY_BOX_CONFIG;
    case 'social_share':
      return SOCIAL_SHARE_MYSTERY_BOX_CONFIG;
    default:
      return DEFAULT_MYSTERY_BOX_CONFIG;
  }
} 