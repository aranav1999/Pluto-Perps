import { SERVER_URL } from "@env";

interface ReferralStats {
  totalEarned: number;
  weeklyEarnings: number;
  monthlyEarnings: number;
  bonuses: number;
  currentTier: string;
  nextTier: string;
  tierProgress: number;
  maxTierProgress: number;
  nextTierRequirement: string;
  referralLink: string;
  referralCode: string;
}

interface RecentEarning {
  id: string;
  name: string;
  timeAgo: string;
  amount: number;
}

interface ReferralApiResponse {
  success: boolean;
  stats?: {
    total_rewards_earned: number;
    current_tier: string;
    next_tier: string;
    referrals_to_next_tier: number;
    total_referrals: number;
    next_tier_min_referrals?: number;
    referralLink: string;
    referralCode: string;
  };
  history?: Array<{
    id: string;
    referred_user_id: string;
    signup_date: string;
    referrer_reward_amount: number;
  }>;
  error?: string;
}

class ReferralService {
  private baseUrl = `${SERVER_URL || 'http://localhost:8080'}/api`;

  // Test method to check API connectivity
  async testApiConnection(): Promise<boolean> {
    try {
      console.log('Testing API connection to:', this.baseUrl);
      const response = await fetch(`${this.baseUrl}/referrals/test`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      console.log('API test response status:', response.status);
      return response.status < 500; // Any status except server error means API is reachable
    } catch (error) {
      console.error('API connection test failed:', error);
      return false;
    }
  }

  /**
   * Get user referral statistics
   */
  async getUserReferralStats(userId: string): Promise<ReferralStats> {
    try {
      console.log('ReferralService: Fetching stats for userId:', userId);
      const response = await fetch(`${this.baseUrl}/referrals/stats/${userId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          // Add authentication headers here
        },
      });

      console.log('ReferralService: Stats API response status:', response.status);
      const data: ReferralApiResponse = await response.json();
      console.log('ReferralService: Stats API response data:', data);

      if (!data.success || !data.stats) {
        throw new Error(data.error || 'Failed to fetch referral stats');
      }

      // Transform API response to frontend format
      const currentReferrals = data.stats.total_referrals || 0;
      const referralsToNextTier = data.stats.referrals_to_next_tier || 0;
      // maxTierProgress should be the next tier's minimum requirement, not current + needed
      const maxProgressForNextTier = data.stats.next_tier_min_referrals || (currentReferrals + referralsToNextTier);

      const transformedStats = {
        totalEarned: data.stats.total_rewards_earned || 0,
        weeklyEarnings: 0, // TODO: Calculate from earnings history
        monthlyEarnings: 0, // TODO: Calculate from earnings history  
        bonuses: 0, // TODO: Calculate from mystery boxes
        currentTier: data.stats.current_tier || 'Bronze',
        nextTier: data.stats.next_tier || 'Silver',
        tierProgress: currentReferrals,
        maxTierProgress: maxProgressForNextTier, // Fixed: Use next tier's total requirement
        nextTierRequirement: this.getNextTierRequirement(data.stats.next_tier, data.stats.referrals_to_next_tier),
        referralLink: data.stats.referralLink || '',
        referralCode: data.stats.referralCode || ''
      };

      console.log('ReferralService: Transformed stats:', transformedStats);
      return transformedStats;

    } catch (error) {
      console.error('ReferralService: Error fetching referral stats:', error);
      throw error; // Don't fall back to mock data, let the caller handle the error
    }
  }

  /**
   * Get user referral history with recent earnings
   */
  async getUserReferralHistory(userId: string): Promise<RecentEarning[]> {
    try {
      console.log('ReferralService: Fetching history for userId:', userId);
      const response = await fetch(`${this.baseUrl}/referrals/history/${userId}?limit=10`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          // Add authentication headers here
        },
      });

      console.log('ReferralService: History API response status:', response.status);
      const data: ReferralApiResponse = await response.json();
      console.log('ReferralService: History API response data:', data);

      if (!data.success || !data.history) {
        throw new Error(data.error || 'Failed to fetch referral history');
      }

      // Transform API response to frontend format
      const transformedHistory = data.history.map((item, index) => ({
        id: item.id,
        name: this.generateAnonymousName(item.referred_user_id), // Generate anonymous name
        timeAgo: this.formatTimeAgo(item.signup_date),
        amount: item.referrer_reward_amount || 0
      }));

      console.log('ReferralService: Transformed history:', transformedHistory);
      return transformedHistory;

    } catch (error) {
      console.error('ReferralService: Error fetching referral history:', error);
      // Return empty array instead of mock data
      return [];
    }
  }

  /**
   * Generate referral link for user
   */
  async generateReferralLink(userId: string, publicKey: string): Promise<{ referralLink: string; referralCode: string }> {
    try {
      console.log('Generating referral link for user:', userId, 'publicKey:', publicKey);
      
      const response = await fetch(`${this.baseUrl}/referrals/generate-link`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // Add authentication headers here
        },
        body: JSON.stringify({
          userId,
          publicKey
        }),
      });

      console.log('Referral API response status:', response.status);
      const data = await response.json();
      console.log('Referral API response data:', data);

      if (!data.success) {
        throw new Error(data.error || 'Failed to generate referral link');
      }

      // For universal links like Kast Finance, don't convert to deep links
      // Keep the web URL format that works on both web and mobile
      const referralLink = data.referralLink;
      const referralCode = data.referralCode;

      console.log('Generated referral link:', referralLink, 'code:', referralCode);

      return {
        referralLink: referralLink,
        referralCode: referralCode
      };

    } catch (error) {
      console.error('Error generating referral link:', error);
      throw error;
    }
  }

  /**
   * Check for pending referral when app starts up (automatic detection)
   */
  async checkPendingReferral(userId: string): Promise<{ found: boolean; referralCode?: string; processed?: boolean; message?: string }> {
    try {
      console.log('Checking for pending referral for userId:', userId);
      
      const response = await fetch(`${this.baseUrl}/referrals/check-pending`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId
        }),
      });

      console.log('Check pending referral response status:', response.status);
      const data = await response.json();
      console.log('Check pending referral response data:', data);

      return {
        found: data.found || false,
        referralCode: data.referralCode,
        processed: data.processed || false,
        message: data.message
      };

    } catch (error) {
      console.error('Error checking pending referral:', error);
      return {
        found: false,
        message: 'Failed to check pending referral'
      };
    }
  }

  /**
   * Process referral signup when user completes registration
   */
  async processReferralSignup(userId: string, referralCode: string): Promise<{ success: boolean; message?: string }> {
    try {
      const response = await fetch(`${this.baseUrl}/referrals/signup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // Add authentication headers here
        },
        body: JSON.stringify({
          userId,
          referralCode
        }),
      });

      const data = await response.json();

      return {
        success: data.success,
        message: data.message || data.error
      };

    } catch (error) {
      console.error('Error processing referral signup:', error);
      return {
        success: false,
        message: 'Failed to process referral signup'
      };
    }
  }

  /**
   * Process first swap for referral rewards (called after successful swap)
   */
  async processFirstSwap(userId: string, swapVolume: number, transactionHash: string): Promise<{ success: boolean; message?: string }> {
    try {
      console.log('Processing first swap for userId:', userId, 'volume:', swapVolume, 'tx:', transactionHash);
      
      const response = await fetch(`${this.baseUrl}/referrals/first-swap`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId,
          swapVolume,
          transactionHash
        }),
      });

      console.log('First swap processing response status:', response.status);
      const data = await response.json();
      console.log('First swap processing response data:', data);

      return {
        success: data.success || false,
        message: data.message || data.error
      };

    } catch (error) {
      console.error('Error processing first swap:', error);
      return {
        success: false,
        message: 'Failed to process first swap'
      };
    }
  }

  /**
   * Private helper methods
   */
  private getMaxProgressForTier(nextTier?: string): number {
    const tierLimits: { [key: string]: number } = {
      'Bronze': 5,
      'Silver': 15,
      'Gold': 30,
      'Platinum': 50,
      'Diamond': 100
    };
    return tierLimits[nextTier || 'Silver'] || 30;
  }

  private getNextTierRequirement(nextTier?: string, referralsNeeded?: number): string {
    if (!nextTier || !referralsNeeded) {
      return 'refer 18 more friends for 60% commission';
    }
    
    const commissionRates: { [key: string]: string } = {
      'Bronze': '40%',
      'Silver': '50%',
      'Gold': '60%',
      'Platinum': '70%',
      'Diamond': '80%'
    };

    const rate = commissionRates[nextTier] || '60%';
    return `refer ${referralsNeeded} more friends for ${rate} commission`;
  }

  private generateAnonymousName(userId: string): string {
    // Generate a consistent anonymous name based on user ID
    const firstNames = ['Sarah', 'Mike', 'Emma', 'John', 'Lisa', 'David', 'Anna', 'Chris', 'Maria', 'Alex'];
    const lastInitials = ['J', 'C', 'W', 'S', 'M', 'B', 'L', 'T', 'R', 'K'];
    
    const hash = this.simpleHash(userId);
    const firstName = firstNames[hash % firstNames.length];
    const lastInitial = lastInitials[(hash >> 4) % lastInitials.length];
    
    return `${firstName} ${lastInitial}.`;
  }

  private simpleHash(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash);
  }

  private formatTimeAgo(dateString: string): string {
    const now = new Date();
    const date = new Date(dateString);
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) {
      return 'just now';
    } else if (diffInSeconds < 3600) {
      const minutes = Math.floor(diffInSeconds / 60);
      return `${minutes}m ago`;
    } else if (diffInSeconds < 86400) {
      const hours = Math.floor(diffInSeconds / 3600);
      return `${hours}h ago`;
    } else {
      const days = Math.floor(diffInSeconds / 86400);
      return `${days}d ago`;
    }
  }
}

export default new ReferralService(); 