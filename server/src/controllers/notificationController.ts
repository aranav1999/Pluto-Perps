import { Request, Response } from 'express';
import { NotificationModel } from '../db/models/notification';
import { PushTokenModel } from '../db/models/pushToken';
import { pushNotificationService } from '../service/pushNotificationService';
import { UserService } from '../service/userService';
import supabase from '../db/supabase';

const notificationModel = new NotificationModel(supabase);
const pushTokenModel = new PushTokenModel(supabase);
const userService = new UserService();

/**
 * Get user notifications
 */
export async function getUserNotifications(req: Request, res: Response) {
  try {
    const { userId } = req.params;
    const { 
      unreadOnly = false, 
      limit = 50, 
      offset = 0, 
      category 
    } = req.query;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing userId parameter'
      });
    }

    const notifications = await notificationModel.getUserNotifications(userId, {
      unreadOnly: unreadOnly === 'true',
      limit: parseInt(limit as string),
      offset: parseInt(offset as string),
      category: category as string
    });

    res.status(200).json({
      success: true,
      notifications
    });

  } catch (error: any) {
    console.error('Error getting user notifications:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get notifications',
      message: error.message
    });
  }
}

/**
 * Get unread notification count
 */
export async function getUnreadCount(req: Request, res: Response) {
  try {
    const { userId } = req.params;
    const { category } = req.query;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing userId parameter'
      });
    }

    const count = await notificationModel.getUnreadCount(userId, category as string);

    res.status(200).json({
      success: true,
      unreadCount: count
    });

  } catch (error: any) {
    console.error('Error getting unread count:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get unread count',
      message: error.message
    });
  }
}

/**
 * Mark notification as read
 */
export async function markAsRead(req: Request, res: Response) {
  try {
    const { notificationId } = req.params;

    if (!notificationId) {
      return res.status(400).json({
        success: false,
        error: 'Missing notificationId parameter'
      });
    }

    const notification = await notificationModel.markNotificationAsRead(notificationId);

    res.status(200).json({
      success: true,
      notification
    });

  } catch (error: any) {
    console.error('Error marking notification as read:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to mark notification as read',
      message: error.message
    });
  }
}

/**
 * Mark notification as clicked
 */
export async function markAsClicked(req: Request, res: Response) {
  try {
    const { notificationId } = req.params;

    if (!notificationId) {
      return res.status(400).json({
        success: false,
        error: 'Missing notificationId parameter'
      });
    }

    const notification = await notificationModel.markNotificationAsClicked(notificationId);

    res.status(200).json({
      success: true,
      notification
    });

  } catch (error: any) {
    console.error('Error marking notification as clicked:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to mark notification as clicked',
      message: error.message
    });
  }
}

/**
 * Mark all notifications as read
 */
export async function markAllAsRead(req: Request, res: Response) {
  try {
    const { userId } = req.params;
    const { category } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing userId parameter'
      });
    }

    await notificationModel.markAllAsRead(userId, category);

    res.status(200).json({
      success: true,
      message: 'All notifications marked as read'
    });

  } catch (error: any) {
    console.error('Error marking all as read:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to mark all notifications as read',
      message: error.message
    });
  }
}

/**
 * Get user notification preferences
 */
export async function getUserPreferences(req: Request, res: Response) {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing userId parameter'
      });
    }

    const preferences = await notificationModel.getUserPreferences(userId);

    res.status(200).json({
      success: true,
      preferences
    });

  } catch (error: any) {
    console.error('Error getting user preferences:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get user preferences',
      message: error.message
    });
  }
}

/**
 * Update user notification preference
 */
export async function updatePreference(req: Request, res: Response) {
  try {
    const { userId, typeName } = req.params;
    const { inAppEnabled, pushEnabled, emailEnabled, smsEnabled } = req.body;

    if (!userId || !typeName) {
      return res.status(400).json({
        success: false,
        error: 'Missing userId or typeName parameter'
      });
    }

    const preferences = {
      ...(typeof inAppEnabled === 'boolean' && { in_app_enabled: inAppEnabled }),
      ...(typeof pushEnabled === 'boolean' && { push_enabled: pushEnabled }),
      ...(typeof emailEnabled === 'boolean' && { email_enabled: emailEnabled }),
      ...(typeof smsEnabled === 'boolean' && { sms_enabled: smsEnabled })
    };

    const updatedPreference = await notificationModel.updateNotificationPreference(
      userId,
      typeName,
      preferences
    );

    res.status(200).json({
      success: true,
      preference: updatedPreference
    });

  } catch (error: any) {
    console.error('Error updating notification preference:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update notification preference',
      message: error.message
    });
  }
}

/**
 * Get all notification types
 */
export async function getNotificationTypes(req: Request, res: Response) {
  try {
    const types = await notificationModel.getAllNotificationTypes();

    res.status(200).json({
      success: true,
      notificationTypes: types
    });

  } catch (error: any) {
    console.error('Error getting notification types:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get notification types',
      message: error.message
    });
  }
}

/**
 * Create a notification (admin/internal use)
 */
export async function createNotification(req: Request, res: Response) {
  try {
    const {
      userId,
      typeName,
      title,
      message,
      data,
      priority = 'normal',
      channel = 'in_app',
      actionUrl,
      expiresAt
    } = req.body;

    if (!userId || !typeName || !title || !message) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: userId, typeName, title, message'
      });
    }

    const notification = await notificationModel.createNotificationByType(
      userId,
      typeName,
      title,
      message,
      data,
      {
        priority,
        channel,
        actionUrl,
        expiresAt
      }
    );

    res.status(201).json({
      success: true,
      notification
    });

  } catch (error: any) {
    console.error('Error creating notification:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create notification',
      message: error.message
    });
  }
}

/**
 * Get notification analytics (admin)
 */
export async function getNotificationAnalytics(req: Request, res: Response) {
  try {
    const { userId } = req.query;

    const analytics = await notificationModel.getNotificationStats(userId as string);

    res.status(200).json({
      success: true,
      analytics
    });

  } catch (error: any) {
    console.error('Error getting notification analytics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get notification analytics',
      message: error.message
    });
  }
}

/**
 * Register a push token for notifications
 */
export async function registerToken(req: Request, res: Response) {
  try {
    const {
      userId,
      pushToken,
      devicePlatform,
      deviceId,
      appVersion
    } = req.body;

    if (!userId || !pushToken || !devicePlatform) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: userId, pushToken, devicePlatform'
      });
    }

    if (!['android', 'ios'].includes(devicePlatform)) {
      return res.status(400).json({
        success: false,
        error: 'devicePlatform must be either "android" or "ios"'
      });
    }

    // Ensure user exists before registering push token
    console.log(`[Push Token] Ensuring user exists: ${userId.substring(0, 8)}...`);
    await userService.createOrGetUserWithUpsert({
      userId: userId,
      provider: 'privy', // Default provider for push token registration
      username: undefined, // Use undefined instead of null
      profilePicUrl: undefined,
      description: undefined
    });

    const tokenData = await pushTokenModel.registerToken({
      user_id: userId,
      push_token: pushToken,
      device_platform: devicePlatform,
      device_id: deviceId,
      app_version: appVersion
    });

    console.log(`[Push Token] Registered token for user ${userId} on ${devicePlatform}`);

    res.status(200).json({
      success: true,
      message: 'Push token registered successfully',
      tokenData: {
        id: tokenData.id,
        device_platform: tokenData.device_platform,
        created_at: tokenData.created_at
      }
    });

  } catch (error: any) {
    console.error('Error registering push token:', error);
    
    // If this is the "multiple rows returned" error, treat it as success
    if (error.message && error.message.includes('multiple (or no) rows returned')) {
      console.log('Push token registration: Token already exists, treating as success');
      return res.status(200).json({
        success: true,
        message: 'Push token already registered (existing token found)',
        tokenData: {
          status: 'already_exists'
        }
      });
    }
    
    res.status(500).json({
      success: false,
      error: 'Failed to register push token',
      message: error.message
    });
  }
}

/**
 * Remove a push token
 */
export async function removeToken(req: Request, res: Response) {
  try {
    const {
      userId,
      pushToken
    } = req.body;

    if (!userId || !pushToken) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: userId, pushToken'
      });
    }

    await pushTokenModel.removeToken(userId, pushToken);

    console.log(`[Push Token] Removed token for user ${userId}`);

    res.status(200).json({
      success: true,
      message: 'Push token removed successfully'
    });

  } catch (error: any) {
    console.error('Error removing push token:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to remove push token',
      message: error.message
    });
  }
}

/**
 * Get push token statistics (admin)
 */
export async function getPushTokenStats(req: Request, res: Response) {
  try {
    const stats = await pushTokenModel.getTokenStats();

    res.status(200).json({
      success: true,
      data: stats
    });

  } catch (error: any) {
    console.error('Error getting push token stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get push token statistics',
      message: error.message
    });
  }
}

/**
 * Get notification analytics (admin)
 */
export async function getAnalytics(req: Request, res: Response) {
  try {
    // For now, return dummy analytics data since we don't have a notifications history table yet
    const analytics = {
      total_sent: 0,
      total_read: 0,
      total_clicked: 0,
      read_rate: 0,
      click_rate: 0,
      categories: {}
    };

    res.status(200).json({
      success: true,
      data: analytics
    });
  } catch (error: any) {
    console.error('Error getting analytics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get analytics',
      message: error.message
    });
  }
}

/**
 * Send push notification to a specific user
 */
export async function sendNotificationToUser(req: Request, res: Response) {
  try {
    const { userId } = req.params;
    const {
      title,
      body,
      data,
      sound = 'default',
      badge,
      priority = 'default',
      channelId,
      categoryId,
      mutableContent,
      ttl
    } = req.body;

    if (!userId || !title || !body) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: userId, title, body'
      });
    }

    const result = await pushNotificationService.sendToUser(userId, {
      title,
      body,
      data,
      sound,
      badge,
      priority,
      channelId,
      categoryId,
      mutableContent,
      ttl
    });

    if (result.success) {
      console.log(`[Push Notification] Successfully sent to user ${userId}: ${result.totalSent} notifications`);
    } else {
      console.error(`[Push Notification] Failed to send to user ${userId}:`, result.errors);
    }

    res.status(result.success ? 200 : 400).json({
      success: result.success,
      message: result.success 
        ? `Notification sent successfully to ${result.totalSent} devices`
        : 'Failed to send notification',
      result
    });

  } catch (error: any) {
    console.error('Error sending notification to user:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to send notification',
      message: error.message
    });
  }
}

/**
 * Broadcast push notification to all users or specific segments
 */
export async function broadcastNotification(req: Request, res: Response) {
  try {
    const {
      title,
      body,
      data,
      sound = 'default',
      badge,
      priority = 'default',
      channelId,
      categoryId,
      mutableContent,
      ttl,
      // Broadcast options
      platform, // 'android' | 'ios' | undefined (all platforms)
      userIds, // specific user IDs to target
      batchSize = 100,
      delayBetweenBatches = 1000
    } = req.body;

    if (!title || !body) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: title, body'
      });
    }

    const notification = {
      title,
      body,
      data,
      sound,
      badge,
      priority,
      channelId,
      categoryId,
      mutableContent,
      ttl
    };

    const broadcastOptions = {
      platform,
      userIds,
      batchSize,
      delayBetweenBatches
    };

    console.log(`[Push Notification] Starting broadcast to ${userIds ? userIds.length + ' users' : 'all users'}${platform ? ` on ${platform}` : ''}`);

    const result = await pushNotificationService.broadcast(notification, broadcastOptions);

    if (result.success) {
      console.log(`[Push Notification] Broadcast completed: ${result.totalSent} notifications sent`);
    } else {
      console.error('[Push Notification] Broadcast failed:', result.errors);
    }

    res.status(result.success ? 200 : 400).json({
      success: result.success,
      message: result.success 
        ? `Broadcast sent successfully to ${result.totalSent} devices`
        : 'Broadcast failed',
      result
    });

  } catch (error: any) {
    console.error('Error broadcasting notification:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to broadcast notification',
      message: error.message
    });
  }
}

/**
 * Send push notification to multiple specific users
 */
export async function sendNotificationToUsers(req: Request, res: Response) {
  try {
    const {
      userIds,
      title,
      body,
      data,
      sound = 'default',
      badge,
      priority = 'default',
      channelId,
      categoryId,
      mutableContent,
      ttl
    } = req.body;

    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'userIds must be a non-empty array'
      });
    }

    if (!title || !body) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: title, body'
      });
    }

    const result = await pushNotificationService.sendToUsers(userIds, {
      title,
      body,
      data,
      sound,
      badge,
      priority,
      channelId,
      categoryId,
      mutableContent,
      ttl
    });

    if (result.success) {
      console.log(`[Push Notification] Successfully sent to ${userIds.length} users: ${result.totalSent} notifications`);
    } else {
      console.error(`[Push Notification] Failed to send to users:`, result.errors);
    }

    res.status(result.success ? 200 : 400).json({
      success: result.success,
      message: result.success 
        ? `Notification sent successfully to ${result.totalSent} devices`
        : 'Failed to send notification',
      result
    });

  } catch (error: any) {
    console.error('Error sending notification to users:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to send notification',
      message: error.message
    });
  }
}

/**
 * Check delivery receipts for sent notifications (admin)
 */
export async function checkDeliveryReceipts(req: Request, res: Response) {
  try {
    const { receiptIds } = req.body;

    if (!receiptIds || !Array.isArray(receiptIds) || receiptIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'receiptIds must be a non-empty array'
      });
    }

    const result = await pushNotificationService.checkDeliveryReceipts(receiptIds);

    res.status(200).json({
      success: true,
      receipts: result.receipts,
      errors: result.errors
    });

  } catch (error: any) {
    console.error('Error checking delivery receipts:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to check delivery receipts',
      message: error.message
    });
  }
} 