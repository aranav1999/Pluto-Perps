import { Request, Response } from 'express';
import { NotificationModel } from '../db/models/notification';
import supabase from '../db/supabase';

const notificationModel = new NotificationModel(supabase);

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