import { Expo, ExpoPushMessage, ExpoPushTicket, ExpoPushReceiptId, ExpoPushReceipt } from 'expo-server-sdk';
import { PushTokenModel, PushToken } from '../db/models/pushToken';
import supabase from '../db/supabase';

export interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, any>;
  sound?: 'default' | null;
  badge?: number;
  priority?: 'default' | 'normal' | 'high';
  channelId?: string;
  categoryId?: string;
  mutableContent?: boolean;
  ttl?: number;
}

export interface BroadcastOptions {
  platform?: 'android' | 'ios';
  userIds?: string[];
  batchSize?: number;
  delayBetweenBatches?: number;
}

export interface NotificationResult {
  success: boolean;
  totalSent: number;
  failedTokens: string[];
  tickets: ExpoPushTicket[];
  errors: string[];
}

export class PushNotificationService {
  private expo: Expo;
  private pushTokenModel: PushTokenModel;

  constructor() {
    this.expo = new Expo({
      accessToken: process.env.EXPO_ACCESS_TOKEN,
      useFcmV1: true, // Use FCM v1 API for better reliability
    });
    this.pushTokenModel = new PushTokenModel(supabase);
  }

  /**
   * Validate that a token is a valid Expo push token
   */
  private isValidExpoPushToken(token: string): boolean {
    return Expo.isExpoPushToken(token);
  }

  /**
   * Send notification to a single user
   */
  async sendToUser(userId: string, notification: NotificationPayload): Promise<NotificationResult> {
    try {
      const userTokens = await this.pushTokenModel.getUserTokens(userId);
      
      if (userTokens.length === 0) {
        return {
          success: false,
          totalSent: 0,
          failedTokens: [],
          tickets: [],
          errors: [`No active push tokens found for user ${userId}`]
        };
      }

      return await this.sendToTokens(userTokens, notification);
    } catch (error: any) {
      console.error(`[Push Notification] Error sending to user ${userId}:`, error);
      return {
        success: false,
        totalSent: 0,
        failedTokens: [],
        tickets: [],
        errors: [error.message]
      };
    }
  }

  /**
   * Send notification to multiple users
   */
  async sendToUsers(userIds: string[], notification: NotificationPayload): Promise<NotificationResult> {
    try {
      const tokens = await this.pushTokenModel.getTokensForUsers(userIds);
      return await this.sendToTokens(tokens, notification);
    } catch (error: any) {
      console.error('[Push Notification] Error sending to users:', error);
      return {
        success: false,
        totalSent: 0,
        failedTokens: [],
        tickets: [],
        errors: [error.message]
      };
    }
  }

  /**
   * Broadcast notification to all users or filtered subset
   */
  async broadcast(notification: NotificationPayload, options: BroadcastOptions = {}): Promise<NotificationResult> {
    try {
      let tokens: PushToken[];

      if (options.userIds && options.userIds.length > 0) {
        // Send to specific users
        tokens = await this.pushTokenModel.getTokensForUsers(options.userIds);
      } else {
        // Send to all users (optionally filtered by platform)
        tokens = await this.pushTokenModel.getAllActiveTokens(options.platform);
      }

      if (tokens.length === 0) {
        return {
          success: false,
          totalSent: 0,
          failedTokens: [],
          tickets: [],
          errors: ['No active push tokens found for broadcast']
        };
      }

      return await this.sendToTokens(tokens, notification, options);
    } catch (error: any) {
      console.error('[Push Notification] Error broadcasting:', error);
      return {
        success: false,
        totalSent: 0,
        failedTokens: [],
        tickets: [],
        errors: [error.message]
      };
    }
  }

  /**
   * Send notifications to an array of push tokens
   */
  private async sendToTokens(
    tokens: PushToken[], 
    notification: NotificationPayload, 
    options: BroadcastOptions = {}
  ): Promise<NotificationResult> {
    const batchSize = options.batchSize || 100; // Expo recommends max 100 per batch
    const delayBetweenBatches = options.delayBetweenBatches || 1000; // 1 second delay
    
    const validTokens = tokens.filter(token => this.isValidExpoPushToken(token.push_token));
    const invalidTokens = tokens.filter(token => !this.isValidExpoPushToken(token.push_token));

    // Log invalid tokens for cleanup
    if (invalidTokens.length > 0) {
      console.warn(`[Push Notification] Found ${invalidTokens.length} invalid tokens, marking as inactive`);
      await this.cleanupInvalidTokens(invalidTokens);
    }

    if (validTokens.length === 0) {
      return {
        success: false,
        totalSent: 0,
        failedTokens: invalidTokens.map(t => t.push_token),
        tickets: [],
        errors: ['No valid push tokens found']
      };
    }

    // Create push messages
    const messages: ExpoPushMessage[] = validTokens.map(tokenData => ({
      to: tokenData.push_token,
      title: notification.title,
      body: notification.body,
      data: notification.data || {},
      sound: notification.sound || 'default',
      badge: notification.badge,
      priority: notification.priority || 'default',
      channelId: notification.channelId,
      categoryId: notification.categoryId,
      mutableContent: notification.mutableContent,
      ttl: notification.ttl
    }));

    // Send in batches
    const allTickets: ExpoPushTicket[] = [];
    const failedTokens: string[] = [...invalidTokens.map(t => t.push_token)];
    const errors: string[] = [];

    for (let i = 0; i < messages.length; i += batchSize) {
      const batch = messages.slice(i, i + batchSize);
      
      try {
        console.log(`[Push Notification] Sending batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(messages.length / batchSize)} (${batch.length} notifications)`);
        
        const tickets = await this.expo.sendPushNotificationsAsync(batch);
        allTickets.push(...tickets);

        // Check for failed tickets and collect failed tokens
        tickets.forEach((ticket, index) => {
          if (ticket.status === 'error') {
            const failedToken = batch[index].to as string;
            failedTokens.push(failedToken);
            errors.push(`Token ${failedToken}: ${ticket.message || 'Unknown error'}`);
            
            // Handle specific errors that indicate invalid tokens
            if (ticket.details?.error === 'DeviceNotRegistered' || 
                ticket.details?.error === 'InvalidCredentials') {
              console.log(`[Push Notification] Marking invalid token as inactive: ${failedToken}`);
              this.markTokenInactive(failedToken).catch(console.error);
            }
          }
        });

        // Wait between batches to avoid rate limiting
        if (i + batchSize < messages.length) {
          await new Promise(resolve => setTimeout(resolve, delayBetweenBatches));
        }
      } catch (error: any) {
        console.error(`[Push Notification] Error sending batch:`, error);
        errors.push(`Batch error: ${error.message}`);
        
        // Mark all tokens in failed batch as failed
        batch.forEach(msg => failedTokens.push(msg.to as string));
      }
    }

    const successfulSends = allTickets.filter(ticket => ticket.status === 'ok').length;

    console.log(`[Push Notification] Batch complete: ${successfulSends}/${validTokens.length} sent successfully`);

    return {
      success: successfulSends > 0,
      totalSent: successfulSends,
      failedTokens,
      tickets: allTickets,
      errors
    };
  }

  /**
   * Check delivery receipts for sent notifications
   */
  async checkDeliveryReceipts(receiptIds: ExpoPushReceiptId[]): Promise<{
    receipts: Record<string, ExpoPushReceipt>;
    errors: string[];
  }> {
    try {
      const receipts = await this.expo.getPushNotificationReceiptsAsync(receiptIds);
      const errors: string[] = [];

      // Process receipts and handle errors
      Object.entries(receipts).forEach(([id, receipt]) => {
        if (receipt.status === 'error') {
          errors.push(`Receipt ${id}: ${receipt.message || 'Unknown error'}`);
          
          // Handle device not registered errors
          if (receipt.details?.error === 'DeviceNotRegistered') {
            console.log(`[Push Notification] Device not registered for receipt ${id}`);
            // Could implement token cleanup logic here
          }
        }
      });

      return { receipts, errors };
    } catch (error: any) {
      console.error('[Push Notification] Error checking receipts:', error);
      return {
        receipts: {},
        errors: [error.message]
      };
    }
  }

  /**
   * Mark a token as inactive due to delivery failures
   */
  private async markTokenInactive(pushToken: string): Promise<void> {
    try {
      // Find and deactivate the token
      const { error } = await supabase
        .from('push_tokens')
        .update({ is_active: false })
        .eq('push_token', pushToken);

      if (error) {
        console.error(`[Push Notification] Error marking token inactive:`, error);
      }
    } catch (error) {
      console.error(`[Push Notification] Error marking token inactive:`, error);
    }
  }

  /**
   * Clean up invalid tokens by marking them as inactive
   */
  private async cleanupInvalidTokens(invalidTokens: PushToken[]): Promise<void> {
    if (invalidTokens.length === 0) return;

    try {
      const tokenIds = invalidTokens.map(t => t.id);
      const { error } = await supabase
        .from('push_tokens')
        .update({ is_active: false })
        .in('id', tokenIds);

      if (error) {
        console.error('[Push Notification] Error cleaning up invalid tokens:', error);
      } else {
        console.log(`[Push Notification] Marked ${invalidTokens.length} invalid tokens as inactive`);
      }
    } catch (error) {
      console.error('[Push Notification] Error cleaning up invalid tokens:', error);
    }
  }

  /**
   * Get service statistics
   */
  async getServiceStats(): Promise<{
    totalActiveTokens: number;
    androidTokens: number;
    iosTokens: number;
    uniqueUsers: number;
  }> {
    const stats = await this.pushTokenModel.getTokenStats();
    return {
      totalActiveTokens: stats.total_active,
      androidTokens: stats.android_tokens,
      iosTokens: stats.ios_tokens,
      uniqueUsers: stats.unique_users
    };
  }
}

// Export singleton instance
export const pushNotificationService = new PushNotificationService();