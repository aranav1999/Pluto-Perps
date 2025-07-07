import { SupabaseClient } from '@supabase/supabase-js';

export interface User {
  id: string;
  username: string;
  provider: string;
  created_at: string;
  last_login: string;
  profile_pic_url?: string;
  description?: string;
  wallet_name?: string;
  wallet_emoji?: string;
}

export class UserModel {
  private supabase: SupabaseClient;
  private tableName = 'users';

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
  }

  async findById(id: string): Promise<User | null> {
    const { data, error } = await this.supabase
      .from(this.tableName)
      .select('*')
      .eq('id', id)
      .single();
    
    if (error) {
      if (error.code === 'PGRST116') {
        // Not found
        return null;
      }
      throw error;
    }
    
    return data as User;
  }

  async createUser(user: Omit<User, 'created_at' | 'last_login'> & { created_at?: string, last_login?: string }): Promise<User> {
    const now = new Date().toISOString();
    
    const userData = {
      ...user,
      created_at: user.created_at || now,
      last_login: user.last_login || now,
    };
    
    const { data, error } = await this.supabase
      .from(this.tableName)
      .insert([userData])
      .select()
      .single();
    
    if (error) {
      throw error;
    }
    
    return data as User;
  }

  async updateUser(id: string, updates: Partial<Omit<User, 'id' | 'created_at'>>): Promise<User> {
    const { data, error } = await this.supabase
      .from(this.tableName)
      .update({
        ...updates,
        last_login: updates.last_login || new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) {
      throw error;
    }
    
    return data as User;
  }

  /**
   * Upsert (insert or update) a user - this is more reliable for create-or-update operations
   */
  async upsertUser(user: Omit<User, 'created_at' | 'last_login'> & { created_at?: string, last_login?: string }): Promise<{ user: User; isNewUser: boolean }> {
    const now = new Date().toISOString();
    
    // Use a simpler approach: try insert first, then update if it fails
    try {
      // Try to insert as a new user
      const userData = {
        ...user,
        created_at: user.created_at || now,
        last_login: user.last_login || now,
      };
      
      const { data, error } = await this.supabase
        .from(this.tableName)
        .insert([userData])
        .select()
        .single();
      
      if (error) {
        throw error;
      }
      
      return {
        user: data as User,
        isNewUser: true
      };
    } catch (insertError: any) {
      // If we get a duplicate key error, the user already exists - update them instead
      if (insertError.code === '23505' || insertError.message?.includes('duplicate key')) {
        console.log(`[UserModel] User exists, updating instead of creating`);
        
        const updateData = {
          username: user.username,
          provider: user.provider,
          profile_pic_url: user.profile_pic_url,
          description: user.description,
          last_login: user.last_login || now,
        };
        
        const { data, error } = await this.supabase
          .from(this.tableName)
          .update(updateData)
          .eq('id', user.id)
          .select()
          .single();
        
        if (error) {
          throw error;
        }
        
        return {
          user: data as User,
          isNewUser: false
        };
      }
      
      // If it's a different error, re-throw it
      throw insertError;
    }
  }

  async deleteUser(id: string): Promise<void> {
    const { error } = await this.supabase
      .from(this.tableName)
      .delete()
      .eq('id', id);
    
    if (error) {
      throw error;
    }
  }
} 