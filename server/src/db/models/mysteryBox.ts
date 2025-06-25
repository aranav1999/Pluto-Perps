import { SupabaseClient } from '@supabase/supabase-js';

export interface MysteryBox {
  id: string;
  user_id: string;
  referral_id?: string;
  box_type: 'first_swap' | 'social_share';
  amount: number;
  currency: string;
  unlock_condition: string;
  unlocked_at?: string;
  claimed_at?: string;
  transaction_hash?: string;
  rarity_tier: 'small' | 'medium' | 'large';
  created_at: string;
}

export interface SocialShare {
  id: string;
  user_id: string;
  mystery_box_id: string;
  platform: string;
  post_url: string;
  screenshot_hash: string;
  verification_status: 'pending' | 'verified' | 'failed';
  verified_at?: string;
  reward_box_id?: string;
  created_at: string;
}

export class MysteryBoxModel {
  private supabase: SupabaseClient;

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
  }

  // Mystery Box Operations
  async createMysteryBox(boxData: Omit<MysteryBox, 'id' | 'created_at'>): Promise<MysteryBox> {
    const { data, error } = await this.supabase
      .from('mystery_boxes')
      .insert([boxData])
      .select()
      .single();

    if (error) throw error;
    return data as MysteryBox;
  }

  async findUserMysteryBoxes(userId: string, includeUnlocked: boolean = true): Promise<MysteryBox[]> {
    let query = this.supabase
      .from('mystery_boxes')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (!includeUnlocked) {
      query = query.is('unlocked_at', null);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data as MysteryBox[];
  }

  async findMysteryBoxById(boxId: string): Promise<MysteryBox | null> {
    const { data, error } = await this.supabase
      .from('mystery_boxes')
      .select('*')
      .eq('id', boxId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    return data as MysteryBox;
  }

  async unlockMysteryBox(boxId: string): Promise<MysteryBox> {
    const { data, error } = await this.supabase
      .from('mystery_boxes')
      .update({
        unlocked_at: new Date().toISOString()
      })
      .eq('id', boxId)
      .eq('unlocked_at', null) // Only unlock if not already unlocked
      .select()
      .single();

    if (error) throw error;
    return data as MysteryBox;
  }

  async claimMysteryBox(boxId: string, transactionHash: string): Promise<MysteryBox> {
    const { data, error } = await this.supabase
      .from('mystery_boxes')
      .update({
        claimed_at: new Date().toISOString(),
        transaction_hash: transactionHash
      })
      .eq('id', boxId)
      .eq('claimed_at', null) // Only claim if not already claimed
      .select()
      .single();

    if (error) throw error;
    return data as MysteryBox;
  }

  async findUnlockedUnclaimedBoxes(userId: string): Promise<MysteryBox[]> {
    const { data, error } = await this.supabase
      .from('mystery_boxes')
      .select('*')
      .eq('user_id', userId)
      .not('unlocked_at', 'is', null)
      .is('claimed_at', null)
      .order('unlocked_at', { ascending: true });

    if (error) throw error;
    return data as MysteryBox[];
  }

  async getTotalUnclaimedRewards(userId: string): Promise<number> {
    const { data, error } = await this.supabase
      .from('mystery_boxes')
      .select('amount')
      .eq('user_id', userId)
      .not('unlocked_at', 'is', null)
      .is('claimed_at', null);

    if (error) throw error;
    
    return data.reduce((total, box) => total + box.amount, 0);
  }

  // Social Share Operations
  async createSocialShare(shareData: Omit<SocialShare, 'id' | 'created_at'>): Promise<SocialShare> {
    const { data, error } = await this.supabase
      .from('social_shares')
      .insert([shareData])
      .select()
      .single();

    if (error) throw error;
    return data as SocialShare;
  }

  async findSocialShareById(shareId: string): Promise<SocialShare | null> {
    const { data, error } = await this.supabase
      .from('social_shares')
      .select('*')
      .eq('id', shareId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    return data as SocialShare;
  }

  async findSocialShareByBox(userId: string, mysteryBoxId: string): Promise<SocialShare | null> {
    const { data, error } = await this.supabase
      .from('social_shares')
      .select('*')
      .eq('user_id', userId)
      .eq('mystery_box_id', mysteryBoxId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    return data as SocialShare;
  }

  async updateSocialShareVerification(
    shareId: string, 
    status: 'verified' | 'failed', 
    rewardBoxId?: string
  ): Promise<SocialShare> {
    const updateData: any = {
      verification_status: status,
      verified_at: new Date().toISOString()
    };

    if (rewardBoxId) {
      updateData.reward_box_id = rewardBoxId;
    }

    const { data, error } = await this.supabase
      .from('social_shares')
      .update(updateData)
      .eq('id', shareId)
      .select()
      .single();

    if (error) throw error;
    return data as SocialShare;
  }

  async findPendingVerifications(): Promise<SocialShare[]> {
    const { data, error } = await this.supabase
      .from('social_shares')
      .select('*')
      .eq('verification_status', 'pending')
      .order('created_at', { ascending: true });

    if (error) throw error;
    return data as SocialShare[];
  }

  async checkDuplicateScreenshot(screenshotHash: string): Promise<boolean> {
    const { data, error } = await this.supabase
      .from('social_shares')
      .select('id')
      .eq('screenshot_hash', screenshotHash)
      .eq('verification_status', 'verified')
      .limit(1);

    if (error) throw error;
    return data.length > 0;
  }

  async getUserSocialShares(userId: string): Promise<SocialShare[]> {
    const { data, error } = await this.supabase
      .from('social_shares')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data as SocialShare[];
  }

  // Analytics
  async getMysteryBoxStats(userId?: string): Promise<{
    totalBoxes: number;
    unlockedBoxes: number;
    claimedBoxes: number;
    totalValue: number;
    claimedValue: number;
    rarityBreakdown: { [key: string]: number };
  }> {
    let query = this.supabase
      .from('mystery_boxes')
      .select('unlocked_at, claimed_at, amount, rarity_tier');

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query;
    if (error) throw error;

    const stats = {
      totalBoxes: data.length,
      unlockedBoxes: data.filter(box => box.unlocked_at).length,
      claimedBoxes: data.filter(box => box.claimed_at).length,
      totalValue: data.reduce((sum, box) => sum + box.amount, 0),
      claimedValue: data.filter(box => box.claimed_at).reduce((sum, box) => sum + box.amount, 0),
      rarityBreakdown: {
        small: data.filter(box => box.rarity_tier === 'small').length,
        medium: data.filter(box => box.rarity_tier === 'medium').length,
        large: data.filter(box => box.rarity_tier === 'large').length,
      }
    };

    return stats;
  }
} 