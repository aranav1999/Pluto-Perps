import { SupabaseClient } from '@supabase/supabase-js';

export interface ReferralLink {
  id: string;
  referrer_id: string;
  referral_code: string;
  public_key_hash: string;
  created_at: string;
  expires_at: string;
  is_active: boolean;
  clicks_count: number;
  device_fingerprint?: string;
}

export interface Referral {
  id: string;
  referrer_id: string;
  referred_user_id: string;
  referral_code: string;
  signup_date: string;
  first_swap_date?: string;
  first_swap_volume?: number;
  referrer_reward_amount?: number;
  referrer_reward_paid: boolean;
  referrer_reward_paid_at?: string;
  device_fingerprint?: string;
  status: 'pending' | 'active' | 'completed';
}

export interface ReferralStats {
  user_id: string;
  total_referrals: number;
  active_referrals: number;
  completed_referrals: number;
  total_rewards_earned: number;
  current_tier?: string;
  next_tier?: string;
  referrals_to_next_tier: number;
  last_updated: string;
}

export class ReferralModel {
  private supabase: SupabaseClient;

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
  }

  // Referral Links
  async createReferralLink(linkData: Omit<ReferralLink, 'id' | 'created_at' | 'clicks_count'>): Promise<ReferralLink> {
    const { data, error } = await this.supabase
      .from('referral_links')
      .insert([{
        ...linkData,
        clicks_count: 0
      }])
      .select()
      .single();

    if (error) throw error;
    return data as ReferralLink;
  }

  async findReferralLinkByCode(code: string): Promise<ReferralLink | null> {
    const { data, error } = await this.supabase
      .from('referral_links')
      .select('*')
      .eq('referral_code', code.toUpperCase())
      .eq('is_active', true)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    return data as ReferralLink;
  }

  async findReferralLinkByUser(userId: string): Promise<ReferralLink | null> {
    const { data, error } = await this.supabase
      .from('referral_links')
      .select('*')
      .eq('referrer_id', userId)
      .eq('is_active', true)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    return data as ReferralLink;
  }

  async incrementLinkClicks(code: string): Promise<void> {
    // First get the current link to get the current clicks count
    const link = await this.findReferralLinkByCode(code);
    if (!link) return;

    const { error } = await this.supabase
      .from('referral_links')
      .update({ 
        clicks_count: (link.clicks_count || 0) + 1
      })
      .eq('referral_code', code.toUpperCase());

    if (error) throw error;
  }

  async deactivateExpiredLinks(): Promise<void> {
    const { error } = await this.supabase
      .from('referral_links')
      .update({ is_active: false })
      .lt('expires_at', new Date().toISOString());

    if (error) throw error;
  }

  // Referrals
  async createReferral(referralData: Omit<Referral, 'id' | 'signup_date' | 'referrer_reward_paid'>): Promise<Referral> {
    const { data, error } = await this.supabase
      .from('referrals')
      .insert([{
        ...referralData,
        referrer_reward_paid: false,
        status: 'pending'
      }])
      .select()
      .single();

    if (error) throw error;
    return data as Referral;
  }

  async findReferralByUser(userId: string): Promise<Referral | null> {
    const { data, error } = await this.supabase
      .from('referrals')
      .select('*')
      .eq('referred_user_id', userId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    return data as Referral;
  }

  async findReferralsByReferrer(referrerId: string): Promise<Referral[]> {
    const { data, error } = await this.supabase
      .from('referrals')
      .select('*')
      .eq('referrer_id', referrerId)
      .order('signup_date', { ascending: false });

    if (error) throw error;
    return data as Referral[];
  }

  async updateReferralSwap(referralId: string, swapVolume: number): Promise<Referral> {
    const { data, error } = await this.supabase
      .from('referrals')
      .update({
        first_swap_date: new Date().toISOString(),
        first_swap_volume: swapVolume,
        status: 'active'
      })
      .eq('id', referralId)
      .select()
      .single();

    if (error) throw error;
    return data as Referral;
  }

  async updateReferralReward(referralId: string, rewardAmount: number): Promise<Referral> {
    const { data, error } = await this.supabase
      .from('referrals')
      .update({
        referrer_reward_amount: rewardAmount,
        referrer_reward_paid: false,
        status: 'active'
      })
      .eq('id', referralId)
      .select()
      .single();

    if (error) throw error;
    return data as Referral;
  }

  async markRewardAsClaimed(referralId: string): Promise<Referral> {
    const { data, error } = await this.supabase
      .from('referrals')
      .update({
        referrer_reward_paid: true,
        referrer_reward_paid_at: new Date().toISOString(),
        status: 'completed'
      })
      .eq('id', referralId)
      .select()
      .single();

    if (error) throw error;
    return data as Referral;
  }

  // Referral Stats
  async getReferralStats(userId: string): Promise<ReferralStats | null> {
    const { data, error } = await this.supabase
      .from('referral_stats')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    return data as ReferralStats;
  }

  async updateReferralStats(stats: Omit<ReferralStats, 'last_updated'>): Promise<ReferralStats> {
    const { data, error } = await this.supabase
      .from('referral_stats')
      .upsert({
        ...stats,
        last_updated: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return data as ReferralStats;
  }

  // Check for self-referral prevention
  async checkSelfReferral(referrerId: string, deviceFingerprint: string): Promise<boolean> {
    const { data, error } = await this.supabase
      .from('referral_links')
      .select('id')
      .eq('referrer_id', referrerId)
      .eq('device_fingerprint', deviceFingerprint)
      .limit(1);

    if (error) throw error;
    return data.length > 0;
  }

  // Validate referral code and check expiration
  async validateReferralCode(code: string): Promise<{ valid: boolean; expired: boolean; link?: ReferralLink }> {
    const link = await this.findReferralLinkByCode(code);
    
    if (!link) {
      return { valid: false, expired: false };
    }

    const now = new Date();
    const expiresAt = new Date(link.expires_at);
    const expired = now > expiresAt;

    if (expired) {
      // Mark as inactive
      await this.supabase
        .from('referral_links')
        .update({ is_active: false })
        .eq('id', link.id);
    }

    return { 
      valid: !expired && link.is_active, 
      expired, 
      link: expired ? undefined : link 
    };
  }
} 