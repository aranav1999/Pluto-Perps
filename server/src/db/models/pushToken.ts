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
   * Uses database constraint to ensure only one active token per user
   */
  async registerToken(tokenData: CreatePushTokenData): Promise<PushToken> {
    console.log(`[PushToken] Registering token for user ${tokenData.user_id.substring(0, 8)}...`);
    
    try {
      // Check if this exact token already exists and is active
      const { data: existingTokens, error: checkError } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('user_id', tokenData.user_id)
        .eq('push_token', tokenData.push_token)
        .eq('is_active', true);

      if (checkError) {
        console.error(`[PushToken] Error checking existing tokens:`, checkError);
      } else if (existingTokens && existingTokens.length > 0) {
        console.log(`[PushToken] ✅ Token already exists and is active, returning existing token`);
        return existingTokens[0] as PushToken;
      }

      // Check if user has any active token (different token)
      const { data: userActiveTokens, error: userCheckError } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('user_id', tokenData.user_id)
        .eq('is_active', true);

      if (userCheckError) {
        console.error(`[PushToken] Error checking user active tokens:`, userCheckError);
      } else if (userActiveTokens && userActiveTokens.length > 0) {
        // User has a different active token, update it
        console.log(`[PushToken] User has different active token, updating it...`);
        
        const { data: updateData, error: updateError } = await this.supabase
          .from(this.tableName)
          .update({
            push_token: tokenData.push_token,
            device_platform: tokenData.device_platform,
            device_id: tokenData.device_id,
            app_version: tokenData.app_version,
            updated_at: 'now()'
          })
          .eq('user_id', tokenData.user_id)
          .eq('is_active', true)
          .select();

        if (updateError) {
          throw updateError;
        }

        if (updateData && updateData.length > 0) {
          console.log(`[PushToken] ✅ Token updated successfully with ID: ${updateData[0].id}`);
          return updateData[0] as PushToken;
        }
      }

      // No active token exists, create a new one
      console.log(`[PushToken] No active token found, creating new one...`);
      const { data: insertData, error: insertError } = await this.supabase
        .from(this.tableName)
        .insert([{
          ...tokenData,
          is_active: true
        }])
        .select();

      if (insertError) {
        throw insertError;
      }

      if (insertData && insertData.length > 0) {
        console.log(`[PushToken] ✅ New token created successfully with ID: ${insertData[0].id}`);
        return insertData[0] as PushToken;
      }

      throw new Error('Failed to create token - no data returned');

    } catch (error: any) {
      console.error(`[PushToken] Error during registration:`, error);
      throw error;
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