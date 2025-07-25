import { SupabaseClient } from '@supabase/supabase-js';

export interface NotificationType {
  id: string;
  name: string;
  category: string;
  display_name: string;
  description?: string;
  is_active: boolean;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  type_id: string;
  title: string;
  message: string;
  data?: any;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  channel: 'in_app' | 'push' | 'email' | 'sms';
  read: boolean;
  clicked: boolean;
  action_url?: string;
  expires_at?: string;
  created_at: string;
  read_at?: string;
  clicked_at?: string;
}

export interface NotificationPreference {
  id: string;
  user_id: string;
  type_id: string;
  in_app_enabled: boolean;
  push_enabled: boolean;
  email_enabled: boolean;
  sms_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export class NotificationModel {
  private supabase: SupabaseClient;

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
  }

  // Notification Types
  async findNotificationTypeByName(name: string): Promise<NotificationType | null> {
    const { data, error } = await this.supabase
      .from('notification_types')
      .select('*')
      .eq('name', name)
      .eq('is_active', true)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    return data as NotificationType;
  }

  async getAllNotificationTypes(): Promise<NotificationType[]> {
    const { data, error } = await this.supabase
      .from('notification_types')
      .select('*')
      .eq('is_active', true)
      .order('category', { ascending: true });

    if (error) throw error;
    return data as NotificationType[];
  }

  // Notifications
  async createNotification(notificationData: Omit<Notification, 'id' | 'created_at' | 'read' | 'clicked'>): Promise<Notification> {
    const { data, error } = await this.supabase
      .from('notifications')
      .insert([{
        ...notificationData,
        read: false,
        clicked: false
      }])
      .select()
      .single();

    if (error) throw error;
    return data as Notification;
  }

  async createNotificationByType(
    userId: string,
    typeName: string,
    title: string,
    message: string,
    data?: any,
    options?: {
      priority?: 'low' | 'normal' | 'high' | 'urgent';
      channel?: 'in_app' | 'push' | 'email' | 'sms';
      actionUrl?: string;
      expiresAt?: string;
    }
  ): Promise<Notification> {
    // Find notification type
    const notificationType = await this.findNotificationTypeByName(typeName);
    if (!notificationType) {
      throw new Error(`Notification type '${typeName}' not found`);
    }

    return this.createNotification({
      user_id: userId,
      type_id: notificationType.id,
      title,
      message,
      data,
      priority: options?.priority || 'normal',
      channel: options?.channel || 'in_app',
      action_url: options?.actionUrl,
      expires_at: options?.expiresAt
    });
  }

  async getUserNotifications(
    userId: string,
    options?: {
      unreadOnly?: boolean;
      limit?: number;
      offset?: number;
      category?: string;
    }
  ): Promise<Notification[]> {
    let query = this.supabase
      .from('notifications')
      .select(`
        *,
        notification_types:type_id (
          name,
          category,
          display_name
        )
      `)
      .eq('user_id', userId);

    if (options?.unreadOnly) {
      query = query.eq('read', false);
    }

    if (options?.category) {
      query = query.eq('notification_types.category', options.category);
    }

    query = query.order('created_at', { ascending: false });

    if (options?.limit) {
      query = query.limit(options.limit);
    }

    if (options?.offset) {
      query = query.range(options.offset, options.offset + (options.limit || 50) - 1);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data as Notification[];
  }

  async markNotificationAsRead(notificationId: string): Promise<Notification> {
    const { data, error } = await this.supabase
      .from('notifications')
      .update({
        read: true,
        read_at: new Date().toISOString()
      })
      .eq('id', notificationId)
      .select()
      .single();

    if (error) throw error;
    return data as Notification;
  }

  async markNotificationAsClicked(notificationId: string): Promise<Notification> {
    const { data, error } = await this.supabase
      .from('notifications')
      .update({
        clicked: true,
        clicked_at: new Date().toISOString()
      })
      .eq('id', notificationId)
      .select()
      .single();

    if (error) throw error;
    return data as Notification;
  }

  async markAllAsRead(userId: string, category?: string): Promise<void> {
    let query = this.supabase
      .from('notifications')
      .update({
        read: true,
        read_at: new Date().toISOString()
      })
      .eq('user_id', userId)
      .eq('read', false);

    if (category) {
      // Need to join with notification_types for category filter
      const { data: typeIds } = await this.supabase
        .from('notification_types')
        .select('id')
        .eq('category', category);

      if (typeIds && typeIds.length > 0) {
        query = query.in('type_id', typeIds.map(type => type.id));
      }
    }

    const { error } = await query;
    if (error) throw error;
  }

  async getUnreadCount(userId: string, category?: string): Promise<number> {
    let query = this.supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('read', false);

    if (category) {
      const { data: typeIds } = await this.supabase
        .from('notification_types')
        .select('id')
        .eq('category', category);

      if (typeIds && typeIds.length > 0) {
        query = query.in('type_id', typeIds.map(type => type.id));
      }
    }

    const { count, error } = await query;
    if (error) throw error;
    return count || 0;
  }

  async deleteExpiredNotifications(): Promise<void> {
    const { error } = await this.supabase
      .from('notifications')
      .delete()
      .lt('expires_at', new Date().toISOString());

    if (error) throw error;
  }

  // Notification Preferences
  async getUserPreferences(userId: string): Promise<NotificationPreference[]> {
    const { data, error } = await this.supabase
      .from('notification_preferences')
      .select(`
        *,
        notification_types:type_id (
          name,
          category,
          display_name
        )
      `)
      .eq('user_id', userId);

    if (error) throw error;
    return data as NotificationPreference[];
  }

  async updateNotificationPreference(
    userId: string,
    typeName: string,
    preferences: Partial<Pick<NotificationPreference, 'in_app_enabled' | 'push_enabled' | 'email_enabled' | 'sms_enabled'>>
  ): Promise<NotificationPreference> {
    const notificationType = await this.findNotificationTypeByName(typeName);
    if (!notificationType) {
      throw new Error(`Notification type '${typeName}' not found`);
    }

    const { data, error } = await this.supabase
      .from('notification_preferences')
      .upsert({
        user_id: userId,
        type_id: notificationType.id,
        ...preferences,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return data as NotificationPreference;
  }

  async checkUserPreference(userId: string, typeName: string, channel: string): Promise<boolean> {
    const { data, error } = await this.supabase
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .eq('notification_types.name', typeName)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // No preference set, return default (true)
        return true;
      }
      throw error;
    }

    const preference = data as NotificationPreference;
    switch (channel) {
      case 'in_app':
        return preference.in_app_enabled;
      case 'push':
        return preference.push_enabled;
      case 'email':
        return preference.email_enabled;
      case 'sms':
        return preference.sms_enabled;
      default:
        return true;
    }
  }

  // Analytics
  async getNotificationStats(userId?: string): Promise<{
    total_sent: number;
    total_read: number;
    total_clicked: number;
    read_rate: number;
    click_rate: number;
    categories: { [category: string]: { sent: number; read: number; clicked: number } };
  }> {
    let query = this.supabase
      .from('notifications')
      .select(`
        read,
        clicked,
        notification_types:type_id (category)
      `);

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query;
    if (error) throw error;

    const totalSent = data.length;
    const totalRead = data.filter(n => n.read).length;
    const totalClicked = data.filter(n => n.clicked).length;

    const categories: { [category: string]: { sent: number; read: number; clicked: number } } = {};
    data.forEach(notification => {
      const notificationType = Array.isArray(notification.notification_types) 
        ? notification.notification_types[0] 
        : notification.notification_types;
      const category = notificationType?.category || 'unknown';
      
      if (!categories[category]) {
        categories[category] = { sent: 0, read: 0, clicked: 0 };
      }
      
      categories[category].sent += 1;
      if (notification.read) categories[category].read += 1;
      if (notification.clicked) categories[category].clicked += 1;
    });

    return {
      total_sent: totalSent,
      total_read: totalRead,
      total_clicked: totalClicked,
      read_rate: totalSent > 0 ? (totalRead / totalSent) : 0,
      click_rate: totalSent > 0 ? (totalClicked / totalSent) : 0,
      categories
    };
  }
}