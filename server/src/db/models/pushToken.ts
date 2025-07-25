import { SupabaseClient } from '@supabase/supabase-js';

export interface PushToken {
  id: number;
  user_id: string;
  push_token: string;
  device_platform: 'android' | 'ios';
  device_id?: string;
  app_version?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreatePushTokenData {
  user_id: string;
  push_token: string;
  device_platform: 'android' | 'ios';
  device_id?: string;
  app_version?: string;
}

export interface UpdatePushTokenData {
  push_token?: string;
  device_platform?: 'android' | 'ios';
  device_id?: string;
  app_version?: string;
  is_active?: boolean;
}

export class PushTokenModel {
  private supabase: SupabaseClient;
  private tableName = 'push_tokens';

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
  }

  /**
   * Register or update a push token for a user
   * If a token already exists for the same user and device, it will be updated
   * Otherwise, a new token will be created
   */
  async registerToken(tokenData: CreatePushTokenData): Promise<PushToken> {
    try {
      // First, deactivate any existing tokens for this user and device
      if (tokenData.device_id) {
        await this.supabase
          .from(this.tableName)
          .update({ is_active: false })
          .eq('user_id', tokenData.user_id)
          .eq('device_id', tokenData.device_id);
      }

      // Insert the new token
      const { data, error } = await this.supabase
        .from(this.tableName)
        .insert([{
          ...tokenData,
          is_active: true
        }])
        .select()
        .single();

      if (error) {
        throw error;
      }

      return data as PushToken;
    } catch (insertError: any) {
      // If we get a unique constraint violation, update the existing token
      if (insertError.code === '23505') {
        return await this.updateExistingToken(tokenData);
      }
      throw insertError;
    }
  }

  /**
   * Update an existing token when registerToken fails due to unique constraint
   */
  private async updateExistingToken(tokenData: CreatePushTokenData): Promise<PushToken> {
    const { data, error } = await this.supabase
      .from(this.tableName)
      .update({
        push_token: tokenData.push_token,
        device_platform: tokenData.device_platform,
        app_version: tokenData.app_version,
        is_active: true
      })
      .eq('user_id', tokenData.user_id)
      .eq('device_id', tokenData.device_id)
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data as PushToken;
  }

  /**
   * Remove a push token by deactivating it
   */
  async removeToken(userId: string, pushToken: string): Promise<void> {
    const { error } = await this.supabase
      .from(this.tableName)
      .update({ is_active: false })
      .eq('user_id', userId)
      .eq('push_token', pushToken);

    if (error) {
      throw error;
    }
  }

  /**
   * Remove all tokens for a specific user
   */
  async removeAllUserTokens(userId: string): Promise<void> {
    const { error } = await this.supabase
      .from(this.tableName)
      .update({ is_active: false })
      .eq('user_id', userId);

    if (error) {
      throw error;
    }
  }

  /**
   * Get all active tokens for a user
   */
  async getUserTokens(userId: string): Promise<PushToken[]> {
    const { data, error } = await this.supabase
      .from(this.tableName)
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    return data as PushToken[];
  }

  /**
   * Get all active push tokens for broadcasting
   * Optional platform filter for targeted notifications
   */
  async getAllActiveTokens(platform?: 'android' | 'ios'): Promise<PushToken[]> {
    let query = this.supabase
      .from(this.tableName)
      .select('*')
      .eq('is_active', true);

    if (platform) {
      query = query.eq('device_platform', platform);
    }

    const { data, error } = await query
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    return data as PushToken[];
  }

  /**
   * Get active tokens for specific users (for targeted broadcasts)
   */
  async getTokensForUsers(userIds: string[]): Promise<PushToken[]> {
    const { data, error } = await this.supabase
      .from(this.tableName)
      .select('*')
      .in('user_id', userIds)
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    return data as PushToken[];
  }

  /**
   * Clean up expired or invalid tokens
   * This should be called periodically to maintain token hygiene
   */
  async cleanupExpiredTokens(olderThanDays: number = 30): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    const { data, error } = await this.supabase
      .from(this.tableName)
      .update({ is_active: false })
      .lt('updated_at', cutoffDate.toISOString())
      .eq('is_active', true)
      .select('id');

    if (error) {
      throw error;
    }

    return data?.length || 0;
  }

  /**
   * Get token statistics for monitoring
   */
  async getTokenStats(): Promise<{
    total_active: number;
    android_tokens: number;
    ios_tokens: number;
    unique_users: number;
  }> {
    const { data, error } = await this.supabase
      .from(this.tableName)
      .select('device_platform, user_id')
      .eq('is_active', true);

    if (error) {
      throw error;
    }

    const tokens = data as Pick<PushToken, 'device_platform' | 'user_id'>[];
    const uniqueUsers = new Set(tokens.map(t => t.user_id)).size;
    const androidTokens = tokens.filter(t => t.device_platform === 'android').length;
    const iosTokens = tokens.filter(t => t.device_platform === 'ios').length;

    return {
      total_active: tokens.length,
      android_tokens: androidTokens,
      ios_tokens: iosTokens,
      unique_users: uniqueUsers
    };
  }
}